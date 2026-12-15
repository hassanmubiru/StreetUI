# M28 — Multi-Agent Benchmark Completion & AI Skills Effectiveness: Report

**Milestone:** M28
**Branch:** `m28-benchmark-completion` (from the M27 benchmark infrastructure)
**Production scorer:** `m22-1` (unchanged) · **Experimental scorer:** `m22-2` (unchanged, reported separately)
**Status:** Codex paired benchmark **executed** (5 samples per condition, cross-engine verified). Claude and Copilot comparisons are **incomplete**: both remain blocked by account quota/model availability. Per the milestone rules, full completion is **not claimed**.

---

## 1. Updated agent availability

Re-detected and smoke-tested on 2026-12-14 with network reachable (`api.openai.com` answers; DNS works, unlike M27).

| Agent | CLI | Auth probe | Live smoke | Status |
|---|---|---|---|---|
| Codex | 0.177.1 (`/tmp/kilo/codex-latest`, non-snap; snap 0.114.0 remains unusable) | `codex login status` logged in | succeeded in 24.8 s, model `gpt-6-luna`, wrote `smoke.txt` | **USABLE** |
| Claude Code | 2.1.162 | unknown (no documented probe) | exit 1 in 6.6 s: `"Credit balance is too low"` → `quota` | **BLOCKED** |
| Copilot CLI | gh 2.86.0-112-gc30647b78 | `gh auth status` ok | exit 1 in 6.5 s: `Model "claude-opus-4.5" is not available`, `AI Credits 0` → `model-unavailable` | **BLOCKED** |

## 2. Full live-agent results

Codex, 5 samples per condition (1 baseline of 10 tasks + 4 repeats of the priority five):

| Condition | Runs | Task runs scored | Total / max | Percent | TS full-pass | Build pass | API per task |
|---|---|---|---|---|---|---|---|
| Skills ON | 5 | 30 | 238 / 270 | **88.1 %** | 46.7 % (14/30) | 100 % | 2.667 / 3 |
| Skills OFF | 5 | 30 | 241 / 270 | **89.3 %** | 50.0 % (15/30) | 100 % | 2.667 / 3 |

Skill revision `Qe5g954…`, prompt revision `m25-1`, task set `streetui-task-set/v2` `gQ2PXZ…`, model `gpt-6-luna` (CLI 0.177.1). All 10 suite units completed with no blocked tasks.

## 3. Claude timeout investigation

**The premise did not hold.** The mission asked about five Claude tasks blocked by backend timeouts; the preserved evidence (`m26-claude-blocked.json`) records one blocked invocation (task 01) with `quota-exhausted` and `timedOut: false`.

Each of the ten tasks was then attempted live, individually, on 2026-12-14:
- 10/10 exited in ~6 s with `"Credit balance is too low"`; **zero timeouts**.
- Phase classification (`diagnose.mjs`): `quota` for all ten.
- Excluded by evidence: backend latency (6 s, no API timeout markers), model availability (no model message), tool execution (the agent never starts a turn), CLI process management (clean exit 1), evaluation timeout configuration (6 s vs the 90 s per-task limit).

**Conclusion:** account credit exhaustion, not a timeout, not task-specific. The five-task timeout incident is not reproducible from preserved evidence; if it exists elsewhere, its logs were not in this worktree. Claude's skills comparison stays incomplete until the account is topped up.

## 4. Skills-on/off comparisons

| Agent | Skills mean | No-skills mean | Delta | Comparison |
|---|---|---|---|---|
| Codex | 88.1 % | 89.3 % | **−1.2 pp** (−0.60 raw pts) | complete (n=5 per condition) |
| Copilot | BLOCKED | BLOCKED | n/a | **incomplete** (model unavailable/0 credits) |
| Claude | BLOCKED | BLOCKED | n/a | **incomplete** (quota) |

On this evidence the official StreetUI AI Skills show **no measurable improvement** — the point estimate is slightly negative, well inside noise at n=5. They do not degrade the build dimension (100 % in both conditions) and the API dimension is identical (2.667/task). No claim of a skills benefit is made.

## 5. Repeated evaluations

Five samples per condition on tasks 01/04/06/08/10 (scores out of 9):

| Task | Skills ON | Skills OFF | Variance (S/NS) | Repeated success (every sample ≥ 7) |
|---|---|---|---|---|
| 01 creation | 9,9,9,9,9 | 9,9,9,9,9 | 0 / 0 | yes / yes |
| 04 styling | 7,8,7,9,8 | 8,7,8,9,8 | 0.56 / 0.40 | yes / yes |
| 06 forms | 7,7,8,7,9 | 8,7,7,7,9 | 0.64 / 0.64 | yes / yes |
| 08 SSR | 7,6,7,7,7 | 7,6,6,7,6 | 0.16 / 0.24 | **no / no** |
| 10 diagnostics | 8,8,9,8,8 | 8,9,8,8,9 | 0.16 / 0.24 | yes / yes |

Model identity was `gpt-6-luna` in every run (no model drift across samples). Task 08 is the least reliable task in both conditions.

## 6. Runtime verification

Every M28 recording was reconstructed from captured resources + the frozen template and driven in a real browser. 100 task-engine runs total (all 10 recordings in Chromium; both baselines in Firefox and WebKit).

- Behavioural dimension over all recordings: **VERIFIED 31, PARTIAL 41, FAIL 20, UNVERIFIABLE 8**.
- The runtime layer found real defects that type-check and build cleanly, e.g. `page.text(count)` rendering `() => String(count.get())` (a signal stringified as a function), mount-time crashes in tasks 04/05/06 of the skills baseline, and hydration that replaces server markup (`hydration-adopts-markup: FAIL`, `ssr-entry: PASS`).
- A successful build is never treated as runtime correctness.

## 7. Cross-browser results

Baseline recordings, all ten tasks, per engine:

| Engine | Browser version | Verdicts |
|---|---|---|
| Chromium | 153.0.8010.12 | 10/10 task verdicts match |
| Firefox | 159.0 | 10/10 task verdicts match |
| WebKit | 26.6 | 10/10 task verdicts match |

Chromium check totals across all runs: 124 PASS / 56 UNVERIFIABLE / 34 FAIL. Firefox and WebKit (baselines): 37 / 9 / 16 each. Skills baseline: 3 VERIFIED, 4 PARTIAL, 2 FAIL, 1 UNVERIFIABLE tasks in **every** engine; no-skills baseline: 3 VERIFIED, 5 PARTIAL, 1 FAIL, 1 UNVERIFIABLE in every engine. Engine identity is verified at launch; no engine substitutions, no fabricated passes.

## 8. Task criteria coverage

325 criteria evaluations over the ten M28 recordings: **PASS 254, FAIL 80, UNVERIFIABLE 60**. UNVERIFIABLE rows are runtime criteria with no executed evidence in the base calibration or behaviour a recording cannot reproduce (e.g. task 09, whose artifact is a test file and whose template has no test runner). FAIL rows include genuine misses: untyped signals, absent `reload()`/`serializeState()` usage, testing helpers never used, and real TS errors.

> **Erratum (M29):** the total above is wrong: `254 + 80 + 60 = 394` criteria evaluations, not 325 (325 was carried over from the M26c set). The per-status counts are correct and recomputed by `scripts/ai-eval/benchmark-audit.mjs` from `m28/calibration-merged.json`. No recording or per-run result changed.

TypeScript verification: 142 error diagnostics across the 60 scored task runs; dominant codes TS2339 (36), TS2353 (29), TS2345 (23), TS7006 (13), TS2349 (11) — mostly wrong or unknown StreetUI property names and argument shapes.

## 9. Agent-specific strengths and weaknesses

Only Codex has live evidence, so only Codex can be characterised:
- **Strengths:** build success 100 %; task 01 (creation), 02 (components), 07 (data) at 9/9 in every sample; stable, near-zero variance on most tasks.
- **Weaknesses:** task 08 (SSR) is the weak spot (6.4–6.8 mean, repeated success fails); API misuse appears as function-valued props rendered literally (`() => …`); TS errors concentrate on unknown properties (TS2339/TS2353).

Claude and Copilot cannot be characterised this milestone.

## 10. Statistical limitations

- n=5 per condition for Codex only; n=1 for tasks 02/03/05/07/09. No statistical significance is claimed for the −1.2 pp skills delta.
- Single model (`gpt-6-luna`) and single agent: no cross-agent ranking is possible.
- Claude/Copilot comparisons are missing entirely (blocked), so the benchmark cannot yet answer the multi-agent question.
- Browser checks are behavioural heuristics with confidence/limitations attached; they are not semantic proofs.
- Non-code resources are excluded from the API dimension because `m22-1`'s JSX heuristic treats HTML literals as JSX (documented false positive); the API dimension therefore measures code only.

## 11. Final recommendations

1. Top up the Claude account credit and the Copilot model/credits, then resume the same suite (`m28-suite.mjs --agent claude,copilot --condition both`) to complete the paired comparisons.
2. Investigate task 08 (SSR) reliability: it is the weakest task for both conditions.
3. Consider adopting `m22-2` through a separate approved milestone; it handles SSR HTML strings correctly, and this run set re-confirmed it differs from `m22-1` only on task 08.
4. Increase repeats to n≥10 before any statistical claim about skills effects.
5. Fix the agent-template defect behind function-valued props (`page.text(signal)` rendered as source) in the documentation or template so agents get a clear failure instead of a silent wrong render.

### Reproduction

```bash
node scripts/ai-eval/m28-suite.mjs --plan-only --agent codex --condition both
node scripts/ai-eval/m28-suite.mjs --agent codex --condition both --agent-timeout 600000
node scripts/ai-eval/runtime-verify.mjs --recording benchmarks/results/ai-eval/m28/recordings/m28-codex-skills-baseline-r1.json --engines chromium,firefox,webkit
node scripts/ai-eval/calibrate.mjs --recording benchmarks/results/ai-eval/m28/recordings/m28-codex-skills-baseline-r1.json --out benchmarks/results/ai-eval/m28/calibration-base
node scripts/ai-eval/m28-aggregate.mjs --out benchmarks/results/ai-eval/m28 --calibration benchmarks/results/ai-eval/m28/calibration-base/calibration.json
node scripts/ai-eval/bench.mjs --recording benchmarks/results/ai-eval/m28/recordings/m28-codex-skills-baseline-r1.json --calibration benchmarks/results/ai-eval/m28/calibration-merged.json --output benchmarks/results/ai-eval/m28/benchmark-summary.json
```

Machine-readable evidence: `benchmarks/results/ai-eval/m28/{availability.json,smoke.json,manifest.json,claude-investigation.json,benchmark-summary.json,calibration-merged.json,runtime/}`. Redacted committed copies: `docs/ai-evidence/m28-benchmark-summary.json`, `m28-agent-availability.json`, `m28-claude-investigation.json`.
