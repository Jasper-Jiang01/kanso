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

  it('supports Pythonic flat object style with native `get` derived properties and auto-bound methods', () => {
    let summaryComputes = 0;

    const Cart = model({
      qty: 2,
      price: 150,
      vip: false,

      // Declared BEFORE `subtotal` — order-independent lazy derived evaluation!
      get payable(): number {
        summaryComputes++;
        return Math.max(0, this.subtotal - (this.vip ? 25 : 0));
      },
      get subtotal(): number {
        return this.qty * this.price;
      },

      add(delta = 1) {
        this.qty += delta;
      },
      claimVip() {
        this.vip = true;
      },
    });

    expect(Cart.subtotal).toBe(300);
    expect(Cart.payable).toBe(300);
    // Cached Push-Pull derived: repeated read does not recompute
    expect(Cart.payable).toBe(300);
    expect(summaryComputes).toBe(1);

    // Passing unbound method reference `const inc = Cart.add; inc(1)` preserves `this` and batches!
    const unboundAdd = Cart.add;
    unboundAdd(1);
    expect(Cart.qty).toBe(3);
    expect(Cart.payable).toBe(450);
    expect(summaryComputes).toBe(2);

    // `.create()` isolates independent instances with the same getters & methods
    const copy = Cart.create({ qty: 1, vip: true });
    expect(copy.payable).toBe(125);
    expect(Cart.payable).toBe(450);

    copy.dispose();
    Cart.dispose();
  });

  it('persists and hydrates writable Signal fields automatically via .persist()', () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as Record<string, unknown>).localStorage;
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };

    try {
      store.set('kanso-test-prefs', JSON.stringify({ count: 42, transient: 'ignored' }));

      const Prefs = model({
        count: 0,
        transient: 'fresh',
        get doubled() {
          return this.count * 2;
        },
        inc() {
          this.count++;
        },
      }).persist('kanso-test-prefs', { pick: ['count'] });

      // Hydrated `count` from storage while respecting `pick` filter!
      expect(Prefs.count).toBe(42);
      expect(Prefs.transient).toBe('fresh');
      expect(Prefs.doubled).toBe(84);

      Prefs.inc();
      flushSync();
      expect(JSON.parse(store.get('kanso-test-prefs')!)).toEqual({ count: 43 });
      Prefs.dispose();
    } finally {
      (globalThis as Record<string, unknown>).localStorage = prevStorage;
    }
  });

  it('supports Pythonic deep in-place mutations (array.push / nested item.done = true) and conversational .validate()', () => {
    const Workspace = model({
      profile: { name: 'Jasper', team: 'Core' },
      tasks: [{ id: 1, title: 'Ship P0', done: false }],

      get doneCount(): number {
        return this.tasks.filter((t) => t.done).length;
      },

      addTask(title: string) {
        // Direct Pythonic in-place `.push()` without immutable spread!
        this.tasks.push({ id: this.tasks.length + 1, title, done: false });
      },

      toggleFirst() {
        // Direct nested property write without `.map()`!
        this.tasks[0].done = !this.tasks[0].done;
      },
    });

    const seenProfile: string[] = [];
    const seenDone: number[] = [];

    createRoot((dispose) => {
      createEffect(() => seenProfile.push(Workspace.profile.name));
      createEffect(() => seenDone.push(Workspace.doneCount));

      expect(seenProfile).toEqual(['Jasper']);
      expect(seenDone).toEqual([0]);

      Workspace.profile.name = 'Lin';
      flushSync();
      expect(seenProfile).toEqual(['Jasper', 'Lin']);
      expect(seenDone).toEqual([0]); // unrelated effect did NOT re-run!

      Workspace.addTask('Ship P1');
      expect(Workspace.tasks.length).toBe(2);

      Workspace.toggleFirst();
      flushSync();
      expect(Workspace.doneCount).toBe(1);
      expect(seenDone).toEqual([0, 1]);

      dispose();
      Workspace.dispose();
    });

    // Conversational Form Validation `.validate({...})`
    const Signup = model({
      email: '',
      age: 16,
    }).validate({
      email: (v) => (!v.includes('@') ? '邮箱格式不正确' : ''),
      age: (v) => (v < 18 ? '需年满 18 周岁' : ''),
    });

    expect(Signup.isValid).toBe(false);
    // Untouched field returns '' via `errorOf` so forms don't flash red before interaction
    expect(Signup.errorOf('email')).toBe('');
    expect(Signup.errors.email).toBe('邮箱格式不正确');

    // `touch()` marks all fields touched and returns `false` when invalid
    expect(Signup.touch()).toBe(false);
    expect(Signup.errorOf('email')).toBe('邮箱格式不正确');
    expect(Signup.errorOf('age')).toBe('需年满 18 周岁');

    Signup.email = 'dev@kanso.dev';
    Signup.age = 22;
    expect(Signup.isValid).toBe(true);
    expect(Signup.errorOf('email')).toBe('');
    expect(Signup.touch()).toBe(true);
    Signup.dispose();
  });
});
