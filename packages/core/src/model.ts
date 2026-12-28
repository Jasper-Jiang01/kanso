import {
  batch,
  createChildOwner,
  createDerived,
  createEffect,
  createRoot,
  createSignal,
  disposeOwner,
  getOwner,
  onCleanup,
  runWithOwner,
  type Owner,
  type Signal,
} from './signal.js';

export type ResourceStatus = 'loading' | 'error' | 'ready';

export interface Resource<T> {
  readonly status: ResourceStatus;
  readonly data: T | undefined;
  readonly error: Error | undefined;
  refetch(): void;
}

export interface PersistOptions<S> {
  pick?: Array<keyof S>;
}

export type ValidatorFn<V, S> = (value: V, state: S) => string | null | undefined | false;

export type ValidationRules<S> = {
  [K in keyof S]?: ValidatorFn<S[K], S>;
};

export interface ValidationApi<K extends PropertyKey> {
  readonly errors: { readonly [P in K]: string };
  readonly touched: { readonly [P in K]: boolean };
  readonly isValid: boolean;
  errorOf(field: K): string;
  touch(field?: K): boolean;
  resetValidation(): void;
}

type DerivedGetters<D extends Record<string, () => unknown>> = {
  readonly [K in keyof D]: ReturnType<D[K]>;
};

type Prettify<T> = { [K in keyof T]: T[K] } & {};

export type ModelBlueprint<S extends object> = Prettify<S> & {
  derived<D extends Record<string, () => unknown>>(
    def: (state: S) => D
  ): ModelBlueprint<S & DerivedGetters<D>>;
  resource<K extends string, Src, Data>(
    key: K,
    source: (state: S) => Src,
    fetcher: (src: Src, ctx: { signal: AbortSignal }) => Promise<Data>
  ): ModelBlueprint<S & { readonly [P in K]: Resource<Data> }>;
  actions<A extends Record<string, (...args: any[]) => any>>(
    def: (state: S) => A
  ): ModelBlueprint<S & A>;
  validate<R extends ValidationRules<S>>(
    rules: R
  ): ModelBlueprint<S & ValidationApi<Extract<keyof R, PropertyKey>>>;
  persist(storageKey: string, options?: PersistOptions<S>): ModelBlueprint<S>;
  create(overrides?: Partial<S>): Prettify<S> & { dispose(): void };
  dispose(): void;
};

type Step = (inst: Record<string, unknown>, owner: Owner) => void;

const def = (obj: object, k: string, d: PropertyDescriptor) =>
  Object.defineProperty(obj, k, d);

const RAW_TARGET = Symbol('kanso-raw');

const ARRAY_MUTATORS = new Set([
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'copyWithin',
]);

function isPlainTrackable(v: unknown): v is Record<PropertyKey, unknown> | unknown[] {
  if (!v || typeof v !== 'object') return false;
  if (Array.isArray(v)) return true;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function unwrapRaw<T>(v: T): T {
  if (v && typeof v === 'object' && RAW_TARGET in (v as object)) {
    return (v as unknown as Record<symbol, T>)[RAW_TARGET];
  }
  return v;
}

function createDeepProxyFactory(onMutate: () => void) {
  const proxyCache = new WeakMap<object, object>();
  const propSignals = new WeakMap<object, Map<PropertyKey, Signal<unknown>>>();

  const getLeafSig = (target: object, key: PropertyKey, initial: unknown): Signal<unknown> => {
    let map = propSignals.get(target);
    if (!map) {
      map = new Map();
      propSignals.set(target, map);
    }
    let sig = map.get(key);
    if (!sig) {
      sig = createSignal(initial);
      map.set(key, sig);
    }
    return sig;
  };

  const wrap = <T>(val: T): T => {
    const raw = unwrapRaw(val);
    if (!isPlainTrackable(raw)) return raw;
    const hit = proxyCache.get(raw);
    if (hit) return hit as T;

    const isArr = Array.isArray(raw);
    const px = new Proxy(raw as Record<PropertyKey, unknown>, {
      get(target, key, receiver) {
        if (key === RAW_TARGET) return target;
        if (typeof key === 'symbol') return Reflect.get(target, key, receiver);

        if (isArr && ARRAY_MUTATORS.has(String(key))) {
          const origFn = Reflect.get(target, key, target) as (...a: unknown[]) => unknown;
          return (...args: unknown[]) =>
            batch(() => {
              const rawArgs = args.map(unwrapRaw);
              const res = origFn.apply(target, rawArgs);
              const map = propSignals.get(target);
              if (map) {
                map.forEach((s, k) => {
                  s.set((target as Record<PropertyKey, unknown>)[k]);
                });
              }
              onMutate();
              return wrap(res);
            });
        }

        const curVal = Reflect.get(target, key, receiver);
        if (typeof curVal === 'function') return curVal;
        // Track fine-grained leaf signal for property/index reads
        const leaf = getLeafSig(target, key, curVal);
        leaf();
        return wrap(curVal);
      },

      set(target, key, nextVal) {
        const cleanVal = unwrapRaw(nextVal);
        const prevVal = (target as Record<PropertyKey, unknown>)[key];
        const hadKey = Object.prototype.hasOwnProperty.call(target, key);
        if (hadKey && Object.is(prevVal, cleanVal) && !(isArr && key === 'length')) {
          return true;
        }
        (target as Record<PropertyKey, unknown>)[key] = cleanVal;
        batch(() => {
          const map = propSignals.get(target);
          map?.get(key)?.set(cleanVal);
          if (isArr && !hadKey) {
            map?.get('length')?.set((target as unknown as unknown[]).length);
          }
          onMutate();
        });
        return true;
      },

      deleteProperty(target, key) {
        if (!Object.prototype.hasOwnProperty.call(target, key)) return true;
        const ok = Reflect.deleteProperty(target, key);
        if (ok) {
          batch(() => {
            propSignals.get(target)?.get(key)?.set(undefined);
            onMutate();
          });
        }
        return ok;
      },
    });

    proxyCache.set(raw, px);
    return px as unknown as T;
  };

  return wrap;
}

function createResource<Src, Data>(
  owner: Owner,
  srcFn: () => Src,
  fetchFn: (s: Src, ctx: { signal: AbortSignal }) => Promise<Data>
): Resource<Data> {
  const status = createSignal<ResourceStatus>('loading');
  const data = createSignal<Data | undefined>(undefined);
  const error = createSignal<Error | undefined>(undefined);
  const tick = createSignal(0);
  let started = false;

  const start = () => {
    if (started) return;
    started = true;
    runWithOwner(owner, () =>
      createEffect(() => {
        const src = srcFn();
        tick();
        const ac = new AbortController();
        onCleanup(() => ac.abort());
        status.set('loading');
        error.set(undefined);
        fetchFn(src, { signal: ac.signal }).then(
          (v) => !ac.signal.aborted && batch(() => (data.set(v), status.set('ready'))),
          (e) =>
            !ac.signal.aborted &&
            batch(() =>
              (error.set(e instanceof Error ? e : new Error(String(e))), status.set('error'))
            )
        );
      })
    );
  };

  return {
    get status() {
      return start(), status();
    },
    get data() {
      return start(), data();
    },
    get error() {
      return start(), error();
    },
    refetch() {
      start();
      tick.set((v) => v + 1);
    },
  };
}

function cloneInitialValue<T>(val: T): T {
  if (Array.isArray(val)) return val.map(cloneInitialValue) as unknown as T;
  if (isPlainTrackable(val)) {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val)) {
      out[k] = cloneInitialValue((val as Record<string, unknown>)[k]);
    }
    return out as T;
  }
  return val;
}

function build<S extends object>(
  init: Record<string, unknown>,
  steps: Step[]
): ModelBlueprint<S> {
  const descriptors = Object.getOwnPropertyDescriptors(init);
  const keys = Object.keys(descriptors);

  const make = (overrides?: Record<string, unknown>) => {
    const parent = getOwner();
    const owner = parent ? createChildOwner(parent) : createRoot(() => getOwner()!);
    const inst: Record<string, unknown> = {};

    // 1. Plain data fields -> fine-grained Signals + lazy Deep Direct-Mutation Proxy
    for (const k of keys) {
      const d = descriptors[k];
      if (!d.get && typeof d.value !== 'function') {
        const seed = overrides && k in overrides ? overrides[k] : cloneInitialValue(d.value);
        const sig = createSignal(unwrapRaw(seed));
        const deepVer = createSignal(0);
        const wrapDeep = createDeepProxyFactory(() => deepVer.set((v) => v + 1));
        def(inst, k, {
          enumerable: true,
          get: () => {
            deepVer();
            return wrapDeep(sig());
          },
          set: (next: unknown) => sig.set(unwrapRaw(next)),
        });
      }
    }

    runWithOwner(owner, () => {
      // 2. Native `get prop()` getters -> lazy cached Push-Pull Derived signals (order-independent!)
      for (const k of keys) {
        const getter = descriptors[k].get;
        if (typeof getter === 'function') {
          def(inst, k, { enumerable: true, get: createDerived(() => getter.call(inst)) });
        }
      }

      // 3. Native object methods -> auto-bound & batched Actions
      for (const k of keys) {
        const d = descriptors[k];
        if (!d.get && typeof d.value === 'function') {
          const fn = d.value as (...a: unknown[]) => unknown;
          def(inst, k, {
            enumerable: true,
            value: (...args: unknown[]) => batch(() => fn.apply(inst, args)),
          });
        }
      }

      // 4. Optional chained `.derived()`, `.resource()`, `.actions()`, `.validate()`, `.persist()` steps
      for (const step of steps) step(inst, owner);
    });

    def(inst, 'dispose', { value: () => disposeOwner(owner) });
    return inst;
  };

  const inst = make();
  const extend = (step: Step) => build<S>(init, [...steps, step]);

  def(inst, 'derived', {
    value: (fn: (s: Record<string, unknown>) => Record<string, () => unknown>) =>
      extend((i) => {
        const g = fn(i);
        for (const k of Object.keys(g)) def(i, k, { enumerable: true, get: createDerived(g[k]) });
      }),
  });

  def(inst, 'resource', {
    value: (
      k: string,
      src: (s: Record<string, unknown>) => unknown,
      f: (v: unknown, ctx: { signal: AbortSignal }) => Promise<unknown>
    ) =>
      extend((i, o) => {
        const r = createResource(o, () => src(i), f);
        def(i, k, { enumerable: true, get: () => r });
      }),
  });

  def(inst, 'actions', {
    value: (fn: (s: Record<string, unknown>) => Record<string, (...a: never[]) => unknown>) =>
      extend((i) => {
        const a = fn(i);
        for (const k of Object.keys(a)) {
          const raw = a[k];
          def(i, k, { enumerable: true, value: (...args: never[]) => batch(() => raw(...args)) });
        }
      }),
  });

  def(inst, 'validate', {
    value: (rules: Record<string, ValidatorFn<unknown, Record<string, unknown>>>) =>
      extend((i) => {
        const ruleKeys = Object.keys(rules);
        const errorsObj: Record<string, unknown> = {};
        const touchedObj: Record<string, unknown> = {};
        const touchedSigs: Record<string, Signal<boolean>> = {};
        const errorDeriveds: Record<string, () => string> = {};

        for (const k of ruleKeys) {
          const tSig = createSignal(false);
          touchedSigs[k] = tSig;
          def(touchedObj, k, { enumerable: true, get: tSig, set: tSig.set });

          const validateFn = rules[k];
          const errGetter = createDerived(() => {
            const res = validateFn(i[k], i);
            return res ? String(res) : '';
          });
          errorDeriveds[k] = errGetter;
          def(errorsObj, k, { enumerable: true, get: errGetter });
        }

        const isValidGetter = createDerived(() =>
          ruleKeys.every((k) => errorDeriveds[k]() === '')
        );

        def(i, 'errors', { enumerable: false, get: () => errorsObj });
        def(i, 'touched', { enumerable: false, get: () => touchedObj });
        def(i, 'isValid', { enumerable: false, get: isValidGetter });
        def(i, 'errorOf', {
          enumerable: false,
          value: (field: string) => (touchedSigs[field]?.() ? errorDeriveds[field]?.() ?? '' : ''),
        });
        def(i, 'touch', {
          enumerable: false,
          value: (field?: string) =>
            batch(() => {
              if (field !== undefined) {
                touchedSigs[field]?.set(true);
                return (errorDeriveds[field]?.() ?? '') === '';
              }
              for (const k of ruleKeys) touchedSigs[k].set(true);
              return isValidGetter();
            }),
        });
        def(i, 'resetValidation', {
          enumerable: false,
          value: () =>
            batch(() => {
              for (const k of ruleKeys) touchedSigs[k].set(false);
            }),
        });
      }),
  });

  def(inst, 'persist', {
    value: (storageKey: string, opts?: PersistOptions<S>) =>
      extend((i) => {
        let storage: Storage | undefined;
        try {
          const lsDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
          if (lsDesc && ('value' in lsDesc || typeof window !== 'undefined')) {
            storage = (globalThis as { localStorage?: Storage }).localStorage;
          }
        } catch {
          storage = undefined;
        }
        if (!storage || typeof storage.getItem !== 'function') return;
        const allow = opts?.pick ? new Set<string>(opts.pick.map(String)) : null;
        const writableKeys = Object.keys(i).filter((k) => {
          if (allow && !allow.has(k)) return false;
          const d = Object.getOwnPropertyDescriptor(i, k);
          return Boolean(d?.get && d?.set);
        });

        try {
          const raw = storage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw) as Record<string, unknown>;
            if (parsed && typeof parsed === 'object') {
              for (const k of writableKeys) {
                if (k in parsed) i[k] = parsed[k];
              }
            }
          }
        } catch {
          // Ignore malformed or restricted storage reads
        }

        createEffect(() => {
          const snap: Record<string, unknown> = {};
          for (const k of writableKeys) snap[k] = i[k];
          try {
            storage.setItem(storageKey, JSON.stringify(snap));
          } catch {
            // Ignore quota errors
          }
        });
      }),
  });

  def(inst, 'create', { value: make });

  return inst as ModelBlueprint<S>;
}

export const model = <S extends object>(init: S & ThisType<S>): ModelBlueprint<S> =>
  build<S>(init as Record<string, unknown>, []);
