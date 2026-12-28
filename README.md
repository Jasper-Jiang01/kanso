**English** | [简体中文](./README.zh-CN.md)

# Kanso (简素) v0.5

**Zero-JSX, Zero-HTML-Template, AI-Native & Compile-First Frontend Architecture.**

Kanso is a differentiated frontend architecture that steps completely outside the 30-year markup-and-VDOM paradigm shared by React, Vue, and Angular:

1. **Pure TypeScript Declarative Spatial Primitives** — Express structure, layout, forms, variadic containers (`Row({ gap: 8 }, child1, child2)`), auto-reactive AOT slots (`Text(m.count)` without manual `() =>`), direct list item reads (`item.title`), pseudo-states (`.hover()`, `.focus()`), responsive breakpoints (`.sm()`, `.md()`, `.lg()`), universal typed `.css({...})` atomic evaporation, native overlays (`Dialog`, `Popover`, `Portal`), exit animations (`onExit`, `withViewTransition`), and 100k-row virtualized lists (`VirtualList`) as standard `.ts` code. Zero JSX, zero HTML templates, 100% native TypeScript IDE support with no custom LSP.
2. **Detached State-Graph Model (`model`) & Zero-Provider Lexical Scopes** — State, lazy memoized derivations (`.derived()`), `AbortSignal`-managed async resources (`.resource()`), and batched transitions (`.actions()`) live outside the UI tree. Share scoped models across subtrees via `createToken / provide / inject` on the `Owner` tree (zero `<Provider>` wrapper tags), unlocking **state-preserving HMR** and **atomic Time-Travel rollback (`@kanso/devtools`)**.
3. **Oxc AOT Static Lowering & Non-Destructive In-Place SSR** — Rust-native `oxc-parser` evaporates static builder trees at build time into native `<template>` clones (`_tpl`) and deduplicated atomic CSS, binding only dynamic slots in $O(1)$. `@kanso/ssr` delivers zero-dependency streaming SSR, `AsyncLocalStorage`-isolated concurrent `renderSSRAsync`, and **in-place DOM hydration** (`Island` / `hydrateIslands`) that preserves element identity, focus, and first-interaction events.

See [ARCHITECTURE.md](./ARCHITECTURE.md), [.agent/rules/kanso-architecture.md](./.agent/rules/kanso-architecture.md), and [llms.txt](./llms.txt).

## Packages & Verified Bundle Sizes (`pnpm size`)

| Package / Entry | Responsibility | Gzip | Brotli |
| :--- | :--- | ---: | ---: |
| `@kanso/core/runtime` | AOT target core runtime (Push-Pull Signal, multi-node LIS `List`, CJK IME guard, hydration cursor) | **2.99 KB** | **2.75 KB** |
| `@kanso/core/model` | DOM-free detached State Graph & `AbortSignal` async resource primitive | **1.64 KB** | **1.50 KB** |
| `@kanso/core/virtual` | 100k-row modulo-pooled virtual scroller `VirtualList` | **0.97 KB** | **0.86 KB** |
| `@kanso/router` | Type-safe signal router (dynamic params, query, `lazy` code-split, `preload`, View Transitions) | **1.90 KB** | **1.70 KB** |
| `@kanso/devtools` | Live State-Graph monitor HUD + multi-snapshot Time-Travel rollback | **1.96 KB** | **1.66 KB** |
| `@kanso/testing` | Headless `testModel` harness & zero-`act()` `mountTest` spatial view harness | **~1.4 KB** | **~1.2 KB** |
| `@kanso/ssr` | Zero-dep server renderer, concurrent `renderSSRAsync`, `ReadableStream` & in-place `Island` hydration | **4.15 KB** | **3.74 KB** |
| `@kanso/compiler` | `oxc-parser` static lowering compiler, SourceMaps, reactivity lint diagnostics & atomic CSS | Build-time | Build-time |
| `@kanso/vite-plugin` | Vite plugin (incremental atomic CSS, model & view state-preserving HMR, build telemetry) | Build-time | Build-time |
| `create-kanso` | Official project scaffolder (`spa`, `< 3 KB` Web Component `widget`, and edge `ssr` templates) | CLI | CLI |

## Benchmarks (`pnpm bench`, Node v26)

| Benchmark | Throughput / Latency | Notes |
| :--- | :--- | :--- |
| **Diamond Signal Propagation (100,000 sync flushes)** | **1,875,000+ ops/sec** (~0.53 µs/op) | Glitch-free single convergence on `A -> B, C -> D` |
| **AOT `<template>` 1,000-Row Initial Mount** | **~14.7 ms** | Template cloning + 2,000 reactive text slot bindings |
| **Single-Row $O(1)$ Patch (inside 1,000-row list)** | **~71.7 µs / update** | Bypasses list diffing; mutates target `Text.data` directly |
| **1,000-Row LIS Full Reverse** | **~3.6 ms** | 100% DOM node reuse, zero element recreation |
| **100,000-Row `VirtualList` Initial Mount** | **~2.2 ms** | Mounts only 14 pooled DOM slots for 100,000 items |
| **100,000-Row `VirtualList` Deep Scroll Sweep** | **~86.5 µs / frame** | ~1% of a 120Hz frame budget (8.3 ms) |
| **`@kanso/ssr` `renderToString` Throughput** | **89,000+ pages/sec** (~11 µs/page) | Zero `jsdom` / `happy-dom` server dependency |
| **1,000-Cell Live Ticker (5% delta: VDOM vs Kanso)** | **84.7 µs vs 422.1 µs (5.0× faster)** | $O(\Delta)$ constant update cost independent of tree size |

## AI-Native Tooling & Project Scaffolding

* **Zero-Hallucination AI Guardrails**: Ships with [llms.txt](./llms.txt), [.agent/rules/kanso-architecture.md](./.agent/rules/kanso-architecture.md), and [.agent/skills/kanso/SKILL.md](./.agent/skills/kanso/SKILL.md) so AI Coding Agents generate idiomatic pure-TS Kanso code and DOM-free model tests on the first pass.
* **Scaffold a New Project**:
  ```bash
  npx create-kanso my-app --template spa       # Multi-route SPA + DevTools
  npx create-kanso my-widget --template widget # < 3KB Web Component widget (embeddable in React/Vue)
  npx create-kanso my-edge --template ssr      # Streaming Edge SSR + in-place hydrated Islands
  ```

## Quick Start

```bash
pnpm install
pnpm dev        # Launch interactive workbench (includes #/arena VDOM vs Kanso Arena, 100k VirtualList & DevTools)
pnpm --filter @kanso/taobao dev    # Launch Taobao PC Storefront showcase (B2C e-commerce · 100% pure TS, zero CSS files)
pnpm --filter @kanso/flowboard dev # Launch FlowBoard SaaS Workspace (B2B multi-route · Kanban DnD · inline edit · ⌘K · localStorage persist)
pnpm test       # Run all unit, router, SSR, HMR, testing-harness & scaffolder suites
pnpm typecheck  # Strict TypeScript typecheck across all workspace packages
pnpm size       # Enforce production gzip/brotli runtime budgets
pnpm bench      # Run reproducible architecture benchmark suite
pnpm build      # Build all package dist artifacts and demo production bundle
```

## License

[MIT](./LICENSE)
