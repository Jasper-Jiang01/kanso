# Kanso Architecture

Kanso is a compile-first, zero-JSX, zero-HTML-template frontend architecture designed around three paradigm shifts:

## 1. Pure TypeScript Declarative Layout Primitives
Instead of embedding XML/HTML inside JS (JSX) or directives inside HTML templates, UI structure and styling are expressed as standard TypeScript builder chains (`Column`, `Row`, `Stack`, `Grid`, `Box`, `Text`, `Button`, `Input`, `Badge`, `Image`, `Divider`) with fluent modifiers (`.gap()`, `.pad()`, `.surface()`, `.tone()`, `.onPress()`).
- Zero custom syntax or file extensions (`.ts` only — no JSX configured anywhere in `tsconfig.base.json`).
- Full IDE type checking, autocomplete, and refactoring out of the box with no custom LSP.
- Native DOM escape hatch (`RawHTML`) and Web Component export (`defineElement`).

## 2. Detached State-Graph Model (`model`)
Business state lives outside the UI tree in composable, DOM-free reactive graphs backed by a Push-Pull glitch-free Signal kernel:
- **Source signals**: direct getter/setter properties (no `.value` boxing, no deep `Proxy`).
- **`.derived()`**: lazy, memoized computed properties with monotonic version checks (diamond glitch-free).
- **`.resource()`**: first-class async state machine (`loading | error | ready`) with automatic `AbortSignal` cancellation on source change or owner disposal.
- **`.actions()`**: explicit state transitions wrapped in `batch()`.
- **`.create()`**: scoped ephemeral instances for local UI state (modals, drafts).
- **Views (`view`)** are pure, run-once projections with no component-local business state or lifecycle hooks.

## 3. AOT Static Lowering ("Abstraction Evaporation")
`@kanso/compiler` parses pure TypeScript ASTs with Rust-native **Oxc** (`oxc-parser`) and lowers builder chains at build time:
- Static layout trees evaporate into native `<template>` strings (`_tpl` + `cloneNode(true)`).
- Static modifiers evaporate into deduplicated atomic CSS classes (`virtual:kanso.css`).
- Only dynamic expressions compile into exact-path (`_walk`) fine-grained O(1) DOM slot bindings (`_text`, `_attr`, `_class`, `_style`, `_on`, `_mount`).
- Dynamic subtrees that cannot be statically folded fall back seamlessly to the uncompiled runtime builder path with identical semantics.

## Package Boundaries

| Package | Role |
| :--- | :--- |
| `@kanso/core` | Signal kernel, `model`, `Match`, `List` (LIS diff), `view`, `mount`, `defineElement`, and uncompiled fallback primitives |
| `@kanso/core/runtime` | Tree-shakeable `< 3KB` gzipped runtime targeted by AOT-compiled output |
| `@kanso/core/model` | DOM-free detached State Graph + async `Resource` with `AbortSignal` |
| `@kanso/compiler` | Oxc-based AST static lowering pass + atomic CSS extractor |
| `@kanso/vite-plugin` | Vite integration injecting `virtual:kanso.css` and `virtual:kanso-stats` |
| `@kanso/demo` | Interactive pure-TS showcase (zero JSX, zero hand-written CSS files) |
