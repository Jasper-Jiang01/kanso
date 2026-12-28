import {
  _host,
  RENDER_SYMBOL,
  _attr,
  _class,
  _on,
  batch,
  createChildOwner,
  createDerived,
  createEffect,
  createSignal,
  disposeOwner,
  onCleanup,
  runWithOwner,
  type Owner,
  type Renderable,
  type RenderableObject,
} from '@kanso/core/runtime';

export type RouterMode = 'history' | 'hash' | 'memory';

export type ExtractRouteParams<P extends string> =
  P extends `${string}:${infer Param}/${infer Rest}`
    ? { [K in Param | keyof ExtractRouteParams<`/${Rest}`>]: string }
    : P extends `${string}:${infer Param}`
      ? { [K in Param]: string }
      : Record<string, string>;

export interface RouteContext<P extends Record<string, string> = Record<string, string>> {
  params: () => P;
  query: () => Record<string, string>;
  path: () => string;
}

export type RouteViewFn<P extends Record<string, string> = Record<string, string>> = (
  ctx: RouteContext<P>
) => Renderable;

export interface RouteRecord<Path extends string = string> {
  path: Path;
  view?: RouteViewFn<ExtractRouteParams<Path>>;
  lazy?: () => Promise<
    | { default: RouteViewFn<ExtractRouteParams<Path>> }
    | RouteViewFn<ExtractRouteParams<Path>>
  >;
  loading?: () => Renderable;
  preload?: (ctx: {
    params: ExtractRouteParams<Path>;
    query: Record<string, string>;
    path: string;
  }) => void | Promise<unknown>;
}

export interface RouterOptions {
  routes: RouteRecord<any>[];
  mode?: RouterMode;
  initialUrl?: string;
  fallback?: () => Renderable;
  viewTransition?: boolean;
}

export interface Router {
  readonly mode: RouterMode;
  path: () => string;
  search: () => string;
  params: () => Record<string, string>;
  query: () => Record<string, string>;
  push(to: string): void;
  replace(to: string): void;
  isActive(targetPath: string, exact?: boolean): boolean;
  href(to: string): string;
  dispose(): void;
  /** @internal */
  _match: () => { route: RouteRecord<any> | null; params: Record<string, string> };
  /** @internal */
  _fallback?: () => Renderable;
}

function normalizePath(p: string): string {
  if (!p) return '/';
  const clean = p.startsWith('/') ? p : `/${p}`;
  return clean.length > 1 && clean.endsWith('/') ? clean.slice(0, -1) : clean;
}

function splitUrl(raw: string): [string, string] {
  const qIdx = raw.indexOf('?');
  if (qIdx === -1) return [normalizePath(raw), ''];
  return [normalizePath(raw.slice(0, qIdx)), raw.slice(qIdx)];
}

function parseQuery(search: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!search || search === '?') return out;
  const sp = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  sp.forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

function matchPath(
  pattern: string,
  pathname: string
): Record<string, string> | null {
  if (pattern === '*') return {};
  const pat = normalizePath(pattern);
  if (pat === pathname && !pat.includes(':')) return {};

  const patSegs = pat.split('/').filter(Boolean);
  const urlSegs = pathname.split('/').filter(Boolean);
  const hasWildcard = patSegs[patSegs.length - 1] === '*';

  if (!hasWildcard && patSegs.length !== urlSegs.length) return null;
  if (hasWildcard && urlSegs.length < patSegs.length - 1) return null;

  const params: Record<string, string> = {};
  for (let i = 0; i < patSegs.length; i++) {
    const seg = patSegs[i];
    if (seg === '*') {
      params['*'] = urlSegs.slice(i).map(decodeURIComponent).join('/');
      return params;
    }
    if (seg.startsWith(':')) {
      params[seg.slice(1)] = decodeURIComponent(urlSegs[i]);
    } else if (seg !== urlSegs[i]) {
      return null;
    }
  }
  return params;
}

export function route<const Path extends string>(record: RouteRecord<Path>): RouteRecord<Path> {
  return record;
}

export function createRouter(options: RouterOptions): Router {
  const { document } = _host();
  const mode: RouterMode = document !== globalThis.document
    ? 'memory'
    : options.mode ?? (typeof window === 'undefined' ? 'memory' : 'history');

  const readCurrentUrl = (): string => {
    if (mode === 'memory' || typeof window === 'undefined') {
      return options.initialUrl ?? '/';
    }
    if (mode === 'hash') {
      const h = window.location.hash.slice(1);
      return h || options.initialUrl || '/';
    }
    return `${window.location.pathname}${window.location.search}`;
  };

  const [initPath, initSearch] = splitUrl(readCurrentUrl());
  const pathSig = createSignal(initPath);
  const searchSig = createSignal(initSearch);

  const queryDerived = createDerived(() => parseQuery(searchSig()));

  const matchDerived = createDerived(() => {
    const p = pathSig();
    for (const r of options.routes) {
      const params = matchPath(r.path, p);
      if (params) return { route: r, params };
    }
    return { route: null, params: {} };
  });

  const paramsDerived = createDerived(() => matchDerived().params);

  const firePreload = (pathname: string, search: string) => {
    for (const r of options.routes) {
      const params = matchPath(r.path, pathname);
      if (params) {
        r.preload?.({ params, query: parseQuery(search), path: pathname });
        break;
      }
    }
  };

  // Trigger preload for initial route
  firePreload(initPath, initSearch);

  const applyUrl = (to: string, replace: boolean) => {
    const [nextPath, nextSearch] = splitUrl(to);
    if (nextPath === pathSig() && nextSearch === searchSig()) return;

    // Fire preload in parallel before/during view mount!
    firePreload(nextPath, nextSearch);

    if (typeof window !== 'undefined') {
      if (mode === 'history') {
        const full = `${nextPath}${nextSearch}`;
        if (replace) window.history.replaceState(null, '', full);
        else window.history.pushState(null, '', full);
      } else if (mode === 'hash') {
        const full = `#${nextPath}${nextSearch}`;
        if (replace) window.location.replace(full);
        else window.location.hash = `${nextPath}${nextSearch}`;
      }
    }

    const commitSignals = () => {
      batch(() => {
        pathSig.set(nextPath);
        searchSig.set(nextSearch);
      });
    };

    const doc =
      options.viewTransition && typeof document !== 'undefined'
        ? (document as Document & { startViewTransition?: (cb: () => void) => unknown })
        : undefined;
    if (doc && typeof doc.startViewTransition === 'function') {
      doc.startViewTransition(commitSignals);
    } else {
      commitSignals();
    }
  };

  const syncFromWindow = () => {
    const [nextPath, nextSearch] = splitUrl(readCurrentUrl());
    firePreload(nextPath, nextSearch);
    const commitSignals = () => {
      batch(() => {
        pathSig.set(nextPath);
        searchSig.set(nextSearch);
      });
    };

    const doc =
      options.viewTransition && typeof document !== 'undefined'
        ? (document as Document & { startViewTransition?: (cb: () => void) => unknown })
        : undefined;
    if (doc && typeof doc.startViewTransition === 'function') {
      doc.startViewTransition(commitSignals);
    } else {
      commitSignals();
    }
  };

  let cleanupWindow: (() => void) | null = null;
  if (typeof window !== 'undefined' && mode !== 'memory') {
    const ev = mode === 'hash' ? 'hashchange' : 'popstate';
    window.addEventListener(ev, syncFromWindow);
    cleanupWindow = () => window.removeEventListener(ev, syncFromWindow);
  }

  return {
    mode,
    path: pathSig,
    search: searchSig,
    params: paramsDerived,
    query: queryDerived,
    push: (to) => applyUrl(to, false),
    replace: (to) => applyUrl(to, true),
    isActive: (targetPath, exact = true) => {
      const cur = pathSig();
      const norm = normalizePath(targetPath);
      return exact ? cur === norm : cur === norm || cur.startsWith(`${norm}/`);
    },
    href: (to) => {
      const [p, s] = splitUrl(to);
      return mode === 'hash' ? `#${p}${s}` : `${p}${s}`;
    },
    dispose: () => {
      cleanupWindow?.();
      cleanupWindow = null;
    },
    _match: matchDerived,
    _fallback: options.fallback,
  };
}

function toNodes(v: Renderable): Node[] {
  if (v == null || typeof v === 'boolean') return [];
  if (v instanceof _host().DocumentFragment) return [...v.childNodes];
  if (v instanceof _host().Node) return [v];
  if (Array.isArray(v)) return v.flatMap(toNodes);
  if (typeof v === 'object' && RENDER_SYMBOL in v) return toNodes(v[RENDER_SYMBOL]());
  return [_host().document.createTextNode(String(v))];
}

export function RouterOutlet(router: Router): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const frag = _host().document.createDocumentFragment();
      const anchor = frag.appendChild(_host().document.createComment('k-outlet'));

      let activeRoute: RouteRecord<any> | null | undefined = undefined;
      let routeOwner: Owner | null = null;
      let routeNodes: Node[] = [];
      let navToken = 0;

      const clear = () => {
        if (routeOwner) disposeOwner(routeOwner);
        routeOwner = null;
        for (const n of routeNodes) n.parentNode?.removeChild(n);
        routeNodes = [];
      };
      onCleanup(clear);

      const mountFn = (fn: () => Renderable) => {
        clear();
        routeOwner = createChildOwner();
        routeNodes = runWithOwner(routeOwner, () => toNodes(fn()));
        const parent = anchor.parentNode;
        if (parent) {
          for (const n of routeNodes) parent.insertBefore(n, anchor);
        }
      };

      const ctx: RouteContext = {
        params: router.params,
        query: router.query,
        path: router.path,
      };

      createEffect(() => {
        const matched = router._match().route;
        // If only params/query changed on the SAME route record, keep mounted view alive (zero remount!)
        if (matched === activeRoute) return;
        activeRoute = matched;
        const token = ++navToken;

        if (!matched) {
          if (router._fallback) mountFn(router._fallback);
          else clear();
          return;
        }

        if (matched.view) {
          const viewFn = matched.view;
          mountFn(() => viewFn(ctx));
          return;
        }

        if (matched.lazy) {
          if (matched.loading) mountFn(matched.loading);
          else clear();

          matched.lazy().then((mod) => {
            if (token !== navToken) return; // Stale navigation cancelled!
            const viewFn = typeof mod === 'function' ? mod : mod.default;
            mountFn(() => viewFn(ctx));
          });
        }
      });

      return frag;
    },
  };
}

export interface LinkOptions {
  exact?: boolean;
  class?: string;
  activeClass?: string;
}

export function Link(
  router: Router,
  to: string,
  label: string | (() => string),
  opts: LinkOptions = {}
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const a = _host().document.createElement('a');
      a.href = router.href(to);
      a.className = opts.class ?? 'k-btn _btn';
      a.style.textDecoration = 'none';

      if (typeof label === 'function') {
        const t = _host().document.createTextNode('');
        a.appendChild(t);
        createEffect(() => {
          t.data = label();
        });
      } else {
        a.textContent = label;
      }

      const activeCls = opts.activeClass ?? 'k-v-primary';
      _class(a, activeCls, () => router.isActive(to.split('?')[0], opts.exact ?? true));
      _attr(a, 'aria-current', () =>
        router.isActive(to.split('?')[0], opts.exact ?? true) ? 'page' : false
      );

      _on(a, 'click', (e) => {
        const me = e as MouseEvent;
        if (
          me.defaultPrevented ||
          me.button !== 0 ||
          me.metaKey ||
          me.ctrlKey ||
          me.shiftKey ||
          me.altKey
        ) {
          return;
        }
        e.preventDefault();
        router.push(to);
      });

      return a;
    },
  };
}
