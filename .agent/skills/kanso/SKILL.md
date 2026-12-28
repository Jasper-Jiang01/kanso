---
name: kanso
description: Author, refactor, and test Kanso zero-JSX compile-first TypeScript frontend applications, embedded Web Component widgets, and Edge SSR islands without React/Vue anti-patterns.
---

# Kanso Development Skill

Use this skill whenever writing or modifying frontend code built on **Kanso** (`@kanso/core`, `@kanso/router`, `@kanso/ssr`, `@kanso/devtools`, `@kanso/vite-plugin`).

## Mandatory Checks Before Writing Code

1. **File extension is `.ts` (never `.tsx` or `.jsx`)**: Kanso uses pure TypeScript spatial builder chains compiled at build time by `@kanso/compiler` (Oxc) into native `<template>` clones and atomic CSS.
2. **Reactive Getter Discipline**:
   - Wrong: `Text(m.count)` or `Input().value(m.text)` (evaluates once; triggers compiler warning).
   - Correct: `Text(() => m.count)` and `Input().value(() => m.text)`.
3. **List Item Accessors are Signals**:
   - Inside `List(itemsFn, keyFn, (item, idx) => ...)` and `VirtualList({ ..., renderItem: (item, idx) => ... })`, both `item` and `idx` are Signal functions (`item().name`, `idx() + 1`), enabling $O(1)$ single-cell patching without re-diffing the list.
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
