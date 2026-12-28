import {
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

// Minimal non-destructive hydration cursor (null during normal client mount & SSR)
let hCur: Node | null = null;
export const _getH = (): Node | null => hCur;
export const _setH = (n: Node | null): Node | null => {
  const p = hCur;
  hCur = n;
  return p;
};
export const _hyd = _setH;

export function _tpl(html: string): () => Node {
  let d: unknown, c: Node;
  return () => {
    if (hCur && hCur.nodeType === 1) {
      const el = hCur;
      hCur = el.nextSibling;
      return el;
    }
    if (d !== document) {
      d = document;
      const t = document.createElement('template');
      t.innerHTML = html;
      c = t.content.firstChild!;
    }
    return c.cloneNode(true);
  };
}

export function _walk(root: Node, path: number[]): Node {
  let cur = root;
  for (let i = 0; i < path.length; i++) {
    let ch = cur.firstChild;
    if (!ch) ch = cur.appendChild(document.createTextNode(''));
    for (let s = path[i]; s-- > 0; ) ch = ch!.nextSibling!;
    cur = ch!;
  }
  return cur;
}

const bind = (g: () => unknown, fn: (v: unknown) => void): void => {
  createEffect(() => fn(g()));
};

export const _text = (n: Text, g: () => unknown): void =>
  bind(g, (raw) => {
    const v = typeof raw === 'function' ? (raw as () => unknown)() : raw;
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

export const _on = (el: Element, ev: string, fn: EventListener): void => {
  el.addEventListener(ev, fn);
  onCleanup(() => el.removeEventListener(ev, fn));
};

export const _input = (el: Element, fn: (value: string, e: Event) => void): void => {
  _on(el, 'compositionstart', () => composingSet.add(el));
  _on(el, 'compositionend', (e) => {
    if (composingSet.delete(el)) fn((el as HTMLInputElement).value, e);
  });
  _on(el, 'input', (e) => {
    if (!composingSet.has(el) && !(e as InputEvent).isComposing)
      fn((el as HTMLInputElement).value, e);
  });
};

export function toNodes(v: Renderable): Node[] {
  if (v == null || typeof v === 'boolean') return [];
  if (v instanceof Node) return v.nodeType === 11 ? [...v.childNodes] : [v];
  if (Array.isArray(v)) return v.flatMap(toNodes);
  if (typeof v === 'object' && RENDER_SYMBOL in v) return toNodes(v[RENDER_SYMBOL]());
  return [document.createTextNode(String(v))];
}

const rm = (n: Node) => n.parentNode?.removeChild(n);
const cmt = () => document.createComment('');

const ins = (p: Node | null, nodes: Node[], a: Node) => {
  if (p) for (let i = 0; i < nodes.length; i++) p.insertBefore(nodes[i], a);
};

export const _fragAnchor = () => {
  const f = document.createDocumentFragment();
  return [f, f.appendChild(cmt())] as const;
};

const noH = <T>(fn: () => T): T => {
  const s = hCur;
  hCur = null;
  try {
    return fn();
  } finally {
    hCur = s;
  }
};

const leaveNodes = (o: Owner | null, list: Node[], imm?: boolean) => {
  const snap = !imm && o && _ex ? list.slice() : null;
  if (!snap || !_ex!(o!, () => snap.forEach(rm))) list.forEach(rm);
  if (o) disposeOwner(o);
};

export function _createSwapper(anchor: Comment) {
  let owner: Owner | null = null;
  let nodes: Node[] = [];
  const clear = (imm?: boolean) => {
    if (owner || nodes.length) leaveNodes(owner, nodes, imm);
    owner = null;
    nodes = [];
  };
  onCleanup(() => clear(true));
  return (fn?: () => Renderable, eh?: (err: Error) => void) => {
    clear();
    if (!fn) return;
    let aborted = false;
    noH(() => {
      owner = createChildOwner(
        undefined,
        eh &&
          ((e) => {
            aborted = true;
            clear(true);
            eh(e);
          })
      );
      try {
        const built = runWithOwner(owner, () => toNodes(fn()));
        if (!aborted) ins(anchor.parentNode, (nodes = built), anchor);
      } catch (err) {
        const cur = owner;
        if (!eh) clear(true);
        handleError(err, cur);
      }
    });
  };
}

export function _mount(anchor: Comment, value: Renderable | (() => Renderable)): void {
  if (typeof value === 'function') {
    const swap = _createSwapper(anchor);
    createEffect(() => swap(value));
  } else {
    noH(() => ins(anchor.parentNode, toNodes(value), anchor));
  }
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
            fn = (typeof src === 'function' ? src() : src) ? b.then : b.else;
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
  for (let i = 0; i < a.length; i++) {
    const v = a[i];
    if (v < 0) continue;
    let lo = 0,
      hi = r.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (a[r[m]] < v) lo = m + 1;
      else hi = m;
    }
    if (lo === r.length || v < a[r[lo]]) {
      if (lo) p[i] = r[lo - 1];
      r[lo] = i;
    }
  }
  for (let k = r.length, l = k ? r[k - 1] : -1; k--; l = p[l]) r[k] = l;
  return r;
}

interface ListEntry<T> {
  k: string | number;
  o: Owner;
  n: Node[];
  x: Signal<T>;
  i: Signal<number>;
  j: number;
}

export type ReactiveItem<T> = (() => T) & (T extends object ? Readonly<T> : unknown);

export const _itemProxy = <T>(sig: Signal<T>): ReactiveItem<T> =>
  new Proxy(sig as unknown as ReactiveItem<T>, {
    get: (t, k) => {
      const c = t();
      return (
        c && typeof c === 'object' && k in (c as object)
          ? (c as Record<PropertyKey, unknown>)
          : (t as unknown as Record<PropertyKey, unknown>)
      )[k];
    },
  });

export function List<T>(
  itemsFn: T[] | (() => T[]),
  keyFn: (item: T, index: number) => string | number,
  renderItem: (item: ReactiveItem<T>, index: () => number) => Renderable
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const [frag, anchor] = _fragAnchor();
      let old: ListEntry<T>[] = [];
      let oldMap = new Map<string | number, ListEntry<T>>();
      const drop = (e: ListEntry<T>, imm?: boolean) => leaveNodes(e.o, e.n, imm);

      createEffect(() => {
        const items = typeof itemsFn === 'function' ? itemsFn() : itemsFn;
        const parent = anchor.parentNode!;
        const len = items.length;
        const next = new Array<ListEntry<T>>(len);
        const nextMap = new Map<string | number, ListEntry<T>>();
        const map = new Int32Array(len);

        noH(() => {
          for (let i = 0; i < len; i++) {
            const item = items[i];
            const k = keyFn(item, i);
            let e = oldMap.get(k);
            if (e) {
              e.x.set(item);
              e.i.set(i);
              map[i] = e.j;
            } else {
              const o = createChildOwner();
              const x = createSignal(item);
              const idx = createSignal(i);
              const px = _itemProxy(x);
              const built = runWithOwner(o, () => toNodes(renderItem(px, idx)));
              const n = built.length ? built : [cmt()];
              e = { k, o, n, x, i: idx, j: i };
              map[i] = -1;
            }
            e.j = i;
            next[i] = e;
            nextMap.set(k, e);
          }
        });

        for (const e of old) if (!nextMap.has(e.k)) drop(e);

        const lis = computeLIS(map);
        for (let i = len - 1, li = lis.length - 1, ref: Node = anchor; i >= 0; i--) {
          const e = next[i];
          if (map[i] >= 0 && li >= 0 && i === lis[li]) {
            li--;
          } else {
            for (let m = 0; m < e.n.length; m++) parent.insertBefore(e.n[m], ref);
          }
          ref = e.n[0];
        }
        old = next;
        oldMap = nextMap;
      });

      onCleanup(() => {
        old.forEach((e) => drop(e, true));
        old = [];
        oldMap.clear();
      });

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
      const f = document.createDocumentFragment();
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
  let disposeRoot!: () => void;
  createRoot((dispose) => {
    disposeRoot = () => {
      if (host._kd === disposeRoot) host._kd = undefined;
      dispose();
    };
    const nodes = toNodes(typeof viewInput === 'function' ? viewInput() : viewInput);
    nodes.forEach((n) => {
      if (n.parentNode !== container) container.appendChild(n);
    });
    onCleanup(() => nodes.forEach(rm));
  });
  return (host._kd = disposeRoot);
}
