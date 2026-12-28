import type { CompileOptions, CompileResult, StaticConstValue } from './core.js';
import { AtomicCssSheet } from './css.js';

export interface IncrementalOptions extends CompileOptions {
  minifyCss?: boolean;
}

type Constants = Record<string, StaticConstValue> | null | undefined;
type Compiler<T> = (code: string, id: string, sheet: AtomicCssSheet, options: CompileOptions) => T;

interface Entry<T> {
  code: string;
  flags: number;
  dependencies: Map<string, Constants>;
  views: Map<string, string | undefined>;
  result: T;
}

// The foldable subset consists of primitives and plain records. Order matters
// for CSS declaration objects, and Object.is also distinguishes -0 from 0.
function equal(a: StaticConstValue | null | undefined, b: typeof a): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = Object.keys(a);
  const other = Object.keys(b);
  return keys.length === other.length && keys.every((key, i) => key === other[i] && equal(a[key], b[key]));
}

function copy<T extends CompileResult>(result: T): T {
  const { map } = result;
  return {
    ...result,
    // Keep MagicString's SourceMap prototype (toString/toUrl).
    map: map && Object.assign(Object.create(Object.getPrototypeOf(map)), structuredClone(map)),
    stats: { ...result.stats },
    warnings: result.warnings.map(w => ({ ...w })),
    topLevelModels: [...result.topLevelModels],
    rules: result.rules.map(([k, v]) => [k, v]),
  };
}

// One entry per module, bounded by LRU. Never reuse a result across shared
// sheets: production class names and CSS deltas depend on registration order.
export function incremental<T extends CompileResult>(compile: Compiler<T>, capacity = 128) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError('Invalid cache capacity');
  const entries = new Map<string, Entry<T>>();
  let hits = 0, misses = 0;
  return {
    get stats() { return { hits, misses, size: entries.size }; },
    invalidate(id: string) { entries.delete(id); },
    clear() { entries.clear(); hits = misses = 0; },
    compile(code: string, id: string, options: IncrementalOptions = {}): T {
      const flags = Number(!!options.devSourceLoc) + 2 * Number(!!options.minifyCss)
        + 4 * Number(options.optimize === false) + 8 * Number(!!options.resolveImportedView);
      const previous = entries.get(id);
      const dependencies = new Map<string, Constants>();
      const resolve = (spec: string) => {
        if (!dependencies.has(spec)) {
          const values = options.resolveImportedConsts?.(spec, id);
          dependencies.set(spec, values == null ? values : structuredClone(values));
        }
        return dependencies.get(spec);
      };
      const views = new Map<string, string | undefined>();
      const resolveView: CompileOptions['resolveImportedView'] = (spec, importer, name) => {
        const view = options.resolveImportedView?.(spec, importer, name);
        views.set(JSON.stringify([spec, name]), JSON.stringify(view));
        return view;
      };
      if (previous && previous.code === code && previous.flags === flags) {
        let valid = true;
        for (const [spec, values] of previous.dependencies) {
          if (!equal(values, resolve(spec))) { valid = false; break; }
        }
        if (valid) for (const [key, snapshot] of previous.views) {
          const [spec, name] = JSON.parse(key);
          resolveView(spec, id, name);
          if (views.get(key) !== snapshot) { valid = false; break; }
        }
        if (valid) {
          hits++;
          entries.delete(id);
          entries.set(id, previous);
          return copy(previous.result);
        }
      }
      misses++;
      const result = compile(code, id, new AtomicCssSheet({ minify: options.minifyCss }),
        { ...options, resolveImportedConsts: resolve, resolveImportedView: options.resolveImportedView && resolveView });
      entries.delete(id);
      if ('parseError' in result && result.parseError) return result;
      if (entries.size === capacity) entries.delete(entries.keys().next().value!);
      entries.set(id, { code, flags, dependencies, views, result });
      return copy(result);
    },
  };
}
