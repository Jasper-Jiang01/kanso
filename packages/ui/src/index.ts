import {
  _host,
  _nextId,
  Badge,
  Box,
  Button,
  Column,
  Input,
  List,
  RENDER_SYMBOL,
  Row,
  Spacer,
  Text,
  When,
  _itemProxy,
  _on,
  batch,
  createChildOwner,
  createDerived,
  createEffect,
  createSignal,
  disposeOwner,
  onCleanup,
  runWithOwner,
  type DomDirective,
  type MaybeReactive,
  type Owner,
  type ReactiveItem,
  type Renderable,
  type RenderableObject,
  type Signal,
  type ViewBuilder,
} from '@kanso/core';

function unwrap<T>(v: MaybeReactive<T>): T {
  return typeof v === 'function' ? (v as () => T)() : v;
}

function toNodeList(v: Renderable): Node[] {
  if (v == null || typeof v === 'boolean') return [];
  if (v instanceof _host().DocumentFragment) return [...v.childNodes];
  if (v instanceof _host().Node) return [v];
  if (Array.isArray(v)) return v.flatMap(toNodeList);
  if (typeof v === 'object' && RENDER_SYMBOL in v) return toNodeList(v[RENDER_SYMBOL]());
  return [_host().document.createTextNode(String(v))];
}

// ============================================================================
// 1. Native DOM Ecosystem Directives (`.use(directive, options)`)
// ============================================================================

export interface SparklineOptions {
  values: readonly number[];
  color?: string;
  fillOpacity?: number;
  strokeWidth?: number;
  showEndpoint?: boolean;
}

/**
 * Zero-dependency HiDPI Canvas 2D area & polyline sparkline directive.
 * Usage: `Box().as('canvas').fullWidth().height(72).use(sparklineDirective, () => ({ values: m.series }))`
 */
export const sparklineDirective: DomDirective<HTMLCanvasElement, SparklineOptions> = (
  canvas,
  initial
) => {
  const draw = (opts: SparklineOptions) => {
    if (!opts || !canvas) return;
    const pts = opts.values ?? [];
    const rectW = canvas.clientWidth || Number(canvas.getAttribute('width')) || 260;
    const rectH = canvas.clientHeight || Number(canvas.getAttribute('height')) || 72;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

    canvas.width = Math.max(1, Math.round(rectW * dpr));
    canvas.height = Math.max(1, Math.round(rectH * dpr));

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rectW, rectH);

    if (pts.length === 0) {
      ctx.restore();
      return;
    }

    const color = opts.color ?? '#6366f1';
    const fillAlpha = opts.fillOpacity ?? 0.22;
    const strokeW = opts.strokeWidth ?? 2.25;
    const padX = 6;
    const padY = 8;
    const plotW = Math.max(1, rectW - padX * 2);
    const plotH = Math.max(1, rectH - padY * 2);

    let min = pts[0];
    let max = pts[0];
    for (let i = 1; i < pts.length; i++) {
      if (pts[i] < min) min = pts[i];
      if (pts[i] > max) max = pts[i];
    }
    const span = max - min || 1;

    const coords = pts.map((v, idx) => ({
      x: pts.length === 1 ? padX + plotW / 2 : padX + (idx / (pts.length - 1)) * plotW,
      y: padY + plotH - ((v - min) / span) * plotH,
    }));

    // Gradient area fill
    if (coords.length >= 2) {
      ctx.save();
      ctx.globalAlpha = fillAlpha;
      const grad = ctx.createLinearGradient(0, padY, 0, rectH);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(coords[0].x, rectH - padY / 2);
      for (const c of coords) ctx.lineTo(c.x, c.y);
      ctx.lineTo(coords[coords.length - 1].x, rectH - padY / 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Smooth stroke polyline
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeW;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    coords.forEach((c, idx) => {
      if (idx === 0) ctx!.moveTo(c.x, c.y);
      else ctx!.lineTo(c.x, c.y);
    });
    ctx.stroke();

    // Endpoint pulse dot
    if (opts.showEndpoint !== false && coords.length > 0) {
      const last = coords[coords.length - 1];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(last.x, last.y, strokeW + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  draw(initial);

  let ro: ResizeObserver | null = null;
  let latest = initial;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => draw(latest));
    ro.observe(canvas);
  }

  return {
    update(next) {
      latest = next;
      draw(next);
    },
    destroy() {
      ro?.disconnect();
    },
  };
};

export interface ClickOutsideOptions {
  onOutside: () => void;
}

/**
 * Invokes `opts.onOutside` whenever a pointerdown occurs outside `el`.
 */
export const clickOutsideDirective: DomDirective<HTMLElement, ClickOutsideOptions> = (
  el,
  initial
) => {
  let latest = initial;
  const handler = (ev: Event) => {
    const target = ev.target as Node | null;
    if (target && !el.contains(target)) latest?.onOutside?.();
  };
  const { document } = _host();
  document.addEventListener?.('pointerdown', handler, true);
  return {
    update(next) {
      latest = next;
    },
    destroy() {
      document.removeEventListener?.('pointerdown', handler, true);
    },
  };
};

// ============================================================================
// 2. Tabs — WAI-ARIA Accessible Keyboard-Navigable Tabs
// ============================================================================

export interface TabItem<K extends string = string> {
  id: K;
  label: MaybeReactive<string>;
  badge?: MaybeReactive<string | number>;
  content: () => Renderable;
}

export interface TabsOptions<K extends string = string> {
  active: MaybeReactive<K>;
  onChange: (next: K) => void;
  items: readonly TabItem<K>[];
}

export function Tabs<K extends string = string>(opts: TabsOptions<K>): ViewBuilder {
  const tabEls = new Map<K, HTMLElement>();

  const moveFocus = (dir: 1 | -1 | 'home' | 'end') => {
    const list = opts.items;
    if (!list.length) return;
    const cur = unwrap(opts.active);
    const curIdx = Math.max(
      0,
      list.findIndex((it) => it.id === cur)
    );
    const nextIdx =
      dir === 'home'
        ? 0
        : dir === 'end'
          ? list.length - 1
          : (curIdx + dir + list.length) % list.length;
    const target = list[nextIdx];
    opts.onChange(target.id);
    tabEls.get(target.id)?.focus();
  };

  return Column(
    { gap: 12 },
    Row(
      { gap: 4, pad: 4 },
      ...opts.items.map((item) => {
        const isActive = () => unwrap(opts.active) === item.id;
        return Button()
          .role('tab')
          .attr('aria-selected', () => String(isActive()))
          .attr('tabindex', () => (isActive() ? '0' : '-1'))
          .ref((el) => {
            tabEls.set(item.id, el);
          })
          .padX(14)
          .padY(7)
          .radius(8)
          .variant(() => (isActive() ? 'primary' : 'ghost'))
          .click(() => opts.onChange(item.id))
          .on('keydown', (e) => {
            const ke = e as KeyboardEvent;
            if (ke.key === 'ArrowRight') {
              ke.preventDefault();
              moveFocus(1);
            } else if (ke.key === 'ArrowLeft') {
              ke.preventDefault();
              moveFocus(-1);
            } else if (ke.key === 'Home') {
              ke.preventDefault();
              moveFocus('home');
            } else if (ke.key === 'End') {
              ke.preventDefault();
              moveFocus('end');
            }
          })
          .children(
            Row(
              { gap: 6, align: 'center' },
              Text(() => unwrap(item.label)).font(13).bold(),
              ...(item.badge !== undefined
                ? [Badge(() => String(unwrap(item.badge!))).pill().font(11)]
                : [])
            )
          );
      })
    )
      .role('tablist')
      .panel()
      .radius(10),
    Box()
      .role('tabpanel')
      .children(
        ...opts.items.map((it) =>
          When(() => unwrap(opts.active) === it.id, it.content)
        )
      )
  );
}

// ============================================================================
// 3. Drawer — Native `<dialog>` Top-Layer Slide-Over Sheet
// ============================================================================

export interface DrawerOptions {
  open: () => boolean;
  onClose: () => void;
  title?: MaybeReactive<string>;
  side?: 'right' | 'left';
  width?: number | string;
  content: () => Renderable;
}

export function Drawer(opts: DrawerOptions): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const side = opts.side ?? 'right';
      const w = typeof opts.width === 'number' ? `${opts.width}px` : (opts.width ?? '400px');

      const { document } = _host();
      const dlg = document.createElement('dialog');
      dlg.className = 'k-dialog k-drawer';
      dlg.dataset.side = side;
      Object.assign(dlg.style, {
        margin: side === 'right' ? '0 0 0 auto' : '0 auto 0 0',
        height: '100dvh',
        maxHeight: '100dvh',
        width: w,
        maxWidth: '92vw',
        borderRadius: side === 'right' ? '16px 0 0 16px' : '0 16px 16px 0',
        padding: '20px',
      });

      let lastFocus: HTMLElement | null = null;
      const restoreFocus = () => {
        if (lastFocus && lastFocus.isConnected) {
          const target = lastFocus;
          setTimeout(() => target.focus?.(), 40);
        }
        lastFocus = null;
      };

      const shell = Column(
        { gap: 16 },
        When(
          () => Boolean(opts.title),
          () =>
            Row(
              Text(() => (opts.title ? unwrap(opts.title) : '')).heading(3),
              Spacer(),
              Button('✕')
                .ghost()
                .padX(8)
                .padY(4)
                .aria('label', 'Close drawer')
                .click(() => opts.onClose())
            )
              .between()
              .middle()
        ),
        Box(opts.content())
      ).fullHeight();

      for (const n of toNodeList(shell)) dlg.appendChild(n);

      _on(dlg, 'cancel', (e) => {
        e.preventDefault();
        opts.onClose();
        restoreFocus();
      });

      _on(dlg, 'click', (e) => {
        if (e.target === dlg) {
          opts.onClose();
          restoreFocus();
        }
      });

      createEffect(() => {
        const isOpen = opts.open();
        if (isOpen) {
          if (!dlg.hasAttribute('open')) {
            lastFocus = document.activeElement as HTMLElement | null;
            lastFocus?.blur?.();
            if (typeof dlg.showModal === 'function') {
              try {
                dlg.showModal();
              } catch {
                dlg.setAttribute('open', '');
              }
            } else {
              dlg.setAttribute('open', '');
            }
          }
        } else if (dlg.hasAttribute('open')) {
          if (typeof dlg.close === 'function') {
            try {
              dlg.close();
            } catch {
              dlg.removeAttribute('open');
            }
          } else {
            dlg.removeAttribute('open');
          }
        }
      });

      return dlg;
    },
  };
}

// ============================================================================
// 4. Combobox — Searchable Keyboard-Navigable WAI-ARIA Select / Command Input
// ============================================================================

export interface ComboboxOption<V extends string = string> {
  value: V;
  label: string;
  hint?: string;
}

export interface ComboboxOptions<V extends string = string> {
  value: MaybeReactive<V>;
  onChange: (next: V) => void;
  options: MaybeReactive<readonly ComboboxOption<V>[]>;
  placeholder?: string;
  emptyText?: string;
}

export function Combobox<V extends string = string>(opts: ComboboxOptions<V>): ViewBuilder {
  const open = createSignal(false);
  const query = createSignal('');
  const activeIdx = createSignal(0);

  const selectedLabel = createDerived(() => {
    const cur = unwrap(opts.value);
    const hit = unwrap(opts.options).find((o) => o.value === cur);
    return hit ? hit.label : '';
  });

  const filtered = createDerived(() => {
    const q = query().trim().toLowerCase();
    const all = unwrap(opts.options);
    if (!q) return all;
    return all.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.hint && o.hint.toLowerCase().includes(q))
    );
  });

  const commit = (opt: ComboboxOption<V>) => {
    batch(() => {
      opts.onChange(opt.value);
      query.set('');
      open.set(false);
    });
  };

  return Column(
    { gap: 4 },
    Input()
      .role('combobox')
      .attr('aria-expanded', () => String(open()))
      .attr('aria-autocomplete', 'list')
      .placeholder(opts.placeholder ?? '搜索或选择...')
      .value(() => (open() ? query() : selectedLabel()))
      .on('focus', () => {
        batch(() => {
          query.set('');
          activeIdx.set(0);
          open.set(true);
        });
      })
      .onInput((val) => {
        batch(() => {
          query.set(val);
          activeIdx.set(0);
          open.set(true);
        });
      })
      .onKeyDown((ke) => {
        const list = filtered();
        if (ke.key === 'ArrowDown') {
          ke.preventDefault();
          if (!open()) open.set(true);
          else if (list.length > 0) activeIdx.set((i) => (i + 1) % list.length);
        } else if (ke.key === 'ArrowUp') {
          ke.preventDefault();
          if (!open()) open.set(true);
          else if (list.length > 0) activeIdx.set((i) => (i - 1 + list.length) % list.length);
        } else if (ke.key === 'Enter') {
          if (open() && list.length > 0) {
            ke.preventDefault();
            const picked = list[Math.min(activeIdx(), list.length - 1)];
            if (picked) commit(picked);
          }
        } else if (ke.key === 'Escape') {
          open.set(false);
          query.set('');
        }
      }),
    When(
      open,
      () =>
        Column({ gap: 2, pad: 6 })
          .role('listbox')
          .card()
          .shadow('0 12px 32px rgba(0,0,0,0.22)')
          .maxHeight(220)
          .scrollY()
          .css({
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 60,
          })
          .children(
            When(
              () => filtered().length > 0,
              () =>
                List(
                  () => [...filtered()],
                  (o) => o.value,
                  (opt, idx) =>
                    Row(
                      Text(() => opt.label).font(13).bold(),
                      Spacer(),
                      When(
                        () => Boolean(opt.hint),
                        () => Text(() => opt.hint ?? '').font(11).muted()
                      )
                    )
                      .role('option')
                      .attr('aria-selected', () => String(unwrap(opts.value) === opt.value))
                      .between()
                      .middle()
                      .padX(10)
                      .padY(7)
                      .radius(7)
                      .pointer()
                      .bg(() =>
                        idx() === activeIdx() ? 'var(--k-subtle)' : 'transparent'
                      )
                      .on('mouseenter', () => activeIdx.set(idx()))
                      .on('mousedown', (ev) => {
                        // Prevent input blur before selection commits
                        ev.preventDefault();
                        commit(opt());
                      })
                      .click(() => commit(opt()))
                ),
              () =>
                Text(opts.emptyText ?? '无匹配选项')
                  .font(12)
                  .muted()
                  .pad(8)
            )
          )
    )
  )
    .css({ position: 'relative' })
    .use(clickOutsideDirective, {
      onOutside: () => {
        if (open()) {
          open.set(false);
          query.set('');
        }
      },
    });
}

// ============================================================================
// 5. Tooltip — Accessible Hover & Keyboard-Focus Floating Pill
// ============================================================================

export function Tooltip(
  label: MaybeReactive<string>,
  trigger: Renderable,
  placement: 'top' | 'bottom' = 'top'
): ViewBuilder {
  const visible = createSignal(false);
  const tipId = _nextId('k-tip-');

  return Box(
    Box(trigger).attr('aria-describedby', tipId),
    When(visible, () =>
      Box(
        Text(() => unwrap(label))
          .font(11)
          .color('#f8fafc')
          .css({ whiteSpace: 'nowrap' })
      )
        .id(tipId)
        .role('tooltip')
        .padX(9)
        .padY(5)
        .radius(6)
        .bg('#0f172a')
        .shadow('0 6px 18px rgba(0,0,0,0.28)')
        .css({
          position: 'absolute',
          left: '50%',
          transform: 'translateX(-50%)',
          ...(placement === 'top'
            ? { bottom: 'calc(100% + 6px)' }
            : { top: 'calc(100% + 6px)' }),
          zIndex: 80,
          pointerEvents: 'none',
        })
    )
  )
    .css({ position: 'relative', display: 'inline-flex' })
    .on('mouseenter', () => visible.set(true))
    .on('mouseleave', () => visible.set(false))
    .on('focusin', () => visible.set(true))
    .on('focusout', () => visible.set(false));
}

// ============================================================================
// 6. SortableList — Drag-and-Drop Reorderable Keyed List (LIS O(1) Row Reuse)
// ============================================================================

export interface SortableListOptions<T> {
  items: MaybeReactive<readonly T[]>;
  key: (item: T) => string | number;
  onReorder: (nextItems: T[], fromIndex: number, toIndex: number) => void;
  renderItem: (item: ReactiveItem<T>, index: () => number) => Renderable;
  gap?: number;
}

export function SortableList<T>(opts: SortableListOptions<T>): ViewBuilder {
  const draggingIdx = createSignal<number | null>(null);
  const overIdx = createSignal<number | null>(null);

  const commitMove = (from: number, to: number) => {
    const src = [...unwrap(opts.items)];
    if (from < 0 || to < 0 || from >= src.length || to >= src.length || from === to) return;
    const [moved] = src.splice(from, 1);
    src.splice(to, 0, moved);
    opts.onReorder(src, from, to);
  };

  return Column(
    { gap: opts.gap ?? 8 },
    List(
      () => [...unwrap(opts.items)],
      opts.key,
      (item, idx) =>
        Box(opts.renderItem(item, idx))
          .class('k-sortable-item')
          .attr('data-sort-index', () => String(idx()))
          .draggable()
          .opacity(() => (draggingIdx() === idx() ? 0.5 : 1))
          .border(() =>
            overIdx() === idx() && draggingIdx() !== null && draggingIdx() !== idx()
              ? '2px dashed var(--k-primary)'
              : '2px solid transparent'
          )
          .radius(10)
          .onDragStart((e) => {
            draggingIdx.set(idx());
            e.dataTransfer?.setData('text/plain', String(idx()));
          })
          .onDragOver((e) => {
            e.preventDefault();
            overIdx.set(idx());
          })
          .onDragEnd(() => {
            draggingIdx.set(null);
            overIdx.set(null);
          })
          .onDrop((e) => {
            const rawFrom = draggingIdx() ?? Number(e.dataTransfer?.getData('text/plain') ?? -1);
            const targetIdx = idx();
            draggingIdx.set(null);
            overIdx.set(null);
            if (!Number.isNaN(rawFrom) && rawFrom >= 0) {
              commitMove(rawFrom, targetIdx);
            }
          })
    )
  );
}

// ============================================================================
// 7. DynamicVirtualList — 100k-Row Variable-Height Fenwick-Tree Virtual Scroller
// ============================================================================

export interface DynamicVirtualListOptions<T> {
  items: readonly T[] | (() => readonly T[]);
  estimatedItemHeight?: number;
  height: number;
  overscan?: number;
  /**
   * Optional custom height measurer (falls back to `el.getBoundingClientRect().height`
   * when > 0, or `estimatedItemHeight` in non-layout headless DOM tests).
   */
  measureHeight?: (el: HTMLElement, item: T, index: number) => number;
  renderItem: (item: ReactiveItem<T>, index: () => number) => Renderable;
}

interface DynamicSlot<T> {
  owner: Owner;
  wrapper: HTMLDivElement;
  itemSig: Signal<T>;
  indexSig: Signal<number>;
  active: boolean;
  boundDataIdx: number;
}

/**
 * Variable-height 100k-row Virtual Scroller backed by an O(log N) Fenwick Tree
 * (Binary Indexed Tree) height cache + ResizeObserver measurement feedback loop.
 */
export function DynamicVirtualList<T>(opts: DynamicVirtualListOptions<T>): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const estH = Math.max(12, opts.estimatedItemHeight ?? 48);
      const viewH = opts.height;
      const overscan = opts.overscan ?? 4;
      const maxPoolSlots = Math.ceil(viewH / Math.max(16, Math.floor(estH * 0.6))) + overscan * 2 + 4;

      const viewport = _host().document.createElement('div');
      viewport.className = 'k-vlist k-dyn-vlist';
      Object.assign(viewport.style, {
        height: `${viewH}px`,
        overflowY: 'auto',
        position: 'relative',
        willChange: 'transform',
      });

      const runway = _host().document.createElement('div');
      runway.style.position = 'relative';
      runway.style.width = '100%';
      viewport.appendChild(runway);

      const scrollTopSig = createSignal(0);
      const measureTick = createSignal(0);
      _on(viewport, 'scroll', () => {
        scrollTopSig.set(viewport.scrollTop);
      });

      let heights = new Float64Array(0);
      let bit = new Float64Array(1);

      const rebuildFenwick = (nextLen: number) => {
        const nextHeights = new Float64Array(nextLen);
        for (let i = 0; i < nextLen; i++) {
          nextHeights[i] = i < heights.length && heights[i] > 0 ? heights[i] : estH;
        }
        heights = nextHeights;
        bit = new Float64Array(nextLen + 1);
        for (let i = 1; i <= nextLen; i++) {
          bit[i] += heights[i - 1];
          const p = i + (i & -i);
          if (p <= nextLen) bit[p] += bit[i];
        }
      };

      const prefixSum = (count: number): number => {
        let sum = 0;
        const limit = Math.min(count, heights.length);
        for (let i = limit; i > 0; i -= i & -i) sum += bit[i];
        return sum;
      };

      const recordHeight = (idx: number, measured: number): boolean => {
        if (idx < 0 || idx >= heights.length || measured <= 0) return false;
        const diff = measured - heights[idx];
        if (Math.abs(diff) < 0.5) return false;
        heights[idx] = measured;
        const n = heights.length;
        for (let i = idx + 1; i <= n; i += i & -i) bit[i] += diff;
        return true;
      };

      const findIndexAtOffset = (targetOffset: number): number => {
        const n = heights.length;
        if (n <= 0 || targetOffset <= 0) return 0;
        let pos = 0;
        let acc = 0;
        let mask = 1;
        while (mask * 2 <= n) mask *= 2;
        for (let step = mask; step > 0; step >>= 1) {
          const next = pos + step;
          if (next <= n && acc + bit[next] <= targetOffset) {
            pos = next;
            acc += bit[next];
          }
        }
        return Math.min(n - 1, pos);
      };

      const pool: DynamicSlot<T>[] = [];
      let ro: ResizeObserver | null = null;
      const elemToSlot = new WeakMap<Element, DynamicSlot<T>>();
      let latestList: readonly T[] = [];

      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver((entries) => {
          let changed = false;
          for (const entry of entries) {
            const slot = elemToSlot.get(entry.target);
            if (!slot || !slot.active || slot.boundDataIdx < 0) continue;
            const item = latestList[slot.boundDataIdx];
            if (item === undefined) continue;
            const h = opts.measureHeight
              ? opts.measureHeight(slot.wrapper, item, slot.boundDataIdx)
              : entry.contentRect.height || slot.wrapper.getBoundingClientRect().height;
            if (recordHeight(slot.boundDataIdx, h)) changed = true;
          }
          if (changed) measureTick.set((t) => t + 1);
        });
      }

      const ensureSlot = (poolIdx: number, initialItem: T, dataIdx: number): DynamicSlot<T> => {
        let slot = pool[poolIdx];
        if (!slot) {
          const owner = createChildOwner();
          const itemSig = createSignal(initialItem);
          const indexSig = createSignal(dataIdx);
          const wrapper = _host().document.createElement('div');
          Object.assign(wrapper.style, {
            position: 'absolute',
            top: '0',
            left: '0',
            right: '0',
          });

          const children = runWithOwner(owner, () =>
            toNodeList(opts.renderItem(_itemProxy(itemSig), indexSig))
          );
          for (const c of children) wrapper.appendChild(c);
          runway.appendChild(wrapper);

          slot = { owner, wrapper, itemSig, indexSig, active: true, boundDataIdx: dataIdx };
          pool[poolIdx] = slot;
          elemToSlot.set(wrapper, slot);
          ro?.observe(wrapper);
        }
        return slot;
      };

      createEffect(() => {
        const list = typeof opts.items === 'function' ? opts.items() : opts.items;
        latestList = list;
        const total = list.length;
        const scrollTop = scrollTopSig();
        measureTick(); // subscribe to ResizeObserver updates

        if (total !== heights.length) rebuildFenwick(total);
        const totalHeight = prefixSum(total);
        runway.style.height = `${Math.round(totalHeight)}px`;

        if (total === 0) {
          for (const slot of pool) {
            if (slot?.active) {
              slot.wrapper.style.display = 'none';
              slot.active = false;
            }
          }
          return;
        }

        const firstVisible = findIndexAtOffset(scrollTop);
        const lastVisible = findIndexAtOffset(scrollTop + viewH);
        const startIdx = Math.max(0, firstVisible - overscan);
        const endIdx = Math.min(total - 1, lastVisible + overscan);
        const activeCount = Math.min(maxPoolSlots, endIdx - startIdx + 1);

        let needsReflow = false;
        const usedPool = new Set<number>();

        batch(() => {
          for (let s = 0; s < activeCount; s++) {
            const dataIdx = startIdx + s;
            const item = list[dataIdx];
            const poolIdx = dataIdx % maxPoolSlots;
            usedPool.add(poolIdx);

            const slot = ensureSlot(poolIdx, item, dataIdx);
            if (!slot.active) {
              slot.wrapper.style.display = '';
              slot.active = true;
            }
            slot.boundDataIdx = dataIdx;
            slot.indexSig.set(dataIdx);
            slot.itemSig.set(item);

            const y = prefixSum(dataIdx);
            slot.wrapper.style.transform = `translateY(${Math.round(y)}px)`;

            const measured = opts.measureHeight
              ? opts.measureHeight(slot.wrapper, item, dataIdx)
              : slot.wrapper.getBoundingClientRect().height;
            if (measured > 0 && recordHeight(dataIdx, measured)) {
              needsReflow = true;
            }
          }

          for (let p = 0; p < pool.length; p++) {
            const slot = pool[p];
            if (slot && !usedPool.has(p) && slot.active) {
              slot.wrapper.style.display = 'none';
              slot.active = false;
            }
          }
        });

        // If synchronous height measurements updated offsets on this pass, reposition immediately
        if (needsReflow) {
          runway.style.height = `${Math.round(prefixSum(total))}px`;
          for (let s = 0; s < activeCount; s++) {
            const dataIdx = startIdx + s;
            const slot = pool[dataIdx % maxPoolSlots];
            if (slot?.active) {
              slot.wrapper.style.transform = `translateY(${Math.round(prefixSum(dataIdx))}px)`;
            }
          }
        }
      });

      onCleanup(() => {
        ro?.disconnect();
        for (const slot of pool) {
          if (slot) disposeOwner(slot.owner);
        }
        pool.length = 0;
      });

      return viewport;
    },
  };
}
