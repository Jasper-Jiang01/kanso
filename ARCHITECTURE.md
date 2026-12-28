# Kanso (简素) Architecture Whitepaper (v0.5)

> **Thesis**: What if a frontend framework treated UI not as *1990s hypertext markup patched at runtime by a Virtual DOM*, nor as *state trapped inside re-executing view functions*, but as **conversational pure TypeScript compiled Ahead-of-Time (AOT) into native browser `<template>` clones wired directly to a detached Push-Pull Signal State Graph**?

---

## 1. First-Principles Critique of the Legacy Frontend Paradigm

Mainstream frameworks (React, Vue, Angular) differ in surface syntax yet share three foundational architectural bottlenecks:

| Legacy Bottleneck | Consequence in Real Engineering | Kanso's Architectural Answer |
| :--- | :--- | :--- |
| **1. Hypertext Markup DSLs** (JSX / SFC HTML Templates + separate CSS files) | Closing-tag noise, context-switching across `.tsx` & `.css`, custom parsers, heavy IDE Language Servers (LSPs). | **100% Standard `.ts` Conversational Spatial Primitives** (`Column`, `Row`, `When`, `For`, `.between()`, `.card()`, `.strike()`). Native `tsc` works out of the box with zero custom LSP. |
| **2. UI-Coupled Component State** (`useState` / `useEffect` inside re-running render functions) | Stale closures, dependency-array footguns, cascading re-renders, `<Context.Provider>` wrapper pyramids, untestable UI-locked logic. | **Detached Flat State-Graph (`model`) + Run-Once Views**: State, `get` derived signals, `AbortSignal` resources, and batched methods live outside DOM; views run **once** to wire signals to DOM slots. |
| **3. Runtime Virtual DOM & Synthetic Events** | 40 KB+ baseline JS payload, $O(N)$ tree allocation & diffing on 5% data ticks, GC pressure on mobile devices. | **Rust `oxc-parser` AOT Static Evaporation**: Static trees + 0-arg sub-views fuse into C++ `<template>.cloneNode(true)` + `_k0` short-hash atomic CSS; updates run in **$O(\Delta)$** inside a **`2.93 KiB` gzip** runtime. |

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
Kanso implements a 4-state (`CLEAN = 0`, `CHECK = 1`, `DIRTY = 2`, `COMPUTING = 3`), zero-allocation cursor-tracked (`sub.i`) Push-Pull reactive graph (**~5.18M diamond propagations/sec**):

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
1. **Plain data fields & nested objects/arrays** → writable `Signal<T>` properties backed by a WeakMap-cached **Lazy Deep Direct-Mutation Proxy** (`this.items.push(...)` and `this.items[0].done = true` notify their respective subscribers without an array copy);
2. **Native `get prop()` getters** → lazy memoized `createDerived` properties (`enumerable: true, get`) bound to the model instance (`this`), supporting arbitrary cross-getter reading independent of declaration order;
3. **Native methods** → permanently `this`-bound, `batch()`-wrapped action transitions;
4. **`.validate(rules)`** → reactive form validation schema attaching `errors`, `touched`, `isValid`, `errorOf(field)`, `touch()`, and `resetValidation()`;
5. **`.resource(name, sourceFn, fetcher)`** → async state machine (`loading | error | ready`) passing an automatic `AbortSignal` that cancels in-flight requests whenever reactive parameters change;
6. **`.persist(storageKey, { pick })`** → SSR-safe automatic hydration and reactive `localStorage` persistence;
7. **`.create(overrides)`** → spawns deep-cloned isolated component-local instances using the exact same blueprint API;
8. **`createToken / provide / inject`** → O(depth) lexical dependency lookup directly along the `Owner` tree with **zero `<Provider>` DOM wrapper elements**.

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
   - The request owner supplies a minimal document and a local queue to AOT and builder views. Subscribers schedule through their own owner even when an external task changes a signal. A response shares its document, ID counters and emitted style keys across stream chunks. A chunk with pending boundaries keeps its owner until stream completion, timeout, cancellation or failure. Mutable application models must be scoped by the caller.
   - **In-Place Slot Hydration (`hydrate` / `hydrateIslands`)**: Advances a non-destructive hydration cursor (`hCur`) over existing server-rendered DOM nodes instead of wiping `innerHTML`, preserving element references, active input focus, and replaying capture-phase user clicks recorded prior to bundle execution.
2. **Constant-Memory Virtualization (`VirtualList`) & LIS Keyed Lists (`List` / `For`)**:
   - `List` reconciles keyed arrays using Longest Increasing Subsequence (LIS) to perform the minimum possible `insertBefore` moves on structural updates. With a model-backed list, the list effect tracks length, indices, and the properties used by the key function. Each row tracks the fields read by its bindings. Editing an unrelated field leaves the list effect idle.
   - A bare `state.rows` read tracks reference replacement. Read `.length`, an index, a property, or enumerate keys to observe those changes. Whole-object inputs to resources and directives explicitly subscribe to their contents. Persistence tracks the serialized fields. Filtering, sorting and snapshot serialization can still scan the collection.
   - `pnpm bench:list` measures an indexed non-key edit through synchronous DOM mutation in happy-dom. It records 100 updates after 15 warmups per size. A separate MutationObserver check verifies one text write. Pass a second built checkout via `node scripts/benchmark-list.mjs /path/to/checkout` to run the same workload against a baseline.
   - `VirtualList` renders 100,000+ rows in **< 2 ms** using a constant modulo-recycled DOM slot pool (`slotIdx = rowIndex % poolSize`, typically ~14 DOM nodes total) positioned via GPU-composited `translateY`.

---

## 3. Monorepo Package Map

| Package | Path | Description |
| :--- | :--- | :--- |
| `@kanso/core` | `packages/core` | Zero-alloc Push-Pull Signal kernel (`./runtime` **2.93 KiB gzip**), Pythonic flat `model` with Deep Proxy & `.validate()`, spatial & conversational primitives, `.use()` DOM directive bridge, `keyframes()`/`.dark()`/`.cq()`, `VirtualList`, `Dialog`/`Popover` |
| `@kanso/ui` | `packages/ui` | **4.74 KiB gzip** official zero-dependency WAI-ARIA headless & spatial components (`Tabs`, `Drawer`, `Combobox`, `Tooltip`, `SortableList`, Fenwick-tree variable-height `DynamicVirtualList`, `sparklineDirective`) |
| `@kanso/compiler` | `packages/compiler` | Dual-target AOT static lowerer (Rust `oxc-parser` for Node/Vite + `sucrase`/`acorn` for `< 5 ms` Browser Playground), 0-arg sub-view `<template>` fusion, `_k0` CSS minifier & `data-k-loc` dev stamper |
| `@kanso/vite-plugin` | `packages/vite-plugin` | Vite pre-transform plugin, incremental virtual CSS chunks, build telemetry (`virtual:kanso-stats`) & AST-exact state-preserving HMR |
| `@kanso/router` | `packages/router` | **1.94 KiB gzip** signal router with `:param` TS inference (`const Path`), `lazy` code-splitting, parallel `preload` & View Transitions |
| `@kanso/ssr` | `packages/ssr` | Zero-dep SSR (`renderToString`, concurrent `renderSSRAsync`, out-of-order `AsyncBoundary` / `renderToStreamAsync`) & non-destructive `Island` hydration |
| `@kanso/devtools` | `packages/devtools` | **2.90 KB gzip** floating State-Graph HUD with `Alt+Click` visual element source inspector (`data-k-loc`) & Time-Travel rollback |
| `@kanso/testing` | `packages/testing` | Headless `testModel` harness & zero-`act()` `mountTest` spatial DOM harness |
| `create-kanso` | `packages/create-kanso` | Zero-dependency CLI scaffolder (`spa`, `< 3 KB` `widget`, and `ssr` templates) |
| `@kanso/playground` | `examples/playground` | Live 3-pane in-browser AOT compiler playground with `_k0` CSS hash toggle & Time-Travel snapshots |
| `@kanso/flowboard` | `examples/flowboard` | Real-world B2B multi-route Agile SaaS workspace showcase (Kanban DnD, inline edit, `⌘K`, `.persist()`) |
| `@kanso/taobao` | `examples/taobao` | Real-world B2C e-commerce storefront showcase (`AbortSignal` search, IME guard, tiered cart promotions) |
| `@kanso/demo` | `examples/demo` | Interactive workbench featuring the VDOM vs Kanso Live Arena & 100,000-row `VirtualList` |
