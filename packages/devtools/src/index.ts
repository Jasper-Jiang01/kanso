import {
  _on,
  _text,
  batch,
  createEffect,
  createSignal,
  mount,
  untrack,
} from '@kanso/core/runtime';

export interface DevtoolsSnapshot {
  id: number;
  label: string;
  timestamp: string;
  data: Record<string, Record<string, unknown>>;
}

export interface DevtoolsOptions {
  models: Record<string, Record<string, unknown>>;
  maxSnapshots?: number;
}

export interface InspectedNodeInfo {
  tag: string;
  sourceLoc: string | null;
  classes: string;
  textPreview: string;
}

export interface DevtoolsController {
  inspect(): Record<string, { state: Record<string, unknown>; derived: Record<string, unknown> }>;
  takeSnapshot(label?: string): DevtoolsSnapshot;
  restoreSnapshot(id: number): boolean;
  snapshots: () => DevtoolsSnapshot[];
  clearSnapshots(): void;
  lastInspected: () => InspectedNodeInfo | null;
  inspectNode(el: Element | null): InspectedNodeInfo | null;
}

export function inspectElementSource(el: Element | null): InspectedNodeInfo | null {
  if (!el) return null;
  const locHost = typeof el.closest === 'function' ? el.closest('[data-k-loc]') : null;
  const sourceLoc = locHost?.getAttribute('data-k-loc') ?? el.getAttribute('data-k-loc');
  const rawClass = typeof el.className === 'string' ? el.className.trim() : '';
  return {
    tag: el.tagName.toLowerCase(),
    sourceLoc: sourceLoc ?? null,
    classes: rawClass,
    textPreview: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 48),
  };
}

function safeClone<T>(val: T): T {
  try {
    return structuredClone(val);
  } catch {
    return JSON.parse(JSON.stringify(val)) as T;
  }
}

function summarizeValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.length > 5
      ? `[Array(${val.length})]`
      : val.map((item) => summarizeValue(item));
  }
  if (val && typeof val === 'object') {
    if ('status' in val && 'refetch' in val) {
      const r = val as { status: string; data?: unknown; error?: Error };
      return { $resource: r.status, data: summarizeValue(r.data), error: r.error?.message };
    }
    return val;
  }
  return val;
}

export function createDevtools(options: DevtoolsOptions): DevtoolsController {
  const max = options.maxSnapshots ?? 20;
  const snapshotsSig = createSignal<DevtoolsSnapshot[]>([]);
  const inspectedSig = createSignal<InspectedNodeInfo | null>(null);
  let seq = 0;

  const inspect = () => {
    const report: Record<
      string,
      { state: Record<string, unknown>; derived: Record<string, unknown> }
    > = {};

    for (const [modelName, inst] of Object.entries(options.models)) {
      const state: Record<string, unknown> = {};
      const derived: Record<string, unknown> = {};

      for (const key of Object.keys(inst)) {
        const desc = Object.getOwnPropertyDescriptor(inst, key);
        if (!desc?.get) continue;
        const val = inst[key];
        if (desc.set) {
          state[key] = summarizeValue(val);
        } else {
          derived[key] = summarizeValue(val);
        }
      }
      report[modelName] = { state, derived };
    }
    return report;
  };

  const takeSnapshot = (label?: string): DevtoolsSnapshot => {
    const rawData: Record<string, Record<string, unknown>> = {};
    untrack(() => {
      for (const [modelName, inst] of Object.entries(options.models)) {
        const entry: Record<string, unknown> = {};
        for (const key of Object.keys(inst)) {
          const desc = Object.getOwnPropertyDescriptor(inst, key);
          if (desc?.get && desc?.set) {
            entry[key] = safeClone(inst[key]);
          }
        }
        rawData[modelName] = entry;
      }
    });

    const id = ++seq;
    const now = new Date();
    const hhmmss = now.toTimeString().slice(0, 8);
    const snap: DevtoolsSnapshot = {
      id,
      label: label ?? `快照 #${id}`,
      timestamp: hhmmss,
      data: rawData,
    };

    snapshotsSig.set((prev) => [snap, ...prev].slice(0, max));
    return snap;
  };

  const restoreSnapshot = (id: number): boolean => {
    const found = untrack(() => snapshotsSig().find((s) => s.id === id));
    if (!found) return false;

    batch(() => {
      for (const [modelName, values] of Object.entries(found.data)) {
        const inst = options.models[modelName];
        if (!inst) continue;
        for (const [k, v] of Object.entries(values)) {
          const desc = Object.getOwnPropertyDescriptor(inst, k);
          if (desc?.set) inst[k] = safeClone(v);
        }
      }
    });
    return true;
  };

  return {
    inspect,
    takeSnapshot,
    restoreSnapshot,
    snapshots: snapshotsSig,
    clearSnapshots: () => snapshotsSig.set([]),
    lastInspected: inspectedSig,
    inspectNode(el: Element | null) {
      const info = inspectElementSource(el);
      inspectedSig.set(info);
      return info;
    },
  };
}

export interface MountDevtoolsOptions extends DevtoolsOptions {
  container?: Element;
  initiallyOpen?: boolean;
}

export function mountDevtools(
  options: MountDevtoolsOptions
): { controller: DevtoolsController; dispose: () => void } {
  const controller = createDevtools(options);
  const openSig = createSignal(Boolean(options.initiallyOpen));
  const pickingSig = createSignal(false);
  const domCountSig = createSignal(0);

  const host = options.container ?? document.body.appendChild(document.createElement('div'));

  // Floating visual highlight box for `Alt+Hover` or Picker mode
  const highlightBox = document.createElement('div');
  highlightBox.setAttribute('data-kanso-inspector-box', 'true');
  highlightBox.style.cssText =
    'position:fixed;pointer-events:none;z-index:9998;border:2px solid #58a6ff;background:rgba(88,166,255,0.12);border-radius:6px;display:none;transition:all 60ms ease';
  const highlightTag = document.createElement('span');
  highlightTag.style.cssText =
    'position:absolute;left:0;top:-22px;background:#0f172a;color:#f8fafc;padding:2px 6px;border-radius:4px;font-family:monospace;font-size:10px;white-space:nowrap;box-shadow:0 4px 10px rgba(0,0,0,.3)';
  highlightBox.appendChild(highlightTag);
  document.body.appendChild(highlightBox);

  const updateHighlight = (target: Element | null) => {
    if (!target || host.contains(target) || target === highlightBox) {
      highlightBox.style.display = 'none';
      return;
    }
    const info = inspectElementSource(target);
    const rect = target.getBoundingClientRect();
    Object.assign(highlightBox.style, {
      display: 'block',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${Math.max(4, rect.width)}px`,
      height: `${Math.max(4, rect.height)}px`,
    });
    highlightTag.textContent = info?.sourceLoc
      ? `<${info.tag}> · ${info.sourceLoc}`
      : `<${info?.tag ?? 'node'}>`;
  };

  const onDocMove = (e: MouseEvent) => {
    if (!pickingSig() && !e.altKey) {
      if (highlightBox.style.display !== 'none') highlightBox.style.display = 'none';
      return;
    }
    updateHighlight(e.target as Element | null);
  };

  const onDocClickCapture = (e: MouseEvent) => {
    if (!pickingSig() && !e.altKey) return;
    const target = e.target as Element | null;
    if (!target || host.contains(target)) return;
    e.preventDefault();
    e.stopPropagation();
    controller.inspectNode(target);
    pickingSig.set(false);
    openSig.set(true);
    highlightBox.style.display = 'none';
  };

  document.addEventListener('mousemove', onDocMove, true);
  document.addEventListener('click', onDocClickCapture, true);

  const dispose = mount(() => {
    const root = document.createElement('aside');
    root.setAttribute('aria-label', 'Kanso DevTools');
    root.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:9999;font-family:var(--k-font,system-ui);font-size:12px;color:var(--k-text,#e6edf3)';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'k-btn _btn';
    toggleBtn.style.cssText =
      'box-shadow:0 6px 20px rgba(0,0,0,.38);background:var(--k-elevated,#1f2733);border:1px solid var(--k-primary,#58a6ff);color:var(--k-text,#e6edf3);padding:6px 12px;border-radius:999px;font-weight:700;cursor:pointer';
    const btnText = document.createTextNode('');
    toggleBtn.appendChild(btnText);
    _text(btnText, () =>
      openSig() ? '收起 Kanso DevTools' : `Kanso DevTools · 快照(${controller.snapshots().length})`
    );
    _on(toggleBtn, 'click', () => {
      domCountSig.set(document.getElementsByTagName('*').length);
      openSig.set((v) => !v);
    });

    const panel = document.createElement('div');
    panel.style.cssText =
      'margin-bottom:8px;width:340px;max-height:420px;overflow-y:auto;background:var(--k-surface,#161b22);border:1px solid var(--k-border,#2d3643);border-radius:12px;padding:12px;box-shadow:0 12px 36px rgba(0,0,0,.45);display:none';

    const header = document.createElement('div');
    header.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px';
    const title = document.createElement('strong');
    const titleText = document.createTextNode('');
    title.appendChild(titleText);
    _text(titleText, () => `状态图监控 · DOM 节点 ${domCountSig()}`);

    const btnGroup = document.createElement('div');
    btnGroup.style.cssText = 'display:flex;gap:6px;align-items:center';

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.setAttribute('data-kanso-pick-btn', 'true');
    pickBtn.style.cssText =
      'padding:4px 8px;border-radius:6px;border:1px solid var(--k-border,#2d3643);background:var(--k-subtle,#1c232d);color:var(--k-text,#e6edf3);font-weight:600;font-size:11px;cursor:pointer';
    const pickText = document.createTextNode('');
    pickBtn.appendChild(pickText);
    _text(pickText, () => (pickingSig() ? '🎯 点击元素...' : '🎯 拾取'));
    _on(pickBtn, 'click', () => pickingSig.set((v) => !v));

    const snapBtn = document.createElement('button');
    snapBtn.type = 'button';
    snapBtn.textContent = '+ 记录快照';
    snapBtn.style.cssText =
      'padding:4px 10px;border-radius:6px;border:none;background:var(--k-primary,#58a6ff);color:var(--k-primary-fg,#08121f);font-weight:700;font-size:11px;cursor:pointer';
    _on(snapBtn, 'click', () => {
      controller.takeSnapshot();
      domCountSig.set(document.getElementsByTagName('*').length);
    });

    btnGroup.appendChild(pickBtn);
    btnGroup.appendChild(snapBtn);
    header.appendChild(title);
    header.appendChild(btnGroup);

    const locBanner = document.createElement('div');
    locBanner.style.cssText =
      'margin:0 0 8px;padding:6px 8px;border-radius:7px;background:rgba(88,166,255,0.12);border:1px solid rgba(88,166,255,0.35);font-family:var(--k-mono,monospace);font-size:11px;display:none';
    const locText = document.createTextNode('');
    locBanner.appendChild(locText);
    _text(locText, () => {
      const info = controller.lastInspected();
      if (!info) return '';
      return `📍 ${info.sourceLoc ?? '无编译源码坐标 (运行态)'} · <${info.tag}> ${info.textPreview ? `"${info.textPreview}"` : ''}`;
    });
    createEffect(() => {
      locBanner.style.display = controller.lastInspected() ? 'block' : 'none';
    });

    const pre = document.createElement('pre');
    pre.style.cssText =
      'margin:0 0 8px;padding:8px;border-radius:8px;background:var(--k-panel,#12171f);border:1px solid var(--k-border,#2d3643);font-family:var(--k-mono,monospace);font-size:11px;max-height:190px;overflow:auto;white-space:pre-wrap';
    const preText = document.createTextNode('');
    pre.appendChild(preText);
    _text(preText, () => JSON.stringify(controller.inspect(), null, 2));

    const snapList = document.createElement('div');
    snapList.style.cssText = 'display:flex;flex-direction:column;gap:4px';

    createEffect(() => {
      panel.style.display = openSig() ? 'block' : 'none';
      if (openSig()) {
        domCountSig.set(document.getElementsByTagName('*').length);
      }
    });

    createEffect(() => {
      const snaps = controller.snapshots();
      snapList.replaceChildren();
      for (const s of snaps) {
        const row = document.createElement('div');
        row.style.cssText =
          'display:flex;justify-content:space-between;align-items:center;padding:5px 8px;border-radius:6px;background:var(--k-subtle,#1c232d)';
        const label = document.createElement('span');
        label.textContent = `${s.label} (${s.timestamp})`;
        const restoreBtn = document.createElement('button');
        restoreBtn.type = 'button';
        restoreBtn.textContent = '时间旅行回滚';
        restoreBtn.style.cssText =
          'padding:2px 8px;border-radius:4px;border:1px solid var(--k-border,#2d3643);background:transparent;color:var(--k-primary,#58a6ff);font-size:11px;cursor:pointer';
        restoreBtn.addEventListener('click', () => controller.restoreSnapshot(s.id));
        row.appendChild(label);
        row.appendChild(restoreBtn);
        snapList.appendChild(row);
      }
    });

    panel.appendChild(header);
    panel.appendChild(locBanner);
    panel.appendChild(pre);
    panel.appendChild(snapList);
    root.appendChild(panel);
    root.appendChild(toggleBtn);
    return root;
  }, host);

  return {
    controller,
    dispose: () => {
      document.removeEventListener('mousemove', onDocMove, true);
      document.removeEventListener('click', onDocClickCapture, true);
      highlightBox.remove();
      dispose();
      if (!options.container) host.remove();
    },
  };
}
