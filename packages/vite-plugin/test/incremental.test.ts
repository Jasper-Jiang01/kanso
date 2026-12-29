import { expect, it, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { kansoPlugin } from '../src/index';

it('revalidates dependencies with identical timestamps, drops stale HMR edges and resets on build', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kanso-cache-'));
  try {
    const plugin = kansoPlugin();
    (plugin.configResolved as Function)({ command: 'serve' });
    const id = join(dir, 'app.ts');
    const dep = join(dir, 'tokens.ts');
    const write = (value: string) => {
      writeFileSync(dep, `export const title = '${value}'`);
      utimesSync(dep, 1000, 1000);
    };
    const src = `import { Text } from '@kanso/core'; import { title } from './tokens'; export const app=()=>Text(title)`;
    const build = (source = src) => (plugin.transform as Function).call({ warn: vi.fn() }, source, id);
    const mod = { id };
    const invalidateModule = vi.fn();
    const hot = () => (plugin.handleHotUpdate as Function)({
      file: dep, modules: [], server: { moduleGraph: { getModuleById: () => mod, invalidateModule } },
    });
    write('one');
    const first = build();
    expect(first.code).toContain('one');
    expect(build().code).toEqual(first.code);
    write('two');
    expect(build().code).toContain('two');
    expect(hot()).toEqual([mod]);
    expect(invalidateModule).toHaveBeenCalledOnce();
    build(src.replace("import { title } from './tokens';", "const title='three';"));
    expect(hot()).toBeUndefined();
    expect(build().code).toContain('two');
    (plugin.buildStart as Function)();
    expect(hot()).toBeUndefined();
    expect(build().code).toContain('two');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
