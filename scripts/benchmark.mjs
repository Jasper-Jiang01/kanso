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
console.log(' Kanso v0.5 Architecture Benchmark Suite (Node ' + process.version + ')');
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

// 2. Compiled _tpl 1,000-Row Mount + Array Replacement + LIS Reverse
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

  // Copy and replace the full array, with one changed row (average over 200 updates)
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
    `3. Array Copy + Replace (1k rows)     : ${fmt(dtPatchAvg).padStart(10)} / update`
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

// 7. Head-to-Head 1,000-Cell Live Ticker (5% cell updates x 200 ticks): VDOM Tree Diff vs Kanso O(Δ)
{
  const CELLS = 1000;
  const TICKS = 200;
  const MUTATE = 50; // 5% of 1,000 cells

  // Classic VDOM engine
  const h = (tag, cls, children) => ({ tag, cls, children });
  const mountV = (v) => {
    if (typeof v === 'string') return document.createTextNode(v);
    const el = document.createElement(v.tag);
    if (v.cls) el.className = v.cls;
    for (let i = 0; i < v.children.length; i++) el.appendChild(mountV(v.children[i]));
    return el;
  };
  const diffV = (parent, dom, prev, next) => {
    if (typeof prev === 'string' || typeof next === 'string') {
      if (prev !== next) dom.data = next;
      return;
    }
    if (prev.cls !== next.cls) dom.className = next.cls;
    let ch = dom.firstChild;
    for (let i = 0; i < next.children.length; i++) {
      const ns = ch.nextSibling;
      diffV(dom, ch, prev.children[i], next.children[i]);
      ch = ns;
    }
  };

  const vData = Array.from({ length: CELLS }, (_, i) => ({
    sym: `K${i}`,
    price: '100.00',
    cls: 'up',
  }));
  const renderVTree = () =>
    h(
      'div',
      'grid',
      vData.map((c) => h('div', c.cls, [h('span', 's', [c.sym]), h('b', 'p', [c.price])]))
    );
  const vHost = document.createElement('div');
  let prevV = renderVTree();
  vHost.appendChild(mountV(prevV));

  const tVdom0 = performance.now();
  for (let t = 1; t <= TICKS; t++) {
    for (let m = 0; m < MUTATE; m++) {
      const idx = (t * 31 + m * 17) % CELLS;
      vData[idx] = { sym: vData[idx].sym, price: `${100 + ((t + m) % 50)}.25`, cls: t % 2 ? 'up' : 'dn' };
    }
    const nextV = renderVTree();
    diffV(vHost, vHost.firstChild, prevV, nextV);
    prevV = nextV;
  }
  const vdomAvgUs = ((performance.now() - tVdom0) / TICKS) * 1000;

  // Kanso AOT _tpl + fine-grained Signals
  const cellTpl = _tpl('<div class="up"><span class="s"> </span><b class="p"> </b></div>');
  const kHost = document.createElement('div');
  const kCells = Array.from({ length: CELLS }, (_, i) => ({
    sym: `K${i}`,
    price: createSignal('100.00'),
    cls: createSignal('up'),
  }));
  const disposeK = mount(() => {
    const wrap = document.createElement('div');
    for (let i = 0; i < CELLS; i++) {
      const c = kCells[i];
      const el = cellTpl();
      el.firstChild.firstChild.data = c.sym;
      _text(_walk(el, [1, 0]), c.price);
      createEffect(() => {
        el.className = c.cls();
      });
      wrap.appendChild(el);
    }
    return wrap;
  }, kHost);

  const tKanso0 = performance.now();
  for (let t = 1; t <= TICKS; t++) {
    core.batch(() => {
      for (let m = 0; m < MUTATE; m++) {
        const idx = (t * 31 + m * 17) % CELLS;
        kCells[idx].price.set(`${100 + ((t + m) % 50)}.25`);
        kCells[idx].cls.set(t % 2 ? 'up' : 'dn');
      }
    });
    flushSync();
  }
  const kansoAvgUs = ((performance.now() - tKanso0) / TICKS) * 1000;
  disposeK();

  const speedup = (vdomAvgUs / kansoAvgUs).toFixed(1);
  console.log(
    `7. 1,000-Cell 5% Ticker (VDOM Diff)   : ${vdomAvgUs.toFixed(1).padStart(7)} µs / frame`
  );
  console.log(
    `   1,000-Cell 5% Ticker (Kanso O(Δ))  : ${kansoAvgUs.toFixed(1).padStart(7)} µs / frame (${speedup}x faster)`
  );
}

console.log('==============================================================');
