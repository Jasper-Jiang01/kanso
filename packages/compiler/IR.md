# Compiler pipeline

Both `compileKanso` (Oxc) and `compileKansoBrowser` (Sucrase and Acorn) use this internal representation. Public compiler results and the core runtime ABI stay unchanged.

1. `bindings.ts` resolves lexical shadowing and generated names. `constants.ts` creates an evaluator for one program. `styles.ts` computes static declarations and keyframe names. Atomic CSS registration follows source traversal to preserve the cascade and minified names.
2. `core.ts` walks the module and nested expressions with one visitor. Each `Edit` replaces a source range with an element, control flow operation or static keyframe name. Nested edits use offsets relative to their `Fragment`. A failed builder chain can still lower its arguments while keeping all chained calls on the original builder.
3. `element.ts` lowers primitives and modifiers to the data types in `ir.ts`. The ordered body represents static children, dynamic slots and bindings. Accessors retain their evaluation policy. The IR carries expression slices and has no parser nodes or code generation callbacks. The CSS sheet is collected separately during lowering.
4. `template.ts` builds a template and paths in the same traversal. Adjacent nonempty literals share a text node. A dynamic child owns two comment delimiters. Its path targets the closing delimiter, independent of the server content. Only SVG markup uses the raw markup operation.
5. `codegen.ts` emits nested templates before their parents, allocates names and imports, and applies edits through MagicString. All unique paths resolve before any DOM writes. Mounts precede other bindings so the options exist before a select receives its value. Each group preserves source order. Only emitted plans contribute to template and binding counts.

## Regression checks

Run these commands at the workspace root after installing dependencies.

```sh
pnpm build
pnpm typecheck
pnpm test
pnpm size
pnpm bench:list
pnpm bench:compiler
pnpm exec playwright install --only-shell chromium firefox webkit
pnpm test:browser
```

`packages/compiler/test/ir.test.ts` runs the original builder as a reference for both front ends. Expressions that need auto-wrapping use the explicit accessor form as their reference. Check observable DOM, identity, event effects and disposal independently of CSS class spelling or internal comments.

`tests/browser/compiler.spec.mjs` runs native form interactions, SSR adoption across compiler front ends, nested list transitions, a 10,000-row mutation count and the generated SSR starter. Run a single engine with `pnpm test:browser --project=chromium`. The starter uses the local workspace packages.

For a paired comparison, build both checkouts and run `ROUNDS=50 pnpm bench:compiler ../baseline` in the candidate. The same example sources are used on both sides. Five warm-up batches precede alternating timed batches. Reported times cover a whole corpus in Node, including source maps. The browser entry here measures its compiler implementation in Node. Page interaction tests run separately in Playwright. Set `STRICT_OUTPUT=1` to fail on any output change, including stats and maps. Inspect intentional changes before accepting a new baseline.

## Optimizations and incremental compilation

Both entry points enable the passes in `optimize.ts` by default. Use `{ optimize: false }` as the fourth argument to either single-shot compiler for a control build. Literal compaction runs before path planning. It stops at bindings, dynamic slots, elements and raw markup. Equal serialized HTML within one module shares a template factory. Each invocation clones its own DOM and installs independent bindings. `templatesExtracted` counts factories. A walk can start at the nearest ancestor that already has a pointer. The emitter resolves pointers in dependency order before mounts and effects.

Use one incremental session per project or playground. The browser entry exposes `createIncrementalBrowserCompiler` with the same interface.

```ts
import { createIncrementalCompiler } from '@kanso/compiler';

const compiler = createIncrementalCompiler(128);
const result = compiler.compile(source, fileId, { devSourceLoc: true });
const { hits, misses, size } = compiler.stats;
compiler.invalidate(fileId);
compiler.clear();
```

The session retains the latest result for each module ID, up to 128 by default, evicting the least recently used entry. It compares source, flags and snapshots of imported constants, including unresolved imports. Return plain static records from `resolveImportedConsts`. Hits return independent maps, rules and metadata. The cache works at module granularity. A change recompiles the affected module. Each entry has a standalone stylesheet. Production builds with a shared minified sheet continue to use `compileKanso` directly to preserve class order and CSS deltas.

`ROUNDS=30 pnpm bench:incremental ../baseline` compares two built trees using the same example files. The browser compiler runs in Node for timing. The Vite batch changes one module and calls the serve plugin transform on the whole corpus. This measures transform work, excluding server, network and browser reload time. The SSR cases render 500 small pages synchronously or release 32 suspended renders together. For browser behavior, `pnpm test:browser --project=firefox` uses a worker-local application directory that is removed on teardown.

For a longer tail-latency check, `SSR_ONLY=1 ROUNDS=500 pnpm bench:incremental ../baseline` runs the same correctness checks and times only the two SSR batches. The JSON includes all timed samples in execution order.

## Cross-module constants

`prepareModuleConstants(source, id)` parses a TypeScript module once and returns a function that accepts the same `resolveImportedConsts(specifier, importerId)` callback as the compiler. `extractModuleConstants(source, id, resolve)` runs both steps. Neither entry executes module code. The Vite plugin supplies the filesystem resolver. Browser callers can supply their own tables of constants.

The resolver follows relative TypeScript imports, aliased bindings, literal default exports, explicit re-exports and a single unambiguous `export *`. Unknown values remain runtime expressions. Explicit bindings take precedence over star exports, including dynamic bindings. Multiple star sources, type-only imports, cycles, unresolved files, real JS siblings and chains deeper than 64 modules fall back conservatively. Keep token modules immutable. Static analysis cannot establish the effects of arbitrary calls or writes through external references.

Each plugin instance keeps up to 256 parsed summaries and their source strings. A fresh traversal per transform memoizes diamond dependencies, checks the current source, and records every candidate path against the consuming view. The plugin reuses leaf values and recomputes dependent values. This also happens when checking a module compilation cache hit. The next transform replaces old edges. The build-start hook clears all caches. Emitted imports remain available for module side effects.

Run `pnpm bench:modules ../baseline` after building both checkouts. The fixture passes a record and a scalar through an intermediate module and a barrel. Vite bundles the view with its own runtime, then happy-dom verifies two labels and times 200 mount/dispose pairs per batch. Playwright runs the production bundle separately in each browser.

## Imported static views

The Vite plugin enables cross-module view inlining by default. Use `kansoPlugin({ inlineViews: false })` for differential testing. Standalone compilers accept `resolveImportedView(specifier, importerId, exportName)` returning a `StaticView` or `undefined`. The Node front end exposes `prepareModuleConstants(source, id).view(exportName, resolveConstants, followView)` to build these summaries. Setting `optimize: false` bypasses imported views.

A direct zero-argument child call in an ordinary div container may use a named or default export, including re-exports. The target must be a synchronous, zero-parameter, single-return helper made of known layout and text primitives. Each argument must be static. A private sheet and a second check of every lowered operation exclude bindings, events, selectors and arbitrary expressions. Dynamic or ambiguous cases keep the original call. Nested helper calls inside the exported helper are intentionally out of scope. As with constants, keep token objects immutable across modules.

A summary stores strings, element data, logical CSS declarations and the original source location. Each insertion creates fresh IR nodes, asks the consumer sheet for class names, and keeps module initialization in the original import order. Limits are 64 primitives, 8,192 source code units per expression, 16,384 serialized code units per summary and 32 insertions per consumer. Cache hits revalidate successful and missing summaries, including transitive tokens, styles and locations.
