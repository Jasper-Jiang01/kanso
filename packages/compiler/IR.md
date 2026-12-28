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
