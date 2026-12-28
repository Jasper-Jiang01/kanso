import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgets, checkBehavior, checkSizes, compareTimings, limits } from './performance-policy.mjs';

const metrics = (value = 10) => Object.fromEntries(Object.keys(limits).map(key => [
  key, { p50: value, p95: value * 2 },
]));
const pair = (after = 10) => [metrics(), metrics(after)];

test('size gates reject missing, invalid and oversized gzip results', () => {
  const sizes = Object.fromEntries(Object.entries(budgets).map(([k, gzip]) => [k, { gzip }]));
  assert.deepEqual(checkSizes(sizes), []);
  sizes.runtime.gzip++;
  sizes.router.gzip = NaN;
  delete sizes['widget.js'];
  assert.equal(checkSizes(sizes).length, 3);
});

test('one noisy run passes but two sustained regressions fail', () => {
  assert.deepEqual(compareTimings([pair(80), pair(11), pair()], true), []);
  const issues = compareTimings([pair(15), pair(), pair(15)], true);
  assert.equal(issues.length, Object.keys(limits).length);
});

test('absolute floor protects submillisecond work and exact boundaries pass', () => {
  const tiny = [metrics(0.001), metrics(0.05)];
  assert.deepEqual(compareTimings([tiny, tiny, tiny], true), []);
  assert.deepEqual(compareTimings([pair(12), pair(12), pair(12)], true), []);
});

test('missing baselines, samples or invalid metrics fail closed', () => {
  assert.throws(() => compareTimings([], true));
  assert.throws(() => compareTimings([[metrics()], pair(), pair()], true));
  const run = pair();
  delete run[1].signal20k;
  assert.throws(() => compareTimings([pair(), run, pair()], true));
  assert.throws(() => compareTimings([pair(), pair(0), pair()], true));
});

test('detects extra list work, dynamic fixture slots and cache misses', () => {
  const results = [100, 1000, 10000].map(n => ({ n, keysPerUpdate: 0, bindingsPerUpdate: 1, domWrites: 1 }));
  const fixture = { gzip: 1100, slots: 0 };
  const cache = { hits: 930, misses: 30 };
  const check = () => checkBehavior({ results }, { variants: [fixture] },
    { variants: [{ cache }], modules: 30, warmup: 5, rounds: 25 });
  assert.deepEqual(check(), []);
  results[2].keysPerUpdate++;
  fixture.slots++;
  cache.misses++;
  assert.equal(check().length, 3);
});
