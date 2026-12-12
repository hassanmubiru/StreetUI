# M26c — Evaluation Integrity & Runtime Criteria Validation: Implementation Plan

**Milestone:** M26c
**Branch:** `m26c-evaluation-integrity` from the M26b baseline (`m26b-scoring-calibration` @ `e87284ea`; if PR #22 has merged by implementation time, branch from `main`)
**Production scorer:** `scripts/ai-eval/scorer.mjs` (`m22-1`) — **preserved, unchanged**
**Experimental scorer:** `scripts/ai-eval/scorer-v2.mjs` (`m22-2`) — preserved; only additive classification fields change
**Evidence base:** the five M26 Codex recordings (raw skills r1/r2, corrected skills r3 / no-skills r1/r2)
**No new agent runs.** Everything is offline over recorded evidence; runtime checks reconstruct apps locally.

---

## Verified context

- `taskSetHash` is path-dependent: `harness.mjs` `hashFiles()` hashes the absolute task-file path before the content, so this worktree yields `5B1Lz…` while corrected recordings carry `Mu9y…` from a checkout path that no longer exists. Content is identical (unchanged since `d994d7a7`, the only commit that touched `scripts/ai-eval/tasks`).
- Browser infrastructure exists: `playwright` + `@playwright` are installed; `scripts/lib/browser-engines.mjs` provides `launchBrowser`, `cachedEngineExecutable`, `resolveBrowserType`, engine/mode arg parsing and strict no-fallback semantics; `scripts/toolchain-browser-tests.mjs` is the proven pattern.
- The CLI exposes a programmatic toolchain API from `packages/cli/dist/index.js`: `createProject, resolveProject, buildProject, createDevServer, startPreview, runStart`. The toolchain harness imports it after `process.chdir(packages/cli)` and runs `createDevServer({ project, logger })` (dev) or `runStart({ project, logger })` (prod).
- The frozen eval template (`scripts/ai-eval/templates/streetui-eval-template/`) has `index.html` with `#app`, `src/app.ts` (compile + page), `src/main.ts` (BrowserDOMAdapter mount), `src/server.ts` (`renderToString`). `harness.mjs` already links `streetui`, `@streetui/cli`, and `typescript` into a project (`linkRepoDependencies`) and exports `setupRunDir`.
- Built recordings contain `dist/client` (assets + manifest) and `dist/server/server.js` (runnable SSR entry), so SSR checks can execute real built output.
- `criteria.mjs` currently has no `confidence`/`limitations` fields, and `runCriteria(taskId, sources, tsAnalysis)` cannot consume runtime results. Weak presence checks remain (e.g. `04-token-ref` via `hasIdentifier('tokens')`, `05-history-source` via text regex).
- M26b evidence: the only m22-1→m22-2 numeric change across all five recordings is task 08 `api 1→3`; all other rows identical; 49/49 tests green.
- `playwright` engines are reported to run locally (AGENTS.md), but engine availability must be probed at runtime; a missing engine or host library is BLOCKED, never PASS.

## Design decisions (resolved from the spec; no user questions needed)

### D1. Canonical task identity (`scripts/ai-eval/task-identity.mjs`)
- `TASK_SET_HASH_SCHEMA = 'streetui-task-set/v2'`.
- `canonicalTaskSetHash(tasksDir, repoRoot)`: sha256 over the schema string, then for each task file sorted by **repo-relative POSIX path**: path, `\0`, exact content, `\0`; base64url. Path separators normalized with `split(path.sep).join('/')`. Checkout-independent by construction.
- `legacyTaskSetHash(tasksDir)`: exact m22-1 algorithm (absolute paths) kept **only** to identify old recordings.
- `identifyTaskSetHash(recordedHash, tasksDir, repoRoot)` → `{ algorithm: 'canonical-v2' | 'legacy-absolute' | 'unidentified', matches }`. Old recordings stay readable: `loadRecording` never validates provenance.
- `harness.mjs` provenance for NEW recordings: `taskSetHash` = canonical, `taskSetHashSchema` = schema, `taskSetHashLegacy` = legacy value (informational cross-reference). Existing recordings are not rewritten.

### D2. Runtime verification architecture (`scripts/ai-eval/runtime-verify.mjs`)
- `reconstructProject({ sourceFiles, targetDir })`: copy the frozen template, sanitize each recorded path (reject absolute paths and `..` escapes), write files under `src/`, link workspace deps (reuse `linkRepoDependencies`, exported from `harness.mjs`). Independent of the original agent working directory.
- `startApp(projectDir, { mode })`: follow the toolchain-harness pattern (chdir to `packages/cli` before dynamic import); dev → `createDevServer`, prod → `buildProject` + `runStart`; always `stop()` in `finally`.
- Browser: optional `import('playwright')`; engine default `chromium`, `--engines` supported via `browser-engines.mjs`. Missing Playwright, missing engine binary, or missing host libraries → every runtime criterion **BLOCKED** with the reason. Never PASS.
- `runRuntimeChecks({ taskId, page, url, engine })` returns per-check `{ id, status: PASS|FAIL|UNVERIFIABLE|BLOCKED, evidence, confidence, limitations }`. A PASS is only emitted after an executed assertion; heuristic checks carry `confidence: 'medium'|'low'` and explicit limitations.
- Per-task check map: 01 `initial-render`, 02 `initial-render` + `component-text`, 03 `interactive-update` (click button → text changes), 04 `managed-style-single` (exactly one `style[data-streetui-css]`) + `style-applied`, 05 `navigation` (click → URL changes) + `history-mode`, 06 `form-submit` (fill inputs, submit → DOM change, no crash), 07 `resource-state` (list/loading/error text appears, no uncaught errors), 08 `ssr-entry` (built `dist/server/server.js` outputs non-empty HTML) + `hydration-interactive` (post-load interaction, no hydration console error), 09 **UNVERIFIABLE** (the artifact is a test file; the template has no test runner), 10 `initial-render` + `interactive-update`.
- Evidence preservation: per task write `runtime/<taskId>.json` (`engine`, `browserVersion`, `url`, `consoleErrors`, `pageErrors`, checks) and a PNG screenshot on FAIL into the calibration output dir. Raw evidence stays gitignored.

### D3. Task criteria engine upgrades (`criteria.mjs`)
- Criterion shape gains `confidence: 'high'|'medium'|'low'` and `limitations: string[]`.
- Usage-aware helpers replace presence checks: `referencesOutsideImports(name)` (identifier reference excluding import specifiers and type-only positions), `hasCallWithObjectArg(name)`, `callArgIncludesMethod(outer, inner)`. Registry audit: `01-app-page` verifies `streetui.app(` receives an object literal and a `.page(` call exists; `03-signal-read` verifies a `signal()` binding is referenced inside a `.text(` argument; `04-token-ref` replaces `hasIdentifier('tokens')`; `05-history-source` becomes an AST config check with the text regex demoted to a low-confidence fallback with a limitation.
- Any criterion that can only prove presence must be `confidence: 'low'` with a limitation stating what it cannot prove. No string match is ever `high` confidence for "correct implementation".
- `runCriteria(taskId, sources, tsAnalysis, runtime = null)`: runtime criteria resolve from a `Map<id, status>` of real runtime results when provided; otherwise UNVERIFIABLE with `no-runtime-evidence-in-recording`.

### D4. Build classification expansion
- `classifyBuild` union becomes `pass | implementation-failure | infrastructure-failure | timeout | process-error | unavailable`. Numeric scores are unchanged (parity is tested): spawn failures (`errorCode: 'ENOENT'`, `result.error`) → `process-error` with `score: null`; toolchain-level missing dependency/module (`Cannot find module 'typescript'`, `npm ERR! enoent`) → `infrastructure-failure`; app-relative missing module (`Cannot find module './…'`) → `implementation-failure`; timeout/signal → `timeout`.
- Raw execution evidence is kept verbatim by the caller; classification returns exit code, signal, timedOut, and the matched signal text, never discards the original result.

### D5. Adoption readiness comparison
- `calibrate.mjs` gains `--verify-adoption`: for each recording it asserts (a) task 08 is the only changed row, (b) TypeScript scores identical m22-1 vs m22-2 on every row, (c) build scores identical, (d) `maxScore` identical outside task 08, (e) harness recorded-mode replay succeeds, (f) replayed totals equal the M26 published totals (81, 80, 86, 81, 84). Output is an `adoption` block with a per-check pass/fail and the decision recomputed from evidence using the M26b rule: APPROVED FOR FUTURE ADOPTION only if the sole numeric change is task 08 and every other check is green.

### D6. Runtime integration in calibration
- `calibrate.mjs` gains opt-in `--runtime` (default off), `--engines`, and `--runtime-tasks` filters. Default calibration stays deterministic and fast; runtime is explicit because it launches servers and browsers. Runtime rows are attached to each task row under `runtime` and never feed `m22_1`/`m22_2` scores.

### D7. Report
`M26C-EVALUATION-INTEGRITY-REPORT.md` at repo root (matches the M26/M26b convention) with the nine requested sections generated from real output. Redacted machine evidence is committed under `docs/ai-evidence/` (new `m26c-*` files); raw outputs stay gitignored.

## Task list for the implementation agent

1. Branch `m26c-evaluation-integrity` from the M26b baseline; confirm `node --test scripts/ai-eval/*.test.mjs` is 49/49 green.
2. Write `task-identity.mjs` + `task-identity.test.mjs` (D1): relative-path canonical hash, cross-checkout reproducibility (same content hashed from two different temporary roots → equal canonical, different legacy), different content → different hash, legacy identification of the five M26 recordings.
3. Wire the canonical hash into `harness.mjs` provenance (add `taskSetHashSchema` + `taskSetHashLegacy`) and into `calibrate.mjs` verification (abort only on identified mismatches; unidentified legacy hashes accepted when `git diff d994d7a7 HEAD -- scripts/ai-eval/tasks` is empty); update harness provenance tests.
4. Write `runtime-verify.mjs` (D2) and export `linkRepoDependencies` from `harness.mjs`.
5. Extend `criteria.mjs` (D3): confidence/limitations, usage-aware helpers, registry audit, runtime-result input; update `criteria.test.mjs`.
6. Expand `classifyBuild` + its test matrix (D4): success, tsc failure, missing dependency, missing module (toolchain vs app-relative), timeout, SIGTERM, spawn ENOENT, npm infrastructure failure, warning-only non-zero, skipped; assert m22-1 numeric parity on every recorded build result.
7. Extend `calibrate.mjs` (D5, D6): `--runtime`, `--engines`, `--runtime-tasks`, `--verify-adoption`, adoption block, raw-evidence outputs.
8. Write `runtime-verify.test.mjs`: application reconstruction from `sourceFiles` + template; path-escape rejection; missing browser → all BLOCKED (inject no Playwright); no PASS without execution; runtime evidence preservation. The real-browser execution test runs only when an engine is available and otherwise asserts BLOCKED.
9. Run the full regression set: `node --test scripts/ai-eval/*.test.mjs`, `node scripts/ai-eval/calibrate.mjs … --verify-adoption`, and `--runtime --engines chromium` on the supported tasks; re-run recorded-mode replay of all five recordings.
10. Generate `M26C-EVALUATION-INTEGRITY-REPORT.md` from real output; commit redacted evidence under `docs/ai-evidence/`.
11. Verify `git diff` shows **no changes** to `scorer.mjs`, the task files, the template, or historical recordings/reports; m22-2 numeric semantics are parity-tested as unchanged. Commit, push, open PR.

## Risks / edge cases

- Browser checks are heuristic: a click that mutates the DOM is not proof the intended feature works. Every runtime check carries confidence + limitations, and the report must say that browser PASS is behavioural evidence of the checked assertion only.
- Dev-server HMR noise and port reuse: one fresh server per task, always stopped; timeouts per check.
- Engine availability is environmental: BLOCKED records must include the reason and never count as a pass.
- Extending the `classifyBuild` union must not change any numeric score; parity over all 50 recorded build results is a required test.
- Identified-hash mismatch is an abort; unidentified hashes rely on the git content check (documented as secondary evidence).
- Committed evidence must stay redacted (no tokens; source snippets already redacted by the recording writer).

## Out of scope

- Promoting `m22-2` into production scoring (needs separate approval).
- New agent runs or new recordings.
- CI workflow changes.
- Rewriting historical recordings or reports.
- Runtime checks for task 09 (no test runner exists in the frozen template; reported UNVERIFIABLE).
