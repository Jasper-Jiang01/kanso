# Kanso Architecture (v0.2)

Kanso is a compile-first, zero-JSX, zero-HTML-template frontend architecture designed around three paradigm shifts:

## 1. Pure TypeScript Declarative Layout Primitives
UI structure, forms, pseudo-states, and responsive breakpoints are expressed as standard TypeScript builder chains (`Column`, `Row`, `Stack`, `Grid`, `Box`, `Form`, `Text`, `Label`, `Button`, `Input`, `Textarea`, `Select`, `Option`, `Checkbox`, `Badge`, `Image`, `Divider`) plus native accessible platform overlays (`Dialog`, `Popover`) and error boundaries (`Catch`).
- Zero custom syntax or file extensions (`.ts` only — no JSX configured anywhere).
- Interactive states (`.hover()`, `.focus()`, `.active()`) and mobile-first responsive breakpoints (`.sm()`, `.md()`, `.lg()`) compile to zero-runtime atomic CSS.
- Built-in IME composition protection (`_input`) prevents Chinese/CJK composition interruption on controlled inputs.
- Native DOM escape hatch (`RawHTML`) and Web Component export (`defineElement`).

## 2. Detached State-Graph Model (`model`) & Signal Kernel
Business state lives outside the UI tree in composable, DOM-free reactive graphs backed by a Push-Pull glitch-free Signal kernel:
- **Glitch-free & hardened**: 3-state flags (`CLEAN/CHECK/DIRTY`) + `COMPUTING` cycle detection + infinite effect loop protection + `Owner` error boundary propagation.
- **`.derived()`**: lazy, memoized computed getters.
- **`.resource()`**: async state machine (`loading | error | ready`) with automatic `AbortSignal` cancellation.
- **`.actions()` / `.create()`**: batched mutations and isolated ephemeral instances.
- **State-preserving HMR**: because `model` lives outside `view`, Vite HMR hot-swaps views in place while preserving 100% of live application state.

## 3. AOT Static Lowering ("Abstraction Evaporation")
`@kanso/compiler` parses pure TypeScript ASTs with Rust-native **Oxc** (`oxc-parser`) and lowers builder chains at build time:
- Static layout trees evaporate into native `<template>` strings (`_tpl` + `cloneNode(true)`).
- Static modifiers, `:hover/:focus/:active`, and `@media` breakpoints evaporate into deduplicated atomic CSS (`virtual:kanso.css`).
- Emits high-resolution SourceMaps and compile-time reactivity diagnostics (catching unwrapped `view` model reads with exact line/column numbers).

## Package Boundaries

| Package | Role |
| :--- | :--- |
| `@kanso/core` | Full developer API: signals, `model`, primitives, `Catch`, `Dialog`, `Popover`, `defineTheme`, `defineElement` |
| `@kanso/core/runtime` | Tree-shakeable `< 3 KB` gzipped runtime targeted by AOT-compiled output |
| `@kanso/core/model` | DOM-free detached State Graph + async `Resource` with `AbortSignal` |
| `@kanso/router` | `< 2 KB` gzipped signal-powered router (`createRouter`, `route`, `RouterOutlet`, `Link`, `lazy`, `preload`) |
| `@kanso/compiler` | Oxc-based AST static lowering pass, SourceMap generator, lint diagnostics & atomic CSS extractor |
| `@kanso/vite-plugin` | Vite integration providing `virtual:kanso.css`, `virtual:kanso-stats`, warnings & state-preserving HMR |
| `@kanso/demo` | Multi-route interactive showcase (zero JSX, zero hand-written CSS files) |
