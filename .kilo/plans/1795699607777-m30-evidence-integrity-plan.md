# M30 — Evaluation Evidence Integrity & Behavioral Verification Hardening: Plan

**Milestone:** M30
**Branch:** `m30-evidence-integrity` from `m29-ai-development-quality` (PR for M29 stacked; rebase onto `main` if earlier PRs merged).
**Production scorer:** `m22-1` (unchanged) · **Experimental scorer:** `m22-2` (unchanged, reported separately)
**Deliverables:** `M30-EVIDENCE-REGISTER.json`, `M30-EVALUATION-INTEGRITY-REPORT.md`

---

## Verified context (raw evidence inspected)

- **M25 retraction basis (user-confirmed):** the M25-era validity guard could never fire. On branch `m25-live-agent-evaluation`, `templateSourceFingerprint()` hashed `absolutePath\0content\0` while `sourceChanged()` hashed `relativePath\0content\0` — structurally different, so `sourceModified` was always `true` and untouched template placeholders scored 9/9. Raw artifacts prove every M25 90/90 (and the "Claude 45/45 on five completed tasks" reading) is template-baseline contamination: `recording-{codex,claude,copilot}.json` (2026-12-14T04:05–04:18, main checkout `scripts/ai-eval/results/`) capture the untouched `"Task in progress..."` template in every task; Copilot events say `"Changes +0 -0"` / `"No files were modified"`; Claude task 03 says `"nothing has been written yet"`; Claude's recording holds only 5 tasks; the 2026-12-15 "re-run" (`m25-claude-rerun-tasks-20261214.json`) is placeholders again. The current harness fixed the fingerprint (relative POSIX, both sides consistent) but has **no regression test** for the guard.
- The only genuine live-agent proficiency evidence remains Codex's M26 recordings and the M28 paired benchmark (real edits, verified to runtime behavior). Claude/Copilot have no genuine completed-task evidence (M28: quota / model-availability blocked).
- **Hydration:** M29's check marks the adopted **container**; it cannot prove descendant preservation. `hydrate.ts` adopts matching descendants positionally and removes mismatches.
- **Task 09 runner (M29):** `test-runner` check exists but collapses everything to PASS/FAIL/UNVERIFIABLE; the real M28 recording hit "No test suite found in file" and surfaced only as `failedAssertion: true`. No node:test support.
- **Skills examples:** `ai-skills-verify.mjs` checks metadata/links only; no example compilation. The M29 reactivity edit fixed a nonexistent `signal.map` — proof that example validation is needed.
- **Benchmark integrity:** `benchmark-audit.mjs` recomputes criteria/runtime counts; no cross-check that bench perTask totals match replayed recordings. Recordings are gitignored (audit must be local and documented as such).
- **Expected behavioral change to verify:** the M29 DSL throw makes M28 tasks 03/10 (thunk-text apps) crash at mount/build under the current framework — re-validation must report this as intended, not a regression.

## Decisions

- **D1 (user-confirmed):** Retract all M25 90/90 and "45/45 on five completed tasks" claims as non-evidence; document root cause + fix; errata live only in M30 artifacts (`M30-EVIDENCE-REGISTER.json`, M30 report); the `m25-live-agent-evaluation` branch is not modified and no branches are merged.
- **D2:** "Re-run affected tasks 01, 08, 09" = re-executed verification (tsc/build/runtime) over inherited M28 recordings — **no new live agent runs**. Newly executed verification is labeled separately from inherited M28 results in the register and report. Full 10-task × 3-engine revalidation on both M28 baselines is in scope (practical: ~60 task-engine runs).
- **D3:** Hydration: mark a server-rendered **descendant** element, assert `isSameNode` identity after hydration, interactivity, single managed stylesheet; negative controls (intentionally replaced child) must be detected as FAIL. Verified in Chromium, Firefox, WebKit.
- **D4:** Task 09 semantics: structured outcome per run (`test-file-missing`, `suite-not-collected`, `no-executable-assertions`, `assertion-failed`, `suite-passed`, `execution-blocked`), separate from criteria; support vitest **and** node:test; fixtures for both; aggregate status must not be VERIFIED unless `suite-passed`.
- **D5:** Skills examples: new `scripts/ai-skills-examples.mjs` — extract ```typescript blocks, compile against workspace packages, flag obsolete APIs (e.g. `signal.map`), report unverified/not-executed examples; prioritizes the M29-edited skills (components, reactivity, ssr-hydration, testing) and covers all nine.
- **D6:** Integrity: extend `benchmark-audit.mjs` with a replay cross-check (bench perTask totals vs recorded-mode replay) — local-only, gitignored recordings documented; add the missing validity-guard regression test (untouched template → `sourceModified: false`, api 0).
- **D7:** Scoring policy: statement in the report; no combined quality score; no scorer changes.

## Task list for the implementation agent

### A. Evidence register (M30.1, D1)
1. Write `scripts/ai-eval/evidence-register.mjs`: builds `M30-EVIDENCE-REGISTER.json` from machine artifacts — for each entry: branch, commitSha, runIdentifier, agent+model, cliVersion, taskSetHash (schema + value), promptRevision, skillsRevision, scorerVersion, condition, completed tasks (with per-task score), blocked tasks (with phase), raw recording path + sha256, **verdict** (`genuine` / `template-baseline` / `blocked` / `unverified-superseded`) with the contamination proof attached (placeholder-source matches, `+0 -0` events, `nothing has been written yet`).
2. Cover: M25 (report + compare JSON + 3 recordings + re-run JSON, read from the main checkout paths / `git show m25-live-agent-evaluation:…`), M26 (5 recordings), M27 (availability/smoke), M28 (manifest + 10 recordings + bench summary), M29 (runtime-check evidence). Include the M25 erratum block: headline claim retracted; root cause (fingerprint hash mismatch, structurally unequal by construction); corrected statement of genuine evidence (Codex M26/M28 only).
3. Detect template-baseline contamination programmatically: flag runs where all captured `app.ts`-class sources equal the template text or agent events contain `No files were modified` / `nothing has been written yet`.
4. Add a test (`evidence-register.test.mjs`) that the detector flags a fixture placeholder run and passes a genuine-edit fixture.

### B. Hydration descendant identity (M30.2, D3)
5. Strengthen `hydration-adopts-markup`: after loading the SSR page, pick a server-rendered descendant of `#app`, tag it with `data-m30-identity`, re-serve, hydrate, then assert in-browser `isSameNode` against the pre-hydration reference (store the reference via `page.evaluateHandle`/`window.__m30ref`), no replacement, interactivity, and exactly one managed stylesheet.
6. Negative control in `runtime-verify.test.mjs`: a fixture source whose HTML replaces the marked child (or corrupts it) must yield FAIL — proving the check detects replacement.
7. Renderer unit test (`hydrate.test.ts`): descendant identity preserved across hydration; mismatched descendant replaced (guard behavior) — both directions asserted.
8. Run across Chromium, Firefox, WebKit (runtime-verify `--engines` on an M28 task-08 recording); record per-engine identity.

### C. Testing evaluation semantics (M30.3, D4)
9. Extend the `test-runner` check with `semantics`: detect `node:test` imports → run `node --test <file>`; otherwise vitest. Map outcomes: no test file → `test-file-missing` (UNVERIFIABLE); vitest "No test suite found" → `suite-not-collected` (FAIL); zero assertions collected → `no-executable-assertions` (FAIL); `AssertionError`/nonzero exit → `assertion-failed` (FAIL); exit 0 with tests run → `suite-passed` (PASS); runner/link missing → `execution-blocked` (UNVERIFIABLE).
10. Fixtures in `runtime-verify.test.mjs`: vitest passing, vitest failing assertion, vitest suite-not-collected, node:test passing, node:test failing; assert both the semantics field and the status; assert task-09 aggregate is never VERIFIED unless `suite-passed`.

### D. Regression verification (M30.4, D2)
11. Run package suites: dsl, renderer (incl. hydration), state, streetui, cli; `tsc --noEmit` on affected packages; template build; `ai-skills-verify`; `docs-verify`; ai-eval suite.
12. Re-execute verification over inherited M28 evidence: `runtime-verify.mjs` on both M28 baselines, all 10 tasks, engines chromium,firefox,webkit; plus tasks 01/08/09 highlighted in the report. Label all of it `newly-executed-verification (M30)` vs `inherited-agent-evidence (M28)`; record tasks 03/10 mount-crash as the intended M29 DSL-throw behavior with before/after citations.
13. Add the validity-guard regression test (D6): harness scored task with template-identical sources → `sourceModified: false`, api 0; and template + one edited file → `sourceModified: true`.

### E. Skills example validation (M30.5, D5)
14. Implement `scripts/ai-skills-examples.mjs` (extract → stage in temp project linking `packages/streetui` + root node_modules → `tsc --noEmit` with strict config → report per-example: compiled / compile-error / obsolete-api / not-executed). Obsolete-API list seeded with `signal.map` (removed in M29) and any API absent from the public export surface.
15. Run it over all nine skills; require zero compile errors for the M29-edited four; commit the machine report under `docs/ai-evidence/m30-skills-examples.json` and fix any example the compile flags (updating the skill, citing this validation).
16. Add a small test for the extractor (block extraction, fence handling, obsolete-API flag).

### F. Benchmark integrity + report (M30.6/7, D6/D7)
17. Extend `benchmark-audit.mjs` with `--recordings <glob>`: replay each recording (recorded mode) and compare per-task totals to a bench summary; mismatch → exit 1. Document that this runs locally (recordings gitignored). Test with a tampered fixture.
18. Generate `M30-EVIDENCE-REGISTER.json` (committed, redacted paths fine since paths are relative) and write `M30-EVALUATION-INTEGRITY-REPORT.md` with the ten requested sections: historical reconciliation (with the retraction), M25 discrepancy resolution (root cause + fix + regression test), hydration improvements, testing semantics, regression results (newly-executed vs inherited), skills example verification, benchmark provenance, limitations, scorer status (m22-1 production / m22-2 experimental / dimensions independent), and the final acceptance decision (M30 complete; explicitly state that no agent-proficiency claim for Claude/Copilot exists and Codex's standing evidence is M26/M28).
19. Verify frozen files untouched (`scorer.mjs`, `scorer-v2.mjs`, tasks, template except nothing, historical recordings/reports except the M28 erratum already applied in M29); full ai-eval suite green; commit, push, open PR (base `m29-ai-development-quality` while its PR is open).

## Risks / edge cases

- The M25 artifacts live partly in the main checkout and partly only on the branch (`git show`): the register generator must handle both and record sha256 of what it read; missing artifacts are listed as `unavailable` rather than invented.
- Descendant identity via `isSameNode` needs the pre-hydration reference kept alive across navigation/reload — use the same page (no reload between mark and hydrate): mark → run module script → hydrate happens in-page.
- The M29 DSL throw will flip M28 tasks 03/10 runtime results to FAIL in M30 re-execution; the report must present this as intended behavior with the M29 commit as the boundary, otherwise it reads as a contradiction.
- node:test detection must not misfire on files importing both `vitest` and `node:test`; precedence documented (vitest wins if the template config exists).
- `node --test` on a `.ts` file requires Node's TS support (Node ≥22.6 with `--experimental-strip-types`); fixture must use plain-JS-compatible TS or the runner check must pass `--experimental-strip-types` when available, else `execution-blocked` honestly.
- Skills example compilation needs `jsx` off and `moduleResolution` that resolves `streetui` → workspace; use a generated tsconfig with `paths` to `packages/*` source or built dist.
- Register size: keep one entry per run (not per task) with per-task arrays.

## Validation

- `node --test scripts/ai-eval/*.test.mjs` green (existing 95 + new: evidence-register detector, hydration negative control, runner semantics fixtures, validity-guard, audit replay cross-check, example extractor).
- `M30-EVIDENCE-REGISTER.json` validates: every entry has verdict + proof; M25 entries carry the erratum; no entry claims agent proficiency for Claude/Copilot.
- Cross-engine hydration identity: PASS on the M28 task-08 recording in all three engines; negative control FAILs.
- Task-09 fixtures: all six semantics reachable and correctly mapped.
- Skills examples: 0 compile errors in M29-edited skills (or the flagged example is fixed in the same milestone).
- Audit replay cross-check: matches bench for M28; fails on a tampered fixture.
- `git diff` shows no scorer/task/template/history changes beyond the erratum already applied in M29.

## Out of scope

- New live agent runs (no agent-proficiency claims in M30; Codex/Claude/Copilot re-runs are a future milestone).
- Promoting `m22-2`; combined quality scores; changes to `scorer.mjs`/`scorer-v2.mjs` semantics.
- Modifying the `m25-live-agent-evaluation` branch or merging it.
- Modifying historical recordings/reports (M28 erratum already applied in M29 stands as-is).
- Adding a test runner beyond vitest/node:test detection.
