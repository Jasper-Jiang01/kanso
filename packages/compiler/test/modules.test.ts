import { expect, it, vi } from 'vitest';
import { compileKanso, extractModuleConstants, prepareModuleConstants } from '../src/index';
import { compileKansoBrowser } from '../src/browser';

it('evaluates aliases, local exports, namespaces, default and re-exports against fresh inputs', () => {
  const evaluate = prepareModuleConstants(`
    import prefix, { tone as color } from './base';
    import * as palette from './base';
    export { color as primary };
    export { tone as secondary } from './base';
    export const header = \`\${prefix}-\${palette.tone}\`;
    export default header;
  `);
  for (const tone of ['red','blue']) {
    const resolve = vi.fn(() => ({ tone, default: 'brand' }));
    expect(evaluate(resolve)).toEqual({
      primary: tone, secondary: tone, header: 'brand-'+tone, default: 'brand-'+tone,
    });
    expect(resolve).toHaveBeenCalledTimes(1);
  }
  expect(evaluate()).toEqual({});
});

it('protects explicit exports, skips type-only edges and does not guess ambiguous stars', () => {
  const resolve = vi.fn(() => ({ color: 'red', weight: 3, default: true }));
  expect(extractModuleConstants(`
    import type { A } from './types';
    export type { B } from './types';
    export * from './base';
    export const color = dynamic();
  `, 'barrel.ts', resolve)).toEqual({ weight: 3 });
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(extractModuleConstants(`export * from './one'; export * from './two';
    export const fixed = 0`, 'm.ts', resolve)).toEqual({ fixed: 0 });
});

it('does not propagate writes, unknown spreads, getters, computed names or parse failures', () => {
  const result = extractModuleConstants(`
    import { obj } from './base';
    obj.color = 'blue';
    export { obj };
    export const a = { color: 'red', ...external };
    export const b = { color: 'red', get size() { return read() } };
    export const c = { color: 'red', [key]: 'blue' };
    export let dynamic = 'changing';
  `, 'm.ts', () => ({ obj: { color: 'red' } }));
  expect(result).toEqual({});
  expect(extractModuleConstants('export const broken = ')).toEqual({});
});

for (const compile of [compileKanso, compileKansoBrowser]) {
  it(compile.name+' folds default exports and respects local name shadowing', () => {
    const result = compile(`
      import { Text } from '@kanso/core';
      import title from './tokens';
      export const plain = () => Text(title);
      export const other = (title: string) => Text(title);
    `, 'view.ts', undefined, { resolveImportedConsts: () => ({ default: 'outer' }) });
    expect(result.code).toContain('>outer<');
    expect(result.stats.dynamicSlotsBound).toBe(1);
    expect(result.code).toContain('() => (title)');
  });
}

it('rejects delete and updates made through a chain of aliases', () => {
  expect(extractModuleConstants(`
    import { palette } from './base';
    const alias = palette, ink = alias.ink;
    ink.opacity++;
    export { palette };
    export const icon = { name: 'user' };
    delete icon.name;
  `, 'tokens.ts', () => ({ palette: { ink: { opacity: 0.5 } } }))).toEqual({});
});

for (const compile of [compileKanso, compileKansoBrowser]) {
  it(compile.name+' resolves late declarations per scope without hiding sibling uses', () => {
    const source = `
      import { Text } from '@kanso/core';
      import { label } from './tokens';
      export const sibling = () => Text(label);
      export function inner() {
        const get = () => Text(label);
        const label = dynamic();
        return get();
      }
      export const sameName = (Text: Function) => Text(label);
    `;
    const out = compile(source, 'scope.ts', undefined, { resolveImportedConsts: () => ({ label: 'outer' }) });
    expect(out.code.match(/>outer</g)).toHaveLength(1);
    expect(out.stats.dynamicSlotsBound).toBe(1);
    expect(out.code).toContain('=> Text(label)');
  });
}
