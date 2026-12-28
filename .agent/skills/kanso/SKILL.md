---
name: kanso
description: Author, refactor, and test Kanso zero-JSX compile-first TypeScript frontend applications, embedded Web Component widgets, and Edge SSR islands without React/Vue anti-patterns.
---

# Kanso Development Skill

Use this skill whenever writing or modifying frontend code built on **Kanso** (`@kanso/core`, `@kanso/router`, `@kanso/ssr`, `@kanso/devtools`, `@kanso/vite-plugin`).

## Mandatory Checks Before Writing Code

1. **File extension is `.ts` (never `.tsx` or `.jsx`)**: Kanso uses pure TypeScript spatial builder chains compiled at build time by `@kanso/compiler` (Oxc) into native `<template>` clones and atomic CSS.
2. **Ergonomic Auto-Reactive Slots & Variadic Containers**:
   - In Vite AOT mode (`@kanso/compiler`), dynamic slots automatically wrap non-literal expressions into $O(1)$ Signal getters: `Text(m.count)`, ``Badge(`Total: ${m.qty}`)``, `.bg(m.active ? '#ff5000' : 'transparent')`, `.value(m.text)`, `.disabled(m.busy)`, `Match(m.count > 0, { then, else })`, `List(m.items, ...)`, `Dialog({ open: m.open, ... })`. (Explicit `() => ...` is only needed in uncompiled pure-runtime mode).
   - Containers (`Column`, `Row`, `Stack`, `Grid`, `Box`, `Form`) accept variadic children directly (`Row({ gap: 8, align: 'center' }, Text('A'), Badge('B'))` or `Row(child1, child2)`) as well as `.children(...)`.
   - For arbitrary CSS properties not covered by semantic modifiers (e.g. `position: 'fixed'`, `transform`, `textDecoration: 'line-through'`, `--custom-var`), use `.css({ ... })` instead of injecting manual `<style>` tags.
3. **Unified `List` / `VirtualList` Item Property Reads**:
   - Inside `List(items, keyFn, (item, idx) => ...)` and `VirtualList({ ..., renderItem: (item, idx) => ... })`, `item` is a `ReactiveItem<T>` callable Proxy — read `item.name` directly (matching `m.count`), while `item()` and `idx()` remain supported.
4. **Detached `model()` Architecture**:
   - Keep business state, derived computations, async `.resource()` fetchers, and `.actions()` in `src/models/*.ts`.
   - Keep pure stateless `view(Model, (m) => ...)` projections in `src/views/*.ts` (this guarantees 100% state-preserving HMR).
   - For component-scoped state or dependency sharing, use `ModelBlueprint.create()` and `createToken` / `provide` / `inject` (never invent `<Provider>` wrapper elements).

## Standard Project Layout

```text
src/
├── models/
│   └── app.model.ts     # Detached model() definitions (DOM-free, unit-testable in Node)
├── views/
│   └── app.view.ts      # Pure TS view() projections (Column, Row, Grid, Match, List...)
└── main.ts              # mount(AppView, root) or defineElement('my-widget', WidgetView)
```

## Verification Workflow

1. Write headless unit tests for `src/models/*.ts` first using `.create()` and `.dispose()`.
2. Run `pnpm typecheck` (`tsc --noEmit`) — Kanso views are 100% strictly typed standard TypeScript.
3. Run `pnpm build` — confirm `@kanso/vite-plugin` emits zero unwrapped-read warnings.
