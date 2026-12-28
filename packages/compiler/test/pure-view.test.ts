import { expect, it, vi } from 'vitest';
import { AtomicCssSheet, compileKanso, createIncrementalCompiler, prepareModuleConstants } from '../src/index';
import { compileKansoBrowser } from '../src/browser';

const imports = `import { Row, Text as T } from '@kanso/core';\n`;
const view = (source: string, key = 'View') =>
  prepareModuleConstants(imports + source, 'src/parts.ts').view(key, () => undefined, () => undefined);
const caller = `import { Column } from '@kanso/core';
import Title, { View as Copy } from './parts';
export const app = () => Column(Title(), Copy(), Copy());`;
const parts = `export const View = () => Row(T('A&B')).pad(4);
export default function Title() { return T('Title'); }`;

for (const compile of [compileKanso, compileKansoBrowser]) {
  it(compile.name + ' clones static nodes, preserves the module and remaps CSS', () => {
    const resolveImportedView = vi.fn((_spec: string, _id: string, name: string) => view(parts, name));
    const sheet = new AtomicCssSheet({ minify: true });
    sheet.pad(12);
    const result = compile(caller, 'app.ts', sheet, { resolveImportedView, devSourceLoc: true });
    expect(result.stats.dynamicSlotsBound).toBe(0);
    expect(result.code.match(/A&amp;B/g)).toHaveLength(2);
    expect(result.code).toContain('>Title<');
    expect(result.code).toContain('src/parts.ts:2');
    expect(result.code).toContain('_k1');
    expect(sheet.toCss()).toContain('._k1{padding:4px}');
    expect(result.code.match(/import "\.\/parts";/g)).toHaveLength(1);
    expect(resolveImportedView).toHaveBeenCalledTimes(2);
    expect(compile(caller, 'app.ts', undefined, { resolveImportedView, optimize: false })
      .stats.dynamicSlotsBound).toBe(3);
    expect(resolveImportedView).toHaveBeenCalledTimes(2);
  });

  it(compile.name + ' leaves shadows, arguments and optional calls intact', () => {
    const resolveImportedView = vi.fn(() => view(parts));
    const result = compile(caller.replace('() => Column(Title(), Copy(), Copy())',
      '(Copy) => Column(Title(tick()), Copy(), Title?.())'), 'app.ts', undefined, { resolveImportedView });
    expect(result.stats.dynamicSlotsBound).toBe(3);
    expect(result.code).toContain('tick()');
    expect(resolveImportedView).not.toHaveBeenCalled();
  });
}

it.each([
  'export const View = (x = tick()) => T(x)',
  'export async function View() { return T("x"); }',
  'export function* View() { return T("x"); }',
  'export function View() { tick(); return T("x"); }',
  'export const View = () => T(read())',
  'export const View = () => T(() => state.name)',
  'export const View = () => T("x", tick())',
  'export const View = () => T("x").bold(tick())',
  'export const View = () => T("x").click(fn)',
  'export const View = () => T("x").ref(fn)',
  'export const View = () => T("x").as("tr")',
  'export const View = () => T("x").hover({opacity: 0.5})',
  'export const View = () => Row({get gap() { return tick() }}, T("x"))',
  'export const View = function T() { return T("x") }',
  'export function View() { return T("x"); } View = other',
  'export function View() { return T("x"); } ({ current: View } = state)',
  'export function View() { return T("x"); } [View] = actions',
  'export function View() { return T("x"); } for (View of actions) {}',
  'const a = { label: "x" }; a.label = "y"; export const View = () => T(a.label)',
  'export const View = () => Row(' + Array(64).fill('T("x")').join(',') + ')',
])('declines unsafe or oversized view %s', source => {
  expect(view(source)).toBeUndefined();
});

it('limits expanded tokens and repeated calls per consumer', () => {
  expect(view('const big = "' + 'x'.repeat(17000) + '"; export const View = () => T(big)')).toBeUndefined();
  const calls = Array(33).fill('Copy()').join(',');
  const result = compileKanso(caller.replace('Title(), Copy(), Copy()', calls), 'app.ts', undefined,
    { resolveImportedView: () => view(parts) });
  expect(result.stats.dynamicSlotsBound).toBe(1);
});

it('revalidates misses, rules and literal changes even when the consumer is unchanged', () => {
  const compiler = createIncrementalCompiler();
  let current = 'export const View = () => T(read())';
  const run = () => compiler.compile(caller, 'app.ts', { resolveImportedView: (_, __, key) => view(current, key) });
  expect(run().stats.dynamicSlotsBound).toBe(3);
  current = parts;
  expect(run().stats.dynamicSlotsBound).toBe(0);
  run();
  current = parts.replace('pad(4)', 'pad(6)');
  expect(run().rules.some(([, css]) => css === 'padding:6px')).toBe(true);
  current = parts.replace('A&B', 'updated');
  expect(run().code).toContain('updated');
  expect(compiler.stats).toEqual({ hits: 1, misses: 4, size: 1 });
});
