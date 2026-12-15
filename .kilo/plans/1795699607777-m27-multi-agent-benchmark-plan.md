# M27 — Multi-Agent Benchmark & Behavioral Validation: Implementation Plan

**Milestone:** M27
**Branch:** `m27-multi-agent-benchmark` from `m26c-evaluation-integrity` (the M26c baseline; rebase onto `main` if PRs #22/#23 have merged by implementation time)
**Production scorer:** `m22-1` (`scorer.mjs`) — unchanged
**Experimental scorer:** `m22-2` (`scorer-v2.mjs`) — unchanged, reported separately
**Evidence base:** existing M25/M26 recordings and run dirs (gitignored, preserved locally) + new live runs
**Deliverable:** `M27-MULTI-AGENT-BENCHMARK-REPORT.md`

---

## Verified context

- Agent CLIs on PATH right now: only `/snap/bin/codex` (the snap build that M26 recorded as dying on the models response; the working 0.177.1 lived under `/tmp/kilo/codex-latest` and is not guaranteed to exist). `claude` and `copilot` are absent. M27.4 must recheck availability before every benchmark and record BLOCKED rows rather than assume.
- `scripts/ai-eval/agents.mjs` already implements adapters for `claude`, `copilot` (via `gh`), and `codex`, with `detectAgent()`, auth probes, adaptive `--approve-for-me`/`--full-auto`, blocked-reason classification, and model extraction from output.
- `scripts/ai-eval/harness.mjs` supports `--agent`, `--condition skills|no-skills`, `--repeat`, `--run-id`, `--recording`, `--compare`, and writes v2 recordings (`agentResult`, `typecheckResult`, `buildResult`, `sourceFiles`, `sourceModified`) with canonical task identity (M26c).
- `scripts/ai-eval/bench.mjs` aggregates recordings (mean/variance/per-task, skills delta) but has no runtime or criteria dimensions.
- `scripts/ai-eval/runtime-verify.mjs` (M26c) reconstructs apps from `sourceFiles` + template, serves via the CLI toolchain, and drives Chromium with evidence preservation; `scripts/lib/browser-engines.mjs` supports chromium/firefox/webkit with strict identity checks.
- `scripts/ai-eval/calibrate.mjs` compares `m22-1` vs `m22-2` with adoption checks; M26b/c calibration evidence is preserved under `benchmarks/results/ai-eval/` and `docs/ai-evidence/`.
- The frozen eval template has no test runner (`package.json` scripts: dev/build/preview/start), so M27.3's "testing" check is UNVERIFIABLE unless the template gains a runner (not planned).
- `.kilo/skills/` holds the 9 official skills; `scripts/sync-skills.mjs` and `scripts/ai-skills-verify.mjs` maintain/verify them.
- Historical evidence preserved: `benchmarks/results/ai-eval/m26-*`, `runtime-full/`, `calibration-m26b|m26c*`.

## Design decisions (resolved from the spec; no user questions needed)

### D1. Recording completeness (`scripts/ai-eval/capture.mjs`) — M27.1
- Shared capture module used by `harness.mjs` and `rescore-blocked.mjs`: `captureResources(projectRoot)` walks the project (excluding `node_modules`, `dist`, `.git`, `coverage`, `.cache`) and records `{ path (POSIX relative), content, encoding: 'utf8'|'base64', sha256, size, kind }`.
- Allowlist: text `.ts/.tsx/.js/.jsx/.css/.scss/.json/.html/.svg`; static `.png/.jpg/.jpeg/.webp/.gif/.ico/.woff/.woff2` as base64 with a tighter cap. Anything else is excluded with a reason.
- Protections: `lstat` symlinks skipped; absolute paths and `..` segments rejected; per-file cap 256 KiB (text) / 64 KiB (binary), total 2 MiB; denylist by name (`.env*`, `*.pem`, `*.key`, `*.p12`, `*.keystore`, `id_rsa*`, `credentials*`) and a content secret scan (private-key blocks, `gh[pousr]_`, `sk-`, AWS-style keys, `password|secret|token` assignments with high-entropy values). Excluded files are listed as `{ path, reason }` with **no content** recorded.
- Schema: keep `streetui-ai-eval-recording/v2` (additive optional fields are representable; no v3). Add per-file `sha256`/`size`/`encoding` and a top-level `capture: { schema: 'streetui-resource-capture/v1', allowlist, limits, excluded }`. Old recordings without these fields stay valid; `loadRecording` treats them as absent.
- Reconstruction (`runtime-verify.mjs`) restores text and base64 entries, re-enforces the same limits, and verifies `sha256` when present (mismatch → UNVERIFIABLE for that task's runtime checks).

### D2. Runtime reconstruction (M27.2)
- `reconstructProject` uses the capture writer (all resources, not just `src/*.ts`), keeps the deterministic injected client entry, and remains fully isolated (`mkdtemp`, no reference to agent directories).
- Framework/template verification: read the workspace `streetui` version and the template `package.json`; record `{ template, frameworkVersion, filesRestored, hashesVerified }` per reconstruction. A template/framework mismatch marks runtime checks UNVERIFIABLE with the reason (never silently proceeds).

### D3. Full browser verification (M27.3)
- `runtime-verify.mjs` CLI gains `--engines chromium,firefox,webkit` looping (per-engine `requestedEngine`/`actualEngine`/`browserVersion`); `calibrate.mjs` already loops engines.
- Check catalog extended per category, each with confidence + limitations: rendering (app-mounts, content, no-critical-page-errors), components (component-text), reactivity (interactive-update, computed-value via DOM text after click), styling (theme-tokens-resolve via computed CSS custom properties, managed-style-single, style-applied, theme-switch when a switcher exists else UNVERIFIABLE), routing (navigation, history via `page.goBack()`, route-content change, app-remains-mounted), forms (input-update, validation-runs on empty submit, submit-behavior, error-state-rendered), async data (loading-or-content appears, data-rendered, error-handled without uncaught page errors), SSR/hydration (ssr-entry execution; if it prints HTML, embed it with the client entry and check hydration-adopts-markup, no-duplicate-stylesheet, remains-interactive), testing (UNVERIFIABLE: template has no runner).
- Missing engine/binary/host library → BLOCKED per engine; a check without an executed assertion is never PASS. Evidence JSON per engine per task plus FAIL screenshots.

### D4. Live agent integration (M27.4)
- Availability is re-detected before every benchmark with `detectAgent()`; results are recorded per agent (`available`, `cliVersion`, `authAvailable`, `authMethod`, `contractVerified`, `helpText` excerpt) in `m27-agent-availability.json`.
- Smoke test each available agent (`smokeAgent`) in an isolated dir before suites.
- CLI capture per run: cliVersion, model identity (when the CLI reports it), auth state, argv (prompt redacted to a length marker), prompt revision, skill revision, task ids, timestamps, exit codes, source modifications, stdout/stderr (stored in the recording through the existing redaction).
- Unavailable agent → BLOCKED row with the specific reason (never scored 0, never counted as a failure of the agent). Attempting an install upgrade of a broken CLI is allowed at implementation time only when network access is available; every attempt and its outcome is recorded.

### D5. Skills effectiveness experiment (M27.5)
- Conditions as already implemented: skills ON copies the host instruction files (`CLAUDE.md`, `.github/copilot-instructions.md`, `.codex/instructions.md`) and `SKILLS.md` with the skill revision; skills OFF copies none. The task prompt is identical in both conditions; the only difference is the StreetUI-specific skill material.
- Recorded provenance: `skillRevision`, `promptRevision`, condition, per-host files. Metrics: API score/task, TS pass rate, build pass rate, criteria coverage, runtime verification rate, mean and variance of run totals. Reported as measured, with n and no significance claims.

### D6. Multi-agent comparison (M27.6)
- Pilot first: task 01, one run per available agent, skills ON, validated end to end (detection → run → typecheck/build → runtime → recording). Pilot evidence saved separately.
- Full matrix: each available agent × {skills, no-skills} × the same ten tasks, same template, same timeouts, same run layout. `bench.mjs` aggregates all recordings into one comparison report.
- BLOCKED agents keep their detection evidence and are reported as missing comparisons; task counts between agents are never equalized by fabricating rows.

### D7. Repeated evaluations (M27.7)
- Repeats (N=3) for tasks 01, 04, 06, 08, 10 per available agent and condition via `--repeat` (distinct run ids).
- Reported per group: mean, variance/stddev, TS pass rate, build pass rate, runtime verification rate, criteria coverage, repeated task success (task total ≥ 7/9 in every repeat), and the model identity per run (a model change across repeats is called out). Descriptive statistics only at n=3.

### D8. Reporting dimensions (M27.8)
- `bench.mjs` (or a thin `m27-aggregate.mjs`) merges three independent dimensions per run without blending them: implementation score (`m22-1`: api/ts/build/total), task criteria (PASS/FAIL/UNVERIFIABLE/BLOCKED from `criteria.mjs`), behavioral verification (VERIFIED/PARTIAL/FAIL/UNVERIFIABLE/BLOCKED from runtime evidence). Each dimension keeps its own scale and meaning note.
- `m22-1` historical scores stay reproducible (replay); `m22-2` results are reported separately from the calibration output, never mixed into the benchmark table.
- Machine-readable: `benchmarks/results/ai-eval/m27-benchmark-summary.json` (raw) and a redacted `docs/ai-evidence/m27-benchmark-summary.json` (committed).

### D9. Benchmark infrastructure quality (M27.9)
New tests: `capture.test.mjs` (completeness across allowlisted extensions, base64 asset round-trip, sha256 verification, path traversal/absolute rejection, symlink skip, size limits, secret exclusion with no content leak), extended `runtime-verify.test.mjs` (cross-browser when an engine is available else BLOCKED, server rendering, hydration adoption, duplicate stylesheet, blocked engine), extended `harness.test.mjs` (live agent failure → BLOCKED, `--repeat` produces distinct runs, old v2 recordings without capture fields replay unchanged), and `bench` assertions (BLOCKED/no-modification tasks never counted as successful evaluations).

### D10. Report
`M27-MULTI-AGENT-BENCHMARK-REPORT.md` with the 17 requested sections, generated from real output. Any agent or engine that stays unavailable is listed in §2/§16 with the limitation, and full completion is not claimed.

## Task list for the implementation agent

1. Branch `m27-multi-agent-benchmark` from the M26c baseline; confirm the current suite is green (`node --test scripts/ai-eval/*.test.mjs`) and that M26 evidence dirs are present.
2. Re-detect all three agents; write `m27-agent-availability.json` (never assume a previously verified CLI exists). Smoke-test whichever are available.
3. Write `capture.mjs` + `capture.test.mjs` (D1) and switch `harness.mjs`/`rescore-blocked.mjs` capture to it; keep old recordings loadable.
4. Update `runtime-verify.mjs` reconstruction to restore all resources with hash verification + framework check (D2), and extend the check catalog + multi-engine CLI (D3); extend `runtime-verify.test.mjs` (D9).
5. Extend `bench.mjs` (or add `m27-aggregate.mjs`) with the three separate dimensions and blocked-task accounting (D8); add bench tests.
6. Run the pilot (task 01, skills ON, each available agent) and validate the full pipeline end to end.
7. Execute the paired matrix for every available agent x {skills, no-skills} x 10 tasks; then the N=3 repeats for tasks 01, 04, 06, 08, 10 (D6, D7).
8. Run cross-engine browser verification on the resulting recordings (D3); record per-engine BLOCKED where an engine is unavailable.
9. Aggregate: `bench.mjs` over all M27 recordings; keep `m22-1` and `m22-2` dimensions separate; preserve BLOCKED rows.
10. Write `M27-MULTI-AGENT-BENCHMARK-REPORT.md` from real output; commit the redacted summary to `docs/ai-evidence/`.
11. Verify no weakening of existing tests, no changes to `scorer.mjs`, historical recordings/reports intact; commit, push, open PR.

## Risks / edge cases

- Only `codex` is currently on PATH, and the snap build may still be broken: the matrix may be Codex-only with Claude/Copilot BLOCKED. That is a reported limitation, not full completion.
- Live runs are long and can hit quota mid-matrix: per-task run dirs + recordings make evidence resumable; a BLOCKED agent keeps completed evidence.
- Browser checks are behavioural heuristics: confidence/limitations per check, no PASS without an executed assertion.
- Base64 assets and secret scanning are security-sensitive: tests must prove no secret content is ever written into a recording.
- The template has no test runner, so the testing runtime check stays UNVERIFIABLE (documented, not faked).
- n=3 repeats cannot show statistical significance; the report says so.

## Out of scope

- Promoting `m22-2` to production scoring.
- Modifying published StreetUI package versions or publishing.
- Adding a test runner to the frozen template.
- CI workflow changes.
- Rewriting historical recordings or reports.
