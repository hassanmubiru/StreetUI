# M18 — UI Foundation & Framework Integrity

**Status:** complete (local). Coordinated version remains `3.3.1`; no push, tag,
publish, or GitHub Actions claim is part of this milestone.

**Evidence labels:** every result below is `local-workspace` unless explicitly
marked `local-packed`. Historical reports are not M18 evidence. GitHub Actions
remains **BLOCKED** by the account billing lock (owner action:
`https://github.com/settings/billing`); nothing here is relabelled as CI evidence.

## Provenance

The original nine-issue review/session artifact was not present in the workspace
and was not supplied. The user authorized a replacement register built from
current source evidence. C1–C9 below therefore **must not** be represented as the
recovered original findings. C1 is the source-verified form of the reported
missing-token-CSS symptom; `tokens.ref` itself already returned `var(--…)`, so
the defect was stylesheet lifecycle, not token reference generation.

## Issue register

| ID | Severity | Exact problem and affected files | Reproduction and actual → expected behavior | Root cause | Acceptance |
|---|---|---|---|---|---|
| C1 | P0 | Fresh mounts do not install registry CSS and some SSR entries omit it (`renderer/src/{renderer,styles}.ts`, performance/SSR/template entries). | Register tokens + a class, call `createRenderer().mount()` without an app installer. Actual: no managed stylesheet/variables. Expected: one deterministic sheet, SSR emission, hydration adoption, actionable missing-variable warnings. | Stylesheet lifecycle is left to each app even though renderer output depends on it. | Failing-first unit reproduction; real dev/prod computed-style tests, remount/hydrate/theme checks, no duplicates or console errors. |
| C2 | P1 | Token identity depends on insertion order (`core/src/styling/tokens.ts`). | Create recursively identical light/dark trees with different key insertion order. Actual: different IDs/duplicate blocks. Expected: identical ID/CSS/registry size. | Raw `JSON.stringify` hashing while only CSS output is sorted. | Canonical identity tests plus different-value negative case. |
| C3 | P1 | `reset()` removed import-time default token CSS while surviving rules still referenced it (`core/src/styling/registry.ts`). | `reset()` then `serializeCSS()` with default-token-referencing rules still registered. Actual: `var(--…)` refs with no declarations. Expected: declarations restored or never dropped. | Reset cleared the whole catalog, including declarations rules still need. | Persistence/restoration tests plus an empty-registry `''` guarantee. |
| C4 | P1 | Two `theme.ts` defects: `system` did not track OS changes, and the storage read could throw. | (a) Change `(prefers-color-scheme: dark)` without calling `set`/`cycle` → stale root theme. (b) Make `localStorage.getItem` throw `SecurityError` → theme creation crashes. | (a) `matchMedia` sampled with no change listener. (b) Only storage *access* was guarded, not the read. | Mocked listener tests with disposal/SSR safety; read/write denial and round-trip tests. |
| C5 | P1 | `streetui/server` omitted `renderStyles` and the token surface (`packages/streetui/src/server.ts`). | Strict NodeNext import of `renderStyles` from `streetui/server`. Actual: missing export forced a browser-barrel import. Expected: curated server entry supports SSR styling. | Incomplete re-export. | Server subpath typecheck/runtime consumer; dashboard uses server-only SSR imports. |
| C6 | P1 | `createForm` rejected normal interface models (`forms/src/form.ts`). | `interface Values { email: string }`; `createForm<Values>(…)`. Actual: TS2344 index-signature error. Expected: valid inference without an index signature or `any`. | `T extends Record<string, unknown>` constraint. | Named-interface compile tests; existing M17 type/runtime tests unchanged. |
| C7 | P1 | `createThemeTokens` had the same interface constraint defect (`core/src/styling/tokens.ts`). | Pass a named light/dark token-tree interface. Actual: `L extends TokenTree` constraint rejection. Expected: precise refs/partials and valid CSS. | `TokenTree` index-signature constraint. | Valid nested interface and invalid-leaf compile tests, unchanged runtime CSS. |
| C8 | P2 | `a11yIds` docs showed unsupported reactive `ariaExpanded` (`core/src/a11y-ids.ts`). | Compile `ariaExpanded: open` where `open` is a boolean signal. Actual: type error / eager stringification. Expected: docs describe the static-only API. | Documentation/API drift. | Correct static example and explicit limitation; reactive ARIA deferred. |
| C9 | P2 | Styling docs disagreed with shipped API and cascade (`docs/architecture/styling-system.md`). | Compare docs with `style()`, token types, and registry band order. Actual: `StyleHandle`, outdated token types, wrong precedence. Expected: actual API and mount/hydrate behavior. | Design-stage documentation never reconciled with implementation. | Correct signatures/order/lifecycle and valid fresh-mount + SSR examples. |

## Baseline evidence

- Source inspection (pre-fix): `StreetRendererImpl.mount`/`hydrate` called only
  graph mounting and signal wiring; neither invoked `renderStyles` or
  `adoptServerStyles`. That is the C1 root cause.
- Source inspection (pre-fix): `tokens.ts` already returned `var(--…)` references
  and registered token CSS at module evaluation, so empty string refs were not the
  cause — the missing sheet was.
- Every fix below is backed by a test that fails without it; no result is marked
  PASS unless the corresponding command actually ran.

## Implementation

### C1 — renderer-managed stylesheet ownership (P0)

- `packages/renderer/src/styles.ts` gains `installClientStyles()` and
  `synchronizeClientStyles()`. The renderer owns exactly one
  `<style data-streetui-css data-streetui-css-keys="…">` block in `<head>`:
  - fresh client-only mount → serializes the live registry (tokens + rules);
  - hydration over a server block → **adopts** its identities and never rewrites
    its text (the client snapshot may be incomplete);
  - repeated installs / multiple mounts → one block, re-serialized only when this
    module created it (`ownedBlocks` `WeakSet`);
  - empty registry → installs nothing, preserving byte-identical SSR output;
  - no `<head>` (server adapter) → no-op, so SSR is unaffected.
- `reportMissingTokens()` reports known token variables a sheet references but
  does not declare, once per distinct set, through the existing diagnostic sink.
- `packages/renderer/src/renderer.ts` adds `managedStyles?: boolean` (default
  `true`) and `styleDiagnostics`, and installs before **and** after
  `mountGraph`/`hydrateGraph` so styles registered during mount are captured.
- `renderStyles()` also calls `restoreReferencedTokenDeclarations()` so SSR never
  emits dangling `var(--…)` refs after a registry reset (C3).
- Application-specific injectors were deleted where the renderer now owns the
  job (`examples/streetui-website`, `examples/streetjs-website`,
  `examples/streetui-stress-app`), and `renderStyles()` was added to the SSR
  entries that lacked it (`examples/streetui-performance-app` server entry,
  `examples/streetui-ssr` document, all 10 `packages/cli/templates/*/src/server.ts`).

### C2 — order-independent token identity

`canonicalTokenTree()` in `core/src/styling/tokens.ts` sorts keys recursively
before hashing, so identity, CSS text, and registry dedupe are independent of key
insertion order. A negative test keeps different *values* distinguishable.

### C3 — declarations survive `reset()`

`StyleRegistry` keeps `_tokenDeclarations`, restores them lazily via
`restoreReferencedTokenDeclarations()`, exposes `missingTokenReferences()` and
`resetTokenCatalog()`, and fixed a `lastIndex` bug in the reference regex. An
empty registry still serializes to `''`.

### C4 — theme correctness

`packages/renderer/src/theme.ts` guards the `getItem` call, watches
`(prefers-color-scheme: dark)` through `addEventListener` with an `addListener`
fallback, exposes a `systemDark` signal, and unsubscribes in `dispose()`. Explicit
choices still ignore OS changes.

### C5 — complete server entry

`packages/streetui/src/server.ts` exports `renderStyles`, `RenderStylesOptions`,
`createThemeTokens`, `tokens`, `styleRegistry`, `StyleRegistry`, `ThemeTokenDef`,
`ThemeTokens`, `TokenTree`, `TokenRefs`, `TokenLeaf`, `DeepPartial`, `StyleBand`.
`examples/streetui-dashboard/src/server.ts` now imports `renderStyles` from
`streetui/server`, proving the curation in a real app.

### C6 / C7 — structural constraints instead of index signatures

- `forms`: `FormModel = object` constrains `FormValidators`, `FormConfig`,
  `SubmitResult`, `Form`, and `createForm`; `FormValues` stays as a loose
  `Record<string, unknown>` alias for helper signatures. Field names/values derive
  from the model via `FormKey<T>` and `FormFieldValue<T, K>`.
- `core`: `TokenShape<T>` is a recursive structural constraint, so
  `createThemeTokens<L extends TokenShape<L>>` and `ThemeTokens<L>` accept named
  interfaces while still rejecting non-token leaves. `TokenRefs`/`DeepPartial` use
  `extends object`.

**Documented limitation (C6).** `ReturnType<typeof createForm>` is not a portable
form type. TypeScript instantiates an unapplied generic signature with its
*constraint*, not its default, so it yields `Form<object>`. `Form<T>` is invariant
in `T` through `field`'s generic parameter, so `Form<{ email: string }>` is not
assignable to it, and fields read through the unbound type fall back to
`Field<unknown>` (`FormKey`/`FormFieldValue` fallbacks). Name the model
explicitly: `Form<MyValues>`. The stale comment claiming the opposite was
corrected in `forms/src/form.ts`, the one in-source `ReturnType` usage
(`packages/streetui/src/component-integration.test.ts`) now names its model, and
`packages/forms/src/named-interface-types.test.ts` pins both directions
(`UnboundForm` is `Form<object>`; a concrete model is not assignable to it).

### C8 — a11y docs

`core/src/a11y-ids.ts` documents `ariaExpanded` as a static boolean and shows a
correct example; reactive ARIA state is explicitly out of scope.

### C9 — styling docs

`docs/architecture/styling-system.md` now states the real band order
(tokens → base → responsive → state → variant), explains the variant band,
documents the mount/hydrate stylesheet lifecycle, and lists the actual public
surface including `style(): string` and `createThemeTokens<L>`.

## Verification

All commands were run in this worktree at `3.3.1`. The last full typecheck/test
run covered the final source tree; subsequent edits were documentation-only or
changed the standalone packed-consumer proof script. Nothing here was committed,
pushed, tagged, or published.

| Gate | Command | Result |
|---|---|---|
| Typecheck | `turbo run typecheck --continue --concurrency=1` | **52/52 tasks**, 35 packages |
| Tests | `turbo run test --continue --concurrency=1` | **52/52 tasks** |
| Lint | `eslint packages apps examples` | clean (no output) |
| Shared libs | `node --test scripts/lib/*.test.mjs` | **42/42** |
| CI workflow | `node scripts/ci-workflow-audit.mjs` | **258 assertions**, OK |
| Release integrity | `node scripts/release-check.mjs` | OK, 0 warnings |
| Publish metadata | `node scripts/apply-publish-metadata.mjs --check` | up to date, 19 packages |
| Release build | `node scripts/release-build.mjs` | OK, dist current, versions aligned |
| API inventory | `node scripts/api-inventory.mjs` | 711 values / 476 types / 23 subpaths / 19 packages |
| Dependency audit | `node scripts/dependency-audit.mjs` | 0 policy defects |
| Templates | `node scripts/toolchain-template-audit.mjs` | **PASS ×10** |
| Packed tarballs | `pack-tarballs` → `verify-tarballs` | 19 tarballs @ 3.3.1 OK |
| Consumer smoke | `node scripts/consumer-smoke.mjs dist-tarballs` (`local-packed`) | ESM, CJS, CLI create→build→dev SSR, strict NodeNext — all pass |
| C5 packed proof | `node scripts/m18-c5-packed-check.mjs` (`local-packed`) | `renderStyles` + token surface resolve from `streetui/server` in a strict external install; the 12 relabelled umbrella type names still resolve as types |

### Browser evidence (real engines, not simulated)

`node scripts/toolchain-managed-styles.mjs --engines chromium,firefox,webkit --mode both`
scaffolds the real `ssr` template with packed `dist` copies, installs a
token-consuming fixture (`createThemeTokens` light `#102030` / dark `#f0e0d0`,
`style()` on `theme.ref.panel.bg`), and drives the app in a real browser.

- Result: **`total=6 verified=6 failed=0 blocked=0`** — chromium/dev,
  chromium/prod (153.0.8010.12), firefox/dev, firefox/prod (159.0),
  webkit/dev, webkit/prod (26.6). Every run executes the same 10 checks and all
  10 pass.
- Checks per run: `ssrStatusOk`, `ssrSingleBlock`, `ssrDeclaresTokens`,
  `bareShipsNoSheet`, `mountInstallsSheet`, `clientOnlyMountInstallsSheet`,
  `hydrateDoesNotDuplicate`, `themeFlipRepointsTokens`,
  `clientOnlyThemeFlipRepointsTokens`, `consoleClean`.
- Reports: `benchmarks/results/toolchain/managed-styles-{chromium,firefox,webkit}-{dev,prod}.json`
  (schema `streetui-managed-styles/v1`).
- A missing browser is reported `BLOCKED`, never as a pass.

### Broader browser regressions

- `node scripts/toolchain-browser-tests.mjs --engines chromium,firefox,webkit --mode both`
  → **6/6 verified, 0 failed**. Each of the six runs passed `initialRender`,
  `interact`, `navigate`, `form`, `refreshNested`, and `consoleClean`. Reports:
  `benchmarks/results/toolchain/{chromium,firefox,webkit}-{dev,prod}.json`.
- `node scripts/toolchain-ssr-hydration.mjs --engines chromium,firefox,webkit`
  → **3/3 PASS**. Production SSR returned the populated document, hydration adopted
  the server DOM without duplicating its 106-element tree, the app remained
  interactive, and no console errors occurred. The dev SSR regeneration check also
  passed. Report: `benchmarks/results/toolchain/ssr-hydration.json` (actual mode
  `prod` for the browser phase, as implemented by this harness).

### Negative control (discrimination proof)

The harness was backed up, the renderer was constructed with
`createRenderer({ domAdapter, managedStyles: false })`, and the run repeated. Only
`clientOnlyMountInstallsSheet` and `clientOnlyThemeFlipRepointsTokens` failed; the
SSR-hydration checks still passed. The harness was then restored and re-verified
green. This shows the harness detects the C1 defect precisely rather than
reporting a blanket failure.

### Test counts after the change

Current run (`turbo run test`, 52/52 tasks):

| Package | Tests | Package | Tests |
|---|---|---|---|
| `@streetui/core` | 93 | `@streetui/cli` | 113 |
| `@streetui/renderer` | 302 | `@streetui/state` | 98 |
| `@streetui/forms` | 51 | `@streetui/context` | 10 |
| `@streetui/dsl` | 32 | `@streetui/scheduler` | 15 |
| `@streetui/router` | 66 | `@streetui/runtime` | 6 |
| `@streetui/devtools` | 85 | `@streetui/events` | 16 |
| `@streetui/testing` | 50 | `@streetui/dom` | 51 |
| `@streetui/compiler` | 19 | `@streetui/graph` | 27 |
| `@streetui/i18n` | 17 | `@streetui/benchmarks` | 7 |
| `streetui` | 28 | | |

Examples: dashboard 68, website 71, `streetjs-website` 73, showcase 45, stress 35,
account 10, docs 9, data 6, ssr 7, full-app 5, performance 6, basic 12.
`renderer` includes the 8 new managed-styles tests and 11 theme tests.

### Public API delta (evidence-based)

- Runtime umbrella exports: **255 → 257**, adding `installClientStyles` and
  `synchronizeClientStyles`. **Nothing was removed or renamed.**
- `streetui/server` gains 13 styling exports (listed under C5); the subpath now
  inventories 21 values.
- `@streetui/renderer` gains `installClientStyles`, `synchronizeClientStyles`,
  `ClientStylesResult`, `InstallClientStylesOptions`.
- `@streetui/forms` gains `FormModel`, `FormKey`, `FormFieldValue`,
  `SubmitResult`, `AsyncValidator`, `SyncValidator`.
- Under the umbrella `streetui` entry, the inventory classifies 12 styling/
  diagnostic names as values instead of types: `DeepPartial`,
  `DiagnosticContext`, `DiagnosticSink`, `ErrorReport`, `ErrorReportOptions`,
  `RenderStylesOptions`, `StyleBand`, `ThemeTokenDef`, `ThemeTokens`,
  `TokenLeaf`, `TokenRefs`, `TokenTree`. Cause: tsup's declaration bundler emits
  the re-export clause for the new shared `server-*.d.ts` chunk without inline
  `type` modifiers, whereas the old single-clause output carried them (baselines
  `m15-15-verify-3.3.1` and `m17cmp/base` both show the earlier 347 values / 163
  types root entry). This is **not** a surface loss and **not** consumer-visible:
  - all 12 are still declared as types and still resolve from the packed package
    in both plain and `import type` forms (`scripts/m18-c5-packed-check.mjs`);
  - `verbatimModuleSyntax` consumers already had to use `import type` for them
    before M18 — the published 3.3.1 baseline tarballs fail with the same TS1484
    (verified), so no new migration is required;
  - the runtime key set is unchanged apart from the two added exports, so no
    code path gains a runtime value.

## Limitations

- **GitHub Actions remains BLOCKED** (account billing lock). All evidence is
  `local-workspace` / `local-packed`.
- `ReturnType<typeof createForm>` is not a portable form type (see C6); name the
  model explicitly, or read fields at `Field<unknown>` precision.
- 12 umbrella styling/diagnostic names are inventoried as values rather than
  types because of a tsup declaration-bundling artifact. They remain usable as
  types and `verbatimModuleSyntax` behaviour is unchanged from published 3.3.1,
  so consumers need no migration; only the inventory classification moved.
- Reactive ARIA attributes are still unsupported; docs now say so (C8).
- `docs/ROADMAP.md` tracks M18 by reference only; the register above is
  authoritative.
- The original nine-issue artifact was never recovered, so C1–C9 are a
  source-derived replacement register.
