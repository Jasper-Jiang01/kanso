# Kanso (简素) Architecture Whitepaper (v0.5)

> **Thesis**: What if a frontend framework treated UI not as *1990s hypertext markup patched at runtime by a Virtual DOM*, nor as *state trapped inside re-executing view functions*, but as **conversational pure TypeScript compiled Ahead-of-Time (AOT) into native browser `<template>` clones wired directly to a detached Push-Pull Signal State Graph**?

---

## 1. First-Principles Critique of the Legacy Frontend Paradigm

Mainstream frameworks (React, Vue, Angular) differ in surface syntax yet share three foundational architectural bottlenecks:

| Legacy Bottleneck | Consequence in Real Engineering | Kanso's Architectural Answer |
| :--- | :--- | :--- |
| **1. Hypertext Markup DSLs** (JSX / SFC HTML Templates + separate CSS files) | Closing-tag noise, context-switching across `.tsx` & `.css`, custom parsers, heavy IDE Language Servers (LSPs). | **100% Standard `.ts` Conversational Spatial Primitives** (`Column`, `Row`, `When`, `For`, `.between()`, `.card()`, `.strike()`). Native `tsc` works out of the box with zero custom LSP. |
| **2. UI-Coupled Component State** (`useState` / `useEffect` inside re-running render functions) | Stale closures, dependency-array footguns, cascading re-renders, `<Context.Provider>` wrapper pyramids, untestable UI-locked logic. | **Detached Flat State-Graph (`model`) + Run-Once Views**: State, `get` derived signals, `AbortSignal` resources, and batched methods live outside DOM; views run **once** to wire signals to DOM slots. |
| **3. Runtime Virtual DOM & Synthetic Events** | 40 KB+ baseline JS payload, $O(N)$ tree allocation & diffing on 5% data ticks, GC pressure on mobile devices. | **Rust `oxc-parser` AOT Static Evaporation**: Static trees compile to C++ `<template>.cloneNode(true)` + deduplicated atomic CSS; updates run in **$O(\Delta)$** inside a **`2.98 KB` gzip** runtime. |

---

## 2. The Four Pillars of Kanso

### Pillar I — Pythonic Conversational Spatial DSL (`@kanso/core` + `@kanso/compiler`)

Inspired by *The Zen of Python* (*"Flat is better than nested"*, *"Readability counts"*) and SwiftUI's modifier composition:
- **Spatial Primitives**: `Column`, `Row`, `Stack`, `Grid`, `Box`, `Spacer`, `Divider`, `Form`, `Text`, `Badge`, `Button`, `Input`, `Textarea`, `Select`, `Option`, `Checkbox`, `Label`, `Image`.
- **Conversational Flow & Modifiers**:
  - `When(condition, thenView, elseView?)` evaporates at compile time directly into `_Match(() => Boolean(condition), { then: () => ..., else: () => ... })`.
  - `For(items, (item) => ...)` auto-keys by `id` / `key` (or accepts an explicit key property `For(items, 'slug', ...)`) and wraps each row's `Signal<T>` in a lightweight `ReactiveItem<T>` callable Proxy — allowing natural `item.title` reads without `item()` parentheses while preserving $O(1)$ per-row cell updates.
  - Conversational words (`.between()`, `.middle()`, `.card()`, `.panel()`, `.pill()`, `.muted()`, `.primary()`, `.ghost()`, `.danger()`, `.success()`, `.strike()`, `.autofocus()`, `.click()`, `.draggable()`, `.onDrop()`) replace verbose CSS dictionaries and eliminate HTML5 traps (such as `.onDrop()` automatically guarding `dragover` `e.preventDefault()`).
  - Universal typed escape hatch `.css({ ... })` evaporates static declarations into atomic CSS rules and dynamic values into `_style()` signal bindings.

---

### Pillar II — Detached Push-Pull Signal Kernel & Flat `model()` State Graph

#### 1. Glitch-Free Push-Pull Signal State Machine (`packages/core/src/signal.ts`)
Kanso implements a 4-state (`CLEAN = 0`, `CHECK = 1`, `DIRTY = 2`, `COMPUTING = 3`) Push-Pull reactive graph (~1.95M diamond propagations/sec):

```mermaid
stateDiagram-v2
  [*] --> CLEAN
  CLEAN --> DIRTY: Direct Signal.set()
  CLEAN --> CHECK: Upstream Derived marked DIRTY
  CHECK --> CLEAN: Upstream version unchanged (skip recompute!)
  CHECK --> COMPUTING: Upstream version changed
  DIRTY --> COMPUTING: Read / Microtask Flush
  COMPUTING --> CLEAN: Value converged (increment version only if !Object.is)
```

- **Diamond Glitch Freedom**: On `A -> B, C -> D`, mutating `A` synchronously marks direct children `DIRTY` and transitive observers `CHECK`, queuing effects once. During pull/flush, `D` checks `B` and `C` first and evaluates **strictly once** with consistent values.
- **Cycle & Runaway Protection**: `COMPUTING` state immediately catches circular derived definitions (`Kanso: circular derived`), and `flushEffects` guards against infinite effect write loops (> 1,000 iterations).
- **Hierarchical `Owner` Tree**: Every `view`, `Match`/`When` branch, `List`/`For` row, and `Route` creates a child `Owner` node. Disposing a parent `Owner` deterministically unlinks all descendant signal subscriptions, cleans up DOM event listeners *before* detaching focused elements (preventing spurious `blur` commits), and coordinates async `onExit()` animations.

#### 2. Pythonic Flat `model({ ... })` Blueprint (`packages/core/src/model.ts`)
Using `Object.getOwnPropertyDescriptors(init)`, a single flat TypeScript object literal unifies:
1. **Plain data fields** → writable `Signal<T>` properties (`enumerable: true, get, set`);
2. **Native `get prop()` getters** → lazy memoized `createDerived` properties (`enumerable: true, get`) bound to the model instance (`this`), supporting arbitrary cross-getter reading independent of declaration order;
3. **Native methods** → permanently `this`-bound, `batch()`-wrapped action transitions;
4. **`.resource(name, sourceFn, fetcher)`** → async state machine (`loading | error | ready`) passing an automatic `AbortSignal` that cancels in-flight requests whenever reactive parameters change;
5. **`.persist(storageKey, { pick })`** → SSR-safe automatic hydration and reactive `localStorage` persistence;
6. **`.create(overrides)`** → spawns isolated component-local instances using the exact same blueprint API;
7. **`createToken / provide / inject`** → O(depth) lexical dependency lookup directly along the `Owner` tree with **zero `<Provider>` DOM wrapper elements**.

---

### Pillar III — Rust Oxc AOT Static Lowering Pipeline (`@kanso/compiler` + `@kanso/vite-plugin`)

```mermaid
sequenceDiagram
  participant Src as Pure .ts View Code
  participant Oxc as oxc-parser (Rust NAPI)
  participant Lower as AST Static Lowerer
  participant Sheet as AtomicCssSheet
  participant Out as Compiled ESM + virtual:kanso.css

  Src->>Oxc: parseSync(id, code)
  Oxc->>Lower: Program AST (UTF-16 offsets)
  Lower->>Lower: Auto-wrap reactive slots & lower When / For
  Lower->>Sheet: Extract static layout, :hover, @media & .css() rules
  Lower->>Lower: Fold static DOM hierarchy into _tpl("...")
  Lower->>Lower: Pre-resolve _walk(_r, [i, j]) pointers before _mount()
  Lower->>Out: Emit <template> factory + O(1) bindings + hires SourceMap
```

Key compiler invariants battle-tested across real applications:
1. **Pre-Resolved `childNodes` Slot Indexing**: Dynamic children (`_mount(anchor, ...)`) insert multiple nodes before their comment anchor `<!---->`, shifting subsequent sibling indices. `emitLoweredCall` pre-resolves and deduplicates all `_walk(_r, path)` node pointers **before** executing any `_mount` call, and executes `_mount` child insertions **before** `_attr` bindings (guaranteeing `<select>` always mounts dynamic `<option>` children before `.value` is applied).
2. **Zero-Specificity `:where()` Base Primitives**: Base primitive classes (`:where(._btn)`, `:where(._badge)`, `:where(._col)`) emit with `0,0,0` CSS specificity so single-class atomic modifiers (`._bg_...`, `._px_...`, `._rf`) deterministically win regardless of ESM chunk evaluation order.
3. **AST-Exact Top-Level HMR State Relay**: `@kanso/compiler` inspects `program.body` top-level AST declarations to identify module-level `model(...)` and `Blueprint.create(...)` bindings (never leaking function-local `.create()` instances), allowing `@kanso/vite-plugin` to snapshot and restore live signal values seamlessly across hot edits.

---

### Pillar IV — Non-Destructive In-Place Edge SSR & 100k Virtualization

1. **Zero-Dependency Server DOM (`@kanso/ssr`)**:
   - Evaluates identical AOT-compiled `_tpl` views and uncompiled `ViewBuilder` trees on Node.js / Cloudflare Workers / Edge runtimes using a ~250-line minimal server DOM (`SSRDocument`) and `AsyncLocalStorage` concurrency isolation (`renderSSRAsync`) — achieving **~80,000 pages/sec** with zero `jsdom` dependency.
   - **In-Place Slot Hydration (`hydrate` / `hydrateIslands`)**: Advances a non-destructive hydration cursor (`hCur`) over existing server-rendered DOM nodes instead of wiping `innerHTML`, preserving element references, active input focus, and replaying capture-phase user clicks recorded prior to bundle execution.
2. **Constant-Memory Virtualization (`VirtualList`) & LIS Keyed Lists (`List` / `For`)**:
   - `List` reconciles keyed arrays using Longest Increasing Subsequence (LIS) to perform the minimum possible `insertBefore` moves while mutating row fields in $O(1)$ via per-row `Signal<T>` proxies.
   - `VirtualList` renders 100,000+ rows in **< 2 ms** using a constant modulo-recycled DOM slot pool (`slotIdx = rowIndex % poolSize`, typically ~14 DOM nodes total) positioned via GPU-composited `translateY`.

---

## 3. Monorepo Package Map

| Package | Path | Description |
| :--- | :--- | :--- |
| `@kanso/core` | `packages/core` | Push-Pull Signal kernel (`./runtime` **2.98 KB gzip**), Pythonic flat `model` (`./model`), spatial & conversational primitives, `VirtualList`, `Dialog`/`Popover`, `Portal`, `Catch`, CJK IME guard, Web Component export |
| `@kanso/compiler` | `packages/compiler` | Rust `oxc-parser` AOT static lowerer, auto-reactivity wrapper, atomic CSS sheet generator & reactivity linter |
| `@kanso/vite-plugin` | `packages/vite-plugin` | Vite pre-transform plugin, incremental virtual CSS chunks, build telemetry (`virtual:kanso-stats`) & state-preserving HMR |
| `@kanso/router` | `packages/router` | **1.90 KB gzip** signal router with `:param` TS inference (`const Path`), `lazy` code-splitting, parallel `preload` & View Transitions |
| `@kanso/ssr` | `packages/ssr` | Zero-dep SSR (`renderToString`, concurrent `renderSSRAsync`, Web `ReadableStream`) & non-destructive `Island` hydration |
| `@kanso/devtools` | `packages/devtools` | **1.96 KB gzip** floating State-Graph HUD with multi-snapshot Time-Travel rollback |
| `@kanso/testing` | `packages/testing` | Headless `testModel` harness & zero-`act()` `mountTest` spatial DOM harness |
| `create-kanso` | `packages/create-kanso` | Zero-dependency CLI scaffolder (`spa`, `< 3 KB` `widget`, and `ssr` templates) |
| `@kanso/flowboard` | `examples/flowboard` | Real-world B2B multi-route Agile SaaS workspace showcase (Kanban DnD, inline edit, `⌘K`, `.persist()`) |
| `@kanso/taobao` | `examples/taobao` | Real-world B2C e-commerce storefront showcase (`AbortSignal` search, IME guard, tiered cart promotions) |
| `@kanso/demo` | `examples/demo` | Interactive workbench featuring the VDOM vs Kanso Live Arena & 100,000-row `VirtualList` |
