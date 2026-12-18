# M31.1 — Recurring DSL & API Misuse Audit: Plan

**Milestone:** M31.1 (audit-only)
**Branch:** `m31-1-dsl-api-misuse-audit` from `m30-evidence-integrity` baseline
**Deliverable:** `docs/reports/m31-1-dsl-api-misuse-audit.md` (report; `docs/reports/` does not exist yet — create it)
**Nature:** investigation + evidence-backed report. No broad API changes, no refactors, no scorer `m22-1`/`m22-2` changes, no `m22-2` adoption, no milestone-history rewrite, no weakening of `BindableText` or correctness guards (the M29 function-value throw in `bindValue` must remain).

---

## Objective

Across the six recurring pattern areas, enumerate the compile-but-fail-at-runtime misuses that AI agents (and humans) hit against the public StreetUI API, trace each to its root cause, classify it, and deliver a reproducible audit report. The output feeds the next AI-eval milestone (skill/doc fixes), but M31.1 itself only audits.

**Areas (six):**
1. Reactive text — `BindableText` / `text()` / `derived()` / bare-function thunks
2. Routing — `createRouter`, `mountRouter`, `routerOutlet`, `isActive`, guards
3. Components / DSL builders — `component()`, `app()`, `page()`, `section()`, props/events
4. Resources / data — `resource()`, `mutation()`, `createClient()`, optimistic updates
5. Forms — `createForm()`, `field()`, validators, `errors`, async validation
6. SSR / hydration — `renderToString`, `renderStyles`, `head()`, `dom.head()`, hydrate

**Root-cause taxonomy (classify every finding):** `FRAMEWORK_BUG`, `PUBLIC_API_DESIGN`, `TYPE_SYSTEM_GAP`, `DOCUMENTATION_DEFECT`, `AI_SKILL_DEFECT`, `TEST_COVERAGE_GAP`, `AGENT_MISUSE`, `UNRESOLVED`.
**Severity:** P0 (silent wrong output) > P1 (runtime crash at mount) > P2 (fails under conditions) > P3 (cosmetic/edge).

## Verified context (raw evidence inspected)

- **Bare thunk** `section.text(() => String(count.get()))` previously rendered the function source because `bindValue` only checked `isSignal`; the M29 guard now **throws** (`packages/dsl/src/builders.ts:106-113`). `isSignal` (`builders.ts:84-91`) requires both `get` and `subscribe`. The throw message points to `derived(() => ...)`. Remaining question for the audit: does `Bindable<T>` / `BindableText` type still accept a function (TYPE_SYSTEM_GAP) or did the agent bypass types (AGENT_MISUSE)?
- **`router.isActive(...).map is not a function`** — `isActive` returns `ReadonlySignal<boolean>` (`packages/router/src/router.ts:53,118`); the M28/M30 skills-baseline tasks 04/05/06 crash at mount (documented in `M30-EVALUATION-INTEGRITY-REPORT.md:56` as intended M29 effect). Verify whether the routing skill/doc ever shows `.map` on `isActive`.
- **`form.errors.get(...).name?.join is not a function`** — `errors` is `ReadonlySignal<Partial<Record<keyof T, string>>>` (`packages/forms/src/form.ts:124`); the value per field is a **string**, not an array. Check `.kilo/skills/streetui-forms/SKILL.md` and `packages/forms` docs for any errors-as-arrays teaching.
- **`directoryText` TDZ** — `ReferenceError: can't access lexical declaration 'directoryText' before initialization` in `benchmarks/results/ai-eval/m27/runtime-skills-r1/firefox/runtime-task-07.json` (and the skills-baseline task-07 app source in the M26/M27 recordings): the agent `directoryText.set(...)` inside an effect before `const directoryText = signal('')`; compiled but failed at runtime. Classify (AGENT_MISUSE vs TEST_COVERAGE_GAP in the eval template, which had no strict TS gate on task-07).
- **`dom.head is not a function` (SSR)** — renderer calls `dom.head()` (`packages/renderer/src/head.ts:232`, `styles.ts:97,166`); on the server `dom.head()` returns `null` and `renderHead`/`installClientStyles` are the supported paths. Reproduce the agent's SSR code that touched `dom.head` as a value; classify (DOCUMENTATION_DEFECT / AI_SKILL_DEFECT in `.kilo/skills/streetui-ssr-hydration/SKILL.md` vs AGENT_MISUSE).
- **Reuse assets:** `scripts/ai-eval/runtime-verify.mjs` (cross-engine runtime checks, M30), M28 recordings `benchmarks/results/ai-eval/m28/recordings/*.json`, M30 runtime results `benchmarks/results/ai-eval/m30/runtime-{skills,no-skills}-baseline/<engine>/runtime-task-*.json`, and `.kilo/skills/*/SKILL.md` (M30-fixed). Recordings are gitignored — reproduction must be local and documented as such (same policy as M30 D6).
- **Current branch** `m30-evidence-integrity`, HEAD `f2984dc5`; only pre-existing unrelated uncommitted edits are vitest `results.json` files under `node_modules/.vite/` (leave untouched).

## Decisions

- **D1:** Audit-only. No source/API changes except *if* a fixture must pin current behavior (a tiny non-public test fixture), and no change to the M29 throw or any guard. All fixes are recommendations in the report, to be done in a follow-up milestone.
- **D2:** Reproduction strategy = small standalone fixtures in `scripts/ai-eval/m31-fixtures/` (plain TS apps using the public API), driven through existing `runtime-verify.mjs`-style checks (compile → build → mount → assert runtime error). Prefer re-running over inherited M28/M30 recordings first; only add new fixtures where a defect is not already captured by a recording.
- **D3:** Classification is evidence-based: every finding cites the exact runtime error text (from recording or fixture output), the implicated source lines, and whether the pattern is prevented at type-check, runtime-guard, or neither.
- **D4:** The report includes the required summary table: finding | area | repro evidence (recording/file/error) | root-cause class | severity | current status (fixed-by-M29 / open / needs-follow-up).
- **D5:** No live-agent runs; no new proficiency claims. This is a static + runtime investigation over existing evidence.
- **D6:** Keep `docs/reports/` new; do not touch historical reports/recordings/scorer/tasks/template (frozen eval assets stay byte-identical).

## Task list for the implementation agent

### A. Baseline & scaffolding
1. Create branch `m31-1-dsl-api-misuse-audit` from `m30-evidence-integrity`. Confirm ai-eval suite baseline (`node --test scripts/ai-eval/*.test.mjs`) is green before investigation.
2. Create `docs/reports/` and `scripts/ai-eval/m31-fixtures/` (fixtures local-only unless small + valuable to commit).
3. Inventory defect seeds: scan M26/M27/M28/M30 recordings and `runtime-task-*.json` pageErrors for the known messages (`is not a function`, `can't access lexical declaration`, `is not defined`, etc.) to confirm the full seed list for all six areas.

### B. Area 1 — Reactive text / BindableText / derived() / bare functions
4. Map `BindableText`/`Bindable<T>` types, `text()`, `heading()`, `button().label()`, `list`, `when` (`packages/dsl/src/builders.ts`). Verify whether a function value type-checks (TS compile of `section.text(() => ...)` with and without `as any`).
5. Confirm the M29 throw fires with the documented message; verify the docs/skills (`.kilo/skills/streetui-reactivity/SKILL.md`, `streetui-components/SKILL.md`) teach `derived()` for computed text and never show bare thunks.
6. Classify: framework guard now correct (P1→fixed); residual gap is type-level acceptance of thunks (TYPE_SYSTEM_GAP) or skill/docs omission.

### C. Area 2 — Routing
7. Reproduce `router.isActive(...).map is not a function` from the skills-baseline recording (tasks 04/05/06) via `runtime-verify.mjs` on one engine; capture the exact error.
8. Inspect `router.ts`, `mount-router.ts` (options shape, `routerOutlet(scope, id?)`), and `streetui-routing/SKILL.md` for any misuse of `isActive`/`navigate`/guards; classify (AI_SKILL_DEFECT vs DOCUMENTATION_DEFECT vs PUBLIC_API_DESIGN for signal-vs-array confusion).

### D. Area 3 — Components / DSL
9. Inspect `component()`/builder DSL and `mountGraph` (`packages/renderer/src/mount.ts` — appends without clearing container: check the M30 hydration negative-control lesson and whether any recorded app relied on it).
10. Check props/events patterns (`on: { click }` vs `onClick`), `applyA11yProps`, list/item, `when`/`else`. Reproduce any recorded compile-then-fail component usage; classify.

### E. Area 4 — Resources / data
11. Reproduce the `directoryText` TDZ case (task-07 recordings, M27/M28 skills baseline) and any `resource()`/`mutation()` misuse in recordings (e.g., `refetch()` vs `reload()`, `mutation` cancellation contract). Confirm eval-template gap: task-07 build passed despite the TDZ (TEST_COVERAGE_GAP in template vs AGENT_MISUSE).
12. Check `streetui-data/SKILL.md` and `docs/toolchain/http-integration.md` for mis-teaching of `resource`/`mutation`/client APIs.

### F. Area 5 — Forms
13. Reproduce `form.errors.get().name?.join is not a function` from the M28/M30 recordings if present; otherwise build a fixture using `form.errors.get().field.join(...)` to demonstrate the string-vs-array shape.
14. Inspect `form.ts` (errors/touched/dirty shapes, `field()` API, async validation) and `streetui-forms/SKILL.md`; classify whether the skill teaches errors as arrays (AI_SKILL_DEFECT) and whether the types guide correctly (TYPE_SYSTEM_GAP if `.join` type-checks on a string — it should not).

### G. Area 6 — SSR / hydration
15. Reproduce `dom.head is not a function` in an SSR path (fixture calling `dom.head` directly in `renderToString`/server route); confirm the supported paths (`renderHead`, `renderStyles`/`installClientStyles`, `adoptServerStyles`) are what skills/docs teach (`streetui-ssr-hydration/SKILL.md`).
16. Re-verify hydration adoption isn't implicated (M30 already covers descendant identity; only note if a recorded SSR misuse overlaps).

### H. Report & closure
17. Write `docs/reports/m31-1-dsl-api-misuse-audit.md`: scope, method, the six-area findings (each: evidence, root-cause class, severity, status), the required summary table, recommendation list for a follow-up milestone (skill/doc/type/test fixes — NOT implemented here), reproducibility steps (commands + fixtures + recording paths), limitations (offline, no live agents, recordings gitignored → local-only replay), and the explicit statement that no guards were weakened and no scorer/history changed.
18. Run regression verification: `node --test scripts/ai-eval/*.test.mjs`, `./node_modules/.bin/tsc --noEmit -p tsconfig.json` (cli), dsl/renderer/forms/router/state/streetui suites, `ai-skills-verify`, `docs-verify`; confirm frozen files byte-identical via `git diff` (scorer/tasks/template untouched). Commit, push, open PR (base `m30-evidence-integrity`).

## Risks / edge cases

- Recordings are gitignored: replay/fixtures are local evidence; the report must say so and give reproducible commands, not claim committed artifacts.
- The M29 throw changes what "reproduce" means for area 1/routing: pre-M29 recordings show silent wrong output; current runtime shows the throw. Both generations must be labeled (pre-M29 silent / post-M29 throw), never conflated.
- `form.errors` per-field value is a string: a `.join` reproduction should fail at type-check if types are honest — if it compiles, that is itself a TYPE_SYSTEM_GAP finding to record.
- `directoryText` TDZ compiled cleanly in the eval template: whether the template should gate stricter is a recommendation, not a change in M31.1.
- Do not run live agents; offline. Do not modify frozen eval assets or historical reports.

## Validation

- Report exists at `docs/reports/m31-1-dsl-api-misuse-audit.md` with all six areas covered, every finding carrying an evidence citation and a class/severity, and the summary table present.
- Every known defect seed is either reproduced (fixture or recording error text quoted) or explicitly marked `UNRESOLVED` with the reason.
- `git diff` against `m30-evidence-integrity` shows only the new report (and any committed small fixtures); no scorer/task/template/history/guard changes.
- Full ai-eval + affected package suites green; `ai-skills-verify` and `docs-verify` clean.

## Out of scope

- Implementing fixes (skill/doc/type/test corrections are recommendations for the next milestone).
- Broad API changes/refactors; changing `BindableText`, `bindValue`, or any runtime guard; weakening M29.
- New live-agent runs; scorer `m22-1`/`m22-2` changes; `m22-2` adoption; modifying historical recordings/reports/branches.
