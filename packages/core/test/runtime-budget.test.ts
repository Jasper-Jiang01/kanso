import { expect, it } from 'vitest';
import {
  List, batch, createChildOwner, createDerived, createEffect, createSignal,
  disposeOwner, mount, onCleanup, runWithOwner, untrack,
} from '../src/runtime';
import { createRoot, getOwner } from '../src/signal';

it('restores tracking and cleanup targets after a failed untracked child scope', () => {
  const first = createSignal(0), last = createSignal(0), ignored = createSignal(0);
  const log: string[] = [];
  createRoot(dispose => {
    const parent = getOwner();
    createEffect(() => {
      first();
      const child = createChildOwner();
      expect(() => runWithOwner(child, () => {
        ignored();
        onCleanup(() => log.push('child'));
        throw new Error('nested');
      })).toThrow('nested');
      expect(getOwner()).toBe(parent);
      untrack(() => onCleanup(() => log.push('effect')));
      last();
      disposeOwner(child);
    });
    batch(() => ignored.set(1));
    expect(log).toEqual(['child']);
    batch(() => { last.set(1); first.set(1); });
    expect(log).toEqual(['child', 'effect', 'child']);
    dispose();
    expect(log.at(-1)).toBe('effect');
  });
});

it('drops stale suffixes when a derived switches dependency order and deduplicates repeated reads', () => {
  const mode = createSignal(0), left = createSignal(2), right = createSignal(3);
  let reads = 0;
  const total = createDerived(() => {
    reads++;
    return mode() ? right() * 2 : left() + right() + left();
  });
  const values: number[] = [];
  const stop = createEffect(() => { values.push(total()); });
  batch(() => mode.set(1));
  batch(() => left.set(100));
  expect(reads).toBe(2);
  batch(() => right.set(5));
  batch(() => mode.set(0));
  stop();
  expect(values).toEqual([7, 6, 10, 205]);
});

it('cleans up multi-node keyed rows exactly once across reorder, replacement and unmount', () => {
  const ids = createSignal([1,2,3]);
  const removed: number[] = [];
  const root = document.createElement('div');
  const stop = mount(() => List(ids, n => n, row => {
    const id = row();
    onCleanup(() => removed.push(id));
    return [String(id), document.createTextNode('!')];
  }), root);
  const third = root.childNodes[4];
  batch(() => ids.set([3,1,4]));
  expect(root.firstChild).toBe(third);
  expect(root.textContent).toBe('3!1!4!');
  expect(removed).toEqual([2]);
  stop();
  stop();
  expect(removed.sort()).toEqual([1,2,3,4]);
  expect(root.childNodes.length).toBe(0);
});

it('never leaves an orphaned row when the same key appears twice', () => {
  const ids = createSignal([1,1,2]);
  const root = document.createElement('div');
  let disposed = 0;
  const stop = mount(() => List(ids, n => n, row => {
    onCleanup(() => disposed++);
    return String(row());
  }), root);
  expect(root.textContent).toBe('112');
  batch(() => ids.set([2]));
  expect(root.textContent).toBe('2');
  expect(disposed).toBe(2);
  stop();
  expect(disposed).toBe(3);
});
