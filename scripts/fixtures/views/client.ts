import { createSignal, flushSync, mount, onCleanup } from '@kanso/core';
import { hydrate } from '@kanso/ssr';
import { panel } from './panel.js';

let live = 0, reads = 0;
const shared = createSignal(0);
export function run(host: Element, adopt = false) {
  shared.set(0);
  const increment = () => { shared.set(n => n + 1); flushSync(); };
  const stop = (adopt ? hydrate : mount)(() => {
    live++;
    onCleanup(() => { live--; });
    return panel(() => { reads++; return 'value-' + shared(); }, increment);
  }, host);
  return { stop, increment };
}
export function probe() {
  const before = reads;
  shared.set(n => n + 1);
  flushSync();
  return { live, staleReads: reads - before };
}
