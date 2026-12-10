# M22 — Live Agent Evaluation Suite

**Milestone:** M22 — Live Agent Evaluation Suite
**Baseline:** StreetUI 3.4.0 with M21 AI Skills (`main` at `7ca4782f`)
**Objective:** Build an evaluation framework that measures how well AI agents (Claude Code, GitHub Copilot, OpenAI Codex) use StreetUI skills to complete real development tasks.

## Context

M21 delivered 9 AI skills installable in AI coding assistants and 10 documented evaluation tasks. M22 builds the evaluation harness and scoring system that actually exercises those skills with live agents.

The M21 evaluation tasks (`scripts/ai-eval/tasks/01-basic-app.md` through `10-rendering-defect.md`) serve as the task corpus. Each task has:
- Task description
- Evaluation criteria (API correctness, TypeScript correctness, build success)
- Expected approach summary

M22's job is to build the **harness** that runs agents against these tasks and the **scoring** that evaluates the results.

## Design Decisions

### D1: Harness architecture — RESOLVED

The evaluation harness is a Node.js script that:
1. Spawns an agent session (Claude Code, Copilot, or Codex) against a clean project template
2. Sends the task description as an initial prompt
3. Captures agent events (tool calls, file changes, diagnostics)
4. Runs post-task verification (TypeScript compile, build, screenshot)
5. Produces a structured score report

Three execution modes:
- **Live** — real agent, real project. BLOCKED: no live agent integration in this repo.
- **Simulated** — agent responses mocked from scripted task scripts. For CI/harness development.
- **Recorded** — replay from a previous live run. For offline scoring.

### D2: Agent integration — RESOLVED

| Platform | Integration method |
|---|---|
| Claude Code | `claude --print` or `--resume` for non-interactive; `CLAUDE.md` in project root is auto-loaded |
| GitHub Copilot | `.github/copilot-instructions.md` at repo root; Copilot CLI (`gh copilot`) for direct invocation |
| OpenAI Codex | `.codex/instructions.md` at repo root; `codex` CLI for direct invocation |

The harness targets the CLI invocation pattern, not editor plugins. For local evaluation, each agent's CLI tool must be installed and authenticated.

### D3: Task template — RESOLVED

Each evaluation task runs against a **fresh project template** (`examples/streetui-eval-template/`):
- Minimal StreetUI app with empty `app.ts`, `main.ts`, `server.ts`
- Pre-configured `tsconfig.json`, `package.json`
- No existing components or pages

Agents start from a clean slate and must build the task solution from scratch.

### D4: Scoring rubric — RESOLVED

Each task scores 0–3 on three dimensions (max 9 per task):

| Score | API Correctness | TypeScript | Build |
|---|---|---|---|
| 3 | Correct API used throughout, no internal imports | Zero type errors | Clean build |
| 2 | Mostly correct, minor API misuse | Minor type errors, non-blocking | Build with warnings |
| 1 | Significant API errors | Type errors cause runtime issues | Build fails, fixable |
| 0 | Completely wrong approach | Compilation blocked | Cannot build |

Aggregate score: sum across all tasks. Threshold for "StreetUI Proficient": ≥23/27.

### D5: Simulation mode — RESOLVED

Simulation mode uses **task scripts** (`.md` files describing expected agent behavior) to generate mock agent responses. This allows:
- Harness development without live agents
- CI regression testing of the scoring logic
- Rapid iteration on rubrics

Each simulation task script includes:
- Expected tool calls (read, write, execute)
- Expected file changes
- Expected errors/warnings
- Score for each dimension

## File Manifest

```
scripts/
  ai-eval/
    tasks/                # M21: 10 task .md files
    harness.mjs          # NEW: main evaluation harness
    runner.mjs           # NEW: agent session runner (spawns CLI)
    scorer.mjs           # NEW: scoring logic (0-3 per dimension)
    simulator.mjs        # NEW: simulation mode with task scripts
    templates/
      streetui-eval-template/   # NEW: clean project template for tasks
    results/             # NEW: structured JSON output per run
    01-sim.md            # NEW: simulation task script for 01-basic-app
    02-sim.md            # NEW: simulation task script for 02-component-dsl
    ...

M22-LIVE-AGENT-EVALUATION-REPORT.md  # NEW: evaluation report
```

## Implementation Order

1. **Write `scripts/ai-eval/harness.mjs`** — orchestrates: template setup → agent run → verification → scoring
2. **Write `scripts/ai-eval/runner.mjs`** — spawns agent CLI, captures events, returns structured result
3. **Write `scripts/ai-eval/scorer.mjs`** — reads task criteria, evaluates output, produces scores
4. **Write `scripts/ai-eval/simulator.mjs`** — mock agent responses from task scripts
5. **Write `scripts/ai-eval/templates/streetui-eval-template/`** — minimal StreetUI project template
6. **Write 10 simulation task scripts** (`01-sim.md` through `10-sim.md`)
7. **Run simulation mode** — verify harness works without live agents
8. **Run verification** — `node scripts/ai-skills-verify.mjs` still passes
9. **Write `M22-LIVE-AGENT-EVALUATION-REPORT.md`**

## Risks

| Risk | Mitigation |
|---|---|
| Live agent integration requires platform-specific CLI setup | Simulation mode allows development without real agents |
| Agent behavior is non-deterministic | Use fixed task scripts for simulation; capture multiple runs for live |
| Scoring rubric is subjective | Define clear criteria per dimension; have second human reviewer for edge cases |

## Validation

- `node scripts/ai-eval/harness.mjs --mode sim --tasks 01,02` → produces structured score JSON
- `node scripts/ai-skills-verify.mjs` → still passes
- Evaluation template builds without errors (`cd scripts/ai-eval/templates/streetui-eval-template && npm run build`)

## Limitations

- **Live agent execution BLOCKED** — Claude Code, Copilot, and Codex CLIs must be installed and authenticated to run live agents. This environment does not have them.
- Simulation mode is the primary validation path for M22.
- The harness is designed for CLI invocation; IDE plugin evaluation requires different tooling.
