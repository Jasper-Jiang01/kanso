import { describe, expect, it } from 'vitest';
import { transformSync } from 'esbuild';
import { compileKanso } from '../src/index';
import * as runtime from '../../core/src/runtime';
import { model } from '../../core/src/model';

describe('@kanso/compiler Oxc AOT Static Lowering', () => {
  it('lowers pure TS builder chains (including Chinese text) to native <template> and atomic CSS', () => {
    const source = `
import { Column, Row, Text, Button, view } from '@kanso/core';

export const CounterView = (m: any) =>
  view(m, (s) =>
    Column({ gap: 12, pad: 16 })
      .surface('card')
      .children(
        Text('你好，Kanso！').heading(2),
        Row({ gap: 8, align: 'center' }).children(
          Text(() => '当前计数：' + s.count).bold(),
          Button('增加').variant('primary').onPress(s.inc)
        )
      )
  );
`;

    const res = compileKanso(source, 'counter.ts');
    expect(res.transformed).toBe(true);
    expect(res.stats.templatesExtracted).toBe(1);
    expect(res.stats.staticNodesEvaporated).toBe(5);
    expect(res.stats.dynamicSlotsBound).toBe(2); // reactive text + onPress
    expect(res.code).toContain('_tpl(');
    expect(res.code).toContain('你好，Kanso！');
    expect(res.code).toContain('_text(');
    expect(res.code).toContain('_on(');
    expect(res.code).not.toContain('Column(');
    expect(res.code).not.toContain('Button(');
    expect(res.css).toContain('._s_card{');
    expect(res.css).toContain('._g_12px{gap:12px}');
    expect(res.css).toContain('._p_16px{padding:16px}');
  });

  it('produces compiled output behaviorally identical to uncompiled runtime mode', () => {
    const source = `
import { Column, Text, Button } from '@kanso/core';

export function makeView(m: { count: number; inc: () => void }) {
  return Column({ gap: 8 }).children(
    Text(() => 'Count: ' + m.count).bold(),
    Button('点击 +1').variant('primary').onPress(m.inc)
  );
}
`;

    const compiled = compileKanso(source, 'equiv.ts');
    expect(compiled.transformed).toBe(true);

    // Strip imports and transform TS -> JS for direct execution in happy-dom
    const runnableSrc = compiled.code.replace(/import\s+[^;]+;/g, '');
    const js = transformSync(runnableSrc, { loader: 'ts', format: 'esm' }).code;
    const moduleBody =
      js
        .replace(/export\s+function\s+makeView/, 'function makeView')
        .replace(/export\s*\{[^}]*\};?/g, '') + '\nreturn makeView;';

    const helperNames = ['_tpl', '_walk', '_text', '_attr', '_class', '_className', '_style', '_on', '_mount'];
    const makeView = new Function(
      ...helperNames,
      moduleBody
    )(...helperNames.map((n) => (runtime as Record<string, unknown>)[n])) as (m: {
      count: number;
      inc: () => void;
    }) => Node;

    const m = model({ count: 0 }).actions((s) => ({
      inc: () => {
        s.count++;
      },
    }));

    const root = document.createElement('div');
    const dispose = runtime.mount(() => makeView(m), root);

    expect(root.querySelector('p')?.textContent).toBe('Count: 0');
    expect(root.querySelector('button')?.textContent).toBe('点击 +1');

    root.querySelector('button')?.click();
    runtime.flushSync();
    expect(root.querySelector('p')?.textContent).toBe('Count: 1');

    dispose();
    m.dispose();
  });

  it('recursively lowers builder trees inside Match and List callbacks', () => {
    const source = `
import { Column, Text, Match, List } from '@kanso/core';

export const Panel = (m: any) =>
  Column().children(
    Match(m.user, {
      loading: () => Text('加载中...'),
      ready: (u: any) => Text(() => u.name).bold()
    }),
    List(
      () => m.items,
      (x: any) => x.id,
      (x: any) => Text(() => x().title)
    )
  );
`;

    const res = compileKanso(source, 'nested.ts');
    expect(res.transformed).toBe(true);
    expect(res.stats.templatesExtracted).toBe(4); // root Column + loading + ready + list item
    expect(res.code).not.toContain('Column(');
    expect(res.code).not.toContain('Text(');
    expect(res.code).toContain('_mount(');
  });

  it('generates valid SourceMaps, lowers hover/responsive/form primitives, and warns on unwrapped model reads', () => {
    const source = `
import { Form, Grid, Input, Checkbox, Button, Text, view } from '@kanso/core';

export const FormView = view({} as any, (m: any) =>
  Form({ gap: 12 })
    .onSubmit(m.save)
    .children(
      Grid({ cols: 1 }).md({ cols: 2, gap: 16 }).children(
        Input().name('user').value(() => m.user).onInput(m.setUser),
        Checkbox().checked(() => m.ok)
      ),
      Button('提交').type('submit').hover({ translateY: -1, opacity: 0.95 }),
      Text(m.unwrappedTitle)
    )
);
`;

    const res = compileKanso(source, 'form-view.ts');
    expect(res.transformed).toBe(true);
    expect(res.map).not.toBeNull();
    expect(res.map?.mappings.length).toBeGreaterThan(0);
    expect(res.code).toContain('_input(');
    expect(res.code).toContain('new FormData(');
    expect(res.css).toContain('@media(min-width:768px)');
    expect(res.css).toContain(':hover{');

    // Verify compile-time reactivity lint warning caught unwrapped `m.unwrappedTitle`
    expect(res.warnings.length).toBe(1);
    expect(res.warnings[0].message).toContain('m.unwrappedTitle');
    expect(res.warnings[0].line).toBe(13);
  });
});
