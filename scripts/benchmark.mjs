import { Window } from 'happy-dom';
import { performance } from 'node:perf_hooks';

// Setup lightweight DOM environment for DOM benchmarks
const win = new Window();
Object.assign(globalThis, {
  window: win,
  document: win.document,
  Node: win.Node,
  Element: win.Element,
  HTMLElement: win.HTMLElement,
  DocumentFragment: win.DocumentFragment,
  Text: win.Text,
  Comment: win.Comment,
  Event: win.Event,
  InputEvent: win.InputEvent,
  customElements: win.customElements,
});

const core = await import('../packages/core/dist/index.js');
const ssr = await import('../packages/ssr/dist/index.js');

const {
  createSignal,
  createDerived,
  createEffect,
  createRoot,
  flushSync,
  mount,
  List,
  VirtualList,
  Column,
  Row,
  Text,
  Badge,
  _tpl,
  _walk,
  _text,
} = core;
const { renderToString } = ssr;

function fmt(ms) {
  return ms < 1 ? `${(ms * 1000).toFixed(1)} µs` : `${ms.toFixed(2)} ms`;
}

console.log('==============================================================');
console.log(' Kanso v0.3 Architecture Benchmark Suite (Node ' + process.version + ')');
console.log('==============================================================');

// 1. Diamond Signal Graph Propagation (100,000 updates)
{
  const N = 100_000;
  let sink = 0;
  createRoot((dispose) => {
    const a = createSignal(0);
    const b = createDerived(() => a() * 2);
    const c = createDerived(() => a() * 3);
    const d = createDerived(() => b() + c());
    createEffect(() => {
      sink = d();
    });

    const t0 = performance.now();
    for (let i = 1; i <= N; i++) {
      a.set(i);
      flushSync();
    }
    const dt = performance.now() - t0;
    const opsSec = Math.round((N / dt) * 1000).toLocaleString();
    console.log(
      `1. Diamond Signal (100k sync flushes) : ${fmt(dt).padStart(10)} | ${opsSec} ops/sec (sink=${sink})`
    );
    dispose();
  });
}

// 2. Compiled _tpl 1,000-Row Mount + O(1) Single-Row Update + LIS Reverse
{
  const rowTpl = _tpl('<div class="_row"><p class="_text"> </p><span class="_badge"> </span></div>');
  const makeRows = (n) =>
    Array.from({ length: n }, (_, i) => ({ id: i + 1, label: `Row-${i + 1}`, score: i }));

  const rowsSig = createSignal(makeRows(1000));
  const host = document.createElement('div');

  const tMount0 = performance.now();
  const dispose = mount(
    () =>
      List(
        rowsSig,
        (r) => r.id,
        (r) => {
          const el = rowTpl();
          _text(_walk(el, [0, 0]), () => r().label);
          _text(_walk(el, [1, 0]), () => r().score);
          return el;
        }
      ),
    host
  );
  const dtMount = performance.now() - tMount0;
  console.log(
    `2. Compiled _tpl 1,000-Row Mount      : ${fmt(dtMount).padStart(10)} | DOM rows=${host.children.length}`
  );

  // O(1) single-row mutation inside 1,000-row list (average over 200 updates)
  const M = 200;
  const cur = rowsSig();
  const tPatch0 = performance.now();
  for (let i = 1; i <= M; i++) {
    const copy = cur.slice();
    copy[500] = { id: 501, label: 'Row-501', score: i };
    rowsSig.set(copy);
    flushSync();
  }
  const dtPatchAvg = (performance.now() - tPatch0) / M;
  console.log(
    `3. Single-Row O(1) Patch (in 1k list) : ${fmt(dtPatchAvg).padStart(10)} / update`
  );

  // 1,000-row full reverse via LIS (0 DOM node recreations)
  const firstChildBefore = host.firstElementChild;
  const tRev0 = performance.now();
  rowsSig.set([...rowsSig()].reverse());
  flushSync();
  const dtRev = performance.now() - tRev0;
  const reused = host.lastElementChild === firstChildBefore;
  console.log(
    `4. 1,000-Row LIS Reverse (DOM reuse)  : ${fmt(dtRev).padStart(10)} | reused=${reused}`
  );

  dispose();
}

// 5. 100,000-Row Pooled VirtualList Mount & 50-Jump Scroll Sweep
{
  const huge = Array.from({ length: 100_000 }, (_, i) => ({
    id: i + 1,
    title: `Virtual-${i + 1}`,
  }));
  const hugeSig = createSignal(huge);
  const host = document.createElement('div');
  const rowTpl = _tpl('<div class="_row"><p class="_text"> </p></div>');

  const tV0 = performance.now();
  const dispose = mount(
    () =>
      VirtualList({
        items: hugeSig,
        itemHeight: 32,
        height: 320,
        overscan: 3,
        renderItem: (item) => {
          const el = rowTpl();
          _text(_walk(el, [0, 0]), () => item().title);
          return el;
        },
      }),
    host
  );
  const dtVMount = performance.now() - tV0;
  const viewport = host.firstElementChild;
  const runway = viewport.firstElementChild;
  const domSlots = runway.children.length;

  const tScroll0 = performance.now();
  const JUMPS = 50;
  for (let j = 1; j <= JUMPS; j++) {
    viewport.scrollTop = j * 40_000;
    viewport.dispatchEvent(new Event('scroll'));
    flushSync();
  }
  const dtScrollAvg = (performance.now() - tScroll0) / JUMPS;
  console.log(
    `5. 100,000-Row VirtualList Mount      : ${fmt(dtVMount).padStart(10)} | pooled DOM rows=${domSlots} (vs 100,000)`
  );
  console.log(
    `   VirtualList Scroll Jump (avg/50)   : ${fmt(dtScrollAvg).padStart(10)} / scroll frame`
  );
  dispose();
}

// 6. @kanso/ssr Server Render Throughput (500 page renders)
{
  const R = 500;
  const Page = () =>
    Column({ gap: 12, pad: 16 }).surface('card').children(
      Text('Kanso SSR Benchmark').heading(1),
      Row({ gap: 8 }).children(
        Badge('Zero VDOM'),
        Badge('Streaming'),
        Badge('Islands')
      )
    );

  const tSsr0 = performance.now();
  let htmlLen = 0;
  for (let i = 0; i < R; i++) {
    htmlLen = renderToString(Page, { includeBaseCss: false }).length;
  }
  const dtSsr = performance.now() - tSsr0;
  const rps = Math.round((R / dtSsr) * 1000).toLocaleString();
  console.log(
    `6. @kanso/ssr renderToString (500x)   : ${fmt(dtSsr / R).padStart(10)} / page | ${rps} pages/sec (${htmlLen} B)`
  );
}

console.log('==============================================================');
