# M26c — Evaluation Integrity & Runtime Criteria Validation: Report

**Milestone:** M26c
**Branch:** `m26c-evaluation-integrity` (from the M26b baseline)
**Production scorer:** `m22-1` (`scorer.mjs`) — unchanged
**Experimental scorer:** `m22-2` (`scorer-v2.mjs`) — preserved; classification fields extended additively
**No new agent runs.** All results are offline over recorded evidence; runtime checks reconstruct apps locally.

---

## 1. Task identity improvements

`taskSetHash` was path-dependent: the harness hashed the **absolute** task-file path before the content, so the same task set produced `5B1Lz…` in this worktree and `Mu9y…` in the (now deleted) checkout that produced the corrected recordings.

New module `scripts/ai-eval/task-identity.mjs`:

- `TASK_SET_HASH_SCHEMA = 'streetui-task-set/v2'` (explicit schema version).
- `canonicalTaskSetHash(tasksDir, repoRoot)`: sha256 over the schema string, then each task file sorted by **repo-relative POSIX path** (separators normalized with `sep → '/'`), path + `\0` + exact content + `\0`.
- `legacyTaskSetHash(tasksDir)`: the exact m22-1 algorithm, kept only to identify old recordings.
- `identifyTaskSetHash(recordedHash, …)` → `canonical-v2 | legacy-absolute | unidentified`.

New recordings now carry `provenance.taskSetHash` (canonical), `taskSetHashSchema: 'streetui-task-set/v2'`, and `taskSetHashLegacy` (cross-reference). Existing recordings are never rewritten.

## 2. Hash reproducibility

- **Cross-checkout:** equal content hashed from two different temporary roots yields the **same** canonical hash and **different** legacy hashes (unit-tested).
- **Content sensitivity:** changing one byte of one task changes the canonical hash; non-task files are ignored; file order is deterministic.
- **Root spelling:** a trailing separator on `repoRoot` does not change the hash.
- Current task set: `streetui-task-set/v2` → `gQ2PXZZ0BwyDh4rMeG9u4LadATzljvVlMDbh14gdUe8`.
- **Identification of the five M26 recordings:** raw skills r1/r2 → `legacy-absolute` (matches this worktree's legacy hash); corrected skills r3 / no-skills r1/r2 → `unidentified` (legacy hash from a checkout that no longer exists). Unidentified hashes are accepted only because the task content is proven unchanged since `d994d7a7` (the only commit that touched the tasks); an identified mismatch aborts calibration.

## 3. Runtime verification architecture

`scripts/ai-eval/runtime-verify.mjs` implements the runtime layer:

1. **Reconstruction:** copy the frozen template, then overlay the recorded `sourceFiles` under `src/` with path sanitization (absolute paths and `..` escapes are rejected). Workspace StreetUI packages are linked; the original agent directory is never referenced.
2. **Client entry:** the frozen template's `index.html` has no script tag (the real builder injects one), so reconstruction injects `<script type="module" src="/src/main.ts">` exactly once.
3. **Serving:** the repo toolchain's programmatic API (`packages/cli/dist/index.js`: `resolveProject`, `createDevServer`, `buildProject`) runs the app; browser checks use `/index.html`, so no task depends on the app's own server entry rendering.
4. **Driving:** Playwright through `scripts/lib/browser-engines.mjs` (`launchBrowser`, strict engine verification, cached-binary fallback). Chromium by default, `--engines` supported.
5. **Honest outcomes:** missing Playwright / engine binary / host library → every check **BLOCKED** with the reason. Non-reproducible behaviour → **UNVERIFIABLE**. A PASS requires an executed assertion; the aggregate is FAIL if any check failed, VERIFIED only if all passed, PARTIAL for a pass+unverifiable mix.
6. **Evidence preservation:** per task and recording, `runtime/<recording>/runtime-task-<id>.json` (engine identity, browser version, URL, console/page errors with failing URLs, per-check evidence, confidence, limitations) plus a PNG screenshot on FAIL. Raw evidence stays gitignored.

Checks implemented: initial render, component text, interaction/reactive update, managed-style count, style application, navigation (URL change plus app still mounted, no reload), history-mode observation, form fill+submit, resource state, SSR entry execution of the built server output, and hydration interaction with hydration-error capture.

## 4. Task criteria results

Criteria now declare `confidence` and `limitations`, use usage-aware AST checks where possible, and can consume executed runtime results. Coverage over the five recordings (runtime subset 01/05/08 executed in Chromium):

| Status | Count |
|---|---|
| PASS | 194 |
| FAIL | 83 |
| UNVERIFIABLE | 48 |

The remaining UNVERIFIABLE rows are the runtime criteria without an executed browser result (a recording alone holds no runtime evidence), each carrying `no-runtime-evidence-in-recording`. Honest FAILs include `signal(0)` without a type argument, missing `reload()`/`serializeState()`, absent testing helpers, and real TS errors.

Runtime verification of the full task set on skills r1:

| Task | Status | Checks |
|---|---|---|
| 01 | VERIFIED | initial-render PASS |
| 02 | VERIFIED | initial-render, component-text PASS |
| 03 | PARTIAL | interactive-update UNVERIFIABLE (click executed, no text change) |
| 04 | VERIFIED | managed-style-single, style-applied PASS |
| 05 | PARTIAL | navigation PASS, history-mode UNVERIFIABLE |
| 06 | FAIL | app crashes at mount (`form.errors.get(...).name?.join is not a function`) |
| 07 | FAIL | app crashes at mount (`directoryText` accessed before initialization) |
| 08 | PARTIAL | hydration-interactive PASS, ssr-entry UNVERIFIABLE (clean exit, no stdout) |
| 09 | UNVERIFIABLE | no runtime criteria (test file; frozen template has no test runner) |
| 10 | PARTIAL | interactive-update UNVERIFIABLE |

Across the five recordings for tasks 01/05/08 (30 executed checks): 15 PASS, 9 UNVERIFIABLE, 6 FAIL. Task 01 rendered in all five runs. Skills r2 task 05 crashes at mount (`homeActive.map is not a function`) and task 08 crashes (`dom.head is not a function`) with a failing SSR entry: apps that type-check and build can still be broken at runtime, which is exactly what this layer exposes.

## 5. Build classification results

`classifyBuild` now returns `pass | implementation-failure | infrastructure-failure | timeout | process-error | unavailable` with exit code, signal, timedOut and the verbatim output preserved. Numeric scores are unchanged from `m22-1` (parity asserted in the matrix test).

| Case | Classification | Score |
|---|---|---|
| Successful build | `pass` | 3 |
| TypeScript compilation failure | `implementation-failure` | 1 |
| Missing dependency (`Cannot find module 'typescript'`) | `infrastructure-failure` | 1 |
| Missing module, app-relative (`./missing`) | `implementation-failure` | 1 |
| Build timeout | `timeout` | 1 |
| Signal termination (SIGTERM) | `timeout` | 1 |
| Process execution failure (spawn ENOENT) | `process-error` | null |
| Infrastructure failure (`npm ERR! enoent`) | `infrastructure-failure` | 1 |
| Warning-only non-zero build | `implementation-failure` | 2 |
| Skipped | `unavailable` | null |

All 50 recorded builds classify `pass`; the other classes are covered by the synthetic matrix with `m22-1` numeric parity.

## 6. m22-1 versus m22-2 comparison

Identical recordings, both scorers:

- **SSR false-positive correction:** the only numeric change is task 08 `api 1 → 3` in all five recordings.
- **JSX detection:** AST `Jsx*` nodes; SSR HTML strings in template literals are never flagged (tested).
- **Internal import detection:** AST import declarations plus dynamic `import()`/`require()` (tested).
- **TypeScript diagnostics:** identical numeric bands on every row; structured `{code, file, line, column, severity}` records added (75 error diagnostics in the evidence set; top codes TS2339 19, TS2353 15, TS2345 15).
- **Build classification:** numeric parity on every recorded build result (all pass) and on the synthetic matrix.
- **Criteria coverage:** extended and runtime-aware (§4).
- **Replay compatibility:** all five recordings replay through the untouched harness path with totals 81, 80, 86, 81, 84.
- **Historical score reproducibility:** replayed totals equal the M26b calibration totals. The M26 effectiveness report's §5 no-skills split (82/83) does not match replay of the corrected recordings (81/84); the pair mean is identical (82.5) and the M26 conclusion is unaffected, but the per-run bookkeeping should be corrected in a future update.

Mean run scores: skills 82.33 → 84.33 (n=3), no-skills 82.50 → 84.50 (n=2), delta unchanged at −0.17.

## 7. Recording compatibility

- The v2 recording schema is unchanged; no historical recording was rewritten or deleted.
- Old recordings stay readable: replay validates tasks/sources, not provenance.
- Legacy hashes are preserved verbatim and identified per recording (§2).
- `m22-1` replay, rescored-recording replay, and stored-score replay all pass their tests.

## 8. Outstanding limitations

- **Runtime checks are behavioural, not semantic.** A click that changes text does not prove the intended feature; each check carries confidence and limitations. Dev-server pages exercise client-side mounting, not true SSR adoption, so hydration is observed indirectly (interaction plus hydration-error capture).
- **Recordings capture code files only** (`.ts/.tsx/.js/.jsx` under `src/`). Non-code assets an agent added (CSS, JSON) are absent from reconstruction; the observed runtime failures were all JavaScript defects, but an asset-dependent app could fail for this reason.
- **Legacy hashes from vanished checkouts stay `unidentified`**; task identity then rests on git content evidence.
- **`.ts` React-escape boundary:** a `.ts` file cannot legally hold JSX; React-style escapes are caught only via `createElement`/`jsx`/`jsxs`/`jsxDEV` or a `react` import.
- **TSX ambiguity:** generic arrow assertions can parse as JSX in `.tsx`; StreetUI sources are `.ts`, so the impact on this evidence set is nil.
- **Runtime engine availability is environmental:** BLOCKED results are recorded with reasons, never counted as passes. Only Chromium was executed here.
- **M26 report discrepancy:** no-skills per-run totals differ (82/83 vs replayed 81/84; mean 82.5 identical).

## 9. Scorer adoption recommendation

**APPROVED FOR FUTURE ADOPTION**, unchanged from M26b and re-confirmed by the M26c adoption block:

- Only task 08 changed, in all five recordings.
- TypeScript, build and `maxScore` parity on every other row.
- Replay succeeds and reproduces the calibration totals for every recording.

Production scoring stays `m22-1`. Promoting `m22-2` requires a separate approval and a milestone that re-records or switches the production scorer; the runtime layer and criteria engine can be adopted independently because neither feeds `scoreResult.total`.

### Reproduction

```bash
node --test scripts/ai-eval/*.test.mjs
node scripts/ai-eval/calibrate.mjs \
  --recording benchmarks/results/ai-eval/m26-codex-skills-r1-recording.json \
  --recording benchmarks/results/ai-eval/m26-codex-skills-r2-recording.json \
  --recording benchmarks/results/ai-eval/m26-codex-skills-r3-recording \
  --recording benchmarks/results/ai-eval/m26-codex-no-skills-r1-recording \
  --recording benchmarks/results/ai-eval/m26-codex-no-skills-r2-recording \
  --out benchmarks/results/ai-eval/calibration-m26c-final \
  --runtime --runtime-tasks 01,05,08 --engines chromium --verify-adoption
node scripts/ai-eval/runtime-verify.mjs \
  --recording benchmarks/results/ai-eval/m26-codex-skills-r1-recording.json \
  --engine chromium --out benchmarks/results/ai-eval/runtime-full
```

Committed evidence: `docs/ai-evidence/m26c-scoring-calibration.json` (redacted, relative paths). Raw runtime evidence stays under the gitignored `benchmarks/results/ai-eval/`.
