import * as KansoCore from '@kanso/core';
import * as KansoRuntime from '@kanso/core/runtime';
import * as KansoUI from '@kanso/ui';
import {
  AtomicCssSheet,
  compileKansoBrowser,
  type CompileStats,
  type CompileWarning,
} from '@kanso/compiler/browser';
import { createDevtools, type DevtoolsController } from '@kanso/devtools';
import { transform } from 'sucrase';

export interface SandboxRunOutput {
  compiledJs: string;
  compiledCss: string;
  stats: CompileStats;
  warnings: CompileWarning[];
  compileMs: number;
  error: string | null;
  devtools: DevtoolsController | null;
  dispose: () => void;
}

function ensurePlaygroundStyleTag(css: string): void {
  let el = document.head.querySelector('style[data-kanso-playground]') as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.dataset.kansoPlayground = 'true';
    document.head.appendChild(el);
  }
  el.textContent = css;
}

export interface SandboxRunOptions {
  minifyCss?: boolean;
}

export function compileAndMountSandbox(
  tsSource: string,
  stageEl: HTMLElement,
  opts: SandboxRunOptions = {}
): SandboxRunOutput {
  const t0 = performance.now();
  const sheet = new AtomicCssSheet({ minify: Boolean(opts.minifyCss) });
  const res = compileKansoBrowser(tsSource, 'playground.ts', sheet, {
    devSourceLoc: !opts.minifyCss,
  });
  const compileMs = Number((performance.now() - t0).toFixed(2));

  if (res.parseError) {
    return {
      compiledJs: res.code,
      compiledCss: '',
      stats: res.stats,
      warnings: res.warnings,
      compileMs,
      error: res.parseError,
      devtools: null,
      dispose: () => {},
    };
  }

  ensurePlaygroundStyleTag(res.css);

  const disposers: Array<() => void> = [];
  let explicitMountCalled = false;

  const sandboxMount = (viewInput: KansoCore.Renderable | (() => KansoCore.Renderable)) => {
    explicitMountCalled = true;
    stageEl.innerHTML = '';
    const d = KansoCore.mount(viewInput, stageEl);
    disposers.push(d);
    return d;
  };

  try {
    const cjsCode = transform(res.code, {
      transforms: ['imports'],
      disableESTransforms: true,
    }).code;

    const moduleExports: Record<string, unknown> = {};
    const customRequire = (spec: string): unknown => {
      if (spec === '@kanso/core') {
        return { ...KansoCore, mount: sandboxMount };
      }
      if (spec === '@kanso/core/runtime') {
        return { ...KansoRuntime, mount: sandboxMount };
      }
      if (spec === '@kanso/core/model') {
        return { model: KansoCore.model };
      }
      if (spec === '@kanso/ui') {
        return KansoUI;
      }
      throw new Error(`Unsupported import "${spec}" in Playground sandbox`);
    };

    const fn = new Function('require', 'exports', cjsCode);
    fn(customRequire, moduleExports);

    // Collect exported model() graphs for live inspection & time-travel
    const discoveredModels: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(moduleExports)) {
      if (v && typeof v === 'object' && 'create' in v && 'dispose' in v) {
        const inst = v as Record<string, unknown> & { dispose: () => void };
        discoveredModels[k] = inst;
        disposers.push(() => inst.dispose());
      }
    }

    if (!explicitMountCalled) {
      const candidate =
        moduleExports.default ??
        moduleExports.App ??
        moduleExports.AppView ??
        Object.values(moduleExports).find((v) => typeof v === 'function');

      if (typeof candidate === 'function') {
        stageEl.innerHTML = '';
        disposers.push(KansoCore.mount(candidate as () => KansoCore.Renderable, stageEl));
      }
    }

    const devtools =
      Object.keys(discoveredModels).length > 0
        ? createDevtools({ models: discoveredModels })
        : null;

    return {
      compiledJs: res.code.trim(),
      compiledCss: res.css.trim(),
      stats: res.stats,
      warnings: res.warnings,
      compileMs,
      error: null,
      devtools,
      dispose: () => {
        for (const d of disposers) d();
        disposers.length = 0;
      },
    };
  } catch (err) {
    for (const d of disposers) d();
    return {
      compiledJs: res.code.trim(),
      compiledCss: res.css.trim(),
      stats: res.stats,
      warnings: res.warnings,
      compileMs,
      error: err instanceof Error ? err.message : String(err),
      devtools: null,
      dispose: () => {},
    };
  }
}
