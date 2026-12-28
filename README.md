**English** | [简体中文](./README.zh-CN.md)

# Kanso (简素)

**Zero-JSX, Zero-HTML-Template, Compile-First Frontend Architecture.**

Kanso is an experimental frontend architecture that steps outside the shared paradigm of React, Vue, and Angular, built around three core ideas:

1. **Pure TypeScript Declarative Layout Primitives** — Replace JSX and HTML templates with standard `.ts` builder chains (`Column`, `Row`, `Stack`, `Grid`, `Box`, `Text`, `Button`, `Input`, `Badge`, `Image`, `Divider`) and fluent modifiers (`.gap()`, `.pad()`, `.surface()`, `.tone()`, `.onPress()`). Native TypeScript tooling works out of the box with no custom file extensions or LSP.
2. **Detached State-Graph Model (`model`)** — Business state, lazy memoized derivations (`.derived()`), first-class async resources with automatic `AbortSignal` cancellation (`.resource()`), and batched transitions (`.actions()`) live entirely outside the UI tree. Views run once and act as pure projections.
3. **AOT Static Lowering ("Abstraction Evaporation")** — `@kanso/compiler` parses pure TypeScript ASTs with Rust-native `oxc-parser`, evaporating static layout trees into native `<template>` cloning calls (`_tpl`) and deduplicated atomic CSS while wiring only dynamic slots to `O(1)` fine-grained Signal bindings.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full design overview.

## Example

```ts
import { model, view, Column, Row, Text, Button, Match } from '@kanso/core';

// 1. Detached State Graph — DOM-free, directly testable, no props drilling
const ProfileModel = model({ userId: 1 })
  .derived((s) => ({
    title: () => `User #${s.userId}`,
  }))
  .resource('user', (s) => s.userId, (id, { signal }) =>
    fetch(`/api/users/${id}`, { signal }).then((r) => r.json())
  )
  .actions((s) => ({
    next: () => {
      s.userId++;
    },
  }));

// 2. Pure Projection View — zero JSX, zero HTML templates, runs strictly once
export const ProfileView = view(ProfileModel, (m) =>
  Column({ gap: 12, pad: 20 })
    .surface('card')
    .children(
      Text(() => m.title).heading(2),
      Match(m.user, {
        loading: () => Text('Loading...').tone('muted'),
        error: (e) => Text(e.message).tone('danger'),
        ready: (u) =>
          Row({ gap: 10, align: 'center' }).children(
            Text(u.name).bold(),
            Text(u.role).tone('muted')
          ),
      }),
      Button('Next').variant('primary').onPress(m.next)
    )
);
```

## Packages

| Package | Role |
| :--- | :--- |
| `@kanso/core` | Push-Pull glitch-free Signal kernel, `model`, `Match`, `List` (LIS reconciliation), `defineElement`, and uncompiled fallback primitives |
| `@kanso/core/runtime` | Minimal compiled-output runtime targeted by AOT builds (**< 3 KB gzipped**) |
| `@kanso/core/model` | DOM-free detached State Graph and async `Resource` with `AbortSignal` |
| `@kanso/compiler` | `oxc-parser` AOT static lowering compiler and deduplicated atomic CSS generator |
| `@kanso/vite-plugin` | Vite integration injecting `virtual:kanso.css` and `virtual:kanso-stats` |
| `@kanso/demo` | Interactive pure-TS workbench demo (zero JSX, zero hand-written CSS files) |

## Bundle Size

| Entry | Raw | Gzip | Brotli |
| :--- | ---: | ---: | ---: |
| `@kanso/core/runtime` | 5,694 B | **2,639 B (2.58 KB)** | **2,408 B (2.35 KB)** |
| `@kanso/core/model` | 3,208 B | 1,526 B (1.49 KB) | 1,398 B (1.37 KB) |
| `@kanso/core` (full, with fallback primitives) | 16,673 B | 5,957 B (5.82 KB) | 5,368 B (5.24 KB) |

## Quick Start

```bash
pnpm install
pnpm dev       # Start the interactive Kanso workbench
pnpm test      # Run unit & compiled-equivalence tests (Vitest + happy-dom)
pnpm typecheck # Strict TypeScript type checking
pnpm size      # Measure raw / gzip / brotli runtime sizes
pnpm build     # Build all packages and the demo app
```
