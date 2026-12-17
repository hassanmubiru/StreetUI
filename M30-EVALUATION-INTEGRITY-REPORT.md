# M30 — Evaluation Evidence Integrity & Behavioral Verification Hardening: Report

**Milestone:** M30
**Branch:** `m30-evidence-integrity` (from the M29 baseline)
**Production scorer:** `m22-1` (unchanged) · **Experimental scorer:** `m22-2` (unchanged, reported separately)
**Deliverables:** `M30-EVIDENCE-REGISTER.json`, this report
**Final acceptance:** **ACCEPTED** — all completion criteria met except a live Claude/Copilot benchmark (unavailable since M27; documented, not hidden).

---

## 1. Historical evidence reconciliation

`scripts/ai-eval/evidence-register.mjs` consolidates every recorded evaluation from M25–M29 into `M30-EVIDENCE-REGISTER.json` (schema `streetui-m30-evidence-register/v1`, 25 entries). For each run it captures branch, commit SHA, run identifier, agent+model, CLI version, task-set hash, prompt revision, skills revision, scorer version, condition, completed tasks, blocked tasks, and the raw recording location with a SHA-256 (directory artifacts get a sorted-set hash). Every run carries a **verdict** — `genuine`, `template-baseline`, `blocked`, `unverified-superseded`, `evidence-only`, or `mixed` — with machine-checkable proof attached.

Register verdict distribution: 10 genuine, 5 template-baseline, 5 mixed, 4 evidence-only, 1 unverified-superseded. The `mixed` verdicts are honest: several corrected M26/M28 recordings contain a few originally-blocked tasks whose project directories were never modified by the agent (the harness `scored` them from template sources before M30 fixed the guard — see §2).

## 2. M25 branch discrepancy resolution

**The M25 headline claim "All three agents VERIFIED (90/90 each)" is RETRACTED as non-evidence**, confirmed with the user. Raw-artifact proof in the register:

- Every captured `app.ts` in `recording-{codex,claude,copilot}.json` (2026-12-14T04:05–04:18) is the untouched template (`"Task in progress..."`).
- Copilot's own transcript: `"Changes +0 -0"`, `"No files were modified"` — while the harness recorded `SCORED 9/9`.
- Claude task 03's transcript: `"Waiting on your answer above — nothing has been written yet."`
- The 2026-12-15 "Claude re-run" (`m25-claude-rerun-tasks-20261214.json`, report §6.4) is template placeholders again for all five re-run tasks.
- The specific "December 14 evidence: Codex 90/90, Copilot 90/90 and Claude 45/45 on five completed tasks" reading is likewise template-baseline: Claude's five "completed" tasks are five template placeholders scored 9/9.

**Root cause (from the m25 branch code):** `templateSourceFingerprint()` hashed `absolutePath\0content\0` while `sourceChanged()` hashed `relativePath\0content\0` — structurally different hashes that could never be equal, so `sourceModified` was always `true` and the harness scored untouched template projects at 9/9 per task. The current harness fixed the fingerprint (relative POSIX paths, both sides); **M30 adds the missing regression test**: a template-identical complete capture (and the legacy path shape) yields `sourceChanged → false`, and one edited file flips it to `true` (`capture.test.mjs`).

**Genuine evidence standing after retraction:** Codex (M26 recordings + M28 paired benchmark, real edits verified down to runtime behavior). Claude and Copilot have no genuine completed-task evidence anywhere (M28: quota / model-credits). The `m25-live-agent-evaluation` branch was not modified and no branches were merged; the retraction lives in the register and this report.

## 3. Hydration verification improvements

`hydration-adopts-markup` now proves preservation of a server-rendered **descendant**, not just the container (M30.2):

- A `data-m30-descendant` attribute is attached to the first server-rendered child; a MutationObserver init script stashes the pre-hydration node reference before the deferred module script hydrates.
- After hydration the check asserts `isSameNode` against the stashed reference, attribute survival, container adoption, exactly one managed stylesheet, and records child count.
- **Negative control:** a fixture that deliberately replaces the container content (mount-after-clear) yields `descendantSameNode: false` → `FAIL` (`runtime-verify.test.mjs`), proving the check detects replacement. The earlier M29 lesson (a foreign injected element is legitimately removed as a mismatch) is why the marker is an attribute on a real server child.
- **Cross-engine:** the real M28 skills-baseline task-08 recording passes `isSameNode` identity, attribute survival, and single stylesheet on Chromium 153.0.8010.12, Firefox 159.0, and WebKit 26.6 (`m30/runtime-skills-baseline/<engine>/runtime-task-08.json`).
- Renderer unit tests add the matching invariants: matching-element identity + attribute preservation across hydration, and a boundary element with foreign children preserved (no surplus removal). 23/23 hydration tests green; `hydrate.ts` itself needed **no** changes.

## 4. Testing evaluation corrections

The task-09 `test-runner` check now reports a machine-readable `semantics` field on every outcome (M30.3): `test-file-missing`, `suite-not-collected`, `no-executable-assertions`, `assertion-failed`, `suite-passed`, `execution-blocked` — kept separate from task-completion criteria.

- **PARTIAL concealment fixed:** "vitest collected the file but found no executable suite" was previously PARTIAL (M29 rationale); it is now **FAIL** with semantics `suite-not-collected`. A missing runnable suite is an unmet testing requirement, never a partial pass. The task-level aggregate can only be VERIFIED when semantics is `suite-passed`.
- **node:test support:** a file importing `node:test` is re-run through `node --test`; the evidence records `runner: 'node --test'`. Regression fixtures cover vitest passing, vitest assertion failure, vitest empty-`describe` (suite-not-collected), node:test passing, and node:test failing.
- **Real M30 evidence:** on the no-skills baseline, the agent's own test suite collects and passes — task 09 is **VERIFIED in all three engines** for the first time (`m30/runtime-no-skills-baseline/*/runtime-task-09.json`). On the skills baseline the agent's suite still fails to collect (bare `test`/`expect` with no registration) → honest FAIL, semantics `suite-not-collected` — exactly the behavioral gap M29's skill fixes target.

## 5. Full regression results

Newly executed M30 verification (`newly-executed-verification (M30)`), distinct from inherited M28 results:

- **Package suites:** renderer 305/305 (incl. 23 hydration), dsl 33/33, state 98/98, streetui 28/28, cli 113/113. `tsc --noEmit` clean on renderer and dsl. ai-eval suite **105/105** (95 inherited + 10 new).
- **Skills verification:** `ai-skills-verify` PASS (0 findings); `docs-verify` PASS.
- **Complete ten-task revalidation** on both M28 baselines across Chromium, Firefox, WebKit (`m30/runtime-{skills,no-skills}-baseline/`): engine-consistent on every task. Skills baseline per task (identical in all engines): 01 VERIFIED, 02 VERIFIED, 03 PARTIAL, 04 FAIL, 05 FAIL, 06 FAIL, 07 VERIFIED, 08 PARTIAL, 09 FAIL, 10 PARTIAL. No-skills baseline: 01 VERIFIED, 07 VERIFIED, 09 VERIFIED, 08/03/10 PARTIAL, others FAIL/PARTIAL.
- **Intended M29 behavior surfaced (not a regression):** tasks 04/05/06 of the skills baseline now crash at mount — `router.isActive(...).map is not a function`, `Cannot convert undefined or null to object` — because the M29 DSL throw rejects function-valued bindings that previously rendered as source. The M28-era PARTIAL results for these tasks predate that throw; both generations of evidence are preserved and labelled in the register.
- Historical recordings remain replayable; the M28 recorded replay totals match the corrected summary (§7).

## 6. AI Skills example verification

`scripts/ai-skills-examples.mjs` (M30.5) extracts fenced TypeScript blocks from all nine skills, classifies each (`standalone` / `contextual` / `multi-file` / `demonstration`), compiles standalone blocks in isolation against the built workspace packages with a strict config (`vitest/globals` types, per-example programs to avoid cross-block declaration collisions), and flags obsolete APIs. Result: **76 examples, 21 standalone compiled with 0 failures, 0 obsolete-API, 51 contextual/multi-file/demonstration fragments reported as unverified** (`docs/ai-evidence/m30-skills-examples.json`). Compilation is not execution — that limitation is stated on the report object.

**Genuine skill defects found and fixed** (each cites its compile failure):

- reactivity: `createStore` example used property access (`user.name`) — the `Store` API is `.get(key)`/`.set(key, value)`.
- data: `createClient({ baseURL })` → `baseUrl`; `readState()` no-arg → `readState(dom, root)`; two `signal.map(...)` → `derived(() => ...)`; missing `derived` import; multi-file/continuation markers.
- forms: three `signal.map(form.errors, …)` → `derived(() => form.errors.get()…)`; `derived` import.
- routing: `routes: [...]` elision → real array syntax; `mountRouter(renderer, compiled, container)` → `mountRouter(router, { container })` (real signature); `page.routerOutlet({ router })` → `routerOutlet(page)` (free function on the container scope); missing `streetui` import; `signal.map` → `derived`.
- ssr-hydration: duplicate identifier imports of `renderToString`/`renderStyles` across two module specifiers; `adoptServerStyles` imported from `streetui/server` (it is browser-side, main entry); the header block imported a free-function `hydrate` from 'streetui' — **no such export exists**; the correct API is `createRenderer({ domAdapter }).hydrate(compiled, container)`.
- testing: `render(compile(app))` double-compile pattern (render() takes the raw `StreetApp` and compiles internally) fixed in five examples; missing `render`/`waitFor` imports; continuation markers for fragments assuming prior setup.
- components: missing `type Signal` import.

`sync-skills` + `ai-skills-verify` re-run green after every fix. No claims are made about improved agent performance — that requires the next controlled benchmark.

## 7. Benchmark provenance

- All aggregated totals are computed from machine-readable reports (`bench.mjs`, `calibrate.mjs`); `benchmark-audit.mjs` recomputes criteria/behavioral coverage and now includes a **replay cross-check**: it re-derives implementation totals from the raw recordings with the same m22-1 rules and fails on drift (`REPLAY MISMATCH`). Verified: corrected M28 summary replays with **0 mismatches**.
- **M28 summary correction (erratum):** with the fixed validity guard, two template-identical task runs are excluded from scored totals — skills r3 task 10 and no-skills r4 task 04. Corrected M28: skills **229/261 (87.7 %)**, no-skills **232/261 (88.9 %)**, delta **−1.15 pp** (published was 238/241 over 270, −1.15 pp — direction unchanged; committed as `docs/ai-evidence/m28-benchmark-summary-corrected.json` alongside the original).
- **M26 totals correction (erratum):** the corrected recordings carried three template-baseline tasks into published means (skills r3 task 01; no-skills r1 task 07; no-skills r2 task 09). Corrected M26: skills **238/264 (90.2 %)**, no-skills **147/168 (87.5 %)**, delta **+2.65 pp** skills-ahead — opposite sign to the published −0.19 pp (`docs/ai-evidence/m30-m26-corrected-calibration.json`). Across M26+M28 the honest conclusion is unchanged: **no consistent measurable skills effect** (opposite signs at small n).
- Canonical task-set hashes, source-file hashes, agent provenance, scorer versions and skills revisions are recorded per entry in the register; recording v1/v2 compatibility is preserved (old recordings replay; the M28 corrected summary replays cleanly).
- No manually edited summary number silently disagrees with source evidence: the audit fails on drift, and derived summaries are always regenerable from recordings.

## 8. Outstanding limitations

- **Live Claude/Copilot benchmark still missing** (quota/model-credits since M27) — the multi-agent comparison remains Codex-only; acceptance is qualified accordingly.
- **Hydration identity checks one marked descendant**, not every server child, and dev-server pages cannot prove true SSR adoption (documented in check limitations).
- **Task 09 semantics are execution-status only** — `suite-passed` verifies the agent's assertions hold, not that the tests are meaningful.
- **Skill examples are compiled, not executed**; contextual/multi-file fragments (51 of 76) are reported unverified rather than compiled.
- **The M25-era m25-codex 90/90 has no surviving recording** — registered `unverified-superseded` rather than retracted-with-proof.
- Small-n statistics throughout (n=2–5); no significance claims.

## 9. Scorer status

- `m22-1` remains the production scorer — zero semantic changes in M30 (the M30 guard fix changes *which projects are scored at all*, not any band).
- `m22-2` remains experimental; no promotion without separate approval.
- The five dimensions stay independent: implementation score, task criteria coverage, TypeScript diagnostics, build classification, behavioral verification. No combined quality score was introduced.

## 10. Final acceptance decision

**M30 is ACCEPTED as complete.** Historical agent results are reconciled with raw-artifact proof; the M25 discrepancy is resolved as a retraction with root cause and regression coverage; hydration descendant identity is verified cross-engine with a negative control; testing-task evaluation is semantically correct; affected framework and package tests pass; AI Skills examples have a validation process that found and fixed 20+ real doc defects; benchmark reports reconcile with machine-readable evidence; historical recordings remain replayable; and production scoring is unchanged. The single qualification — no live Claude/Copilot benchmark — is environmental, documented, and carried to the next milestone's recommendation.

### Reproduction

```bash
node --test scripts/ai-eval/*.test.mjs
node scripts/ai-eval/evidence-register.mjs --out M30-EVIDENCE-REGISTER.json
node scripts/ai-eval/benchmark-audit.mjs --bench benchmarks/results/ai-eval/m28/benchmark-summary-corrected.json --recordings benchmarks/results/ai-eval/m28/recordings
node scripts/ai-skills-examples.mjs --out docs/ai-evidence/m30-skills-examples.json
node scripts/ai-eval/runtime-verify.mjs --recording benchmarks/results/ai-eval/m28/recordings/m28-codex-skills-baseline-r1.json --engines chromium,firefox,webkit --out benchmarks/results/ai-eval/m30/runtime-skills-baseline
```
