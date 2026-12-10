# M22 — Live Agent Evaluation Suite: Implementation Report

**Milestone:** M22 — Live Agent Evaluation Suite
**Date:** 2026-12-10
**Branch:** `m15-14-source-changes` (worktree `neon-newspaper`)
**Baseline:** StreetUI with M21 AI Skills (`main` at `7ca4782f`)
**Status:** Infrastructure COMPLETE; live agent execution BLOCKED. The original M22 commit (`34c8b68c`) was followed by hardening and regression tests that are staged locally, not yet committed or pushed.

---

## Objective

Build an evaluation framework that measures how well AI agents (Claude Code, GitHub Copilot, OpenAI Codex) use StreetUI skills to complete real development tasks. M21 supplied 10 task definitions; M22 supplies the harness, scorer, and simulation fixture runner around them.

---

## What Was Delivered

### Evaluation Harness (`scripts/ai-eval/harness.mjs`)

Orchestrates each task: fresh template copy → simulated or live agent run → optional TypeScript/build verification → scoring → JSON report.

**Verified CLI behavior:**
- `--mode sim|live` (default `sim`); unknown or incomplete arguments fail with a clear error
- `--agent claude|copilot|codex` selects the live command adapter
- `--tasks 01,02` filters tasks; unknown task IDs fail
- `--skip-build`, `--skip-typecheck`, `--skip-verify` make simulation runs fast and explicit
- `--output <path>` selects the JSON report location
- `recorded` mode exits 1 with "not implemented"; it never fabricates a run
- A missing live-agent CLI is recorded per task as `status: "BLOCKED"` (for example ENOENT) instead of being scored as an agent failure
- Child processes are settled exactly once and their timeout handles are cleared, so a run exits promptly after the last task

**Usage:**
```sh
node scripts/ai-eval/harness.mjs --mode sim --skip-verify
node scripts/ai-eval/harness.mjs --mode sim --tasks 01,02 --skip-verify
node scripts/ai-eval/harness.mjs --mode live --agent claude
```

### Scoring Module (`scripts/ai-eval/scorer.mjs`)

Each task scores 0–3 on up to three dimensions. A skipped or unavailable check scores `null` and is excluded from the maximum, so a skipped build can never inflate a percentage.

| Dimension | 3 | 2 | 1 | 0 |
|---|---|---|---|---|
| API correctness | Public barrel imports only, no JSX | `compile()` missing on tasks that require it (01, 08) | Internal `@streetui/*` import or JSX found | No readable source evidence |
| TypeScript | Zero `error TS` diagnostics | 1–5 diagnostics | 6+ diagnostics, or a nonzero result without TS diagnostics | (blocked/skipped → excluded) |
| Build | Clean exit | Nonzero with warnings only | Nonzero with blocking errors, or timeout | (blocked/skipped → excluded) |

Source evidence is read from the task project's `src/` only; `node_modules/`, `dist/`, and `.git/` are excluded so dependency code cannot contaminate API scores.

### Simulation Module (`scripts/ai-eval/simulator.mjs`)

Parses committed `NN-sim.md` fixture scripts (READ/WRITE/EXEC/ERROR/EXIT) into tool-call events. Simulation output is always marked `simulated: true`, errors surface through `stderr` with the script's exit code, and the generic fallback states that no task script was found rather than claiming agent success. Simulation never writes task files; it is a harness fixture, not an agent proxy.

### Evaluation Template (`scripts/ai-eval/templates/streetui-eval-template/`)

Minimal StreetUI project (`app.ts`, `main.ts`, `server.ts`, `tsconfig.json`, `package.json`, `index.html`) copied fresh per task under `results/task-<id>/project/`.

### Simulation Task Scripts

`01-sim.md` through `10-sim.md` are committed. Only `01-sim.md` carries a detailed fixture; 02–10 are minimal `WRITE` + `EXEC npm run build` + `EXIT 0` fixtures. They exercise the parser for every task ID and do not represent expected agent behavior.

### Tests (`node --test scripts/ai-eval/*.test.mjs`)

14 tests cover scorer rules (public API, JSX, generics, compile requirement, zero-evidence), TypeScript/build score bands and skipped checks, simulation parsing and fallback honesty, subprocess cleanup, ENOENT blocking, recorded-mode failure, and a fast end-to-end simulation report.

### Housekeeping

`scripts/ai-eval/results/` is gitignored so generated task projects and JSON reports never enter the repo.

---

## Verification Results

**Unit and integration tests:**
```
node --test scripts/ai-eval/*.test.mjs
tests 14 | pass 14 | fail 0
```

**Full simulation (`--mode sim --skip-verify`):**
```
Tasks scored: 10/10; blocked: 0
API: 30/30 | TypeScript: 0/0 | Build: 0/0 | TOTAL: 30/30
STATUS: SIMULATION COMPLETE — infrastructure smoke test only, not agent proficiency evidence
Results: scripts/ai-eval/results/full-sim.json
```

The 30/30 API score is measured on the untouched evaluation template and only proves the scoring pipeline runs; it is not an agent-quality result, and no TypeScript or build verification ran.

**M21 skills regression:**
```
node scripts/ai-skills-verify.mjs
AI SKILLS VERIFY PASS: 0 finding(s)
```

---

## Execution Modes

| Mode | Status | Description |
|---|---|---|
| `sim` | WORKING | Fixture-driven tool-call events; validates harness/scorer/report plumbing. No real agent. |
| `live` | BLOCKED | Command adapters exist for `claude`, `gh copilot`, `codex`, but the exact live invocation contracts are unverified and the CLIs are not installed/authenticated in this environment. Missing CLIs are reported as BLOCKED per task. |
| `recorded` | NOT IMPLEMENTED | Explicitly fails instead of producing fabricated results. |

---

## Limitations

1. **Live agents BLOCKED** — no Claude Code/Copilot/Codex CLI is installed and authenticated here, and the proposed invocation flags (`claude --print --output-format stream-json`, `gh copilot invoke`, `codex --print`) need verification against each tool's current CLI before being treated as supported.
2. **Simulation is not agent evaluation** — fixture events cannot measure API quality; real evaluation requires live agents.
3. **No multi-agent comparison or recorded replay yet** — both are future work.
4. **Automated scoring is heuristic** — internal imports, JSX, and diagnostics counting are checked mechanically; code-quality and architecture judgments still need human review.

---

## Files Changed (since M22 commit `34c8b68c`, uncommitted)

```
scripts/ai-eval/harness.mjs            (hardened CLI, subprocess lifecycle, skip flags, --output, live BLOCKED handling)
scripts/ai-eval/scorer.mjs             (source-only evidence, null for skipped checks, per-task compile requirement)
scripts/ai-eval/simulator.mjs          (honest fallback/errors, simulated flag, exported parser)
scripts/ai-eval/scorer.test.mjs        (new)
scripts/ai-eval/simulator.test.mjs     (new)
scripts/ai-eval/harness.test.mjs       (new)
.gitignore                             (ignore scripts/ai-eval/results/)
M22-LIVE-AGENT-EVALUATION-REPORT.md    (this report)
```

---

## Next Steps

1. Commit and open the M22 PR (local only; no git mutation performed without confirmation)
2. Verify and correct the live CLI invocation contracts for Claude Code, Copilot, and Codex
3. Implement recorded replay and a `--compare` multi-agent mode
4. Wire `node --test scripts/ai-eval/*.test.mjs` and a `--mode sim --skip-verify` smoke run into CI

---

## Security Note

No secrets or tokens are used in the evaluation harness. Agent authentication belongs to the agent CLIs themselves.
