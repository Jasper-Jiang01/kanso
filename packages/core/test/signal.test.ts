import { describe, expect, it, vi } from 'vitest';
import {
  batch,
  createDerived,
  createEffect,
  createRoot,
  createSignal,
  flushSync,
  onCleanup,
} from '../src/signal';

describe('Push-Pull Glitch-Free Signal Kernel', () => {
  it('propagates diamond dependencies without glitches or duplicate runs', () => {
    const a = createSignal(2);
    let bCalls = 0;
    let cCalls = 0;
    let dCalls = 0;
    const seen: number[] = [];

    createRoot((dispose) => {
      const b = createDerived(() => {
        bCalls++;
        return a() * 2;
      });
      const c = createDerived(() => {
        cCalls++;
        return a() * 3;
      });
      const d = createDerived(() => {
        dCalls++;
        return b() + c();
      });

      createEffect(() => {
        seen.push(d());
      });

      expect(seen).toEqual([10]);
      expect([bCalls, cCalls, dCalls]).toEqual([1, 1, 1]);

      a.set(4);
      flushSync();

      expect(seen).toEqual([10, 20]);
      expect([bCalls, cCalls, dCalls]).toEqual([2, 2, 2]);
      dispose();
    });
  });

  it('skips downstream recomputation when a derived value does not change', () => {
    const n = createSignal(2);
    let effectRuns = 0;

    createRoot((dispose) => {
      const isEven = createDerived(() => n() % 2 === 0);
      createEffect(() => {
        isEven();
        effectRuns++;
      });
      expect(effectRuns).toBe(1);

      n.set(4); // still even
      flushSync();
      expect(effectRuns).toBe(1);

      n.set(5); // now odd
      flushSync();
      expect(effectRuns).toBe(2);
      dispose();
    });
  });

  it('batches multiple writes into a single microtask or batch flush', async () => {
    const x = createSignal(1);
    const y = createSignal(10);
    const log: number[] = [];

    createRoot((dispose) => {
      createEffect(() => {
        log.push(x() + y());
      });
      expect(log).toEqual([11]);

      x.set(2);
      y.set(20);
      // Before microtask flush, effect hasn't run again
      expect(log).toEqual([11]);

      batch(() => {
        x.set(5);
        y.set(50);
      });
      // After batch exits, flushed once with final combined state
      expect(log).toEqual([11, 55]);
      dispose();
    });
  });

  it('recursively disposes owner tree and runs onCleanup hooks', () => {
    const count = createSignal(0);
    const cleanupSpy = vi.fn();
    const effectSpy = vi.fn();

    let disposeFn!: () => void;
    createRoot((dispose) => {
      disposeFn = dispose;
      onCleanup(cleanupSpy);
      createEffect(() => {
        effectSpy(count());
        onCleanup(() => cleanupSpy('effect'));
      });
    });

    expect(effectSpy).toHaveBeenCalledTimes(1);
    count.set(1);
    flushSync();
    expect(effectSpy).toHaveBeenCalledTimes(2);
    expect(cleanupSpy).toHaveBeenCalledWith('effect');

    disposeFn();
    count.set(2);
    flushSync();
    expect(effectSpy).toHaveBeenCalledTimes(2); // no more runs after disposal
    expect(cleanupSpy).toHaveBeenCalledTimes(3); // 1 rerun + 1 dispose + 1 root
  });

  it('detects circular derived dependencies instead of hanging', () => {
    createRoot((dispose) => {
      let b: () => number;
      const a: () => number = createDerived(() => b() + 1);
      b = createDerived(() => a() + 1);
      expect(() => a()).toThrow(/circular derived/i);
      dispose();
    });
  });

  it('guards against infinite self-triggering effect loops', () => {
    const s = createSignal(0);
    expect(() => {
      createRoot(() => {
        createEffect(() => {
          s.set(s() + 1);
        });
        flushSync();
      });
    }).toThrow(/effect loop/i);
  });
});
