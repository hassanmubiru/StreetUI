# M16 — Framework Completion

## Goal

Audit every StreetUI subsystem against its real implementation and tests, record an
accurate capability verdict for each, and close the highest-value P0 gaps without
breaking architecture or public API.

The audit is **done** (evidence below). This plan carries it into the repo and then
implements the agreed P0 batch.

## Decisions (confirmed with the user)

| # | Decision | Resolution |
|---|----------|------------|
| 1 | P0 scope | **Additive corrections only.** No new node types, no renderer node-switch surgery, no breaking API changes. |
| 2 | Deliverable location | Plan file now; implementation agent creates `docs/roadmap/m16-framework-completion.md` as task 1. |
| 3 | P1+ scope | Recorded, not implemented. Deferred to a later milestone. |
| 4 | GitHub Actions | Out of scope. Billing lock stands; never relabel BLOCKED as passing. |
| 5 | Git | No push, tag, publish, or destructive operations. |

## Verified current state

- Worktree `/home/error51/Downloads/StreetUI/.kilo/worktrees/neon-newspaper`, branch
  `m15-14-source-changes`, HEAD `558ecbf7`, `origin/main` `d57d2161` (identical trees;
  HEAD is an ancestor).
- Version `3.3.1` across root + 19 packages + npm `latest`.
- Last green local run: 961 package tests + 343 example tests (≈1304), zero
  `TODO`/`FIXME`/stub markers in `packages/*/src`.
- `pnpm` not on PATH; use `corepack pnpm@9.15.4` or `/tmp/kilo/bin/pnpm` shim for turbo.

## Audit verdicts (evidence: `packages/*/src` + tests)

| Subsystem | Verdict | Evidence |
|---|---|---|
| Reactivity (`state`) | COMPLETE | `signal/derived/effect/batch/store/resource/mutation/client/auth`; 85 tests |
| Components | COMPLETE | `dsl/src/component.ts`; `renderer/component.test.ts`, `component-memory.test.ts`; `testing/component.ts` |
| Slots / children | PARTIAL | `ctx.renderChildren` only; `slot`/`fragment` reserved in `core/src/node.ts:24-25`, never created |
| Overlays | COMPLETE | `dialog/popover/tooltip/dropdown/toast` + `portal`; `overlay.test.ts` (12), `portal.test.ts` (6) |
| Transitions | COMPLETE | `dsl/src/transition.ts`, `renderer/transition.ts` (359 ln); `transition.test.ts` (8) |
| Head / metadata | COMPLETE | `dsl/src/head.ts`, `renderer/head.ts` (320 ln), `renderHead` on `streetui/server`; `head.test.ts` (9) |
| Error boundaries | PARTIAL | `builders.ts:587` guards sync build throws + error sources only; nothing traps event handlers or signal updates |
| Router | PARTIAL | `RouterOptions = {routes, history?, notFound?}`; no guards, redirects, nested, meta, lazy |
| Forms | PARTIAL | `FormValues = Record<string,string>` (`form.ts:24`); 5 sync validators; no async/arrays/booleans/enums |
| Form controls | **GAP** | only `<input>` with 7 text-ish types; no `textarea`/`select`/`checkbox`/`radio`/`label()`; `name` never set |
| Resources | PARTIAL | abort + supersede + `initialData`; no retry/backoff (hand-rolled in `examples/streetui-dashboard/src/http-patterns.ts`) |
| Accessibility | COMPLETE | `dom/focus.ts`, `live-region.ts`, `core/a11y-ids.ts`, `rovingMenu`, 2 axe harnesses |
| i18n / context / events / scheduler | COMPLETE | small, fully tested, no stubs |
| Compiler / graph | PARTIAL | validator checks only heading/image/link; transform only level/inputType/external + render keys |
| SSR / hydration | COMPLETE | `dehydrate.ts`, `hydrate.ts` (404 ln), static SSR plan, hydration diagnostics |
| DevTools | PARTIAL | 10 headless inspectors + `view.ts`/`interactive.ts` string builders; no mounted panel (honestly stated in `view.ts` header) |
| CLI / toolchain | COMPLETE | 7 commands, 10 templates |
| Playground control API | COMPLETE | 24 endpoints incl. browser automation |
| Docs | **BROKEN** | `docs/framework-capability-audit.md` (370 ln, dated 2026-09-27) says Components/Overlays/Portals/Transitions/Head MISSING; `docs/component-model-audit.md:22` says "no component primitive in use anywhere"; `docs/interaction-platform-audit.md` self-contradicts (says overlay transitions COMPLETE at §10, all transitions MISSING at §64-71) |
| Examples | PARTIAL | `examples/streetui-performance-app/src/views.ts:131-139` hand-rolls a modal with `when` instead of `dialog()` |

## Task 1 — Materialize the audit in-repo (docs only)

Create `docs/roadmap/m16-framework-completion.md` containing the verdict table above,
with file/test evidence per row and an explicit P0/P1/P2/P3 ordering.

Then neutralize the three stale documents **without deleting history**:

- Add a banner at the top of each (`docs/framework-capability-audit.md`,
  `docs/component-model-audit.md`, `docs/interaction-platform-audit.md`) stating it is
  superseded, dated, and pointing at `docs/roadmap/m16-framework-completion.md`. Do not
  rewrite their bodies — they are historical records.
- Add the new doc to the `docs/README.md` index.
- Do **not** touch `docs/ROADMAP.md` "Completed" until tasks 2-5 land.

## Task 2 — `input()` attribute passthrough (GAP → COMPLETE)

`InputOptionsBase` (`packages/dsl/src/dsl-types.ts:85-92`) exposes only
`type/placeholder/disabled/onChange`. `name` is in `SKIP_PROP_KEYS`
(`packages/renderer/src/mount.ts:45-48`) but **no builder ever writes it**, so inputs
never participate in native `FormData`, browser autofill, or password managers.

Additive changes:

1. `InputOptionsBase`: add `name?: string`, `required?: boolean`,
   `autoComplete?: string`, `min?: string | number`, `max?: string | number`,
   `step?: string | number`, `inputMode?: 'none'|'text'|'decimal'|'numeric'|'tel'|'url'|'email'|'search'`.
   All optional; none may change an existing signature.
2. `builders.ts` `input()`: write `name`/`required`/`autocomplete`/`min`/`max`/`step`/
   `inputmode` into `props` before `createNode`. `name` maps to `name`; `inputMode`
   maps to `inputmode` (lowercase attr); `autoComplete` → `autocomplete`.
3. `mount.ts`: remove `'name'` from `SKIP_PROP_KEYS` **only after** confirming no other
   node type writes a `name` prop. `graph.ts:31` sets `name` on the root *application*
   node's props, but that node returns early at `mount.ts:84` and never calls
   `applyNodeProps`; `renderToString` likewise mounts the application root onto a
   synthetic container (`ssr.ts:67-72`), so the value is never serialized. Confirm with
   `graph.test.ts:128` plus a full renderer run.
   `required`/`min`/`max`/`step`/`autocomplete`/`inputmode` need no renderer change —
   `applyProp` already handles them, and `required` is in `BOOLEAN_ATTRS`
   (`attributes.ts:18-23`).
4. `hydrate.ts`: no change needed — input props are already in the server markup and
   `applyNodeProps` runs at mount; confirm with a hydration test.

**Confirmed defect (fix here, same code path).** `input()` accepts
`disabled?: Bindable<boolean>` (`dsl-types.ts:90`) and `builders.ts:335-338` writes it into
`props`, but:

- `applyNodeProps` skips it (`SKIP_PROP_KEYS`, `mount.ts:45-48`), and
- the input mount branch (`mount.ts:146-166`) never reads `disabled`,
  unlike the button branch (`mount.ts:249-250`).

So a disabled input renders **enabled** at first paint and in SSR; it only becomes
disabled when the bound signal subsequently changes (via `inputUpdate` →
`applyProp` → `BOOLEAN_ATTRS`). Add the same two-line branch the button path uses to the
input branch so static and initial `disabled` are applied on mount, SSR, and hydration.

Tests to add (`packages/renderer/src/`):

- `input({ name: 'email' })` → SSR HTML contains `name="email"`; `form.elements` /
  `new FormData(form)` includes the input (use happy-dom).
- `required: true` → `required` boolean attribute present on mount + in SSR.
- `min/max/step/inputmode/autocomplete` → attributes present.
- static `disabled: true` → attribute present at mount (regression for the bug above).
- hydration: server HTML with these attrs is adopted, not recreated, and the attrs survive.

`packages/cli/src/templates.gallery.test.ts` `FORBIDDEN_DSL_TOKENS` lists `'onInput:'`
and others — leave that list alone; `name:` is not in it and must stay allowed.

## Task 3 — `resource()` retry/backoff (PARTIAL → COMPLETE)

`resource()` (`packages/state/src/resource.ts`) has abort, supersede-by-run-id,
`initialData`/`initialError`, and `watch`. Retry lives only in the dashboard example.

Additive `ResourceOptions` fields:

- `retry?: { maxAttempts?: number; baseDelayMs?: number; maxDelayMs?: number;
  jitter?: boolean; retryOn?: (error: unknown) => boolean }`
- Semantics: retry only on thrown loader errors (never on a self-initiated
  `AbortError` — `isAbortError` at `resource.ts:87` already exists), attempt count
  starts at 1, exponential backoff `baseDelayMs * 2^(attempt-1)`, capped at
  `maxDelayMs`, optional full jitter. A new `refetch()` or a `watch` change while a
  backoff timer is pending must cancel the timer and supersede by `runId` (the existing
  monotonic guard). `dispose()` must clear pending timers.
- Status stays `'loading'` across retries; the final failure sets `'error'` once.
- Expose nothing new on the `Resource` interface unless needed for testability; prefer
  options-only so the public shape is unchanged.

Tests (`packages/state/src/resource.test.ts`):

- transient failure then success → `data` set, `error` cleared, loader called twice.
- exhausted attempts → `error` set once, `status === 'error'`, exact call count.
- `dispose()` mid-backoff → no further loader calls, no state writes.
- `refetch()` mid-backoff → timer cancelled, single newest request wins.
- `retryOn` returning false → no retry.
- no `retry` option → behaviour byte-identical to today (existing tests must pass unchanged).

Do **not** move `createReadRetryFetch` out of the dashboard example; it exercises
HTTP-level `Retry-After`, which is a different layer. Add one sentence to
`docs/data.md` distinguishing the two.

## Task 4 — Router `meta`, `redirect`, `beforeEnter` (PARTIAL → better PARTIAL)

`RouteDefinition` (`packages/router/src/types.ts`) is `{ path, builder }`. Add three
optional fields, all additive:

- `meta?: Readonly<Record<string, unknown>>` — surfaced on `RouteMatch` as
  `match.meta` (default `{}`) and on `RouteContext.meta`.
- `redirect?: string` — resolved **before** the builder runs; `navigate(redirect, { replace: true })`
  and skip building.
- `beforeEnter?: (ctx: RouteContext) => boolean | string | void` — returning `false`
  aborts the navigation (stay put); returning a string redirects there with
  `{ replace: true }`; `void`/`true` proceeds.

Implementation points:

- Guard evaluation belongs in `createRouter.resolve()`/`navigate()` **or** in
  `mountRouter.renderRoute()`. Prefer `mountRouter.renderRoute()` because `resolve()` is
  pure and sync and must stay usable headlessly; document that guards run on mount, not
  on `router.currentRoute` resolution.
- Redirect/guard loops: cap chained redirects (e.g. 10) and throw a clear diagnostic
  rather than hanging.
- Do **not** add nested routes or lazy loading in this task (P2).
- `RouteMatch` gains `meta`; `RouteContext` gains `meta` — additive optional-ish fields
  (provide defaults so existing builders are unaffected).

Tests (`packages/router/src/`): redirect replaces history; guard false keeps current
route; guard string redirects; loop cap throws; `meta` visible in ctx and match; existing
router/mount-router/hydration suites unchanged.

Update `packages/router/src/public-api.stability.test.ts` `ADDITIVE_VALUE_EXPORTS` only if
a new runtime value is exported (types need no entry).

## Task 5 — Documentation truth fixes

- `docs/ssr.md`: add a short `renderHead` / `head()` section — the doc currently never
  mentions it, while `streetui/server` exports it (`packages/streetui/src/server.ts:20`).
- `docs/forms.md`: document the new `input` attributes and state honestly that there is
  still no `textarea`/`select`/`checkbox`/`radio` builder (P1), so readers are not misled.
- `docs/components.md:42`: update the `input({...})` bullet to list the new options.
- `docs/data.md`: one sentence on `resource({ retry })` vs the example's HTTP retry.
- `docs/routing.md`: add a "Guards, redirects, meta" section; state plainly that nested
  routes and lazy loading are not implemented.

## Task 6 — Migrate the performance-app modal (example hygiene)

`examples/streetui-performance-app/src/views.ts:131-139` hand-rolls a dialog with
`s.when(modalOpen, ...)`. Replace with `s.dialog('settings-modal', { open: modalOpen,
onClose: () => modalOpen.set(false) }, (d) => { ... })`. Keep the existing element ids
(`modal-body`, `modal-confirm`, `modal-cancel`) so `examples/streetui-performance-app`
tests and any benchmark selectors keep working; update assertions to account for the
portal relocation to `document.body` if a test queries inside the app container.

## Task 7 — Verification

Run locally, in this order:

```bash
cd packages/cli && ../../node_modules/.bin/tsc --noEmit -p tsconfig.json
../../node_modules/.bin/vitest run
cd ../..
./node_modules/.bin/tsc --noEmit -p tsconfig.json   # per affected package
corepack pnpm@9.15.4 turbo run typecheck
corepack pnpm@9.15.4 turbo run test
./node_modules/.bin/eslint packages apps examples
node --test scripts/lib/*.test.mjs
node scripts/ci-workflow-audit.mjs
node scripts/api-inventory.mjs
node scripts/dependency-audit.mjs --skip-network
node scripts/consumer-smoke.mjs --target packed
```

Expected gates:

- Zero typecheck errors; zero lint errors; all tests green (baseline ≈1304, higher after
  new tests).
- `WORKFLOW AUDIT OK — 252 assertions` (or higher).
- `api-inventory` reports 19 packages; subpath count unchanged (no new subpaths).
- `consumer-smoke` compiles a strict NodeNext consumer.
- `dependency-audit` network sub-checks remain **BLOCKED** under `--skip-network` —
  report as BLOCKED, never as passing.
- GitHub Actions remains **BLOCKED** (billing). Record it as BLOCKED in the M16 report.

## Acceptance criteria

1. `docs/roadmap/m16-framework-completion.md` exists with per-subsystem verdicts and
   file/test evidence.
2. The three stale audit docs carry a superseded banner; their bodies are untouched.
3. `page.input({ name, required, autoComplete, min, max, step, inputMode })` produces the
   corresponding attributes in SSR, mount, and hydration; `FormData` includes the field.
4. A statically `disabled` input is disabled at first paint (bug regression test).
5. `resource({ retry })` retries on throw, respects `maxAttempts`/backoff/`retryOn`,
   cancels on `dispose()`/`refetch()`, and leaves the no-option path byte-identical.
6. `RouteDefinition.redirect` and `.beforeEnter` work with a bounded redirect chain;
   `meta` is visible on `RouteMatch` and `RouteContext`.
7. `examples/streetui-performance-app` uses `dialog()` and its tests pass.
8. No public export removed or renamed; no new package; no new subpath; no new node type.
9. No React/Vue/Svelte/JSX/Preact/second reactive runtime introduced.
10. Every local gate above passes or is explicitly BLOCKED with evidence.

## Explicitly out of scope (recorded as P1–P3)

- **P1**: `textarea`/`select`/`checkbox`/`radio`/`label()` builders (needs new node types,
  tag-map, mount/hydrate/SSR branches, static-plan support, gallery-test update).
- **P1**: `FormValues` beyond `Record<string,string>`; async validators; array/boolean/enum fields.
- **P2**: nested routes, lazy/dynamic route loading, route-level data resolution.
- **P2**: renderer/event-handler error trapping beyond build-time throws.
- **P3**: `slot`/`fragment` node types actually created; mounted DevTools panel.
- **P3**: compiler validator/transform coverage beyond heading/image/link.
- GitHub Actions unblocking (owner billing action, not code).

## Risks

- Removing `name` from `SKIP_PROP_KEYS` is global to `applyNodeProps`. The only other
  producer is the root application node, which returns before `applyNodeProps`
  (`mount.ts:84`). Verify with `graph.test.ts:128` and a full renderer run before merging.
- Guard placement in `mountRouter` (not `resolve`) means headless `createRouter` users get
  no guards. Documented, intentional, reversible later.
- `resource` retry timers must be cleared on `dispose()` or vitest will leak handles and
  the suite will hang — write the dispose test first.
