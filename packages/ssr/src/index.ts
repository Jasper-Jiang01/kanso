import {
  BASE_CSS,
  RENDER_SYMBOL,
  _hyd,
  batch,
  createEffect,
  createSignal,
  _host,
  createChildOwner,
  disposeOwner,
  runWithOwner,
  type Owner,
  mount,
  provide,
  type ContextToken,
  type Renderable,
  type RenderableObject,
  type Resource,
} from '@kanso/core';
import {
  SSRElement,
  SSRFragment,
  SSRNode,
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

interface StreamDocContext {
  onClose: (cleanup: () => void) => void;
  seq: number;
  register: (id: string, task: Promise<() => Renderable>) => void;
}

type SSRDocInstance = ReturnType<typeof createSSRDocument> & {
  _streamCtx?: StreamDocContext;
};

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

// Effects run with their original Owner even when an unrelated task resolves a
// resource. Neither the document nor its work queue is installed on globalThis.
function mountIntoSSRDoc(
  viewInput: Renderable | (() => Renderable),
  bindings?: ScopedBinding[],
  stream?: StreamDocContext,
  doc: SSRDocInstance = createSSRDocument()
) {
  doc._streamCtx = stream;
  const container = doc.createElement('div');
  const owner = createChildOwner(null);
  const pending: Array<() => void> = [];
  let notify: (() => void) | undefined;
  owner.host = {
    document: doc, Node: SSRNode, HTMLElement: SSRElement, DocumentFragment: SSRFragment,
    schedule(run: () => void) {
      if (!owner.z && pending.push(run) === 1 && notify) queueMicrotask(notify);
    },
  } as unknown as Owner['host'];

  function flush() {
    let cursor = 0;
    for (let round = 0; cursor < pending.length; round++) {
      if (round === 1000) throw new Error('effect loop');
      const end = pending.length;
      while (cursor < end) pending[cursor++]();
    }
    pending.length = 0;
  }

  function dispose() {
    notify = undefined;
    pending.length = 0;
    doc._streamCtx = undefined;
    runWithOwner(owner, () => disposeOwner(owner));
  }

  function wait(resources: Resource<unknown>[], timeoutMs: number) {
    return new Promise<void>((resolve, reject) => {
      let ready = false;
      const timer = setTimeout(finish, timeoutMs);
      function finish() {
        clearTimeout(timer);
        notify = undefined;
        resolve();
      }
      notify = () => {
        if (!notify) return;
        try {
          runWithOwner(owner, flush);
          if (ready) finish();
        } catch (error) {
          clearTimeout(timer);
          notify = undefined;
          reject(error);
        }
      };
      try {
        runWithOwner(owner, () => createEffect(() => {
          ready = resources.every(r => r.status !== 'loading');
        }));
        if (ready || pending.length) queueMicrotask(notify);
      } catch (error) {
        clearTimeout(timer);
        reject(error);
      }
    });
  }

  try {
    runWithOwner(owner, () => {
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
      flush();
    });
    return {
      doc, container, dispose, wait,
      finish: (options: RenderSSROptions) => runWithOwner(owner, () => {
        flush();
        return finalizeSSRResult(doc, container, options);
      }),
    };
  } catch (error) {
    dispose();
    throw error;
  }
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
  const css = (options.includeBaseCss !== false ? BASE_CSS : '') +
    runtimeRules + Array.from(doc._kansoStyles.values()).join('\n');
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
  const request = mountIntoSSRDoc(viewInput, options.provide);
  try {
    return request.finish(options);
  } finally {
    request.dispose();
  }
}

export async function renderSSRAsync(
  viewInput: Renderable | (() => Renderable),
  options: RenderSSROptions = {}
): Promise<RenderSSRResult> {
  const request = mountIntoSSRDoc(viewInput, options.provide);
  try {
    const resources = collectResources(options.models);
    if (resources.some(r => r.status === 'loading')) {
      await request.wait(resources, options.timeoutMs ?? 5000);
    }
    return request.finish(options);
  } finally {
    request.dispose();
  }
}

// All chunks of a response share the emitted keys. Send late CSS outside
// the replacement template, before its content becomes visible.
function renderStreamPart(
  view: Renderable | (() => Renderable),
  bindings: ScopedBinding[] | undefined,
  doc: SSRDocInstance,
  emitted: Set<string>,
  stream?: StreamDocContext
) {
  const before = stream?.seq;
  const { container, dispose } = mountIntoSSRDoc(view, bindings, stream, doc);
  try {
    let css = '';
    for (const [key, rule] of doc._kansoStyles) {
      if (!emitted.has(key)) {
        emitted.add(key);
        css += rule;
      }
    }
    doc._kansoStyles.clear();
    const style = css ? `<style>${css.replace(/</g, '\\3c ')}</style>` : '';
    return { style, html: container.childNodes.map(child => child.toHtml()).join('') };
  } finally {
    // A resource created by this chunk belongs to its owner. Disposing it
    // here would abort the fetch before its boundary can render.
    if (stream && stream.seq !== before) stream.onClose(dispose);
    else dispose();
  }
}

// Web-standard Streaming SSR (ReadableStream<Uint8Array>) for Node 18+, Cloudflare Workers, Edge
export function renderToStream(
  chunks: Array<() => Renderable>,
  options: RenderSSROptions = {}
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const doc = createSSRDocument();
  let idx = 0;
  const emitted = new Set<string>();

  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (idx === 0 && options.includeBaseCss) {
        controller.enqueue(encoder.encode(`<style id="__KANSO_CSS__">${BASE_CSS}</style>`));
      }
      if (idx < chunks.length) {
        const { style, html } = renderStreamPart(chunks[idx++], options.provide, doc, emitted);
        controller.enqueue(encoder.encode(style + html));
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

export interface AsyncBoundaryOptions<T> {
  fallback?: () => Renderable;
  render: (data: T) => Renderable;
  error?: (err: Error) => Renderable;
}

function toPromiseFromSource<T>(
  source: Promise<T> | (() => Promise<T>) | Resource<T>,
  onClose?: StreamDocContext['onClose']
): { immediate?: { ok: true; data: T } | { ok: false; err: Error }; promise?: Promise<T> } {
  if (typeof source === 'function') {
    return { promise: source() };
  }
  if (source && typeof source === 'object' && 'then' in source && typeof source.then === 'function') {
    return { promise: source };
  }
  const res = source as Resource<T>;
  if (res.status === 'ready') return { immediate: { ok: true, data: res.data as T } };
  if (res.status === 'error')
    return { immediate: { ok: false, err: res.error ?? new Error('Resource failed') } };
  return {
    promise: new Promise<T>((resolve, reject) => {
      // This subscription outlives the shell owner. The stream disposes
      // it on completion, timeout, cancellation or failure.
      const watcher = createChildOwner(null);
      const dispose = () => disposeOwner(watcher);
      runWithOwner(watcher, () => {
        onClose?.(dispose);
        createEffect(() => {
          if (res.status === 'ready') {
            queueMicrotask(dispose);
            resolve(res.data as T);
          } else if (res.status === 'error') {
            queueMicrotask(dispose);
            reject(res.error ?? new Error('Resource failed'));
          }
        });
      });
    }),
  };
}

/**
 * Out-of-order streaming async boundary (`Promise<T>` or `model` `$resource`).
 * - In `renderToStreamAsync`: immediately streams `fallback` HTML with a lightweight marker,
 *   then pushes `<template>` + inline `$KB(...)` swap script chunks out-of-order as each Promise resolves!
 * - In client `mount`: renders `fallback` and swaps to `render(data)` reactively upon resolution.
 */
export function AsyncBoundary<T>(
  source: Promise<T> | (() => Promise<T>) | Resource<T>,
  opts: AsyncBoundaryOptions<T>
): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const { document, Node } = _host();
      const currentDoc = document as unknown as SSRDocInstance | undefined;
      const streamCtx = currentDoc?._streamCtx;

      if (streamCtx) {
        const inspected = toPromiseFromSource(source, streamCtx.onClose);
        if (inspected.immediate) {
          const v = inspected.immediate.ok
            ? opts.render(inspected.immediate.data)
            : opts.error
              ? opts.error(inspected.immediate.err)
              : null;
          const wrap = document.createElement('div');
          if (v instanceof Node) wrap.appendChild(v);
          else if (v && typeof v === 'object' && RENDER_SYMBOL in v) wrap.appendChild(v[RENDER_SYMBOL]());
          else if (v != null && typeof v !== 'boolean')
            wrap.appendChild(document.createTextNode(String(v)));
          return wrap;
        }

        const id = `kb_${++streamCtx.seq}`;
        const placeholder = document.createElement('div');
        placeholder.setAttribute('data-k-async', id);
        if (opts.fallback) {
          const fb = opts.fallback();
          if (fb instanceof Node) placeholder.appendChild(fb);
          else if (fb && typeof fb === 'object' && RENDER_SYMBOL in fb)
            placeholder.appendChild(fb[RENDER_SYMBOL]());
          else if (fb != null && typeof fb !== 'boolean')
            placeholder.appendChild(document.createTextNode(String(fb)));
        }

        const renderTask = inspected.promise!.then(
          (data) => () => opts.render(data),
          (err) => () =>
            opts.error
              ? opts.error(err instanceof Error ? err : new Error(String(err)))
              : document.createTextNode('')
        );
        streamCtx.register(id, renderTask);
        return placeholder;
      }

      // Client runtime reactive fallback
      const host = document.createElement('div');
      const stateSig = createSignal<
        { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'error'; err: Error }
      >({ kind: 'loading' });

      const inspected = toPromiseFromSource(source);
      if (inspected.immediate) {
        stateSig.set(
          inspected.immediate.ok
            ? { kind: 'ready', data: inspected.immediate.data }
            : { kind: 'error', err: inspected.immediate.err }
        );
      } else if (inspected.promise) {
        inspected.promise.then(
          (data) => stateSig.set({ kind: 'ready', data }),
          (err) =>
            stateSig.set({
              kind: 'error',
              err: err instanceof Error ? err : new Error(String(err)),
            })
        );
      }

      createEffect(() => {
        const st = stateSig();
        host.replaceChildren();
        const next =
          st.kind === 'loading'
            ? opts.fallback?.()
            : st.kind === 'ready'
              ? opts.render(st.data)
              : opts.error?.(st.err);
        if (next instanceof Node) host.appendChild(next);
        else if (next && typeof next === 'object' && RENDER_SYMBOL in next)
          host.appendChild(next[RENDER_SYMBOL]());
        else if (next != null && typeof next !== 'boolean')
          host.appendChild(document.createTextNode(String(next)));
      });

      return host;
    },
  };
}

const STREAM_SWAP_HELPER =
  '<script>window.$KB=(i,t)=>{const h=document.querySelector(\'[data-k-async="\'+i+\'"]\'),p=document.getElementById(t);if(h&&p){h.replaceWith(...p.content.childNodes);p.remove();}}</script>';

/**
 * Out-of-Order Async Streaming SSR (`ReadableStream<Uint8Array>`):
 * 1. Immediately flushes the synchronous HTML shell + `AsyncBoundary` fallbacks on first byte.
 * 2. Streams `<template>` + `$KB(...)` swap chunks in true completion order (fast boundaries
 *    flush immediately without head-of-line blocking behind slower boundaries!).
 */
export function renderToStreamAsync(
  viewInput: Renderable | (() => Renderable),
  options: RenderSSROptions = {}
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const doc = createSSRDocument();

  const cleanup: Array<() => void> = [];
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    const errors: unknown[] = [];
    for (const dispose of cleanup.splice(0)) {
      try { dispose(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, 'SSR stream cleanup failed');
  }

  return new ReadableStream<Uint8Array>({
    cancel: close,
    start(controller) {
      const emitted = new Set<string>();
      let remaining = 0;

      function fail(error: unknown) {
        if (closed) return;
        try { close(); } catch (cleanupError) {
          error = new AggregateError([error, cleanupError], 'SSR stream failed');
        }
        controller.error(error);
      }

      function finish() {
        if (closed) return;
        try {
          if (options.models) {
            const json = serializeState(dehydrateModels(options.models));
            controller.enqueue(encoder.encode(`<script id="__KANSO_STATE__" type="application/json">${json}</script>`));
          }
          close();
          controller.close();
        } catch (error) {
          if (closed) controller.error(error);
          else fail(error);
        }
      }

      const stream: StreamDocContext = {
        seq: 0,
        onClose: dispose => cleanup.push(dispose),
        register(id, task) {
          remaining++;
          task.then(renderResolved => {
            if (closed) return;
            // Nested boundaries register on the same request and share its CSS.
            const { style, html } = renderStreamPart(renderResolved, options.provide, doc, emitted, stream);
            const tplId = `__kb_tpl_${id}`;
            const chunk = `${style}<template id="${tplId}">${html}</template><script>$KB(${JSON.stringify(id)},${JSON.stringify(tplId)})</script>`;
            controller.enqueue(encoder.encode(chunk));
            if (--remaining === 0) finish();
          }).catch(fail);
        },
      };

      try {
        const shell = renderStreamPart(viewInput, options.provide, doc, emitted, stream);
        const base = options.includeBaseCss ? `<style id="__KANSO_CSS__">${BASE_CSS}</style>` : '';
        controller.enqueue(encoder.encode(base + shell.style + shell.html + (remaining ? STREAM_SWAP_HELPER : '')));
        if (!remaining) return finish();
        const timer = setTimeout(finish, options.timeoutMs ?? 5000);
        cleanup.push(() => clearTimeout(timer));
      } catch (error) { fail(error); }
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
      const { document, Node } = _host();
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
  return _hyd(firstServerNode, () => mount(viewInput, container));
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
