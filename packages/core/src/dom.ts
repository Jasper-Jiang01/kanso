import { createHydration } from './hydration.js';
import {
  _host,
  _ex,
  createChildOwner,
  createEffect,
  createRoot,
  createSignal,
  disposeOwner,
  handleError,
  onCleanup,
  runWithOwner,
  type Owner,
  type Signal,
} from './signal.js';
import type { Resource } from './model.js';

export const RENDER_SYMBOL = Symbol();

export interface RenderableObject {
  [RENDER_SYMBOL](): Node;
}

export type Renderable =
  | Node
  | RenderableObject
  | string
  | number
  | boolean
  | null
  | undefined
  | Renderable[];

const composingSet = new WeakSet<Element>();

let hydration: ReturnType<typeof createHydration> | undefined;
export const _getH = () => hydration?.cursor ?? null;
export const _setH = (n: Node | null) => {
  if (hydration) hydration.cursor = n;
};
// Keep the original cursor setter available for previously built SSR clients.
export function _hyd(first: Node | null): Node | null;
export function _hyd<T>(first: Node, fn: () => T): T;
export function _hyd<T>(first: Node | null, fn?: () => T): T | Node | null {
  const previous = hydration;
  hydration = first ? createHydration(first) : undefined;
  if (!fn) return previous?.cursor ?? null;
  try {
    return fn();
  } finally {
    hydration = previous;
  }
}

export function _tpl(html: string): () => Node {
  // Do not retain another request's document through a module-level factory.
  const cache = new WeakMap<Document, Node>();
  return () => {
    const { document } = _host();
    let c = cache.get(document);
    if (!c) {
      const t = document.createElement('template');
      t.innerHTML = html;
      cache.set(document, c = t.content.firstChild!);
    }
    return hydration?.take(c) ?? c.cloneNode(true);
  };
}

export function _walk(root: Node, path: number[]): Node {
  let cur = root;
  for (const index of path) {
    const children = hydration?.children(cur) ?? cur.childNodes;
    cur = children[index] || cur.appendChild(_host().document.createTextNode(''));
  }
  return cur;
}

const read = <T>(value: T | (() => T)): T =>
  typeof value === 'function' ? (value as () => T)() : value;

const bind = (g: () => unknown, fn: (v: unknown) => void): void => {
  createEffect(() => fn(read(g())));
};

export const _text = (n: Text, g: () => unknown): void =>
  bind(g, (v) => {
    n.data = v == null || v === false ? '' : String(v);
  });

export const _attr = (el: Element, k: string, g: () => unknown): void =>
  bind(g, (v) => {
    const e = el as unknown as Record<string, unknown>;
    if (k === 'value' && k in el) {
      if (!composingSet.has(el)) {
        const s = String(v ?? '');
        if (e.value !== s) e.value = s;
      }
    } else if (k in el && typeof e[k] === 'boolean') e[k] = !!v;
    else if (v == null || v === false) el.removeAttribute(k);
    else el.setAttribute(k, v === true ? '' : String(v));
  });

export const _class = (el: Element, cls: string, g: () => boolean): void =>
  bind(g, (v) => el.classList.toggle(cls, !!v));

export const _className = (el: Element, base: string, g: () => string): void =>
  bind(g, (d) => (el.className = d ? (base ? `${base} ${d}` : String(d)) : base));

export const _style = (el: HTMLElement, prop: string, g: () => string): void =>
  bind(g, (v) =>
    prop[0] === '-'
      ? el.style.setProperty(prop, String(v))
      : ((el.style as unknown as Record<string, string>)[prop] = String(v))
  );

type DelegatedElement = Node & { _kc?: EventListener; disabled?: boolean };
const hClick = (e: Event & { _k?: 1 }) => {
  if (!e._k) {
    e._k = 1;
    for (
      let n = e.target as DelegatedElement | null;
      n;
      n = n.parentNode
    )
      if (n._kc && !n.disabled && (n._kc(e), e.cancelBubble)) break;
  }
};

export const _on = (el: Element, ev: string, fn: EventListener): void => {
  if (ev === 'click' && !(el as DelegatedElement)._kc) {
    _host().document.addEventListener?.(ev, hClick);
    (el as DelegatedElement)._kc = fn;
  } else {
    el.addEventListener(ev, fn);
    onCleanup(() => el.removeEventListener(ev, fn));
  }
};

export const _input = (el: Element, fn: (value: string, e: Event) => void): void => {
  _on(el, 'compositionstart', () => composingSet.add(el));
  _on(el, 'compositionend', (e) => {
    if (composingSet.delete(el)) fn((el as HTMLInputElement).value, e);
  });
  _on(el, 'input', (e) => {
    if (!composingSet.has(el) && !(e as InputEvent).isComposing) fn((el as HTMLInputElement).value, e);
  });
};

export function toNodes(v: Renderable): Node[] {
  if (v == null || typeof v === 'boolean') return [];
  if (v instanceof _host().Node) return v.nodeType === 11 ? hydration?.children(v) ?? [...v.childNodes] : [v];
  if (Array.isArray(v)) return v.flatMap(toNodes);
  if (typeof v === 'object' && RENDER_SYMBOL in v) return toNodes(v[RENDER_SYMBOL]());
  return [_host().document.createTextNode(String(v))];
}

const rm = (n: Node) => n.parentNode?.removeChild(n);
const cmt = () => _host().document.createComment('');

const ins = (p: Node | null, nodes: Node[], a: Node) => {
  if (!p) return;
  if (hydration) return hydration.insert(p, nodes, a);
  for (const n of nodes) p.insertBefore(n, a);
};

export const _fragAnchor = () => {
  const f = _host().document.createDocumentFragment();
  return [f, f.appendChild(cmt())] as const;
};

const leaveNodes = (o: Owner, list: Node[], imm?: boolean) => {
  // Each mount owns its array. Replacement assigns a new array.
  const deferred = !imm && _ex?.(o, () => list.forEach(rm));
  disposeOwner(o);
  if (!deferred) list.forEach(rm);
};

export function _createSwapper(anchor: Comment) {
  let o: Owner | null = null,
    nodes: Node[] = [];
  const clear = (imm?: boolean) => {
    if (o) leaveNodes(o, nodes, imm);
    o = null;
    nodes = [];
  };
  onCleanup(() => clear(true));
  return (fn?: () => Renderable, eh?: (err: Error) => void) => {
    clear();
    if (fn) {
      // A caught error clears the owner before the render returns.
      o = createChildOwner(undefined, eh && ((e) => (clear(true), eh(e))));
      try {
        const b = runWithOwner(o, () => toNodes(fn()));
        if (o) ins(anchor.parentNode, (nodes = b), anchor);
      } catch (err) {
        const c = o;
        if (!eh) clear(true);
        handleError(err, c);
      }
    }
  };
}

export function _mount(anchor: Comment, value: Renderable | (() => Renderable), lazy = false): void {
  const render = () => {
    // Generated children must be evaluated with the slot's own cursor.
    const child = lazy ? (value as () => Renderable)() : value;
    if (typeof child === 'function') {
      const swap = _createSwapper(anchor);
      createEffect(() => swap(child));
    } else ins(anchor.parentNode, toNodes(child), anchor);
  };
  if (hydration) hydration.slot(anchor, render);
  else render();
}

export interface ResourceBranches<T> {
  loading?: () => Renderable;
  error?: (err: Error) => Renderable;
  ready: (data: T) => Renderable;
}

export interface BooleanBranches {
  then: () => Renderable;
  else?: () => Renderable;
}

export function Match<T>(source: Resource<T>, branches: ResourceBranches<T>): RenderableObject;
export function Match(source: boolean | (() => boolean), branches: BooleanBranches): RenderableObject;
export function Match<T>(
  src: Resource<T> | boolean | (() => boolean),
  br: ResourceBranches<T> | BooleanBranches
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const [frag, anchor] = _fragAnchor();
      const swap = _createSwapper(anchor);
      let prev: unknown = RENDER_SYMBOL;
      createEffect(() => {
        if (typeof src !== 'object') {
          const b = br as BooleanBranches,
            fn = read(src) ? b.then : b.else;
          if (fn !== prev) swap((prev = fn) as (() => Renderable) | undefined);
        } else {
          const b = br as ResourceBranches<T>,
            st = src.status;
          swap(
            st === 'loading'
              ? b.loading
              : st === 'error'
                ? b.error && (() => b.error!(src.error ?? new Error()))
                : () => b.ready(src.data as T)
          );
        }
      });
      return frag;
    },
  };
}

function computeLIS(a: Int32Array): number[] {
  const r: number[] = [],
    p = new Int32Array(a.length);
  for (let i = 0, v: number, lo: number, hi: number; i < a.length; i++) {
    if ((v = a[i]) < 0) continue;
    for (lo = 0, hi = r.length; lo < hi; ) {
      const m = (lo + hi) >> 1;
      a[r[m]] < v ? (lo = m + 1) : (hi = m);
    }
    // lo is already the lower bound; ties can use the newest predecessor.
    if (lo) p[i] = r[lo - 1];
    r[lo] = i;
  }
  for (let k = r.length, l = r[k - 1]; k--; l = p[l]) r[k] = l;
  return r;
}

interface ListEntry<T> {
  o: Owner;
  n: Node[];
  x: Signal<T>;
  i: Signal<number>;
  j: number;
}

export type ReactiveItem<T> = (() => T) & (T extends object ? Readonly<T> : unknown);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ih: ProxyHandler<any> = {
  get: (t, k) => {
    const c = t();
    return (c && typeof c === 'object' && k in c ? c : t)[k];
  },
};

export const _itemProxy = <T>(sig: Signal<T>): ReactiveItem<T> => new Proxy(sig, ih);

export function List<T>(
  itemsFn: T[] | (() => T[]),
  keyFn: (item: T, index: number) => string | number,
  renderItem: (item: ReactiveItem<T>, index: () => number) => Renderable
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const [frag, anchor] = _fragAnchor();
      let oldMap = new Map<PropertyKey, ListEntry<T>>();

      createEffect(() => {
        const items = read(itemsFn);
        const parent = anchor.parentNode!;
        const len = items.length;
        const next = new Array<ListEntry<T>>(len);
        const nextMap = new Map<PropertyKey, ListEntry<T>>();
        const map = new Int32Array(len);

        for (let i = 0; i < len; i++) {
          const item = items[i];
          // Duplicate keys cannot be reused safely. Keep the extra owner
          // addressable for disposal instead of overwriting the first row.
          let k: PropertyKey = keyFn(item, i);
          if (nextMap.has(k)) k = Symbol();
          let e = oldMap.get(k);
          if (e) {
            e.x.set(item);
            e.i.set(i);
            map[i] = e.j;
          } else {
            const o = createChildOwner();
            const x = createSignal(item);
            const idx = createSignal(i);
            const built = runWithOwner(o, () => toNodes(renderItem(_itemProxy(x), idx)));
            if (!built.length) built.push(cmt());
            e = { o, n: built, x, i: idx, j: i };
            map[i] = -1;
          }
          e.j = i;
          next[i] = e;
          nextMap.set(k, e);
        }

        // The map already preserves the previous render order.
        oldMap.forEach((entry, key) => {
          if (!nextMap.has(key)) leaveNodes(entry.o, entry.n);
        });

        const lis = computeLIS(map);
        for (let i = len - 1, li = lis.length - 1, ref: Node = anchor; i >= 0; i--) {
          const e = next[i];
          if (i === lis[li]) li--;
          else ins(parent, e.n, ref);
          ref = e.n[0];
        }
        oldMap = nextMap;
      });

      onCleanup(() => oldMap.forEach((e) => leaveNodes(e.o, e.n, true)));
      return frag;
    },
  };
}

export function view<M>(model: M, render: (m: M) => Renderable): () => RenderableObject;
export function view(render: () => Renderable): () => RenderableObject;
export function view<M>(mOrFn: M | (() => Renderable), render?: (m: M) => Renderable) {
  return (): RenderableObject => ({
    [RENDER_SYMBOL]() {
      const nodes = runWithOwner(createChildOwner(), () =>
        toNodes(render ? render(mOrFn as M) : (mOrFn as () => Renderable)())
      );
      if (nodes.length === 1) return nodes[0];
      const f = _host().document.createDocumentFragment();
      f.append(...nodes);
      return f;
    },
  });
}

type HmrElement = Element & { _kd?: () => void };

export function mount(
  viewInput: Renderable | (() => Renderable),
  container: Element
): () => void {
  const host = container as HmrElement;
  host._kd?.();
  // EventTarget deduplicates the same listener and capture flag.
  if (!host.isConnected) host.addEventListener('click', hClick);
  return (host._kd = createRoot((dispose) => {
    const fn = () => (host._kd === fn && (host._kd = undefined), dispose());
    const nodes = toNodes(read(viewInput));
    hydration?.finish(container, nodes);
    nodes.forEach((n) => n.parentNode !== container && container.appendChild(n));
    onCleanup(() => nodes.forEach(rm));
    return fn;
  }));
}
