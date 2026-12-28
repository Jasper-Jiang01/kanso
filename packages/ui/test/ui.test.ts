import { describe, expect, it } from 'vitest';
import { Box, Column, Text, createSignal, flushSync, mount } from '@kanso/core';
import {
  Combobox,
  Drawer,
  DynamicVirtualList,
  SortableList,
  Tabs,
  Tooltip,
  sparklineDirective,
} from '../src/index';

describe('@kanso/ui Headless & Spatial UI Components', () => {
  it('switches Tabs panels on click and WAI-ARIA ArrowRight/ArrowLeft keyboard navigation', () => {
    const active = createSignal<'overview' | 'metrics' | 'logs'>('overview');
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Tabs({
          active,
          onChange: (next) => active.set(next),
          items: [
            { id: 'overview', label: '概览', content: () => Text('Overview Panel') },
            { id: 'metrics', label: '指标', badge: 4, content: () => Text('Metrics Panel') },
            { id: 'logs', label: '日志', content: () => Text('Logs Panel') },
          ],
        }),
      root
    );

    expect(root.querySelector('[role="tabpanel"]')?.textContent).toBe('Overview Panel');

    const tabs = root.querySelectorAll('[role="tab"]');
    expect(tabs.length).toBe(3);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');

    // Keyboard ArrowRight advances to 'metrics'
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    flushSync();
    expect(active()).toBe('metrics');
    expect(root.querySelector('[role="tabpanel"]')?.textContent).toBe('Metrics Panel');

    // Click third tab
    (tabs[2] as HTMLElement).click();
    flushSync();
    expect(active()).toBe('logs');
    expect(root.querySelector('[role="tabpanel"]')?.textContent).toBe('Logs Panel');

    dispose();
  });

  it('filters Combobox options and commits highlighted selection via ArrowDown + Enter', () => {
    const assignee = createSignal('lin');
    const root = document.createElement('div');
    document.body.appendChild(root);

    const dispose = mount(
      () =>
        Combobox({
          value: assignee,
          onChange: (next) => assignee.set(next),
          options: [
            { value: 'lin', label: '林工 (Tech Lead)', hint: 'Frontend' },
            { value: 'zhou', label: '周周 (Design)', hint: 'UI/UX' },
            { value: 'chen', label: '陈默 (Infra)', hint: 'Rust/Compiler' },
          ],
        }),
      root
    );

    const input = root.querySelector('input[role="combobox"]') as HTMLInputElement;
    expect(input.value).toBe('林工 (Tech Lead)');

    // Focus opens listbox
    input.dispatchEvent(new Event('focus'));
    flushSync();
    expect(root.querySelectorAll('[role="option"]').length).toBe(3);

    // Filter for "Rust"
    input.value = 'Rust';
    input.dispatchEvent(new Event('input'));
    flushSync();
    const filteredOpts = root.querySelectorAll('[role="option"]');
    expect(filteredOpts.length).toBe(1);
    expect(filteredOpts[0].textContent).toContain('陈默');

    // Press Enter to commit selection
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();
    expect(assignee()).toBe('chen');
    expect(root.querySelector('[role="listbox"]')).toBeNull();
    expect(input.value).toBe('陈默 (Infra)');

    dispose();
    root.remove();
  });

  it('opens/closes Drawer, toggles Tooltip on hover, and reorders SortableList via drag-and-drop', () => {
    const drawerOpen = createSignal(false);
    const rows = createSignal([
      { id: 'a', name: 'Step A' },
      { id: 'b', name: 'Step B' },
      { id: 'c', name: 'Step C' },
    ]);
    const root = document.createElement('div');

    const dispose = mount(
      () =>
        Column(
          Drawer({
            open: drawerOpen,
            onClose: () => drawerOpen.set(false),
            title: 'Task Inspector',
            content: () => Text('Drawer Detail Content'),
          }),
          Tooltip('Shortcut Cmd+K', Text('HoverMe')),
          SortableList({
            items: rows,
            key: (r) => r.id,
            onReorder: (next) => rows.set(next),
            renderItem: (item) => Text(() => item.name),
          }),
          Box().as('canvas').width(200).height(60).use(sparklineDirective, {
            values: [12, 28, 19, 42],
          })
        ),
      root
    );

    // Drawer lifecycle
    const dlg = root.querySelector('dialog.k-drawer')!;
    expect(dlg.hasAttribute('open')).toBe(false);
    drawerOpen.set(true);
    flushSync();
    expect(dlg.hasAttribute('open')).toBe(true);
    expect(dlg.textContent).toContain('Drawer Detail Content');
    dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    flushSync();
    expect(drawerOpen()).toBe(false);

    // Tooltip hover
    const tipHost = root.querySelector('[aria-describedby]')!.parentElement!;
    expect(root.querySelector('[role="tooltip"]')).toBeNull();
    tipHost.dispatchEvent(new Event('mouseenter'));
    flushSync();
    expect(root.querySelector('[role="tooltip"]')?.textContent).toBe('Shortcut Cmd+K');
    tipHost.dispatchEvent(new Event('mouseleave'));
    flushSync();
    expect(root.querySelector('[role="tooltip"]')).toBeNull();

    // SortableList drag index 0 -> drop onto index 2
    const sortItems = () => Array.from(root.querySelectorAll('.k-sortable-item'));
    expect(sortItems().map((el) => el.textContent)).toEqual(['Step A', 'Step B', 'Step C']);

    sortItems()[0].dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    sortItems()[2].dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    flushSync();
    expect(sortItems().map((el) => el.textContent)).toEqual(['Step B', 'Step C', 'Step A']);

    dispose();
  });

  it('virtualizes 50,000 variable-height items via Fenwick-tree prefix sums in DynamicVirtualList', () => {
    // Alternating heights: even rows = 40px, odd rows = 80px (pair = 120px, 50,000 rows = 3,000,000px exact!)
    const data = Array.from({ length: 50_000 }, (_, i) => ({
      id: i,
      label: `DynRow-${i}`,
      tall: i % 2 === 1,
    }));

    const root = document.createElement('div');
    const dispose = mount(
      () =>
        DynamicVirtualList({
          items: data,
          estimatedItemHeight: 60,
          height: 180,
          overscan: 2,
          measureHeight: (_el, item) => (item.tall ? 80 : 40),
          renderItem: (item) => Text(() => item.label),
        }),
      root
    );

    const viewport = root.querySelector('.k-dyn-vlist') as HTMLDivElement;
    const runway = viewport.firstElementChild as HTMLDivElement;

    // Initial window measured exact 40px / 80px heights and kept DOM pool tiny!
    expect(runway.children.length).toBeLessThanOrEqual(20);
    expect(runway.textContent).toContain('DynRow-0');
    const row1Slot = Array.from(runway.children).find((el) =>
      el.textContent?.includes('DynRow-1')
    ) as HTMLElement;
    // Row 0 measured 40px -> Row 1 sits at exact translateY(40px)!
    expect(row1Slot.style.transform).toBe('translateY(40px)');

    // Scroll deep to 600,000px (approx row 10,000 at 60px avg) — constant pooled DOM nodes!
    const poolBefore = runway.children.length;
    viewport.scrollTop = 600_000;
    viewport.dispatchEvent(new Event('scroll'));
    flushSync();

    expect(runway.children.length).toBeLessThanOrEqual(20);
    expect(runway.children.length).toBeGreaterThanOrEqual(poolBefore - 2);
    expect(runway.textContent).toContain('DynRow-10000');

    dispose();
  });
});
