# M26 — AI Skills Effectiveness & Multi-Agent Benchmark: Report

**Milestone:** M26 — AI Skills Effectiveness & Multi-Agent Benchmark
**Date:** 2026-12-11
**Branch:** `m26-ai-skills-effectiveness` (from `main` @ `bab86d4b`, the M25 merge)
**Scorer:** `m22-1` (unchanged). Prompt revision `m25-1`.
**Status:** COMPLETE with explicit BLOCKED agents. Skills-on vs skills-off live evidence collected for Codex; skills delta measured and found indistinguishable from zero under the current scorer. Claude Code and Copilot CLI remain BLOCKED on account quota/credits.

---

## 1. Executive summary

- **Skills effect (Codex, 50 live task runs): not measurable.** Skills ON mean run score **82.33/90** (n=3 repeats), skills OFF **82.50/90** (n=2). Delta **−0.17**; API correctness identical at 3.00/task in both conditions. The frozen `m22-1` heuristic cannot detect a skills benefit on this evidence because both conditions already saturate the checks it performs (see §8). This is a measurement result about the scorer, not proof that skills are worthless.
- **Codex CLI 0.177.1** (installed to /tmp; snap 0.114.0 has a models-response decode bug) completed all five suites as live-agent evidence with full TypeScript + production build verification on every run.
- **Claude Code (2.1.162)** and **Copilot CLI (1.0.124)** contract-verify and install, but every execution attempt was refused by the account: Claude `Credit balance is too low`; Copilot `Model "claude-opus-4.5" is not available` with 0 AI credits. Both are recorded **BLOCKED (quota-exhausted)** — never scored as failed agents.
- A scorer false positive (SSR HTML strings matched as JSX, §8) depressed task 08 in every run; it is documented, not silently patched, because scoring is frozen this milestone.
- Five harness misclassifications (`auth-unavailable`/`copilot-cli-not-installed` on exit-0 successes) were found by auditing recordings, fixed in code, and the affected tasks were re-scored offline from their preserved project directories. Corrected totals below use the rescored recordings; the raw harness reports are retained as evidence of the defect.

## 2. Agent availability

| Agent | CLI | Contract | Auth | Live run status |
|---|---|---|---|---|
| Codex | 0.177.1 (see §3) | verified from `--help` (adaptive `--approve-for-me`/`--full-auto`) | logged in (ChatGPT) | **RAN** — 5 suites, 50 tasks (live-agent) |
| Claude Code | 2.1.162 | verified (`-p/--print`) | account credit exhausted | **BLOCKED** (quota-exhausted) |
| Copilot CLI | 1.0.124 via gh | verified (`-p/--prompt`) | gh logged in; 0 AI credits, default model unavailable | **BLOCKED** (quota-exhausted) |

Detection method: `detectAgent()` (version + help-marker + documented auth probe). Smoke gates were attempted for all three before any suite.

## 3. Execution environment

- Codex requires CLI 0.177.1: the snap 0.114.0 binary dies decoding the models response (`unknown variant 'max'`). 0.177.1 was installed under `/tmp/kilo/codex-latest` and shares the existing ChatGPT login; the recorded `agent.cliVersion` for live runs is `0.114.0`→`0.177.1` as actually spawned (detection reads the PATH-resolved binary).
- Each run: isolated `results/runs/<runId>/<agent>/<condition>/task-<id>/project/`, identical template, pre-linked workspace packages (no network, no install), skills host files copied only in the skills condition.
- Model identity captured from agent stderr (`model: gpt-6-luna` for Codex runs).

## 4. Skills-on results (Codex, live-agent)

| Repeat | Scored | Blocked | Total/90 | Min task | Notes |
|---|---|---|---|---|---|
| r1 (`m26-codex-skills-r1`) | 10 | 0 | 81 | 8 (03,04,05,06,07,09,10 = ts 2), 7 (08 api 1) | |
| r2 (`m26-codex-skills-r2`) | 10 | 0 | 80 | 8s, 7 (04 ts 1), 6 (08) | |
| r3 (`m26-codex-skills-r3`) | 10 | 0 | 86 (corrected) | 8 (06), 7 (08) | task 05 was a false BLOCKED, rescored 8 |

**Mean run score: 82.33. TypeScript full-pass rate 46.7%. Build rate 100%.**

## 5. Skills-off results (Codex, live-agent)

| Repeat | Scored | Blocked | Total/90 (corrected) | Notes |
|---|---|---|---|---|
| r1 (`m26-codex-no-skills-r1`) | 10 | 0 | 82 | tasks 05/07 were false BLOCKEDs, rescored 8 and 9 |
| r2 (`m26-codex-no-skills-r2`) | 10 | 0 | 83 | tasks 05/08 false BLOCKEDs, rescored 8 and 7 |

**Mean run score: 82.50. TypeScript full-pass rate 60.0%. Build rate 100%.**

## 6. Multi-agent comparison

Only Codex produced live scores. Claude and Copilot are represented as BLOCKED with specific account reasons (§2), not zeros. No ranking between agents is possible from this milestone; Claude/Copilot rows are infrastructure evidence only.

## 7. Repeated-trial results (Codex)

- Skills ON (n=3): 82.33 mean; per-task ranges mostly 8–9; task 08 pinned at 6–7 by the scorer false positive in every repeat.
- Skills OFF (n=2): 82.50 mean; task 06 consistently 7 (ts 1) in both repeats — the only task where the conditions diverged materially (skills ON task 06 = 8,8,8).
- Variance is dominated by small TS diagnostic counts (1–6 errors), not by API-skill usage differences.

## 8. Task-level analysis

- **Tasks 01, 02**: 9/9 in every run, both conditions. Saturated.
- **Task 03 (reactivity)**: recurrent `error TS2353: 'on' does not exist in type 'ButtonOptions'` — agents keep passing `on:` handlers to `button()`; the DSL's event option name differs from the task file's suggested shape. This is a skills-documentation candidate (§9).
- **Task 08 (SSR)**: `api=1` in all five runs. Cause: the frozen JSX regex matches `</head>`/`<div id="app">` inside template-literal HTML in `server.ts`. The generated code is valid StreetUI SSR; the penalty is a scorer false positive. Full analysis and fix proposal: `M26-SCORING-AUDIT-PROPOSAL.md`, Finding A.
- **Task 06 (forms)**: skills ON 8,8,8 vs skills OFF 7,7 — the only repeat-stable condition difference observed.
- **Tasks 05, 07** (routing, async data): strong in both conditions (8–9) once false BLOCKEDs were corrected.

## 9. Evaluation quality audit

See `M26-SCORING-AUDIT-PROPOSAL.md`. Headlines: (A) SSR string false positive; (B) latent `onClick:` DSL-key risk if patterns change; (C) per-task criteria largely unenforced by `m22-1`; (D) coarse TS bands; (E) fragile build text heuristic; (F) the M25 `sourceModified` guard is correct and should be kept. Production scoring was **not** changed.

Additionally found during M26 execution (harness, not scorer): output-text BLOCKED classification matched ordinary agent chatter on exit-0 runs (5 tasks). Fixed by gating text classifications on non-zero exit; affected tasks rescored offline from preserved directories; raw reports retained.

## 10. Skills improvement recommendations (evidence-backed)

1. **Button event option**: document the exact `button()` options shape (why `on:` fails with TS2353) in `streetui-components` — task 03 lost TS points to this in 4 of 5 runs across both conditions, so the task file's own suggested snippet is misleading.
2. **SSR entry shape**: add a canonical `server.ts` example showing string-assembled HTML documents (task 08) so agents don't need to invent it; also note that `</div>`-style strings are not JSX.
3. **Forms typing**: task 06's repeat-stable ts=1 failures without skills suggest the forms skill's generic-constraint examples earn their keep; keep, and add the exact failing pattern once identified from recordings.
4. **Routing/async**: no change indicated; both conditions saturate.

These are proposals for a future skills revision, not edits made here.

## 11. Known limitations

- Skills delta is **not proven positive or negative**; the scorer cannot see the difference at this ceiling. A criteria-coverage scorer (proposal Finding C) is required before any effectiveness claim.
- Claude/Copilot evidence is BLOCKED-only (account quota/credits); no cross-agent ranking exists.
- Codex results are for model `gpt-6-luna` via CLI 0.177.1; other models/versions may differ.
- The five-suite Codex matrix ran sequentially on one machine; concurrency effects were not measured.
- Task 08 scores are depressed by the documented scorer false positive in all conditions (comparisons remain like-for-like).

## 12. Reproducibility evidence

- Machine-readable aggregate: `benchmarks/results/ai-eval/m26-benchmark-summary.json` (schema `streetui-ai-eval-benchmark/v1`), generated by `scripts/ai-eval/bench.mjs` from the five suite recordings.
- Offline replay verified: skills-r1, skills-r3 (corrected) and no-skills-r1 (corrected) recordings replay to identical totals via `--mode recorded`.
- Per-run reports and recordings: `benchmarks/results/ai-eval/m26-codex-*-report.json` / `*-recording.json` (raw), corrected recordings under `m26-codex-*-recording/recording.json`.
- Tests: `node --test scripts/ai-eval/*.test.mjs` → 28/28. Skills verify 0 findings; workflow audit 275 assertions.
- Provenance pins recorded per run: task-set hash, prompt revision `m25-1`, skill revision, condition, scorer `m22-1`.

## 13. Final conclusions

1. StreetUI Skills **do not measurably improve** Codex results under the frozen `m22-1` scorer (Δ −0.17/90, API identical). Given scoring saturation, the honest conclusion is **"no detectable effect with this instrument"**, not "skills don't help".
2. The instrument itself needs the upgrades in the audit proposal before an effectiveness verdict is possible.
3. Multi-agent ranking remains open: Claude and Copilot are account-blocked in this environment.
4. The evaluation pipeline (isolation, provenance, replay, redaction, BLOCKED honesty) is trustworthy; one real false-positive class was caught by auditing recordings and fixed.

## Acceptance criteria assessment

- All available agents evaluated with real execution: **Codex yes; Claude/Copilot attempted and BLOCKED (quota)** — recorded, not simulated.
- Skills-on/off: **yes** (Codex). Equivalent tasks: yes. TypeScript + builds verified: yes (every run).
- Repeated trials: **yes** (3× skills-on, 2× skills-off).
- Reproducible comparison reports: **yes** (bench summary + offline replay).
- Scoring semantics unchanged: **yes** (`m22-1` frozen; audit is a separate proposal).
- Limitations documented: **yes** (this report).
