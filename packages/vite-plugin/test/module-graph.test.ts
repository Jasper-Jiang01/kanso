import { expect, it, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { kansoPlugin } from '../src/index';

const src = `import { Text } from '@kanso/core';
  import { label } from './index.js';
  export const app = () => Text(label);`;

function project(command = 'serve') {
  const dir = mkdtempSync(join(tmpdir(), 'kanso-graph-'));
  const plugin = kansoPlugin();
  (plugin.configResolved as Function)({ command });
  (plugin.buildStart as Function)();
  const write = (file: string, contents: string) => {
    const path = join(dir, file);
    writeFileSync(path, contents);
    utimesSync(path, 1000, 1000);
    return path;
  };
  const build = (source = src, name = 'app.ts') =>
    (plugin.transform as Function).call({ warn: vi.fn() }, source, join(dir, name)).code;
  const hot = (file: string) => {
    const invalidateModule = vi.fn();
    (plugin.handleHotUpdate as Function)({ file: join(dir, file), modules: [], server: {
      moduleGraph: { getModuleById: (id: string) => ({ id }), invalidateModule },
    } });
    return invalidateModule.mock.calls.map(([mod]) => mod.id.slice(dir.length + 1));
  };
  return { build, write, hot, dispose: () => rmSync(dir, { recursive: true, force: true }) };
}

it('tracks diamond dependencies on cache hits, prunes old edges and rechecks equal timestamps', () => {
  const { build, write, hot, dispose } = project();
  try {
    write('base.ts', "export const value = 'one'");
    write('a.ts', "export { value as a } from './base'");
    write('b.ts', "export * from './base'");
    write('index.ts', "import { a } from './a'; import { value } from './b'; export const label = `${a}-${value}`");
    expect(build()).toContain('one-one');
    build();
    build(src, 'card.ts');
    expect(hot('base.ts')).toEqual(['app.ts','card.ts']);
    write('base.ts', "export const value = 'two'");
    expect(build()).toContain('two-two');
    write('base.ts', "export const value = 'new'");
    expect(build()).toContain('new-new');
    write('index.ts', "export const label = 'independent'");
    expect(build()).toContain('independent');
    expect(hot('base.ts')).toEqual(['card.ts']);
  } finally { dispose(); }
});

it('recovers after missing files, cycles, deletions and real JS shadowing of .ts', () => {
  const { build, write, hot, dispose } = project();
  try {
    write('index.ts', "export { label } from './missing.js'");
    expect(build()).toContain('() => (label)');
    expect(hot('missing.ts')).toEqual(['app.ts']);
    write('missing.ts', "export { label } from './index.js'");
    expect(build()).toContain('() => (label)');
    write('missing.ts', "export const label = 'resolved'");
    expect(build()).toContain('>resolved<');
    write('missing.js', "export const label = 'other'");
    expect(build()).not.toContain('>resolved<');
    write('index.ts', "export { label } from './now-gone'");
    expect(build()).toContain('() => (label)');
  } finally { dispose(); }
});

it('keeps the original imports and dynamic calls in production while folding named exports', () => {
  const { build, write, dispose } = project('build');
  try {
    write('base.ts', "export const name = 'prod'");
    write('index.ts', "export { name as label } from './base'");
    const output = build();
    expect(output).toContain('>prod<');
    expect(output).toContain('./index.js');
    expect(output).not.toContain('import.meta.hot');
    write('base.ts', 'export const name = read()');
    expect(build()).toContain('() => (label)');
  } finally { dispose(); }
});

it('prefers native JS for extensionless imports and rechecks removal', () => {
  const { build, write, hot, dispose } = project();
  try {
    write('index.ts', "export { label } from './base'");
    const file = write('base.ts', "export const label = 'fallback'");
    expect(build()).toContain('>fallback<');
    const js = write('base.js', "export const label = 'real'");
    expect(hot('base.js')).toEqual(['app.ts']);
    expect(build()).not.toContain('>fallback<');
    rmSync(js);
    expect(build()).toContain('>fallback<');
    rmSync(file);
    expect(build()).toContain('() => (label)');
  } finally { dispose(); }
});

const consumer = `import { Column } from '@kanso/core';
  import { Header as Title } from './index.js';
  export const app = () => Column(Title());`;

it('revalidates re-exported pure views, including tokens, changed barrels and dynamic fallbacks', () => {
  const { build, write, hot, dispose } = project();
  try {
    write('tokens.ts', "export const label = 'first'");
    write('parts.ts', `import { Text } from '@kanso/core'; import { label } from './tokens';
      export default () => Text(label);`);
    write('index.ts', "export { default as Header } from './parts'");
    expect(build(consumer)).toContain('>first<');
    build(consumer);
    expect(hot('tokens.ts')).toEqual(['app.ts']);
    write('tokens.ts', "export const label = 'second'");
    expect(build(consumer)).toContain('>second<');
    write('tokens.ts', "export const label = 'third'");
    expect(build(consumer)).toContain('>third<');
    write('index.ts', "export * from './next'");
    expect(build(consumer)).toContain('Title()');
    write('next.ts', "import { Text } from '@kanso/core'; export function Header() { return Text('next') }");
    expect(build(consumer)).toContain('>next<');
    expect(hot('tokens.ts')).toEqual([]);
    write('next.ts', "import { Text } from '@kanso/core'; export function Header() { tick(); return Text('x') }");
    expect(build(consumer)).toContain('Title()');
    write('next.ts', "export { Header } from './index'");
    expect(build(consumer)).toContain('Title()');
  } finally { dispose(); }
});

it('declines ambiguous stars and respects explicit overrides', () => {
  const { build, write, dispose } = project('build');
  try {
    write('part.ts', "import { Text } from '@kanso/core'; export const Header = () => Text('correct')");
    write('alt.ts', "export const Header = external");
    write('index.ts', "export * from './part'; export * from './alt'");
    expect(build(consumer)).toContain('Title()');
    write('index.ts', "export * from './part'; export { Header } from './alt'");
    expect(build(consumer)).toContain('Title()');
    write('index.ts', "import { Header as MyTitle } from './part'; export { MyTitle as Header }");
    expect(build(consumer)).toContain('>correct<');
  } finally { dispose(); }
});
