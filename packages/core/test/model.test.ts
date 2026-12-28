import { describe, expect, it } from 'vitest';
import { createEffect, createRoot, flushSync } from '../src/signal';
import { model } from '../src/model';

describe('Detached State-Graph Model', () => {
  it('supports direct getter/setter signals, derived getters, and batched actions', () => {
    const Counter = model({ count: 1, step: 2 })
      .derived((s) => ({
        nextValue: () => s.count + s.step,
      }))
      .actions((s) => ({
        advance: () => {
          s.count += s.step;
        },
        setStep: (n: number) => {
          s.step = n;
        },
      }));

    const seen: number[] = [];
    createRoot((dispose) => {
      createEffect(() => {
        seen.push(Counter.nextValue);
      });
      expect(seen).toEqual([3]);

      Counter.advance();
      expect(Counter.count).toBe(3);
      expect(seen).toEqual([3, 5]);

      Counter.setStep(10);
      expect(seen).toEqual([3, 5, 13]);
      dispose();
      Counter.dispose();
    });
  });

  it('creates isolated instances via .create()', () => {
    const Draft = model({ text: 'init' }).actions((s) => ({
      setText: (v: string) => {
        s.text = v;
      },
    }));

    const a = Draft.create({ text: 'A' });
    const b = Draft.create({ text: 'B' });

    a.setText('A-updated');
    expect(a.text).toBe('A-updated');
    expect(b.text).toBe('B');
    expect(Draft.text).toBe('init');

    a.dispose();
    b.dispose();
    Draft.dispose();
  });

  it('automatically aborts stale async resource requests via AbortSignal', async () => {
    const abortedIds: number[] = [];

    const UserModel = model({ userId: 1 }).resource(
      'user',
      (s) => s.userId,
      (id, { signal }) =>
        new Promise<{ id: number; name: string }>((resolve, reject) => {
          const timer = setTimeout(() => resolve({ id, name: `User-${id}` }), 30);
          signal.addEventListener('abort', () => {
            clearTimeout(timer);
            abortedIds.push(id);
            reject(new DOMException('Aborted', 'AbortError'));
          });
        })
    );

    // Trigger initial fetch
    expect(UserModel.user.status).toBe('loading');

    // Rapidly switch source before previous requests settle
    UserModel.userId = 2;
    flushSync();
    UserModel.userId = 3;
    flushSync();

    expect(abortedIds).toEqual([1, 2]);

    await new Promise((r) => setTimeout(r, 60));
    expect(UserModel.user.status).toBe('ready');
    expect(UserModel.user.data).toEqual({ id: 3, name: 'User-3' });

    UserModel.dispose();
  });
});
