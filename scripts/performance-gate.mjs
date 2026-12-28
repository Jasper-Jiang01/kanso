import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkBehavior, compareTimings, limits } from './performance-policy.mjs';

const { values: { baseline, out } } = parseArgs({
  options: { baseline: { type: 'string' }, out: { type: 'string' } },
});
if (baseline !== undefined && (!baseline || resolve(baseline) === process.cwd())) {
  throw new Error('Provide a separate built baseline directory');
}
const roots = baseline ? [resolve(baseline)] : [];
function benchmark(script, args = []) {
  return JSON.parse(execFileSync(process.execPath, [`scripts/${script}.mjs`, ...args], {
    encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, ROUNDS: '25', SSR_ONLY: '0', KANSO_TIMING_ONLY: '1' },
  }));
}
const list = benchmark('benchmark-list');
const issues = new Set();
const runs = [];
const metrics = [];
for (let i = 0; i < 3; i++) {
  const workload = benchmark('benchmark-incremental', roots);
  const modules = benchmark('benchmark-modules', roots);
  runs.push({ workload, modules });
  for (const issue of checkBehavior(list, modules, workload)) issues.add(issue);
  metrics.push(workload.variants.map((variant, index) => ({
    ...variant.measurements, moduleMount200: modules.variants[index],
  })));
  console.log(`Completed run ${i + 1}/3`);
}
for (const issue of compareTimings(metrics, !!baseline)) issues.add(issue);
console.log(baseline ? 'Paired P50 ms/batch (base -> current)' : 'Current P50 ms/batch. No historical baseline supplied.');
for (const name of Object.keys(limits)) {
  console.log(name.padEnd(18), metrics.map(pair =>
    pair.map(variant => variant[name].p50.toFixed(3)).join(' -> ')).join(' | '));
}
if (out) writeFileSync(out, JSON.stringify({ node: process.version, limits, list, runs, issues: [...issues] }, null, 2));
for (const issue of issues) console.error(issue);
if (issues.size) process.exitCode = 1;
