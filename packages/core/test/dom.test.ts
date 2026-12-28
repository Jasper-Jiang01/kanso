import { describe, expect, it, vi } from 'vitest';
import {
  Badge,
  Button,
  Catch,
  Checkbox,
  Column,
  Dialog,
  Form,
  Input,
  List,
  Match,
  Option,
  Popover,
  Select,
  Text,
  Textarea,
  VirtualList,
  Portal,
  Row,
  Spacer,
  When,
  For,
  createToken,
  provide,
  inject,
  onExit,
  view,
  _text,
  _tpl,
  _walk,
  createSignal,
  defineElement,
  defineTheme,
  flushSync,
  getTheme,
  mount,
  onCleanup,
  setTheme,
  toggleTheme,
  keyframes,
  type DomDirective,
} from '../src/index';

describe('DOM Runtime, Primitives, Match, List (LIS), and Web Components', () => {
  it('renders uncompiled primitives with reactive text and events', () => {
    const count = createSignal(0);
    const root = document.createElement('div');
    const dispose = mount(
      () =>
        Column({ gap: 8 }).children(
          Text(() => `Count: ${count()}`).bold(),
          Button('Inc').onPress(() => count.set((n) => n + 1))
        ),
      root
    );

    expect(root.querySelector('p')?.textContent).toBe('Count: 0');
    root.querySelector('button')?.click();
    flushSync();
    expect(root.querySelector('p')?.textContent).toBe('Count: 1');
    dispose();
  });

  it('supports _tpl / _walk / _text compiled runtime helpers', () => {
    const name = createSignal('Kanso');
    const tpl = _tpl('<div><span class="label"> </span></div>');
    const root = document.createElement('div');

    const dispose = mount(() => {
      const el = tpl();
      _text(_walk(el, [0, 0]) as Text, name);
      return el;
    }, root);

    expect(root.querySelector('.label')?.textContent).toBe('Kanso');
    name.set('Oxc');
    flushSync();
    expect(root.querySelector('.label')?.textContent).toBe('Oxc');
    dispose();
  });

  it('disposes previous Match branch owner when switching branches', () => {
    const open = createSignal(true);
    const disposed = vi.fn();
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Match(open, {
          then: () => {
            onCleanup(() => disposed('then'));
            return Text('Open');
          },
          else: () => Text('Closed'),
        }),
      root
    );

    expect(root.textContent).toBe('Open');
    open.set(false);
    flushSync();
    expect(root.textContent).toBe('Closed');
    expect(disposed).toHaveBeenCalledWith('then');
    dispose();
  });

  it('reuses DOM nodes with LIS and patches single-row cells in O(1)', () => {
    const items = createSignal([
      { id: 1, label: 'A', hits: 0 },
      { id: 2, label: 'B', hits: 0 },
      { id: 3, label: 'C', hits: 0 },
    ]);
    let renderCalls = 0;
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Column().children(
          List(
            items,
            (item) => item.id,
            (item) => {
              renderCalls++;
              return Badge(() => `${item().label}:${item().hits}`);
            }
          )
        ),
      root
    );

    const getBadges = () => Array.from(root.querySelectorAll('span'));
    const initialBadges = getBadges();
    expect(initialBadges.map((b) => b.textContent)).toEqual(['A:0', 'B:0', 'C:0']);
    expect(renderCalls).toBe(3);

    // Mutate only row 2 — zero new renderCalls, exact same DOM node instances
    items.set([
      { id: 1, label: 'A', hits: 0 },
      { id: 2, label: 'B', hits: 5 },
      { id: 3, label: 'C', hits: 0 },
    ]);
    flushSync();
    expect(renderCalls).toBe(3);
    expect(getBadges().map((b) => b.textContent)).toEqual(['A:0', 'B:5', 'C:0']);
    expect(getBadges()[1]).toBe(initialBadges[1]);

    // Reorder [3, 1, 2] — reuses exact same DOM nodes!
    items.set([
      { id: 3, label: 'C', hits: 0 },
      { id: 1, label: 'A', hits: 0 },
      { id: 2, label: 'B', hits: 5 },
    ]);
    flushSync();
    expect(renderCalls).toBe(3);
    const reordered = getBadges();
    expect(reordered[0]).toBe(initialBadges[2]);
    expect(reordered[1]).toBe(initialBadges[0]);
    expect(reordered[2]).toBe(initialBadges[1]);
    dispose();
  });

  it('exports a Kanso view as a standard Web Component via defineElement', () => {
    const val = createSignal('hello');
    let reads = 0;
    defineElement('test-kanso-el', () =>
      Text(() => {
        reads++;
        return val();
      })
    );

    const el = document.createElement('test-kanso-el');
    document.body.appendChild(el);
    expect(el.textContent).toBe('hello');
    expect(reads).toBe(1);

    val.set('world');
    flushSync();
    expect(el.textContent).toBe('world');
    expect(reads).toBe(2);

    el.remove();
    expect(el.textContent).toBe(''); // cleaned up on disconnectedCallback
    val.set('after-remove');
    flushSync();
    expect(reads).toBe(2); // reactive effect disposed on disconnectedCallback
  });

  it('catches render and reactive errors via Catch boundary and recovers on reset()', () => {
    const crash = createSignal(false);
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Catch(
          () =>
            Text(() => {
              if (crash()) throw new Error('Boom!');
              return 'Healthy';
            }),
          (err, reset) =>
            Column().children(
              Text(`Caught: ${err.message}`),
              Button('Recover').onPress(() => {
                crash.set(false);
                reset();
              })
            )
        ),
      root
    );

    expect(root.textContent).toBe('Healthy');

    crash.set(true);
    flushSync();
    expect(root.textContent).toContain('Caught: Boom!');

    root.querySelector('button')?.click();
    flushSync();
    expect(root.textContent).toBe('Healthy');
    dispose();
  });

  it('supports multi-node fragment items in List with LIS reordering', () => {
    const rows = createSignal([
      { id: 'a', name: 'Alpha' },
      { id: 'b', name: 'Beta' },
    ]);
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Column().children(
          List(
            rows,
            (r) => r.id,
            (r) => [Text(() => r().name), Badge(() => `#${r().id}`)]
          )
        ),
      root
    );

    expect(root.querySelector('div')?.textContent).toBe('Alpha#aBeta#b');

    rows.set([
      { id: 'b', name: 'Beta' },
      { id: 'a', name: 'Alpha' },
    ]);
    flushSync();
    expect(root.querySelector('div')?.textContent).toBe('Beta#bAlpha#a');
    dispose();
  });

  it('protects controlled Input from IME composition interruption', () => {
    const text = createSignal('');
    const seen: string[] = [];
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Input()
          .value(text)
          .onInput((v) => {
            seen.push(v);
            text.set(v);
          }),
      root
    );

    const input = root.querySelector('input')!;
    input.dispatchEvent(new Event('compositionstart'));
    input.value = 'zhong';
    input.dispatchEvent(new Event('input'));
    expect(seen).toEqual([]); // suppressed while composing

    // External signal write during composition should not clobber composing buffer
    text.set('external');
    flushSync();
    expect(input.value).toBe('zhong');

    input.value = '中文';
    input.dispatchEvent(new Event('compositionend'));
    flushSync();
    expect(seen).toEqual(['中文']);
    expect(text()).toBe('中文');
    dispose();
  });

  it('handles Form FormData submission, Checkbox, Select, Dialog, Popover, and Theme', () => {
    let submitted: Record<string, string> = {};
    const open = createSignal(false);
    const agreed = createSignal(true);
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Column().children(
          Form()
            .onSubmit((fd) => {
              fd.forEach((v, k) => {
                submitted[k] = String(v);
              });
            })
            .children(
              Input().name('title').value('Kanso'),
              Textarea().name('notes').value('Zero JSX'),
              Select()
                .name('tier')
                .children(Option('pro', 'Pro'), Option('oss', 'OSS'))
                .value('pro'),
              Checkbox().name('agree').checked(agreed),
              Button('Save').type('submit')
            ),
          Dialog({
            open,
            onClose: () => open.set(false),
            title: 'Confirm',
            content: () => Text('Modal Body'),
          }),
          Popover({
            label: 'More',
            content: () => Text('Popover Body'),
          })
        ),
      root
    );

    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(submitted.title).toBe('Kanso');
    expect(submitted.notes).toBe('Zero JSX');
    expect(submitted.tier).toBe('pro');

    // Dialog open/close + Esc cancel
    const dlg = root.querySelector('dialog')!;
    expect(dlg.hasAttribute('open')).toBe(false);
    open.set(true);
    flushSync();
    expect(dlg.hasAttribute('open')).toBe(true);
    expect(dlg.textContent).toBe('Modal Body');
    dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    flushSync();
    expect(open()).toBe(false);

    // Theme switching & custom tokens
    setTheme('dark');
    expect(getTheme()).toBe('dark');
    expect(toggleTheme()).toBe('light');
    expect(document.documentElement.dataset.kansoTheme).toBe('light');
    const css = defineTheme({ light: { primary: '#0055ff' } });
    expect(css).toContain('--k-primary:#0055ff');

    // HMR remount on same container cleans up previous DOM cleanly
    const dispose2 = mount(() => Text('Remounted'), root);
    expect(root.textContent).toBe('Remounted');
    dispose2();
    dispose();
  });

  it('renders 100,000 items in VirtualList using a constant recycled DOM slot pool', () => {
    const huge = Array.from({ length: 100_000 }, (_, i) => ({
      id: i,
      label: `Item-${i}`,
    }));
    const itemsSig = createSignal(huge);
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        VirtualList({
          items: itemsSig,
          itemHeight: 30,
          height: 150, // 5 visible rows + 2*2 overscan + 1 = 10 pooled slots max!
          overscan: 2,
          renderItem: (item) => Text(() => item().label),
        }),
      root
    );

    const viewport = root.querySelector('.k-vlist') as HTMLDivElement;
    const runway = viewport.firstElementChild as HTMLDivElement;
    expect(runway.style.height).toBe('3000000px');
    expect(runway.children.length).toBeLessThanOrEqual(10);
    expect(runway.textContent).toContain('Item-0');

    // Scroll deep to row 50,000 (50,000 * 30 = 1,500,000px) — capped at maxVisibleSlots (10)!
    viewport.scrollTop = 1_500_000;
    viewport.dispatchEvent(new Event('scroll'));
    flushSync();

    const midPoolCount = runway.children.length;
    expect(midPoolCount).toBeLessThanOrEqual(10);
    expect(runway.textContent).toContain('Item-50000');

    // Scroll further to row 80,000 — zero new DOM nodes created, pool size stays identical!
    viewport.scrollTop = 2_400_000;
    viewport.dispatchEvent(new Event('scroll'));
    flushSync();
    expect(runway.children.length).toBe(midPoolCount);
    expect(runway.textContent).toBeTruthy();
    expect(runway.textContent).toContain('Item-80000');
    dispose();
  });

  it('isolates lexical Owner scope tokens (provide/inject) across sibling views without Provider wrappers', () => {
    const CounterToken = createToken<() => number>(() => 0);

    const LeafView = view(() => {
      const read = inject(CounterToken);
      return Badge(() => `val=${read()}`);
    });

    const ScopedPanel = (initial: number) =>
      view(() => {
        const sig = createSignal(initial);
        provide(CounterToken, sig);
        return Column().children(
          LeafView(),
          Button('+').onPress(() => sig.set((n) => n + 1))
        );
      })();

    const root = document.createElement('div');
    const dispose = mount(
      () => Row().children(ScopedPanel(10), ScopedPanel(90), LeafView()),
      root
    );

    const badges = () => Array.from(root.querySelectorAll('span')).map((s) => s.textContent);
    expect(badges()).toEqual(['val=10', 'val=90', 'val=0']);

    const buttons = root.querySelectorAll('button');
    buttons[0].click();
    flushSync();
    expect(badges()).toEqual(['val=11', 'val=90', 'val=0']);
    dispose();
  });

  it('defers DOM detachment until onExit Promises resolve and supports Portal', async () => {
    const visible = createSignal(true);
    let resolveExit!: () => void;
    const portalHost = document.createElement('div');
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Column().children(
          Match(visible, {
            then: () => {
              onExit(
                () =>
                  new Promise<void>((res) => {
                    resolveExit = res;
                  })
              );
              return Badge('ExitingBadge');
            },
          }),
          Portal(portalHost, () => Text('PortaledToast'))
        ),
      root
    );

    expect(root.textContent).toBe('ExitingBadge');
    expect(portalHost.textContent).toBe('PortaledToast');

    // Trigger exit: Owner is disposed immediately, but DOM node stays until exit Promise resolves
    visible.set(false);
    flushSync();
    expect(root.textContent).toBe('ExitingBadge');

    resolveExit();
    await new Promise((r) => setTimeout(r, 5));
    expect(root.textContent).toBe('');

    dispose();
    expect(portalHost.textContent).toBe('');
  });

  it('supports variadic container children, universal .css({...}), and direct item.prop reads in List & VirtualList', () => {
    const offsetTop = createSignal(42);
    const alpha = createSignal(0.8);
    const rows = createSignal([
      { id: 'p1', title: '机械键盘', price: 299 },
      { id: 'p2', title: '意式咖啡机', price: 899 },
    ]);
    let itemRenders = 0;
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Column(
          { gap: 10 },
          Row(
            Text('直传子节点A'),
            Badge('¥8999').css({
              textDecoration: 'line-through',
              position: 'fixed',
              top: offsetTop,
              opacity: alpha,
              '--accent-hue': '24deg',
            })
          ),
          List(
            rows,
            (it) => it.id,
            (item) => {
              itemRenders++;
              // Direct `item.title` & `item.price` property reads without `item()` parens!
              return Text(() => `${item.title}:¥${item.price}`);
            }
          )
        ),
      root
    );

    const badge = root.querySelector('span') as HTMLElement;
    expect(badge.style.textDecoration).toBe('line-through');
    expect(badge.style.position).toBe('fixed');
    expect(badge.style.top).toBe('42px');
    expect(badge.style.opacity).toBe('0.8');
    expect(badge.style.getPropertyValue('--accent-hue')).toBe('24deg');

    // Dynamic `.css()` update
    offsetTop.set(64);
    alpha.set(1);
    flushSync();
    expect(badge.style.top).toBe('64px');
    expect(badge.style.opacity).toBe('1');

    // Direct `item.price` read patches single row in O(1) without re-running `renderItem`
    const itemsText = () =>
      Array.from(root.querySelectorAll('p'))
        .slice(1)
        .map((p) => p.textContent);
    expect(itemsText()).toEqual(['机械键盘:¥299', '意式咖啡机:¥899']);
    expect(itemRenders).toBe(2);

    rows.set([
      { id: 'p1', title: '机械键盘', price: 259 },
      { id: 'p2', title: '意式咖啡机', price: 899 },
    ]);
    flushSync();
    expect(itemRenders).toBe(2);
    expect(itemsText()).toEqual(['机械键盘:¥259', '意式咖啡机:¥899']);
    dispose();
  });

  it('supports Pythonic conversational primitives When, For, Spacer, and shorthand modifiers', () => {
    const show = createSignal(true);
    const items = createSignal([
      { id: 1, name: '键盘', origin: 699 },
      { id: 2, name: '耳机', origin: 1299 },
    ]);
    let tapped = 0;
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Column(
          Row(
            Text('购物车').bold(),
            Spacer(),
            Button('清空').ghost().pill().click(() => tapped++)
          ).between(),
          When(
            show,
            () =>
              For(items, (it) =>
                Row(
                  Text(() => it.name),
                  Text(() => `¥${it.origin}`).muted().strike()
                ).card()
              ),
            () => Text('空空如也').muted()
          )
        ),
      root
    );

    expect(root.textContent).toContain('键盘¥699');
    expect(root.textContent).toContain('耳机¥1299');
    const strikeNodes = Array.from(root.querySelectorAll('p')).filter((p) =>
      p.textContent?.startsWith('¥')
    );
    expect((strikeNodes[0] as HTMLElement).style.textDecoration).toBe('line-through');

    root.querySelector('button')?.click();
    expect(tapped).toBe(1);

    show.set(false);
    flushSync();
    expect(root.textContent).toContain('空空如也');
    expect(root.textContent).not.toContain('键盘');
    dispose();
  });

  it('supports .ref(), .autofocus(), zero-boilerplate .onDrop(), reactive .border(), and deferred Select .value()', async () => {
    const activeBorder = createSignal(false);
    const priority = createSignal('high');
    let capturedEl: HTMLElement | null = null;
    let droppedCount = 0;
    const root = document.createElement('div');
    document.body.appendChild(root);

    const dispose = mount(
      () =>
        Column(
          Input()
            .ref((el) => {
              capturedEl = el;
            })
            .autofocus(),
          Select()
            .value(priority)
            .children(Option('low', 'Low'), Option('high', 'High')),
          Row(Text('DropZone'))
            .draggable()
            .border(() => (activeBorder() ? '2px dashed red' : '1px solid gray'))
            .onDrop(() => {
              droppedCount++;
            })
        ),
      root
    );

    expect(capturedEl).toBe(root.querySelector('input'));
    await Promise.resolve();
    expect(document.activeElement).toBe(capturedEl);

    // Select `.value('high')` applied cleanly AFTER Option children were appended!
    const sel = root.querySelector('select') as HTMLSelectElement;
    expect(sel.value).toBe('high');

    const zone = root.querySelector('.k-row') as HTMLElement;
    expect(zone.getAttribute('draggable')).toBe('true');
    expect(zone.style.border).toBe('1px solid gray');

    activeBorder.set(true);
    flushSync();
    expect(zone.style.border).toBe('2px dashed red');

    // Verify automatic `dragover` preventDefault registered when `.onDrop` is used alone!
    const dragOverEv = new Event('dragover', { cancelable: true });
    zone.dispatchEvent(dragOverEv);
    expect(dragOverEv.defaultPrevented).toBe(true);

    const dropEv = new Event('drop', { cancelable: true });
    zone.dispatchEvent(dropEv);
    expect(dropEv.defaultPrevented).toBe(true);
    expect(droppedCount).toBe(1);

    dispose();
    root.remove();
  });

  it('supports .use(directive, reactiveOpts) DOM ecosystem lifecycle bridge and runtime keyframes()', () => {
    const events: string[] = [];
    const points = createSignal<number[]>([10, 20, 30]);

    const chartDirective: DomDirective<HTMLCanvasElement, number[]> = (el, initial) => {
      events.push(`mount:${el.tagName}:${initial.join(',')}`);
      return {
        update(next) {
          events.push(`update:${next.join(',')}`);
        },
        destroy() {
          events.push('destroy');
        },
      };
    };

    const fadeAnim = keyframes('unitFadeIn', {
      from: { opacity: 0 },
      to: { opacity: 1 },
    });
    expect(fadeAnim).toBe('unitFadeIn');

    const root = document.createElement('div');
    const dispose = mount(
      () =>
        Column(
          Text('Animated').animate(`${fadeAnim} 200ms ease`),
          Column().as('canvas').height(80).use(chartDirective, points)
        ),
      root
    );

    expect(events).toEqual(['mount:CANVAS:10,20,30']);
    const p = root.querySelector('p') as HTMLElement;
    expect(p.style.animation).toContain('unitFadeIn');

    points.set([40, 50, 60]);
    flushSync();
    expect(events).toEqual(['mount:CANVAS:10,20,30', 'update:40,50,60']);

    dispose();
    expect(events).toEqual(['mount:CANVAS:10,20,30', 'update:40,50,60', 'destroy']);
  });
});
