import test from 'node:test';
import assert from 'node:assert/strict';
import { latency, verifyPage } from './http-policy.mjs';

const panel = '<div>KansoReadyOverviewLocalPrivate<p>value-1</p>Next</div>';
const asyncPage = '<style>._hv_op_0_3:hover{opacity:0.3}</style>' + panel + '<p>value-1</p>' +
  '<script id="__KANSO_STATE__" type="application/json">{"user":{"name":"value-1"}}</script>';

test('rejects wrong request HTML, late CSS, state or incomplete resources independently', () => {
  verifyPage(asyncPage, 'async', 1);
  for (const broken of [
    asyncPage.replace('value-1', 'value-3'), asyncPage.replace('0.3', '0.7'),
    asyncPage.replace('"value-1"', '"value-2"'), asyncPage.replace('</p><script', 'pending</p><script'),
  ]) assert.throws(() => verifyPage(broken, 'async', 1));
  verifyPage('<style></style>' + panel, 'sync', 1);
  assert.throws(() => verifyPage('<style></style>' + panel, 'sync', 2));
});

test('reports nearest rank percentiles without changing input order', () => {
  const times = Array.from({ length: 100 }, (_, i) => 100 - i);
  assert.deepEqual(latency(times), { p50: 50, p95: 95, p99: 99 });
  assert.equal(times[0], 100);
});
