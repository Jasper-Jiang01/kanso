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
} from './signal.js';

export type ResourceStatus = 'loading' | 'error' | 'ready';

export interface Resource<T> {
  readonly status: ResourceStatus;
  readonly data: T | undefined;
  readonly error: Error | undefined;
  refetch(): void;
}

type DerivedGetters<D extends Record<string, () => unknown>> = {
  readonly [K in keyof D]: ReturnType<D[K]>;
};

type Prettify<T> = { [K in keyof T]: T[K] } & {};

export interface PersistOptions<S> {
  pick?: Array<keyof S>;
}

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
  persist(storageKey: string, options?: PersistOptions<S>): ModelBlueprint<S>;
  create(overrides?: Partial<S>): Prettify<S> & { dispose(): void };
  dispose(): void;
};

type Step = (inst: Record<string, unknown>, owner: Owner) => void;

const def = (obj: object, k: string, d: PropertyDescriptor) =>
  Object.defineProperty(obj, k, d);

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
            batch(() => (error.set(e instanceof Error ? e : new Error(String(e))), status.set('error')))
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

    // 1. Plain data fields -> fine-grained Signals
    for (const k of keys) {
      const d = descriptors[k];
      if (!d.get && typeof d.value !== 'function') {
        const sig = createSignal(overrides && k in overrides ? overrides[k] : d.value);
        def(inst, k, { enumerable: true, get: sig, set: sig.set });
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

      // 4. Optional chained `.derived()`, `.resource()`, `.actions()` steps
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

export const model = <S extends object>(init: S): ModelBlueprint<S> =>
  build<S>(init as Record<string, unknown>, []);
