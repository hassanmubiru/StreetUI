# M22 — Live Agent Evaluation Suite: Implementation Report

**Milestone:** M22 — Live Agent Evaluation Suite
**Date:** 2026-12-09
**Branch:** `m15-14-source-changes` (worktree `neon-newspaper`)
**Baseline:** StreetUI 3.4.0 with M21 AI Skills (`main` at `7ca4782f`)
**Status:** IN PROGRESS — harness functional, live agent execution BLOCKED

---

## Objective

Build an evaluation framework that measures how well AI agents (Claude Code, GitHub Copilot, OpenAI Codex) use StreetUI skills to complete real development tasks.

---

## What Was Delivered

### Evaluation Harness (`scripts/ai-eval/harness.mjs`)

The main orchestration script that:
1. Sets up a fresh project template for each task
2. Runs the agent (live, simulated, or recorded)
3. Verifies the result (TypeScript compile, production build)
4. Scores the result (0–3 per dimension, 9 total per task)
5. Produces a structured JSON report

**Usage:**
```sh
node scripts/ai-eval/harness.mjs --mode sim --tasks 01,02
node scripts/ai-eval/harness.mjs --mode sim --agent claude
node scripts/ai-eval/harness.mjs --mode live --agent claude
```

### Scoring Module (`scripts/ai-eval/scorer.mjs`)

Scores each task on three dimensions:

| Dimension | 3 | 2 | 1 | 0 |
|---|---|---|---|---|
| **API Correctness** | Correct API, no internal imports, no JSX | Minor misuse | Significant errors | Wrong approach |
| **TypeScript** | Zero errors | ≤5 errors | Many errors | Compilation blocked |
| **Build** | Clean build | Warnings only | Fixable errors | Cannot build |

### Simulation Module (`scripts/ai-eval/simulator.mjs`)

Simulates agent behavior from task scripts (`NN-sim.md` files). Each script specifies expected tool calls (READ, WRITE, EXEC, ERROR, EXIT) and their outputs. The simulator parses these and produces mock agent results.

### Evaluation Template (`scripts/ai-eval/templates/streetui-eval-template/`)

Minimal StreetUI project for evaluation tasks:
- `src/app.ts` — empty page ready for agent to fill in
- `src/main.ts` — mount point with `BrowserDOMAdapter`
- `src/server.ts` — SSR entry with `renderToString`
- `tsconfig.json`, `package.json`, `index.html`

### Simulation Task Scripts

- `01-sim.md` — Task 01: Basic App (6 events: READ, WRITE, EXEC, EXIT)
- Generic fallback for tasks 02–10 (simulator handles missing scripts)

---

## Verification Results

### Harness Test (sim mode, tasks 01–02)

```
=== StreetUI AI Evaluation Harness ===
Mode: sim | Agent: claude

[01] basic-app
  sim: 6 events
  typecheck: exit=0
  build: exit=1 (expected — sim doesn't write real files)
  score: api=2 ts=3 build=1 total=6/9

[02] component-dsl
  sim: 3 events
  typecheck: exit=0
  build: exit=1 (expected)
  score: api=2 ts=3 build=1 total=6/9

=== Aggregate Score ===
  TOTAL: 12/18 (67%)
  STATUS: Needs Improvement
```

### M21 Skills Verification

```
AI SKILLS VERIFY PASS: 0 finding(s)
```

---

## Architecture

```
scripts/ai-eval/
  harness.mjs          # Orchestration: setup → agent → verify → score
  scorer.mjs           # Scoring: API correctness, TypeScript, build
  simulator.mjs        # Sim mode: parse task scripts → mock agent results
  runner.mjs           # Live mode: spawn agent CLI (not yet implemented)
  templates/
    streetui-eval-template/   # Clean project for each task
      src/app.ts, main.ts, server.ts
      package.json, tsconfig.json, index.html
  tasks/               # M21: 10 evaluation task .md files
  01-sim.md            # Simulation script for task 01
  results/             # JSON output per run
```

## Execution Modes

| Mode | Status | Description |
|---|---|---|
| `sim` | **WORKING** | Uses task scripts to simulate agent behavior. No real agent needed. |
| `live` | **BLOCKED** | Spawns real agent CLI (`claude`, `gh copilot`, `codex`). Requires installed + authenticated agent tools. |
| `recorded` | **PLANNED** | Replay from previous live run. Not yet implemented. |

---

## Limitations

1. **Live agent execution BLOCKED** — Claude Code, Copilot, and Codex CLIs must be installed and authenticated. This environment does not have them.

2. **Simulation build verification slow** — Each task in sim mode still runs `npm install` + `npm run build` in the template project. For 10 tasks, this can take 5+ minutes. Future: add `--skip-build` flag for faster iteration.

3. **Simulation doesn't test real agent quality** — Sim mode validates the harness infrastructure, not agent behavior. Real evaluation requires live agents.

4. **Scoring rubric needs human review** — Automated scoring checks for common patterns (internal imports, JSX, compile usage) but cannot evaluate code quality or architectural decisions. Human review is needed for edge cases.

5. **No multi-agent comparison** — Currently runs one agent at a time. Comparing Claude vs Copilot vs Codex requires separate runs.

---

## Files Changed

```
scripts/ai-eval/
  harness.mjs              (new — orchestration)
  scorer.mjs               (new — scoring logic)
  simulator.mjs            (new — simulation mode)
  templates/
    streetui-eval-template/
      package.json         (new)
      tsconfig.json        (new)
      index.html           (new)
      src/app.ts           (new)
      src/main.ts          (new)
      src/server.ts        (new)
  01-sim.md                (new — simulation script for task 01)
  results/                 (new — JSON output directory)

.kilo/plans/1795699607777-m22-live-agent-evaluation-plan.md  (new)
M22-LIVE-AGENT-EVALUATION-REPORT.md                          (new)
```

---

## Next Steps

1. **Add `--skip-build` flag** — speed up sim mode iteration
2. **Write sim scripts for tasks 02–10** — more detailed simulation coverage
3. **Implement live agent runner** — when agent CLIs are available
4. **Add recorded mode** — replay previous live runs for offline scoring
5. **Add `--compare` mode** — run same task with multiple agents, compare scores
6. **CI integration** — add `node scripts/ai-eval/harness.mjs --mode sim` to CI pipeline
7. **Human review workflow** — export results for human review of edge cases

---

## Security Note

No secrets or tokens are used in the evaluation harness. Agent authentication is handled by the agent CLI tools themselves (`claude`, `gh`, `codex`), not by the harness.
