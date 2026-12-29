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

## Browser and HTTP measurements

Build both checkouts and install the Playwright engines first. The baseline must provide the Vite plugin, compiled core runtime and concurrent SSR. Omit `--baseline ../baseline` to run the candidate alone. CI pairs these suites when the baseline contains `scripts/performance-gate.mjs` and saves `browser-performance.json` and `ssr-http.json` alongside the original measurements.

`ROUNDS=35 pnpm bench:browser --baseline ../baseline --out browser-performance.json` loads the same Vite production fixture in Chromium, Firefox and WebKit. Each workload alternates variants, discards five warm-ups and records batch times in the page. One batch is 4,000 mount/dispose pairs, 40,000 signal changes with synchronous flushes, or 250 mounts with a forced layout and disposal. Layout includes reading `offsetHeight`. These are headless CPU measurements without network or paint timing.

After timing, all engines run 1,000 mount/update/dispose cycles. An empty container, zero live owners and zero reads on a subsequent signal change are mandatory. Chromium additionally forces GC through CDP between batches, samples every tenth detached root and checks that a retained control is observed and then released. Any sampled root surviving GC fails. Post-GC growth limits allow 25 DOM nodes, 5 listeners, no extra documents and 1 MiB of used JS heap to accommodate engine bookkeeping. The other two engines only report lifecycle checks. This targeted probe cannot exclude unrelated or slower leaks.

`pnpm bench:http --baseline ../baseline --levels 1,32,128 --requests 1024 --rounds 5 --out ssr-http.json` runs an HTTP/1.1 server in a separate worker per build, bound to ephemeral loopback ports. For each round and level a fresh keep-alive pool warms up with max(32, concurrency) requests. Closed-loop clients record completion time through the last body byte. Throughput includes response validation. The server header times rendering only. Async pages use a 2 ms timer and emit request-specific HTML, serialized model state and late CSS. Every response must match. A timeout, bad status, missing overlap for concurrent async renders or surviving owner fails the run. Client concurrency is distinct from peak active renders. Sync rendering runs to completion on a single event loop.

CI treats these new timing distributions as diagnostic data and enforces equivalence, cleanup and request isolation. Existing paired timing limits still apply to the architecture workloads. Compare the median of per-run P50 and P95 values over several fresh processes on an idle machine before interpreting small changes.

Use `--reverse` with `bench:browser` to swap page creation order as well as the first timed variant. Use `--updates` to time only updates on a fresh page without preceding mass mount/dispose work. The same memory probes still follow the timed portion. Report both workload orders if they differ.
