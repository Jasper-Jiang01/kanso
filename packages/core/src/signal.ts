// Zero-Allocation Cursor-Tracked Push-Pull Glitch-Free Signal Kernel
// Steady-state updates perform O(1) cursor verification with zero Set/Array churn.

const CLEAN = 0;
const CHECK = 1;
const DIRTY = 2;
const COMPUTING = 3;

type Cleanup = () => void;
export type ErrorHandler = (err: Error) => void;
export type ExitRunner = (o: Owner, done: () => void) => boolean;

interface Source {
  v: number;
  s: Set<Subscriber>;
}

interface Subscriber {
  st: number;
  d: Source[];
  dv: number[];
  i: number;
  k: 0 | 1; // 0 = derived, 1 = effect
}

interface SignalNode<T> extends Source {
  x: T;
}

interface DerivedNode<T> extends Source, Subscriber {
  k: 0;
  x: T;
  f: () => T;
}

interface EffectNode extends Subscriber {
  k: 1;
  f: () => void;
  o: Owner | null;
  c: Cleanup[];
  z: boolean;
}

export interface RenderHost extends Pick<typeof globalThis, 'document' | 'Node' | 'HTMLElement' | 'DocumentFragment'> {
  schedule(run: () => void): void;
}

export interface Owner {
  host?: RenderHost;
  p: Owner | null;
  ch: Set<Owner> | null;
  c: Cleanup[] | null;
  ef: Set<EffectNode> | null;
  eh: ErrorHandler | null;
  z: boolean;
}

let activeSub: Subscriber | null = null;
export const isTracking = () => activeSub !== null;
let activeOwner: Owner | null = null;
let activeEffect: EffectNode | null = null;

let batchDepth = 0;
let fState = 0; // 0 = idle, 1 = scheduled, 2 = flushing
const effectQueue: EffectNode[] = [];

export const createChildOwner = (
  p: Owner | null = activeOwner,
  eh: ErrorHandler | null = null
): Owner => {
  const o: Owner = { host: p?.host, p, ch: null, c: null, ef: null, eh, z: false };
  if (p) (p.ch ??= new Set()).add(o);
  return o;
};

// Resolved by effect ownership, independent of the task that triggered a write.
export const _host = () => activeOwner?.host ?? globalThis;

export const getOwner = (): Owner | null => activeOwner;

export let _ex: ExitRunner | null = null;
export const _setEx = (fn: ExitRunner): void => {
  _ex = fn;
};

export function handleError(err: unknown, owner: Owner | null = activeOwner): void {
  const error = err instanceof Error ? err : new Error(String(err));
  for (let cur = owner; cur; cur = cur.p) {
    if (cur.eh && !cur.z) {
      cur.eh(error);
      return;
    }
  }
  throw error;
}

export function runWithOwner<T>(o: Owner | null, fn: () => T): T {
  const po = activeOwner,
    ps = activeSub,
    pe = activeEffect;
  activeOwner = o;
  activeSub = activeEffect = null;
  try {
    return fn();
  } finally {
    activeOwner = po;
    activeSub = ps;
    activeEffect = pe;
  }
}

export function createRoot<T>(fn: (dispose: () => void) => T): T {
  // A nested SSR root must stay inside the lifetime of its request.
  const o = createChildOwner(activeOwner?.host ? activeOwner : null);
  return runWithOwner(o, () => fn(() => disposeOwner(o)));
}

export function onCleanup(cb: Cleanup): void {
  if (activeEffect) activeEffect.c.push(cb);
  else if (activeOwner && !activeOwner.z) (activeOwner.c ??= []).push(cb);
}

function trimDeps(sub: Subscriber, from = 0): void {
  const d = sub.d;
  if (from < d.length) {
    for (let j = from; j < d.length; j++) d[j].s.delete(sub);
    d.length = sub.dv.length = from;
  }
}

function runCleanups(list: Cleanup[] | null): void {
  if (list) while (list.length) list.pop()!();
}

function disposeEffect(e: EffectNode): void {
  if (e.z) return;
  e.z = true;
  trimDeps(e);
  runCleanups(e.c);
  e.o?.ef?.delete(e);
}

export function disposeOwner(o: Owner): void {
  if (o.z) return;
  o.z = true;
  o.ch?.forEach(disposeOwner);
  o.ef?.forEach((e) => {
    e.o = null;
    disposeEffect(e);
  });
  runCleanups(o.c);
  o.p?.ch?.delete(o);
  o.ch = o.ef = o.p = null;
}

function track(src: Source): void {
  const sub = activeSub;
  if (!sub) return;
  const d = sub.d,
    i = sub.i;
  // 99% steady-state fast path: dependency order unchanged -> O(1) version stamp, zero Set churn!
  if (d[i] === src) {
    sub.dv[i] = src.v;
    sub.i = i + 1;
    return;
  }
  // New sources are not in the subscriber set. Avoid scanning the whole
  // prefix for each fresh list index or key during mount and reorder.
  if (d[i - 1] === src || (src.s.has(sub) && d.indexOf(src) < i)) return;
  if (i < d.length) trimDeps(sub, i);
  d.push(src);
  sub.dv.push(src.v);
  sub.i = i + 1;
  src.s.add(sub);
}

function markSub(sub: Subscriber, st: number): void {
  if (sub.st >= st) return; // Includes COMPUTING, above both CHECK and DIRTY.
  const prev = sub.st;
  sub.st = st;
  // A pending CHECK promoted to DIRTY has already propagated.
  if (prev !== CLEAN) return;
  if (sub.k === 1) {
    const e = sub as EffectNode;
    if (!e.z) {
      if (e.o?.host) return e.o.host.schedule(() => runEffect(e));
      effectQueue.push(e);
      if (!fState && !batchDepth) {
        fState = 1;
        queueMicrotask(flushEffects);
      }
    }
  } else {
    (sub as DerivedNode<unknown>).s.forEach((c) => markSub(c, CHECK));
  }
}

function depsChanged(sub: Subscriber): boolean {
  for (let i = 0; i < sub.d.length; i++) {
    const dep = sub.d[i];
    if ('k' in dep) updateDerived(dep as DerivedNode<unknown>);
    if (dep.v !== sub.dv[i]) return true;
  }
  return false;
}

const runSub = <T>(
  sub: Subscriber,
  o: Owner | null,
  ef: EffectNode | null,
  fn: () => T
): T => {
  sub.i = 0;
  const ps = activeSub,
    po = activeOwner,
    pe = activeEffect;
  activeSub = sub;
  activeOwner = o;
  activeEffect = ef;
  try {
    return fn();
  } finally {
    trimDeps(sub, sub.i);
    activeSub = ps;
    activeOwner = po;
    activeEffect = pe;
  }
};

function updateDerived<T>(n: DerivedNode<T>): void {
  if (n.st === COMPUTING) throw new Error('circular derived');
  if (n.st === CLEAN || (n.st === CHECK && !depsChanged(n))) {
    n.st = CLEAN;
    return;
  }
  n.st = COMPUTING;
  try {
    const next = runSub(n, activeOwner, null, n.f);
    n.st = CLEAN;
    if (!n.v || !Object.is(n.x, next)) ((n.x = next), n.v++);
  } catch (err) {
    n.st = DIRTY;
    throw err;
  }
}

function runEffect(e: EffectNode): void {
  if (e.z) return;
  try {
    const skip = e.st === CHECK && !depsChanged(e);
    if (!skip) runCleanups(e.c);
    e.st = CLEAN;
    if (!skip) runSub(e, e.o, e, e.f);
  } catch (err) {
    handleError(err, e.o);
  }
}

function flushEffects(): void {
  if (fState === 2) return;
  fState = 2;
  let cursor = 0, rounds = 0;
  try {
    // A round may contain any number of independent subscribers. Only
    // effects enqueued by that round count towards the feedback limit.
    while (cursor < effectQueue.length) {
      if (++rounds > 1000) throw new Error('effect loop');
      const end = effectQueue.length;
      for (; cursor < end; cursor++) runEffect(effectQueue[cursor]);
    }
  } finally {
    // An aborted flush must not leave subscribers permanently marked pending.
    while (cursor < effectQueue.length) effectQueue[cursor++].st = CLEAN;
    effectQueue.length = 0;
    fState = 0;
  }
}

export const flushSync: () => void = flushEffects;

export function batch<T>(fn: () => T): T {
  batchDepth++;
  try {
    return fn();
  } finally {
    if (!--batchDepth && effectQueue.length) flushEffects();
  }
}

export function untrack<T>(fn: () => T): T {
  const prev = activeSub;
  activeSub = null;
  try {
    return fn();
  } finally {
    activeSub = prev;
  }
}

export interface Signal<T> {
  (): T;
  get(): T;
  set(value: T | ((prev: T) => T)): void;
}

export function createSignal<T>(initialValue: T): Signal<T> {
  const n: SignalNode<T> = { x: initialValue, v: 1, s: new Set() };
  const get = (): T => (track(n), n.x);
  const set = (next: T | ((prev: T) => T)): void => {
    const val = typeof next === 'function' ? (next as (p: T) => T)(n.x) : next;
    if (Object.is(n.x, val)) return;
    n.x = val;
    n.v++;
    n.s.forEach((s) => markSub(s, DIRTY));
  };
  const sig = get as Signal<T>;
  sig.get = get;
  sig.set = set;
  return sig;
}

export function createDerived<T>(fn: () => T): () => T {
  const n: DerivedNode<T> = {
    k: 0,
    x: undefined as T,
    v: 0,
    f: fn,
    st: DIRTY,
    d: [],
    dv: [],
    i: 0,
    s: new Set(),
  };
  return (): T => (updateDerived(n), track(n), n.x);
}

export function createEffect(fn: () => void): () => void {
  const o = activeOwner;
  const e: EffectNode = {
    k: 1,
    f: fn,
    o,
    st: CLEAN,
    d: [],
    dv: [],
    i: 0,
    c: [],
    z: false,
  };
  if (o && !o.z) (o.ef ??= new Set()).add(e);
  runEffect(e);
  return () => disposeEffect(e);
}
