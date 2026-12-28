import { describe, expect, it, vi } from 'vitest';
import { Column, List, For, _text, batch, createEffect, flushSync, model, mount, onCleanup } from '../src/index';

const rows = (n: number) => Array.from({ length: n }, (_, id) => ({ id, score: id, visible: true }));

describe('keyed model lists', () => {
  it.each([100, 1000, 10000])('updates exactly one binding and visits zero keys in %i rows', n => {
    const state = model({ rows: rows(n) });
    const host = document.createElement('div');
    let keys = 0, reads = 0;
    const stop = mount(() => List(
      () => state.rows,
      row => { keys++; return row.id; },
      row => {
        const text = document.createTextNode('');
        _text(text, () => { reads++; return row.score; });
        return text;
      }
    ), host);
    try {
      expect([keys, reads]).toEqual([n, n]);
      const middle = Math.floor(n / 2);
      const node = host.childNodes[middle];
      keys = reads = 0;
      batch(() => {
        state.rows[middle].score++;
        state.rows[middle].score++;
      });
      expect(node.textContent).toBe(String(middle + 2));
      expect(host.childNodes[middle]).toBe(node);
      expect([keys, reads]).toEqual([0, 1]);
      state.rows[middle].visible = false;
      expect([keys, reads]).toEqual([0, 1]);
    } finally {
      stop();
      state.dispose();
    }
  });

  it('handles key changes, same-key replacements, moves, removals and branch disposal', () => {
    const state = model({ rows: rows(3) });
    const host = document.createElement('div');
    let disposed = 0;
    const stop = mount(() => For(() => state.rows, row => {
      const span = document.createElement('span');
      _text(span.appendChild(document.createTextNode('')), () => row.score);
      onCleanup(() => disposed++);
      return span;
    }), host);
    const original = host.children[0];
    const removed = state.rows[0];
    state.rows[0] = { ...removed, score: 5 };
    expect(host.children[0]).toBe(original);
    removed.score = 9;
    expect(host.textContent).toBe('512');
    state.rows.reverse();
    expect(host.children[2]).toBe(original);
    state.rows[2].id = 7;
    expect(host.children[2]).not.toBe(original);
    expect(disposed).toBe(1);
    state.rows.splice(1, 1);
    expect(host.textContent).toBe('25');
    state.rows.unshift(removed);
    expect(host.textContent).toBe('925');
    state.rows.length = 1;
    expect(host.textContent).toBe('9');
    state.rows = rows(2);
    flushSync();
    expect(host.textContent).toBe('01');
    stop();
    expect(host.childNodes.length).toBe(0);
    state.dispose();
  });

  it('tracks filter and custom key dependencies separately from row text', () => {
    let filters = 0, keys = 0;
    const state = model({
      rows: rows(3),
      get visibleRows() {
        filters++;
        return this.rows.filter((r: { visible: boolean }) => r.visible);
      }
    });
    const host = document.createElement('div');
    const stop = mount(() => List(
      () => state.visibleRows,
      row => { keys++; return row.id; },
      row => {
        const node = document.createTextNode('');
        _text(node, () => row.score);
        return node;
      }
    ), host);
    state.rows[0].score = 9;
    expect(host.textContent).toBe('912');
    expect([filters, keys]).toEqual([1, 3]);
    state.rows[1].visible = false;
    expect(host.textContent).toBe('92');
    expect([filters, keys]).toEqual([2, 5]);
    state.rows[0].id = 4;
    expect([filters, keys]).toEqual([2, 7]);
    stop();
    state.dispose();
  });
});

describe('deep model dependencies', () => {
  it('keeps identity and subscriptions when a proxy is written back, moved or aliased', () => {
    const state = model({ rows: rows(2), selected: rows(1)[0] });
    const row = state.rows[0];
    const seen: number[] = [];
    const stop = createEffect(() => { seen.push(state.rows[0].score); });
    state.rows[0] = row;
    expect(state.rows[0]).toBe(row);
    expect(seen).toEqual([0]);
    state.selected = row;
    flushSync();
    expect(state.selected).toBe(row);
    state.selected.score = 8;
    expect(seen).toEqual([0, 8]);
    state.rows.push(state.rows.shift()!);
    expect(state.rows[1]).toBe(row);
    state.rows = [...state.rows];
    flushSync();
    expect(state.rows[1]).toBe(row);
    stop();
    state.dispose();
  });

  it('distinguishes object enumeration, missing properties, sibling reads and array truncation', () => {
    const state = model({ obj: { x: 1 } as Record<string, number>, rows: rows(3) });
    const seen: string[] = [], keys: string[] = [], tail: (number | undefined)[] = [];
    const stops = [
      createEffect(() => { seen.push(String(state.obj.x)); }),
      createEffect(() => { keys.push(Object.keys(state.obj).join()); }),
      createEffect(() => { tail.push(state.rows[2]?.score); }),
    ];
    state.obj.y = 1;
    state.obj.y = 2;
    delete state.obj.y;
    state.rows[0].score++;
    state.rows.length = 1;
    state.rows.push(...rows(2));
    expect(seen).toEqual(['1']);
    expect(keys).toEqual(['x', 'x,y', 'x']);
    expect(tail).toEqual([2, undefined, 1]);
    stops.forEach(stop => stop());
    state.dispose();
  });

  it('tracks sparse array holes, membership, direct writes and batched mutators', () => {
    const state = model({ list: [1,2,3] });
    const snapshots: string[] = [];
    const stop = createEffect(() => {
      snapshots.push([state.list.length, 1 in state.list, state.list.join(',')].join('|'));
    });
    delete state.list[1];
    state.list[1] = 4;
    state.list[4] = 5;
    state.list.fill(6, 1, 3);
    state.list.copyWithin(3, 0, 2);
    state.list.sort((a,b) => a-b);
    expect(snapshots).toEqual(['3|true|1,2,3','3|false|1,,3','3|true|1,4,3','5|true|1,4,3,,5',
      '5|true|1,6,6,,5','5|true|1,6,6,1,6','5|true|1,1,6,6,6']);
    stop();
    state.dispose();
  });

  it('persists changed leaves, new and removed keys, and batched structural changes', () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem });
    try {
      const state = model({ data: { x: 1 } as Record<string, number>, rows: rows(1), skip: 0 })
        .persist('app', { pick: ['data', 'rows'] });
      state.rows[0].score = 7;
      state.data.y = 3;
      delete state.data.x;
      batch(() => { state.rows.push(rows(2)[1]); state.skip++; });
      expect(setItem).toHaveBeenCalledTimes(5);
      expect(JSON.parse(setItem.mock.calls.at(-1)![1])).toEqual({
        data: { y: 3 }, rows: [{ ...rows(1)[0], score: 7 }, rows(2)[1]],
      });
      state.dispose();
      state.rows.pop();
      expect(setItem).toHaveBeenCalledTimes(5);
    } finally { vi.unstubAllGlobals(); }
  });
});

it('restarts object-valued resources even if the fetcher reads its input after await', async () => {
  const calls: AbortSignal[] = [];
  const store = model({ filters: { nested: { q: 'before' } }, other: { q: 'ignored' } })
    .resource('results', s => s.filters, async (params, { signal }) => {
      calls.push(signal);
      await Promise.resolve();
      return params.nested.q;
    });
  try {
    expect(store.results.status).toBe('loading');
    store.other.q = 'changed';
    expect(calls).toHaveLength(1);
    store.filters.nested.q = 'after';
    expect(calls).toHaveLength(2);
    expect(calls[0].aborted).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(store.results.data).toBe('after');
  } finally { store.dispose(); }
});

it('retains index and row dependencies after dynamic branch changes and moves', () => {
  const state = model({ rows: rows(3), index: 0 });
  const seen: number[] = [];
  const stop = createEffect(() => {
    const row = state.rows[state.index];
    seen.push(row.score + row.score);
  });
  state.index = 1;
  flushSync();
  state.rows[0].score = 10;
  state.rows.reverse();
  state.rows[1].score = 20;
  state.rows.splice(0, 1);
  state.rows[1].score = 30;
  expect(seen).toEqual([0, 2, 40, 20, 60]);
  stop();
  state.dispose();
});

it('notifies directives bound to a whole reactive options object', () => {
  const state = model({ options: { points: [1] }, other: 0 });
  const snapshots: number[][] = [];
  const host = document.createElement('div');
  const stop = mount(() => Column().use(() => ({
    update: (options: { points: number[] }) => snapshots.push([...options.points]),
  }), () => state.options), host);
  state.options.points.push(2);
  state.other++;
  flushSync();
  state.options.points[0] = 3;
  stop();
  state.options.points.pop();
  expect(snapshots).toEqual([[1, 2], [3, 2]]);
  state.dispose();
});
