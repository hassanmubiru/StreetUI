# M26 — AI Skills Effectiveness & Multi-Agent Benchmark: Implementation Plan

**Milestone:** M26 — AI Skills Effectiveness & Multi-Agent Benchmark
**Branch:** `m26-ai-skills-effectiveness`
**Baseline:** M25 branch **tip** `cb8b0367` (fixes + report `01724b3f`). PR #19 is still OPEN on GitHub; main is still at M24 `483ebf55`. **M25 must be merged (PR #19) before M26 is developed** so M26 branches from an accepted `main`. The M26 implementer should re-verify the exact commit after that merge rather than assuming a fixed SHA.

**Objective:** Produce measurable, controlled, reproducible evidence of whether StreetUI AI Skills improve real agent development, across Codex / Claude Code / GitHub Copilot.

---

## Facts verified from the repo (planning-time)

- Harness (`scripts/ai-eval/harness.mjs`) already supports: `--mode live|sim|recorded`, `--compare`, `--condition skills|no-skills`, `--repeat <n>`, `--agent-timeout`, `--run-id`, v2 recording with provenance (`taskSetHash`, `promptRevision m25-1`, `skillRevision`, `condition`, `scorerVersion m22-1`), skills-host-file injection, per-agent/condition/run isolation, `sourceModified` guard, and BLOCKED (auth/cli-not-installed/copilot-cli-not-installed/timeout) mapping. `--compare`+`--repeat` remain mutually exclusive (deliberate).
- `scorer.mjs` exposes `SCORER_VERSION = 'm22-1'`; API/TS/build semantics must NOT change.
- M25 report states: Codex 0.114.0 full live suite **90/90** (skills on); Claude Code v2.1.162 and Copilot CLI v1.0.124 **VERIFIED** (contract + auth) but **no full live suite scores collected**; skills-off comparison not yet run.
- Detection artifact schema: `streetui-ai-eval-detection/v1`.
- Skills live under `.kilo/skills/`; host files `CLAUDE.md`, `.github/copilot-instructions.md`, `.codex/instructions.md` committed on main.

## Contradiction / assumption to flag

The M26 spec states baseline "M25 commit `01724b3f`" and "M25 established successful live evaluation with Codex." Both are true **on the M25 branch**, but that branch is **not merged** (PR #19 open; main still M24). M26 must not proceed on an unmerged base. **Gate: merge PR #19 first.** M26 report must cite evidence labels precisely and never treat an unmerged branch as `main`.

---

## Development decisions (resolved)

### D1. Trial matrix — Staged (recommended; user deferred to recommended default)

| Stage | Scope |
|---|---|
| 0 | Merge PR #19 (M25) onto `main`; branch `m26-ai-skills-effectiveness`; confirm 28/28 tests. |
| 1 | Detection + smoke-gate all three agents via harness. | 
| 2 | **Codex (proven):** skills-ON × 3 repeats, skills-OFF × 2 repeats, all 10 tasks, full verification. |
| 3 | **Claude Code, Copilot CLI:** skills-ON + skills-OFF × 1 each, if smoke passes; if a smoke/block occurs, record BLOCKED with reason and proceed to the next agent. |
| 4 | Offline replay every live recording; compare reports; write `M26-…-REPORT.md`; M21/M23 audits. |

Cost envelope: ~90–110 real task runs, stop-on-failure per agent. This is within the previously authorized quota posture. If the implementer judges quota/time is being exceeded, reduce repeat counts and record that in Limitations (never silently drop cells).

### D2. Skills effectiveness experiment (Conditions A/B)
- Condition A = `--condition no-skills`, Condition B = `--condition skills`. All other variables (template, prompt text, deps, tasks, timeout, environment) identical.
- `skillRevision` provenance already distinguishes the two; the comparison must be grouped by `condition` and `agent` and never mixed.
- Effectiveness metric = per-condition per-agent aggregate (score/9) and per-task deltas; report both raw scores and the difference (B − A). **Do not assert improvement before measurement.** If B − A is ≤0 or within repeat variance, state that explicitly.

### D3. Repeated trials
- `--repeat <n>` per agent × condition (distinct `runId` suffixes `-r1..-rn`).
- Metrics per condition/agent from the repeat set: mean total score, per-task score range/variance, task-completion count (scored vs blocked vs no-modification), TS success rate, build success rate.
- Separate infrastructure failures (BLOCKED auth/cli/sandbox/timeout, template-verify failures) from genuine agent failures (scored low because source is wrong). BLOCKED rows are excluded from score statistics and reported as counts, per §11 (a blocked agent is never a failed agent).
- Keep `--compare`+`--repeat` mutually exclusive; do separate runs, then aggregate for the comparison document.

### D4. Scoring freeze
- Do not change `m22-1` API/TS/build semantics or 23/27 threshold.
- The **evaluation-quality audit (D7) is a separate deliverable**; no production scoring change in this milestone.

### D5. Machine-readable reports
- Reuse v2 recording (already has agent id/model-ish/CLI version via `agent`, `taskSetHash`, prompt revision, skill revision, condition, scorer version, timestamp, source evidence, typecheck/build results, scores). Add `modelIdentity` where the agent exposes it (e.g. Codex exec prints `model: gpt-5.3-codex`) into a per-run `model` field if present.
- New aggregate: `benchmarks/results/ai-eval/m26-<agent>-<condition>-<repeat>.json` plus one `m26-compare-summary.json` with the per-condition/per-agent table and CIs where n≥3.
- Apply existing redaction to all recorded source + agent output; keep recordings gitignored; never commit live agent source without a designated, reviewable evidence directory.

### D6. Task coverage
- Use the ten existing M25 task files unchanged (the five deliverable areas listed in the spec map 1:1 to tasks 01–10). Do not add tasks.

### D7. Evaluation-quality audit (m22-1)
- Produce `M26-SCORING-AUDIT-PROPOSAL.md` (documentation only): for each task, list criteria in `tasks/*.md` not enforced by the `m22-1` heuristic; false-positive/negative patterns; cases where valid code fails the task; cases where scored-pass code violates task requirements. Base the examples on actual M26 run recordings. **No production scoring change.**

### D8. Skills diagnostics
- Derive from failed/low-scored tasks: incorrect API selection, missing lifecycle cleanup, wrong reactive deps, styling lifecycle mistakes, invalid form typing, SSR import mistakes, incomplete testing. Map each to `.kilo/skills/<name>/SKILL.md` sections and propose concrete edits in the report.

---

## Implementation task list (for the implementation agent)

1. **Merge M25** (PR #19) and re-verify baseline; branch `m26-ai-skills-effectiveness`.
2. Confirm `node --test scripts/ai-eval/*.test.mjs` → 28/28; run M23/M21 audits.
3. Add model-identity capture to `agents.mjs` (parse `model:` from codex stderr; null otherwise) and thread into recording `agent.model`.
4. Add aggregate/compare-emitting helper (new small script `scripts/ai-eval/bench.mjs`) that reads live recordings + optional repeats and writes the summary JSON with means/ranges/success rates and evidence labels. Keep it reading-only over recordings (no scoring change).
5. Detection + smoke-gate (Stage 1); do not proceed past smoke for any agent without its BLOCKED reason being recorded.
6. Run Stage 2 (Codex skills-on ×3, skills-off ×2) and Stage 3 (Claude, Copilot skills-on/off ×1 if smoke passes). Capture recordings + per-run reports.
7. Replay every live recording offline; confirm identical scores.
8. Run bench summary; group by agent × condition; compute B−A.
9. Audit m22-1 against actual runs; write `M26-SCORING-AUDIT-PROPOSAL.md`.
10. Derive skills-improvement recommendations from failed tasks; propose `.kilo/skills` edits.
11. Write `M26-AI-SKILLS-EFFECTIVENESS-REPORT.md` with the 12 required sections (exec summary, availability, skills-on, skills-off, multi-agent comparison, repeat results, task-level, quality audit, skills recommendations, limitations, reproducibility evidence, conclusions).
12. Commit, open PR, update follow-up refs in M23 report only where factually superseded.

## Validation
- 28/28 tests unchanged; M21/M23 audits pass.
- All recorded live results replay identically.
- Comparison JSON grouped by agent × condition with distinct evidence labels (`live-agent` vs `blocked` vs `simulated`); no simulation used as live evidence.
- Report includes reproducibility evidence (run ids, commits, skill/task/prompt/scorer revisions) and states limitations.

## Risks
- **Unmerged M25 base**: mitigated by merge-first gate (D-steps) and re-verifying SHAs at implementation time, not trusting `01724b3f` blindly.
- Quota/time for multi-repeat live runs: mitigated by staged matrix + stop-on-failure + documented reduction in Limitations.
- Agents absent/unauth at run time: recorded BLOCKED; never fabricated or scored; never substituted with simulation.
- Non-deterministic agents: handled by repeats and variance, not by hiding outliers.

## Out of scope
- Changing M22 scoring (D4).
- Adding tasks, redesigning harness architecture, or introducing non-CLI agents.
