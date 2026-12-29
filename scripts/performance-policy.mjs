// Uncompressed, gzip and Brotli are reported separately. gzip budgets are in bytes.
export const budgets = {
  runtime: 3072, router: 2048, signals: 960, text: 1680, core: 15872,
  'widget.js': 5248, 'widget.css': 1280, 'demo.js': 20480, 'demo.css': 2048,
};

export function checkSizes(sizes) {
  const issues = [];
  for (const [name, max] of Object.entries(budgets)) {
    const bytes = sizes[name]?.gzip;
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > max) {
      issues.push(`${name} gzip ${bytes} B, expected 1..${max} B`);
    }
  }
  return issues;
}

// Milliseconds per complete batch. Require both a relative and an absolute
// increase to avoid treating a few microseconds as a regression.
export const limits = {
  nodeUncached: [0.20, 1], browserUncached: [0.20, 1], unchanged: [0.30, 0.08],
  viteOneEdit: [0.25, 0.5], signal20k: [0.20, 0.25], syncSSR500: [0.25, 0.25],
  asyncSSR32: [0.35, 0.10], moduleMount200: [0.25, 0.25],
};

export function checkBehavior(list, modules, run) {
  const issues = [];
  for (const n of [100, 1000, 10000]) {
    const row = list.results.find(v => v.n === n);
    if (row?.keysPerUpdate !== 0 || row.bindingsPerUpdate !== 1 || row.domWrites !== 1) {
      issues.push(`${n} rows: expected 0 key reads, 1 binding and 1 DOM write`);
    }
  }
  const fixture = modules.variants.at(-1);
  if (fixture.slots !== 0 || !(fixture.gzip > 0 && fixture.gzip <= 1400)) {
    issues.push(`cross-module fixture: ${fixture.slots} slots, ${fixture.gzip} gzip bytes`);
  }
  const cache = run.variants.at(-1).cache;
  if (!(run.modules > 0) || cache?.misses !== run.modules ||
      cache.hits !== run.modules * (1 + run.warmup + run.rounds)) {
    issues.push('Unexpected module cache hit or miss count');
  }
  return issues;
}

export function compareTimings(runs, paired) {
  const issues = [];
  if (runs.length !== 3) throw new Error('Expected three independent runs');
  for (const [name, [ratio, floor]] of Object.entries(limits)) {
    let slow = 0;
    for (const pair of runs) {
      if (pair.length !== (paired ? 2 : 1)) throw new Error('Missing benchmark variant');
      for (const variant of pair) {
        const metric = variant[name];
        if (![metric?.p50, metric?.p95].every(n => Number.isFinite(n) && n > 0) ||
            metric.p95 < metric.p50) throw new Error(`Missing or invalid ${name} timing`);
      }
      if (!paired) continue;
      const before = pair[0][name].p50;
      const after = pair[1][name].p50;
      if (after - before > Math.max(before * ratio, floor)) slow++;
    }
    if (slow >= 2) issues.push(`${name}: P50 regressed > ${Math.round(ratio*100)}% and > ${floor} ms in ${slow}/3 runs`);
  }
  return issues;
}
