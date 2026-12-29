import {
  _host,
  batch,
  createChildOwner,
  createEffect,
  createSignal,
  disposeOwner,
  onCleanup,
  runWithOwner,
  type Owner,
  type Signal,
} from './signal.js';
import {
  RENDER_SYMBOL,
  _itemProxy,
  _on,
  type ReactiveItem,
  type Renderable,
  type RenderableObject,
} from './dom.js';

export interface VirtualListOptions<T> {
  items: T[] | (() => T[]);
  itemHeight: number;
  height: number;
  overscan?: number;
  renderItem: (item: ReactiveItem<T>, index: () => number) => Renderable;
}

interface PoolSlot<T> {
  owner: Owner;
  wrapper: HTMLDivElement;
  itemSig: Signal<T>;
  indexSig: Signal<number>;
  active: boolean;
}

function toNodeList(v: Renderable): Node[] {
  if (v == null || typeof v === 'boolean') return [];
  if (v instanceof _host().DocumentFragment) return [...v.childNodes];
  if (v instanceof _host().Node) return [v];
  if (Array.isArray(v)) return v.flatMap(toNodeList);
  if (typeof v === 'object' && RENDER_SYMBOL in v) return toNodeList(v[RENDER_SYMBOL]());
  return [_host().document.createTextNode(String(v))];
}

/**
 * High-throughput O(visible) Pooled Virtual Scroller for 10k–100k+ rows.
 * Recycles a fixed pool of DOM slots via Signal updates & GPU-composited translateY,
 * performing zero DOM node creation or removal during scrolling.
 */
export function VirtualList<T>(opts: VirtualListOptions<T>): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const overscan = opts.overscan ?? 4;
      const rowH = opts.itemHeight;
      const viewH = opts.height;
      const maxVisibleSlots = Math.ceil(viewH / rowH) + overscan * 2 + 1;

      const viewport = _host().document.createElement('div');
      viewport.className = 'k-vlist';
      viewport.style.height = `${viewH}px`;
      viewport.style.overflowY = 'auto';
      viewport.style.position = 'relative';
      viewport.style.willChange = 'transform';

      const runway = _host().document.createElement('div');
      runway.style.position = 'relative';
      runway.style.width = '100%';
      viewport.appendChild(runway);

      const scrollTopSig = createSignal(0);
      const pool: PoolSlot<T>[] = [];

      _on(viewport, 'scroll', () => {
        scrollTopSig.set(viewport.scrollTop);
      });

      const ensureSlot = (poolIdx: number, initialItem: T, dataIdx: number): PoolSlot<T> => {
        let slot = pool[poolIdx];
        if (!slot) {
          const owner = createChildOwner();
          const itemSig = createSignal(initialItem);
          const indexSig = createSignal(dataIdx);
          const wrapper = _host().document.createElement('div');
          wrapper.style.position = 'absolute';
          wrapper.style.top = '0';
          wrapper.style.left = '0';
          wrapper.style.right = '0';
          wrapper.style.height = `${rowH}px`;

          const children = runWithOwner(owner, () =>
            toNodeList(opts.renderItem(_itemProxy(itemSig), indexSig))
          );
          for (const c of children) wrapper.appendChild(c);
          runway.appendChild(wrapper);

          slot = { owner, wrapper, itemSig, indexSig, active: true };
          pool[poolIdx] = slot;
        }
        return slot;
      };

      createEffect(() => {
        const list = typeof opts.items === 'function' ? opts.items() : opts.items;
        const total = list.length;
        const scrollTop = scrollTopSig();

        runway.style.height = `${total * rowH}px`;

        if (total === 0) {
          for (const slot of pool) {
            if (slot.active) {
              slot.wrapper.style.display = 'none';
              slot.active = false;
            }
          }
          return;
        }

        const startIdx = Math.max(0, Math.floor(scrollTop / rowH) - overscan);
        const endIdx = Math.min(total - 1, Math.ceil((scrollTop + viewH) / rowH) + overscan);
        const activeCount = Math.min(maxVisibleSlots, endIdx - startIdx + 1);

        batch(() => {
          for (let s = 0; s < activeCount; s++) {
            const dataIdx = startIdx + s;
            const item = list[dataIdx];
            // Modulo slot assignment minimizes slot churn when scrolling smoothly by 1-2 rows!
            const poolIdx = dataIdx % maxVisibleSlots;
            const slot = ensureSlot(poolIdx, item, dataIdx);
            if (!slot.active) {
              slot.wrapper.style.display = '';
              slot.active = true;
            }
            slot.wrapper.style.transform = `translateY(${dataIdx * rowH}px)`;
            slot.indexSig.set(dataIdx);
            slot.itemSig.set(item);
          }

          // Hide unused pool slots when filtered list shrinks below pool size
          if (activeCount < pool.length) {
            const usedPoolIndices = new Set<number>();
            for (let s = 0; s < activeCount; s++) {
              usedPoolIndices.add((startIdx + s) % maxVisibleSlots);
            }
            for (let p = 0; p < pool.length; p++) {
              const slot = pool[p];
              if (slot && !usedPoolIndices.has(p) && slot.active) {
                slot.wrapper.style.display = 'none';
                slot.active = false;
              }
            }
          }
        });
      });

      onCleanup(() => {
        for (const slot of pool) {
          if (slot) disposeOwner(slot.owner);
        }
        pool.length = 0;
      });

      return viewport;
    },
  };
}
