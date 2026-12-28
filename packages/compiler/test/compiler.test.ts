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
      Text('StaticCheck').pad(m.unwrappedPad)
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

    // Verify compile-time reactivity lint warning caught unwrapped `m.unwrappedPad` on static-only modifier
    expect(res.warnings.length).toBe(1);
    expect(res.warnings[0].message).toContain('m.unwrappedPad');
    expect(res.warnings[0].line).toBe(13);
  });

  it('auto-wraps reactive expressions without () =>, lowers variadic children, .css({...}), and List item property reads', () => {
    const source = `
import { Column, Row, Text, Badge, Button, Match, List, view } from '@kanso/core';

export function makeCleanView(m: any) {
  return view(m, (s: any) =>
    Column({ gap: 12 },
      Row({ gap: 8, align: 'center' },
        Text(\`共 \${s.total} 件\`).bold(),
        Badge(s.active ? '生效中' : '未激活').bg(s.active ? '#ff5000' : '#cccccc')
      ),
      Match(s.total > 0, {
        then: () => List(
          s.items,
          (it: any) => it.id,
          (it: any) => Row({ gap: 6 },
            Text(it.title),
            Text(\`¥\${it.origin}\`).css({ textDecoration: 'line-through', top: s.offsetTop, opacity: 0.7 })
          )
        )
      }),
      Button('提交').disabled(s.submitting)
    )
  )();
}
`;
    const res = compileKanso(source, 'clean-view.ts');
    expect(res.transformed).toBe(true);
    expect(res.warnings).toEqual([]); // zero false-positive warnings on auto-reactive slots!
    expect(res.code).toContain('_tpl(');
    expect(res.code).toContain('() => (`共 ${s.total} 件`)');
    expect(res.code).toContain('() => (s.total > 0)');
    expect(res.code).toContain('() => (s.items)');
    expect(res.code).toContain('() => (it.title)');
    expect(res.css).toContain('text-decoration:line-through');
    expect(res.css).toContain('opacity:0.7');

    // Execute the AOT-compiled output directly in happy-dom and verify O(1) reactive DOM updates!
    const runnableSrc = res.code.replace(/import\s+[^;]+;/g, '');
    const js = transformSync(runnableSrc, { loader: 'ts', format: 'esm' }).code;
    const moduleBody =
      js
        .replace(/export\s+function\s+makeCleanView/, 'function makeCleanView')
        .replace(/export\s*\{[^}]*\};?/g, '') + '\nreturn makeCleanView;';

    const helperNames = ['_tpl', '_walk', '_text', '_attr', '_class', '_style', '_on', '_mount', 'Match', 'List', 'view'];
    const makeCleanView = new Function(
      ...helperNames,
      moduleBody
    )(...helperNames.map((n) => (runtime as Record<string, unknown>)[n])) as (m: any) => runtime.Renderable;

    const m = model({
      total: 1,
      active: true,
      submitting: false,
      offsetTop: 58,
      items: [{ id: 1, title: '淘宝好物', origin: 199 }],
    }).actions((s) => ({
      mutate() {
        s.total = 2;
        s.active = false;
        s.submitting = true;
        s.offsetTop = 72;
        s.items = [{ id: 1, title: '天猫旗舰好物', origin: 299 }];
      },
    }));

    const root = document.createElement('div');
    const dispose = runtime.mount(() => makeCleanView(m), root);

    expect(root.textContent).toContain('共 1 件');
    expect(root.textContent).toContain('生效中');
    expect(root.textContent).toContain('淘宝好物');
    expect(root.textContent).toContain('¥199');
    expect((root.querySelector('button') as HTMLButtonElement).disabled).toBe(false);
    const strikeEl = Array.from(root.querySelectorAll('p')).find((p) => p.textContent === '¥199') as HTMLElement;
    expect(strikeEl.style.top).toBe('58px');

    m.mutate();
    runtime.flushSync();

    expect(root.textContent).toContain('共 2 件');
    expect(root.textContent).toContain('未激活');
    expect(root.textContent).toContain('天猫旗舰好物');
    expect(root.textContent).toContain('¥299');
    expect((root.querySelector('button') as HTMLButtonElement).disabled).toBe(true);
    expect(strikeEl.style.top).toBe('72px');

    dispose();
    m.dispose();
  });

  it('handles SpreadElement (...arr.map) in .children(), dynamic .alt(), and preserves full chain on unknown modifier fallback', () => {
    const source = `
import { Row, Image, Text } from '@kanso/core';

export const Gallery = (items: Array<{ src: string; title: string }>, dynPad: number) =>
  Row({ gap: 8 }).children(
    ...items.map((it) => Image(it.src).width(80).alt(it.title)),
    Text('Fallback').pad(dynPad).bold()
  );
`;

    const res = compileKanso(source, 'gallery.ts');
    expect(res.transformed).toBe(true);
    // SpreadElement argument unwrapped cleanly (no `_mount(t, ...items.map)`!)
    expect(res.code).not.toContain(', ...items.map');
    expect(res.code).toContain('_attr(');
    // Fallback chain `Text('Fallback').pad(dynPad).bold()` kept intact without lowering partial prefix!
    expect(res.code).toContain("Text('Fallback').pad(dynPad).bold()");
  });

  it('pre-resolves _walk pointers before _mount mutations so sibling slots never shift', () => {
    const source = `
import { Column, Text, Button } from '@kanso/core';

export function makeComposite(subView: () => any, label: () => string, onTap: () => void) {
  return Column().children(
    subView(),
    Text(label),
    Button('Tap').onPress(onTap)
  );
}
`;
    const compiled = compileKanso(source, 'composite.ts');
    expect(compiled.transformed).toBe(true);

    const runnableSrc = compiled.code.replace(/import\s+[^;]+;/g, '');
    const js = transformSync(runnableSrc, { loader: 'ts', format: 'esm' }).code;
    const moduleBody =
      js
        .replace(/export\s+function\s+makeComposite/, 'function makeComposite')
        .replace(/export\s*\{[^}]*\};?/g, '') + '\nreturn makeComposite;';

    const helperNames = ['_tpl', '_walk', '_text', '_attr', '_class', '_className', '_style', '_on', '_mount'];
    const makeComposite = new Function(
      ...helperNames,
      moduleBody
    )(...helperNames.map((n) => (runtime as Record<string, unknown>)[n])) as Function;

    let tapped = 0;
    const root = document.createElement('div');
    const dispose = runtime.mount(
      () =>
        makeComposite(
          () => [document.createElement('header'), document.createElement('section')],
          () => 'DynamicFooter',
          () => tapped++
        ),
      root
    );

    expect(root.querySelector('p')?.textContent).toBe('DynamicFooter');
    root.querySelector('button')?.click();
    expect(tapped).toBe(1);
    dispose();
  });

  it('evaporates Pythonic conversational When, For, Spacer, and word modifiers to zero-overhead runtime primitives', () => {
    const source = `
import { Column, Row, Text, Badge, Button, Spacer, When, For, view } from '@kanso/core';

export function makePythonicView(m: any) {
  return view(m, (s: any) =>
    Column({ gap: 10 },
      Row(
        Text('订单结算').bold(),
        Spacer(),
        Button('清空').ghost().pill().click(s.clear)
      ).between(),
      When(
        s.items.length > 0,
        For(s.items, (item: any) =>
          Row(
            When(item.vip, Badge('天猫')),
            Text(item.title),
            Spacer(),
            Text(\`¥\${item.origin}\`).muted().strike()
          ).card().pad(10).middle()
        ),
        Text('暂无商品').muted()
      )
    )
  )();
}
`;
    const res = compileKanso(source, 'pythonic.ts');
    expect(res.transformed).toBe(true);
    expect(res.warnings).toEqual([]);
    // `When` and `For` evaporate into `_Match` and `_List` from `@kanso/core/runtime`!
    expect(res.code).not.toContain('When(');
    expect(res.code).not.toContain('For(');
    expect(res.code).toContain('_Match(');
    expect(res.code).toContain('_List(');
    expect(res.css).toContain('._strike{text-decoration:line-through}');
    expect(res.css).toContain('._ju_between{justify-content:space-between}');
    expect(res.css).toContain('._v_ghost{');
  });

  it('mounts dynamic <option> children before setting <select> .value() and unwraps Signal identifiers in .value(sig)', async () => {
    const source = `
import { Column, Input, Select, Option, createSignal } from '@kanso/core';

export function makeSelectAndInput(opts: Array<{ id: string; label: string }>) {
  const selected = createSignal('doing');
  const draft = createSignal('initial');
  const view = Column(
    Select()
      .value(selected)
      .children(...opts.map((o) => Option(o.id, o.label))),
    Input().value(draft)
  );
  return { view, selected, draft };
}
`;
    const compiled = compileKanso(source, 'select-order.ts');
    expect(compiled.transformed).toBe(true);

    const runnableSrc = compiled.code.replace(/import\s+[^;]+;/g, '');
    const js = transformSync(runnableSrc, { loader: 'ts', format: 'esm' }).code;
    const moduleBody =
      js
        .replace(/export\s+function\s+makeSelectAndInput/, 'function makeSelectAndInput')
        .replace(/export\s*\{[^}]*\};?/g, '') + '\nreturn makeSelectAndInput;';

    const helperNames = ['_tpl', '_walk', '_text', '_attr', '_class', '_style', '_on', '_mount', 'createSignal', 'Option'];
    const { Option: runtimeOption } = await import('../../core/src/primitives');
    const makeSelectAndInput = new Function(
      ...helperNames,
      moduleBody
    )(
      ...helperNames.map((n) =>
        n === 'Option' ? runtimeOption : (runtime as Record<string, unknown>)[n]
      )
    ) as Function;

    const root = document.createElement('div');
    let bundle!: { view: Node; selected: runtime.Signal<string>; draft: runtime.Signal<string> };
    const dispose = runtime.mount(() => {
      bundle = makeSelectAndInput([
        { id: 'backlog', label: '待规划' },
        { id: 'doing', label: '进行中' },
        { id: 'done', label: '已完成' },
      ]);
      return bundle.view;
    }, root);

    const sel = root.querySelector('select') as HTMLSelectElement;
    const inp = root.querySelector('input') as HTMLInputElement;
    // Selected `'doing'` instead of defaulting to first option `'backlog'`!
    expect(sel.value).toBe('doing');
    expect(inp.value).toBe('initial');

    // Clearing `draft.set('')` updates `<input>.value` reactively!
    bundle.draft.set('');
    runtime.flushSync();
    expect(inp.value).toBe('');

    dispose();
  });
});
