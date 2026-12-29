import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

export async function buildViews(root = '.', entry = 'client', inlineViews = true) {
  const dist = (pkg, file = 'index') => resolve(root, 'packages', pkg, 'dist', file + '.js');
  const { kansoPlugin } = await import(pathToFileURL(dist('vite-plugin')));
  const plugin = kansoPlugin({ inlineViews });
  const [bundle] = await build({
    configFile: false, logLevel: 'silent', plugins: [plugin],
    resolve: { alias: {
      '@kanso/core/runtime': dist('core', 'runtime'), '@kanso/core': dist('core'),
      '@kanso/ssr': dist('ssr'),
    } },
    build: { write: false, lib: {
      entry: resolve('scripts/fixtures/views', entry + '.ts'), name: 'ViewBench', formats: ['es'],
    } },
  });
  const chunks = bundle.output.filter(f => f.type === 'chunk');
  assert.equal(chunks.length, 1);
  const code = chunks[0].code;
  const css = bundle.output.filter(f => f.fileName.endsWith('.css')).map(f => f.source).join('');
  const stats = JSON.parse(plugin.load(plugin.resolveId('virtual:kanso-stats'))
    .replace(/^export const kansoStats = /, '').replace(/;$/, ''));
  return { code, css, metrics: { slots: stats.dynamicSlotsBound, gzip: gzipSync(code, {level: 9}).length,
    cssGzip: gzipSync(css, {level: 9}).length } };
}

export const moduleURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
