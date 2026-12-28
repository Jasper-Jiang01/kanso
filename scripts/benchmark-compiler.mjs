// Run after building the compiler. An optional second checkout enables paired
// timings and byte-for-byte output comparisons against the same source corpus.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { isDeepStrictEqual } from 'node:util';

const files = readdirSync('examples', { recursive: true })
  .filter(f => /[/\\]src[/\\].*\.ts$/.test(f) && !f.includes('node_modules'))
  .sort()
  .map(f => [readFileSync(resolve('examples', f), 'utf8'), f])
  .filter(([source]) => source.includes('@kanso/core'));
if (!files.length) throw new Error('Missing examples');
const rounds = Number(process.env.ROUNDS || 25);
const roots = process.argv[2] ? [process.argv[2], '.'] : ['.'];
console.log(`${files.length} modules, ${rounds} rounds, ${process.version}, ${process.platform}/${process.arch}`);
for (const [entry, name] of [['index', 'compileKanso'], ['browser', 'compileKansoBrowser']]) {
  const variants = await Promise.all(roots.map(async root => {
    const url = pathToFileURL(resolve(root, 'packages/compiler/dist', entry + '.js'));
    const compile = (await import(url))[name];
    const batch = () => files.map(([source, id]) => compile(source, id));
    const output = batch();
    if (output.some(r => r.parseError) || !output.some(r => r.transformed)) throw new Error('Invalid compilation');
    return { root, batch, output, times: [] };
  }));
  let different = false;
  if (variants.length === 2) {
    const [before, after] = variants;
    for (const [i, prev] of before.output.entries()) {
      const next = after.output[i];
      const changes = ['code', 'css', 'rules', 'warnings', 'stats', 'topLevelModels', 'transformed', 'map']
        .filter(k => !isDeepStrictEqual(prev[k], next[k]));
      if (changes.length) {
        console.log(name, files[i][1], 'changed', changes.join(', '));
        different = true;
      }
    }
    if (!different) console.log(name, 'all outputs identical');
    if (different && process.env.STRICT_OUTPUT === '1') process.exitCode = 1;
  }
  for (let i = -5; i < rounds; i++) {
    for (const v of (i % 2 ? [...variants].reverse() : variants)) {
      const start = performance.now();
      v.batch();
      if (i >= 0) v.times.push(performance.now() - start);
    }
  }
  for (const { root, output, times } of variants) {
    times.sort((a, b) => a - b);
    const percentile = p => times[Math.ceil(times.length * p) - 1].toFixed(2);
    const bytes = key => output.reduce((n, o) => n + Buffer.byteLength(o[key]), 0);
    console.log(`${name} ${root} p50 ${percentile(.50)} ms p95 ${percentile(.95)} ms, JS/TS ${bytes('code')} B CSS ${bytes('css')} B`);
  }
}
