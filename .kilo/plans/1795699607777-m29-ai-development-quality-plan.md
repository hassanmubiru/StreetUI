# M29 — AI Development Quality & Framework Correctness: Plan

**Milestone:** M29
**Branch:** `m29-ai-development-quality` from `m28-benchmark-completion` (PR #25); rebase onto `main` if earlier PRs have merged.
**Production scorer:** `m22-1` (unchanged) · **Experimental scorer:** `m22-2` (unchanged, reported separately)
**Deliverable:** `M29-AI-DEVELOPMENT-QUALITY-REPORT.md`

---

## Verified context (checked against the repo)

- **Function-valued text:** `packages/dsl/src/builders.ts` `bindValue()` only treats objects with `get` + `subscribe` as signals; anything else is stored as a literal prop. A thunk `() => String(count.get())` is therefore stored and later `String()`-ified by the renderer. `BindableText = TextValue | ReadonlySignal<TextValue>` (`dsl-types.ts`), and `derived(() => …)` is publicly exported and already covered in `packages/streetui/src/streetui.public.test.ts` with the exact correct pattern `s.text(derived(() => \`Count: ${count.get()}\`))`. The eval template tsconfig is `strict: true`, so `text(() => …)` is also a type error the M28 agents ignored (M28 skills task 03 scored ts=2, i.e. 1–5 errors).
- **Hydration:** `packages/renderer/src/hydrate.ts` adopts matching elements positionally, attaches events/bindings, and on mismatch mounts fresh + removes the offending node; surplus elements are removed. The M28 runtime check injected a foreign `<span data-m27-marker>` as the container's first child, which the graph does not expect, so removal is correct behavior and the recorded `hydration-adopts-markup: FAIL` is largely a check artifact, not a hydrate() defect. `no-duplicate-stylesheet: PASS` and `ssr-entry: PASS` on the same run support this.
- **Test runner:** the frozen template has no runner (scripts: dev/build/preview/start). Root has `vitest@2.1.4` and happy-dom installed; `streetui/testing` already exports the helpers task 09 requires.
- **M28 criteria audit:** `benchmarks/results/ai-eval/m28/calibration-merged.json` yields **394** criteria evaluations (254 PASS / 80 FAIL / 60 UNVERIFIABLE), while `M28-MULTI-AGENT-BENCHMARK-REPORT.md` §8 states **325**. The 325 figure is wrong (it matches the older M26c total). Score totals (skills 238/270 = 88.1 %, no-skills 241/270 = 89.3 %, delta −0.17 %… i.e. −0.60 raw), repetition counts (5 per condition), and recording identities replay exactly (baseline 79/90 and 84/90), so only the criteria total is discrepant.
- The M26 report's no-skills split (82/83) vs replay (81/84) was already itemized in M26c; M29 references it, it is not a new discrepancy.

## Decisions

- **D1 (user-confirmed) — Function-valued text:** throw a guided error from the DSL when a function is passed where `BindableText` is expected, naming the prop and pointing to `derived(() => …)` / `text(signal)`. No new reactivity semantics.
- **D2 (user-confirmed) — Hydration:** correct the runtime check to assert adoption properly (attribute on a matching element, element identity, state restoration, single managed stylesheet, interactivity) and add renderer regression tests. Change `hydrate()` only if the new tests expose a genuine defect.
- **D3 (user-confirmed) — Task 09:** add `vitest@2.1.4` + `vitest.config.ts` (happy-dom) to the frozen template, link root tooling into reconstructed projects, and add a `test-runner` runtime check (passing suite → exit 0; failing suite → assertion output + nonzero exit).
- **D4 (user-confirmed) — AI Skills:** edit only skills with M28 evidence (components/DSL, reactivity, SSR/hydration, testing, async data, forms, routing); styling only if evidence requires it. Every edit cites its reproducible failure; no effectiveness claims without a later controlled evaluation.
- **D5 — Scoring stays:** `m22-1` production, `m22-2` experimental, behavioural verification an independent dimension. No promotion.
- **D6 — Integrity corrections are errata:** fix the M28 report's criteria total (325 → 394) with an explicit erratum note; never rewrite the original agent results or recordings.

## Task list for the implementation agent

### A. Function-valued text (M29 §2)
1. Write a failing regression test first (dsl package): `page.text(() => String(s.get()))` currently renders the function source. Assert the new behavior: a descriptive throw.
2. Implement the minimal validation in the DSL binding layer (`bindValue` or the `text`/`heading`/`button`/`link`/`code` callers): when the value is a function, throw an error such as `text(): expected a string, number, boolean or signal, received a function. Use derived(() => …) for computed text or pass the signal directly.`
3. Confirm `text(signal)`, `text(derived(() => …))`, literal strings/numbers still work (existing tests must stay green).
4. Document the correct reactive text pattern in the report and (via D4) in the relevant skill.

### B. SSR / hydration (M29 §3)
5. Rework the runtime check `hydration-adopts-markup`: mark a matching server element with a data attribute (not a foreign node), then after hydration assert the attribute and element identity survive, the serialized state was consumed, exactly one managed stylesheet exists, and an interactive control still works.
6. Add renderer regression tests (`hydrate.test.ts`): adopted element identity, preserved attributes/text, single stylesheet after adoption, state restoration via `readState`, and interactive updates after hydration (including a signal-bound text that updates after a click).
7. Run them. Only if a test fails against `hydrate.ts` do we change the framework; record the evidence either way.

### C. AI Skills (M29 §4, D4)
8. For each selected skill, cite the M28 failure (task + observed output) and update only the affected guidance: thunk-vs-signal text and `derived`, typed signals, `serializeState`/`readState`/hydrate adoption, testing helpers + runner usage, `resource().reload()` and SSR seeding, form error-state patterns, router history/back. Run `node scripts/sync-skills.mjs` and `node scripts/ai-skills-verify.mjs`.

### D. Test runner (M29 §5, D3)
9. Add `vitest` (2.1.4) to the template `package.json` devDependencies and a `vitest.config.ts` (happy-dom, `src/**/*.test.ts`).
10. Extend `linkRepoDependencies` (or a template-specific flag) to link root tooling packages needed by vitest/happy-dom into reconstructed projects.
11. Add the `test-runner` runtime check for task 09 (execute vitest; assert exit code and surface failed-assertion output), map it in `RUNTIME_CHECKS['09']`, and update runtime-verify tests: passing suite → PASS, failing assertion → FAIL with the assertion text, missing runner → UNVERIFIABLE, missing browser → BLOCKED.

### E. Benchmark integrity (M29 §6, D6)
12. Write a small audit (script or test) that recomputes M28 counts from machine-readable output: criteria totals per status, score totals per condition, repetition counts, recording identities. It must fail on the 325-vs-394 mismatch.
13. Correct `M28-MULTI-AGENT-BENCHMARK-REPORT.md` §8 to 394 with an erratum note (original 325 retained in the note), and reconcile any other count it flags. Do not alter recordings or per-run results.

### F. Regression verification (M29 §7) and delivery
14. Run: dsl, renderer, state, streetui unit tests; `node scripts/ai-skills-verify.mjs`; `node scripts/docs-verify.mjs`; the Chromium/Firefox/WebKit browser tests (or documented BLOCKED); and the ai-eval suite.
15. Re-run the M28 recorded replay for the five Codex recordings to confirm scores are unchanged by the framework edits (no behavioural regression in scoring).
16. Write `M29-AI-DEVELOPMENT-QUALITY-REPORT.md` with the nine requested sections: M28 defect analysis, root causes, framework corrections, documentation updates, AI Skills changes, test-runner integration, regression evidence, outstanding limitations, recommendations for the next live benchmark.
17. Verify no weakening of existing assertions, `m22-1`/`m22-2` untouched, historical evidence preserved; commit, push, open PR (base `m28-benchmark-completion` while #25 is open).

## Progress on this branch (already landed)

- **A (done):** `bindValue()` now throws a guided error for function-valued `BindableText` (`received a function … Pass the signal directly (text(count)) or wrap computed text in derived(() => ...)`), with a red-then-green regression test in `packages/dsl/src/dsl.test.ts`. Full DSL package: 33/33.
- **B (done):** three new renderer invariants in `hydrate.test.ts` (matching-element identity + attribute preservation, single managed stylesheet, state-island restore + interactivity). All pass: 23/23. The runtime check `hydration-adopts-markup` was corrected to mark the adopted container rather than inject a foreign node; on the real M28 task-08 recording it now reports `ssr-entry PASS, hydration-adopts-markup PASS, no-duplicate-stylesheet PASS, hydration-interactive UNVERIFIABLE` (was FAIL). No `hydrate.ts` change was needed.
- **C (partial):** `streetui-components` and `streetui-reactivity` updated for thunk-vs-signal text and `derived`; additionally the reactivity example used `signal.map(...)`, which does not exist in the codebase, and was corrected to `derived(() => ...)` (a documentation defect, not just agent error).

## Remaining work

1. **C:** finish evidence-backed edits for SSR/hydration (`serializeState`/`readState`/adopt), testing (helpers + runner), async data (`resource().reload()`, SSR seeding), forms (error-state patterns), routing (history/back). Run `node scripts/sync-skills.mjs` and `node scripts/ai-skills-verify.mjs`.
2. **D:** add `vitest@2.1.4` + `vitest.config.ts` (happy-dom) to the frozen template, link root tooling into reconstructed projects, add the `test-runner` runtime check for task 09, and tests for pass/fail/missing-runner/missing-browser.
3. **E:** add a count audit that recomputes M28 totals from machine output (it must fail on 325), then correct `M28-MULTI-AGENT-BENCHMARK-REPORT.md` §8 to 394 with an erratum note.
4. **F:** full regression (packages dsl/renderer/state/streetui, skills verify, docs verify, browser tests on Chromium/Firefox/WebKit, ai-eval suite, M28 replay totals unchanged: 79/90, 84/90, 38–41/45).
5. Write `M29-AI-DEVELOPMENT-QUALITY-REPORT.md` (nine requested sections) and open the PR from `m29-ai-development-quality`.

## Risks / edge cases

- The hydrated-marker test could still be confounded by surplus-element removal of the state `<script>`; the test must read state before hydration, as real apps do.
- Linking all root tooling into reconstructed projects increases node_modules size; limit to the packages vitest/happy-dom actually resolve (or link all missing entries, documented).
- A DSL throw could break existing eval recordings that pass functions; the recorded replay must confirm only previously-wrong cases change.
- Skills edits can accidentally contradict each other; `ai-skills-verify` plus a cross-skill consistency read is required.
- Counts can drift again; the audit must read machine output, never the prose.

## Validation

- New failing-then-passing tests for the function-text throw and hydration invariants.
- Task 09 runtime check executes vitest on a reconstructed project and distinguishes pass/fail/missing-runner/missing-browser.
- The M28 count audit fails on 325 and passes after the erratum to 394.
- M28 replay totals unchanged after framework edits (79/90, 84/90, 38–41/45).
- Full suite green; browser tests green on all three engines or explicitly BLOCKED.
- `git diff` shows no changes to `scorer.mjs`, `scorer-v2.mjs`, tasks, frozen template beyond the runner addition, or historical recordings/reports except the erratum.

## Out of scope

- Promoting `m22-2` to production scoring.
- New live agent benchmark runs (M29 is correction work; the next live benchmark is a separate milestone).
- Changing the ten task definitions or the m22-1/m22-2 scoring semantics.
- Rewriting historical evidence or per-run results.
