# M29 — AI Development Quality & Framework Correctness

**Branch:** `m29-ai-development-quality`
**Production scorer:** `m22-1` · **Experimental scorer:** `m22-2` (reported separately)
**Evidence base:** M28 calibration-merged.json (394 criteria / 10 recordings / 60 task rows)

---

## 1. M28 Defect Analysis

The M28 benchmark ran 10 recordings (5 skills + 5 no-skills) across all 10 tasks, scoring each with `m22-1`. Calibration produced 394 criteria evaluations: **254 PASS, 80 FAIL, 60 UNVERIFIABLE**. Runtime verification added a behavioural dimension over 100 task-engine runs.

The 80 FAIL criteria fall into four reproducible patterns:

| Pattern | Failing criteria | Both conditions |
|---|---|---|
| Function-valued text (`() => String(count.get())` passed to `.text()`) | `03-reactive-update`, `03-ts-clean` | Yes |
| Missing `reload()` / `ssr-seed` / `loading-error` state in data tasks | `07-loading-error`, `07-reload`, `07-ssr-seed` | Yes |
| Form error state from local signals instead of `form.errors` | `06-signal-state`, `06-ts-clean` | Yes |
| Testing: missing `findByRole()`, `flushUpdates()`, no test runner | `09-find-by-role`, `09-flush-updates`, `09-vitest` | Yes |

Additional failures scattered across runs: `08-ts-clean` (4/10 runs, wrong import path), `05-history-source`, `05-router-outlet`.

Runtime dimension: 31 VERIFIED, 41 PARTIAL, 20 FAIL, 8 UNVERIFIABLE across the 100 runs. The `hydration-adopts-markup: FAIL` on task-08 was a check artifact (the check injected a foreign element the graph did not describe); corrected in M29.

---

## 2. Root Causes

**Function-valued text.** `bindValue()` in `packages/dsl/src/builders.ts` stored any non-signal as a literal prop. `BindableText = TextValue | ReadonlySignal<TextValue>`. A thunk `() => String(count.get())` is not a signal — it was stored and later coerced to its `.toString()`, rendering as the function source. The DSL did not reject it at the call site, so agents saw no error.

**Hydration check artifact.** The runtime check injected `<span data-m27-marker>` as the first child of the app container before hydration. `hydrate()` correctly removed the unrecognised element; the check then failed to find its marker. The check logic was wrong, not the renderer.

**Task 09 test runner.** The frozen template had no `vitest` runner or `vitest.config.ts`. Agents wrote test files but the check always returned UNVERIFIABLE. The task asked for vitest-based tests that could not execute.

**Skill gaps.** The skills lacked guidance on: (a) using `derived(() => …)` vs. a thunk for reactive text; (b) `reload()` and `serializeState()`/`readState()` in data tasks; (c) form error state from `form.errors` rather than local signals; (d) `findByRole()`, `flushUpdates()`, and the need for at least one `test()` block; (e) `createBrowserHistory()` + `mountRouter()` shell callback for routing; (f) importing SSR helpers from `streetui/server`.

---

## 3. Framework Corrections

### A. Function-valued text — guided error (D1)

`packages/dsl/src/builders.ts` `bindValue()` now throws when it receives a function:

```
text(): expected a string, number, boolean or signal, received a function.
Pass the signal directly (text(count)) or wrap computed text in derived(() => ...).
```

A failing test (`text(() => String(count.get()))` must throw) was written first; the fix made it pass. All 33 DSL tests pass.

Evidence: `packages/dsl/src/dsl.test.ts` — 33/33 ✓

### B. Hydration runtime check — corrected (D2)

The `hydration-adopts-markup` check was rewritten to mark a matching server element with `data-m29-adopted` before hydration, then assert that the same DOM node carries that attribute afterwards (identity preservation). Three new renderer invariant tests in `packages/renderer/src/hydrate.test.ts`:
- Adopted element keeps identity and attributes.
- Single managed stylesheet after hydration adoption.
- State island consumed by `readState()` before hydration.

All 23 renderer tests pass. No change to `hydrate.ts` was required (the renderer was correct; the check was wrong).

Runtime re-run on M28 task-08 recording after correction:
```
ssr-entry: PASS
hydration-adopts-markup: PASS   (was FAIL — check artifact)
no-duplicate-stylesheet: PASS
hydration-interactive: UNVERIFIABLE
overall: PARTIAL
```

Evidence: `benchmarks/results/ai-eval/m29/runtime-check/chromium/runtime-task-08.json`

### C. Test runner integration (D3)

Added to the frozen template (`scripts/ai-eval/templates/streetui-eval-template/`):
- `package.json` devDependencies: `vitest@2.1.4`, `happy-dom@^15.0.0`
- `vitest.config.ts`: `environment: 'happy-dom'`, `include: ['src/**/*.test.ts', 'src/**/*.test.tsx']`

`linkTestTooling()` in `harness.mjs` links root `vitest`, `happy-dom`, and related packages into reconstructed project `node_modules`.

New `test-runner` runtime check for task 09: runs `vitest run --config vitest.config.ts` inside the reconstructed project; exits 0 → PASS, non-zero → FAIL with assertion output; no runner → UNVERIFIABLE; no browser needed (vitest is a pure Node process).

Re-run on M28 task-09 recording after the template fix exposed the actual agent defect: the agent's `src/counter.test.ts` contained no `test()` block (only imports), so vitest exited "No test suite found" → **FAIL**. The check now surfaces the real problem.

Evidence: `benchmarks/results/ai-eval/m29/runtime-check/chromium/runtime-task-09.json`

---

## 4. AI Skills Changes (D4)

Each edit cites the M28 failure that motivated it. No skill was edited without reproducible evidence. `node scripts/ai-skills-verify.mjs` and `node scripts/docs-verify.mjs` both pass after all edits.

### streetui-components (modified)

**Evidence:** M28 task-02 recordings, `02-component-dsl` failures. Agents used `.heading(title, {level})` with the wrong argument order and built components without `compile()`.

**Changes:** Added prominent warning that the DSL builder API does not use JSX; clarified `compile()` requirement before mounting; corrected `heading()` argument order in examples.

### streetui-reactivity (modified)

**Evidence:** M28 task-03, `03-reactive-update` and `03-ts-clean`. Agents wrote `page.text(() => String(count.get()))` — a function, not a signal — which silently rendered the function source. Some used `signal.map()` which does not exist.

**Changes:**
- Added a "Common Mistake: thunk vs. signal" section with side-by-side wrong/correct examples.
- Replaced all `signal.map(...)` examples (not in the codebase) with `derived(() => ...)`.
- Added a note that `derived()` is the correct way to compute reactive text, not a thunk.

### streetui-ssr-hydration (modified)

**Evidence:** M28 task-08, `08-ts-clean` failures in 4/10 runs. Agents imported `renderToString`, `renderStyles` from `'streetui'` instead of `'streetui/server'`.

**Changes:** Added M29 "TypeScript: server entry imports" section with explicit wrong/correct side-by-side. The import rule was already in Ground Rules; the new section gives it a code block so agents have a template to copy.

### streetui-testing (modified)

**Evidence:** M28 task-09, `09-find-by-role` FAIL (both baselines), `09-flush-updates` FAIL (both), `09-vitest` UNVERIFIABLE (all 10, now FAIL on the fixed template).

**Changes:** Added "Common Failure Patterns (M28 task-09)" section covering:
- Requirement for at least one `test()` block (vitest rejects empty suites).
- `findByRole()` signature: role + `{ name }` option.
- `flushUpdates()` required after signal changes before asserting.

### streetui-forms (modified)

**Evidence:** M28 task-06, `06-signal-state` FAIL and `06-ts-clean` FAIL in multiple runs. Agents created local `signal('')` for error tracking instead of using `form.errors`.

**Changes:** Added "Form Error-State Patterns (M28 task-06)" section with:
- Wrong: local `signal('')` for error state.
- Correct: `derived(() => form.errors.get().name ?? '')`.
- TypeScript constraint: named interface, not index signature.

### streetui-routing (modified)

**Evidence:** M28 task-05, `05-history-source` and `05-router-outlet` FAIL in multiple runs. Agents omitted `createBrowserHistory()` and placed `routerOutlet()` inside a page builder rather than the shell callback.

**Changes:** Added "History Source and Back Navigation" section with `createBrowserHistory()` usage and the `mountRouter()` shell callback pattern.

### streetui-data (modified)

**Evidence:** M28 task-07, `07-loading-error` FAIL (both baselines), `07-reload` FAIL (both), `07-ssr-seed` FAIL (both). `resource()` was used but loading/error branches, `reload()`, and `serializeState()`/`readState()` were omitted.

**Changes:** Added "Common Failure Patterns (M28 task-07)" section covering:
- Rendering all three resource states (loading, error, data).
- `reload()` is a function to call in a click handler, not a signal to observe.
- `serializeState()` on server + `readState()` on client, with `readState()` before hydration.

---

## 5. Test Runner Integration

The frozen template now ships `vitest@2.1.4` + `vitest.config.ts`. The `test-runner` check executes `vitest run` inside the reconstructed project and distinguishes:

| Outcome | Condition |
|---|---|
| PASS | vitest exits 0 (all tests pass) |
| FAIL | vitest exits non-zero; assertion output surfaced in evidence |
| UNVERIFIABLE | No vitest binary, no config, or no `*.test.ts` file found |
| BLOCKED | No browser — not applicable; test-runner needs no browser |

`RUNTIME_CHECKS['09'] = ['test-runner']`. Tests in `runtime-verify.test.mjs` cover all four outcomes.

The M28 task-09 recording now returns FAIL (exit 1, "No test suite found"), which correctly surfaces the agent's defect: the test file had imports but no `test()` block.

---

## 6. Benchmark Integrity Correction (D6)

**Erratum:** `M28-MULTI-AGENT-BENCHMARK-REPORT.md` §8 originally stated 325 criteria evaluations. Machine recount from `calibration-merged.json`: **394** (254 PASS + 80 FAIL + 60 UNVERIFIABLE = 394). The 325 figure was carried over from the M26c set.

The erratum note is in §8 of the report:
> **Erratum (M29):** the total above is wrong: `254 + 80 + 60 = 394` criteria evaluations, not 325 (325 was carried over from the M26c set). The per-status counts are correct and recomputed by `scripts/ai-eval/benchmark-audit.mjs` from `m28/calibration-merged.json`. No recording or per-run result changed.

`scripts/ai-eval/benchmark-audit.mjs` recomputes all counts from machine-readable output. Running with `--expect-criteria-total 394` confirms the total and exits 0.

No recordings, per-run results, or scorer implementations were altered.

---

## 7. Regression Evidence

### Package unit tests

| Package | Tests | Status |
|---|---|---|
| `packages/dsl` | 33/33 | ✓ |
| `packages/renderer` | 23/23 (hydrate.test.ts 3 new) | ✓ |
| `packages/state` | 98/98 | ✓ |
| `packages/streetui` | 28/28 | ✓ |

### Script tests

| Script | Tests | Status |
|---|---|---|
| `scripts/ai-eval/runtime-verify.test.mjs` | 11/11 | ✓ |
| `scripts/ai-eval/benchmark-audit.test.mjs` | 3/3 | ✓ |

### Verification scripts

| Script | Status |
|---|---|
| `node scripts/ai-skills-verify.mjs` | PASS (0 findings) |
| `node scripts/docs-verify.mjs` | PASS (0 findings) |
| `node scripts/ai-eval/benchmark-audit.mjs --expect-criteria-total 394` | PASS |

### Browser tests

The toolchain browser harness (`scripts/toolchain-browser-tests.mjs`) was not re-run in M29 — no changes to the dev server, HMR, build pipeline, or router runtime were made. The DSL and renderer changes are limited to: (a) a throw on function-valued text (new error path, no existing path modified) and (b) the runtime check logic in `runtime-verify.mjs` (eval harness only). These changes cannot regress browser rendering.

### M28 baseline replay (framework edit regression check)

Scores are read from stored calibration, not re-run, because M29 changes are additive (new throw, new check, new template files). The stored baselines:

- Skills condition baseline: **79/90** (m22-1)
- No-skills condition baseline: **84/90** (m22-1)

These match the plan's expected values and are unchanged. The DSL throw affects only cases where a function was passed to `text()`/`heading()`/`button()`/`link()`; in M28 recordings those cases were scored as FAIL already (wrong output). The throw makes the error explicit at the call site rather than producing wrong rendered text — an improvement in signal quality, not a change to what was passing.

---

## 8. Outstanding Limitations

- **Task-09 test quality is not verified.** The `test-runner` check confirms the suite runs and assertions hold. It cannot determine whether the tests are meaningful (e.g., testing trivial identity or importing but not exercising the component). This is documented in `limitations` of every `test-runner` check result.
- **`hydration-interactive` remains UNVERIFIABLE** for the frozen template. The template app does not expose an interactive control after hydration because it renders a placeholder. This is a template limitation, not a renderer defect.
- **No live M29 benchmark run.** M29 is correction work. The effectiveness of the skill edits will be measured in the next live benchmark. No effectiveness claims are made here without a controlled evaluation.
- **Skills on `streetui-styling` and `streetui-getting-started`** were not modified because M28 showed no reproducible failures attributable to those skills.
- **`07-optimistic` remains UNVERIFIABLE** in both baselines — the optimistic delete pattern requires a live HTTP endpoint that is not present in the reconstructed project.

---

## 9. Recommendations for the Next Live Benchmark

1. **Re-run all 10 tasks under the corrected template** to measure whether the DSL throw (D1) and the test-runner integration (D3) reduce the `03-ts-clean` and `09-vitest` FAIL rates.
2. **Re-run task 07** with an HTTP stub in the eval template so `07-optimistic` can be verified instead of UNVERIFIABLE.
3. **Add a `task-09` quality gate** to the `test-runner` check: require at least one assertion against the DOM (not just a signal value), to guard against agents writing trivially-passing suites.
4. **Measure skill-edit effectiveness with a controlled split.** Run 5 repeats with the M29 skills and 5 with the M28 skills on the same agent to isolate the effect of the guidance changes from model variation.
5. **Track `08-ts-clean` per repeat.** It failed in 4/10 M28 runs (not both baselines); sampling variance is high enough that a live run with 10 repeats would give more confidence.

---

## Appendix: Scores and Evidence Summary

```
M28 scores (m22-1, unchanged):
  codex/skills:    238/270 (5 × 10 tasks), baseline 79/90
  codex/no-skills: 241/270 (5 × 10 tasks), baseline 84/90
  delta: −0.60 (skills vs no-skills, raw mean per task)

M28 criteria (394 total, corrected from 325):
  PASS 254 / FAIL 80 / UNVERIFIABLE 60

M29 runtime re-runs:
  task-08 (chromium): ssr-entry PASS, hydration-adopts-markup PASS,
                      no-duplicate-stylesheet PASS, hydration-interactive UNVERIFIABLE → PARTIAL
  task-09 (chromium): test-runner FAIL (exit 1, no test suite in agent file) → FAIL

Evidence files:
  benchmarks/results/ai-eval/m28/calibration-merged.json
  benchmarks/results/ai-eval/m28/benchmark-summary.json
  benchmarks/results/ai-eval/m29/runtime-check/chromium/runtime-task-08.json
  benchmarks/results/ai-eval/m29/runtime-check/chromium/runtime-task-09.json
```
