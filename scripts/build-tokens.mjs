import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

export async function buildTokens(root = '.') {
  const dist = (pkg, entry = 'index') => resolve(root, 'packages', pkg, 'dist', entry + '.js');
  const { kansoPlugin } = await import(pathToFileURL(dist('vite-plugin')));
  const plugin = kansoPlugin();
  const [bundle] = await build({
    configFile: false, logLevel: 'silent', plugins: [plugin],
    resolve: { alias: { '@kanso/core/runtime': dist('core', 'runtime'), '@kanso/core': dist('core') } },
    build: {
      write: false,
      lib: { entry: resolve('scripts/fixtures/tokens/view.ts'), name: 'Tokens', formats: ['es'] },
    },
  });
  const chunks = bundle.output.filter(f => f.type === 'chunk');
  assert.equal(chunks.length, 1);
  const code = chunks[0].code;
  const stats = JSON.parse(plugin.load(plugin.resolveId('virtual:kanso-stats'))
    .replace(/^export const kansoStats = /, '').replace(/;$/, ''));
  return { code, slots: stats.dynamicSlotsBound };
}
