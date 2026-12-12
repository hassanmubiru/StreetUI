# M26b — Experimental Scorer `m22-2` & Offline Calibration: Report

**Milestone:** M26b — Scoring Calibration
**Branch:** `m26b-scoring-calibration` (from `main` @ `67c607fd`)
**Production scorer:** `scripts/ai-eval/scorer.mjs` (`m22-1`) — **unchanged**
**Experimental scorer:** `scripts/ai-eval/scorer-v2.mjs` (`m22-2`) — calibration only, not adopted
**Evidence base:** the five M26 Codex live recordings (corrected for skills r3 / no-skills r1·r2, raw for skills r1·r2)
**No new agent runs.** All numbers below are offline re-scores of recorded evidence.

---

## 1. Adoption decision

**APPROVED FOR FUTURE ADOPTION.**

The calibration evidence meets the decision rule exactly:

- The **only** numeric changes are task 08 `api 1 → 3` in all five recordings (the documented SSR-HTML-as-JSX false positive).
- Every other task score is **identical** between `m22-1` and `m22-2` (45 of 50 task rows unchanged; 5 changed, all task 08).
- All test suites are green (`m22-1` 30/30 including its untouched assertions, plus 20 new `m22-2`/criteria tests).

Production remains `m22-1`; adopting `m22-2` requires a future milestone (re-recording or a scorer-version switch), per the plan's out-of-scope boundary.

## 2. What changed and why

`m22-1` detects JSX with a regex that includes a bare closing-tag alternative `<\/[A-Za-z]`. In SSR tasks the agent writes ordinary HTML inside template literals (`</head>`, `</body>`, `<div id="app">`), which the regex counts as JSX and caps API correctness at 1.

`m22-2` parses each source with the TypeScript compiler API and flags actual `JsxElement` / `JsxSelfClosingElement` / `JsxOpeningElement` / `JsxFragment` / `JsxAttribute` nodes. Template-literal content is a string token, so HTML strings cannot be flagged. React-style escapes in `.ts` files are still caught via `React.createElement(`/`jsx(`/`jsxs(`/`jsxDEV(` calls or a `react` import. Internal `@streetui/*` imports and the `compile(` requirement for tasks 01/08 are checked on the AST as well.

Calibration result for task 08 (all five runs): `api 1 → 3`, e.g. `7/9 → 9/9` (skills r1), `6/9 → 8/9` (skills r2), `7/9 → 9/9` (skills r3), `6/9 → 8/9` (no-skills r1), `7/9 → 9/9` (no-skills r2).

## 3. Per-recording totals

| Recording | Condition | m22-1 total | m22-2 total | Changed |
|---|---|---|---|---|
| skills r1 (raw) | skills | 81/90 | 83/90 | task 08 |
| skills r2 (raw) | skills | 80/90 | 82/90 | task 08 |
| skills r3 (corrected) | skills | 86/90 | 88/90 | task 08 |
| no-skills r1 (corrected) | no-skills | 81/90 | 83/90 | task 08 |
| no-skills r2 (corrected) | no-skills | 84/90 | 86/90 | task 08 |

## 4. Restated M26 conclusion under corrected scores

| Scorer | Skills mean (n=3) | No-skills mean (n=2) | Delta |
|---|---|---|---|
| `m22-1` (as published) | 82.33 | 82.50 | −0.17 |
| `m22-2` (task-08 corrected) | 84.33 | 84.50 | −0.17 |

The correction raises both conditions equally (task 08 gained +2 in every run of both conditions), so the **skills delta is unchanged at −0.17**. The M26 conclusion stands: on this task set the scorer cannot distinguish skills-on from skills-off, and the correction removes a systematic false positive without changing that measurement result.

## 5. TypeScript diagnostic analysis (recorded evidence, `m22-2` parser)

75 error diagnostics across the 50 recorded task runs. Distribution by code:

| Code | Count | Meaning |
|---|---|---|
| TS2339 | 19 | Property does not exist on type |
| TS2353 | 15 | Object literal: unknown property |
| TS2345 | 15 | Argument of type not assignable |
| TS2561 | 7 | Object literal: did you mean… |
| TS2305 | 6 | Module has no exported member |
| TS7006 | 6 | Parameter implicitly has `any` |
| TS2554 | 4 | Expected N arguments, got M |
| TS2322 | 3 | Type not assignable |

The dominant codes are wrong/unknown StreetUI property names and argument shapes, which is exactly the class of error the task set is meant to expose. `m22-2` keeps `m22-1`'s bands (0 → 3, 1–5 → 2, 6+ → 1) and adds structured `{code, file, line, column, message, severity}` records; calibration confirmed identical numeric TS scores to `m22-1` on every row.

## 6. Build classification analysis

All 50 recorded builds classified `pass` (exit 0). No timeout or infrastructure-failure samples exist in the M26 evidence, so those classifier branches are covered only by synthetic tests (see `scorer-v2.test.mjs`), not by live evidence.

## 7. Task criteria coverage

325 criterion evaluations across the 5 recordings:

| Status | Count |
|---|---|
| PASS | 195 |
| FAIL | 80 |
| UNVERIFIABLE | 50 |

The 50 UNVERIFIABLE rows are exactly the 10 `runtime` criteria × 5 recordings: a recording holds no browser execution, so click/render/hydration behaviour is honestly unverifiable offline. Remaining FAILs were audited against the sources and are genuine, e.g. `signal(0)` without a type argument, missing `resource().reload()` / `serializeState()`, absent testing helpers (`findByRole`, `waitFor`, `flushUpdates`), and real TS errors. Two criteria were corrected during calibration because they checked only free-function calls: `router.navigate(...)` and `renderer.hydrate(...)` are receiver calls (`05-navigate`, `08-hydrate` now accept either shape).

## 8. Limitations

- **`taskSetHash` is path-dependent.** The harness hashes absolute task-file paths, so identical task content yields different hashes from different checkouts (this worktree `5B1Lz…`, corrected recordings `Mu9y…` from a checkout path that no longer exists). This calibration verifies task-set identity by content instead (content hash `jdrxRFtn…`, unchanged since `d994d7a7`, the only commit that touched the tasks). A future milestone should hash repo-relative paths.
- **`.ts` React-escape boundary.** A `.ts` file cannot legally contain JSX, so real JSX written there is not seen as JSX nodes; it is caught only through the React-escape heuristics. This is documented, not hidden.
- **TSX ambiguity.** A generic arrow type assertion such as `<T>(x) => x` can parse as JSX in `.tsx`; StreetUI sources are `.ts`, so the impact on this evidence set is nil.
- **Criteria strictness.** Static criteria verify AST usage, not behaviour; runtime criteria stay UNVERIFIABLE until a live browser runner exists.
- **No registry/GitHub CI evidence.** Local offline calibration only.

## 9. Reproduction

```bash
node scripts/ai-eval/calibrate.mjs \
  --recording benchmarks/results/ai-eval/m26-codex-skills-r1-recording.json \
  --recording benchmarks/results/ai-eval/m26-codex-skills-r2-recording.json \
  --recording benchmarks/results/ai-eval/m26-codex-skills-r3-recording \
  --recording benchmarks/results/ai-eval/m26-codex-no-skills-r1-recording \
  --recording benchmarks/results/ai-eval/m26-codex-no-skills-r2-recording \
  --out benchmarks/results/ai-eval/calibration-m26b
node --test scripts/ai-eval/*.test.mjs
```

The redacted calibration output is committed at `docs/ai-evidence/m26-scoring-calibration.json`; raw outputs stay gitignored under `benchmarks/results/ai-eval/`.
