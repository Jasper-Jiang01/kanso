// Run from the repository root after building @kanso/vivo.
import { chromium, firefox, webkit } from '@playwright/test';
import { withLaunchOptions } from './browser-env.mjs';
import { loadStore } from './vivo-page.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const report = { node: process.version, batches: 25, warmup: 5, engines: {} };
for (const [name, type] of Object.entries({ chromium, firefox, webkit })) {
  await withLaunchOptions(name, { headless: true }, async opts => {
    const browser = await type.launch(opts);
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const errors = [];
      await loadStore(page, errors);
      await page.locator('.all').click();
      await page.locator('.card img').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
      await page.locator('.intro .primary').click();
      await page.locator('.purchase .primary').click();
      await page.locator('.stepper').waitFor();
      const results = report.engines[name] = { version: browser.version() };
      for (const metric of ['quantity', 'filter']) {
        const samples = [];
        if (metric === 'filter') await page.locator('dialog[open] .close').click();
        for (let round = -report.warmup; round < report.batches; round++) {
          const elapsed = await page.evaluate(async metric => {
            const cart = metric === 'quantity';
            const first = document.querySelector(cart ? '.stepper' : '.filters');
            const [a, b] = first.querySelectorAll('button');
            const target = document.querySelector(cart ? '.total' : '.cards');
            const start = performance.now();
            for (let i = 0; i < 20; i++) {
              b.click(); await Promise.resolve();
              if (!target.offsetHeight || (cart ? !target.textContent.includes('12,998')
                : target.querySelectorAll('.card').length !== 4)) throw Error(metric + " did not update: " + target.textContent.slice(0, 80));
              a.click(); await Promise.resolve();
              if (!target.offsetHeight || (cart ? !target.textContent.includes('6,499')
                : target.querySelectorAll('.card').length !== 13)) throw Error('Bad final state');
            }
            return performance.now() - start;
          }, metric);
          if (round >= 0) samples.push(+elapsed.toFixed(3));
        }
        const sorted = [...samples].sort((a,b) => a-b);
        results[metric] = { actions: 40, unit: 'ms/batch', p50: sorted[12], p95: sorted[23], samples };
      }
      assert.deepEqual(errors, []);
      console.error(name, 'P50 ms per 40 actions', results.quantity.p50, results.filter.p50);
    } finally { await browser.close(); }
  });
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 2));
else console.log(JSON.stringify(report));
