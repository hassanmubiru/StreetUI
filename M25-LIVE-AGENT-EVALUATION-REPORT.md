# M25 — Live Agent Execution & Evaluation Validity: Report

**Milestone:** M25 — Live Agent Execution & Evaluation Validity
**Date:** 2026-12-11
**Branch:** `m25-live-agent-evaluation` (from `main` @ `483ebf55`, the M24 merge)
**Status:** Infrastructure, adapters, provenance, and tests COMPLETE. **Live acceptance criteria NOT met**: no agent completed a real task, because the only contract-verified agent (Codex 0.114.0) has no stored authentication, and the user-approved device-authorization flow was not completed in three attempts. All unavailability is documented as BLOCKED; nothing was converted from simulated into live evidence.

---

## 1. Agent availability (evidence: local-workspace)

| Agent | Installed | Version | Contract verified | Auth | Live status |
|---|---|---|---|---|---|
| Codex | yes | 0.114.0 | yes (`codex exec [PROMPT]`, `--full-auto`, `--ephemeral`, `--skip-git-repo-check`, `--json`) | **No** (`codex login status` → "Not logged in") | **BLOCKED** — auth-unavailable |
| Copilot | partial | gh 2.86.0-112 | no | gh keyring login present | **BLOCKED** — Copilot CLI not installed (`gh copilot -- --help` → "! Copilot CLI not installed"); install is interactive-only per gh docs |
| Claude Code | no | — | — | — | **BLOCKED** — cli-not-installed |

Detection artifact: `ci-artifacts/m25-agent-detection.json` (schema `streetui-ai-eval-detection/v1`, redaction applied).

## 2. CLI compatibility (evidence: local-workspace + shim tests)

- **Codex**: adapter uses only flags verified from `codex exec --help` (prompt as argv; `--full-auto` = workspace-write sandbox, documented convenience alias; `--ephemeral`; `--skip-git-repo-check`; `--color never`). Unauthenticated execution was exercised for real: codex exited 1 after five `401 Unauthorized` reconnect attempts against `api.openai.com/v1/responses`. The harness now maps that to BLOCKED (auth-unavailable), never to a score.
- **Claude**: adapter implemented per documented headless `-p/--print` mode, contract check requires the marker in `--help`; with the CLI absent it can only be exercised through the shim test suite.
- **Copilot**: `gh copilot -p "<prompt>"` is a documented usage example, but the underlying Copilot CLI is not installed and has no documented non-interactive install path, so the adapter is implemented but permanently refuses with `copilot-cli-not-installed` until the CLI exists.

## 3. Execution environment (evidence: local-workspace)

- Node v24.18.0; repo worktree `neon-newspaper`; framework packages built once via `turbo run build` (37/37 successful) so every task project links real built artifacts.
- Each task receives an isolated directory `scripts/ai-eval/results/runs/<runId>/<agent>/<condition>/task-<id>/project/` with an identical template copy; agents never see other agents' directories; previous outputs are never reused or deleted by later runs.
- Dependencies are pre-linked into each project (`node_modules/streetui`, `node_modules/@streetui/cli`, `node_modules/typescript`, `node_modules/.bin/streetui`) so no agent ever needs network or `npm install`; task `package.json` is rewritten at setup to drop unresolvable `workspace:*` declarations. The template with this wiring was verified standalone before any agent run: `tsc --noEmit` exit 0, `streetui build` exit 0.
- Skills condition `skills` copies the three committed host instruction files plus a `SKILLS.md` revision manifest into the project; `no-skills` copies none.

## 4–7. Task completion, API / TypeScript / build results, comparison (evidence: live-agent, blocked)

No agent completed any real task, so there are **no live-agent task scores**. The recorded live-mode evidence is:

- `--mode live --agent codex --tasks 01` (before the auth fix): codex exited 1 with 401 after reconnects; the harness initially mis-scored the untouched template 9/9. This was treated as a validity defect, fixed, and re-run:
- `--mode live --agent codex --tasks 01` (after the fix): **0 scored, 1 BLOCKED (auth-unavailable)**. The untouched-template run is retained in run `m25-codex-noauth` as negative evidence.

A structural validity fix now in force (scoring semantics otherwise unchanged, scorer `m22-1`):

- If an agent run leaves `src/` byte-identical to the template fingerprint, the task is scored **API 0 with TypeScript/build excluded** (`null`), because an untouched template is not agent evidence. This affects live and replayed runs (recordings carry `sourceModified`).
- Unauthenticated/401 agent output maps to `BLOCKED (auth-unavailable)` instead of a failing score.

No multi-agent comparison was executed live (would only produce BLOCKED rows). The M24 comparison machinery is unchanged and covered by tests.

## 8. Skill effectiveness (evidence: simulated + blocked)

Not measurable this milestone: skill-conditioned live runs require an authenticated agent. The condition machinery is implemented and unit-tested (`skills` vs `no-skills` directories, `SKILLS.md` revision manifest, per-run `skillRevision` provenance); no effectiveness claim is made.

## 9. Recording integrity (evidence: local-workspace)

- Recording schema bumped to `streetui-ai-eval-recording/v2`, adding `generatedAt`, structured `agent` identity (`id`, `cliVersion`, `adapter`, `authAvailable`), and `provenance` (`taskSetHash`, `promptRevision` `m25-1`, `skillRevision`, `condition`, `scorerVersion` `m22-1`).
- **Backward compatibility kept**: v1 recordings (string schema or missing schema, string agent) replay unchanged; all v1 validations (unknown/duplicate task, malformed source evidence) preserved. Existing M24 tests pass without modification to their fixtures.
- Replay of the v2 simulation recording reproduced identical scores (30/30 simulation smoke; `ci-artifacts/m25-replay.json`).
- Redaction pass (credential patterns and secret-named keys) applies to all recordings and reports; recordings remain gitignored. Live stderr from codex contained request IDs and URLs only; no credentials were captured or exposed.

## 10. Verification (evidence labels per §10)

| Check | Result | Label |
|---|---|---|
| `node --test scripts/ai-eval/*.test.mjs` | 28/28 pass (19 M24 + 9 new adapter/isolation/redaction/provenance/live-guard tests) | local-workspace |
| Full sim `--mode sim --skip-verify` | 10/10 tasks, 30/30 API smoke, explicitly labeled simulation-only | simulated |
| Full-verify sim task 01 through harness | 9/9 (ts 3, build 3, api 3) — template infrastructure valid | local-workspace |
| Offline replay of v2 recording | identical scores, `REPLAY COMPLETE` | recorded |
| Live codex task 01 (post-fix) | 0 scored / 1 BLOCKED (auth-unavailable) | blocked |
| Template standalone tsc + build | exit 0 / exit 0 | local-workspace |
| `node scripts/ci-workflow-audit.mjs` | `WORKFLOW AUDIT OK — 275 assertions` | local-workspace |
| `node scripts/ai-skills-verify.mjs` | `AI SKILLS VERIFY PASS: 0 finding(s)` | local-workspace |

Simulation evidence was never presented as live-agent evidence; every artifact carries its own label.

## 11. Known limitations

1. **No live-agent completion evidence exists.** M25's acceptance criterion (≥1 agent completing real tasks with verified source + TS + build) is explicitly **unmet**. The blocking cause is account authentication, not harness capability: the codex adapter, smoke gating, isolation, and scoring pipeline are implemented and tested.
2. Codex `--full-auto` still runs with `approval: never` in exec mode; escalations outside the sandbox are auto-denied by the tool. Tasks requiring writes outside the project directory would fail for sandbox reasons, which the harness records from stderr, not invented.
3. API scoring remains the M22 heuristic (public imports, JSX, `compile()` on tasks 01/08) and does not enforce every per-task criterion in `tasks/*.md` (e.g. exact page content). This validity gap is recorded here rather than silently "fixed"; proposed scoring upgrades belong in a future approved milestone.
4. Claude Code is uninstalled here; its adapter is shim-tested only. Copilot lacks any non-interactive install path; its adapter refuses until the CLI exists.
5. `--compare` and `--repeat` cannot be combined in M25 (deliberate, to keep provenance unambiguous).

## 12. Future improvements (proposed, not applied)

1. Complete `codex login` (device flow or `--with-api-key`) and rerun: smoke → task 01 pilot → full 01–10 suite with skills; then the same without skills for the effectiveness comparison.
2. Install Claude Code and validate its headless `-p` contract the same way.
3. Add a non-interactive Copilot CLI install path (or vendor the CLI) to unblock the third adapter.
4. Scoring upgrade proposal (needs approval): per-task criteria checkers derived from `tasks/*.md` evaluation sections, replacing the single global heuristic.
5. Add task-set and skill-revision pins to CI so evaluation evidence remains comparable across releases.

## Completion criteria assessment

**Not met, by design of honest reporting**: simulations cannot satisfy live-agent acceptance, and the only verified-contract agent (Codex) is blocked on account login after three unclaimed device codes. All infrastructure required to convert this to a passing milestone on login completion is in place and tested; rerunning `node scripts/ai-eval/harness.mjs --mode live --agent codex` after `codex login` completes is the sole remaining step.
