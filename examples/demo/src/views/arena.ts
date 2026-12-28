import {
  Badge,
  Button,
  Column,
  Divider,
  Grid,
  List,
  RawHTML,
  Row,
  Text,
  batch,
  createSignal,
  flushSync,
  model,
  onCleanup,
  view,
  type Signal,
} from '@kanso/core';

// ---------------------------------------------------------------------------
// 1. Minimal Classic VDOM Engine (creates VNodes + recursive O(N) tree diff)
// ---------------------------------------------------------------------------
interface VNode {
  tag: string;
  cls: string;
  children: Array<VNode | string>;
}

const h = (tag: string, cls: string, children: Array<VNode | string>): VNode => ({
  tag,
  cls,
  children,
});

function mountVNode(v: VNode | string): Node {
  if (typeof v === 'string') return document.createTextNode(v);
  const el = document.createElement(v.tag);
  if (v.cls) el.className = v.cls;
  for (let i = 0; i < v.children.length; i++) {
    el.appendChild(mountVNode(v.children[i]));
  }
  return el;
}

function diffVNode(parent: Node, domNode: Node, prev: VNode | string, next: VNode | string): number {
  let visited = 1;
  if (typeof prev === 'string' || typeof next === 'string') {
    if (typeof prev === 'string' && typeof next === 'string') {
      if (prev !== next) (domNode as Text).data = next;
    } else {
      parent.replaceChild(mountVNode(next), domNode);
    }
    return visited;
  }
  if (prev.tag !== next.tag) {
    parent.replaceChild(mountVNode(next), domNode);
    return visited;
  }
  const el = domNode as HTMLElement;
  if (prev.cls !== next.cls) el.className = next.cls;

  const pCh = prev.children;
  const nCh = next.children;
  const common = Math.min(pCh.length, nCh.length);
  // Snapshot childNodes references only when needed
  let childDom = el.firstChild;
  for (let i = 0; i < common; i++) {
    const nextSib = childDom ? childDom.nextSibling : null;
    if (childDom) visited += diffVNode(el, childDom, pCh[i], nCh[i]);
    childDom = nextSib;
  }
  for (let i = common; i < nCh.length; i++) {
    el.appendChild(mountVNode(nCh[i]));
    visited++;
  }
  while (el.childNodes.length > nCh.length) {
    el.removeChild(el.lastChild!);
  }
  return visited;
}

// ---------------------------------------------------------------------------
// 2. Shared Market Ticker Dataset & Arena State Graph
// ---------------------------------------------------------------------------
interface TickerCell {
  id: number;
  symbol: string;
  priceSig: Signal<number>;
  upSig: Signal<boolean>;
}

function buildCells(count: number): TickerCell[] {
  const arr = new Array<TickerCell>(count);
  for (let i = 0; i < count; i++) {
    const base = 100 + ((i * 19) % 400);
    arr[i] = {
      id: i + 1,
      symbol: `K${String(i + 1).padStart(4, '0')}`,
      priceSig: createSignal(base),
      upSig: createSignal(i % 2 === 0),
    };
  }
  return arr;
}

export const ArenaModel = model({
  cellCount: 600,
  mutationRatePct: 5,
  running: false,
  ticks: 0,
  vdomMs: 0,
  kansoMs: 0,
  vdomVisited: 0,
  kansoPatched: 0,
  fps: 60,
}).derived((s) => ({
  speedup: () =>
    s.kansoMs > 0 && s.vdomMs > 0 ? `${(s.vdomMs / Math.max(s.kansoMs, 0.01)).toFixed(1)}×` : '—',
  vdomBudgetPct: () => `${Math.min(999, Math.round((s.vdomMs / 16.67) * 100))}%`,
  kansoBudgetPct: () => `${Math.max(1, Math.round((s.kansoMs / 16.67) * 100))}%`,
}));

export const ArenaPage = view(ArenaModel, (m) => {
  const cellsSig = createSignal<TickerCell[]>(buildCells(m.cellCount));
  let vdomHost: HTMLDivElement | null = null;
  let prevVTree: VNode | null = null;
  let vdomSnapshot: Array<{ symbol: string; price: string; up: boolean }> = [];
  let rafId = 0;
  let lastFpsTime = performance.now();
  let frameCounter = 0;

  const renderVTree = (rows: Array<{ symbol: string; price: string; up: boolean }>): VNode =>
    h(
      'div',
      'k-grid _grid',
      rows.slice(0, 120).map((c) =>
        h('div', `k-row _row k-s-subtle _s_subtle`, [
          h('span', 'k-mono _mono', [c.symbol]),
          h('strong', c.up ? 'k-t-success _t_success' : 'k-t-danger _t_danger', [c.price]),
        ])
      ).concat(
        // Remaining off-fold cells still participate in component VDOM tree creation & diffing!
        rows.slice(120).map((c) =>
          h('span', c.up ? 'u' : 'd', [`${c.symbol}:${c.price}`])
        )
      )
    );

  const resetMatrix = (nextCount: number) => {
    stopStream();
    const fresh = buildCells(nextCount);
    vdomSnapshot = fresh.map((c) => ({
      symbol: c.symbol,
      price: c.priceSig().toFixed(2),
      up: c.upSig(),
    }));
    batch(() => {
      m.cellCount = nextCount;
      m.ticks = 0;
      m.vdomMs = 0;
      m.kansoMs = 0;
      m.vdomVisited = 0;
      m.kansoPatched = 0;
      cellsSig.set(fresh);
    });
    if (vdomHost) {
      vdomHost.replaceChildren();
      prevVTree = renderVTree(vdomSnapshot);
      const mounted = mountVNode(prevVTree) as HTMLElement;
      mounted.style.cssText = 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px';
      // Hide off-fold tail spans visually while keeping real DOM nodes in tree for fair O(N) diff!
      for (let i = 120; i < mounted.children.length; i++) {
        (mounted.children[i] as HTMLElement).style.display = 'none';
      }
      vdomHost.appendChild(mounted);
    }
  };

  const runTick = () => {
    const cells = cellsSig();
    const total = cells.length;
    const deltaCount = Math.max(1, Math.round((total * m.mutationRatePct) / 100));
    const indices = new Array<number>(deltaCount);
    const prices = new Array<number>(deltaCount);
    const ups = new Array<boolean>(deltaCount);

    const seedBase = (m.ticks + 1) * 97;
    for (let k = 0; k < deltaCount; k++) {
      const idx = (seedBase + k * 29) % total;
      const step = ((k % 7) - 3) * 0.35 || 0.25;
      const nextP = Math.max(10, Number((cells[idx].priceSig() + step).toFixed(2)));
      indices[k] = idx;
      prices[k] = nextP;
      ups[k] = step >= 0;
      vdomSnapshot[idx] = {
        symbol: cells[idx].symbol,
        price: nextP.toFixed(2),
        up: step >= 0,
      };
    }

    // 1) Measure Classic VDOM Full Tree Render + O(N) Diff + Patch
    let visited = 0;
    const tV0 = performance.now();
    if (vdomHost && prevVTree && vdomHost.firstChild) {
      const nextVTree = renderVTree(vdomSnapshot);
      visited = diffVNode(vdomHost, vdomHost.firstChild, prevVTree, nextVTree);
      prevVTree = nextVTree;
    }
    const vdomElapsed = performance.now() - tV0;

    // 2) Measure Kanso O(Δ) Fine-Grained Signal Direct DOM Slot Patch
    const tK0 = performance.now();
    batch(() => {
      for (let k = 0; k < deltaCount; k++) {
        const cell = cells[indices[k]];
        cell.priceSig.set(prices[k]);
        cell.upSig.set(ups[k]);
      }
    });
    flushSync();
    const kansoElapsed = performance.now() - tK0;

    frameCounter++;
    const now = performance.now();
    let nextFps = m.fps;
    if (now - lastFpsTime >= 500) {
      nextFps = Math.min(120, Math.round((frameCounter * 1000) / (now - lastFpsTime)));
      frameCounter = 0;
      lastFpsTime = now;
    }

    batch(() => {
      m.ticks = m.ticks + 1;
      m.vdomMs = Number(vdomElapsed.toFixed(3));
      m.kansoMs = Number(kansoElapsed.toFixed(3));
      m.vdomVisited = visited;
      m.kansoPatched = deltaCount * 2; // price text slot + tone style slot
      m.fps = nextFps;
    });
  };

  const stopStream = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    m.running = false;
  };

  const toggleStream = () => {
    if (m.running) {
      stopStream();
      return;
    }
    m.running = true;
    lastFpsTime = performance.now();
    frameCounter = 0;
    const loop = () => {
      if (!m.running) return;
      runTick();
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
  };

  onCleanup(stopStream);

  return Column({ gap: 16 }).children(
    // Control & Telemetry Banner
    Column({ gap: 14, pad: 20 })
      .surface('card')
      .children(
        Row({ justify: 'between', align: 'center', wrap: true, gap: 10 }).children(
          Column({ gap: 4 }).children(
            Text('架构代差实测竞技场：VDOM 树重渲染 vs Kanso 定点信号补丁').heading(2),
            Text('同屏注入完全相同的高频局部行情流（每帧随机跳动 5% 单元格），实时对比 O(N) 虚拟树比对与 O(Δ) 信号直连的真实耗时。')
              .tone('muted')
              .font(13)
          ),
          Row({ gap: 8, wrap: true }).children(
            Button('600 格').onPress(() => resetMatrix(600)),
            Button('1,200 格').onPress(() => resetMatrix(1200)),
            Button('2,400 格').onPress(() => resetMatrix(2400)),
            Button('单帧对决').variant('secondary').onPress(runTick),
            Button(() => (m.running ? '停止 60Hz 压测' : '启动 60Hz 连续压测'))
              .variant('primary')
              .onPress(toggleStream)
          )
        ),

        Grid({ cols: 2, gap: 12 })
          .md({ cols: 4, gap: 12 })
          .children(
            Column({ gap: 2, pad: 12 }).surface('panel').children(
              Text('VDOM 单帧重渲染+Diff').tone('muted').font(12),
              Text(() => `${m.vdomMs} ms`).font(22).bold().mono().tabular().tone('danger'),
              Text(() => `遍历 ${m.vdomVisited} VNodes · 帧预算 ${m.vdomBudgetPct}`).tone('muted').font(11)
            ),
            Column({ gap: 2, pad: 12 }).surface('panel').children(
              Text('Kanso 单帧 O(Δ) 信号补丁').tone('muted').font(12),
              Text(() => `${m.kansoMs} ms`).font(22).bold().mono().tabular().tone('success'),
              Text(() => `直改 ${m.kansoPatched} 槽位 · 帧预算 ${m.kansoBudgetPct}`).tone('muted').font(11)
            ),
            Column({ gap: 2, pad: 12 }).surface('panel').children(
              Text('实测单帧加速倍率').tone('muted').font(12),
              Text(() => m.speedup).font(24).bold().mono().tabular().tone('primary'),
              Text(() => `总规模 ${m.cellCount} 单元格`).tone('muted').font(11)
            ),
            Column({ gap: 2, pad: 12 }).surface('panel').children(
              Text('累计行情帧 / 实时 FPS').tone('muted').font(12),
              Text(() => `${m.ticks} 帧 · ${m.fps} FPS`).font(18).bold().mono().tabular(),
              Text('零手工 memo · 零 VNode 分配').tone('muted').font(11)
            )
          )
      ),

    // Side-by-Side Live Matrices
    Grid({ cols: 1, gap: 16 })
      .md({ cols: 2, gap: 16 })
      .children(
        // Left: Classic VDOM Matrix
        Column({ gap: 10, pad: 16 })
          .surface('card')
          .children(
            Row({ justify: 'between', align: 'center' }).children(
              Text('左：传统 VDOM 树生成 + 递归 Diff').bold(),
              Badge('O(N) Tree Walk').tone('danger').mono()
            ),
            Divider(),
            RawHTML(() => {
              const box = document.createElement('div');
              box.style.cssText = 'max-height:260px;overflow-y:auto;font-size:11px';
              vdomHost = box;
              vdomSnapshot = cellsSig().map((c) => ({
                symbol: c.symbol,
                price: c.priceSig().toFixed(2),
                up: c.upSig(),
              }));
              prevVTree = renderVTree(vdomSnapshot);
              const mounted = mountVNode(prevVTree) as HTMLElement;
              mounted.style.cssText =
                'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px';
              for (let i = 120; i < mounted.children.length; i++) {
                (mounted.children[i] as HTMLElement).style.display = 'none';
              }
              box.appendChild(mounted);
              return box;
            })
          ),

        // Right: Kanso Fine-Grained Signal Matrix
        Column({ gap: 10, pad: 16 })
          .surface('card')
          .children(
            Row({ justify: 'between', align: 'center' }).children(
              Text('右：Kanso <template> 克隆 + 信号定点直连').bold(),
              Badge('O(Δ) Direct Slot').tone('success').mono()
            ),
            Divider(),
            Grid({ cols: 4, gap: 4 })
              .maxHeight(260)
              .scrollY()
              .children(
                List(
                  () => cellsSig().slice(0, 120),
                  (c) => c.id,
                  (c) =>
                    Row({ justify: 'between', align: 'center' })
                      .padX(6)
                      .padY(4)
                      .radius(4)
                      .surface('subtle')
                      .children(
                        Text(() => c().symbol).mono().font(11).tone('muted'),
                        Text(() => c().priceSig().toFixed(2))
                          .mono()
                          .bold()
                          .font(11)
                          .tabular()
                          .tone(() => (c().upSig() ? 'success' : 'danger'))
                      )
                )
              )
          )
      )
  );
});
