import { describe, expect, it } from 'vitest';
import { flushSync, model } from '@kanso/core';
import { createDevtools, mountDevtools } from '../src/index';

describe('@kanso/devtools Live Inspector, Time-Travel Snapshots & HUD', () => {
  it('inspects state/derived values and performs atomic time-travel snapshot rollback', () => {
    const App = model({ count: 1, tag: 'v1' })
      .derived((s) => ({
        tenX: () => s.count * 10,
      }))
      .actions((s) => ({
        bump: () => {
          s.count++;
          s.tag = `v${s.count}`;
        },
      }));

    const dt = createDevtools({ models: { app: App } });
    expect(dt.inspect().app).toEqual({
      state: { count: 1, tag: 'v1' },
      derived: { tenX: 10 },
    });

    const snap1 = dt.takeSnapshot('Initial');
    App.bump();
    App.bump();
    expect(App.count).toBe(3);
    expect(App.tenX).toBe(30);

    // Time-travel rollback back to snap1!
    expect(dt.restoreSnapshot(snap1.id)).toBe(true);
    expect(App.count).toBe(1);
    expect(App.tag).toBe('v1');
    expect(App.tenX).toBe(10);

    App.dispose();
  });

  it('mounts and toggles the floating DevTools HUD cleanly', () => {
    const M = model({ n: 5 });
    const container = document.createElement('div');
    const { controller, dispose } = mountDevtools({
      models: { m: M },
      container,
      initiallyOpen: true,
    });

    expect(container.textContent).toContain('状态图监控');
    expect(container.textContent).toContain('"n": 5');

    controller.takeSnapshot('S1');
    flushSync();
    expect(container.textContent).toContain('S1');

    // Visual Source Inspector (`Alt+Click` on a `[data-k-loc]` node)
    const appBox = document.createElement('section');
    appBox.setAttribute('data-k-loc', 'src/views/board.ts:48');
    const childBtn = document.createElement('button');
    childBtn.textContent = '新建任务';
    appBox.appendChild(childBtn);
    document.body.appendChild(appBox);

    childBtn.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, altKey: true })
    );
    flushSync();

    expect(controller.lastInspected()).toEqual({
      tag: 'button',
      sourceLoc: 'src/views/board.ts:48',
      classes: '',
      textPreview: '新建任务',
    });
    expect(container.textContent).toContain('src/views/board.ts:48');

    appBox.remove();
    dispose();
    M.dispose();
  });
});
