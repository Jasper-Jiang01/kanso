import { expect, it, describe } from 'vitest';
import { compileKanso, createIncrementalCompiler } from '../src/index';
import { compileKansoBrowser, createIncrementalBrowserCompiler } from '../src/browser';
import { mergeLiterals, planWalks } from '../src/optimize';
import type { ElementIR } from '../src/ir';
import { planTemplate } from '../src/template';

it('compacts only adjacent literals and preserves path planning and raw markup', () => {
  const tree: ElementIR = {
    kind: 'element', tag: 'div', void: false, attrs: new Map(), classes: new Set(),
    body: [
      { kind: 'literal', value: '' }, { kind: 'literal', value: '<' }, { kind: 'literal', value: '&' },
      { kind: 'mount', child: { source: 'child()', edits: [] } },
      { kind: 'literal', value: 'after' }, { kind: 'literal', value: '' },
      { kind: 'svgMarkup', value: '<svg/>' },
    ],
  };
  const before = planTemplate(tree);
  mergeLiterals(tree);
  expect(tree.body).toHaveLength(4);
  expect(tree.body[0]).toEqual({ kind: 'literal', value: '<&' });
  mergeLiterals(tree);
  expect(planTemplate(tree)).toEqual(before);
});

it('uses the nearest complete path regardless of binding order and multi-digit indices', () => {
  const paths = new Map([['10,0,2','leaf'],['10,0','child'],['1','other'],['10','parent']]);
  expect(planWalks(paths, 'root', true).map(w => [w.target,w.from,w.suffix])).toEqual([
    ['other','root','1'], ['parent','root','10'], ['child','parent','0'], ['leaf','child','2'],
  ]);
  expect(planWalks(paths, 'root', false)[0].suffix).toBe('10,0,2');
});

const repeated = `import {Text} from '@kanso/core';
  export const first = a => Text(a).pad(5);
  export const second = b => Text(b).pad(5);`;
const imported = `import {Text} from '@kanso/core';
  import {theme} from './tokens';
  export const label = () => Text(theme.title).color(theme.color);`;

for (const [compile, factory] of [
  [compileKanso, createIncrementalCompiler],
  [compileKansoBrowser, createIncrementalBrowserCompiler],
] as const) {
  describe(compile.name, () => {
    it('shares factories without merging effects or changing source-level CSS', () => {
      const a = compile(repeated, 'a.ts');
      const b = compile(repeated, 'a.ts', undefined, { optimize: false });
      expect(a.stats.templatesExtracted).toBe(1);
      expect(b.stats.templatesExtracted).toBe(2);
      expect(a.code.match(/_t0\(\)/g)).toHaveLength(2);
      expect(a.code).toContain('() => (a)');
      expect(a.code).toContain('() => (b)');
      expect(a.css).toBe(b.css);
      expect(a.stats.dynamicSlotsBound).toBe(2);
      expect(compile(repeated,'a.ts',undefined,{devSourceLoc:true}).stats.templatesExtracted).toBe(2);
    });

    it('revalidates missing, mutated, replaced and removed imported constants', () => {
      const cache = factory();
      let theme: {title: string; color: string} | undefined;
      const build = () => cache.compile(imported, 'app.ts', {
        resolveImportedConsts: () => theme && { theme },
      });
      expect(build().code).toContain('theme.title');
      theme = { title: 'Hello', color: 'red' };
      expect(build().code).toContain('Hello');
      theme.title = 'World';
      expect(build().code).toContain('World');
      theme = { ...theme };
      expect(build().css).toContain('color:red');
      theme = undefined;
      expect(build().css).not.toContain('color:red');
      expect(cache.stats).toEqual({ hits: 1, misses: 4, size: 1 });
    });

    it('keeps maps, mutable metadata, options, sessions and changed sources independent', () => {
      const cache = factory();
      const a = cache.compile(repeated, 'a.ts');
      const map = a.map!.toString();
      a.stats.dynamicSlotsBound = 99;
      a.rules[0][0] = 'corrupted';
      a.map!.sources[0] = 'corrupted';
      const hit = cache.compile(repeated, 'a.ts');
      expect(hit.map!.toString()).toBe(map);
      expect(hit.map!.toUrl()).toMatch(/^data:/);
      expect(hit.rules[0][0]).not.toBe('corrupted');
      expect(hit.stats.dynamicSlotsBound).toBe(2);
      expect(cache.compile(repeated, 'a.ts', { optimize: false }).stats.templatesExtracted).toBe(2);
      expect(cache.compile(repeated, 'a.ts', { devSourceLoc: true }).code).toContain('data-k-loc');
      expect(cache.compile(repeated, 'a.ts', { minifyCss: true }).code).toContain('_k0');
      expect(cache.compile(repeated.replace('Text(a)', "Text('new')"), 'a.ts').code).toContain('new');
      expect(cache.stats).toEqual({ hits: 1, misses: 5, size: 1 });
      expect(factory().stats.size).toBe(0);
    });

    it('evicts by recent use and supports targeted invalidation and reset', () => {
      expect(() => factory(0)).toThrow(RangeError);
      const cache = factory(2);
      for (const file of ['a','b','a','c','a','b']) cache.compile(repeated, file+'.ts');
      expect(cache.stats).toEqual({ size: 2, hits: 2, misses: 4 });
      cache.invalidate('a.ts');
      expect(cache.stats.size).toBe(1);
      cache.clear();
      expect(cache.stats).toEqual({ size: 0, hits: 0, misses: 0 });
    });
  });
}
