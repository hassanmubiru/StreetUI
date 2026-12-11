# M21 Live Acceptance Investigation Report

**Date:** Investigation of commit `3740f3dc` (M21 merge to main) and subsequent live acceptance work in `m25-live-agent-evaluation` branch.  
**Scope:** Why live acceptance criteria for M21 AI Skills Foundation are not met.

---

## Summary (read this first)

**M21 itself is fully verified and complete.** The `ai-skills-verify.mjs` script currently passes 0 findings: 9 skills, 18 reference files, all 3 host instruction files, and 10 eval tasks are present and correct on the current HEAD.

The "live acceptance criteria" the user refers to are not M21's own acceptance criteria — they belong to **M25 (Live Agent Execution & Evaluation Validity)**, a later milestone on branch `m25-live-agent-evaluation` (commit `9c26344b`, not yet merged to main). M21's design explicitly declared live agent execution **BLOCKED** in its plan and report (`M21-AI-SKILLS-REPORT.md` §Limitations: "No live agent integration exists in this environment").

**Current status of the three BLOCKED items:**

| Agent | Status | Root cause |
|---|---|---|
| Claude Code | BLOCKED (cli-not-installed) | `claude` binary exists in NVM (`/home/error51/.nvm/versions/node/v24.18.0/bin/claude`, v2.1.222) but was **not on PATH** in the agent session that ran the M25 detection step, so `detectAgent` got `ENOENT` and recorded `available: false`. It is accessible in the current shell. |
| GitHub Copilot CLI | BLOCKED (copilot-cli-not-installed) | `gh` CLI v2.86.0 is installed via snap. `gh copilot` subcommand exists but its CLI extension is not installed — `gh copilot -- --help` outputs "Copilot CLI not installed". There is no documented non-interactive install path for the extension. The VS Code Copilot shim at `/snap/code/*/bin/copilot-shim/copilot` is not the headless agent CLI. |
| Codex 0.114.0 | BLOCKED (auth-unavailable) | Codex CLI is installed via snap (`/snap/bin/codex`, v0.114.0). Contract is verified — `codex exec [PROMPT] --full-auto --ephemeral --skip-git-repo-check` matches the harness adapter exactly. `codex login status` returns "Not logged in". Three device-auth codes were issued and expired. The only remaining step to unblock Codex is completing `codex login`. |

**The single remaining step to meet live acceptance** (once one agent is unblocked):  
`node scripts/ai-eval/harness.mjs --mode live --agent codex` from the `neon-newspaper` or `m25-live-agent-evaluation` worktree after `codex login` completes — no code changes required.

---

## Evidence

### 1. What M21 acceptance criteria actually require

**Source:** `.kilo/plans/1795699607777-m21-ai-skills-plan.md` §Validation

M21's own acceptance gate is entirely script-driven:
```
node scripts/ai-skills-verify.mjs → AI SKILLS VERIFY PASS: 0 finding(s)
```

The 12 checks in `scripts/ai-skills-verify.mjs` cover: 9 skill directories, SKILL.md existence and YAML front-matter, naming convention, description completeness, reference file integrity, internal link resolution, public-API-only imports, host file existence, content hashes, and no duplicate skill names. **None of them require a live agent run.** The plan explicitly says under Design Decision D5: "Live execution in Codex/Claude/Copilot is **BLOCKED** — no live agent integration exists in this environment. Tasks are still a reproducible test corpus."

**Current state:** `node scripts/ai-skills-verify.mjs` run from `/home/error51/Downloads/StreetUI` as of this investigation: **PASS, 0 findings** (all 92 checks pass).

### 2. What "live acceptance" actually refers to — M25

The live acceptance criteria come from **M25**, not M21. M25's design rule (`.kilo/worktrees/neon-newspaper/.kilo/plans/1795699607777-m25-live-agent-evaluation-plan.md` §Design rules):

> "M25 is complete only if ≥1 agent finishes real tasks with verified source output + TS + build results recorded."

M25 completion criterion (from `M25-LIVE-AGENT-EVALUATION-REPORT.md` §Completion criteria):

> "Rerunning `node scripts/ai-eval/harness.mjs --mode live --agent codex` after `codex login` completes is the sole remaining step."

M25 is on branch `m25-live-agent-evaluation` (commit `9c26344b`), not yet merged to main.

### 3. Claude Code — PATH issue, not truly absent

**What the M25 detection artifact says** (`ci-artifacts/m25-agent-detection.json`):
```json
{
  "id": "claude",
  "available": false,
  "reason": "cli-not-installed",
  "cliVersion": null
}
```

**What is actually on disk:**
```
/home/error51/.nvm/versions/node/v24.18.0/bin/claude -> ../lib/node_modules/@anthropic-ai/claude-code/bin/claude.exe
$ claude --version → 2.1.222 (Claude Code)
```

Claude Code v2.1.222 is fully installed under NVM's node v24.18.0 path. The detection step ran in an agent context where the NVM path was not activated, so `which claude` returned nothing and `spawn('claude', ...)` got `ENOENT`.

**Verification:** `which claude` from a shell with NVM loaded returns `/home/error51/.nvm/versions/node/v24.18.0/bin/claude`. Without NVM: `env -i PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin which claude` → "not found".

**Agent detection code** (`agents.mjs:60`):
```js
const version = await runProcess(id, ['--version'], { timeoutMs: 15000 });
if (version.errorCode === 'ENOENT') {
  return { id, adapter, available: false, reason: 'cli-not-installed', ... };
}
```
`runProcess` spawns with the agent's inherited PATH, which did not include NVM's bin directory.

**Contract verification** (`agents.mjs`, `HELP_MARKERS`): Claude adapter uses `claude -p "<prompt>"` which is correct — `claude --help` confirms `-p, --print` flag. If `claude` is resolvable, contract verification would pass.

### 4. GitHub Copilot CLI — the extension is genuinely absent, not a PATH issue

The situation is not a PATH problem. The `gh` binary is on PATH at `/snap/bin/gh` (v2.86.0). The issue is that `gh copilot` is a `gh` extension that must be separately installed.

Running `gh copilot -- --help` returns: **"! Copilot CLI not installed"**. The detection code checks for this exact string (`agents.mjs:74`):
```js
if (/copilot cli not installed/i.test(helpText)) {
  return { ..., available: false, reason: 'copilot-cli-not-installed', ... };
}
```

The `gh copilot` extension requires running `gh extension install github/gh-copilot`. This is an interactive process that needs GitHub authentication. The M25 report notes: "no documented non-interactive install path." The M25 report also notes that even with the extension installed, `gh copilot -p "<prompt>"` is documented as a "usage example" but Copilot's underlying CLI has no guaranteed headless file-editing mode — the adapter may remain BLOCKED even after installation.

**Files at:**
- `/snap/code/283/usr/share/code/bin/copilot-shim/copilot` — this is VS Code's Copilot completion shim, not the agent CLI.
- `/home/error51/.nvm/versions/node/v20.20.1/lib/node_modules/@github/copilot/node_modules/@github/copilot-linux-x64/copilot` — this is the Copilot language server, also not the agent CLI.

### 5. Codex — auth is the only blocker

Codex 0.114.0 is installed at `/snap/bin/codex`, fully on PATH. The M25 harness verified the CLI contract:

**Contract verified:** `codex exec [PROMPT] --full-auto --ephemeral --skip-git-repo-check --color never` — all flags confirmed from `codex exec --help`.

**Auth state:** `codex login status` → "Not logged in". When the harness tried to run a live task, Codex exited 1 after five `401 Unauthorized` reconnect attempts against `api.openai.com/v1/responses`. The harness correctly maps this to `BLOCKED (auth-unavailable)` per `agents.mjs`:
```js
else if (/not logged in|unauthenticated|login required|401 unauthorized|.../i.test(...)) 
  blockedReason = 'auth-unavailable';
```

**The device flow:** `codex login` initiates a device-authorization flow generating a user code (e.g., `V6V8-858KO`). The user must visit the authorization URL in a browser and approve. All three codes expired — no browser approval was recorded.

**Is contract verification sufficient for M25 acceptance?** No. M25's acceptance criterion explicitly requires ≥1 agent completing a real task with verified source output + TypeScript + build results. Contract-verified-but-blocked is recorded as evidence of harness readiness, not agent acceptance.

### 6. What CAN be met without the blocked tools

Everything except the live agent execution is already met and verifiable now:

| Criterion | Met? | Command |
|---|---|---|
| M21: `ai-skills-verify.mjs` PASS (0 findings) | ✅ Yes | `node scripts/ai-skills-verify.mjs` |
| M21: 9 skills, 18 refs, 10 eval tasks | ✅ Yes | (covered by above) |
| M21: Host files exist (CLAUDE.md, copilot-instructions.md, .codex/instructions.md) | ✅ Yes | (covered by above) |
| M25: Harness infrastructure complete, 28/28 tests pass | ✅ Yes (neon-newspaper worktree) | `node --test scripts/ai-eval/*.test.mjs` |
| M25: Full simulation run passes | ✅ Yes | `--mode sim --skip-verify` → 10/10 tasks |
| M25: Template tsc + build passes | ✅ Yes | template standalone verify |
| M25: ≥1 live agent completes real tasks | ❌ No — all BLOCKED | requires auth/install |

---

## Conclusions

**M21 is complete.** Its defined acceptance criterion (`ai-skills-verify.mjs` PASS) is met and was always met since merge `3740f3dc`. The "live acceptance" framing comes from M25's stricter gate, which M21 explicitly scoped out.

**The three BLOCKED items rank differently by fixability:**

1. **Codex** — fix is one action: complete `codex login` in a browser session. The device flow works (codes are issued), someone just needs to visit the URL and approve before it expires. No code changes needed. After that: `node scripts/ai-eval/harness.mjs --mode live --agent codex --tasks 01` as a pilot, then the full suite.

2. **Claude Code** — fix is a PATH issue. `claude` v2.1.222 is installed under NVM. The harness needs to either (a) activate NVM before running, or (b) pass an explicit PATH that includes `/home/error51/.nvm/versions/node/v24.18.0/bin` to the child process via `env` in `runProcess`. No reinstall required.

3. **GitHub Copilot CLI** — fix requires installing the `gh copilot` extension (`gh extension install github/gh-copilot`) and then verifying whether `gh copilot -p "<prompt>"` actually performs headless file edits. The M25 report is skeptical that this works non-interactively; it may remain BLOCKED even after extension install.

---

## Recommendations

**Immediate (no code changes):**
1. Complete `codex login` in a browser: run `codex login` in the terminal, copy the displayed user code, visit the authorization URL, approve. This unblocks Codex and allows M25 to meet its live acceptance criterion.

**Small code fix for Claude Code:**
2. In `scripts/ai-eval/process.mjs` (or wherever `runProcess` spawns children), pass a modified `env` that prepends `/home/error51/.nvm/versions/node/v24.18.0/bin` to `PATH` when spawning `claude`. Alternatively, resolve the `claude` binary path explicitly using `which`/`find` before spawning. This is a 5-line fix and would immediately unblock the Claude adapter without reinstalling anything.

**Investigation needed for Copilot:**
3. Run `gh extension install github/gh-copilot` and test `gh copilot -p "create a file called test.txt"` manually in a temp directory. If it performs the edit, the adapter will work. If it opens a TUI or returns suggestions-only, the M25 report's assessment (`no-headless-agent-mode`) is confirmed and no code fix can unblock it without a Copilot product change.

**Do not** treat simulated evidence as live evidence. The M25 harness already enforces this — simulation results are labeled `evidence: "simulated"` and the report explicitly says they cannot satisfy live acceptance.

---

## File and symbol citations

| File | Relevance |
|---|---|
| `scripts/ai-skills-verify.mjs` | M21's actual acceptance script — 12 checks, all pass |
| `scripts/sync-skills.mjs` | Generates 3 host instruction files from `.kilo/skills/` |
| `.kilo/plans/1795699607777-m21-ai-skills-plan.md` | M21 design; §D5 declares live execution BLOCKED |
| `M21-AI-SKILLS-REPORT.md` | M21 completion report; §Limitations §1 states no live integration |
| `.kilo/worktrees/neon-newspaper/scripts/ai-eval/agents.mjs` | M25 agent detection and adapter logic; `detectAgent()`, `runAgent()`, `HELP_MARKERS` |
| `.kilo/worktrees/neon-newspaper/scripts/ai-eval/harness.mjs:263` | BLOCKED mapping from exit code |
| `.kilo/worktrees/neon-newspaper/ci-artifacts/m25-agent-detection.json` | Detection results showing Claude as `cli-not-installed`, Codex as `auth-unavailable` |
| `.kilo/worktrees/neon-newspaper/M25-LIVE-AGENT-EVALUATION-REPORT.md` §Completion | "Rerunning after `codex login` is the sole remaining step" |
| `.kilo/plans/1795699607777-m25-live-agent-evaluation-plan.md` §Design rules | "No fabricated evidence"; M25 completion gate definition |
