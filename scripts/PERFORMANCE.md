# Performance checks

Run `pnpm install --frozen-lockfile` and `pnpm build` first. Use Node 22 to match the CI major version.

```sh
pnpm size
pnpm test:perf
pnpm perf:check --baseline ../baseline --out performance.json
node scripts/measure-size.mjs --baseline ../baseline --json
```

## Bundle budgets

`performance-policy.mjs` sets gzip limits in bytes. The original 3,072-byte runtime and 2,048-byte standalone router limits remain in force. Separate checks cover named imports for signals and text, the complete core entry, the generated Widget and the demo. Library measurements use minified esbuild ES2022 modules. The named-import fixtures re-export only the listed helpers to catch accidental tree-shaking regressions. Widget and demo JS and CSS come from separate Vite production builds using the checkout's compiler. Files are compressed individually at gzip level 9 and Brotli quality 11. A baseline size report is informational. Candidate checks fail on missing, zero or over-budget measurements.

## Regression policy

CI checks out the PR base or the previous main commit and builds its compiler, Vite plugin, runtime and SSR packages on the same runner. With a new branch and no previous commit, the current build still has to pass functional, size, list, cache and cross-module checks. Missing builds for a supplied baseline are errors.

The timing check starts three independent processes per suite. Each compares both builds using the same inputs and alternates their order. The main suite warms up five batches and times 25. The module fixture warms up ten and times 25. A workload fails when its P50 increases beyond both limits in at least two of three runs. P95 and raw samples are kept for investigation. Timing limits are deliberately wider for submillisecond work. Inspect the data before adjusting a limit.

| Batch | Relative increase | Absolute increase |
| --- | ---: | ---: |
| Oxc or browser entry, 30 example modules in Node | 20% | 1 ms |
| Unchanged modules with result copies | 30% | 0.08 ms |
| Vite transform of the corpus after one edit | 25% | 0.5 ms |
| 20,000 batched signal writes with a diamond dependency | 20% | 0.25 ms |
| 500 synchronous SSR pages | 25% | 0.25 ms |
| 32 concurrent SSR pages | 35% | 0.10 ms |
| 200 mounts and disposals of the cross-module fixture | 25% | 0.25 ms |

`pnpm perf:check` without a baseline validates the candidate alone. It also checks that changing a non-key field performs zero key reads, one binding evaluation and one DOM write at three list sizes. The cross-module fixture must emit zero dynamic slots and fit within 1,400 gzip bytes. Unchanged modules must all hit after the first pass. CI allows historical compilers to emit different code. For a strict paired comparison of CSS, warnings, rules and dynamic slots use `pnpm bench:incremental ../baseline`.

CI uploads `sizes.json` and `performance.json` under the `performance` artifact. A timing failure includes the affected workload and the number of slow runs. For unexpected latency, first compare the paired samples and rerun on an idle machine. Use `SSR_ONLY=1 ROUNDS=500 pnpm bench:incremental ../baseline` for longer SSR measurements.
