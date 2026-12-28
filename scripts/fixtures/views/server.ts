import { createSignal, createToken, inject, Match, onCleanup, Text } from '@kanso/core';
import { renderSSR, renderSSRAsync } from '@kanso/ssr';
import { panel } from './panel.js';

const token = createToken<string>();
let live = 0, peak = 0;
export function counters() {
  const stats = { live, peak };
  peak = live;
  return stats;
}
function enter() {
  peak = Math.max(peak, ++live);
  onCleanup(() => live--);
}
function page() {
  return panel(() => inject(token), () => {});
}
export function render(id: string, delay = 0) {
  let user = 'value-' + id;
  const options = { provide: [[token, user] as const], includeBaseCss: false };
  if (!delay) return renderSSR(() => { enter(); return page(); }, options);
  const status = createSignal<'loading' | 'ready'>('loading');
  const resource = { get status() { return status(); }, data: user, error: undefined, refetch() {} };
  return renderSSRAsync(() => {
    enter();
    const timer = setTimeout(() => status.set('ready'), delay);
    onCleanup(() => clearTimeout(timer));
    return Match(resource, {
      loading: () => Text('pending'),
      ready: name => [page(), Text(name).hover({ opacity: Number(id) % 2 ? 0.3 : 0.7 })],
    });
  }, { ...options, models: { user: { resource, get name() { return user; }, set name(v: string) { user = v; } } }, timeoutMs: 5000 });
}
