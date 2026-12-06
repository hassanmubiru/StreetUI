# M16 — Framework Completion

Status: **P0 complete**. Every P0 task below has landed and been verified
locally; P1–P3 remain deferred. This document is the authoritative capability
record for the framework as of M16. It supersedes the three historical audits
listed at the bottom, which are kept unmodified as dated records.

Every verdict below was established by reading the actual implementation in
`packages/*/src` and its tests — not by assuming, not by trusting the older
documents, and not from built `dist/` artifacts.

Verdict scale:

- **COMPLETE** — a real, exported, tested implementation that covers the capability.
- **PARTIAL** — a genuine mechanism exists but is narrower than the capability
  implies; the missing part is named precisely.
- **GAP** — no mechanism exists for a capability the DSL/API appears to promise.
- **BROKEN** — documentation or behaviour contradicts the shipped code.

## Audit

| Subsystem | Verdict | Evidence |
|---|---|---|
| Reactivity (`state`) | COMPLETE | `signal`/`derived`/`effect`/`batch`/`createStore`/`resource`/`mutation`/`createClient`/`createAuthSession` in `packages/state/src`; 85 tests |
| Components | COMPLETE | `component()` in `packages/dsl/src/component.ts` (setup/props/`ctx.effect`/`ctx.onCleanup`/`ctx.renderChildren`); `renderer/component.test.ts`, `renderer/component-memory.test.ts`, `testing/component.ts` |
| Slots / children | PARTIAL | `ctx.renderChildren(scope)` only. `slot` and `fragment` are reserved node types in `packages/core/src/node.ts:24-25` but are never created by any builder. |
| Overlays | COMPLETE | `dialog`/`popover`/`tooltip`/`dropdown`/`toast` + `portal` in `packages/dsl/src/builders.ts`; `renderer/overlay.test.ts` (12 tests), `renderer/portal.test.ts` (6) |
| Transitions | COMPLETE | `packages/dsl/src/transition.ts`, `packages/renderer/src/transition.ts` (359 lines), `styling-transitions.ts`; `renderer/transition.test.ts` (8) |
| Head / metadata | COMPLETE | `packages/dsl/src/head.ts`, `packages/renderer/src/head.ts` (320 lines), `renderHead` exported from `streetui/server`; `renderer/head.test.ts` (9) |
| Error boundaries | PARTIAL | `builders.ts:587` guards synchronous build throws and observed error sources. Nothing traps throws from event handlers, signal updates, or reconciler rebuilds. |
| Router | COMPLETE (core scope) | `RouterOptions` is `{ routes, history?, notFound? }`; route definitions now also take `meta`, `redirect`, and `beforeEnter`. No nested routes, lazy loading, or route-level data resolution (P2). |
| Forms | COMPLETE | `FormValues = Record<string, unknown>` with per-field `Field<V = string>` (`form.ts`); five string built-ins plus generic `SyncValidator<V>`/`AsyncValidator<V>`; async validation with per-field last-run-wins supersession; submission lifecycle (`SubmitResult`, `'validationFailed'`, double-submit guard). 49 tests in `packages/forms/src`. |
| Form controls | COMPLETE | `input()` (text family, native attributes, static `disabled`) plus `textarea`, `select`+`option`, `choice`/`radio`, and `label()` (text and builder forms) — all real graph nodes through mount/hydrate/SSR, no raw HTML. 26 renderer + 12 DSL + 4 compiler tests. |
| Resources | COMPLETE | `resource()` has abort, supersede-by-run-id, `initialData`/`initialError`, `watch`, and now `retry` (bounded attempts, exponential backoff, jitter, `retryOn`) without a second attempt path when unset. |
| Accessibility | COMPLETE | `packages/dom/src/focus.ts` (`trapFocus`/`saveFocus`/`restoreFocus`/`focusInitial`/`containFocus`/`onEscape`/`rovingMenu`), `live-region.ts`, `packages/core/src/a11y-ids.ts`; axe harnesses `scripts/toolchain-a11y-axe.mjs`, `scripts/visual-a11y-axe.mjs` |
| i18n | COMPLETE | `packages/i18n/src/i18n.ts` — reactive `t`/`plural` on signals, deterministic SSR/client agreement |
| Context | COMPLETE | `packages/context/src/context.ts` — build-time `provide`/`consume` scoping |
| Events | COMPLETE | `packages/events/src` — `EventBus`, event types, DOM bridge |
| Scheduler | COMPLETE | `packages/scheduler/src/scheduler.ts` — priority queue, coalescing, isolated job failures |
| Compiler / graph | PARTIAL | Validation covers only `heading` (empty text), `image` (missing `src`/`alt`), `link` (missing `href`) in `compiler/src/validation/validator.ts`; transform only defaults `level`/`inputType`/`external` and assigns render keys |
| SSR / hydration | COMPLETE | `renderer/dehydrate.ts`, `hydrate.ts` (404 lines), static SSR plan, hydration diagnostics; `streetui/server` subpath |
| DevTools | PARTIAL | Ten headless inspectors plus DOM-free HTML string builders (`view.ts`, `interactive.ts`, `panels.ts`). No mounted in-app panel — and `view.ts` states that browser/AT/60fps rendering is not claimed. |
| CLI / toolchain | COMPLETE | `create`/`dev`/`build`/`start`/`preview`/`doctor`/`playground`; ten templates |
| Playground control API | COMPLETE | 24 endpoints in `packages/playground/src/server.ts`, including browser automation, screenshots, inspection, shutdown |
| Documentation | COMPLETE | The three stale audits carry superseded banners; `docs/ssr.md`, `docs/forms.md`, `docs/components.md`, `docs/data.md`, and `docs/routing.md` now describe the shipped behaviour. |
| Examples | COMPLETE | `examples/streetui-performance-app/src/views.ts` uses `dialog()` for its confirmation modal; the perf-app suite asserts the portaled, modal-semantics dialog. |

## Defects found (all resolved in P0)

1. **Stale capability record (BROKEN docs).** `docs/framework-capability-audit.md`
   (dated 2026-09-27) declares Components, Overlays, Portals, Transitions,
   Animations and Head all MISSING; `docs/component-model-audit.md` states there
   is "no component primitive in use anywhere"; `docs/interaction-platform-audit.md`
   reports overlay transitions as shipped COMPLETE in one section and all
   transitions as MISSING in another. All three are contradicted by the code and
   tests above. → Fixed by this record plus superseded banners (task 1).
2. **`input({ disabled })` was inert on first paint.** The DSL accepted
   `disabled`, `builders.ts` wrote it into props, but `applyNodeProps` skipped it
   (`SKIP_PROP_KEYS`) and the input mount branch never read it — unlike the button
   branch. A statically disabled input rendered enabled on mount and in SSR, only
   becoming disabled once a bound signal changed. → Fixed in `mount.ts` (task 2),
   with a regression test.
3. **No native form participation.** `input()` had no `name`, so fields never
   joined `FormData`, browser autofill, or password managers. → Fixed by the
   `input()` attribute passthrough (task 2), with `FormData` and SSR tests.
4. **A guard that aborted left the router state desynced from the DOM.** The
   `beforeEnter` feature (task 4) evaluated the guard *after* the location had
   been committed to history and `currentRoute`. A guard returning `false` — the
   ordinary auth pattern — therefore left `currentRoute`, `history.location()`
   and `isActive('/admin')` all pointing at the blocked path while the outlet
   still showed the previous route. A redirect loop that ran out of attempts
   desynced the same way when the diagnostic was thrown. → Fixed by recording
   the last mounted route and restoring it with a `replace` (so the blocked entry
   never enters the back stack) on abort and on a loop throw; the restore
   re-enters `renderRoute` behind a flag so it does not re-run guards or
   re-render. Regression tests in `routes-meta-redirect.test.ts` fail without the
   fix.

## Verification results

New tests: 12 (`packages/renderer/src/input-attributes.test.ts`), 13
(`packages/state/src/resource-retry.test.ts`), 10
(`packages/router/src/routes-meta-redirect.test.ts`), 1 perf-app dialog test.
That is 36 new tests in total.

Gates run locally:

| Gate | Result |
|---|---|
| `turbo run typecheck` (all 35 packages) | PASS — zero errors |
| Package suites | PASS — renderer 264, state 98, router 66, perf-app 6, dashboard 65, website 71, account 10, data 6, cli 113 |
| `eslint packages apps examples` | PASS — no output |
| `node --test scripts/lib/*.test.mjs` | PASS — 42/42 |
| `ci-workflow-audit.mjs` | PASS — 252 assertions |
| `api-inventory.mjs` | PASS — 19 packages, 23 subpaths, router still 11 values (no new export) |
| `release-check.mjs` | PASS — 19 packages, 0 warnings |
| `apply-publish-metadata.mjs --check` | PASS — metadata current across 19 packages |
| `pack-tarballs` + `verify-tarballs` | PASS — 19 tarballs @ 3.3.1 |
| `consumer-smoke.mjs dist-tarballs --target packed --version 3.3.1` | PASS — all four phases |
| `dependency-audit.mjs` (with network) | PASS — policy defects 0; frozen install/dedupe/licenses **ok**; audit **vulnerabilities** (32 advisory occurrences: 3 low, 19 moderate, 5 high, 5 critical — all `root-dev-only` or `example`, none through a published package runtime dependency) |

A single `turbo run test` pass with default concurrency showed spurious failures
in `@streetui/cli` and the account/data/website/dashboard examples. Each was a
parallelism artefact: turbo's `build` task wipes `packages/*/dist` while other
tasks resolve those same dists through workspace symlinks (and vitest worker
`fetch` calls timed out under load). The documented workaround is real and was
re-verified on 2026-12-03: `turbo run test --continue --concurrency=1` passes
**52/52 tasks** in 1m19s, matching the M15.15 record. Every suite also passes
standalone.

The M16 suites and the release gates were re-run on 2026-12-03 after the
documentation close-out, with the same results: renderer 24/24 across
`input-attributes` + `component`, state 32/32 across `resource` + `resource-retry`,
router 66/66, perf-app 6/6, shared-lib 42/42, workflow audit 252 assertions,
`release-check` 0 warnings, tarballs verified, and the strict consumer passing all
four phases.

### Notes for the next agent

- `scripts/consumer-smoke.mjs` expects the tarball directory as a **positional**
  argument (`node scripts/consumer-smoke.mjs dist-tarballs --target packed
  --version 3.3.1`). Passing `--target` alone makes `parseArgs` treat the script
  path as `tarballDir` and `scandir` a file. This is a pre-existing script quirk,
  not an M16 change; `publish-packages.mjs` already passes the directory first.
- A full `turbo run test` should use `--concurrency=1` (serialize the graph) so the
  `build` task cannot wipe a `dist/` another task is mid-run against. With that
  flag the whole graph is green; it is the default parallel run that flakes.
- `dependency-audit.mjs` reports advisories without failing: only *policy
  defects* set a nonzero exit, by design (it never runs an automatic fix). Its
  findings are printed as `[note]` lines and written to
  `benchmarks/results/toolchain/dependency-audit.json`.

## Priority ordering

### P0 — implemented in this milestone

| Task | Change |
|---|---|
| 1 | This document; superseded banners on the three stale audits; index entry |
| 2 | `input()` attribute passthrough (`name`, `required`, `autoComplete`, `min`, `max`, `step`, `inputMode`) and the static-`disabled` defect |
| 3 | `resource({ retry })` — bounded attempts, exponential backoff, jitter, `retryOn` |
| 4 | Router `meta`, `redirect`, `beforeEnter` with a bounded redirect chain |
| 5 | Documentation truth fixes (`ssr`, `forms`, `components`, `data`, `routing`) |
| 6 | Migrate the performance-app modal to `dialog()` |

### P1 — next

- `textarea`, `select`, `checkbox`, `radio`, and `label()` builders. Requires new
  `SemanticNodeType` entries and coordinated changes in `tag-map.ts`, the mount
  branch, hydration, the SSR serializer, the static-SSR plan, and the template
  gallery test.
- `FormValues` beyond a flat string record; async validators; array/boolean/enum
  fields.

### P2 — later

- Nested routes, lazy/dynamic route loading, route-level data resolution.
- Renderer and event-handler error trapping beyond build-time throws.

### P3 — under consideration

- Actually creating `slot`/`fragment` nodes for named children.
- A mounted DevTools panel (the headless layer and string builder already exist).
- Broader compiler validation/transform coverage.
- Unblocking GitHub Actions — an owner billing action, not a code change.

## Reproducing the gates

Local gates for this milestone, with GitHub Actions remaining **BLOCKED** by the
account billing lock (recorded as BLOCKED, never as passing):

```bash
corepack pnpm@9.15.4 turbo run typecheck
corepack pnpm@9.15.4 turbo run test --continue --concurrency=1
./node_modules/.bin/eslint packages apps examples
node --test scripts/lib/*.test.mjs
node scripts/ci-workflow-audit.mjs
node scripts/api-inventory.mjs
node scripts/release-check.mjs
node scripts/verify-tarballs.mjs
node scripts/dependency-audit.mjs
node scripts/consumer-smoke.mjs dist-tarballs --target packed --version 3.3.1
```

`turbo run test` needs `--concurrency=1`; the default parallel run races the
`build` task against consumers of the same `dist/` (see the note above).

`dependency-audit.mjs` is run **without** `--skip-network` where a registry is
reachable, so the frozen-install, dedupe, license and advisory sub-checks are
real results rather than BLOCKED. Under `--skip-network` they are reported as
BLOCKED, never as clean.

## Superseded documents

Kept unmodified as dated records, each now carrying a banner at the top:

- `docs/framework-capability-audit.md` (2026-09-27, v1.9)
- `docs/component-model-audit.md`
- `docs/interaction-platform-audit.md`
