import { trackInput } from './reactive-object.js';
import {
  _host,
  _setEx,
  batch,
  createChildOwner,
  createEffect,
  createSignal,
  disposeOwner,
  flushSync,
  getOwner,
  onCleanup,
  runWithOwner,
  type Owner,
} from './signal.js';
import {
  RENDER_SYMBOL,
  _createSwapper,
  _fragAnchor,
  mount,
  toNodes,
  type Renderable,
  type RenderableObject,
} from './dom.js';

export const RawHTML = (factory: (document: Document) => Node): RenderableObject => ({
  [RENDER_SYMBOL]: () => factory(_host().document),
});

export function Catch(
  tryRender: () => Renderable,
  fallback: (err: Error, reset: () => void) => Renderable
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const [frag, anchor] = _fragAnchor();
      const errSig = createSignal<Error | null>(null);
      const swap = _createSwapper(anchor);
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

export type ExitHook = () => Promise<unknown> | void;

const exitHooksMap = new WeakMap<Owner, ExitHook[]>();
let exitRegistered = false;

function runOwnerExits(o: Owner, done: () => void): boolean {
  // Collect hooks across `o` and any descendant owners before disposal!
  const hooks: ExitHook[] = [];
  const collect = (cur: Owner) => {
    const list = exitHooksMap.get(cur);
    if (list?.length) {
      hooks.push(...list);
      exitHooksMap.delete(cur);
    }
    cur.ch?.forEach(collect);
  };
  collect(o);
  if (!hooks.length) return false;

  const pending: Promise<unknown>[] = [];
  for (const fn of hooks) {
    const r = fn();
    if (r && typeof (r as Promise<unknown>).then === 'function') {
      pending.push(r as Promise<unknown>);
    }
  }
  if (pending.length) {
    Promise.allSettled(pending).then(done);
    return true;
  }
  return false;
}

export function onExit(fn: ExitHook): void {
  const o = getOwner();
  if (!o || o.z) return;
  if (!exitRegistered) {
    exitRegistered = true;
    _setEx(runOwnerExits);
  }
  let list = exitHooksMap.get(o);
  if (!list) exitHooksMap.set(o, (list = []));
  list.push(fn);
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

export function Portal(
  target: Element | string,
  content: () => Renderable
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const { document } = _host();
      const anchor = document.createComment('k-portal');
      const host =
        typeof target === 'string'
          ? document.querySelector?.(target) ?? document.body
          : target;
      const portalOwner = createChildOwner();
      const nodes = runWithOwner(portalOwner, () => toNodes(content()));
      for (const n of nodes) host.appendChild(n);

      onCleanup(() => {
        const removeAll = () => {
          for (const n of nodes) n.parentNode?.removeChild(n);
        };
        if (!runOwnerExits(portalOwner, removeAll)) removeAll();
        disposeOwner(portalOwner);
      });

      return anchor;
    },
  };
}

export function withViewTransition(fn: () => void): void {
  const run = () => {
    batch(fn);
    flushSync();
  };
  const doc =
    typeof document !== 'undefined'
      ? (document as Document & { startViewTransition?: (cb: () => void) => unknown })
      : undefined;
  if (doc && typeof doc.startViewTransition === 'function') {
    doc.startViewTransition(run);
  } else {
    run();
  }
}

export interface DirectiveHandle<Opts = any> {
  update?: (nextOptions: Opts) => void;
  destroy?: () => void;
}

export type DirectiveCleanup<Opts = any> = (() => void) | DirectiveHandle<Opts> | void;

export type DomDirective<El extends HTMLElement = HTMLElement, Opts = void> = (
  el: El,
  options: Opts
) => DirectiveCleanup<Opts>;

/**
 * Internal & runtime lifecycle bridge for `.use(directive, options?)`.
 * Connects any vanilla DOM library (ECharts, Monaco, Canvas, Sortable, IntersectionObserver)
 * to Kanso's reactive Signal graph and Owner disposal tree with zero adapter boilerplate.
 */
export function _use<El extends HTMLElement, Opts>(
  el: El,
  directive: DomDirective<El, Opts>,
  getOptions?: () => Opts
): void {
  const initialOpts = getOptions ? getOptions() : (undefined as Opts);
  const res = directive(el, initialOpts);
  if (typeof res === 'function') {
    onCleanup(res);
  } else if (res && typeof res === 'object') {
    if (typeof res.update === 'function' && getOptions) {
      let first = true;
      createEffect(() => {
        const val = getOptions();
        trackInput(val);
        if (first) {
          first = false;
          return;
        }
        res.update!(val);
      });
    }
    if (typeof res.destroy === 'function') {
      onCleanup(() => res.destroy!());
    }
  }
}
