# M25 — Live Agent Execution & Evaluation Validity: Implementation Plan

**Milestone:** M25 — Live Agent Execution & Evaluation Validity
**Branch:** `m25-live-agent-evaluation` (create from `main` @ `483ebf55`, M24 merge)
**Baseline:** M21 skills (`3740f3dc`), M22 harness/scorer (`7a68898e`), M23 CI (`50586147`), M24 replay/compare (`483ebf55`)
**Decision:** **Live execution authorized, auto-detect (recommended option).** Implementation agent discovers installed/authenticated CLIs, runs live tasks where available, marks unavailable agents `BLOCKED`. No simulated evidence counts toward live acceptance.

---

## Current state (verified from source, supersedes older reports)

- `scripts/ai-eval/harness.mjs`: modes `sim|live|recorded`, `--compare`, `--skip-build/--skip-typecheck/--skip-verify`, recording v1 (`{schema, mode, agent, tasks:[{taskId, agentResult, typecheckResult, buildResult, sourceFiles}]}`), replay validates entries. Live paths are **provisional/invented**:
  - `claude --print --output-format stream-json` (harness.mjs:132) — prompt is piped via stdin, which is wrong for Claude Code print mode (Claude Code reads the task from argv `-p/--print <prompt>`, not stdin).
  - `gh copilot invoke` (harness.mjs:133) — not a real GitHub CLI subcommand (GitHub Copilot completion is via `gh copilot suggest`/`gh copilot explain`; there is no generic `gh copilot invoke` agent runner).
  - `codex --print` (harness.mjs:134) — Codex CLI has no `--print` flag; correct non-interactive entry is `codex exec "<prompt>"` (docs install `https://developers.openai.com/codex/cli`).
- `setupTask()` (harness.mjs:84) copies the template to `results/task-<id>/` — **shared across agents**, deleted and recreated per task. In `--compare`, later agents overwrite earlier agents' directories. M25 must isolate per agent × task × condition.
- Template (`scripts/ai-eval/templates/streetui-eval-template/`) builds via `streetui build` from `workspace:*` deps; requires a workspace-capable install or the fallback path must be defined when running outside the repo. Today the harness runs builds inside `results/task-*/project/`, which is inside the workspace tree, so `workspace:*` should resolve via the root `pnpm-workspace.yaml` **only if** install was run there — the implementer must verify build actually succeeds in a clean copied template (no prior `node_modules`) and, if `workspace:*` fails there, switch the template dependency resolution (e.g. link to root-installed `streetui`/`@streetui/cli` paths) rather than letting live runs fail for template reasons.
- Scorer (`scorer.mjs`) is a coarse heuristic (internal imports / JSX / `compile()` on 01+08; TS error bands; build exit). M25 must **not** change weights/semantics. Task criteria files contain stricter checks (e.g. task 01 template expectations) that the current scorer does **not** enforce — acceptable for M25; record this validity gap in the report, do not silently "upgrade" scoring.
- Skills live in `.kilo/skills/` with host files `CLAUDE.md`, `.github/copilot-instructions.md`, `.codex/instructions.md` committed on main. Skill revision = content hash already computed by `scripts/sync-skills.mjs`/`ai-skills-verify.mjs`; M25 records that hash (and host-file hash if skills-enabled conditions copy them).

---

## Design rules (non-negotiable)

1. **No fabricated evidence.** `sim`, `recorded`, `live-agent`, `blocked` are distinct evidence labels everywhere (console, JSON, report). Simulated runs never satisfy live acceptance.
2. **No invented CLI flags.** Adapters must be built from each tool's actual `--help`/docs, verified by a smoke invocation. If a flag is unverified, the agent is `BLOCKED` with `reason: "cli-contract-unverified"`.
3. **CLI failure ≠ agent failure.** Spawn ENOENT, auth errors, version/help failures, and timeouts during launch are `BLOCKED`, not scored 1. Only a successfully launched agent that produces (or fails to produce) source output is scored.
4. **No credential exposure.** Detection may run `--version`/`--help` and lightweight auth-status probes documented by each CLI. Never print/store tokens, never feed secrets via argv; never record env dumps. Authentication "available" = the CLI's own documented status command exits 0 (or a trivial non-task prompt succeeds), recorded as boolean + command name only.
5. **Freeze M22 scoring.** `scoreApiSources`, `scoreTypeScript`, `scoreBuild`, thresholds (23/27), and `null`-for-skipped semantics unchanged.

---

## Ordered implementation steps

### 1. Branch & workspace isolation (harness.mjs)

- [ ] Create branch `m25-live-agent-evaluation` from `main`.
- [ ] Replace `setupTask(taskId)` with `setupRunDir(agent, taskId, condition, runId)` → `results/runs/<runId>/<agent>/<condition>/task-<id>/project/`. `runId` defaults to a timestamp; `--run-id <id>` overrides (for repeatability tests §6). Previous run directories are never deleted by a new run.
- [ ] In `runEvaluation`, thread `agent`, `condition` (`skills` | `no-skills`), and `runId` through; capture `agentResult`, `typecheckResult`, `buildResult`, `sourceFiles` per task as today but under the isolated directory.
- [ ] Skills conditions: `skills` copies the three host instruction files (`CLAUDE.md`, `.github/copilot-instructions.md`, `.codex/instructions.md`) plus a `SKILLS.md` manifest entry into the project root; `no-skills` omits them. Record condition + skill revision hash per task/run. Default final live conditions: run **with skills** for all available agents; run **without skills** only where it doesn't double cost prohibitively — implementer's call, but never mix conditions inside one comparison without labeling.

### 2. Agent adapter module (new `scripts/ai-eval/agents.mjs`)

Replace inline `runLiveAgent` with verified adapters. Each adapter exposes `detect()` and `run({cwd, prompt, timeoutMs})`:

- [ ] **Detection** (no network, no quota): `which`-equivalent spawn of `--version` and `--help` (Codex: `codex --version`, `codex exec --help`; Claude: `claude --version`, `claude --help`; Copilot: `gh --version`, `gh copilot --help`). Parse version string if present; store raw short output (truncated, credential-free).
- [ ] **Auth probe**: only documented, harmless checks (e.g. Codex/Claude print an auth hint on unauthenticated `--version`/`exec --help` failures are *not* sufficient — prefer each CLI's documented status/login-check command if one exists; otherwise mark auth `unknown` and let the controlled task prove availability). Record `authAvailable: true|false|"unknown"` + how it was determined. Never read config files for tokens.
- [ ] **Claude Code adapter**: non-interactive execution via `claude -p "<prompt>"` (prompt as argv, per Claude Code docs) inside the project cwd; add only flags confirmed via `claude --help` (e.g. `--output-format` if present). Capture stdout/stderr/exit; treat spawn ENOENT as BLOCKED.
- [ ] **Codex adapter**: `codex exec "<prompt>"` in project cwd (per Codex CLI docs), flags only if confirmed in `codex exec --help`. Note: Codex exec runs with its own sandbox/permissions defaults; do not add bypass flags unless documented and necessary for file edits inside the temp project — if edits are blocked by sandbox, record BLOCKED with the exact stderr reason.
- [ ] **Copilot adapter**: there is no supported headless file-editing agent mode in `gh copilot` (suggest/explain only). Unless `gh copilot --help`/installed version proves otherwise during implementation, Copilot = `BLOCKED` with `reason: "no-headless-agent-mode"`. Do not keep the fictional `gh copilot invoke`.
- [ ] **Timeouts**: per-task agent timeout configurable (`--agent-timeout <ms>`, default 600000). Timeout = the agent run is recorded as `BLOCKED` with `reason: "agent-timeout"` *only if* no source changed; if source changed before timeout, score the partial output and note `timedOut: true`. Decide and document in code; never score a pure launch timeout as API failure.
- [ ] **Controlled smoke task before full suite**: one trivial prompt ("create src/hello.txt containing 'ok'") per available agent. Failure → agent BLOCKED with reason; success → proceed to real tasks. This protects quota and proves the contract.

### 3. Provenance & recording schema v2 (harness.mjs)

- [ ] Bump recording schema to `streetui-ai-eval-recording/v2`. Top-level adds: `schema`, `generatedAt`, `agent: {id, cliVersion, adapter, authAvailable}`, `conditions: [..]`, `provenance: { taskSetHash, promptRevision, skillRevision, scorerVersion }`.
  - `taskSetHash`: SHA-256 over concatenated `tasks/*.md` contents (sorted by task id).
  - `promptRevision`: SHA-256 of the prompt template string in `extractTaskPrompt` (after M25 prompt changes) or an explicit constant bumped on change; document which.
  - `skillRevision`: SHA-256 over `.kilo/skills/**/SKILL.md` + `references/**` contents (reuse hashing approach from `scripts/sync-skills.mjs`), or `"none"` for no-skills condition. Per-task entries also carry `taskId`; run-level provenance is enough if identical across tasks in a run — simplest: put provenance at top level plus `condition` per task entry.
  - `scorerVersion`: constant in `scorer.mjs`, bump only if semantics change (M25: introduce as `"m22-1"` without changing behavior).
- [ ] `loadRecording` accepts v1 (existing `{schema?, mode, agent, tasks}` without provenance) and v2; v1 replay keeps working (provenance fields default to `"unknown"`). Keep all current validations (unknown/duplicate task, malformed source evidence, missing results).
- [ ] Redaction: before writing, strip/flag fields likely to contain credentials (`authorization`, `token`, `password`, `secret`, `api_key` keys case-insensitive, and `sk-…`/`ghp_…`/`gho_…`-style patterns in stdout/stderr). Record `redactions: n`. Keep recordings gitignored (already are); note in report: review before sharing.

### 4. Live verification pipeline (harness.mjs, no skip flags for final runs)

- [ ] `--mode live` final runs **reject** `--skip-build`/`--skip-typecheck`/`--skip-verify` (error: "final live measurements must run full verification"). Sim mode may still skip.
- [ ] After agent run: collect `src/**` sources (use existing `captureSources`), run `verifyTypecheck` then `verifyBuild` in the isolated project, then `scoreTask` unchanged.
- [ ] Verify template self-containment first: fresh copy → install/link → `tsc --noEmit` → `streetui build` must pass on the untouched template before any agent run; if `workspace:*` fails outside a workspace install, fix template resolution (documented approach, e.g. relative `file:` links to repo packages or running install at repo root layout) — this is infrastructure, not agent scoring.
- [ ] Adapter tests: fake-CLI shim directory (executable scripts named `claude`/`codex`/`gh` placed first on PATH only inside the test via `spawnProcess` env or a test-only PATH injection) emitting canned stdout/exit codes; assert detection, BLOCKED mapping, and that the harness invokes the adapter with the documented argv — proving the harness contract **without** spending quota. Keep these in `harness.test.mjs` or new `agents.test.mjs`. PATH injection must be scoped to the child process env, never mutate the test process's own PATH persistently.

### 5. Comparison & repeat runs

- [ ] `--compare` keeps M24 shape but runs must be isolated per agent (step 1) and comparison rows gain `condition`, `cliVersion`, and `evidence: "live-agent"|"simulated"|"blocked"`.
- [ ] `--repeat <n>` (optional, default 1): repeats the task set n times into distinct `runId`s suffixed `-r1..-rn`; summary adds per-task score variance only if n>1. Keep simple: repeat wraps the whole run; do not add statistics beyond listing each run's scores.
- [ ] Never mix `skills`/`no-skills` or `live`/`sim` in one comparison object without per-run condition/evidence labels (schema enforces this by construction).

### 6. Tests (extend `scripts/ai-eval/*.test.mjs`)

- [ ] Adapter unit tests with shim CLIs (detection, version parse, argv shape, ENOENT→BLOCKED, timeout→BLOCKED-with-no-source, success→SCORED).
- [ ] Isolation test: two agents on task 01 write different `src/app.ts` contents (via shims); assert both directories retain their own output.
- [ ] Recording v2 round-trip: v2 header + provenance present; v1 fixture still replays.
- [ ] Live-with-skip-flags rejection test.
- [ ] Existing 19 tests stay green (update only the ones asserting old `runLiveAgent` argv or recorded-mode errors).

### 7. Execution & evidence labeling

Run in this order; stop an agent's queue on smoke failure (mark BLOCKED, move on):

1. `node --test scripts/ai-eval/*.test.mjs` — must be green before any live run.
2. Detection report for Claude/Codex/Copilot (version, auth, contract) → save under `ci-artifacts/m25-agent-detection.json`.
3. Smoke task per available agent.
4. **Pilot:** task 01 only, with-skills, full verification, for each available agent. Check generated source by eye (sanity: no JSX, public imports) before scaling.
5. Full suite (01–10) per available agent, with-skills; no-skills only if cost/time allows (document decision).
6. Offline replay of every live recording; confirm identical scores.
7. `node scripts/ai-skills-verify.mjs`, `node scripts/ci-workflow-audit.mjs`, docs/skill audits — regression sweep.

### 8. Report (`M25-LIVE-AGENT-EVALUATION-REPORT.md` at repo root)

Sections exactly as the milestone spec §11, with every claim carrying an evidence label. **Completion gate:** M25 is complete only if ≥1 agent finishes real tasks with verified source output + TS + build results recorded. If none do, the report must say so plainly with per-agent BLOCKED reasons — that is an honest M25 outcome, not a failure to hide behind simulation scores.

Also include: scorer-validity gap note (heuristic vs task-file criteria), template-resolution fix if any, proposed (not applied) scoring improvements list.

### 9. Rollout

- [ ] Commit in logical chunks (isolation+adapters, schema v2, tests, report) on branch `m25-live-agent-evaluation`.
- [ ] Update `docs/toolchain/m23-report.md` follow-ups and `M22-LIVE-AGENT-EVALUATION-REPORT.md` limitations only where factually superseded (recorded mode now exists; live adapters verified-or-BLOCKED).
- [ ] PR description cites the report and states explicitly which agents ran live vs BLOCKED.

---

## Risks & mitigations

| Risk | Mitigation |
|---|---|
| Agent CLI absent/unauthenticated in CI-like environment | Verification happens in the implementing agent's environment (authenticated CLIs); CI keeps sim-only gates (M23) |
| Live agent writes outside project or needs network | Isolated cwd per run; sandbox flags per each tool's verified help only; never add undocumented bypass flags |
| Quota/cost of ten tasks × agents | Smoke → pilot task 01 → full suite; stop-on-failure per agent |
| `workspace:*` template deps fail in copied dir | Step 4 template self-containment check before live runs; fix resolution, don't score template failures as agent failures (mark infrastructure BLOCKED) |
| Recording leaks credentials/source | Redaction pass + gitignored results; report warns recordings need review before sharing |
| Non-determinism | `--run-id` + `--repeat`; provenance pins task/prompt/skill/scorer revisions |

## Out of scope

- Changing scoring weights/semantics; adding new tasks; redesigning harness architecture; CI live runs; editor-plugin (non-CLI) evaluation.
