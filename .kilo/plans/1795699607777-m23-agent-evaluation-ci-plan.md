# M23 — Agent Evaluation CI: Implementation Plan

**Milestone:** M23 — Agent Evaluation CI
**Baseline:** StreetUI with M22 Live Agent Evaluation Suite (`main` at `7a68898e`)
**Objective:** Make the M21/M22 AI-surface regressions non-negotiable CI gates instead of local-only checks.

## Scope

1. **Root scripts** (`package.json`):
   - `audit:ai-skills` → `node scripts/ai-skills-verify.mjs`
   - `audit:ai-eval` → `node --test scripts/ai-eval/*.test.mjs`
   - `audit:ai-eval:smoke` → `node scripts/ai-eval/harness.mjs --mode sim --skip-verify --output ci-artifacts/ai-eval-smoke.json`
2. **CI** (`.github/workflows/ci.yml`): a new `ai-surface` job, Node 22, running all three gates and uploading `ci-artifacts/ai-eval-smoke.json` plus `benchmarks/results/ai-skills/ai-skills-verify.json` on failure or success (`if: always()`).
3. **Workflow audit** (`scripts/ci-workflow-audit.mjs`): require the new job's gate lines in `ci.yml` (`audit:ai-skills`, `audit:ai-eval`, `audit:ai-eval:smoke`, the artifact upload of the smoke report) so the gates cannot be silently dropped from CI.
4. **Report:** `docs/toolchain/m23-report.md` with verified evidence labels (`local-workspace`).

## Non-goals

- Live agent execution (still BLOCKED; no CLIs in this environment).
- Recorded replay / multi-agent compare (future milestone).
- Any change to release or browser-validation workflows.

## Validation

- `node scripts/ci-workflow-audit.mjs` passes with the new assertions.
- `node scripts/ai-skills-verify.mjs` → 0 findings.
- `node --test scripts/ai-eval/*.test.mjs` → all pass.
- `node scripts/ai-eval/harness.mjs --mode sim --skip-verify --output ci-artifacts/ai-eval-smoke.json` writes the artifact.
- Simulation is explicitly labeled a smoke test; live-agent scores must never be fabricated.

## Risks

| Risk | Mitigation |
|---|---|
| CI billing lock keeps checks failing repo-wide | Gates run locally first; PR merge decision stays with the owner |
| Workflow audit drift | Extend `ci-workflow-audit.mjs` in the same commit as `ci.yml` |
| Eval smoke artifacts polluting git | `ci-artifacts/` is already ignored for evidence |
