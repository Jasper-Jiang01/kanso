import { getOwner, type Owner } from './signal.js';

export interface ContextToken<T> {
  readonly id: symbol;
  readonly defaultValue?: T;
  readonly hasDefault: boolean;
}

const contextStore = new WeakMap<Owner, Map<symbol, unknown>>();

/**
 * Creates a typed lexical token for Owner-tree dependency/model sharing.
 * Zero `<Provider>` wrapper DOM nodes and zero consumer re-renders.
 */
export function createToken<T>(defaultValue?: T): ContextToken<T> {
  return {
    id: Symbol(),
    defaultValue,
    hasDefault: arguments.length > 0,
  };
}

export function provide<T>(token: ContextToken<T>, value: T): T {
  const owner = getOwner();
  if (!owner) {
    throw new Error('Kanso: provide() must be called inside an active view/root Owner scope');
  }
  let bag = contextStore.get(owner);
  if (!bag) {
    bag = new Map();
    contextStore.set(owner, bag);
  }
  bag.set(token.id, value);
  return value;
}

export function inject<T>(token: ContextToken<T>): T {
  for (let cur = getOwner(); cur; cur = cur.p) {
    const bag = contextStore.get(cur);
    if (bag && bag.has(token.id)) {
      return bag.get(token.id) as T;
    }
  }
  if (token.hasDefault) {
    return token.defaultValue as T;
  }
  throw new Error('Kanso: token not provided in current Owner hierarchy');
}
