import { describe, expect, it } from 'vitest';
import { transformSync } from 'esbuild';
import { compileKanso, extractModuleConstants, AtomicCssSheet } from '../src/index';
import { compileKansoBrowser } from '../src/browser';
import * as runtime from '../../core/src/runtime';
import { flushSync } from '../../core/src/signal';
import { view as domView } from '../../core/src/dom';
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
    flushSync();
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
      Text('StaticCheck').sticky(m.unwrappedTop)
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

    // Verify compile-time reactivity lint warning caught unwrapped `m.unwrappedTop` on static-only modifier
    expect(res.warnings.length).toBe(1);
    expect(res.warnings[0].message).toContain('m.unwrappedTop');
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
    )(...helperNames.map((n) => (n === 'view' ? domView : (runtime as Record<string, unknown>)[n]))) as (m: any) => runtime.Renderable;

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
    flushSync();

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

export const Gallery = (items: Array<{ src: string; title: string }>, dynTag: string) =>
  Row({ gap: 8 }).children(
    ...items.map((it) => Image(it.src).width(80).alt(it.title)),
    Text('Fallback').as(dynTag).bold()
  );
`;

    const res = compileKanso(source, 'gallery.ts');
    expect(res.transformed).toBe(true);
    // SpreadElement argument unwrapped cleanly (no `_mount(t, ...items.map)`!)
    expect(res.code).not.toContain(', ...items.map');
    expect(res.code).toContain('_attr(');
    // Fallback chain `Text('Fallback').as(dynTag).bold()` kept intact without lowering partial prefix!
    expect(res.code).toContain("Text('Fallback').as(dynTag).bold()");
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
    flushSync();
    expect(inp.value).toBe('');

    dispose();
  });

  it('compiles full TypeScript + Pythonic Kanso code identically via @kanso/compiler/browser (Sucrase + Acorn)', () => {
    const tsSource = `
import { Badge, Button, Column, For, Row, Spacer, Text, When, model, view } from '@kanso/core';

interface Item { id: number; title: string; done: boolean; }

export const Store = model({
  items: [{ id: 1, title: 'Browser AOT', done: true }] as Item[],
  get count(): number { return this.items.length; },
  add(): void { this.items = [...this.items, { id: Date.now(), title: 'New', done: false }]; }
});

export const App = view(Store, (m) =>
  Column({ gap: 12 },
    Row(Text('Playground').heading(2), Spacer(), Badge(\`\${m.count} items\`).primary()).middle(),
    When(m.count > 0, For(m.items, (it) => Row(Text(it.title).bold()).card().pad(8))),
    Button('Add').primary().click(m.add)
  )
);
`;
    const browserRes = compileKansoBrowser(tsSource, 'playground.ts');
    expect(browserRes.parseError).toBeUndefined();
    expect(browserRes.transformed).toBe(true);
    expect(browserRes.stats.templatesExtracted).toBe(2);
    expect(browserRes.code).toContain('_tpl(');
    expect(browserRes.code).toContain('_Match(');
    expect(browserRes.code).toContain('_List(');
    expect(browserRes.code).not.toContain('interface Item');
    expect(browserRes.css).toContain('._s_card{');
  });

  it('fuses intra-module 0-arg static sub-views into parent <template> and minifies atomic CSS classes to _k0.._kN', () => {
    const source = `
import { Badge, Column, Row, Spacer, Text } from '@kanso/core';

const BrandBar = () =>
  Row(
    Text('Kanso Pro').bold(),
    Spacer(),
    Badge('v0.5').pill().primary()
  ).between().middle();

const FooterNote = () => Text('Zero VDOM · Compile-First').muted().size(12);

export const ShellCard = (m: any) =>
  Column({ gap: 12, pad: 16 },
    BrandBar(),
    Text(m.headline).heading(2),
    FooterNote()
  ).card();
`;
    const minSheet = new AtomicCssSheet({ minify: true });
    const res = compileKanso(source, 'fused.ts', minSheet, { devSourceLoc: true });
    expect(res.transformed).toBe(true);

    // Sub-views BrandBar & FooterNote remain valid standalone exports/helpers (2 templates) + ShellCard fuses both directly into 1 parent template (3 total, zero _mount calls inside ShellCard)!
    expect(res.code).not.toContain('_mount(');
    expect(res.code).toContain('Kanso Pro');
    expect(res.code).toContain('Zero VDOM · Compile-First');
    expect(res.code).toContain('data-k-loc=\\"fused.ts:');

    // Minified CSS uses short `_k0`, `_k1` hashes while keeping base structural classes `_col` / `_row`
    expect(res.css).toContain('._k0{');
    expect(res.css).not.toContain('._g_12px{');
    expect(res.code).toContain('_col _k');
  });

  it('lowers keyframes(), .animate(), .dark(), .container(), .cq(), and .use(directive, opts) cleanly', () => {
    const source = `
import { Column, Grid, Text, keyframes } from '@kanso/core';

const pulse = keyframes('pulseGlow', {
  from: { opacity: 0.5, scale: 0.96 },
  to: { opacity: 1, scale: 1 },
});

export const DashboardWidget = (chartDir: any, m: any) =>
  Column({ gap: 12 },
    Text('Realtime Metrics')
      .bold()
      .animate(\`\${pulse} 1.4s ease-in-out infinite\`)
      .dark({ bg: '#0f172a', fg: '#f8fafc', borderColor: '#334155' }),
    Column()
      .as('canvas')
      .height(120)
      .use(chartDir, m.points),
    Grid({ cols: 1, gap: 8 })
      .cq(480, { cols: 2, gap: 16 })
      .children(Text('A'), Text('B'))
  ).container();
`;
    const res = compileKanso(source, 'advanced-css.ts');
    expect(res.transformed).toBe(true);
    expect(res.css).toContain('@keyframes pulseGlow{');
    expect(res.css).toContain('from{opacity:0.5;scale:0.96;}');
    expect(res.css).toContain('to{opacity:1;scale:1;}');
    expect(res.css).toContain('[data-kanso-theme="dark"]');
    expect(res.css).toContain('color:#f8fafc');
    expect(res.css).toContain('container-type:inline-size');
    expect(res.css).toContain('@container (min-width:480px)');
    expect(res.code).toContain('import { _use } from "@kanso/core"');
    expect(res.code).toContain('_use(');
    expect(res.code).toContain('<canvas');
  });

  it('lowers Svg(), .enter()/.leave(), .clip(), .transition(), .unstyled(), and .group()/.groupHover() cleanly', () => {
    const source = `
import { Button, Column, Image, Row, Svg, Text } from '@kanso/core';

export const CommercialCard = (m: any) =>
  Column(
    Image('https://example.com/hero.jpg')
      .transition('transform .4s ease')
      .groupHover({ scale: 1.04 }),
    Row(
      Text('vivo S70'),
      Button()
        .unstyled()
        .padX(12)
        .border('1.5px solid #242933')
        .pill()
        .groupHover({ bg: '#242933', color: '#ffffff' })
        .children(Svg('<svg viewBox="0 0 14 20"><path d="M4 5l5 5-5 5"/></svg>'))
    ).between()
  )
    .group()
    .clip()
    .radius(24)
    .hover({ shadow: '0 16px 40px rgba(0,0,0,.12)' })
    .enter(m.openPreview)
    .leave(m.closePreview);
`;
    const res = compileKanso(source, 'commercial-card.ts');
    expect(res.transformed).toBe(true);
    expect(res.warnings).toEqual([]);
    // Static Svg markup baked straight into <template> with zero _mount overhead
    expect(res.code).toContain('<svg viewBox=\\"0 0 14 20\\">');
    expect(res.code).not.toContain('_mount(');
    // Hover lifecycle listeners
    expect(res.code).toContain('"mouseenter"');
    expect(res.code).toContain('"mouseleave"');
    // Unstyled removes default k-btn / _btn classes
    expect(res.code).toContain('_unstyled');
    expect(res.code).not.toContain('k-btn');
    // Group hover, clip, transition, and hover shadow CSS rules
    expect(res.css).toContain('overflow:hidden');
    expect(res.css).toContain('transition:transform .4s ease');
    expect(res.css).toContain('.k-group:hover ._gh_');
    expect(res.css).toContain('box-shadow:0 16px 40px rgba(0,0,0,.12)');
  });

  it('lowers dynamic .width()/.height()/.pad()/.size() expressions to _style() without bailing out to runtime ViewBuilder', () => {
    const source = `
import { Box, Image, Stack } from '@kanso/core';

export const DynamicCard = (card: { img: string; w: number; h: number; pad: number }) =>
  Stack(
    Image(card.img).width(card.w).height(card.h),
    Box().pad(card.pad)
  ).height(card.h);
`;
    const res = compileKanso(source, 'dynamic-dims.ts');
    expect(res.transformed).toBe(true);
    expect(res.code).not.toContain('Stack(');
    expect(res.code).not.toContain('Image(');
    expect(res.code).not.toContain('Box(');
    expect(res.code).toContain('_style(');
  });

  it('folds intra-module and cross-module static constants (including Svg dictionaries & keyframes) and lowers Picture() to zero-slot <template> HTML', () => {
    const dataModuleSrc = `
const CDN = 'https://cdn.example.com';
export const BRAND_SVGS = {
  logo: '<svg viewBox="0 0 100 24"><path d="M0 0h100v24H0z"/></svg>',
} as const;
export const HERO_MEDIA = {
  desktop: \`\${CDN}/hero-pc.jpg\`,
  mobile: \`\${CDN}/hero-mb.jpg\`,
  avif: \`\${CDN}/hero.avif\`,
  alt: 'vivo S70 Series',
  height: 698,
} as const;
`;
    const exportedConsts = extractModuleConstants(dataModuleSrc, 'brand-data.ts');
    expect(exportedConsts.HERO_MEDIA).toEqual({
      desktop: 'https://cdn.example.com/hero-pc.jpg',
      mobile: 'https://cdn.example.com/hero-mb.jpg',
      avif: 'https://cdn.example.com/hero.avif',
      alt: 'vivo S70 Series',
      height: 698,
    });

    const viewModuleSrc = `
import { Column, Picture, Svg, keyframes } from '@kanso/core';
import { BRAND_SVGS, HERO_MEDIA } from './brand-data.js';

const floatAnim = keyframes('heroFloat', {
  from: { opacity: 0.8 },
  to: { opacity: 1 },
});

export const HeroBanner = () =>
  Column(
    Svg(BRAND_SVGS.logo).animate(\`\${floatAnim} 1.6s ease-in-out infinite\`),
    Picture(HERO_MEDIA.desktop, {
      mobile: HERO_MEDIA.mobile,
      avif: HERO_MEDIA.avif,
    })
      .alt(HERO_MEDIA.alt)
      .loading('lazy')
      .fit('cover')
      .fullWidth()
      .height(HERO_MEDIA.height)
  );
`;

    const res = compileKanso(viewModuleSrc, 'hero-view.ts', undefined, {
      resolveImportedConsts: (spec) => (spec === './brand-data.js' ? exportedConsts : null),
    });

    expect(res.transformed).toBe(true);
    expect(res.warnings).toEqual([]);
    // 100% static evaporation: zero dynamic slots, zero _walk, zero createEffect, zero _attr!
    expect(res.stats.dynamicSlotsBound).toBe(0);
    expect(res.code).not.toContain('createEffect');
    expect(res.code).not.toContain('_attr(');
    expect(res.code).not.toContain('_style(');
    expect(res.code).toContain('<svg viewBox=\\"0 0 100 24\\">');
    expect(res.code).toContain('<picture class=\\"_pic');
    expect(res.code).toContain('media=\\"(max-width: 767px)\\" srcset=\\"https://cdn.example.com/hero-mb.jpg\\"');
    expect(res.code).toContain('type=\\"image/avif\\" srcset=\\"https://cdn.example.com/hero.avif\\"');
    expect(res.code).toContain('<img src=\\"https://cdn.example.com/hero-pc.jpg\\" alt=\\"vivo S70 Series\\" loading=\\"lazy\\">');
    expect(res.css).toContain('animation:heroFloat 1.6s ease-in-out infinite');
    expect(res.css).toContain('object-fit:cover');
    expect(res.css).toContain('height:698px');
  });
});
