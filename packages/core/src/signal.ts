// Push-Pull Glitch-Free Signal Kernel with Ownership Tree, Exit Hooks, Cycle Detection & Error Boundaries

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
  q: boolean;
  z: boolean;
}

export interface Owner {
  p: Owner | null;
  ch: Set<Owner> | null;
  c: Cleanup[] | null;
  ef: Set<EffectNode> | null;
  eh: ErrorHandler | null;
  z: boolean;
}

let activeSub: Subscriber | null = null;
let activeOwner: Owner | null = null;
let activeEffect: EffectNode | null = null;

let batchDepth = 0;
let flushScheduled = false;
let flushing = false;
const effectQueue: EffectNode[] = [];

const makeOwner = (p: Owner | null, eh: ErrorHandler | null = null): Owner => {
  const o: Owner = { p, ch: null, c: null, ef: null, eh, z: false };
  if (p) (p.ch ??= new Set()).add(o);
  return o;
};

export const getOwner = (): Owner | null => activeOwner;
export const createChildOwner = (
  p: Owner | null = activeOwner,
  eh: ErrorHandler | null = null
): Owner => makeOwner(p, eh);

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
  const po = activeOwner, ps = activeSub, pe = activeEffect;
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
  const o = makeOwner(null);
  return runWithOwner(o, () => fn(() => disposeOwner(o)));
}

export function onCleanup(cb: Cleanup): void {
  if (activeEffect) activeEffect.c.push(cb);
  else if (activeOwner && !activeOwner.z) (activeOwner.c ??= []).push(cb);
}

function unlinkDeps(sub: Subscriber): void {
  const d = sub.d;
  for (let i = 0; i < d.length; i++) d[i].s.delete(sub);
  d.length = sub.dv.length = 0;
}

function runCleanups(list: Cleanup[] | null): void {
  if (!list) return;
  for (let i = list.length - 1; i >= 0; i--) list[i]();
  list.length = 0;
}

function disposeEffect(e: EffectNode): void {
  if (e.z) return;
  e.z = true;
  e.q = false;
  unlinkDeps(e);
  runCleanups(e.c);
  e.o?.ef?.delete(e);
}

export function disposeOwner(o: Owner): void {
  if (o.z) return;
  o.z = true;
  o.ch?.forEach(disposeOwner);
  o.ch?.clear();
  o.ef?.forEach((e) => {
    e.o = null;
    disposeEffect(e);
  });
  o.ef?.clear();
  runCleanups(o.c);
  o.p?.ch?.delete(o);
  o.p = null;
}

function track(src: Source): void {
  if (!activeSub || activeSub.d.includes(src)) return;
  activeSub.d.push(src);
  activeSub.dv.push(src.v);
  src.s.add(activeSub);
}

function markSub(sub: Subscriber, st: number): void {
  if (sub.st === COMPUTING || sub.st >= st) return;
  const prev = sub.st;
  sub.st = st;
  if (sub.k === 1) {
    const e = sub as EffectNode;
    if (!e.z && !e.q) {
      e.q = true;
      effectQueue.push(e);
      if (!flushScheduled && !flushing && !batchDepth) {
        flushScheduled = true;
        queueMicrotask(flushEffects);
      }
    }
    return;
  }
  if (prev === CLEAN) {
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

function updateDerived<T>(n: DerivedNode<T>): void {
  if (n.st === COMPUTING) throw new Error('Kanso: circular derived');
  if (n.st === CLEAN) return;
  if (n.st === CHECK && !depsChanged(n)) {
    n.st = CLEAN;
    return;
  }
  n.st = COMPUTING;
  unlinkDeps(n);
  const ps = activeSub, pe = activeEffect;
  activeSub = n;
  activeEffect = null;
  let next: T;
  try {
    next = n.f();
  } catch (err) {
    n.st = DIRTY;
    throw err;
  } finally {
    activeSub = ps;
    activeEffect = pe;
  }
  n.st = CLEAN;
  if (!n.v || !Object.is(n.x, next)) {
    n.x = next;
    n.v++;
  }
}

function runEffect(e: EffectNode): void {
  if (e.z) return;
  runCleanups(e.c);
  unlinkDeps(e);
  e.st = CLEAN;
  const ps = activeSub, po = activeOwner, pe = activeEffect;
  activeSub = activeEffect = e;
  activeOwner = e.o;
  try {
    e.f();
  } catch (err) {
    handleError(err, e.o);
  } finally {
    activeSub = ps;
    activeOwner = po;
    activeEffect = pe;
  }
}

function flushEffects(): void {
  if (flushing) return;
  flushing = true;
  flushScheduled = false;
  let guard = 0;
  try {
    while (effectQueue.length) {
      if (++guard > 1000) {
        effectQueue.length = 0;
        throw new Error('Kanso: effect loop');
      }
      const e = effectQueue.shift()!;
      e.q = false;
      if (!e.z) {
        try {
          if (e.st === DIRTY || (e.st === CHECK && depsChanged(e))) {
            runEffect(e);
          } else {
            e.st = CLEAN;
          }
        } catch (err) {
          handleError(err, e.o);
        }
      }
    }
  } finally {
    flushing = false;
  }
}

export const flushSync = (): void => flushEffects();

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
    if (n.s.size) {
      const snap = [...n.s];
      for (let i = 0; i < snap.length; i++) markSub(snap[i], DIRTY);
    }
  };
  const sig = get as Signal<T>;
  sig.get = get;
  sig.set = set;
  return sig;
}

export function createDerived<T>(fn: () => T): () => T {
  const n: DerivedNode<T> = {
    k: 0, x: undefined as T, v: 0, f: fn, st: DIRTY, d: [], dv: [], s: new Set(),
  };
  return (): T => (updateDerived(n), track(n), n.x);
}

export function createEffect(fn: () => void): () => void {
  const o = activeOwner;
  const e: EffectNode = {
    k: 1, f: fn, o, st: CLEAN, d: [], dv: [], c: [], q: false, z: false,
  };
  if (o && !o.z) (o.ef ??= new Set()).add(e);
  runEffect(e);
  return () => disposeEffect(e);
}
