// Build the same four-module fixture with each Vite plugin and its own runtime.
import assert from 'node:assert/strict';
import { buildTokens } from './build-tokens.mjs';
import { gzipSync } from 'node:zlib';
import { Window } from 'happy-dom';

const rounds = Number(process.env.ROUNDS || 25);
const mounts = 200;
const roots = process.argv[2] ? [process.argv[2], '.'] : ['.'];
const variants = [];
for (const root of roots) {
  const { code, slots } = await buildTokens(root);
  variants.push({ root, code, bytes: Buffer.byteLength(code), gzip: gzipSync(code, { level: 9 }).length,
    slots, samplesMs: [] });
}
const win = new Window();
Object.assign(globalThis, { document: win.document, window: win, Node: win.Node, HTMLElement: win.HTMLElement });
try {
  for (const v of variants) {
    const { run } = await import('data:text/javascript;base64,' + Buffer.from(v.code).toString('base64'));
    const host = document.createElement('main');
    const stop = run(host);
    assert.deepEqual([...host.querySelectorAll('p')].map(n => n.textContent), ['Kanso v1', 'preview']);
    stop();
    assert.equal(host.childNodes.length, 0);
    v.measure = () => { for (let i = 0; i < mounts; i++) run(host)(); };
  }
  for (let i = -10; i < rounds; i++) {
    for (const v of i % 2 ? [...variants].reverse() : variants) {
      const start = performance.now();
      v.measure();
      const ms = performance.now() - start;
      if (i >= 0) v.samplesMs.push(+ms.toFixed(5));
    }
  }
  for (const v of variants) {
    const sorted = [...v.samplesMs].sort((a,b) => a-b);
    v.p50 = sorted[Math.ceil(rounds * 0.5) - 1];
    v.p95 = sorted[Math.ceil(rounds * 0.95) - 1];
    delete v.code;
  }
  console.log(JSON.stringify({ rounds, mounts, variants }));
} finally {
  await win.happyDOM.close();
}
