// Run against this build or another built checkout: node scripts/benchmark-list.mjs [checkout]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';

const win = new Window();
Object.assign(globalThis, { window: win, document: win.document, Node: win.Node });
const checkout = process.argv[2] ?? '.';
const { List, model, mount, _text, flushSync } = await import(
  pathToFileURL(resolve(checkout, 'packages/core/dist/index.js')).href
);
const iterations = 100;
const warmup = 15;

function sample(n) {
  const state = model({ rows: Array.from({ length: n }, (_, id) => ({ id, score: 0 })) });
  const host = document.createElement('div');
  let keys = 0, bindings = 0;
  const start = performance.now();
  const dispose = mount(() => List(
    () => state.rows,
    row => { keys++; return row.id; },
    row => {
      const node = document.createTextNode('');
      _text(node, () => { bindings++; return row.score; });
      return node;
    }
  ), host);
  const mountMs = performance.now() - start;
  const middle = Math.floor(n / 2);
  const node = host.childNodes[middle];
  const update = value => { state.rows[middle].score = value; flushSync(); };
  for (let i = 1; i <= warmup; i++) update(i);
  keys = bindings = 0;
  const samples = [];
  for (let i = 1; i <= iterations; i++) {
    const t = performance.now();
    update(warmup + i);
    samples.push((performance.now() - t) * 1000);
  }
  assert.equal(host.childNodes[middle], node);
  assert.equal(node.data, String(warmup + iterations));
  samples.sort((a, b) => a - b);
  const result = {
    n, mountMs, p50us: samples[49], p95us: samples[94],
    keysPerUpdate: keys / iterations, bindingsPerUpdate: bindings / iterations,
  };

  // Separate untimed observation so instrumentation doesn't affect latency.
  const observer = new win.MutationObserver(() => {});
  observer.observe(host, { subtree: true, characterData: true, childList: true });
  update(-1);
  const mutations = observer.takeRecords();
  observer.disconnect();
  assert.equal(mutations.length, 1);
  assert.equal(mutations[0].target, node);
  result.domWrites = mutations.length;
  keys = 0;
  state.rows[middle] = { id: middle, score: -2 };
  flushSync();
  assert.equal(host.childNodes[middle], node);
  assert.equal(node.data, '-2');
  result.replacementKeys = keys;
  dispose();
  state.dispose();
  return result;
}

console.log(JSON.stringify({ node: process.version, iterations, warmup, results: [100, 1000, 10000].map(sample) }));
await win.happyDOM.close();
