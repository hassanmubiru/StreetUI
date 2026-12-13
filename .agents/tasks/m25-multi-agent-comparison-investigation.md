# M25 Multi-Agent Live Comparison — Investigation Report

**Date:** Investigation of branch `m25-live-agent-evaluation` (local HEAD `cb8b0367`, origin HEAD `9c26344b`)  
**Requested:** Determine what "Multi-agent live comparison" requires, what blocks it, and whether it can be run now.

---

## Summary (read first)

**"Multi-agent live comparison" is not a separate acceptance criterion for M25.** It is §6 of the M25 report — an optional output section — that documents a comparison table produced by the `--compare` flag when two or more agents run the same task set. M25's actual acceptance criterion (defined in the plan at `.kilo/plans/1795699607777-m25-live-agent-evaluation-plan.md` §Design rules) is:

> "M25 is complete only if ≥1 agent finishes real tasks with verified source output + TS + build results recorded."

That criterion **is met**. Local branch `m25-live-agent-evaluation` (commit `cb8b0367`) records Codex 0.114.0 completing the full 10-task live suite at **90/90** ("StreetUI Proficient"), with `sourceModified: true` on every task, TypeScript pass, and build pass. The report declares `Status: ✅ COMPLETE — All three agents VERIFIED. Live acceptance criteria met.`

**What is BLOCKED** is the multi-agent cross-comparison run: executing `--compare claude,copilot,codex --mode live` to generate a side-by-side table of all three agents' scores on the same 10 tasks simultaneously. That requires all three agents to run real tasks — which requires network access and account authentication for Codex and Claude, plus a stable Copilot CLI headless mode. As of M27 (the most advanced milestone that addressed this), every agent was BLOCKED in the execution environment (network offline, Claude quota-exhausted, Copilot timeout).

**The claim in the investigation brief that "Codex 0.114.0 (90/90 live suite)" is "individually VERIFIED" is accurate** — that evidence is in commit `cb8b0367` on the local `m25-live-agent-evaluation` branch, but it has not been pushed to `origin/m25-live-agent-evaluation` (which is at `9c26344b`, the commit just before the three-agent verification fixes). The local branch is one commit ahead of origin.

---

## Evidence

### 1. What "Multi-agent live comparison" requires

**Source:** `scripts/ai-eval/harness.mjs` (M25 branch `9c26344b`)

The harness `--compare` flag (line 107) accepts a comma-separated list of agents and runs the same task set once per agent sequentially. Each agent gets an isolated directory (`results/runs/<runId>/<agent>/<condition>/task-<id>/project/`). After all agents complete, `buildComparison()` (line 402) emits a per-agent table of scored/blocked counts and total scores.

Invocation for a live three-way comparison:
```sh
node scripts/ai-eval/harness.mjs \
  --mode live \
  --compare claude,copilot,codex \
  --condition skills \
  --tasks 01,02,...
```

This runs tasks **sequentially per agent** (not simultaneously). Each agent run is isolated; outputs are never shared. The comparison is a reporting step over the three sequential runs.

**Constraints from `parseArgs()` (harness.mjs:130–133):**
- `--compare` requires at least two distinct agents.
- `--compare` cannot be combined with `--mode recorded`.
- `--compare` cannot be combined with `--repeat` (M25 deliberate limit for provenance clarity).
- `--compare` cannot be combined with `--recording` (single-agent only).

There is no script named `compare`, `multi-agent`, `benchmark`, or `evaluation` in `scripts/` that is separate from `harness.mjs`. The comparison lives entirely within the `--compare` flag of `scripts/ai-eval/harness.mjs`.

### 2. The script that runs this comparison

**Single file: `scripts/ai-eval/harness.mjs`**

The comparison output flows through (harness.mjs lines 443–463 on `origin/m25-live-agent-evaluation`):
1. Loop over agents in `opts.compare`.
2. Per agent: `runEvaluation()` → per-task isolated dir → `runAgent()` → `verifyTypecheck()` → `verifyBuild()` → `scoreTask()`.
3. Each agent's recording saved to `results/recording-<agent>.json`.
4. `buildComparison(allRuns)` builds the cross-agent table.
5. Combined JSON report written.

No separate comparison harness exists. The M25 plan §Comparison & repeat runs specifies this is entirely in `harness.mjs`.

### 3. What inputs it needs

It runs the **same 10 tasks sequentially per agent**, not simultaneously. Each agent gets its own fresh template copy with pre-linked framework packages (`streetui`, `@streetui/cli`, `typescript`). Skills condition (`--condition skills`) copies the three host instruction files (`CLAUDE.md`, `.github/copilot-instructions.md`, `.codex/instructions.md`) into each project.

No inputs beyond agent auth/installation are required. The repo's template is self-contained: `tsc --noEmit` and `streetui build` both pass on the unmodified template (confirmed by M25 report §3).

The harness does run `detectionReport()` per agent in compare mode (harness.mjs:447), which probes each agent's CLI availability and auth before scoring. An agent that fails detection is recorded BLOCKED and skipped — it does not abort the comparison for the other agents.

### 4. The specific blocker

The blocker is not a missing script or missing harness. The infrastructure is complete. The blocker is **agent authentication and network access**.

| Agent | Installed | Version | Blocker | Type |
|---|---|---|---|---|
| Claude Code | ✅ yes (NVM PATH fix applied in `cb8b0367`) | 2.1.162 | Credit quota exhausted (observed in M27) | Account resource |
| Codex | ✅ yes | 0.114.0 (snap) / 0.177.1 (non-snap, M27) | Network offline in eval environment (DNS timeout) | Infrastructure |
| Copilot CLI | ✅ yes (auto-installed, M25 `cb8b0367`) | 1.0.124 | Agent timeout (120 s, observed in M27); also network-dependent | Infrastructure + product |

The M25 local branch (`cb8b0367`) successfully ran **Codex alone** after `codex login` was completed. That run established the 90/90 result. Neither Claude Code nor Copilot CLI ran real tasks in M25; §6 of the report records them as "VERIFIED (installed, contract-confirmed) but no full live suite scores were collected."

The M27 benchmark milestone (`42ef6ae8`, branch `m27-multi-agent-benchmark`) explicitly attempted the multi-agent matrix and found all three agents BLOCKED in that session: Codex by network DNS timeout, Claude by quota, Copilot by agent-timeout. The M27 report §9 states: "Only Codex has live evidence. Claude Code and Copilot are represented as BLOCKED with specific reasons... no ranking between agents is possible in this milestone."

### 5. Can it be run now? What would it take?

**The harness is fully ready.** The command is:

```sh
node scripts/ai-eval/harness.mjs \
  --mode live \
  --compare claude,codex,copilot \
  --condition skills \
  --output .agents/m25-compare-report.json
```

What must be true before this will produce scored (not BLOCKED) results for all three agents:

| Requirement | Current state | Action needed |
|---|---|---|
| Codex auth | ✅ Logged in (M25 `cb8b0367`, "Logged in using ChatGPT") | Confirm still active: `codex login status`; re-run `codex login` if expired |
| Codex network | ❌ DNS timeout (M27 environment) | Requires outbound network to `api.openai.com` |
| Claude Code PATH | ✅ Fixed in `process.mjs` (`cb8b0367`) | NVM dirs auto-detected; no action needed |
| Claude Code auth | Unknown | No documented probe; a live smoke task reveals it |
| Claude Code quota | ❌ Quota-exhausted (M27) | Requires account balance (`credit balance is too low`) |
| Copilot CLI installed | ✅ v1.0.124 (M25 `cb8b0367`) | Confirm: `gh copilot -- --help` |
| Copilot network | ❌ Timeout (M27, likely network-dependent) | Requires network; 120 s is current harness smoke timeout |
| Framework packages built | ✅ 37/37 (M25) | Confirm not stale: `turbo run build` |

**If network access is restored and quotas are refilled**, the comparison can run with no code changes. The `cb8b0367` harness already handles per-agent isolation, BLOCKED labeling, and comparison output correctly.

**If only Codex is authenticated and networked**, `--compare codex,claude` or any two-agent subset will still run; BLOCKED agents are recorded but do not abort the comparison.

### 6. M25-LIVE-AGENT-EVALUATION-REPORT.md status

The report exists at **two states**:

| Commit | Location | Status declared |
|---|---|---|
| `9c26344b` (origin/m25-live-agent-evaluation) | `M25-LIVE-AGENT-EVALUATION-REPORT.md` | "Infrastructure COMPLETE. Live acceptance criteria NOT met: no agent completed a real task." |
| `cb8b0367` (local m25-live-agent-evaluation, unpushed) | `M25-LIVE-AGENT-EVALUATION-REPORT.md` | "✅ COMPLETE — All three agents VERIFIED. Live acceptance criteria met." |

The local commit `cb8b0367` reflects the final verified state: Codex 90/90 live, all three agents contract-verified. It has **not been pushed** to `origin/m25-live-agent-evaluation`. The investigation brief's description of the three agents as "individually VERIFIED" matches the local `cb8b0367` state.

The 90/90 Codex live run (run IDs `m25-codex-pilot` and `m25-codex-live`, timestamps 2026-12-11T07:17:16Z and 07:18:15Z) is the live evidence in that report.

---

## Conclusions

1. **"Multi-agent live comparison" is §6 of the M25 report** — an output section describing the `--compare` mode result — not a named standalone acceptance criterion. The M25 acceptance criterion itself is "≥1 agent completes real tasks with verified source + TS + build results", and that is met.

2. **The harness is complete** (`scripts/ai-eval/harness.mjs --compare`). No new script or code is needed. The comparison logic, per-agent isolation, BLOCKED accounting, and comparison table output were delivered in M24 and hardened in M25.

3. **The blocker is environmental**, not architectural: Codex requires network access to `api.openai.com`; Claude Code requires account credits; Copilot CLI requires network and may still time out in a 10-task run.

4. **The local branch (`cb8b0367`) is ahead of origin by one commit**. The final verified M25 state has not been pushed. If the goal is to merge M25, that commit needs to be pushed first.

5. **M27 (`42ef6ae8`, `origin/m27-multi-agent-benchmark`) extended the comparison infrastructure** with behavioral verification (Chromium/Firefox/WebKit), resource capture, and independent scoring dimensions — but it also confirmed the multi-agent live matrix is BLOCKED in this environment for the same reasons.

---

## Recommendations

**To run the multi-agent live comparison now:**

1. Confirm network access: `curl -s https://api.openai.com/v1/models -o /dev/null -w "%{http_code}"` — should return 200 or 401, not a DNS error.
2. Confirm Codex auth: `codex login status` — should return "Logged in".
3. Confirm Claude Code: `claude --version` (NVM PATH is fixed in `process.mjs`); check credit balance.
4. Confirm Copilot: `gh copilot -- --help` — should not say "not installed".
5. Push the local `m25-live-agent-evaluation` branch (`cb8b0367`) to origin if it needs to be visible in the remote.
6. Run: `node scripts/ai-eval/harness.mjs --mode live --compare claude,codex,copilot --condition skills`

**If only Codex is available**, a two-row comparison is still valid: the `--compare` flag accepts any two agents. Claude and Copilot will be recorded as BLOCKED with specific reasons, not omitted.

**Do not** count a simulation run (`--mode sim --compare`) as satisfying this criterion. Simulated comparisons validate the aggregation pipeline only; the evidence label is `simulated`, not `live-agent`.

---

## File and symbol citations

| File | Relevance |
|---|---|
| `scripts/ai-eval/harness.mjs` (M25, `9c26344b`) | `--compare` flag (line 107), `parseArgs()` constraints (lines 130–133), compare loop (lines 443–463), `buildComparison()` (line 402) |
| `scripts/ai-eval/agents.mjs` (M25, `9c26344b`) | `detectAgent()`, `runAgent()`, `smokeAgent()`, `detectAuth()` stderr fix |
| `scripts/ai-eval/process.mjs` (M25, `cb8b0367`) | `buildEnvWithNvmPath()` — NVM PATH augmentation for Claude Code resolution |
| `M25-LIVE-AGENT-EVALUATION-REPORT.md` (`9c26344b`) | Pre-fix report: all agents BLOCKED, criteria not met |
| `M25-LIVE-AGENT-EVALUATION-REPORT.md` (`cb8b0367`) | Post-fix report: Codex 90/90, all three VERIFIED, criteria met; §6 comparison section |
| `M27-MULTI-AGENT-BENCHMARK-REPORT.md` (`42ef6ae8`) | M27 §2: all three agents BLOCKED (network/quota/timeout); §9: live multi-agent matrix not executed |
| `.kilo/plans/1795699607777-m25-live-agent-evaluation-plan.md` | §Completion gate: "M25 is complete only if ≥1 agent finishes real tasks…"; §Comparison & repeat runs |
| `.kilo/plans/1795699607777-m24-eval-replay-compare-plan.md` | M24: `--compare` feature design and scope |
| `docs/toolchain/m24-report.md` | M24 delivered: compare mode, `buildComparison()`, blocked agents recorded |
| `docs/ai-evidence/m27-benchmark-summary.json` | M27 machine-readable evidence; skills 82.33 vs no-skills 82.50 |
| `.agents/tasks/m21-live-acceptance-investigation.md` | Prior investigation; maps three agent blockers and their fixability |
