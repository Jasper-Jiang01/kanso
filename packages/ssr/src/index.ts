import {
  BASE_CSS,
  RENDER_SYMBOL,
  _hyd,
  batch,
  createEffect,
  createRoot,
  flushSync,
  mount,
  provide,
  type ContextToken,
  type Renderable,
  type RenderableObject,
  type Resource,
} from '@kanso/core';
import {
  SSRComment,
  SSRElement,
  SSRFragment,
  SSRNode,
  SSRText,
  createSSRDocument,
} from './server-dom.js';

export interface RenderSSRResult {
  html: string;
  stateScript: string;
  css: string;
}

export type ScopedBinding<T = any> = readonly [ContextToken<T>, T];

export interface RenderSSROptions {
  models?: Record<string, Record<string, unknown>>;
  provide?: ScopedBinding[];
  includeBaseCss?: boolean;
  timeoutMs?: number;
}

interface AsyncStoreLike<T> {
  run<R>(store: T, fn: () => R): R;
  getStore(): T | undefined;
}

// Per-request isolated SSRDocument storage (prevents concurrent async SSR cross-request clobbering
// while remaining 100% browser-bundle & Edge safe with zero static `node:` imports)
let docStorage: AsyncStoreLike<ReturnType<typeof createSSRDocument>> | null = null;
let syncActiveDoc: ReturnType<typeof createSSRDocument> | null = null;

async function ensureAsyncDocStorage(): Promise<AsyncStoreLike<ReturnType<typeof createSSRDocument>> | null> {
  if (docStorage) return docStorage;
  try {
    const dynImport = new Function('m', 'return import(m)') as (m: string) => Promise<{
      AsyncLocalStorage?: new <T>() => AsyncStoreLike<T>;
    }>;
    const mod = await dynImport('node:async_hooks');
    if (mod?.AsyncLocalStorage) {
      docStorage = new mod.AsyncLocalStorage();
    }
  } catch {
    docStorage = null;
  }
  return docStorage;
}

let activeSSRCount = 0;
let savedGlobals: {
  document: unknown;
  Node: unknown;
  DocumentFragment: unknown;
  Element: unknown;
  HTMLElement: unknown;
  Text: unknown;
  Comment: unknown;
} | null = null;

function enterSSRGlobals(fallbackDoc: ReturnType<typeof createSSRDocument>): () => void {
  const g = globalThis as Record<string, unknown>;
  if (activeSSRCount === 0) {
    const origDoc = g.document as Record<string, unknown> | undefined;
    const OrigNode = g.Node as Function | undefined;
    savedGlobals = {
      document: g.document,
      Node: g.Node,
      DocumentFragment: g.DocumentFragment,
      Element: g.Element,
      HTMLElement: g.HTMLElement,
      Text: g.Text,
      Comment: g.Comment,
    };

    const docProxy = new Proxy(fallbackDoc as unknown as Record<string, unknown>, {
      get(_target, prop) {
        const currentDoc = docStorage?.getStore() ?? syncActiveDoc;
        const active =
          (currentDoc as unknown as Record<string, unknown> | null) ??
          origDoc ??
          (fallbackDoc as unknown as Record<string, unknown>);
        const val = active[prop as string];
        return typeof val === 'function' ? val.bind(active) : val;
      },
    });

    class DualNode extends SSRNode {
      static override [Symbol.hasInstance](instance: unknown): boolean {
        if (!instance || typeof instance !== 'object') return false;
        if (Object.prototype.isPrototypeOf.call(SSRNode.prototype, instance)) return true;
        return OrigNode ? OrigNode[Symbol.hasInstance](instance) : false;
      }
    }

    g.document = docProxy;
    g.Node = DualNode;
    g.DocumentFragment = SSRFragment;
    g.Element = SSRElement;
    g.HTMLElement = SSRElement;
    g.Text = SSRText;
    g.Comment = SSRComment;
  }
  activeSSRCount++;

  let exited = false;
  return () => {
    if (exited) return;
    exited = true;
    if (--activeSSRCount === 0 && savedGlobals) {
      g.document = savedGlobals.document;
      g.Node = savedGlobals.Node;
      g.DocumentFragment = savedGlobals.DocumentFragment;
      g.Element = savedGlobals.Element;
      g.HTMLElement = savedGlobals.HTMLElement;
      g.Text = savedGlobals.Text;
      g.Comment = savedGlobals.Comment;
      savedGlobals = null;
    }
  };
}

function withServerDOM<T>(fn: (doc: ReturnType<typeof createSSRDocument>) => T): T {
  const ssrDoc = createSSRDocument();
  const prevSync = syncActiveDoc;
  syncActiveDoc = ssrDoc;
  const exit = enterSSRGlobals(ssrDoc);
  try {
    return docStorage ? docStorage.run(ssrDoc, () => fn(ssrDoc)) : fn(ssrDoc);
  } finally {
    syncActiveDoc = prevSync;
    exit();
  }
}

async function withServerDOMAsync<T>(
  fn: (doc: ReturnType<typeof createSSRDocument>) => Promise<T>
): Promise<T> {
  const store = await ensureAsyncDocStorage();
  const ssrDoc = createSSRDocument();
  const exit = enterSSRGlobals(ssrDoc);
  try {
    if (store) {
      return await store.run(ssrDoc, () => fn(ssrDoc));
    }
    const prevSync = syncActiveDoc;
    syncActiveDoc = ssrDoc;
    try {
      return await fn(ssrDoc);
    } finally {
      syncActiveDoc = prevSync;
    }
  } finally {
    exit();
  }
}

// Safely serialize state JSON preventing </script> XSS breakouts
export function serializeState(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function dehydrateModels(
  models: Record<string, Record<string, unknown>>
): Record<string, Record<string, unknown>> {
  const snapshot: Record<string, Record<string, unknown>> = {};
  for (const [name, modelInst] of Object.entries(models)) {
    const entry: Record<string, unknown> = {};
    for (const key of Object.keys(modelInst)) {
      const desc = Object.getOwnPropertyDescriptor(modelInst, key);
      // Only serialize mutable source state properties (those with a setter!)
      if (desc?.set && desc?.get) {
        const val = modelInst[key];
        if (typeof val !== 'function') entry[key] = val;
      }
    }
    snapshot[name] = entry;
  }
  return snapshot;
}

export function hydrateModels(
  models: Record<string, Record<string, unknown>>,
  rawSnapshot?: Record<string, Record<string, unknown>>
): void {
  let payload = rawSnapshot;
  if (!payload && typeof document !== 'undefined') {
    const script = document.getElementById('__KANSO_STATE__');
    if (script?.textContent) {
      payload = JSON.parse(script.textContent) as Record<string, Record<string, unknown>>;
    }
  }
  if (!payload) return;

  batch(() => {
    for (const [name, values] of Object.entries(payload!)) {
      const target = models[name];
      if (!target || !values) continue;
      for (const [k, v] of Object.entries(values)) {
        const desc = Object.getOwnPropertyDescriptor(target, k);
        if (desc?.set) target[k] = v;
      }
    }
  });
}

function mountIntoSSRDoc(
  doc: ReturnType<typeof createSSRDocument>,
  viewInput: Renderable | (() => Renderable),
  bindings?: ScopedBinding[]
): { container: SSRElement; dispose: () => void } {
  const container = doc.createElement('div') as SSRElement;
  let dispose!: () => void;
  createRoot((d) => {
    dispose = d;
    if (bindings) {
      for (const [token, val] of bindings) {
        provide(token, val);
      }
    }
    const v = typeof viewInput === 'function' ? viewInput() : viewInput;
    const appendRenderable = (item: Renderable) => {
      if (item == null || typeof item === 'boolean') return;
      if (Array.isArray(item)) {
        for (const sub of item) appendRenderable(sub);
        return;
      }
      if (item instanceof SSRNode) {
        container.appendChild(item);
        return;
      }
      if (typeof item === 'object' && RENDER_SYMBOL in item) {
        appendRenderable((item as RenderableObject)[RENDER_SYMBOL]());
        return;
      }
      container.appendChild(doc.createTextNode(String(item)));
    };
    appendRenderable(v);
    flushSync();
  });
  return { container, dispose };
}

function collectResources(models?: Record<string, Record<string, unknown>>): Resource<unknown>[] {
  const list: Resource<unknown>[] = [];
  if (!models) return list;
  for (const inst of Object.values(models)) {
    for (const key of Object.keys(inst)) {
      const val = inst[key];
      if (
        val &&
        typeof val === 'object' &&
        'status' in val &&
        'data' in val &&
        'refetch' in val
      ) {
        list.push(val as Resource<unknown>);
      }
    }
  }
  return list;
}

function finalizeSSRResult(
  doc: ReturnType<typeof createSSRDocument>,
  container: SSRElement,
  options: RenderSSROptions
): RenderSSRResult {
  const html = container.childNodes.map((c) => c.toHtml()).join('');
  const runtimeRules = doc.head.childNodes
    .map((c) => (c instanceof SSRElement ? c.textContent : ''))
    .join('\n');
  const stateJson = options.models ? serializeState(dehydrateModels(options.models)) : '';
  const stateScript = stateJson
    ? `<script id="__KANSO_STATE__" type="application/json">${stateJson}</script>`
    : '';
  const css = (options.includeBaseCss !== false ? BASE_CSS : '') + runtimeRules;
  return { html, stateScript, css };
}

export function renderToString(
  viewInput: Renderable | (() => Renderable),
  options: RenderSSROptions = {}
): string {
  return renderSSR(viewInput, options).html;
}

export function renderSSR(
  viewInput: Renderable | (() => Renderable),
  options: RenderSSROptions = {}
): RenderSSRResult {
  return withServerDOM((doc) => {
    const { container, dispose } = mountIntoSSRDoc(doc, viewInput, options.provide);
    try {
      return finalizeSSRResult(doc, container, options);
    } finally {
      dispose();
    }
  });
}

/**
 * Concurrent-safe async SSR renderer: isolates `document` via AsyncLocalStorage,
 * injects request-scoped `provide` models, and awaits pending async `$resource` boundaries.
 */
export async function renderSSRAsync(
  viewInput: Renderable | (() => Renderable),
  options: RenderSSROptions = {}
): Promise<RenderSSRResult> {
  return withServerDOMAsync(async (doc) => {
    const { container, dispose } = mountIntoSSRDoc(doc, viewInput, options.provide);
    try {
      const resources = collectResources(options.models);
      if (resources.some((r) => r.status === 'loading')) {
        const timeoutMs = options.timeoutMs ?? 5000;
        await new Promise<void>((resolve) => {
          let stopWatch: (() => void) | null = null;
          const timer = setTimeout(() => {
            stopWatch?.();
            resolve();
          }, timeoutMs);
          createRoot((d) => {
            stopWatch = d;
            createEffect(() => {
              if (resources.every((r) => r.status !== 'loading')) {
                clearTimeout(timer);
                queueMicrotask(() => {
                  d();
                  resolve();
                });
              }
            });
          });
        });
        flushSync();
      }
      return finalizeSSRResult(doc, container, options);
    } finally {
      dispose();
    }
  });
}

// Web-standard Streaming SSR (ReadableStream<Uint8Array>) for Node 18+, Cloudflare Workers, Edge
export function renderToStream(
  chunks: Array<() => Renderable>,
  options: RenderSSROptions = {}
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let idx = 0;

  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (idx === 0 && options.includeBaseCss) {
        controller.enqueue(encoder.encode(`<style id="__KANSO_CSS__">${BASE_CSS}</style>`));
      }
      if (idx < chunks.length) {
        const html = renderToString(chunks[idx++], {
          includeBaseCss: false,
          provide: options.provide,
        });
        controller.enqueue(encoder.encode(html));
        return;
      }
      if (options.models) {
        const json = serializeState(dehydrateModels(options.models));
        controller.enqueue(
          encoder.encode(`<script id="__KANSO_STATE__" type="application/json">${json}</script>`)
        );
      }
      controller.close();
    },
  });
}

// Scoped Island Architecture: static subtrees ship 0 JS; only Island() boundaries hydrate!
export interface IslandOptions {
  props?: Record<string, unknown>;
}

export function Island(
  name: string,
  viewFn: (props: Record<string, unknown>) => Renderable,
  opts: IslandOptions = {}
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const host = document.createElement('div');
      host.setAttribute('data-kanso-island', name);
      if (opts.props) {
        host.setAttribute('data-kanso-props', JSON.stringify(opts.props));
      }
      const out = viewFn(opts.props ?? {});
      if (out instanceof Node) {
        host.appendChild(out);
      } else if (out && typeof out === 'object' && RENDER_SYMBOL in out) {
        host.appendChild(out[RENDER_SYMBOL]());
      } else if (out != null && typeof out !== 'boolean') {
        host.appendChild(document.createTextNode(String(out)));
      }
      return host;
    },
  };
}

/**
 * Hydrates a server-rendered container IN PLACE without destroying existing DOM nodes.
 * Preserves element identity, focus, input selection, and attaches reactive Signal bindings & events.
 */
export function hydrate(
  viewInput: Renderable | (() => Renderable),
  container: Element
): () => void {
  const firstServerNode = container.firstChild;
  if (!firstServerNode) {
    return mount(viewInput, container);
  }
  _hyd(firstServerNode);
  try {
    return mount(viewInput, container);
  } finally {
    _hyd(null);
  }
}

export type HydrationStrategy = 'eager' | 'visible' | 'interaction';

export interface HydrateIslandsOptions {
  strategy?: HydrationStrategy;
  root?: ParentNode;
}

export function hydrateIslands(
  registry: Record<string, (props: Record<string, unknown>) => Renderable>,
  options: HydrateIslandsOptions = {}
): () => void {
  const root = options.root ?? document;
  const strategy = options.strategy ?? 'eager';
  const hosts = Array.from(root.querySelectorAll('[data-kanso-island]'));
  const disposers: Array<() => void> = [];

  const activate = (host: Element) => {
    if (host.getAttribute('data-kanso-hydrated') === 'true') return;
    const name = host.getAttribute('data-kanso-island');
    const factory = name ? registry[name] : undefined;
    if (!factory) return;

    const rawProps = host.getAttribute('data-kanso-props');
    const props = rawProps ? (JSON.parse(rawProps) as Record<string, unknown>) : {};
    host.setAttribute('data-kanso-hydrated', 'true');

    // In-place DOM adoption: existing server DOM nodes inside `host` stay untouched!
    disposers.push(hydrate(() => factory(props), host));
  };

  for (const host of hosts) {
    if (strategy === 'eager') {
      activate(host);
    } else if (strategy === 'interaction') {
      // Capture-phase listener hydrates in place BEFORE the event reaches target phase,
      // so the user's very first click/input/focus fires naturally on the preserved element!
      const events = ['pointerdown', 'keydown', 'focusin', 'click'];
      const onFirst = () => {
        for (const ev of events) host.removeEventListener(ev, onFirst, true);
        activate(host);
      };
      for (const ev of events) host.addEventListener(ev, onFirst, true);
      disposers.push(() => {
        for (const ev of events) host.removeEventListener(ev, onFirst, true);
      });
    } else if (strategy === 'visible' && typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          activate(host);
        }
      });
      io.observe(host);
      disposers.push(() => io.disconnect());
    } else {
      activate(host);
    }
  }

  return () => {
    for (const d of disposers) d();
    disposers.length = 0;
  };
}
