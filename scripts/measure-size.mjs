// Run after building packages. --baseline <checkout> reports historical
// measurements with the same toolchain without applying today's budgets.
import { build } from 'esbuild';
import { build as viteBuild } from 'vite';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkSizes } from './performance-policy.mjs';

const { values: { baseline, json } } = parseArgs({
  options: { json: { type: 'boolean' }, baseline: { type: 'string' } },
});
const root = baseline ? resolve(baseline) : fileURLToPath(new URL('../', import.meta.url));
const sizes = {};
function record(label, contents) {
  // Separate resources are compressed independently by the server.
  const total = sizes[label] ??= { raw: 0, gzip: 0, brotli: 0 };
  const code = Buffer.from(contents);
  total.raw += code.length;
  total.gzip += gzipSync(code, { level: 9 }).length;
  total.brotli += brotliCompressSync(code, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).length;
}

async function measure(label, entry, external = [], exports) {
  const input = exports
    ? { stdin: { contents: `export { ${exports} } from './packages/core/src/runtime.ts'`, resolveDir: root } }
    : { entryPoints: [join(root, 'packages', entry + '.ts')] };
  const result = await build({
    ...input, bundle: true, minify: true, format: 'esm', target: 'es2022',
    write: false, treeShaking: true, external,
  });
  record(label, result.outputFiles[0].contents);
}

await measure('runtime', 'core/src/runtime');
await measure('signals', null, [], 'createSignal, createEffect, batch');
await measure('text', null, [], '_tpl, _walk, _text, mount, createSignal');
await measure('model', 'core/src/model');
await measure('virtual', 'core/src/virtual', ['./signal.js', './dom.js']);
await measure('router', 'router/src/index', ['@kanso/core/runtime']);
await measure('devtools', 'devtools/src/index', ['@kanso/core/runtime']);
await measure('testing', 'testing/src/index', ['@kanso/core']);
await measure('ssr', 'ssr/src/index', ['@kanso/core']);
await measure('ui', 'ui/src/index', ['@kanso/core']);
await measure('core', 'core/src/index');

const dist = (pkg, name = 'index') => join(root, 'packages', pkg, 'dist', name + '.js');
const { kansoPlugin } = await import(pathToFileURL(dist('vite-plugin')));
const { scaffoldKansoProject } = await import(pathToFileURL(dist('create-kanso')));
async function app(label, dir, lib) {
  const builds = await viteBuild({
    root: dir, configFile: false, logLevel: 'silent', plugins: [kansoPlugin()],
    resolve: { alias: {
      '@kanso/core/runtime': dist('core', 'runtime'), '@kanso/core': dist('core'),
      '@kanso/router': dist('router'), '@kanso/devtools': dist('devtools'),
    } },
    build: { write: false, lib },
  });
  for (const { output } of [builds].flat()) {
    for (const file of output) {
      if (file.type === 'chunk') record(label + '.js', file.code);
      else if (file.fileName.endsWith('.css')) record(label + '.css', file.source);
    }
  }
}
const widget = mkdtempSync(join(tmpdir(), 'kanso-size-'));
try {
  scaffoldKansoProject({ targetDir: widget, projectName: 'my-widget', template: 'widget' });
  await app('widget', widget, {
    entry: join(widget, 'src/widget.ts'), name: 'KansoWidget', fileName: 'widget', formats: ['es'],
  });
} finally {
  rmSync(widget, { recursive: true, force: true });
}
await app('demo', join(root, 'examples/demo'));

if (json) console.log(JSON.stringify(sizes));
else for (const [name, {raw, gzip, brotli}] of Object.entries(sizes)) {
  console.log(`${name.padEnd(14)} raw: ${raw} B | gzip: ${gzip} B | br: ${brotli} B`);
}
if (!baseline) {
  for (const issue of checkSizes(sizes)) {
    console.error(issue);
    process.exitCode = 1;
  }
}
