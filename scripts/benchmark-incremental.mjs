// Run after building one or both checkouts. All variants use the same files.
// Each measurement is a complete batch, including defensive cache copies.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setImmediate } from 'node:timers/promises';

const rounds = Number(process.env.ROUNDS || 20);
const ssrOnly = process.env.SSR_ONLY === '1';
const files = readdirSync('examples', { recursive: true })
  .filter(f => /[/\\]src[/\\].*\.ts$/.test(f) && !f.includes('node_modules'))
  .sort()
  .map(f => resolve('examples', f))
  .map(id => [readFileSync(id, 'utf8'), id])
  .filter(([source]) => source.includes('@kanso/core'));
const edit = files.findIndex(([, id]) => id === resolve('examples/demo/src/views/app.ts'));
assert(edit >= 0 && rounds > 0);
const roots = process.argv[2] ? [process.argv[2], '.'] : ['.'];
const variants = await Promise.all(roots.map(async root => {
  const load = (pkg, entry = 'index') =>
    import(pathToFileURL(resolve(root, 'packages', pkg, 'dist', entry + '.js')));
  const compiler = await load('compiler');
  const browser = await load('compiler', 'browser');
  const plugin = (await load('vite-plugin')).kansoPlugin();
  plugin.configResolved({ command: 'serve' });
  plugin.buildStart();
  const core = await load('core');
  const ssr = await load('ssr');
  const token = core.createToken();
  const output = files.map(([source, id]) => compiler.compileKanso(source, id));
  const walks = output.flatMap(r => [...r.code.matchAll(/_walk\(\w+, \[([\d,]+)\]\)/g)]);
  const session = compiler.createIncrementalCompiler?.();
  const build = (code, id) => session ? session.compile(code, id) : compiler.compileKanso(code, id);
  for (const [i, [source, id]] of files.entries()) {
    const result = build(source, id);
    assert.deepEqual(result, output[i]);
    if (session) assert.deepEqual(session.compile(source, id), output[i]);
  }
  return {
    root, output, session, browser, compiler,
    unoptimized: (source, id) => compiler.compileKanso(source, id, undefined, { optimize: false }),
    totals: {
      walkCalls: walks.length,
      walkIndices: walks.reduce((n, match) => n + match[1].split(',').length, 0),
      templates: output.reduce((n, r) => n + r.stats.templatesExtracted, 0),
      codeBytes: output.reduce((n, r) => n + Buffer.byteLength(r.code), 0),
      cssBytes: output.reduce((n, r) => n + Buffer.byteLength(r.css), 0),
    },
    workloads: {
      nodeUncached: () => { for (const [source,id] of files) compiler.compileKanso(source, id); },
      browserUncached: () => { for (const [source,id] of files) browser.compileKansoBrowser(source, id); },
      unchanged: () => { for (const [source,id] of files) build(source, id); },
      viteOneEdit: round => {
        files.forEach(([source,id],i) => plugin.transform.call({ warn() {} },
          i === edit ? source + '\n// revision ' + round : source, id));
      },
      signal20k: () => {
        const value = core.createSignal(0);
        const left = core.createDerived(() => value() + 1);
        const right = core.createDerived(() => value() * 2);
        let sink = 0;
        const stop = core.createEffect(() => { sink = left() + right(); });
        for (let i = 1; i <= 20000; i++) core.batch(() => value.set(i));
        assert.equal(sink, 60001);
        stop();
      },
      syncSSR500: () => {
        for (let i = 0; i < 500; i++) {
          ssr.renderToString(() => core.Column(core.Text(i), core.Button('action')));
        }
      },
      asyncSSR32: async () => {
        const loading = core.createSignal('loading');
        const requests = Array.from({ length: 32 }, (_, id) => {
          const res = { get status() { return loading(); }, data: id, refetch() {} };
          return ssr.renderSSRAsync(() => core.Column(core.Text('shell'),
            core.Match(res, { ready: n => core.Text(core.inject(token) + '/' + n) })), {
            models: { request: { res } }, provide: [[token, 'user'+id]], includeBaseCss: false,
          });
        });
        await setImmediate();
        loading.set('ready');
        const results = await Promise.all(requests);
        results.forEach(({ html }, i) => assert(html.includes('user'+i+'/'+i)));
      },
    },
    measurements: {},
  };
}));

// A CI baseline may predate the IR or intentionally emit different code.
// Cache equivalence and runtime assertions above apply to both builds.
if (variants.length === 2 && process.env.KANSO_TIMING_ONLY !== '1') {
  const [old, next] = variants;
  const sheets = variants.map(v => new v.compiler.AtomicCssSheet({ minify: true }));
  old.output.forEach((prev, i) => {
    const [source, id] = files[i];
    const [before, after] = variants.map((v, n) => v.compiler.compileKanso(source, id, sheets[n]));
    assert.deepEqual(after.rules, before.rules, id);
    assert.equal(after.css, before.css, id);
    const current = next.output[i];
    for (const key of ['css','rules','warnings','topLevelModels','transformed']) {
      assert.deepEqual(current[key], prev[key], files[i][1] + ' ' + key);
    }
    assert.equal(current.stats.dynamicSlotsBound, prev.stats.dynamicSlotsBound);
    // Confirm an unchanged implementation is still available for A/B testing.
    if (!old.session) {
      const control = next.unoptimized(source, id);
      const oldBrowser = old.browser.compileKansoBrowser(source, id);
      const newBrowser = next.browser.compileKansoBrowser(source, id, undefined, { optimize: false });
      assert.deepEqual(newBrowser, oldBrowser, id);
      const optimized = next.browser.compileKansoBrowser(source, id);
      assert.equal(optimized.css, oldBrowser.css, id);
      assert.equal(optimized.stats.dynamicSlotsBound, oldBrowser.stats.dynamicSlotsBound, id);
      assert.equal(control.code === prev.code, true, id);
      assert.deepEqual(control.stats, prev.stats);
      assert.equal(control.map?.toString() === prev.map?.toString(), true, id);
    }
  });
}
for (const key of Object.keys(variants[0].workloads)) {
  if (ssrOnly && !key.includes('SSR')) continue;
  const samples = variants.map(() => []);
  for (let i = -5; i < rounds; i++) {
    for (const v of i % 2 ? [...variants].reverse() : variants) {
      const start = performance.now();
      await v.workloads[key](i);
      const elapsed = performance.now() - start;
      if (i >= 0) samples[variants.indexOf(v)].push(elapsed);
    }
  }
  variants.forEach((v, i) => {
    const times = [...samples[i]].sort((a,b) => a-b);
    const percentile = p => +times[Math.ceil(p*times.length)-1].toFixed(3);
    v.measurements[key] = { p50: percentile(0.50), p95: percentile(0.95), samplesMs: samples[i].map(n => +n.toFixed(5)) };
  });
}
console.log(JSON.stringify({
  node: process.version, platform: process.platform, arch: process.arch,
  rounds, warmup: 5, modules: files.length, unit: 'ms/batch',
  variants: variants.map(({root, totals, measurements, session}) => ({
    root, totals, measurements, cache: session?.stats,
  })),
}));
