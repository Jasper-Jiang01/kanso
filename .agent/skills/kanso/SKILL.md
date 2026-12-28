---
name: kanso
description: Author, refactor, and test Kanso zero-JSX compile-first TypeScript frontend applications, embedded Web Component widgets, and Edge SSR islands without React/Vue anti-patterns.
---

# Kanso Development Skill

Use this skill whenever writing or modifying frontend code built on **Kanso** (`@kanso/core`, `@kanso/router`, `@kanso/ssr`, `@kanso/devtools`, `@kanso/vite-plugin`).

## Mandatory Checks Before Writing Code (Pythonic "说话式" Style First!)

Write Kanso code that reads like **spoken natural language (Pythonic Zen: flat, self-explanatory, minimal punctuation)**:

1. **File extension is `.ts` (never `.tsx` or `.jsx`)**: Kanso uses pure TypeScript spatial primitives compiled at build time by `@kanso/compiler` (Oxc) into native `<template>` clones and atomic CSS.
2. **Flat Pythonic `model({...})` Definitions**:
   - Prefer native `get` derived properties and direct methods inside a single flat `model({ ... })` object over nested `.derived().actions()` callbacks:
     ```ts
     export const Cart = model({
       qty: 1,
       get subtotal() { return this.qty * 99; },
       get payable(): number { return Math.max(0, this.subtotal - 20); },
       add() { this.qty++; },
     });
     ```
   - Native `get` properties compile to lazy cached Push-Pull `createDerived` signals (and can reference each other in any order); native methods auto-bind `this` and auto-batch signal writes (so `.click(m.add)` works directly!). Chain `.resource('feed', ...)` when async `AbortSignal` fetching is needed.
3. **Conversational View Primitives & Modifiers ("说话式" UI)**:
   - **Conditionals & Loops**: Prefer `When(m.vip, Badge('VIP'))` / `When(m.items.length > 0, ListBody, EmptyBody)` over verbose `Match(..., { then: () => ... })`, and `For(m.items, item => Row(Text(item.title)))` (or `For(m.items, 'key', item => ...)`) over 3-arg `List`. Reserve `Match(m.resource, { loading, error, ready })` for 3-state async resources.
   - **Conversational Words over CSS Jargon**: Prefer `.between()`, `.middle()`, `Spacer()`, `.card()`, `.panel()`, `.pill()`, `.muted()`, `.primary()`, `.secondary()`, `.ghost()`, `.danger()`, `.success()`, `.strike()`, `.underline()`, `.click(fn)` over verbose option bags or token strings.
   - **Zero Boilerplate Wrappers**: Pass variadic children directly (`Row({ gap: 8 }, A, B)`), write reactive expressions directly (`Text(m.subtotal)`, `item.title`), and use `.css({ ... })` for arbitrary one-off CSS properties instead of manual `<style>` tags.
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
