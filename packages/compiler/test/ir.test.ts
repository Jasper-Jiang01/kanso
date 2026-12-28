import { describe, expect, it } from 'vitest';
import { transformSync } from 'esbuild';
import * as core from '../../core/src/index';
import * as runtime from '../../core/src/runtime';
import { compileKanso, AtomicCssSheet } from '../src/index';
import { compileKansoBrowser } from '../src/browser';
import type { ElementIR, Operation } from '../src/ir';
import { planTemplate } from '../src/template';

const element = (...body: Operation[]): ElementIR => ({
  kind: 'element', tag: 'div', attrs: new Map(), classes: new Set(), void: false, body,
});
const value = { source: 'state.msg', accessor: false };

it('plans a cloneable tree without code callbacks, counting parsed nodes and slot delimiters', () => {
  const tree = element(
    { kind: 'literal', value: '<&' }, { kind: 'literal', value: '' }, { kind: 'literal', value: '>' },
    { kind: 'mount', child: { source: 'child()', edits: [] } }, { kind: 'mount', child: { source: 'other()', edits: [] } },
    element({ kind: 'text', value }, { kind: 'event', name: 'click', handler: 'tap' })
  );
  tree.attrs.set('title', '"&');
  const plan = planTemplate(structuredClone(tree));
  expect(plan.html).toBe('<div title="&quot;&amp;">&lt;&amp;&gt;<!--k--><!--/k--><!--k--><!--/k--><div> </div></div>');
  expect(plan.bindings.map(b => [b.binding.kind, b.path])).toEqual([
    ['mount', [2]], ['mount', [4]], ['text', [5, 0]], ['event', [5]],
  ]);
  expect(plan.nodes).toBe(2);
  expect(planTemplate(tree)).toEqual(plan);
});

it('rejects an attribute with no matching picture element', () => {
  expect(() => planTemplate(element({ kind: 'attr', name: 'alt', target: 'picturePart', value })))
    .toThrow('Missing picture part');
});

function run(code: string) {
  const mod = { exports: {} as Record<string, any> };
  const js = transformSync(code, { loader: 'ts', format: 'cjs' }).code;
  new Function('module', 'exports', 'require', js)(mod, mod.exports, (name: string) =>
    name === '@kanso/core/runtime' ? runtime : core
  );
  const host = document.body.appendChild(document.createElement('main'));
  const stop = core.mount(mod.exports.app, host);
  return { host, ...mod.exports, dispose() {
    stop();
    mod.exports.state.dispose();
    host.remove();
  } } as { host: HTMLElement; state: any; log: string[]; dispose(): void };
}

// Use explicit accessors for the reference builder. Compare observable DOM,
// identity and lifecycle events, independently of atomic class names/anchors.
const source = `
  import { model, Column, Text, Button, Input, When, For } from '@kanso/core';
  export const state = model({ text: 'A', visible: true, rows: [{id: 1, v:'x'}, {id: 2, v:'y'}] });
  export const log: string[] = [];
  function track(el, v) {
    log.push(el.tagName + ':' + v);
    return { update(next) { log.push(next); }, destroy() { log.push('end'); } };
  }
  export const app = () => Column(
    'a', '', 'b',
    Input().value(() => state.text).onInput(v => state.text = v),
    Button('toggle').click(() => { state.visible = !state.visible; }),
    When(() => state.visible,
      () => Text(() => state.text).attr('title', () => state.text).use(track, () => state.text),
      () => Text('off')),
    For(() => state.rows, 'id', (r, index) => Text(() => index() + r.v).attr('data-row', () => r.id)),
    Text(() => state.text).width(() => state.text.length + 1).opacity(() => state.visible ? 1 : 0)
  );
`;

function trace(code: string) {
  const { host, state, log, dispose } = run(code);
  const first = host.querySelector('[data-row="1"]');
  const input = host.querySelector('input')!;
  const snapshots: unknown[] = [];
  function snapshot() {
    core.flushSync();
    const tail = host.querySelector('p:last-child') as HTMLElement;
    snapshots.push([host.textContent, input.value, host.querySelector('[title]')?.getAttribute('title'),
      tail.style.width, tail.style.opacity, !!first && host.querySelector('[data-row="1"]') === first, [...log]]);
  }
  try {
    snapshot();
    input.value = 'abc';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    snapshot();
    state.rows[0].v = 'Z';
    state.rows.reverse();
    host.querySelector('button')!.click();
    snapshot();
    state.rows.splice(0, 1);
    state.visible = true;
    snapshot();
  } finally { dispose(); }
  return { snapshots, log, remaining: host.childNodes.length };
}

for (const compile of [compileKanso, compileKansoBrowser]) {
  describe(compile.name, () => {
    it('matches the uncompiled builder through edits, reorders, branch replacement and disposal', () => {
      const result = compile(source);
      expect(result.stats.dynamicSlotsBound).toBeGreaterThan(8);
      const reference = trace(source);
      expect(reference.snapshots[2]).toEqual(['abtoggleoff0y1Zabc', 'abc', undefined, '4px', '0', true, ['P:A', 'abc', 'end']]);
      expect(reference.log.at(-1)).toBe('end');
      expect(reference.remaining).toBe(0);
      expect(trace(result.code)).toEqual(reference);
      expect(trace(compile(source, 'raw.ts', undefined, { optimize: false }).code)).toEqual(reference);
    });

    it('matches explicit runtime getters when the compiler supplies the reactive wrappers', () => {
      const shorthand = source
        .replaceAll('() => state.', 'state.')
        .replaceAll('() => index()', 'index()');
      const result = compile(shorthand);
      expect(result.code).toContain('_read(');
      expect(trace(result.code)).toEqual(trace(source));
    });

    it('keeps nested CSS in source order, including minified class allocation', () => {
      const sheet = new AtomicCssSheet({ minify: true });
      const result = compile(`
        import { Column, Text, When } from '@kanso/core';
        export const app = flag => Column(When(flag, Text('a').color('red')), Text('b').color('blue'));
      `, 'style.ts', sheet);
      expect(result.css).toMatch(/color:red[^]*color:blue/);
      expect(result.code).toContain('_Match(');
    });

    it('preserves targets after merged literals and picture source elements', () => {
      const result = compile(`
        import { model, Column, Picture, Svg, Text } from '@kanso/core';
        export const state = model({ value: 'a' });
        export const app = () => Column('', 'x', 'y',
          Picture(state.value, { dark: state.value, mobile: 'm' }).alt(state.value),
          Svg('<svg></svg>'), Text(state.value));
      `);
      const {host, state, dispose} = run(result.code);
      try {
        state.value = 'new';
        core.flushSync();
        expect(host.querySelector('source')?.getAttribute('srcset')).toBe('new');
        expect(host.querySelectorAll('source')[1].getAttribute('srcset')).toBe('m');
        expect(host.querySelector('img')?.getAttribute('src')).toBe('new');
        expect(host.querySelector('img')?.alt).toBe('new');
        expect(host.querySelector('svg')).not.toBeNull();
        expect(host.textContent).toBe('xynew');
      } finally { dispose(); }
    });

    it('discards nested plans when a parent falls back', () => {
      const result = compile(`
        import { Column, Text, When } from '@kanso/core';
        export const app = flag => Column(When(flag, Text('child'))).unsupported();
      `);
      expect(result.stats.templatesExtracted).toBe(1);
      expect(result.stats.staticNodesEvaporated).toBe(1);
      expect(result.code).toContain('Column(_Match(');
      expect(result.code).not.toContain('_mount');
    });

    it('lowers each options callback once with explicit or shorthand sources', () => {
      const callbacks = `
        import { Dialog, VirtualList, Text, Column } from '@kanso/core';
        export function app(items, open) {
          return Column(
            Dialog({open: () => open, content: () => Text('one')}),
            VirtualList({items: () => items, renderItem: r => Text(r.v)}),
            Dialog({open, content: () => Text('two')}),
            VirtualList({items, renderItem: r => Text(r.x)})
          );
        }
      `;
      const result = compile(callbacks);
      // Both virtual rows use the same HTML but bind distinct expressions.
      expect(compile(callbacks, 'callbacks.ts', undefined, { optimize: false }).stats.templatesExtracted).toBe(5);
      expect(result.stats.templatesExtracted).toBe(4);
      expect(result.stats.dynamicSlotsBound).toBe(6);
      expect(result.code).toContain('items: _read(');
      expect(result.code).toContain('open: _read(');
    });

    it('keeps a fallback chain intact without leaking helpers or counting abandoned bindings', () => {
      const result = compile(`
        import { Input, Text } from '@kanso/core';
        export const form = v => Input().value(v).onInput(save).unknown();
        export const title = () => Text('ok');
      `);
      expect(result.code).toContain('Input().value(v).onInput(save).unknown()');
      expect(result.code).not.toContain('_input,');
      expect(result.code).not.toContain('_attr');
      expect(result.stats.dynamicSlotsBound).toBe(0);
    });
  });
}
