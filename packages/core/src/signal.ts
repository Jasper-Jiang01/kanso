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
  // A runtime without derived values can tree-shake the entire evaluator.
  update?(): void;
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
  update(): void;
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

// Both tracked reads and untracked owner scopes restore the same frame,
// even if evaluation throws. An explicit subscriber resets its dependency cursor.
function runScope<T>(o: Owner | null, fn: () => T, sub: Subscriber | null = null, effect: EffectNode | null = null): T {
  const po = activeOwner, ps = activeSub, pe = activeEffect;
  activeOwner = o;
  activeSub = sub;
  activeEffect = effect;
  if (sub) sub.i = 0;
  try {
    return fn();
  } finally {
    if (sub && sub.i < sub.d.length) trimDeps(sub, sub.i);
    activeOwner = po;
    activeSub = ps;
    activeEffect = pe;
  }
}

export function runWithOwner<T>(o: Owner | null, fn: () => T): T {
  return runScope(o, fn);
}

export function createRoot<T>(fn: (dispose: () => void) => T): T {
  // A nested SSR root must stay inside the lifetime of its request.
  const o = createChildOwner(activeOwner?.host ? activeOwner : null);
  return runWithOwner(o, () => fn(() => disposeOwner(o)));
}

export function onCleanup(cb: Cleanup): void {
  const target = activeEffect ?? activeOwner;
  if (target && !target.z) (target.c ??= []).push(cb);
}

function trimDeps(sub: Subscriber, from = 0): void {
  const d = sub.d;
  while (d.length > from) {
    d.pop()!.s.delete(sub);
    sub.dv.pop();
  }
}

function runCleanups(list: Cleanup[] | null): void {
  while (list?.length) list.pop()!();
}

function disposeEffect(e: EffectNode): void {
  if (e.z) return;
  e.z = true;
  trimDeps(e);
  runCleanups(e.c);
  e.o?.ef?.delete(e);
  e.o = null;
}

export function disposeOwner(o: Owner): void {
  if (o.z) return;
  o.z = true;
  o.ch?.forEach(disposeOwner);
  o.ef?.forEach(disposeEffect);
  runCleanups(o.c);
  o.p?.ch?.delete(o);
  o.ch = o.ef = o.p = null;
}

function track(src: Source): void {
  const sub = activeSub;
  if (!sub) return;
  const d = sub.d,
    i = sub.i;
  if (d[i] !== src) {
    // Only search the old prefix for a source we already subscribe to.
    if (d[i - 1] === src || (src.s.has(sub) && d.indexOf(src) < i)) return;
    trimDeps(sub, i);
    d.push(src);
    src.s.add(sub);
  }
  sub.dv[sub.i++] = src.v;
}

// Shared callbacks avoid allocating a closure per signal write.
const markDirty = (sub: Subscriber) => markSub(sub, DIRTY);
const markCheck = (sub: Subscriber) => markSub(sub, CHECK);

function markSub(sub: Subscriber, st: number): void {
  const prev = sub.st;
  if (prev >= st) return; // Includes COMPUTING, above both CHECK and DIRTY.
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
    (sub as DerivedNode<unknown>).s.forEach(markCheck);
  }
}

function depsChanged(sub: Subscriber): boolean {
  for (let i = 0; i < sub.d.length; i++) {
    const dep = sub.d[i];
    dep.update?.();
    if (dep.v !== sub.dv[i]) return true;
  }
  return false;
}

function updateDerived<T>(this: DerivedNode<T>): void {
  const n = this;
  if (n.st === COMPUTING) throw new Error('circular derived');
  if (n.st === CLEAN) return;
  if (n.st === CHECK && !depsChanged(n)) {
    n.st = CLEAN;
    return;
  }
  n.st = COMPUTING;
  try {
    const next = runScope(activeOwner, n.f, n);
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
    if (e.st === CHECK && !depsChanged(e)) {
      e.st = CLEAN;
      return;
    }
    runCleanups(e.c);
    e.st = CLEAN;
    runScope(e.o, e.f, e, e);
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
    n.s.forEach(markDirty);
  };
  get.get = get;
  get.set = set;
  return get;
}

export function createDerived<T>(fn: () => T): () => T {
  const n: DerivedNode<T> = {
    update: updateDerived,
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
  return (): T => (n.update(), track(n), n.x);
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
