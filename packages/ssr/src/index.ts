import {
  BASE_CSS,
  RENDER_SYMBOL,
  batch,
  createRoot,
  flushSync,
  mount,
  type Renderable,
  type RenderableObject,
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

export interface RenderSSROptions {
  models?: Record<string, Record<string, unknown>>;
  includeBaseCss?: boolean;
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

function withServerDOM<T>(fn: (doc: ReturnType<typeof createSSRDocument>) => T): T {
  const g = globalThis as Record<string, unknown>;
  const prevDoc = g.document;
  const prevNode = g.Node;
  const prevFrag = g.DocumentFragment;
  const prevEl = g.Element;
  const prevHtmlEl = g.HTMLElement;
  const prevText = g.Text;
  const prevComment = g.Comment;

  const ssrDoc = createSSRDocument();
  g.document = ssrDoc;
  g.Node = SSRNode;
  g.DocumentFragment = SSRFragment;
  g.Element = SSRElement;
  g.HTMLElement = SSRElement;
  g.Text = SSRText;
  g.Comment = SSRComment;

  try {
    return fn(ssrDoc);
  } finally {
    g.document = prevDoc;
    g.Node = prevNode;
    g.DocumentFragment = prevFrag;
    g.Element = prevEl;
    g.HTMLElement = prevHtmlEl;
    g.Text = prevText;
    g.Comment = prevComment;
  }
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
    const container = doc.createElement('div') as SSRElement;
    let dispose!: () => void;
    createRoot((d) => {
      dispose = d;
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

    const html = container.childNodes.map((c) => c.toHtml()).join('');
    const runtimeRules = doc.head.childNodes
      .map((c) => (c instanceof SSRElement ? c.textContent : ''))
      .join('\n');
    dispose();

    const stateJson = options.models ? serializeState(dehydrateModels(options.models)) : '';
    const stateScript = stateJson
      ? `<script id="__KANSO_STATE__" type="application/json">${stateJson}</script>`
      : '';
    const css = (options.includeBaseCss !== false ? BASE_CSS : '') + runtimeRules;

    return { html, stateScript, css };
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
        const html = renderToString(chunks[idx++], { includeBaseCss: false });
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
    host.innerHTML = '';
    host.setAttribute('data-kanso-hydrated', 'true');
    disposers.push(mount(() => factory(props), host));
  };

  for (const host of hosts) {
    if (strategy === 'eager') {
      activate(host);
    } else if (strategy === 'interaction') {
      const events = ['pointerdown', 'keydown', 'focusin', 'click'];
      const onFirst = () => {
        for (const ev of events) host.removeEventListener(ev, onFirst);
        activate(host);
      };
      for (const ev of events) host.addEventListener(ev, onFirst, { once: true });
      disposers.push(() => {
        for (const ev of events) host.removeEventListener(ev, onFirst);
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
