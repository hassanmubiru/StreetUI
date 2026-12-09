# M18 — UI Foundation & Framework Integrity

## Status and provenance

Implementation-ready plan. The original nine-issue review/session artifact could not be recovered locally and was not supplied. The user explicitly authorized a replacement candidate register built from verified local evidence. **C1–C9 below are not represented as the original nine findings.** If the original list later appears, reconcile it before claiming the original review was closed.

Planning was source inspection only; no M18 runtime/browser gate has been executed yet. Historical browser reports are context, not new evidence.

## Fixed decisions and constraints

- Keep version `3.3.1`; no push, tag, publish, roadmap expansion, renderer rewrite, second reactive runtime, or external CSS framework.
- C1 uses **renderer-managed styles**: `createRenderer().mount()` installs current CSS and `hydrate()` adopts SSR CSS (or installs it if absent), idempotently. The user selected this over an app-only installer.
- Preserve `tokens.ref` (`var(--…)` strings), `style()`, `createThemeTokens()`, `renderStyles()`, SSR byte identity for an empty registry, and the existing band order.
- Do not hardcode token values into components. Fix registration/injection and diagnostics centrally.
- Late style registration **after hydration** is not a new stylesheet-reconciliation project: preserve adopted SSR CSS; only fresh mounts may rewrite their renderer-owned sheet from the registry. Document this boundary.
- Reactive ARIA is deferred; C8 corrects the invalid documentation example rather than adding a new reactive-ARIA subsystem.
- Missing-browser results are `BLOCKED`, never passes. GitHub Actions remains outside scope/BLOCKED; all evidence is `local-workspace` or `local-packed`.

## Stage 1 — replacement nine-issue register

Record this register, with baseline reproduction evidence, in `docs/roadmap/m18-ui-foundation-integrity.md` before changing behavior.

### C1 — P0: fresh client mounts and some SSR entries can omit all token CSS

- **Subsystem/files:** `packages/renderer/src/renderer.ts`, `styles.ts`; `packages/core/src/styling/{tokens,registry}.ts`; website-local installers; `examples/streetui-performance-app/src/server-entry.ts`; CLI template `src/server.ts` files.
- **Reproduction:** in a fresh document, register `createThemeTokens()`/`style()`, then call `createRenderer().mount()` without a website-specific installer. Inspect `style[data-streetui-css]` and computed custom properties. Also inspect SSR HTML from a token-styled CLI scaffold/performance app.
- **Actual:** `mount`/`hydrate` never call the existing style helpers; several SSR entries omit `renderStyles()`. CSS classes/`var()` references can exist with no managed declaration block. `buildRefs()` itself already returns `var(--…)`, so the premise that it returns empty strings is incorrect.
- **Expected:** one deterministic managed stylesheet for fresh mount; SSR markup contains the same registry snapshot; hydration adopts it without duplication; missing known variables warn actionably.
- **Root cause:** stylesheet lifecycle is left to each application despite being required by renderer-generated classes; SSR emission is inconsistently wired.
- **Acceptance:** unit and real-browser reproductions fail before/pass after in dev and production, including computed styles, remounts, hydration, theme changes, and zero console errors.

### C2 — P1: token identity depends on object insertion order

- **Files:** `packages/core/src/styling/tokens.ts` (`tokenIdentity`), `styling/styling.test.ts`.
- **Reproduction:** call `createThemeTokens()` twice with recursively identical light/dark trees whose keys were inserted in different orders.
- **Actual/expected:** CSS is key-sorted but identity hashes raw `JSON.stringify(def)`, so equal token content can produce different IDs and duplicate/cascade-sensitive blocks; equal content must produce one identical ID/block.
- **Root cause:** non-canonical token hashing.
- **Acceptance:** canonical recursive hashing test proves identical IDs, bytes, and registry size regardless of insertion order; genuinely different values still differ.

### C3 — P1: `system` theme does not track OS preference changes

- **Files:** `packages/renderer/src/theme.ts`, `theme.test.ts`.
- **Reproduction:** create with `choice: 'system'`, change the media query from light to dark without calling `set`/`cycle`.
- **Actual/expected:** `matchMedia` is sampled only during `resolved.get()` and never subscribed; the root attribute stays stale. It should update once per OS change and stop after `dispose()`.
- **Root cause:** no media-query listener/reactive system-preference signal.
- **Acceptance:** mocked listener unit tests plus real-browser `emulateMedia` verification; manual light/dark still overrides system; listener is removed on dispose; SSR/no-`matchMedia` remains safe.

### C4 — P1: guarded theme storage can still throw on read

- **Files:** `packages/renderer/src/theme.ts` (`defaultThemeStorage.read`), `theme.test.ts`.
- **Reproduction:** make `localStorage.getItem` throw `SecurityError` (storage denied/sandboxed), then create a theme.
- **Actual/expected:** getter access is guarded but `getItem` is not, so creation can crash; denied storage should fall back to the default choice and memory behavior.
- **Root cause:** missing `try/catch` around the read operation.
- **Acceptance:** read and write denial tests do not throw or persist broken state; valid stored values still round-trip.

### C5 — P1: curated SSR entry omits the required stylesheet serializer

- **Files:** `packages/streetui/src/server.ts`, `examples/streetui-dashboard/src/server.ts`, public API/consumer tests.
- **Reproduction:** in a strict NodeNext SSR consumer, import `renderStyles` alongside `renderToString` from `streetui/server`.
- **Actual/expected:** export is absent, forcing a server module to import browser-facing `streetui` (the dashboard currently does exactly this). The curated server entry should expose the existing SSR helper.
- **Root cause:** incomplete re-export, not a second SSR implementation.
- **Acceptance:** `streetui/server` exports `renderStyles` and `RenderStylesOptions`; dashboard uses only `streetui/server` for SSR helpers; strict consumer compiles and runs.

### C6 — P1: `createForm` rejects ordinary interface-based form models

- **Files:** `packages/forms/src/form.ts`, `form-types.test.ts`.
- **Reproduction:** `interface Values { name: string }`; `createForm<Values>({ initialValues: { name: '' } })` under strict TS.
- **Actual/expected:** `T extends Record<string, unknown>` demands an index signature (TS2344; encountered during M17 dashboard adoption). Named interfaces should infer field keys/types without an index signature, `any`, or conversion to a type alias.
- **Root cause:** index-signature generic constraint propagated through `Form`/`FormConfig`/`SubmitResult`.
- **Acceptance:** self-referential mapped-object constraints accept named interfaces, retain `Field<V>` inference and rejection of invalid field types, and require no runtime change.

### C7 — P1: `createThemeTokens` has the same interface/index-signature problem

- **Files:** `packages/core/src/styling/tokens.ts`, styling compile-time tests.
- **Reproduction:** define named light/dark token-tree interfaces without index signatures and pass them to `createThemeTokens`.
- **Actual/expected:** `L extends TokenTree` can reject them despite valid string/number leaves. Valid interfaces should compile with precise `TokenRefs<L>`/`DeepPartial<L>` inference; invalid leaves remain errors.
- **Root cause:** index-signature generic constraint rather than a self-referential mapped-object constraint.
- **Acceptance:** strict compile-time tests cover named interfaces, nested refs, invalid leaves, and unchanged runtime CSS; no `any` shortcut.

### C8 — P2/docs: `a11yIds` demonstrates an unsupported reactive ARIA value

- **Files:** `packages/core/src/a11y-ids.ts`, `packages/dsl/src/dsl-types.ts`, `docs/components.md`.
- **Reproduction:** compile the JSDoc example `button('Actions', { ariaExpanded: open })` where `open` is a boolean signal.
- **Actual/expected:** `A11yOptions.ariaExpanded` accepts only `boolean`; `applyA11yProps` eagerly stringifies it. Documentation must not imply reactive ARIA support.
- **Root cause:** example/API contract drift.
- **Acceptance:** replace the example with valid static usage and explicitly document the static-ARIA limitation. Broader reactive ARIA is **deferred**, not silently half-implemented.

### C9 — P2/docs: styling architecture documentation disagrees with shipped API/cascade

- **Files:** `docs/architecture/styling-system.md`, `docs/toolchain/m12-compatibility.md`, styling sources.
- **Reproduction:** compare the documented public shape and precedence with `style()`, token types, and `StyleRegistry` band order.
- **Actual/expected:** docs show `style(): StyleHandle`/`{class,vars}` although it returns a string, use outdated token type names, and list base→variant→responsive→state instead of tokens→base→responsive→state→variant. Documentation must describe the implementation and new renderer-managed mount/hydrate behavior.
- **Root cause:** design-stage document not reconciled with implementation.
- **Acceptance:** correct signatures/types/order/lifecycle, add a valid fresh-mount and SSR example, and retain the empty-registry guarantee.

## Stage 2 — P0 implementation (C1)

Follow this order; do not change token values or add component-specific CSS.

### 2.1 Add token-reference diagnostics at the registry boundary

Files: `packages/core/src/styling/{tokens,registry}.ts`, registry/styling tests.

- When `createThemeTokens()` registers a block, record its variable names in a diagnostic catalog owned by `StyleRegistry`. Keep this catalog across `reset()` so reset-induced missing declarations remain diagnosable; CSS entries still reset normally.
- Add `StyleRegistry.missingTokenReferences(stylesheet?: string): string[]`: inspect `var(--…)` references, limit checks to variables known from token blocks, and report known references with no corresponding declaration in the supplied/current stylesheet. Ignore app-owned/external variables and reactive `--s-*` variables to avoid false positives.
- Reuse `DiagnosticSink`/`reportDiagnostic`/`consoleDiagnosticSink`; do not create a logger. Warning text names each missing variable and suggests registering its token block and avoiding `styleRegistry.reset()` in application code.
- Add optional `diagnostics?: DiagnosticSink` to `RenderStylesOptions`. Renderer-managed installation defaults to a deduplicated console warning for actual missing known variables; valid applications remain console-clean.

### 2.2 Implement one idempotent installer and wire the renderer

Files: `packages/renderer/src/{styles,renderer}.ts`, `styles.test.ts`, renderer mount/hydrate tests.

- Export `installClientStyles(options?: InstallClientStylesOptions): Element | null` from `styles.ts` (already re-exported by the renderer barrel):
  - optional `dom`, `root`, `registry`, `hydrate`, and `diagnostics`; defaults preserve current browser behavior;
  - locate `style[data-streetui-css]`, adopt its identities first when present, and never create a duplicate;
  - fresh mount with no sheet creates a real `<style>` element through `DOMAdapter`, sets marker + deterministic `data-streetui-css-keys`, and uses current `registry.serializeCSS()`;
  - hydration with SSR CSS preserves/adopts that sheet; hydration without one installs the current registry snapshot;
  - empty registry creates no sheet and returns `null`; no-DOM/server adapter is a no-op;
  - repeated fresh installs reconcile only their renderer-owned sheet and keys, not unrelated author styles. Adopted SSR text is not replaced by an incomplete client registry.
- `StreetRendererImpl.mount` calls it before `mountGraph`; `hydrate` calls it before `hydrateGraph`.
- Add `managedStyles?: boolean` (default `true`) and `styleDiagnostics?: DiagnosticSink` to `StreetRendererOptions`; `managedStyles: false` is the explicit compatibility escape hatch.
- Do not auto-update arbitrary late registrations after hydration. Fresh repeated installs may synchronize their owned sheet; this boundary must be documented/tested.

### 2.3 Migrate real entry points without duplicating logic

- Replace local helper bodies in `examples/streetui-website/src/website.ts`, `examples/streetjs-website/src/website.ts`, and `examples/streetui-stress-app/src/app.ts` with calls to the shared installer (retain app mount/router logic).
- Add `renderStyles()` to SSR documents that generate registry classes but currently omit it: `examples/streetui-performance-app/src/server-entry.ts`, `examples/streetui-ssr/src/document.ts`, and CLI `templates/*/src/server.ts` head output. Do not change the website/stress/dashboard SSR documents that already emit it correctly.
- Preserve existing `data-streetui-css` marker/keys and empty-CSS byte identity. Existing app calls plus renderer calls must still yield exactly one sheet.

### 2.4 P0 unit/integration acceptance

Add failing-first tests for: fresh mount CSS/custom properties; SSR emission; hydrate adoption; hydrate-without-sheet recovery; two mounts/repeated installer calls; HMR-style remount; `managedStyles: false`; empty registry; server adapter; deterministic key order; missing-variable warning content/deduplication; no false positive for external/`--s-*` variables; no duplicate or dropped adopted CSS.

## Stage 3 — real browser verification

Create `scripts/toolchain-token-css.mjs`, reusing `scripts/lib/{dev-server-fixture,browser-engines,harness-status}.mjs`; no new browser stack.

- Targets: a temporary token-styled CLI scaffold whose browser entry calls **only** `renderer.mount` (no app installer and no SSR stylesheet), `examples/streetui-website`, and `examples/streetjs-website`. Add dashboard/showcase smoke targets in Stage 5.
- For every requested target × dev/prod × engine assert:
  1. exactly one managed stylesheet exists and contains non-empty `:root` token declarations and valid key metadata;
  2. known variables such as `--surface-background`, `--content-primary`, and `--font-sans` have non-empty computed values;
  3. at least one real element consumes `var(--…)` and its computed color/background/font equals the token-selected value (not merely stylesheet text);
  4. fresh mount, reload, and two in-page unmount/remount cycles do not duplicate the sheet;
  5. hydration adopts SSR CSS without dropping it; SSR-disabled fresh mount still works;
  6. manual theme toggle flips `data-theme` and computed values;
  7. no `pageerror` or `console.error` occurs.
- Command: `node scripts/toolchain-token-css.mjs --engines chromium,firefox,webkit --mode both --target all`.
- Write per-run JSON under `benchmarks/results/toolchain/token-css/` with requested/actual engine and mode, browser version, target, assertions, console errors, and evidence label. Missing engines are BLOCKED. M18 cannot be called browser-complete if no real engine passes the fresh dev+prod scenarios.

## Stage 4 — resolve C2–C9

1. **C2:** canonicalize token definitions recursively before hashing; add order-independence/different-value tests.
2. **C3:** add a media-query-backed system-theme signal and removable `change` listener; guard absent/legacy stubs, preserve explicit choices, dispose cleanly. Extend the browser harness with `page.emulateMedia({ colorScheme })` after this fix.
3. **C4:** catch storage read failures and fall back safely; test read/write denial and normal persistence.
4. **C5:** re-export `renderStyles` + `RenderStylesOptions` from `streetui/server`; migrate the dashboard import; add strict NodeNext consumer coverage. No new package/subpath.
5. **C6:** replace form index-signature constraints with self-referential mapped-object constraints across `Form`, `FormConfig`, `SubmitResult`, and `createForm`; add named-interface compile tests and rerun all M17 form tests.
6. **C7:** apply the equivalent type-safe mapped-object constraint to token trees while retaining recursive refs/partials; add valid-interface and invalid-leaf compile tests. No `any`.
7. **C8:** fix `a11yIds` JSDoc and components documentation to static ARIA; record reactive ARIA as deferred.
8. **C9:** correct styling API/type/cascade documentation and document mount/hydrate/SSR installation plus the late-registration boundary.

## Stage 5 — integration and regression

Run and record actual results; do not infer from unit tests alone.

- Full `turbo run test/typecheck` covers M16/M17 packages and examples. Explicitly inspect website, showcase, dashboard settings (M17 controls), styling, components, forms, SSR, and hydration suites.
- Browser smoke: extend the token harness to dashboard `/settings` and showcase, or run the existing real-server browser scenario that covers the same controls. Check token styling plus textarea/select/checkbox/radio/label interaction and console cleanliness.
- Run `node scripts/toolchain-browser-tests.mjs --engines chromium,firefox,webkit --mode both` for generated component/form/navigation scenarios.
- Run `node scripts/toolchain-ssr-hydration.mjs --engines chromium,firefox,webkit --mode both` (use its actual supported flags if narrower) for SSR/hydration regressions.
- Run `node scripts/toolchain-template-audit.mjs` because all SSR templates changed.
- Verify production output contains the registry CSS before client execution and remains identical across repeated SSR renders.

## Stage 6 — local verification gates

Run from repo root, separately and with real output:

```bash
corepack pnpm@9.15.4 turbo run typecheck --concurrency=1
corepack pnpm@9.15.4 turbo run test --concurrency=1
./node_modules/.bin/eslint packages apps examples
node --test scripts/lib/*.test.mjs
node scripts/ci-workflow-audit.mjs
node scripts/release-check.mjs
node scripts/api-inventory.mjs
```

Then run the new token browser harness and relevant existing browser/production/template suites from Stages 3/5, plus:

```bash
node scripts/pack-tarballs.mjs
node scripts/verify-tarballs.mjs
node scripts/consumer-smoke.mjs dist-tarballs --target packed --version 3.3.1
```

API inventory baseline at the end of M17 was **693 values / 480 types / 23 subpaths / 19 packages**. Planned value growth is only `installClientStyles` (renderer + umbrella) and `renderStyles` on the existing server subpath: expect **+3 values**, no removed values, no package/subpath additions. Record actual totals and explain all type deltas; do not force the count by hiding a necessary correction.

If the environment needs the existing `/tmp/kilo/bin` PATH shim, record that fact. Never claim an unexecuted gate passed or relabel BLOCKED GitHub/browser coverage as passing.

## Stage 7 — final documentation/report

Maintain `docs/roadmap/m18-ui-foundation-integrity.md` from Stage 1 and finish it with:

1. provenance limitation + C1–C9 register and dispositions;
2. root causes and minimal implementation for each;
3. changed source/test/script/doc files;
4. API changes (`installClientStyles`, renderer options, server re-export) and type-constraint changes;
5. unit, real-browser computed-style, dev/prod, SSR/hydration, integration, packed-consumer results with evidence labels;
6. M16/M17 regression results and API inventory delta;
7. remaining limitations: original register unrecovered, reactive ARIA deferred, late post-hydration registry changes require explicit app handling, unavailable browsers/GitHub remain BLOCKED.

Add an `Unreleased — M18` CHANGELOG entry and link the report from `docs/README.md` only after the results above exist. Do not modify historical reports to imply they tested M18.

## Stop conditions / rollback boundaries

- If the fresh no-installer reproduction already passes before C1 changes, investigate module duplication/fixture error and do not rewrite token generation.
- If hydration would drop server CSS, stop and fix adoption/merge behavior before proceeding; positional DOM/SSR byte identity is non-negotiable.
- If a generic constraint fix weakens field/token inference or requires `any`, stop and use a narrower self-referential constraint.
- If all requested real-browser runs are BLOCKED, leave C1/browser acceptance open rather than claiming M18 complete.
