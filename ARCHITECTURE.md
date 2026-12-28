# Kanso Architecture (v0.3)

Kanso is a compile-first, zero-JSX, zero-HTML-template frontend architecture built around three paradigm shifts:

## 1. Pure TypeScript Declarative Layout Primitives
UI structure, forms, pseudo-states, responsive breakpoints, and virtualized lists are expressed as standard TypeScript builder chains (`Column`, `Row`, `Stack`, `Grid`, `Box`, `Form`, `Text`, `Label`, `Button`, `Input`, `Textarea`, `Select`, `Option`, `Checkbox`, `Badge`, `Image`, `Divider`, `VirtualList`) plus native accessible platform overlays (`Dialog`, `Popover`) and error boundaries (`Catch`).
- Zero custom syntax or file extensions (`.ts` only — no JSX configured anywhere).
- Interactive states (`.hover()`, `.focus()`, `.active()`) and mobile-first responsive breakpoints (`.sm()`, `.md()`, `.lg()`) compile to zero-runtime atomic CSS.
- `VirtualList` renders 100,000+ rows using a constant modulo-recycled DOM slot pool (`O(visible)` DOM nodes) and GPU-composited `translateY`.
- Built-in IME composition protection (`_input`) prevents CJK composition interruption on controlled inputs.
- Native DOM escape hatch (`RawHTML`) and Web Component export (`defineElement`).

## 2. Detached State-Graph Model (`model`) & Signal Kernel
Business state lives outside the UI tree in composable, DOM-free reactive graphs backed by a Push-Pull glitch-free Signal kernel:
- **Glitch-free & hardened**: 3-state flags (`CLEAN/CHECK/DIRTY`) + `COMPUTING` cycle detection + infinite effect loop protection + `Owner` error boundary propagation.
- **`.derived()` / `.resource()` / `.actions()` / `.create()`**: lazy memoized getters, `AbortSignal`-managed async resources, batched mutations, and isolated scoped instances.
- **Time-Travel Debugging (`@kanso/devtools`)**: because state is detached from the DOM, full application state can be inspected live, snapshotted, and rolled back atomically in a single `batch()`.
- **State-preserving HMR**: Vite HMR hot-swaps views in place while preserving 100% of live model state.

## 3. AOT Static Lowering & Zero-Hydration Static SSR
- `@kanso/compiler` parses pure TypeScript ASTs with Rust-native **Oxc** (`oxc-parser`), lowering static trees to closure-cached `<template>` clones (`_tpl`), deduplicated atomic CSS (`virtual:kanso.css`), high-resolution SourceMaps, and compile-time reactivity diagnostics.
- `@kanso/ssr` renders both AOT-compiled `_tpl` views and uncompiled views in Node.js / Edge Workers with **zero external DOM dependencies** (`renderToString`, Web-standard `renderToStream`), XSS-safe state dehydration (`dehydrateModels` / `hydrateModels`), and Scoped Islands (`Island` / `hydrateIslands` with `'eager' | 'visible' | 'interaction'` activation).

## Package Boundaries

| Package | Role |
| :--- | :--- |
| `@kanso/core` | Full developer API: signals, `model`, primitives, `VirtualList`, `Catch`, `Dialog`, `Popover`, `defineTheme`, `defineElement` |
| `@kanso/core/runtime` | Tree-shakeable `< 3 KB` gzipped runtime targeted by AOT-compiled output |
| `@kanso/core/model` | DOM-free detached State Graph + async `Resource` with `AbortSignal` |
| `@kanso/router` | `< 2 KB` gzipped signal-powered router (`createRouter`, `route`, `RouterOutlet`, `Link`, `lazy`, `preload`) |
| `@kanso/ssr` | Zero-dependency server renderer, `ReadableStream` streaming HTML, state hydration & Scoped Islands |
| `@kanso/devtools` | `< 2 KB` gzipped live State-Graph inspector, Time-Travel snapshots & floating HUD |
| `@kanso/compiler` | Oxc-based AST static lowering pass, SourceMap generator, lint diagnostics & atomic CSS extractor |
| `@kanso/vite-plugin` | Vite integration providing `virtual:kanso.css`, `virtual:kanso-stats`, warnings & state-preserving HMR |
| `@kanso/demo` | Multi-route interactive showcase with 100k VirtualList & live DevTools HUD |
