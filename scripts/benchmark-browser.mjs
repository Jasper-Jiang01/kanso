import { chromium, firefox, webkit } from '@playwright/test';
import { buildViews } from './build-views.mjs';
import { withLaunchOptions } from './browser-env.mjs';
import { checkMemory, loadPanel } from './browser-probes.mjs';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import assert from 'node:assert/strict';

const { values: { baseline, out, reverse, updates } } = parseArgs({ options: {
  baseline: { type: 'string' }, out: { type: 'string' }, reverse: { type: 'boolean' },
  updates: { type: 'boolean' },
} });
const rounds = Number(process.env.ROUNDS ?? 25);
assert(Number.isSafeInteger(rounds) && rounds >= 5);
const variants = baseline ? ['before','after'] : ['after'];
// Balance first-page and foreground effects across independent launches.
if (reverse) variants.reverse();
const builds = {};
for (const id of variants) builds[id] = await buildViews(id === 'before' ? baseline : '.');
const batches = updates ? { update: 40000 } : { mountDispose: 4000, update: 40000, layout: 250 };
const report = { order: variants, rounds, warmup: 5, batches, units: 'ms/batch', engines: {} };

async function measure(page, name, count) {
  return page.evaluate(({ name, count }) => {
    const { host, fixture } = window;
    const app = name === 'update' ? fixture.run(host) : null;
    const start = performance.now();
    if (app) {
      for (let i = 0; i < count; i++) app.increment();
    } else {
      for (let i = 0; i < count; i++) {
        const instance = fixture.run(host);
        if (name === 'layout' && !host.offsetHeight) throw Error('Empty layout');
        instance.stop();
      }
    }
    const elapsed = performance.now() - start;
    if (app) {
      if (!host.textContent.includes('value-' + count)) throw Error('Lost update');
      app.stop();
    }
    if (host.firstChild) throw Error('Leaked DOM');
    return elapsed;
  }, { name, count });
}

for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
  await withLaunchOptions(engine, { headless: true }, async options => {
    const browser = await type.launch(options);
    const pages = {};
    const results = report.engines[engine] = { version: browser.version(), variants: {} };
    try {
      for (const id of variants) {
        const page = pages[id] = await browser.newPage();
        await loadPanel(page, builds[id]);
        results.variants[id] = { ...builds[id].metrics, timings: {} };
      }
      for (const [name, count] of Object.entries(batches)) {
        const samples = Object.fromEntries(variants.map(id => [id, []]));
        for (let i = -5; i < rounds; i++) {
          for (const id of i % 2 ? [...variants].reverse() : variants) {
            const ms = await measure(pages[id], name, count);
            if (i >= 0) samples[id].push(+ms.toFixed(4));
          }
        }
        for (const id of variants) {
          const sorted = [...samples[id]].sort((a,b) => a-b);
          const percentile = p => sorted[Math.ceil(p * rounds) - 1];
          results.variants[id].timings[name] = {
            p50: percentile(0.5), p95: percentile(0.95), samples: samples[id],
          };
        }
      }
      for (const id of variants) {
        results.variants[id].memory = await checkMemory(pages[id], engine === 'chromium');
        console.error(engine, id, Object.values(results.variants[id].timings).map(t => t.p50));
      }
    } finally { await browser.close(); }
  });
}
if (out) writeFileSync(out, JSON.stringify(report, null, 2));
else console.log(JSON.stringify(report));
