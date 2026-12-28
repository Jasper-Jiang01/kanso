import { describe, expect, it, vi } from 'vitest';
import {
  Badge,
  Button,
  Column,
  List,
  Match,
  Text,
  _text,
  _tpl,
  _walk,
  createSignal,
  defineElement,
  flushSync,
  mount,
  onCleanup,
} from '../src/index';

describe('DOM Runtime, Primitives, Match, List (LIS), and Web Components', () => {
  it('renders uncompiled primitives with reactive text and events', () => {
    const count = createSignal(0);
    const root = document.createElement('div');
    const dispose = mount(
      () =>
        Column({ gap: 8 }).children(
          Text(() => `Count: ${count()}`).bold(),
          Button('Inc').onPress(() => count.set((n) => n + 1))
        ),
      root
    );

    expect(root.querySelector('p')?.textContent).toBe('Count: 0');
    root.querySelector('button')?.click();
    flushSync();
    expect(root.querySelector('p')?.textContent).toBe('Count: 1');
    dispose();
  });

  it('supports _tpl / _walk / _text compiled runtime helpers', () => {
    const name = createSignal('Kanso');
    const tpl = _tpl('<div><span class="label"> </span></div>');
    const root = document.createElement('div');

    const dispose = mount(() => {
      const el = tpl();
      _text(_walk(el, [0, 0]) as Text, name);
      return el;
    }, root);

    expect(root.querySelector('.label')?.textContent).toBe('Kanso');
    name.set('Oxc');
    flushSync();
    expect(root.querySelector('.label')?.textContent).toBe('Oxc');
    dispose();
  });

  it('disposes previous Match branch owner when switching branches', () => {
    const open = createSignal(true);
    const disposed = vi.fn();
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Match(open, {
          then: () => {
            onCleanup(() => disposed('then'));
            return Text('Open');
          },
          else: () => Text('Closed'),
        }),
      root
    );

    expect(root.textContent).toBe('Open');
    open.set(false);
    flushSync();
    expect(root.textContent).toBe('Closed');
    expect(disposed).toHaveBeenCalledWith('then');
    dispose();
  });

  it('reuses DOM nodes with LIS and patches single-row cells in O(1)', () => {
    const items = createSignal([
      { id: 1, label: 'A', hits: 0 },
      { id: 2, label: 'B', hits: 0 },
      { id: 3, label: 'C', hits: 0 },
    ]);
    let renderCalls = 0;
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Column().children(
          List(
            items,
            (item) => item.id,
            (item) => {
              renderCalls++;
              return Badge(() => `${item().label}:${item().hits}`);
            }
          )
        ),
      root
    );

    const getBadges = () => Array.from(root.querySelectorAll('span'));
    const initialBadges = getBadges();
    expect(initialBadges.map((b) => b.textContent)).toEqual(['A:0', 'B:0', 'C:0']);
    expect(renderCalls).toBe(3);

    // Mutate only row 2 — zero new renderCalls, exact same DOM node instances
    items.set([
      { id: 1, label: 'A', hits: 0 },
      { id: 2, label: 'B', hits: 5 },
      { id: 3, label: 'C', hits: 0 },
    ]);
    flushSync();
    expect(renderCalls).toBe(3);
    expect(getBadges().map((b) => b.textContent)).toEqual(['A:0', 'B:5', 'C:0']);
    expect(getBadges()[1]).toBe(initialBadges[1]);

    // Reorder [3, 1, 2] — reuses exact same DOM nodes!
    items.set([
      { id: 3, label: 'C', hits: 0 },
      { id: 1, label: 'A', hits: 0 },
      { id: 2, label: 'B', hits: 5 },
    ]);
    flushSync();
    expect(renderCalls).toBe(3);
    const reordered = getBadges();
    expect(reordered[0]).toBe(initialBadges[2]);
    expect(reordered[1]).toBe(initialBadges[0]);
    expect(reordered[2]).toBe(initialBadges[1]);
    dispose();
  });

  it('exports a Kanso view as a standard Web Component via defineElement', () => {
    const val = createSignal('hello');
    let reads = 0;
    defineElement('test-kanso-el', () =>
      Text(() => {
        reads++;
        return val();
      })
    );

    const el = document.createElement('test-kanso-el');
    document.body.appendChild(el);
    expect(el.textContent).toBe('hello');
    expect(reads).toBe(1);

    val.set('world');
    flushSync();
    expect(el.textContent).toBe('world');
    expect(reads).toBe(2);

    el.remove();
    expect(el.textContent).toBe(''); // cleaned up on disconnectedCallback
    val.set('after-remove');
    flushSync();
    expect(reads).toBe(2); // reactive effect disposed on disconnectedCallback
  });
});
