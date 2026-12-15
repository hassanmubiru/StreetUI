# M26 — Experimental Scorer `m22-2` & Offline Calibration: Implementation Plan

**Milestone:** M26b — Experimental Scorer m22-2 & Offline Calibration
**Branch:** `m26b-scoring-calibration` (from `main` @ `6de20f3f`)
**Production scorer:** `scripts/ai-eval/scorer.mjs` (`m22-1`) — **FROZEN, untouched**
**Evidence base:** the five M26 Codex live recordings (gitignored, present locally) + committed summary `docs/ai-evidence/m26-benchmark-summary.json`
**No new agent runs.** Everything is offline calibration over recorded evidence.

---

## Verified context

- `scorer.mjs` `m22-1`: regex JSX scan (`/<\/[A-Za-z]|className=|onClick=|onChange=|return </`), `@streetui/*` import check, `compile(` required only for tasks 01/08; TS bands by `error TS\d+` count; build text heuristic. (read this session)
- Known defect (from M26 audit, live evidence): the JSX regex matches `</head>`/`<div id="app">` inside template-literal SSR HTML in `server.ts` → task 08 scored `api=1` in all five runs. This is the primary false positive m22-2 must fix.
- Recordings: v2 schema, per task store `agentResult`, `typecheckResult`, `buildResult`, `sourceFiles[{path,content}]`, `sourceModified`; rescored suites also store `scoreResult`. Provenance has `taskSetHash`, `promptRevision`, `skillRevision`, `condition`, `scorerVersion: m22-1`.
- `typescript` is resolvable from `scripts/` via root `node_modules` (repo already uses the TS compiler API in `packages/cli/src/toolchain/transform/typescript.ts`).
- Harness/recorded-replay path (`harness.mjs` `loadRecording` + internal `scoreTask`) must keep working unchanged (v1/v2 compatibility, M25 `sourceModified` guard).

## Design decisions (resolved from the spec; no user questions needed)

### D1. m22-2 lives in a new isolated module
`scripts/ai-eval/scorer-v2.mjs` exports `SCORER_V2_VERSION = 'm22-2'`, `scoreApiSourcesV2(taskId, sources)`, `analyzeTypeScript(result)` → `{score, diagnostics: [{code, file, line, column, message, severity}], rawCount}`, `classifyBuild(result)` → `{score, classification: 'pass'|'implementation-failure'|'infrastructure-failure'|'timeout', signal, timedOut}`, and `scoreTaskV2(task)` (same 0–3 bands and null-for-skipped semantics as m22-1). Production `scorer.mjs` is not modified, not re-exported from, not imported by v2 logic (v2 may import nothing from it).

### D2. Syntax-aware JSX detection (A)
Use the TypeScript compiler API per source file:
- Parse with `ts.createSourceFile(name, content, ts.ScriptTarget.Latest, /*setParentNodes*/ true, kind)` where kind is `TSX` for `.tsx`, `TS` otherwise.
- JSX detection = presence of `JsxElement`, `JsxSelfClosingElement`, `JsxOpeningElement`, or `JsxAttribute` nodes (this inherently cannot fire inside template/string literals; `</head>` in SSR HTML is a string token, never a JSX node). React-style `className="…"` / event-handler attributes are caught as `JsxAttribute`s named `className`/`onClick`/etc.
- DSL object properties (`onClick: () => …`) are PropertyAssignment nodes — never flagged.
- `.ts` files cannot legally contain JSX (TS kind); for React-style escapes also flag `React.createElement(`/`jsx(`/`jsxs(` call expressions or a react import — this keeps "React-style" detection without inventing risks. Documented as the AST boundary.
- Preserve: internal `@streetui/*` import check (AST import declarations, not regex), `compile(` requirement for tasks 01/08 (AST call-expression check on identifier `compile`).
- Scoring bands unchanged: internal import or JSX → 1; missing compile (01/08) → 2; else 3; no sources → 0.

### D3. TypeScript diagnostics (B)
Bands unchanged (0 → 3; 1–5 → 2; 6+ → 1; skipped/unavailable → null). Add structured diagnostics parsed from `error TS(\d+)\((\d+),(\d+)\): (rest)` plus file path and `severity: 'error'` (warnings `warning TS…` captured with severity `'warning'`, not scored). Timeout/ENOENT behavior identical to m22-1.

### D4. Task Criteria Coverage (C)
New `scripts/ai-eval/criteria.mjs`: a registry of explicit criteria for tasks 01–10. Each criterion: `{id, taskId, description, evidence: 'static-api'|'type-level'|'structural'|'runtime', method, verify(sourceIndex, diags, files) → 'PASS'|'FAIL'|'UNVERIFIABLE', evidenceLocation}`.
- `static-api`: AST-verified usage (imported binding actually invoked / referenced), not mere name presence.
- `type-level`: derived from structured TS diagnostics for the specific file/API when applicable.
- `structural`: required files exist (e.g. `src/main.ts`, `src/server.ts`).
- `runtime`: offline recordings cannot execute a browser; such criteria return `UNVERIFIABLE` with reason `no-runtime-evidence-in-recording` (honest default; the field exists so a future live-runner can fill it).
Coverage is reported **separately** (`criteriaCoverage` per task and per run); it never feeds `scoreResult.total` and never alters production scores.

### D5. Build classification (D)
m22-2 classifier: `pass` (exit 0); `timeout` (timedOut or signal); `infrastructure-failure` (non-zero with npm/tsc ENOENT patterns like `npm ERR! enoent`, `Cannot find module 'typescript'`, missing bin); else `implementation-failure` (non-zero). Stdout/stderr kept verbatim in the analysis object. m22-1's numeric output for the same result must equal m22-2's numeric output in calibration runs except where the m22-1 text heuristic was the *only* difference — differences get itemized, not hidden.

### D6. Calibration tool
New `scripts/ai-eval/calibrate.mjs`:
1. `--recording <path>` (repeatable), `--out <dir>` (default `benchmarks/results/ai-eval/calibration-<ts>/`).
2. Pre-execution verification: SHA-256 of each recording file recorded into `manifest.json` (no pre-stored hashes exist; the manifest establishes them now); `provenance.taskSetHash` must equal the hash of current `scripts/ai-eval/tasks/*.md`; `provenance.scorerVersion` must be `m22-1`; abort otherwise.
3. For every task in every recording: score with m22-1 (mirroring harness `scoreTask` semantics incl. `sourceModified`) and with m22-2; run criteria coverage; emit per-task rows `{taskId, m22_1: {api,ts,build,total}, m22_2: {...}, changed: bool, reason, criteria}`.
4. Never writes to existing reports/recordings; outputs `calibration.json` + a generated markdown diff table. A redacted copy of `calibration.json` is committed under `docs/ai-evidence/` (per M26 convention); raw outputs stay gitignored.

### D7. Regression tests (§4)
New `scripts/ai-eval/scorer-v2.test.mjs` + `criteria.test.mjs` with synthetic sources/results covering: SSR HTML strings (not flagged), real JSX element + attributes (flagged), React `className` attr (flagged), DSL `onClick:` property (not flagged), internal import (flagged), missing required compile on 01/08, untouched template (`sourceModified=false` → 0/null semantics), TS diagnostic counting/bands + structured fields, build pass/fail/timeout/infrastructure classification, and v1/v2 recording replay compatibility via the existing harness recorded-mode path (reuse `harness.test.mjs` fixtures — harness untouched so these must stay green).

### D8. Calibration report (§5)
`M26-SCORING-CALIBRATION-REPORT.md`: m22-1 vs m22-2 per task per recording (all 5 suites), changed classifications itemized with reasons (expected: task 08 `api 1 → 3` in all runs; skills delta recomputed under m22-2), TS diagnostic analysis (codes/counts distribution from recordings), build classification analysis, criteria coverage tables, unresolved limitations (e.g. `.ts` React-escape detection boundary, runtime criteria UNVERIFIABLE offline), and the §6 adoption decision with rationale.

### D9. Adoption decision (§6)
Decided by calibration evidence, in this order of preference:
- **APPROVED FOR FUTURE ADOPTION** if the only numeric changes are corrections of the documented task-08 false positive (and equivalent literal-in-string cases), with every other task score identical between scorers, and all tests green.
- **REQUIRES FURTHER CALIBRATION** if m22-2 shifts any non-task-08 score or leaves criteria coverage ambiguous.
- **REJECTED** if m22-2 introduces new false positives/negatives on the evidence set.
Production stays `m22-1` regardless; adoption requires a future milestone.

## Task list for the implementation agent

1. Branch `m26b-scoring-calibration` from `main`; confirm 28/28 tests + `docs/ai-evidence/m26-benchmark-summary.json` present.
2. Write `scripts/ai-eval/scorer-v2.mjs` (D1–D3, D5).
3. Write `scripts/ai-eval/criteria.mjs` (D4) with the 10-task registry.
4. Write `scripts/ai-eval/scorer-v2.test.mjs` + `criteria.test.mjs` (D7); run with the existing 28 tests (expect 28 + new, all green).
5. Write `scripts/ai-eval/calibrate.mjs` (D6); run it against the five M26 recordings (raw `*-recording.json` and corrected `*-recording/recording.json` — use the corrected ones for skills r3 / no-skills r1/r2 plus raw skills r1/r2, mirroring the M26 summary inputs).
6. Generate `M26-SCORING-CALIBRATION-REPORT.md` (D8) from real output; commit the redacted `calibration.json` under `docs/ai-evidence/`.
7. Verify harness recorded replay + full test suite still green; verify `git diff` shows **no changes** to `scorer.mjs`, `harness.mjs`, template, or existing reports.
8. Commit, push, open PR.

## Risks / edge cases

- TSX ambiguity (`<T>(x)=>x`): genuine TSX parse behavior; StreetUI sources are `.ts`, so impact is nil on this evidence set; documented.
- Criteria strictness: over-strict criteria would flood FAIL; calibrate against the five known-good runs first and mark ambiguous criteria UNVERIFIABLE rather than guessing (explicitly allowed by spec).
- Recording hash manifest: no prior hashes exist; the calibration manifest is the first anchor (stated in the report).
- Task-08 correction will raise skills/no-skills means (both conditions equally) — the report must restate the M26 conclusion under corrected scores rather than silently replacing it.

## Out of scope
- Any change to `scorer.mjs`, harness scoring path, template, tasks, or CI.
- New agent executions or new recordings.
- Promoting m22-2 into production.
