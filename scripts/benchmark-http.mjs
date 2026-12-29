import { Worker } from 'node:worker_threads';
import { Agent, get } from 'node:http';
import { once } from 'node:events';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import assert from 'node:assert/strict';
import { verifyPage, latency } from './http-policy.mjs';

const { values } = parseArgs({ options: {
  baseline: { type: 'string' }, out: { type: 'string' },
  levels: { type: 'string', default: '1,32,128' },
  requests: { type: 'string', default: '512' }, rounds: { type: 'string', default: '3' },
} });
const levels = values.levels.split(',').map(Number);
const requests = Number(values.requests), rounds = Number(values.rounds);
assert.ok(levels.every(n => Number.isInteger(n) && n >= 1 && n <= 1024));
assert.ok(Number.isInteger(requests) && requests >= Math.max(...levels) && requests <= 100000);
assert.ok(Number.isInteger(rounds) && rounds > 0 && rounds <= 50);
const variants = values.baseline ? ['before', 'after'] : ['after'];
const workers = {};
const report = { node: process.version, levels, requests, rounds, delayMs: 2, units: 'ms',
  transport: 'HTTP/1.1 loopback keep-alive', builds: {}, results: [] };
let serial = 0;

function request(agent, port, mode, id) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const req = get({ host: '127.0.0.1', port, agent, path: '/' + mode + '/' + id }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', part => { body += part; });
      res.on('error', reject);
      res.on('end', () => {
        const elapsed = performance.now() - start;
        try {
          assert.equal(res.statusCode, 200);
          const render = Number(res.headers['x-render-ms']);
          assert.ok(Number.isFinite(render));
          verifyPage(body, mode, id);
          resolve({ elapsed, render });
        } catch (err) { reject(err); }
      });
    });
    req.on('error', reject);
    req.setTimeout(10000, () => req.destroy(Error('SSR request timed out')));
  });
}

async function batch({ worker, port }, mode, concurrency, count, agent) {
  const times = [], render = [];
  let sent = 0;
  const start = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (sent++ < count) {
      const result = await request(agent, port, mode, ++serial);
      times.push(result.elapsed);
      render.push(result.render);
    }
  }));
  const elapsedMs = performance.now() - start;
  worker.postMessage('stats');
  const [{ live, peak }] = await once(worker, 'message');
  assert.equal(times.length, count);
  assert.equal(live, 0, 'SSR owner survived request');
  assert.ok(peak >= 1 && peak <= concurrency);
  if (mode === 'async' && concurrency > 1) assert.ok(peak > 1, 'Async renders never overlapped');
  return { verified: times.length, live, peak, elapsedMs, rps: Math.round(count * 1000 / elapsedMs),
    http: latency(times), render: latency(render) };
}

try {
  for (const variant of variants) {
    const worker = new Worker(new URL('./http-worker.mjs', import.meta.url), {
      workerData: { root: variant === 'before' ? values.baseline : '.' },
    });
    workers[variant] = { worker };
    const [{ port, metrics }] = await once(worker, 'message');
    workers[variant].port = port;
    report.builds[variant] = metrics;
  }
  for (const mode of ['sync','async']) for (const concurrency of levels) {
    for (let round = 1; round <= rounds; round++) {
      for (const variant of round % 2 ? variants : [...variants].reverse()) {
        const agent = new Agent({ keepAlive: true, maxSockets: concurrency, maxFreeSockets: concurrency });
        try {
          const run = count => batch(workers[variant], mode, concurrency, count, agent);
          await run(Math.max(32, concurrency));
          const result = await run(requests);
          report.results.push({ variant, mode, concurrency, round, ...result });
          console.error(mode, concurrency, round, variant, result.rps, result.http.p95, result.peak);
        } finally { agent.destroy(); }
      }
    }
  }
} finally {
  await Promise.all(Object.values(workers).map(({ worker }) => worker.terminate()));
}
if (values.out) writeFileSync(values.out, JSON.stringify(report, null, 2));
else console.log(JSON.stringify(report));
