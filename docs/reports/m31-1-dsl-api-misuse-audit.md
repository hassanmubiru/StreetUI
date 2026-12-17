# M31.1 — Recurring DSL & API Misuse Audit

**Milestone:** M31.1 (audit-only; no API/guard changes)
**Branch:** `m31-1-dsl-api-misuse-audit` (from `m30-evidence-integrity`, HEAD `f2984dc5`)
**Method:** static inspection + node-executable reproduction against rebuilt workspace dists + replay of recorded M26–M30 evidence. No live-agent runs (environment offline; see Limitations).
**Reproduction fixtures:** `scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs` (11/11 pass, `node --test`).

---

## 1. Scope and method

Six pattern areas were audited for "compiles but fails at runtime" misuse, using three evidence sources:

1. **Recorded agent evidence** — page errors and sources from `benchmarks/results/ai-eval/m26-*`, `m27/runtime-skills-r1/`, `m28/recordings/m28-codex-{skills,no-skills}-*`, and `m30/runtime-{skills,no-skills}-baseline/` (all three engines). Recordings are gitignored; all replay/citation work is local and documented as such (M30 D6 policy).
2. **Framework sources** — the implicated implementation, public types, and test coverage, cited by file:line.
3. **Executable reproduction** — `scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs`, run with `node --test` against freshly rebuilt package dists (dist/ is gitignored; the rebuild touched no tracked files). Every node-reproducible defect is pinned there.

Root-cause classes: `FRAMEWORK_BUG`, `PUBLIC_API_DESIGN`, `TYPE_SYSTEM_GAP`, `DOCUMENTATION_DEFECT`, `AI_SKILL_DEFECT`, `TEST_COVERAGE_GAP`, `AGENT_MISUSE`, `UNRESOLVED`. Severity: P0 = silent wrong output or wrong teaching that systematically produces broken apps; P1 = runtime crash at mount/build time; P2 = fails under specific conditions or gates; P3 = cosmetic/minor.

**Area/task map** (from `scripts/ai-eval/tasks/`): 03/10 reactive text · 05 routing · 02 components/DSL · 04 styling/tokens · 07 data · 06 forms · 08 SSR/hydration.

## 2. Cross-cutting systemic findings

### X1 — The agents' success gate cannot catch type-caught misuse (`TEST_COVERAGE_GAP`, P0, open)

Every eval task prompt ends with **"When done, ensure npm run build succeeds"** (`scripts/ai-eval/harness.mjs:245`). The template's `build` script is `streetui build` (`scripts/ai-eval/templates/streetui-eval-template/package.json`), which is transform-only (TS→JS; no `tsc`). Consequence, measured directly from the M28 skills-baseline recording (`m28-codex-skills-baseline-r1.json`):

| task | typecheckResult.exitCode | buildResult.exitCode | runtime outcome |
|---|---|---|---|
| 03 | 2 | 0 | PARTIAL (pre-M29: function source rendered) |
| 04 | 2 | 0 | FAIL (Object.keys crash) |
| 05 | 2 | 0 | FAIL (isActive.map) |
| 06 | 2 | 0 | FAIL (nameField.error()) |
| 10 | 2 | 0 | PARTIAL (pre-M29: function source rendered) |

Five of ten apps carried type errors that TypeScript rejects **by design** — and every one of them sailed through the gate the agent was told to optimize. This single gap amplified six of the findings below. `streetui build` being transform-only is documented toolchain behavior (AGENTS.md); the gap is the eval design, not the toolchain. **Recommendation (follow-up milestone, not here):** add `tsc --noEmit` to the template's build (or a `check` script) and gate prompts on it; alternatively teach `streetui build --typecheck` if that flag is added.

### X2 — The M30 skills-example validator never compiled the defective snippets (`TEST_COVERAGE_GAP`, P1, open)

`docs/ai-evidence/m30-skills-examples.json` totals: 76 examples, **21 standalone compiled**, 55 "contextual", 0 failed. Every skill defect found in this audit lives inside *contextual* fragments (they reference undefined variables like `isActive`, `data`, `isDark`), which the M30 validator skipped. That is why nine skill-teaching errors survived M30's 20+ defect sweep with a clean 0-fail report. **Recommendation:** a follow-up validator that wraps contextual fragments in a generated harness (declare plausible bindings) so they compile too.

## 3. Area findings

### Area 1 — Reactive text: `BindableText`, `derived()`, bare functions

**F1 — Bare-thunk `text()` silently rendered function source (pre-M29) (`FRAMEWORK_BUG`, was P0, FIXED in M29).**
Recorded usage (tasks 03/10, `m28-codex-skills-baseline-r1`): `section.text(() => String(count.get()))`. `bindValue` previously only checked `isSignal`, so a function fell through to `node.setProp('text', fn)` and the renderer stringified the function's source — silent wrong output, the worst failure mode. TypeScript always rejected it (`error TS2345: Argument of type '() => string' is not assignable to parameter of type 'BindableText'`), and `BindableText = TextValue | ReadonlySignal<TextValue>` (`packages/dsl/src/dsl-types.ts:19`) has no function member, so the type surface was never the problem. M29 added the runtime throw; current behavior verified in fixture F1: the builder call throws `... received a function, but expected a string, number, boolean or signal. Pass the signal directly (text(count)) or wrap computed text in derived(() => ...)` (`packages/dsl/src/builders.ts:106-113`). Post-M29 the failure is loud and actionable (P1 crash at builder time, by design). No residual type-system gap.

**F2 — `.map()` called on signals (`AI_SKILL_DEFECT` + `AGENT_MISUSE`, P1, open).**
Signals expose only `get/peek/subscribe` (`packages/state/src/signal.ts:21-23`); `.map` does not exist at runtime (fixture F2) and was removed as a documented API in M29/M30 (reactivity skill now uses `derived()`). Yet the skills still teach `.map` on signals in three places:
- `streetui-data/SKILL.md:27` — `.text(data.map(d => d?.name ?? ''))` (also :48 `loading.map(...)`, :77-78 `data.map(...)`),
- `streetui-routing/SKILL.md:89` — `class: cx(linkStyle, isActive.map(a => a ? activeStyle : null))` — this is the **exact pattern that crashed task-05** (`router.isActive('/', { exact: true }).map((active) => active ? 'active' : '')`, webkit error text from `m30/runtime-skills-baseline/webkit/runtime-task-05.json`),
- `streetui-styling/SKILL.md:59-60,90` — `isDark.map(...)`, `isActive.map(...)`.

The routing skill taught the crash. Agents that read it produced code that TypeScript rejects (`error TS2339: Property 'map' does not exist on type 'ReadonlySignal<boolean>'`, r1 task-05) and that throws `router.isActive(...).map is not a function` on all three engines (M28/M30 tasks 05; also r2 task-06 `signal.map is not a function` for the free-function form `signal.map(form.errors, ...)`). Correct form: `derived(() => active.get() ? 'active' : '')`.

### Area 2 — Routing

**F5 — Method-style `page.routerOutlet()` vs the standalone function (`AGENT_MISUSE`, P2, open).**
r1 task-05's `main.ts` calls `page.routerOutlet()` inside the mount shell; the real API is the standalone `routerOutlet(scope, id?)` from the router package (`packages/router/src/mount-router.ts:50`, re-exported via `streetui`). The routing skill documents the standalone form correctly (fixed in M30). The error never surfaced at runtime because `isActive(...).map` (F2) crashed first, line 12 vs line 18. TypeScript rejects the method form.

No other routing defect found: `createRouter`/`mountRouter` options (`container`, optional `shell`, `outletId`, `renderer`) match skill and usage; r1-05's `mountRouter(router, { container, renderer, shell })` shape is correct.

### Area 3 — Components / DSL

**F6 — `s.div({...})` taught, but `SectionBuilder` has no `div` (`AI_SKILL_DEFECT`, P1, open).**
`streetui-styling/SKILL.md:89,117` show `s.div({ class: cx(...) })`. The DSL container surface is `section()`, not `div()` (fixture F8; `packages/dsl/src/builders.ts:577`). Any app copying the skill fails at runtime with `section.div is not a function` and at typecheck with TS2339. No recording reaches this error (task-04 crashed earlier, F3), but the teaching is a guaranteed future failure.

**F7 — `theme.token('color.primary')` taught, but `ThemeTokens` has no `.token()` method (`AI_SKILL_DEFECT`, P1, open).**
`streetui-styling/SKILL.md:77` says `theme.token('color.primary')`; the real surface is `{ ref, css, id }` (`packages/core/src/styling/tokens.ts:67-74`), used as `theme.ref.color.primary`. The same skill's own example builds `theme` from `createThemeTokens({ light: {...} })` and then references a nonexistent accessor — the example could never run.

**F8 — `page.form(form, ...)` — form object passed as the key (`AGENT_MISUSE`, P3, open).**
r2 task-06 passes the `createForm` result where a string key is expected (`page.form(key: string, builder, options)`, `packages/dsl/src/builders.ts:691`); TS rejects it (`error TS2345: Argument of type 'Form<...>'...`, r2 recording). The r1 form of the same task (`page.form('contact', (form) => ...)`) is correct.

**Area-3 baseline:** no other component/DSL misuse found in recordings. Tasks 01/02/09 produced no page errors in any M30 runtime baseline. The `mountGraph` "appends without clearing" behavior was already adjudicated in M30 (hydration adoption requires preserving server DOM; negative control proves replacement is detected) and is not re-litigated here.

### Area 4 — Resources / data

**F9 — The data skill teaches a nonexistent, non-callable resource shape (`AI_SKILL_DEFECT`, P0, open).**
`streetui-data/SKILL.md:26` — "`resource()` state is: `{ data, loading, error, reload }` — all are signals"; :47/:69/:183 — `const { data, loading, error, reload } = usersResource();` and :75 `reload()`. The real `Resource<T>` is an **object, not callable**, with `{ status, data, error, loading, isRefetching, refetch(), dispose() }` (`packages/state/src/resource.ts:99-113`) — there is **no `reload`** (fixture F10). Every line of the skill's resource examples fails: calling the resource object throws `usersResource is not a function`, destructuring a nonexistent property yields `undefined`, and `reload()` throws. This teaching defect plausibly contributed to the recorded task-07 failures (M28 recordings show `07-loading-error`, `07-reload`, `07-ssr-seed` gaps — cited by the data skill itself at :177).

**F4 — `directoryText` TDZ: effect-before-declaration (`AGENT_MISUSE` amplified by framework immediacy, `TEST_COVERAGE_GAP`, P1, open).**
M26/M27 skills-r1 task-07 (all three engines): `ReferenceError: can't access lexical declaration 'directoryText' before initialization`. The recorded app registers `effect(() => { ... directoryText.set(...) })` inside `app.page(...)` and declares `const directoryText = signal('')` **after** the page block. StreetUI effects run synchronously on registration (`packages/state/src/signal.ts:245-248`, `this._run()` in the `Effect` constructor), so the callback executes mid-module while the const is still in TDZ. TypeScript cannot see the hazard (the reference is inside a closure — `typecheckResult.exitCode: 0` in the recording), and nothing else gates it, so the app built, deployed, and crashed at mount. The framework behavior is JS-standard for eager effects; the root cause is declaration order. **Recommendation:** the reactivity skill should carry an explicit "declare signals before the `app.page` block that references them" rule with a counter-example; nothing to fix in the framework.

**F10 — Frozen task-07 prompt teaches `reload()` (`DOCUMENTATION_DEFECT`, P2, open — eval asset, frozen).**
`scripts/ai-eval/tasks/07-data-fetching.md` requires "Reload button using `reload()`" and scores "`resource().reload()` called on button click". The public API is `refetch()`. Agents are graded against a criteria string naming a method that does not exist; the recorded agents used `refetch()` and could be scored down for it. Task files are frozen for M31.1; **recommendation** a `streetui-task-set/v3` revision corrects the prompt/criteria.

### Area 5 — Forms

**F11 — Field state called as methods (`AGENT_MISUSE`, P1, open).**
r1 task-06 (all three engines): `nameField.error is not a function`. WebKit's error text is exact: `'nameField.error' is an instance of DerivedSignal` (`m30/runtime-skills-baseline/webkit/runtime-task-06.json`). The agent wrote React-flavored accessors: `nameField.error()`, `emailField.pending()`, `contactForm.status()`, `contactForm.submitting()`. The real surface is signal properties: `field.error` is `DerivedSignal<string | undefined>` (`packages/forms/src/form.ts:154`) — read with `.get()` or bind directly. TypeScript rejected every call (`error TS2349: This expression is not callable. Type 'ReadonlySignal<string | undefined>' has no call signatures.`, r1 recording). The forms skill teaches the correct form (`f.error.get()`, `f.pending.get()`, :125), so this is agent-side pattern transfer, not a teaching defect. Fixture F5 pins it.

**F12 — `form.errors.get().name?.join(' ')` — per-field errors are strings (`AGENT_MISUSE`, P1, open).**
M27 skills-r1 task-06 (all three engines): `form.errors.get().name?.join is not a function`. `errors` is `ReadonlySignal<Partial<Record<keyof T, string>>>` (`packages/forms/src/form.ts:124`) — one **string** per field, not an array. `?.join` only throws when the value is a populated string (a validation error existed), which is why it fired in the browser and not in a quick check. The forms skill teaches `form.errors.get().name ?? ''` (:78), correct. Fixture F6 pins the behavior (after a failed `submit()`, `errors.get().name` is a string).

### Area 6 — SSR / hydration

**F13 — `adoptServerStyles(Element)` and friends (`AGENT_MISUSE`, P1, open; framework message could be kinder).**
r2 task-08 `main.ts` (all three engines): `adoptServerStyles(container)` — one Element where the signature is `adoptServerStyles(dom: DOMAdapter, root: Element | null, options?)` (`packages/renderer/src/styles.ts:75-79`). At runtime `findStyleBlock` calls `dom.head()` on the Element → **`dom.head is not a function`** (`m28-codex-skills-repeats-r2`, task 08). The same file also called `readState()` with no arguments (requires `(dom, root)`, `packages/renderer/src/dehydrate.ts:62-66`; fixture F9) and passed a third options argument to `renderer.hydrate(compiled, container)` (declared arity 2 — a TS-only error, silently ignored in JS; fixture F11). TypeScript caught all three (`error TS2554: Expected 2-3 arguments`, r2 recording). The SSR skill's client example is correct (`readState(domAdapter, container)`, `hydrate(compiled, container)`, `adoptServerStyles(dom, el)`), so this is agent misuse — but the runtime error names an internal field, not the mistake. **Recommendation:** a cheap parameter guard in `adoptServerStyles`/`readState` ("first argument must be a DOM adapter") would turn a cryptic crash into an actionable message; flagged for a follow-up, not changed here.

**Area-6 baseline:** r1 task-08 used exactly the skill-taught APIs (`readState(domAdapter, container)`, `renderer.hydrate(compiled, container)`) and produced **zero page errors** in any engine — proof the documented path is sufficient. Its PARTIAL verdict in M28/M30 came from unmet task criteria (no `serializeState` island), not from a crash.

## 4. Summary table

| # | Area | Finding (short) | Evidence | Class | Severity | Status |
|---|---|---|---|---|---|---|
| X1 | all | Prompt gate `npm run build` = transform-only; type errors never blocked | `harness.mjs:245`; r1 tc-exit 2 vs build-exit 0 (tasks 03/04/05/06/10) | TEST_COVERAGE_GAP | P0 | open — follow-up |
| X2 | all | M30 example validator skipped 55/76 contextual snippets | `m30-skills-examples.json` totals | TEST_COVERAGE_GAP | P1 | open — follow-up |
| F1 | 1 | Bare-thunk text rendered function source pre-M29 | r1 tasks 03/10 TS2345; fixture F1 | FRAMEWORK_BUG | P0→P1 | **fixed M29** (throw, `builders.ts:106-113`) |
| F2 | 1/2/3/4 | `.map` on signals taught by skills + used by agents | task-05 engines ×3; skills data:27/48/77, routing:89, styling:59/90 | AI_SKILL_DEFECT + AGENT_MISUSE | P1 | open — skill fixes recommended |
| F3 | 4→1 | `createThemeTokens({color:…})` w/o `{light,dark}` → `Object.keys(undefined)` crash, no input validation | r1 task-04 TS2353 + engines ×3; fixture F3 | TYPE_SYSTEM_GAP (types OK) + framework robustness | P1 | open — guard recommended |
| F4 | 4 | effect-before-declaration TDZ (`directoryText`) | M26/M27 task-07 engines ×3; fixture F4 | AGENT_MISUSE + TEST_COVERAGE_GAP | P1 | open — skill rule recommended |
| F5 | 2 | `page.routerOutlet()` vs standalone `routerOutlet(scope)` | r1 task-05 main.ts:18 | AGENT_MISUSE | P2 | open (skill correct) |
| F6 | 3 | `s.div()` taught; no `div` on SectionBuilder | styling skill :89,:117; fixture F8 | AI_SKILL_DEFECT | P1 | open — skill fix recommended |
| F7 | 3 | `theme.token('…')` taught; real surface `{ref, css, id}` | styling skill :77 vs `tokens.ts:67-74` | AI_SKILL_DEFECT | P1 | open — skill fix recommended |
| F8 | 3 | `page.form(form, …)` — form object as key | r2 task-06 TS2345 | AGENT_MISUSE | P3 | open (types reject) |
| F9 | 4 | data skill: `{data,loading,error,reload} = usersResource()` — not callable, no `reload` | data skill :26,:47,:69,:75,:183 vs `resource.ts:99-113`; fixture F10 | AI_SKILL_DEFECT | P0 | open — skill fix recommended |
| F10 | 4 | frozen task-07 prompt/criteria name nonexistent `reload()` | `tasks/07-data-fetching.md` | DOCUMENTATION_DEFECT | P2 | open — task-set v3 recommended |
| F11 | 5 | `field.error()` / `status()` / `submitting()` called as methods | r1 task-06 engines ×3; fixture F5 | AGENT_MISUSE | P1 | open (skill correct) |
| F12 | 5 | `errors.get().name?.join(...)` — per-field error is a string | M27 task-06 engines ×3; fixture F6 | AGENT_MISUSE | P1 | open (skill correct) |
| F13 | 6 | `adoptServerStyles(Element)` / `readState()` / extra `hydrate` arg | r2 task-08 engines ×3; fixtures F7/F9/F11 | AGENT_MISUSE | P1 | open — guard recommended |

Not reused as findings (checked, clean): `mountGraph` container adoption (M30 adjudicated), tasks 01/02/09 runtime behavior, routing options surface, forms `bind` two-way API (correct as used by r1-06), `asyncBoundary` (correct as used by r1-07).

## 5. Reproducibility

```bash
# Reproduction fixtures (no browser needed; ~0.3s)
node --test scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs

# Recorded evidence (gitignored; local checkout required)
# page errors, per engine:
#   benchmarks/results/ai-eval/m30/runtime-skills-baseline/<engine>/runtime-task-0{4,5,6}.json
#   benchmarks/results/ai-eval/m27/runtime-skills-r1/<engine>/runtime-task-0{6,7}.json
#   benchmarks/results/ai-eval/m28/runtime/m28-codex-skills-{baseline-r1,repeats-r2}/<engine>/runtime-task-*.json
# agent sources + tsc/build results:
#   benchmarks/results/ai-eval/m28/recordings/m28-codex-skills-{baseline-r1,repeats-r2}.json
#   benchmarks/results/ai-eval/m26-codex-skills-r1-recording.json
```

Fixture prerequisites: package `dist/` builds current with source (`cd packages/<p> && ../../node_modules/.bin/tsup`); dist/ is gitignored, so the rebuild left the working tree clean.

## 6. Limitations

- **No live-agent runs** (environment offline; claude quota-exhausted, copilot no credits, codex network-timeout). All agent behavior cited is from M26–M30 recordings — consistent with M30's qualification, and no proficiency claims are made or implied here.
- **Recordings are gitignored**: agent-source citations are reproducible only on a checkout that has them. The committed fixtures reproduce the framework side of every node-runnable defect without the recordings.
- **Fixtures pin current behavior** (including intentionally loud throws and unguarded crashes); they are evidence, not desired-behavior regression tests.
- `web testing`/browser-level reproduction was not re-run; the three-engine page errors are quoted from M27/M28/M30 runtime evidence rather than re-executed (M30's re-execution is the standing cross-engine record).

## 7. Constraints honored

- No framework source, guard, `BindableText`, or `bindValue` behavior was changed; the M29 throw remains exactly as shipped.
- No changes to `scorer.mjs` (m22-1) or `scorer-v2.mjs` (m22-2), frozen tasks, template, historical reports, or branches; no milestone-history rewrite.
- All fixes are **recommendations** (Section 4 status column), out of scope for this audit-only milestone.
- New files: this report and `scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs` (plus rebuilt, gitignored dist artifacts).
