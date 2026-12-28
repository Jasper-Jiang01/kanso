import assert from 'node:assert/strict';

export function verifyPage(body, mode, id) {
  const asyncPage = mode === 'async';
  const value = 'value-' + id;
  const opacity = id % 2 ? '3' : '7';
  const css = asyncPage ? `._hv_op_0_${opacity}:hover{opacity:0.${opacity}}` : '';
  const state = asyncPage
    ? `<script id="__KANSO_STATE__" type="application/json">{"user":{"name":"${value}"}}</script>` : '';
  const style = `<style>${css}</style>`;
  assert.ok(body.startsWith(style) && body.endsWith(state), 'Incorrect SSR style or state for ' + id);
  const html = body.slice(style.length, body.length - state.length);
  assert.equal(html.replace(/<[^>]*>/g, ''), 'KansoReadyOverviewLocalPrivate' + value + 'Next' +
    (asyncPage ? value : ''));
}

export function latency(samples) {
  const sorted = [...samples].sort((a,b) => a-b);
  const p = n => +sorted[Math.ceil(n * sorted.length) - 1].toFixed(4);
  return { p50: p(.5), p95: p(.95), p99: p(.99) };
}
