# M24 — Recorded Replay & Multi-Agent Compare

**Milestone:** M24 — Recorded Replay & Multi-Agent Compare
**Date:** 2026-12-11
**Branch:** `m24-eval-replay-compare` (from `main` at `50586147`, the M23 merge)
**Status:** COMPLETE locally; live agent execution remains BLOCKED.

## Objective

Complete the evaluation harness execution matrix with offline replay of recorded evidence and per-agent comparison on identical tasks, without changing M22 scoring semantics.

## Delivered

### Recorded replay

Single-agent `sim` and `live` runs now write `scripts/ai-eval/results/recording.json` by default, or an explicit path via `--recording <path>`. Compare runs write `recording-<agent>.json`.

Recording schema `streetui-ai-eval-recording/v1` stores, per scored task:

- `taskId`
- `agentResult`, `typecheckResult`, and `buildResult`
- `sourceFiles`: relative source paths and their contents, allowing API correctness to be re-scored without the original project directory

Replay usage:

```sh
node scripts/ai-eval/harness.mjs --mode recorded --replay scripts/ai-eval/results/recording.json
node scripts/ai-eval/harness.mjs --mode recorded --replay scripts/ai-eval/results --tasks 01,02
```

Replay spawns no agent and runs no TypeScript/build command. It validates the recording and re-scores the stored evidence. Replayed entries are labeled `REPLAYED`, and the report states `REPLAY COMPLETE — offline re-score of recorded evidence, not a new agent run`.

Invalid JSON, unknown or duplicate task IDs, missing result objects, malformed source evidence, and requested tasks absent from the recording all fail explicitly. `--replay` requires recorded mode, and recorded mode requires `--replay`.

### Multi-agent comparison

```sh
node scripts/ai-eval/harness.mjs --mode sim --compare claude,copilot --tasks 01,02 --skip-verify
```

`--compare` accepts two or more distinct agents. Each receives the same task set and a separate summary. The JSON report contains:

- `agents`: requested agent order
- `comparison`: per-agent scored/blocked counts and API/TypeScript/build/total scores
- `runs`: complete results and summary for each agent

Live agents whose CLI is unavailable are preserved as `BLOCKED`, never converted into zero-scored agent attempts. Comparison exits unsuccessfully only when every agent has zero scored tasks.

### Scoring reuse

`scorer.mjs` now exposes `scoreApiSources()` alongside the file-based `scoreApiCorrectness()`. Live and recorded execution use the same API, TypeScript, and build scoring rules.

### Regression coverage

19 tests cover the M22 behavior plus:

- replay reproduces a recorded sim task's score without an agent or verification run
- replay requires an explicit recording and rejects absent tasks
- malformed source evidence is rejected
- simulated comparison returns both agents' runs and comparison rows
- blocked agents remain blocked in comparison output

## Verification (evidence label: `local-workspace`)

| Gate | Result |
|---|---|
| `node --test scripts/ai-eval/*.test.mjs` | 19 pass / 0 fail |
| `corepack pnpm@9.15.4 run audit:ai-eval:smoke` | 10/10 tasks, 30/30 API simulation smoke; recording written |
| Full offline replay of that recording | 10/10 `REPLAYED`, identical 30/30 API-only result |
| Simulated Claude/Copilot comparison, tasks 01–02 | Both 6/6; comparison JSON written to `ci-artifacts/ai-eval-compare.json` |
| `node scripts/ci-workflow-audit.mjs` | `WORKFLOW AUDIT OK — 275 assertions` |
| `node scripts/ai-skills-verify.mjs` | `AI SKILLS VERIFY PASS: 0 finding(s)` |

The 30/30 and 6/6 figures are simulation-only infrastructure results on the evaluation template, not agent proficiency evidence. TypeScript and build verification were explicitly skipped in these runs.

## Limitations

- Live CLI invocation contracts remain unverified because the supported agent CLIs are unavailable in this environment.
- Simulated agents use the same fixtures, so their comparison validates aggregation and reporting, not relative agent quality.
- Recordings can contain source code and agent stdout/stderr. Review live-run recordings before sharing or committing them.
- Automated scoring remains heuristic and does not replace human code review.

## Files changed

```
scripts/ai-eval/harness.mjs        (recording, replay, comparison, shared run/summary pipeline)
scripts/ai-eval/scorer.mjs         (source-based scoring entry point)
scripts/ai-eval/harness.test.mjs   (19-test suite, including replay/compare)
.kilo/plans/1795699607777-m24-eval-replay-compare-plan.md
docs/toolchain/m24-report.md
```

No release, dependency, runtime-package, or CI-workflow changes were required.
