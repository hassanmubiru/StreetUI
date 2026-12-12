# M27 — Multi-Agent Benchmark & Behavioral Validation: Report

**Milestone:** M27
**Branch:** `m27-multi-agent-benchmark` (from the M26c baseline)
**Production scorer:** `m22-1` (unchanged) · **Experimental scorer:** `m22-2` (unchanged; reported separately)
**Status:** Infrastructure COMPLETE and validated; the live multi-agent matrix is **BLOCKED** in this environment (offline network + account quota). Per the milestone rules, full completion is **not claimed**.

---

## 1. Executive summary

- The benchmark infrastructure for M27 is implemented and tested end to end: complete resource capture with hashes and secret exclusion, full-application reconstruction, cross-engine behavioural verification (Chromium, Firefox and WebKit all executed here), independent reporting dimensions, and blocked/failed accounting.
- Real-browser results are available for **all three engines** on the recorded Codex evidence; all three produce identical outcome distributions (3 VERIFIED, 4 PARTIAL, 2 FAIL, 1 UNVERIFIABLE tasks; 17 PASS, 6 UNVERIFIABLE, 8 FAIL checks), with engine identities recorded (Chromium 153.0.8010.12, Firefox 159.0, WebKit 26.6).
- **No new live agent evaluations were possible in this environment.** The agent CLIs are detectable (Claude Code 2.1.162, GitHub Copilot CLI via gh 2.86.0, Codex 0.177.1), but network access is unavailable (DNS resolution times out), Claude reports `quota-exhausted`, and Copilot timed out after 120 s. Unavailable agents are recorded BLOCKED with evidence, never scored as zero.
- Re-aggregating the preserved Codex evidence with the independent dimensions gives the same M26 measurement: skills ON **82.33**/90 (n=3) vs skills OFF **82.50**/90 (n=2), delta **−0.17**, API per task 2.8 in both conditions. No claim of a skills benefit is made.
- The `m22-2` adoption question is unchanged and reported separately: the only numeric difference is the documented task-08 SSR false positive, re-confirmed APPROVED FOR FUTURE ADOPTION; production scoring remains `m22-1`.

## 2. Agent availability

Re-detected at M27 start (`benchmarks/results/ai-eval/m27/availability.json`, `smoke.json`), never assumed from earlier milestones:

| Agent | CLI | Detected | Auth probe | Live smoke | Status |
|---|---|---|---|---|---|
| Codex | 0.177.1 (`/tmp/kilo/codex-latest`, non-snap); snap 0.114.0 also present | available | `codex login status` logged in | started (`model: gpt-6.2-sol`) but `failed to refresh available models: request timed out` | **BLOCKED** (network) |
| Claude Code | 2.1.162 | available | unknown (no documented probe) | `credit balance is too low` → `quota-exhausted` | **BLOCKED** (quota) |
| Copilot CLI | gh 2.86.0-112-gc30647b78 | available | `gh auth status` ok | hung, killed after 120 s → `agent-timeout` | **BLOCKED** (timeout) |

A direct reachability probe of the agent API host failed with DNS resolution timeout, which explains the Codex and Copilot failures; Claude failed on account quota independently.

## 3. Model and CLI identities

- Codex (M27 smoke): `gpt-6.2-sol` reported by the CLI; the snap build additionally lists `gpt-5.3-codex`.
- Codex (historical M26 runs, which produced the scored evidence): CLI 0.177.1, model `gpt-6-luna` as recorded in the M26 report.
- Claude Code: 2.1.162 · Copilot: gh 2.86.0-112-gc30647b78.
- Model identity is recorded per run because a model change affects results even when the CLI version is unchanged. For the blocked agents no model identity is claimed.

## 4. Recording architecture

`scripts/ai-eval/capture.mjs` extends recording to complete application resources:

- **Allowlist:** text `.ts .tsx .js .jsx .css .scss .json .html .svg`; static `.png .jpg .jpeg .webp .gif .ico .woff .woff2` as base64.
- **Per file:** relative POSIX path, exact content, `encoding`, `kind`, `size`, `sha256`.
- **Protections:** symlinks excluded (never followed), absolute paths and `..` rejected, per-file limits (256 KiB text / 64 KiB binary) and a 2 MiB total, denied names (`.env*`, keys, certificates, credentials, logs), and a conservative secret-content scan. Excluded files are listed with a reason and **no content**.
- **Schema:** stays `streetui-ai-eval-recording/v2`; the new fields are optional and additive, so v2 represents the evidence cleanly and no v3 is introduced. Old recordings without them remain valid and replayable.
- `harness.mjs` and `rescore-blocked.mjs` share the module; the recording carries a `capture` block (schema, allowlist, limits, excluded).

## 5. Runtime verification

`runtime-verify.mjs` reconstructs each recorded app in an isolated directory from the frozen template plus the recorded resources (legacy src-relative paths and new root-relative paths both map deterministically), re-enforces size limits and verifies `sha256` when recorded (tampered files are dropped). Workspace dependencies are linked; the template and workspace framework version are verified before any check. The repo toolchain serves the app; a deterministic client entry is injected; Playwright drives real browsers through `browser-engines.mjs`.

Checks per task (each with confidence and limitations): render/content/console-clean; component text; reactivity via an executed click and observed DOM change; managed-style count, applied CSS, theme token resolution and theme switching; navigation, history-back, route content; input update, validation run, submit behaviour, error state; resource state and uncaught-error handling; SSR entry execution, markup adoption, duplicate stylesheet, hydration interactivity. Task 09 has no runner in the frozen template, so it is UNVERIFIABLE.

Status semantics: `BLOCKED` when the browser/engine/host library is missing; `UNVERIFIABLE` when behaviour cannot be reproduced; `PARTIAL` when some checks passed and some stayed unverifiable; `VERIFIED` only when every executed check passed. No PASS is ever recorded without an executed assertion.

## 6. Cross-browser results

Skills r1 recording, all ten tasks, one engine per invocation (`benchmarks/results/ai-eval/m27/runtime-skills-r1/`):

| Engine | Browser version | Tasks (V/P/F/U) | Checks (PASS/UNV/FAIL) |
|---|---|---|---|
| Chromium | 153.0.8010.12 | 3 / 4 / 2 / 1 | 17 / 6 / 8 |
| Firefox | 159.0 | 3 / 4 / 2 / 1 | 17 / 6 / 8 |
| WebKit | 26.6 | 3 / 4 / 2 / 1 | 17 / 6 / 8 |

Outcomes are engine-independent for this evidence set. Engine identity is verified at launch (no engine substitution). The failing tasks fail for real application defects, not browser differences: task 06 crashes at mount (`form.errors.get(...).name?.join is not a function`) and task 07 crashes (`directoryText` accessed before initialization) in every engine.

## 7. Skills-enabled results (Codex, preserved M26 evidence)

n=3 repeats, 30 task runs: mean run score **82.33**/90; TypeScript full-pass 46.7 % (14/30); production build pass 100 %; API correctness 2.80/3 per task. Per-task ranges are in `benchmark-summary.json`.

## 8. Skills-disabled results (Codex, preserved M26 evidence)

n=2 repeats, 20 task runs: mean run score **82.50**/90; TypeScript full-pass 60.0 % (12/20); build pass 100 %; API correctness 2.80/3 per task.

## 9. Multi-agent comparison

Only Codex has live evidence. Claude Code and Copilot are represented as BLOCKED with specific reasons (§2) and missing-comparison rows, not zeros. The measured Codex skills delta is **−0.17** (API delta 0.00). No ranking between agents is possible in this milestone; no agent was given fewer or different tasks.

## 10. Repeated trial analysis

Preserved repeats for the priority tasks (scores out of 9):

| Task | Skills ON (n=3) | Skills OFF (n=2) | Repeated success (≥7 in every repeat) |
|---|---|---|---|
| 01 creation | 9, 9, 9 (mean 9, var 0) | 9, 9 | yes |
| 04 styling | 8, 7, 9 (mean 8, var 0.67) | 7, 9 | yes |
| 06 forms | 8, 8, 8 (mean 8, var 0) | 7, 7 | yes |
| 08 SSR | 7, 6, 7 (mean 6.67, var 0.22) | 6, 7 | **no** (min 6) |
| 10 diagnostics | 8, 8, 9 (mean 8.33, var 0.22) | 9, 9 | yes |

Descriptive statistics only: n=2–3 cannot establish statistical significance, and no significance is claimed.

## 11. API correctness

m22-1 API correctness is 2.80/3 per task in both conditions on the preserved evidence. Task 08's API score is depressed by the documented SSR-HTML-as-JSX false positive; the m22-2 calibration (separate dimension, §14) lifts it 1 → 3 in all five recordings without changing any other task. Production scoring remains m22-1.

## 12. TypeScript verification

TypeScript scores come from executing `tsc --noEmit` in the run project: skills 46.7 % full pass vs no-skills 60.0 % (descriptive, small n). The dominant diagnostic codes are TS2339 (19), TS2353 (15), TS2345 (15), TS2561 (7), TS2305 (6), TS7006 (6).

## 13. Build verification

Every recorded production build succeeded (50/50 task runs, 100 % in both conditions). The classifier now distinguishes `pass`, `implementation-failure`, `infrastructure-failure`, `timeout`, `process-error` and `unavailable`, preserves raw output, and keeps exact m22-1 numeric parity; all classes are covered by the synthetic matrix because the live evidence contains only passes.

## 14. Task criteria coverage

Independent dimension (never blended with scores). Over the five preserved recordings with the runtime subset executed: 325 criteria evaluations → **194 PASS, 83 FAIL, 48 UNVERIFIABLE**. UNVERIFIABLE rows (no executed runtime evidence, or behaviour a recording cannot reproduce) never count as success. `m22-2` calibration remains a separate dimension: the only numeric change is task 08 `api 1→3`, adoption re-confirmed APPROVED FOR FUTURE ADOPTION with production unchanged.

## 15. Behavioral verification

Independent dimension from real browser runs:

- Full matrix, skills r1, per engine: 3 VERIFIED, 4 PARTIAL, 2 FAIL, 1 UNVERIFIABLE tasks (§6).
- Calibration subset (tasks 01/05/08 over five recordings, Chromium): VERIFIED 5, PARTIAL 6, FAIL 3, UNVERIFIABLE 1.
- Behavioural verification exposed defects invisible to static scoring: mount-time crashes in tasks 06/07 of skills r1 and tasks 05/08 of skills r2, all reproduced identically across engines.
- Heuristic checks (interaction, navigation, theme switching, validation) carry medium/low confidence and explicit limitations; a PASS is behavioural evidence for the checked assertion only.

## 16. Limitations

- **Live multi-agent matrix not executed:** offline network, Claude quota, Copilot timeout. All blocked evidence is preserved; no live scores exist for Claude or Copilot, and no new Codex scores were produced.
- Browser checks are behavioural heuristics, not semantic proofs; dev-server pages exercise client mounting rather than true SSR adoption (hydration is observed indirectly).
- The frozen template has no test runner, so testing-task runtime checks are UNVERIFIABLE.
- Historical recordings captured code files only; the new resource capture applies to new recordings, and old ones stay readable with their original evidence level.
- Legacy `taskSetHash` values from vanished checkouts remain unidentified; content identity relies on git evidence.
- Small repeat counts (n=2–3) and single-model Codex evidence: no significance claims, no cross-agent ranking.

## 17. Future recommendations

1. Re-run the live matrix (pilot → paired skills-on/off → repeats) when network access and agent quotas are restored; the runner, matrix layout and reporting are ready.
2. Adopt `m22-2` only through a separate approved milestone; until then keep both scorers reported separately.
3. Add a test runner to the evaluation template in a future milestone to make testing-task runtime checks verifiable.
4. Promote executed runtime criteria into scoring only after a calibration milestone proves them stable; keep behavioural verification as its own dimension until then.
5. Increase repeats (n≥5) before any statistical claim, and record model identity per run to detect model drift.

### Reproduction

```bash
node --test scripts/ai-eval/*.test.mjs
node scripts/ai-eval/runtime-verify.mjs --recording benchmarks/results/ai-eval/m26-codex-skills-r1-recording.json --engines chromium,firefox,webkit
node scripts/ai-eval/bench.mjs --recording benchmarks/results/ai-eval/m26-codex-skills-r1-recording.json --recording benchmarks/results/ai-eval/m26-codex-skills-r2-recording.json --recording benchmarks/results/ai-eval/m26-codex-skills-r3-recording --recording benchmarks/results/ai-eval/m26-codex-no-skills-r1-recording --recording benchmarks/results/ai-eval/m26-codex-no-skills-r2-recording --calibration benchmarks/results/ai-eval/calibration-m26c-final/calibration.json --output benchmarks/results/ai-eval/m27/benchmark-summary.json
```

Machine-readable evidence: `benchmarks/results/ai-eval/m27/benchmark-summary.json`, `availability.json`, `smoke.json`, `runtime-skills-r1/<engine>/`; redacted summary committed at `docs/ai-evidence/m27-benchmark-summary.json`.
