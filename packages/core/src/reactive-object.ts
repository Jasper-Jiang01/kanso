import { batch, createSignal, isTracking, untrack, type Signal } from './signal.js';

const rawTargets = new WeakMap<object, object>();
const proxies = new WeakMap<object, object>();
const properties = new WeakMap<object, Map<PropertyKey, Signal<number>>>();
const KEYS = Symbol('keys');
const mutators = new Set([
  'push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin',
]);

export function isPlainTrackable(v: unknown): v is Record<PropertyKey, unknown> | unknown[] {
  if (!v || typeof v !== 'object') return false;
  if (Array.isArray(v)) return true;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

export function unwrapRaw<T>(value: T): T {
  return (value && typeof value === 'object' ? rawTargets.get(value) ?? value : value) as T;
}

// Store dependency versions, not property values. A missing key and a key
// whose value is undefined must be distinguishable for "in" and enumeration.
function observe(target: object, key: PropertyKey) {
  if (!isTracking()) return;
  let deps = properties.get(target);
  if (!deps) properties.set(target, deps = new Map());
  let version = deps.get(key);
  if (!version) deps.set(key, version = createSignal(0));
  version();
}

const bump = (version: number) => version + 1;

const handler: ProxyHandler<Record<PropertyKey, unknown>> = {
  get(target, key, receiver) {
    const value = Reflect.get(target, key, receiver);
    if (typeof value === 'function') {
      if (typeof key === 'string' && Array.isArray(target) && mutators.has(key)) {
        // Native methods go through the proxy so only changed indices notify.
        // Internal length/index reads must not subscribe the calling effect.
        return (...args: unknown[]) => batch(() =>
          untrack(() => wrapDeep(Reflect.apply(value, receiver, args)))
        );
      }
      return value;
    }
    observe(target, key);
    return wrapDeep(value);
  },

  has(target, key) {
    observe(target, key);
    return Reflect.has(target, key);
  },

  ownKeys(target) {
    observe(target, KEYS);
    return Reflect.ownKeys(target);
  },

  set(target, key, value) {
    const next = unwrapRaw(value);
    const exists = Object.hasOwn(target, key);
    if (exists && Object.is(unwrapRaw(target[key]), next)) return true;
    const length = Array.isArray(target) ? target.length : undefined;
    if (!Reflect.set(target, key, next)) return false;
    const deps = properties.get(target);
    if (!deps) return true;
    batch(() => {
      deps.get(key)?.set(bump);
      if (!exists) deps.get(KEYS)?.set(bump);
      if (length === undefined) return;
      const size = target.length as number;
      if (key !== 'length' && length !== size) deps.get('length')?.set(bump);
      if (size < length) {
        // Array length truncation deletes indices without calling deleteProperty.
        deps.get(KEYS)?.set(bump);
        // pop() should not scan every observed index. Conversely a sparse
        // array may have a huge length with only a few subscribed positions.
        if (length - size < deps.size) {
          for (let i = size; i < length; i++) deps.get(String(i))?.set(bump);
        } else {
          for (const [index, signal] of deps) {
            if (typeof index === 'string' && +index >= size && +index < length &&
                Number.isInteger(+index) && String(+index) === index) signal.set(bump);
          }
        }
      }
    });
    return true;
  },

  deleteProperty(target, key) {
    if (!Object.hasOwn(target, key)) return true;
    if (!Reflect.deleteProperty(target, key)) return false;
    const deps = properties.get(target);
    if (deps) batch(() => {
      deps.get(key)?.set(bump);
      deps.get(KEYS)?.set(bump);
    });
    return true;
  },
};

// Aliases of one raw object, including references through different model
// fields, must share both the proxy and the dependency graph.
export function wrapDeep<T>(value: T): T {
  const raw = unwrapRaw(value);
  if (!isPlainTrackable(raw)) return raw;
  let proxy = proxies.get(raw);
  if (!proxy) {
    proxy = new Proxy(raw as Record<PropertyKey, unknown>, handler);
    proxies.set(raw, proxy);
    rawTargets.set(proxy, raw);
  }
  return proxy as T;
}

// Resources may read parameters after an await, and directives skip update
// during setup. Only these whole-input consumers need explicit deep reads.
export function trackInput(input: unknown, seen?: Set<object>): void {
  if (!isPlainTrackable(input) || seen?.has(input)) return;
  (seen ??= new Set()).add(input);
  if (Array.isArray(input)) void input.length;
  for (const key of Object.keys(input)) {
    trackInput((input as Record<string, unknown>)[key], seen);
  }
}
