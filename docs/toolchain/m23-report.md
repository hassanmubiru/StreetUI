# M23 — Agent Evaluation CI

**Milestone:** M23 — Agent Evaluation CI
**Date:** 2026-12-10
**Branch:** `m23-agent-eval-ci` (from `main` at `7a68898e`, the M22 merge)
**Status:** COMPLETE locally; CI execution subject to the repo's known billing-lock check failures.

## Objective

Make the M21/M22 AI-surface regressions CI gates instead of local-only checks, so skills, scorer, simulator, and harness cannot silently drift.

## Delivered

### Root scripts (`package.json`)

| Script | Command |
|---|---|
| `audit:ai-skills` | `node scripts/ai-skills-verify.mjs` |
| `audit:ai-eval` | `node --test scripts/ai-eval/*.test.mjs` |
| `audit:ai-eval:smoke` | `node scripts/ai-eval/harness.mjs --mode sim --skip-verify --output ci-artifacts/ai-eval-smoke.json` |

### CI job (`.github/workflows/ci.yml`)

New `ai-surface` job (Node 22, `timeout-minutes: 20`):

1. `pnpm install --frozen-lockfile`
2. `pnpm run audit:ai-skills`
3. `pnpm run audit:ai-eval`
4. `pnpm run audit:ai-eval:smoke`
5. Upload `ci-artifacts/ai-eval-smoke.json` and `benchmarks/results/ai-skills/ai-skills-verify.json` with `if: always()`

### Workflow audit extension (`scripts/ci-workflow-audit.mjs`)

`ci.yml` must retain the three new gate commands and both artifact paths. Dropping the job or any gate from CI now fails `audit:workflow` in the `build` job.

## Verification (evidence label: `local-workspace`)

| Gate | Result |
|---|---|
| `node scripts/ci-workflow-audit.mjs` | `WORKFLOW AUDIT OK — 275 assertions` |
| `node scripts/ai-skills-verify.mjs` | `AI SKILLS VERIFY PASS: 0 finding(s)` |
| `node --test scripts/ai-eval/*.test.mjs` | 14 pass / 0 fail |
| `corepack pnpm@9.15.4 run audit:ai-eval:smoke` | 10/10 tasks scored, 30/30 API smoke, `ci-artifacts/ai-eval-smoke.json` written |

The smoke run is labeled `SIMULATION COMPLETE — infrastructure smoke test only, not agent proficiency evidence` by the harness itself; it validates the pipeline, not agent quality.

## Limitations

- Live agent execution remains BLOCKED (no Claude/Copilot/Codex CLIs installed or authenticated here); the harness reports missing CLIs as `BLOCKED` per task and recorded replay is still unimplemented.
- CI in this repo is currently failing repo-wide (billing-lock pattern); these gates were verified locally and will execute in CI once checks recover.
- Simulation scores are not agent-quality evidence, by design.

## Next steps

- M24: recorded replay mode and multi-agent `--compare` scoring.
- Verify the live CLI invocation contracts (`claude`, `gh copilot`, `codex`) before treating live mode as supported.
