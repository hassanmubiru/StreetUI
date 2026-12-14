# M28 — Multi-Agent Benchmark Completion & AI Skills Effectiveness: Plan

**Milestone:** M28
**Branch:** `m28-benchmark-completion` from `m27-multi-agent-benchmark` (HEAD `42ef6ae8`, PR #24). If #24 has merged, branch from `main`.
**Production scorer:** `m22-1` (unchanged) · **Experimental scorer:** `m22-2` (unchanged, reported separately)
**Deliverable:** `M28-MULTI-AGENT-BENCHMARK-REPORT.md`

---

## Verified context (checked against the repo)

- M27 infrastructure is complete and must be reused, not rebuilt: `capture.mjs` (resource capture + hashes + secret exclusion), `runtime-verify.mjs` (reconstruction, multi-engine, extended checks), `bench.mjs` (implementation/criteria/behavioural dimensions, blocked accounting), `calibrate.mjs` (`--runtime`, `--verify-adoption`). 79/79 ai-eval tests green.
- M27 already proved all three browser engines run here (Chromium 153.0.8010.12, Firefox 159.0, WebKit 26.6) with identical outcome distributions.
- **Claude evidence:** `benchmarks/results/ai-eval/m26-claude-blocked.json` records exactly **one** blocked invocation (task 01, skills): `blockedReason: quota-exhausted`, stdout `"Credit balance is too low"`, `timedOut: false`. `m27/smoke.json` re-confirmed quota on 2026-12-12. **There is no record of five Claude tasks failing with backend timeouts** in this worktree or `/tmp/kilo`. (User confirmed: investigate the recorded quota block.)
- **Copilot evidence:** `m26-copilot-blocked.json` — model `claude-opus-4.5` unavailable, `AI Credits 0`; M27 smoke → `agent-timeout` after 120 s.
- **Codex:** snap `0.114.0` on naive PATH is broken; working non-snap `0.177.1` lives at `/tmp/kilo/codex-latest/node_modules/.bin/codex`. M27 network probe failed (DNS timeout).
- **Harness facts that shape the runner:** `--agent/--condition/--tasks/--run-id/--repeat/--agent-timeout` exist. In repeat mode the recording is written to **one** path per invocation (default `results/recording.json`), overwriting each repeat → use one invocation per repeat with unique `--recording`. `setupRunDir()` deletes an existing task dir → resume must skip by completed-recording evidence, never by reusing a run id.
- `calibrate.mjs` accepts `promptRevision: m25-1` and `scorerVersion: m22-1`; new recordings keep both, so no calibration relaxation is needed. New recordings carry M26c canonical task identity and M27 capture blocks automatically.

## Decisions

- **D1 — Claude scope (user-confirmed):** treat `"Credit balance is too low"` as the recorded blocker. Re-probe live; if usable, run the full 10 tasks individually and classify any failure by phase; if quota persists, document it as conclusive with fresh evidence. No invented timeout narrative.
- **D2 — Repetition scope (user-confirmed):** per usable agent × condition: one baseline run of all ten tasks **plus** five total samples of the priority tasks 01/04/06/08/10 (baseline counts as sample 1 → four extra runs). Descriptive statistics only.
- **D3 — Freeze semantics:** do not change `scorer.mjs`, `scorer-v2.mjs`, tasks, prompts (`m25-1`), template, or the skills content. No scoring changes during the benchmark.
- **D4 — Additive diagnostics only:** new `scripts/ai-eval/diagnose.mjs` with `classifyAgentFailure(result, { timeoutMs })` returning a phase: `quota`, `auth`, `model-unavailable`, `backend-latency`, `tool-execution`, `cli-process`, `evaluation-timeout-config`, `unknown`. Signals: literal quota/auth/model strings; `timedOut` plus duration ≈ configured timeout with no model/tool progress → `evaluation-timeout-config`; timed-out with API/model timeout markers → `backend-latency`; events exist but a tool errored → `tool-execution`; spawn `ENOENT`/exit `-2` without child evidence → `cli-process`. Unit-tested; never changes scores.
- **D5 — Thin orchestrator:** new `scripts/ai-eval/m28-suite.mjs` that plans and executes suites through the existing harness, writes a resumable manifest, and calls `runtime-verify.mjs` / `calibrate.mjs` / `bench.mjs`. It must not reimplement capture, scoring, or runtime checks.
- **D6 — Dimensions:** criteria + behavioural dimensions for M28 recordings come from `calibrate.mjs --runtime` (keyed by recording label), merged by `bench.mjs --calibration`. `m22-2` results stay in a separate calibration output.
- **D7 — Honest gate:** every agent is re-detected and smoke-tested before any suite. An unusable agent is written `BLOCKED` with fresh evidence and excluded from comparisons; the report states which comparisons are missing and never claims full completion. No simulated run is presented as live.

## Task list for the implementation agent

1. Branch `m28-benchmark-completion`; confirm `node --test scripts/ai-eval/*.test.mjs` is 79/79 and the M26/M27 evidence files exist and are untouched.
2. Write `diagnose.mjs` + `diagnose.test.mjs` (D4), covering every phase, including: Claude `"Credit balance is too low"` → `quota`; `"Model \"…\" is not available"` → `model-unavailable`; timeout with no progress at ≈ configured limit → `evaluation-timeout-config`; timeout with API-timeout markers → `backend-latency`.
3. Re-detect and smoke all three agents, recording exact binary path, CLI version, auth state, model, duration and phase. Prepend `/tmp/kilo/codex-latest/node_modules/.bin` for Codex when present; reinstall the non-snap Codex only if missing **and** network works. Save `m28/availability.json` and `m28/smoke.json`.
4. **Claude investigation (§2):** with the usable Claude, run tasks 01–10 individually (`--tasks NN`, unique `--run-id`/`--recording`, default and once-extended `--agent-timeout`) and classify every failure with `diagnose.mjs`. If Claude is quota-blocked, write the fresh blocker evidence and mark the comparison incomplete. Preserve `m26-claude-blocked.json` unmodified. Produce `m28/claude-investigation.json` (phase, timing, stderr excerpt, classification, conclusion).
5. Write `m28-suite.mjs` (D5): plan = usable agents × {skills, no-skills} × (baseline ten tasks + four extra priority runs); one harness invocation per unit with explicit `--run-id m28-<agent>-<condition>-<suite>-rN` and `--recording m28/recordings/<same>.json`; skip units whose recording already contains the expected tasks and no `agentResult.blockedReason`; on `BLOCKED`, retry once with a longer `--agent-timeout`, then record the phase. Emit `m28/manifest.json` with every unit's status.
6. Execute the suite in priority order: Codex skills → Codex no-skills → Copilot skills → Copilot no-skills → Claude skills → Claude no-skills. Stop-and-resume is supported; completed evidence is never discarded.
7. For every new recording, run `runtime-verify.mjs --engines chromium,firefox,webkit` into `m28/runtime/<label>/<engine>/`, preserving JSON evidence and FAIL screenshots; summarise per engine.
8. Run `calibrate.mjs --runtime --engines chromium,firefox,webkit` over the M28 recordings to produce `m28/calibration.json` (criteria coverage + behavioural dimension), then `bench.mjs --calibration m28/calibration.json` to produce `m28/benchmark-summary.json`. Keep the `m22-2` output separate.
9. Verify internal consistency: every non-blocked live run has a recording, typecheck/build results, and a runtime outcome; every blocked run carries a phase and no score; Criteria/behavioural dimensions are never merged into the implementation score.
10. Write `M28-MULTI-AGENT-BENCHMARK-REPORT.md` with the 11 requested sections, generated from the actual output: availability, live results per agent/condition, Claude investigation with phase evidence, skills-on/off deltas with n and variance, repeats, runtime + cross-browser results, criteria coverage, per-agent strengths/weaknesses (evidence-based only), statistical limitations, and recommendations.
11. Commit redacted evidence (`docs/ai-evidence/m28-benchmark-summary.json`, `m28-agent-availability.json`, `m28-claude-investigation.json`); raw run dirs, recordings and screenshots stay gitignored.
12. Verify no changes to `scorer.mjs`, `scorer-v2.mjs`, tasks, template, prompts, or historical reports/evidence; all tests green; commit, push, open PR (base `m27-multi-agent-benchmark` while #24 is open).

## Risks / edge cases

- **Live runs may still be impossible** (offline network, Claude quota, Copilot credits). The gate is mandatory; M28 then delivers the investigation, preserved evidence, and a report that explicitly marks comparisons incomplete — no completion claim, no fabricated rows.
- **Quota mid-suite:** the manifest makes every run resumable; completed recordings are kept and blocked units are re-labelled, never zero-scored.
- Repeat-mode overwrite and `setupRunDir` deletion are handled by unique per-unit run ids/recording paths and skip-by-evidence resume.
- Runtime checks are behavioural heuristics; confidence/limitations stay attached, and a `PASS` requires an executed assertion.
- n=5 per priority task and n=1 for the other five tasks cannot support significance claims; the report says so.
- Agent/model drift: model identity is recorded per run; a model change within a condition is called out.

## Validation

- `node --test scripts/ai-eval/*.test.mjs` (79 existing + new diagnose tests) green.
- A dry-run of `m28-suite.mjs --plan-only` lists exactly the intended units (agents × conditions × 10 + 4×5) with unique ids.
- Replaying every M28 recording in recorded mode reproduces the stored scoreResults.
- Cross-engine runtime evidence exists for every completed recording, or the engine is explicitly `BLOCKED` with a reason.

## Out of scope

- Promoting `m22-2` to production scoring.
- Changing tasks, prompts, template, skills content, or scorer semantics.
- Adding a test runner to the frozen template (testing task stays UNVERIFIABLE).
- Account/quota purchases or fixing provider outages.
- Rewriting M26/M27 evidence or reports.
