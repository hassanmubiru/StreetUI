# M24 — Recorded Replay & Multi-Agent Compare

**Milestone:** M24 — Recorded Replay & Multi-Agent Compare
**Baseline:** StreetUI with M23 CI gates (`main` at `50586147`)
**Objective:** Complete the harness execution matrix: replay a prior run offline, and compare agents on identical tasks.

## Scope

1. **Recorded replay** (`--mode recorded --replay <run-dir>`):
   - A run directory (default `scripts/ai-eval/results/`) may contain `recording.json`: an array of `{ taskId, agentResult, typecheckResult, buildResult }`.
   - Replay reuses stored results verbatim (no agent spawned, no rebuild), re-scores them, and writes a new report labeled `mode: "recorded"`.
   - Missing/invalid recording, unknown task IDs, or tasks absent from the recording fail explicitly. Replay never fabricates results.
2. **Compare** (`--compare claude,copilot,codex`):
   - Runs the same task set once per agent, then emits a comparison table (per-agent totals, per-task deltas) in the JSON report.
   - Works in sim mode (fixture-labelled) and live mode (BLOCKED agents recorded, not scored).
3. **Tests:** replay round-trip, replay rejects unknown task, compare aggregates per agent, compare records BLOCKED agents.
4. **Report:** `docs/toolchain/m24-report.md` (evidence label `local-workspace`).

## Non-goals

- Verifying live CLI contracts (still BLOCKED).
- Changing scoring semantics (M22 scorer is reused unchanged).

## Validation

- `node --test scripts/ai-eval/*.test.mjs` all pass (including new replay/compare tests).
- Replay of a captured sim run reproduces identical scores offline.
- Compare of two simulated agents produces a valid comparison table.
- `node scripts/ci-workflow-audit.mjs` still passes (no CI changes required this milestone).
