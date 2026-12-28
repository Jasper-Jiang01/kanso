import {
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

const tplCache = new Map<string, Node>();
const composingSet = new WeakSet<Element>();

export function _tpl(html: string): () => Node {
  let c = tplCache.get(html);
  if (!c) {
    const t = document.createElement('template');
    t.innerHTML = html;
    tplCache.set(html, (c = t.content.firstChild!));
  }
  return () => c!.cloneNode(true);
}

export function _walk(root: Node, path: number[]): Node {
  let cur = root;
  for (let i = 0; i < path.length; i++) {
    let ch = cur.firstChild!;
    for (let s = path[i]; s-- > 0; ) ch = ch.nextSibling!;
    cur = ch;
  }
  return cur;
}

const bind = (g: () => unknown, fn: (v: unknown) => void): void => {
  createEffect(() => fn(g()));
};

export const _text = (n: Text, g: () => unknown): void =>
  bind(g, (v) => (n.data = v == null || v === false ? '' : String(v)));

export const _attr = (el: Element, k: string, g: () => unknown): void =>
  bind(g, (v) => {
    if (k === 'value' && k in el) {
      if (composingSet.has(el)) return;
      const s = v == null ? '' : String(v);
      if ((el as HTMLInputElement).value !== s) (el as HTMLInputElement).value = s;
    } else if (k in el && typeof (el as unknown as Record<string, unknown>)[k] === 'boolean') {
      (el as unknown as Record<string, unknown>)[k] = Boolean(v);
    } else if (v == null || v === false) el.removeAttribute(k);
    else el.setAttribute(k, v === true ? '' : String(v));
  });

export const _class = (el: Element, cls: string, g: () => boolean): void =>
  bind(g, (v) => el.classList.toggle(cls, Boolean(v)));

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

function toNodes(v: Renderable): Node[] {
  if (v == null || typeof v === 'boolean') return [];
  if (v instanceof DocumentFragment) return [...v.childNodes];
  if (v instanceof Node) return [v];
  if (Array.isArray(v)) return v.flatMap(toNodes);
  if (typeof v === 'object' && RENDER_SYMBOL in v) return toNodes(v[RENDER_SYMBOL]());
  return [document.createTextNode(String(v))];
}

const rm = (n: Node) => n.parentNode?.removeChild(n);

const ins = (p: Node | null, nodes: Node[], a: Node) => {
  if (p) for (let i = 0; i < nodes.length; i++) p.insertBefore(nodes[i], a);
};

const fragAnchor = () => {
  const f = document.createDocumentFragment();
  return [f, f.appendChild(document.createComment(''))] as const;
};

function createSwapper(anchor: Comment) {
  let owner: Owner | null = null;
  let nodes: Node[] = [];
  const clear = () => {
    if (owner) disposeOwner(owner);
    owner = null;
    nodes.forEach(rm);
    nodes = [];
  };
  onCleanup(clear);
  return (fn?: () => Renderable, eh?: (err: Error) => void) => {
    clear();
    if (!fn) return;
    let aborted = false;
    owner = createChildOwner(
      undefined,
      eh &&
        ((e) => {
          aborted = true;
          clear();
          eh(e);
        })
    );
    try {
      const built = runWithOwner(owner, () => toNodes(fn()));
      if (!aborted) ins(anchor.parentNode, (nodes = built), anchor);
    } catch (err) {
      const cur = owner;
      if (!eh) clear();
      handleError(err, cur);
    }
  };
}

export function _mount(anchor: Comment, value: Renderable | (() => Renderable)): void {
  if (typeof value === 'function') {
    const swap = createSwapper(anchor);
    createEffect(() => swap(value));
  } else {
    ins(anchor.parentNode, toNodes(value), anchor);
  }
}

export const RawHTML = (factory: () => Node): RenderableObject => ({
  [RENDER_SYMBOL]: factory,
});

export function Catch(
  tryRender: () => Renderable,
  fallback: (err: Error, reset: () => void) => Renderable
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const [frag, anchor] = fragAnchor();
      const errSig = createSignal<Error | null>(null);
      const swap = createSwapper(anchor);
      const reset = () => errSig.set(null);
      createEffect(() => {
        const e = errSig();
        if (e) swap(() => fallback(e, reset));
        else swap(tryRender, (caught) => errSig.set(caught));
      });
      return frag;
    },
  };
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
export function Match(source: () => boolean, branches: BooleanBranches): RenderableObject;
export function Match<T>(
  src: Resource<T> | (() => boolean),
  br: ResourceBranches<T> | BooleanBranches
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const [frag, anchor] = fragAnchor();
      const swap = createSwapper(anchor);
      createEffect(() => {
        if (typeof src === 'function') {
          const b = br as BooleanBranches;
          swap(src() ? b.then : b.else);
        } else {
          const b = br as ResourceBranches<T>;
          const st = src.status;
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

// Longest Increasing Subsequence (returns indices into `arr`)
function computeLIS(arr: Int32Array): number[] {
  const res: number[] = [];
  const p = new Int32Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    const val = arr[i];
    if (val < 0) continue;
    if (!res.length || arr[res[res.length - 1]] < val) {
      p[i] = res.length ? res[res.length - 1] : -1;
      res.push(i);
    } else {
      let lo = 0, hi = res.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (arr[res[mid]] < val) lo = mid + 1;
        else hi = mid;
      }
      if (val < arr[res[lo]]) {
        if (lo) p[i] = res[lo - 1];
        res[lo] = i;
      }
    }
  }
  for (let k = res.length, last = k ? res[k - 1] : -1; k-- > 0; ) {
    res[k] = last;
    last = p[last];
  }
  return res;
}

interface ListEntry<T> {
  k: string | number;
  o: Owner;
  n: Node[]; // supports single node AND multi-node fragments!
  x: Signal<T>;
  i: Signal<number>;
  j: number;
}

export function List<T>(
  itemsFn: () => T[],
  keyFn: (item: T, index: number) => string | number,
  renderItem: (item: () => T, index: () => number) => Renderable
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const [frag, anchor] = fragAnchor();
      let old: ListEntry<T>[] = [];
      let oldMap = new Map<string | number, ListEntry<T>>();
      const drop = (e: ListEntry<T>) => (e.n.forEach(rm), disposeOwner(e.o));

      createEffect(() => {
        const items = itemsFn();
        const parent = anchor.parentNode!;
        const len = items.length;
        const next = new Array<ListEntry<T>>(len);
        const nextMap = new Map<string | number, ListEntry<T>>();
        const map = new Int32Array(len);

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
            const built = runWithOwner(o, () => toNodes(renderItem(x, idx)));
            const n = built.length ? built : [document.createComment('')];
            e = { k, o, n, x, i: idx, j: i };
            map[i] = -1;
          }
          e.j = i;
          next[i] = e;
          nextMap.set(k, e);
        }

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
        old.forEach(drop);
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
  const fn = render ? () => render(mOrFn as M) : (mOrFn as () => Renderable);
  return (): RenderableObject => ({
    [RENDER_SYMBOL]() {
      const nodes = toNodes(fn());
      if (nodes.length === 1) return nodes[0];
      const f = document.createDocumentFragment();
      nodes.forEach((n) => f.appendChild(n));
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
    nodes.forEach((n) => container.appendChild(n));
    onCleanup(() => nodes.forEach(rm));
  });
  return (host._kd = disposeRoot);
}

export function defineElement(tagName: string, viewFn: () => Renderable): void {
  if (customElements.get(tagName)) return;
  customElements.define(
    tagName,
    class extends HTMLElement {
      private d: (() => void) | null = null;
      connectedCallback() {
        this.d ??= mount(viewFn, this);
      }
      disconnectedCallback() {
        this.d?.();
        this.d = null;
      }
    }
  );
}
