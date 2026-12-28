import { describe, expect, it } from 'vitest';
import { transformSync } from 'esbuild';
import * as core from '../../core/src/index';
import * as runtime from '../../core/src/runtime';
import { compileKanso } from '../src/index';
import { compileKansoBrowser } from '../src/browser';

// Execute actual imports (including aliases) instead of stripping them in the fixture.
function execute(code: string) {
  const mod = { exports: {} as Record<string, any> };
  const js = transformSync(code, { loader: 'ts', format: 'cjs' }).code;
  new Function('module', 'exports', 'require', js)(mod, mod.exports, (name: string) =>
    name === '@kanso/core/runtime' ? runtime : core
  );
  return mod.exports;
}

for (const compile of [compileKanso, compileKansoBrowser]) {
  describe(compile.name, () => {
    it('resolves lexical bindings while still compiling unshadowed uses', () => {
      const source = `
        import { Text as T, Column, When, For } from '@kanso/core';
        export const label = () => T('ok');
        export function fmt(T: (s:string)=>string) { return T('hello'); }
        export function local({ When, For }: any) { return When(1, For(2, 3)); }
        export function block() {
          { const T = (s: string) => s.toUpperCase(); return T('block'); }
        }
        export const outer = (label: () => string) => Column(label());
      `;
      const result = compile(source);
      const api = execute(result.code);
      expect(api.label().tagName).toBe('P');
      expect(api.fmt((x: string) => x.toUpperCase())).toBe('HELLO');
      expect(api.block()).toBe('BLOCK');
      expect(api.local({When: Math.max, For: Math.min})).toBe(2);
      expect(api.outer(() => 'local').textContent).toBe('local');
    });

    it('avoids collisions with template ids, helper imports and binding temporaries', () => {
      const api = execute(compile(`
        import { Text, Column } from '@kanso/core';
        const _t0 = 42, _tpl = 1, _text = 2;
        export const app = (_r: number, _n0: number) => Column(Text(_t0 + _tpl + _text + _r + _n0));
      `).code);
      expect(api.app(3,4).textContent).toBe('52');
    });

    it('tracks named getters, array-valued expressions and named branch callbacks', () => {
      const api = execute(compile(`
        import { Column, Text, For, When, List, createSignal } from '@kanso/core';
        export const rows = createSignal([{id:1,label:'A'}]);
        export const visible = createSignal(true);
        const body = () => Text('!');
        export const app = () => Column(
          For(rows, r => Text(r.label)), List(rows, r => r.id, r => Text(r.label)),
          For(rows(), r => Text(r.label)), When(visible, body));
      `).code);
      const host = document.createElement('div');
      const dispose = core.mount(api.app, host);
      try {
        expect(host.textContent).toBe('AAA!');
        api.rows.set([{id:1,label:'B'}]);
        api.visible.set(false);
        core.flushSync();
        expect(host.textContent).toBe('BBB');
      } finally {
        dispose();
      }
    });
  });
}
