# Changelog

All notable changes to StreetUI are recorded here. The project follows
[Semantic Versioning](https://semver.org/): the version shared by every public
package is a single coordinated number, and from 1.0.0 onward the public API is
governed by the stability policy in [`docs/api-v1.0.md`](./docs/api-v1.0.md).

## 3.4.0 — 2026-12-05

**Release candidate.** This minor release combines the M16 framework
corrections, M17 controls/forms, M18 UI foundation integrity, and M19 release
readiness work. No intentional public API removal or rename. Publication, npm
promotion and GitHub CI evidence are recorded in
[`docs/toolchain/m19-report.md`](./docs/toolchain/m19-report.md) only after they occur.

### M19 release readiness

- Registry reconciliation now requires the published tarball's SHA-512 integrity
  to match the preserved candidate, so same-version/different-content can never
  be classified as `MATCH` or skipped during a resume.
- `scripts/promote-packages.mjs` adds dry-run, exact-candidate reconciliation,
  ordered dist-tag promotion, idempotent recovery, and post-promotion checks.
- `toolchain-registry-e2e.mjs --version` now targets the requested CLI version,
  allowing acceptance of `3.4.0@next` while `latest` remains unchanged.
- External-install and packed SSR/type proofs can reuse the exact candidate
  tarball directory instead of silently repacking a different artifact.
- Integration onto current main adds the missing playground `@types/node`
  development declaration and restores the website's stable `#brand` contract
  and home-route metadata after the remote redesign.

### M18 UI Foundation Integrity (2026-12-04)

**Additive corrections only** — source changes verified locally, nothing
published by this milestone. The coordinated version remains `3.3.1`; nothing was
removed or renamed, no package or subpath was added. Two runtime umbrella exports
were added (`installClientStyles`, `synchronizeClientStyles`: 255 → 257 keys).
Full record: [`docs/roadmap/m18-ui-foundation-integrity.md`](./docs/roadmap/m18-ui-foundation-integrity.md).

The original nine-issue review artifact was not recoverable. The user authorized
a replacement register (C1–C9) built from current source evidence; it is **not**
the recovered original.

#### Added

- **The renderer now owns the stylesheet.** `mount()` and `hydrate()` ensure one
  `<style data-streetui-css>` block exists, so client-only apps get token CSS and
  rules without an application-specific injector. On hydration a server-emitted
  block is adopted (identities seeded, text never overwritten); repeated installs
  and multiple mounts share one block; an empty registry installs nothing.
  Opt out with `createRenderer({ managedStyles: false })`.
- **`installClientStyles()` / `synchronizeClientStyles()`** and their result types
  are exported from `@streetui/renderer` and the `streetui` umbrella.
- **Missing token declarations are diagnosed.** A sheet that references known
  `var(--…)` tokens it does not declare reports once per distinct set through the
  diagnostic sink (new `styleDiagnostics` renderer option).
- **`streetui/server` exports the SSR styling surface**: `renderStyles`,
  `RenderStylesOptions`, `createThemeTokens`, `tokens`, `styleRegistry`,
  `StyleRegistry`, `ThemeTokenDef`, `ThemeTokens`, `TokenTree`, `TokenRefs`,
  `TokenLeaf`, `DeepPartial`, `StyleBand`.
- **`FormModel` / `FormKey` / `FormFieldValue` / `SubmitResult` /
  `AsyncValidator` / `SyncValidator`** are exported from `@streetui/forms`.

#### Fixed

- **A fresh client mount rendered unstyled.** Styles are now installed by the
  renderer itself; SSR entries that omitted `renderStyles()` (performance app, SSR
  document, all 10 CLI templates) now emit the sheet, and app-level injectors in
  the website/streetjs/stress examples were removed.
- **Token identity depended on key insertion order.** Identity is now computed
  from a recursively sorted canonical tree, so identical token sets produce one
  ID, one CSS block, and one registry entry.
- **`reset()` dropped default token declarations that surviving rules still
  referenced**, leaving dangling `var(--…)` refs. Declarations are retained and
  restored on serialization; an empty registry still serializes to `''`.
- **`theme({ choice: 'system' })` ignored OS changes.** A `(prefers-color-scheme:
  dark)` listener (with an `addListener` fallback) now updates the theme until
  `dispose()`; explicit choices still ignore OS changes.
- **A throwing `localStorage.getItem` crashed theme creation.** The read itself is
  guarded, falling back to the default/memory value.
- **`createForm` rejected named interfaces.** The constraint is now structural
  (`FormModel = object`), so `interface Values { email: string }` works with no
  index signature and no `any`. `ReturnType<typeof createForm>` is documented as
  not portable (`Form<object>`, and fields lose precision); name the model instead.
- **`createThemeTokens` had the same index-signature defect.** `TokenShape<T>` is
  a recursive structural constraint, so named light/dark interfaces are accepted
  while non-token leaves are still rejected.
- **Docs corrected:** `a11yIds` now documents `ariaExpanded` as static-only, and
  `docs/architecture/styling-system.md` states the real band order
  (tokens → base → responsive → state → variant), the mount/hydrate lifecycle, and
  the actual public signatures.

#### Changed

- 12 styling/diagnostic names (`DeepPartial`, `DiagnosticContext`,
  `DiagnosticSink`, `ErrorReport`, `ErrorReportOptions`, `RenderStylesOptions`,
  `StyleBand`, `ThemeTokenDef`, `ThemeTokens`, `TokenLeaf`, `TokenRefs`,
  `TokenTree`) are now inventoried as umbrella *values* rather than types. This is
  a tsup declaration-bundling artifact for the new shared `server-*.d.ts` chunk,
  not a surface change: they still resolve as types (verified from the packed
  tarballs), and `verbatimModuleSyntax` consumers already needed `import type` for
  them in published 3.3.1. No migration required.

#### Verified

- `turbo run typecheck` **52/52**, `turbo run test` **52/52** across 35 packages;
  `eslint packages apps examples` clean; `node --test scripts/lib/*.test.mjs`
  42/42; `ci-workflow-audit` 258 assertions; `release-check` 0 warnings;
  `apply-publish-metadata --check` up to date; `dependency-audit` 0 policy defects;
  `api-inventory` 711 values / 476 types / 23 subpaths; template audit PASS ×10.
- New real-browser harness `scripts/toolchain-managed-styles.mjs`:
  chromium + firefox + webkit × dev + prod → **6/6 verified, 0 failed**, with a
  negative control (`managedStyles: false`) that fails exactly the two
  client-only checks and nothing else. The general browser acceptance harness
  also passed 6/6 (all three engines × dev/prod), and SSR/hydration passed 3/3
  with server-DOM adoption, no duplicate tree, interactivity, and clean consoles.
- `local-packed`: 19 tarballs packed and verified at 3.3.1, consumer smoke passed
  (ESM, CJS, CLI create→build→dev SSR, strict NodeNext), and
  `scripts/m18-c5-packed-check.mjs` proves `renderStyles` resolves from
  `streetui/server` in a strict external install and that the 12 inventory-relabelled
  umbrella type names still resolve as types.

#### Known limitations

- `ReturnType<typeof createForm>` yields `Form<object>`; name the form model
  explicitly (`Form<MyValues>`).
- Reactive ARIA attributes remain unsupported; the docs now say so.
- GitHub Actions remains **BLOCKED** by the account billing lock; all evidence
  above is `local-workspace` / `local-packed`.

### M17 UI Controls and Forms Completion (2026-12-03)

**Additive only** — source changes verified locally, nothing published by this
milestone. The coordinated version remains `3.3.1`; no public value export was
added, removed, or renamed (the umbrella runtime export set is unchanged at 255
keys), and no package or subpath was added. Six new semantic node types
(`textarea`, `select`, `option`, `checkbox`, `radio`, `label`) are internal to
the graph format and are reached only through new builder methods.

#### Added

- **Five native form controls** through the existing DSL → graph → renderer
  pipeline: `textarea()`, `select()` with child `option()` nodes, `choice()`
  (checkbox), `radio()`, and `label()` (text and builder forms). Each is a real
  graph node, so it mounts, hydrates, and server-renders positionally with no raw
  HTML. `checkbox`/`radio` are composites
  (`<label><input …><span>label</span></label>`) so they have an accessible name
  without id juggling. `textarea` writes its value as element text, never a
  `value` attribute. `change` payloads are derived per node type: `string` for
  `input`/`textarea`/`select`, `string[]` for a `multiple` select, and `boolean`
  for `checkbox`/`radio` — the existing `input()` contract is unchanged.
- **`FormValues` widened to `Record<string, unknown>`** with a per-field
  `Field<V = string>` generic, so `createForm<{ name: string }>` still yields
  `Signal<string>` while boolean and array fields keep their real types.
- **Async validators** (`SyncValidator<V>` / `AsyncValidator<V>` / `Validator<V>`)
  with per-field `pending` / `asyncError` and monotonic last-run-wins
  supersession mirroring `resource()`; a rejected validator becomes
  `'Validation failed'`, never a crash. Programmatic writes do not trigger async
  checks; `submit()` recomputes them first.
- **Full submission lifecycle**: `SubmitStatus` gains `'validationFailed'`,
  `submit()` returns a `SubmitResult<T>` discriminated union, and concurrent
  submissions share one in-flight run so `onSubmit` executes exactly once.
- **`dirty` compares flat arrays by value** (length + element `Object.is`), so an
  equal array no longer marks a field dirty.

#### Fixed

- **A `<select>` emitted an invalid `value="…"` attribute in SSR.** `value` is a
  JS property on `<select>`; the initial choice is expressed by `selected` on an
  `<option>`. The server serializer now suppresses it, like `<textarea>`.
- **A bound `<select>` lost its initial selection when the value was reactive.**
  The static-SSR plan collapsed static `<option>` subtrees into opaque raw HTML,
  so the select could not mark the matching option `selected`. `<option>`
  subtrees are no longer collapsed, keeping the SSR selection deterministic.
- **A second `submit()` in the same tick observed the first (settled) run.** The
  invalid path now releases the double-submit guard synchronously, so a resubmit
  after fixing fields runs a fresh attempt.

#### Documentation

- Rewrote `docs/forms.md`: the five controls with runnable snippets,
  `FormValues` widening and `Field<V>`, async validation and staleness, the
  `SubmitResult` / `status` lifecycle, and the `dirty` array caveat. Fixed the
  documented `error` type (`string | undefined`, not `string | null`).
- Extended `docs/components.md` with the new builders and noted the composite
  nature of `choice`/`radio` and both `label()` forms.
- Updated `docs/roadmap/m16-framework-completion.md` (Forms and Form controls
  PARTIAL → COMPLETE) and `docs/README.md`.

#### Verified

- New tests: 12 DSL, 26 renderer (Stage 1), 4 compiler, 20 forms (Stage 2) plus
  the dashboard adoption tests; `turbo run test --concurrency=1` 52/52 and
  `turbo run typecheck` 52/52 across 35 packages; `eslint packages apps examples`
  clean; `node --test scripts/lib/*.test.mjs` 42/42; `ci-workflow-audit` 252
  assertions; `release-check` 0 warnings; `api-inventory` unchanged values.

#### Known limitations

- `dirty` compares nested objects by identity; construct a new object only when
  it really changed.
- Form-level cross-field validation is still out of scope (a validator sees one
  field value).
- GitHub Actions remains **BLOCKED** by the account billing lock; all evidence
  above is local-workspace.

### M16 Framework Completion (2026-12-03)

**Additive corrections only** — source changes verified locally, nothing
published by this milestone. The coordinated version remains `3.3.1`; no public
export was removed or renamed, no package or subpath was added, and no new node
type was introduced. Full capability record:
[`docs/roadmap/m16-framework-completion.md`](./docs/roadmap/m16-framework-completion.md).

#### Added

- **`input()` native form attributes** — `name`, `required`, `autoComplete`,
  `min`, `max`, `step`, and `inputMode` are accepted and written to the DOM, so
  inputs participate in native `FormData`, autofill, and password managers.
- **`resource({ retry })`** — bounded attempts with exponential backoff, an
  optional `maxDelayMs` cap, full jitter, and a `retryOn` predicate. A
  self-initiated abort is never retried; `refetch()`/`watch` changes cancel a
  pending backoff; `dispose()` clears timers. Omitting `retry` keeps the previous
  single-attempt behaviour exactly.
- **Router `meta`, `redirect`, `beforeEnter`** — static per-route metadata is
  surfaced on `RouteMatch.meta` and `RouteContext.meta`; `redirect` replaces
  navigation before the builder runs; `beforeEnter` may abort (`false`) or
  redirect (string) with a bounded, loop-detecting chain. Both stay optional so
  hand-built `RouteContext`/`RouteMatch` literals continue to compile. When a
  guard aborts or a redirect chain exceeds its limit, the URL and `currentRoute`
  are rolled back to the route that is actually mounted, so `isActive()` and the
  address bar never disagree with the rendered outlet.

#### Fixed

- **A statically `disabled` input rendered enabled at first paint.** The DSL
  accepted `disabled` but the renderer skipped it on mount and in SSR, applying
  it only after a bound signal changed. The input mount branch now applies it
  alongside the existing button path.
- **A guard abort left the router showing one route and reporting another.**
  `beforeEnter` ran after the location was committed, so returning `false` — or
  exhausting the redirect-chain limit — left `currentRoute`, `history` and
  `isActive()` on the blocked path while the outlet still rendered the previous
  route. The router now restores the last mounted location with a `replace`.

#### Documentation

- Added `docs/roadmap/m16-framework-completion.md`, the authoritative
  evidence-backed capability record; marked `framework-capability-audit.md`,
  `component-model-audit.md`, and `interaction-platform-audit.md` as superseded.
- Corrected `ssr.md` (document head / `renderHead`), `forms.md` (input
  attributes and the honest control scope), `components.md`, `data.md`
  (`resource` retry vs HTTP retry), and `routing.md` (guards, redirects, meta).

#### Verified

- 36 new tests (12 renderer, 13 state, 10 router, 1 performance-app), all green;
  `turbo run typecheck` clean across 35 packages; `eslint packages apps examples`
  clean; `node --test scripts/lib/*.test.mjs` 42/42.
- Packed and verified 19 tarballs at 3.3.1 and compiled the strict NodeNext
  consumer against them; `api-inventory` still reports 23 subpaths and 11
  `@streetui/router` values, so nothing was added to the public surface.

#### Known limitations

- GitHub Actions remains **BLOCKED** by the account billing lock.
- `dependency-audit.mjs` was run with a reachable registry, so its four network
  sub-checks are real results: frozen install, dedupe and licenses **ok**;
  `pnpm audit` reports 32 advisory occurrences (3 low, 19 moderate, 5 high, 5
  critical). All of them resolve through root dev tooling or an example — none
  reaches a published package's runtime dependencies. They are reported, not
  auto-fixed, per the script's contract.
- A whole-graph `turbo run test` needs `--concurrency=1`; the default parallel
  run races the `build` task against consumers of the same `dist/`. Serialized,
  it passes 52/52.

## 3.3.1 — 2026-11-28

Published to npm `latest`. Supersedes `3.3.0`.

### Fixed

- **Source constants corrected to 3.3.1** — `VERSION` in `packages/streetui/src/version.ts` and
  `CLI_VERSION`/`FRAMEWORK_VERSION` in `packages/cli/src/index.ts` were at `3.2.2`
  while package manifests read `3.3.0`, causing version mismatch errors in the release
  pipeline. Tests now derive expected values from manifests instead of hardcoding.
- **Release pipeline strengthened** — `scripts/lib/release-versions.mjs` (SSOT for version
  invariants with `collectVersionEvidence` and `versionFindings`), `scripts/release-build.mjs`
  (source-constant and generated-artifact gates), `scripts/release-check.mjs` (version
  evidence in manifest, initializer drift → error), `scripts/pack-tarballs.mjs` (pre-deletion
  version gate), `scripts/verify-tarballs.mjs` (all-19 enforcement, tarballs.json cross-check,
  release-manifest cross-check), and `scripts/publish-packages.mjs` (verify + consumer smoke
  preconditions) now enforce version alignment across all 19 coordinated packages.

### Added

- `scripts/consumer-smoke.mjs` gains `--target packed|npm`, `--version <v>`, and `--output <path>`
  flags for flexible mode selection and version verification.
- `scripts/reconcile-registry.mjs` for comparing live npm registry state against a local
  candidate baseline with per-package classification (MATCH, VERSION_MISMATCH,
  INTEGRITY_MISMATCH, PACKAGE_CONTENT_MISMATCH, MISSING_EXPORT, MISSING_DECLARATION,
  MISSING_FILE, REGISTRY_UNAVAILABLE).
- `--version` override added to `toolchain-registry-smoke.mjs`, `toolchain-registry-e2e.mjs`,
  and `toolchain-registry-compat.mjs` so a workspace can target a different published version.

## 3.3.0 — 2026-11-26

Published. Superseded by `3.3.1`.

### Fixed

- **`streetui/testing` referenced an undeclared `streetui/diagnostics`.** The
  declaration bundler emitted `export * from 'streetui/diagnostics'` while the
  manifest declared no such subpath, so an external consumer importing
  `streetui/testing` failed to typecheck. `streetui/diagnostics` is now a real
  entry point (source, tsup entry, declaration inlining, manifest subpath, and a
  `REQUIRED_SUBPATHS` pin); `scripts/consumer-smoke.mjs` compiles a strict
  NodeNext consumer to keep it fixed.
- **`api-inventory.mjs` covered 17 packages and no subpaths.** It now derives its
  package list from the release-set SSOT, walks every declared `exports` subpath,
  classifies bin-only packages, and fails on a missing declaration target or a
  package-name mismatch.
- **Harness exit codes could be green without a verified scenario.** Every
  maintained Playwright harness now decides its exit code through
  `scripts/lib/harness-status.mjs`: `FAIL`/`ERROR`/unknown/mismatch → 1, a
  requested engine/mode with no record → 1, and `BLOCKED`-only coverage → 0
  locally but 1 under CI or `--require`.
- **Preview SPA fallback 404'd client-only builds.** `startPreview` fell back to
  `index.html` only when no manifest existed; a client-only build writes both, so
  `/` returned 404. The fallback is now `options.spaFallback ?? hasIndex`, with a
  regression test.
- **The Playground could never launch WebKit.** `AutomationManager.connect()`
  passed `args: ['--no-sandbox']` to every engine, but that is a Chromium flag:
  WebKit exited during startup (`Target page, context or browser has been
  closed`), so every WebKit agent session was BLOCKED while WebKit worked through
  the shared launcher. Launch args are now engine-specific, and
  `toolchain-agent-visual-e2e.mjs` verifies WebKit end to end.
- **The dashboard documented the wrong environment variable.** `data.ts` named
  `STREETUI_DASHBOARD_API_URL` while the implementation used
  `STREETUI_PUBLIC_DASHBOARD_API_URL`.

### Harness and evidence fixes (not published code)

- **`--engines` was silently ignored.** Harnesses that parsed only `--engine`
  dropped `--engines` and still exited 0, so an engine the caller requested
  produced no record and no failure. One shared parser
  (`enginesFromArgv`/`modesFromArgv`/`assertNoUnknownSelectionFlags` in
  `scripts/lib/browser-engines.mjs`) now accepts both spellings and rejects
  unknown selection flags; `ci-workflow-audit.mjs` forbids inline argv parsing.
- **Evidence artifacts now declare their own evidence target**
  (`local-workspace`, `local-packed`, `npm-registry`) instead of relying on a
  reader to infer it.
- **Registry network outages are BLOCKED, not product failures.** The registry
  smoke harness preserves npm timeout/reset/DNS diagnostics and classifies them
  through `isNetworkError`; a real assertion or lifecycle failure remains FAIL.
- **The diagnostics consumer example is executed, not merely imported.** The
  packed-consumer gate runs it through ESM, CJS, and strict TypeScript, and the
  public API suite imports it from `streetui/diagnostics`.
- **A relative `--tarballs` path was passed to `npm install` in a temp project**,
  which npm read as a GitHub SSH spec. It is now resolved against the caller's
  working directory and validated up front.

### Added

- `scripts/lib/harness-status.mjs`, `scripts/lib/perf-stats.mjs` and their unit
  tests; `scripts/dependency-audit.mjs`; a `test:scripts` script.
- Sampled performance measurement (`--warmup` default 5, `--samples` default 20)
  with raw observations and cold/warm phases kept separate.
- The dashboard's server-only Bearer client (`createServerDataSource`), read
  retry with `Retry-After`, CRUD-and-refetch, multipart upload, real-socket tests
  (`http-e2e.test.ts`, `http-patterns.test.ts`), and
  `docs/toolchain/http-integration.md`.

### Changed (documented behaviour, not a silent change)

- **`mutation` cancellation contract.** A newer `mutate()` on the same instance
  supersedes and aborts the in-flight run (last-run-wins for state and
  callbacks); independent instances stay concurrent; each live run receives a
  fresh `MutationRunContext { signal }`; a cancelled run never resolves into a
  false `success`. HTTP abort cancels client waiting only — it is **not**
  server-side rollback. Documented in `packages/state/README.md`.

## 3.2.2 — Node 18 SSR fix and release-integrity hardening (2026-11-24)

**Published to npm: all 19 packages at `latest: 3.2.2`.** Verified from the real
registry on Node 18, 20, 22 and 24.

The `3.2.1` release shipped a release pipeline with no working gates, which is
why a Node 18 SSR defect reached consumers while `engines.node` was `>=18.0.0`.

### Fixed

- **Release pipeline could not have shipped a correct release.** Nine defects in
  the release scripts are fixed; each one was verified by running the real
  script, not by inspection:
  - The CI release gate passed `--release-version "$(node -p require('./package.json').version)"`
    while the root manifest was `3.1.0` and the packages were `3.2.1`, so the
    gate failed on every run for a reason unrelated to the code. The gate no
    longer derives the version from the root manifest, and `release-check.mjs`
    now fails when the root manifest disagrees with the coordinated release.
  - `apply-publish-metadata.mjs` replaced `exports` wholesale, dropping
    `streetui` `./server`, `./testing`, `./package.json` and `@streetui/compiler`
    `./diagnostics`, and dropped `templates` from `files`. It is now additive and
    refuses to remove a declared subpath.
  - Five scripts each carried their own public-package list (18/19/17/18/18).
    `scripts/lib/public-packages.mjs` is now the single source of truth.
  - `create-streetui` was packed but never published: the tarball regex could not
    match its name and it was absent from the publish order. It is now in the
    release set, ordered last, with `license: Apache-2.0` and a concrete CLI
    dependency.
  - `pack-tarballs.mjs` never built, so stale `dist/` could ship (this is exactly
    how 3.2.0 shipped declaration-less tarballs). Packing now fails when `dist/`
    is older than `src/`, and `release-build.mjs` asserts every declared
    `.d.ts`/`.d.cts` exists.
  - `release-check.mjs` never verified that declared targets exist on disk. It
    now checks `main`, `module`, `types`, every `exports` condition target, every
    `bin` entry, and required subpaths and `files` entries.
  - `consumer-smoke.mjs` excluded the CLI, so the Node 18 defect was structurally
    undetectable. It now installs all 19 tarballs offline and drives the
    installed CLI through `create` → `build` → `dev`.
  - The SSR runner ignored `ResolvedImport.format`, emitting CommonJS
    dependencies as ES modules into a `type: module` cache. It now reports a
    build problem naming the package instead of producing an unloadable cache.
- **`turbo` could not build the workspace.** `apps/playground` (a first-commit
  pipeline demo) and `packages/playground` (the real Playground the CLI resolves)
  both declared `@streetui/playground`, so every `pnpm build|test|typecheck` died
  with `Failed to add workspace ... it already exists`. The demo is renamed
  `@streetui/playground-demo`.
- **`pnpm install --frozen-lockfile` could not succeed.** The lockfile was
  missing the `examples/streetui-dashboard` importer, missing the
  `packages/playground` importer, and stale after the version bump.
  `packages/playground` also declared `@codemirror/lang-typescript`, which does
  not exist on npm, while importing `@codemirror/lang-javascript`, which was
  undeclared.
- `packages/streetui/src/api-experience.test.ts` had a latent typecheck error
  (an `onSubmit` callback returning a value the signature forbids).

### Added

- `scripts/release-build.mjs` — builds every public package and asserts the
  declarations it advertises exist.
- `scripts/verify-tarballs.mjs` — extracts all 19 packed tarballs and verifies
  declared targets, absent `workspace:`/`file:` protocols, required subpaths,
  license policy, and lockstep versions.
- `scripts/toolchain-node-matrix.mjs` rewritten (`streetui-node-matrix/v2`):
  parameterised `--versions`, `--target npm|packed`, `--version`; records the
  artifact version, and adds SSR regeneration after a source edit and production
  `start` coverage. An unavailable Node version is BLOCKED, never PASS.
- CI now runs `release:meta:check`, `release:pack`, `release:verify`,
  `release:smoke`, and a packed-artifact matrix job on Node 18/20/22/24.
- `pnpm run release:build`, `release:meta:check`, `release:verify`.

### Verified

- Packed artifacts: 19 tarballs at `3.2.2` pass `verify-tarballs.mjs`.
- Node matrix on packed artifacts: Node 18.20.8, 20.20.2, 22.23.5, 24.18.0 all
  pass install → `--version` → scaffold → build → doctor → dev SSR → SSR
  regeneration after an edit → production `start`.
- Consumer smoke: all 19 tarballs installed offline (no workspace symlinks), ESM
  SSR, CJS SSR, and the installed CLI's `create` → `build` → `dev` flow.
- Workspace: `pnpm install --frozen-lockfile` succeeds; monorepo typecheck 52/52
  tasks; eslint clean; CLI typecheck + 111 tests.
- **WebKit 26.6 is now verified** (previously BLOCKED on host libraries): dev and
  prod browser scenarios, axe-core 0 violations across 7 routes, and
  SSR/hydration with dev regeneration all pass. The missing system libraries were
  extracted into the Playwright bundle's own `sys/lib`, so no system packages and
  no sudo were needed. `browser-validation.yml` gained a WebKit job.

### Fixed (harnesses)

- `toolchain-browser-tests.mjs` documented `--mode both` but silently ran prod
  only; it now expands to `dev` and `prod`.
- `toolchain-a11y-axe.mjs` mapped every non-Firefox engine to Chromium, so
  `--engines webkit` would have audited the wrong browser.

### Known limitations

- CI status is unverifiable from this environment: `gh run view` reports "The job
  was not started because your account is locked due to a billing issue". The
  workflow changes are verified locally only.


## Unreleased — M13 Production Hardening (2026-11-23)

**Milestone — code complete, verified locally; no packages published by this milestone.**

### Added

- `examples/streetui-dashboard/src/http-data.ts` — a real HTTP data source
  implementing the new `DataSource` contract through `createClient({ baseUrl })`.
  Selected by `STREETUI_PUBLIC_DASHBOARD_API_URL`; unset keeps the mock source.
  Non-2xx responses surface as `HttpError`, and payloads that do not match the
  expected shapes are rejected with a descriptive error instead of a `TypeError`
  in the renderer.
- Dashboard tests: `src/http-data.test.ts` (14 tests: request mapping, abort
  propagation, `HttpError`, malformed payloads, loading/error/retry,
  refetch-keeps-data, stale-response race, dispose-aborts) and
  `src/http-e2e.test.ts` (5 tests: a live `node:http` API driving real SSR).
- `scripts/toolchain-a11y-axe.mjs` — axe-core audit of the dashboard on
  Chromium and Firefox across 7 routes.
- `scripts/toolchain-node-matrix.mjs` — Node 18/20/22/24 matrix (install,
  scaffold, build, doctor, dev server) against a packed worktree CLI.
- `scripts/toolchain-ssr-hydration.mjs` — SSR markup, DOM adoption during
  hydration, interactivity, state island, and dev SSR cache regeneration.
- `docs/toolchain/m13-report.md` — full findings, evidence, and limitations.

### Fixed

- **Node 18 SSR dev server.** The SSR runner copied dependency `.js` files but
  not their `package.json`, so Node 18 (no ESM syntax detection) treated them as
  CommonJS and failed with `Named export 'compile' not found`. Dependency
  package manifests are now emitted at their mirrored paths, using the relative
  path rather than the module-output helper that rewrites extensions (which had
  turned `package.json` into `package.js`). Regression test added.
- **SSR rebuild diagnostics.** A module that fails to transform previously
  surfaced as `Cannot find module '<cache>/src/app.js'`; the runner now reports
  the first real diagnostic (file + syntax problem).
- `scripts/toolchain-browser-tests.mjs` — a missing OS library is now recorded
  as BLOCKED (with the library named) instead of ERROR.

### Verified

- Accessibility: 0 axe-core violations on Chromium and Firefox across 7 routes.
- Node: 18, 20, 22, 24 all pass install → scaffold → build → doctor → dev server.
- SSR + hydration: server content present with JavaScript disabled; all probed
  server nodes adopted (no duplicated tree) and interactive after hydration on
  Chromium and Firefox; dev SSR regeneration verified.
- Docker: production image builds, reports `healthy`, serves every route, and
  stops gracefully (exit 0, no OOM).
- Preservation: CLI typecheck + 109 tests, dashboard typecheck + 32 tests,
  eslint clean, browser harness (Chromium/Firefox × dev/prod), HMR harness,
  security suite 7/7.
- Performance baseline recorded: 601 ms dev cold start, ~61 ms HMR broadcast
  (60 ms watcher debounce floor), 393 ms production build.

### Known limitations

- WebKit was BLOCKED at the time of this milestone: the host lacked
  `libevent-2.1.so.7` and other system libraries. **Resolved in M14** — the
  libraries are extracted into the Playwright bundle and WebKit 26.6 now passes
  browser, a11y and SSR/hydration verification.
- The Node 18 fix is in the worktree only; npm `@streetui/cli@3.2.1` still fails
  Node 18 SSR until a new release is published.

## Unreleased — M12 Developer Adoption, Ecosystem and Production Readiness (2026-11-22)

**Milestone — code complete, verified locally; no packages published by this milestone.**

### Added

- `examples/streetui-dashboard` — production-oriented SaaS admin dashboard
  (routes, typed components, resources, validated forms, theming, populated
  SSR, 13 tests, Dockerfile) with documented demo-data and auth integration
  points.
- `scripts/toolchain-external-developer-e2e.mjs` — full external developer
  acceptance test (install published packages → build → SSR → real browser
  interactions → screenshots → console/error checks) verified on Chromium and
  Firefox.
- `scripts/toolchain-template-audit.mjs` — create/typecheck/build audit for all
  10 starter templates.
- `packages/streetui/src/api-experience.test.ts` — representative public API
  tests for external TypeScript developers.
- Documentation: `docs/README.md` task-oriented index,
  `m12-onboarding-audit.md`, `m12-deployment.md`, `m12-compatibility.md`, and
  `m12-report.md`.
- Community readiness: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`,
  issue/PR templates, and `docs/ROADMAP.md`.

### Fixed

- `todo` template: missing `derived` import in `src/app.ts`.
- `interactive` template: unsupported `min`/`max` input options replaced with
  range clamping in `onChange`.

### Verified

- All 10 starter templates pass create → typecheck → build.
- Dashboard: 13 unit/SSR tests, strict typecheck, production build, populated
  SSR (`of 24 users`).
- External developer acceptance test: all steps pass on Chromium and Firefox
  with zero console/runtime errors.
- M10/M11 agent suites and external-install verification still pass; npm
  3.2.1 verified with declarations for all 11 D-1-affected packages.

## 3.2.1 — TypeScript declaration packaging fix (2026-11-19)

**Corrective release — no feature changes.** All 18 public packages published
to npm at 3.2.1.

### Fixed

- The 3.2.0 tarballs for `@streetui/{core,events,scheduler,state,runtime,
  renderer,dom,forms,context,devtools,testing}` were packed from stale `dist/`
  outputs and shipped **without the `index.d.ts` / `index.d.cts` declaration
  files their manifests referenced**, so TypeScript consumers saw `TS7016`
  (implicit `any`). All 11 packages are rebuilt and repacked with complete
  declarations; every 3.2.1 tarball is verified to contain both declaration
  files. `streetui` and `@streetui/cli` are republished at the same coordinated
  version to keep the release set consistent.

## 3.2.0 — Visual Browser Verification and Agent Automation (M11, 2026-11-19)

**Toolchain milestone — all 18 public packages published to npm at 3.2.0 on 2026-11-19.**
An AI agent can now open a StreetUI app in a real browser, see what rendered,
interact with it, capture real screenshots, detect problems, fix them, and
verify the result — all through StreetUI's own tooling.

### Added

- Optional Playwright browser automation provider in the Playground (lazy,
  development-only, never a runtime dependency): real browser sessions with
  engine/viewport selection and a real-binary cache fallback.
- Real PNG screenshots: viewport/full-page, custom viewport sizes, IHDR-derived
  dimensions, id-based binary retrieval, capped per-session storage, and cleanup
  on shutdown. No screenshot is ever fabricated; unavailable providers return
  `E_AUTOMATION_UNAVAILABLE`.
- Browser interaction API (`/api/browser/interact`): click, type, fill, select,
  press, submit, scroll, navigate, reload, resize, waitForSelector,
  waitForNavigation, waitForStable, and `evaluate`, with structured results and
  error codes (`E_ELEMENT_NOT_FOUND`, `E_NAVIGATION_FAILED`, …).
- Structured visual inspection (`/api/browser/inspect`): URL/title/route,
  viewport and document dimensions, bounded visible text and element geometry,
  console/runtime/failed-request counts, broken images, empty-app-root and
  off-viewport warnings, and screenshot references.
- Multi-client browser sessions: client listing, explicit `clientId` targeting
  (`E_CLIENT_REQUIRED`, `E_CLIENT_NOT_FOUND`), per-client console/errors, and
  safe client disconnect/expire.
- Lifecycle events: `session_ready` (once), `browser_connected` /
  `browser_disconnected` (HMR and automation clients, with `clientId`), and
  `preview_inspected` after real inspections.
- `scripts/toolchain-agent-visual-e2e.mjs` acceptance harness and
  `docs/toolchain/m11-*.md` documentation set.

### Changed

- Every JSONL event now has a **non-empty `sessionId`**, resolved at the session
  boundary (the old `sessionId ?? ''` fallbacks are gone), plus unique `eventId`.
- Browser operations no longer silently target the first connected client when
  several are connected.

### Fixed

- Control API robustness: JSON responses are serialized before headers are
  written and error paths no longer double-send (previously a non-serializable
  `evaluate` result could crash the dev server with `ERR_HTTP_HEADERS_SENT`).
- Playground argv parsing for `--session-id`; stale playground verification
  harnesses now wait for `session_attached` instead of a removed event, and the
  security harness no longer passes vacuously on timeout.

### Security

- Screenshots are confined to `<project>/.streetui-cache/screenshots/<sessionId>/`
  and retrieved only by generated id (no path input); capped and deleted on
  shutdown. Automation is serialized, time-limited, isolated per session, and
  terminated on disconnect/stop. Existing localhost/auth/path/buffer rules are
  preserved.

### Verified (this environment)

- M11 acceptance E2E: **VERIFIED on Chromium and Firefox** (22 steps each:
  inspection, real PNG signature + dimensions, interactions, `hmr_applied` with
  visible CSS and preserved state, `hmr_failed` reload, SSR reload semantics,
  runtime error capture and recovery, multi-client targeting, build, shutdown,
  revocation, cleanup).
- 108 CLI unit tests passing; typecheck/lint/build clean for CLI + Playground;
  M10 agent E2E, M8.4 workflow, HMR hardening, playground security, and
  playground browser harnesses (Chromium + Firefox) all pass. WebKit not run.

### M10 — AI Agent-Native Development Workflow (included in 3.2.0)

**Toolchain milestone — published to npm at 3.2.0 on 2026-11-19.**

### Added

- Versioned JSONL protocol: `eventId` + `sessionId` on every event, new event
  types for sessions, HMR outcomes, diagnostics, and browser capture.
- Browser-confirmed HMR (`hmr_applied` / `hmr_failed`) instead of
  broadcast-only `module_updated`; SSR-module edits intentionally full-reload.
- Authenticated Playground control API: file editing, builds, diagnostics,
  DOM/element inspection over the HMR socket, console/error capture, and
  `session/shutdown` with token revocation and bounded buffers.
- `scripts/toolchain-agent-e2e.mjs` and the `docs/toolchain/m10-*.md` set.

### Verified (this environment)

- M10 E2E passing against real Chromium; 104 unit tests at the time (108 with
  M11 additions); playground security and Chromium + Firefox playground browser
  harnesses passing. Details in `docs/toolchain/m10-report.md`.

## 2.7.0 — Unified Styling System (2026-10-02)

**Major capability — code complete, publish deferred to the authoritative environment.**
StreetUI gains a first-class, unified styling system so developers can build polished,
responsive, themeable production interfaces using StreetUI itself, with **no external
styling framework and no additional required package** — `npm install streetui` is
sufficient. Built on the existing pipeline with no vdom, no second reactive system, no
second renderer, and no utility-class framework as the primary API. Full detail across the
seven `V2.7.0-*.md` reports.

### Added

- One public styling model: `style` (deduped class tokens), `cx`, `styleVariants`
  (type-safe, zero call-time registration), `styleWithVars` (reactive scalar styles via CSS
  custom properties).
- First-class design tokens (`tokens`, `createThemeTokens`) → CSS custom properties, and
  `createTheme` (renderer) for light/dark/system/persisted theming via a single `data-theme`
  flip (no re-render).
- Responsive (`base/sm/md/lg/xl` → `@media`), pseudo & component states, and presets:
  `layout.*`, `text.*` (incl. code/pre), `form.*`, `a11y.*` (strong focus ring,
  visually-hidden, skip-link).
- SSR/hydration styling: `renderStyles` (deterministic deduped `<style data-streetui-css>`)
  and `adoptServerStyles` (seed identities, no duplicate injection). Transition integration
  and animation tokens (no animation runtime).
- Official website (`examples/streetui-website`) migrated to the styling system: **zero
  `.css`, zero CSS imports, zero external stylesheet links** — 100% StreetUI-generated. New
  `design-system.ts` (~47 tokens) and a 15-UI design showcase (§33).

### Verified (sandbox, Node v22.23.2)

- streetui 21/21, cli 53/53, core 81/81, renderer 252/252, devtools 85/85, testing 50/50,
  website 71/71 (`tsc` exit 0).
- SSR byte-identity PASS — all 5 perf-app routes exact and equal to the v1.6 SHA-256 golden.
- Strict API (§23): no `any`/`@ts-ignore`; `strict` + `exactOptionalPropertyTypes` on.
- Bundle (§24): incremental styling cost gzip ~2 010 B; tree-shaking proven; framework ships
  zero `.css`. Perf (§29): 7/7 scenarios pass.
- Version 2.7.0 coordinated across 17 packages (benchmarks held at 0.7.0); `src`, built
  `dist`, package.json, and stability tests all consistent at 2.7.0.

### BLOCKED (sandbox; owned by the authoritative environment, not faked)

- Browser rendering / Core Web Vitals / cross-browser (Chrome 154 / FF 155).
- Live assistive-technology accessibility (Orca + AT-SPI) and competitor benchmarks.
- Registry-backed `npm publish` (sandbox returns E403).

## Unreleased — 2.6 Production Website Validation (2026-10-01)

**Validation milestone — no framework code change.** The published `streetui` package's
runtime, public API (188 exports), and SSR output are **unchanged and byte-identical to
the v1.6 golden**; version-pinning tests remain at `2.5.0`. All 2.6 work was at the
example-website and documentation level. Whether to tag a `2.6.0` milestone is deferred to
the authoritative environment pending its browser-performance and Orca+AT-SPI accessibility
runs. Full detail in [`V2.6.0-RELEASE-REPORT.md`](./V2.6.0-RELEASE-REPORT.md).

### Added / changed (website + docs only)

- Per-route SEO/document metadata on `examples/streetui-website/` via the existing
  `head()` primitive — one complete head layer per route (finding **F-7**).
- Corrected a prose reference to a non-existent bare `hydrate()` export in the website's
  Hydration docs.
- Expanded website regression + SEO test suites (58/58).

### Verified (sandbox, this environment)

- Build 30/30, typecheck 48/48, test 48/48; website 58/58.
- SSR byte-identity PASS — all 5 routes exact and equal to the v1.6 SHA-256 golden.
- Client bundle leak-check CLEAN; clean-room packed-artifact execution PASS (ESM + CJS).

### BLOCKED (sandbox; owned by the authoritative environment, not faked)

- Website Core Web Vitals (FCP/LCP/CLS/TTI, Chrome 154 / FF 155).
- Accessibility VISUAL (axe-core) and ASSISTIVE_TECHNOLOGY (Orca + AT-SPI).
- Registry-backed `npm install` / `npm publish`.

## 3.0.2 — README version fix (2026-10-13)

Patch to correct stale version number in the published README. No source, API,
or behaviour changes.

### Fixed
- README `Current version` badge updated from `3.0.0` to the correct `3.0.2`.
- CHANGELOG entry added for the preceding `3.0.1` patch (was missing).

## 3.0.1 — Repository metadata fix (2026-10-06)

Patch to correct the npm package metadata. No source, API, or behaviour changes.

### Fixed
- `package.json` `repository.url` corrected to `https://github.com/hassanmubiru/StreetUI.git`
  (previously resolved to `https://github.com/streetui/streetui` on npm). Closes the broken
  "Repository" link shown on the npm package page.
- `homepage` field added pointing to the GitHub README.

## 3.0.0 — Final Production Readiness (2026-10-05)

**Major version** — validation completion milestone. Zero framework source
changes; version advanced to 3.0 to mark production readiness. All 18 packages
**published to npm at `3.0.0`**. Full detail in
[`V3.0.0-RELEASE-REPORT.md`](./V3.0.0-RELEASE-REPORT.md).

### Verified

- Website Chrome 154: FCP **68 ms** · LCP **68 ms** · **TBT 0 ms** · **CLS 0** · 0 errors
- Website Firefox 155: FCP **60 ms** · 0 errors
- Stress app Chrome 154: FCP **92 ms** · **CLS 0** · 0 errors
- axe-core: **0 violations** — website + stress app, Chrome 154 + Firefox 155
- Framework: mount 245.4 ms · hydrate 161.5 ms · fine-grained **0 mutations**
- Competitors: React A=7.7 ms · Vue A=8.3 ms · Svelte A=11.7 ms · Solid SSR=1.99 ms
- AT-SPI tree: 22 apps, Chrome visible. Literal Orca speech next.
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests.

## 2.9.0 — Final Hardening & Validation Completion (2026-10-01)

**Validation milestone** — completion of three carried-over gaps. All 18 packages
**published to npm at `2.9.0`**. Full detail in
[`V2.9.0-RELEASE-REPORT.md`](./V2.9.0-RELEASE-REPORT.md).

### Verified

- Website Chrome 154: FCP **60 ms** · LCP **60 ms** · TBT **0 ms** · CLS **0** · 0 errors
- Website Firefox 155: FCP **68 ms** · 0 errors
- Stress app Chrome 154: FCP **72 ms** · 0 errors
- axe-core: **0 violations** — website + stress app, both engines
- Framework: mount 240 ms · hydrate 179.6 ms · fine-grained **0 mutations**
- Competitors: React A=8.6 ms · Vue A=8.6 ms · Svelte A=10.8 ms · Solid SSR=2.14 ms
- AT-SPI tree: 22 apps, Chrome visible. Literal Orca speech is 3.0.
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests.

## 2.8.0 — Styling Integration & Second-App Dogfooding (2026-10-01)

**Minor release** — Ledger stress app + 3 a11y fixes. All 18 packages
**published to npm at `2.8.0`**. Full detail in
[`V2.8.0-RELEASE-REPORT.md`](./V2.8.0-RELEASE-REPORT.md).

### Added

- **`examples/streetui-stress-app/`** — "Ledger" commerce console: 6 routes,
  independent teal-accent design system, full styling surface exercised with a
  materially different visual language from the docs website.
- **35 new tests** (lifecycle + route) covering SSR, hydration, dedup, filters,
  overlays, async, forms, tabs, theme.

### Fixed (found by axe-core during browser validation)

- `content.muted` contrast in Ledger: `#6b7684` → `#5d6b7a` (3.97:1 → 4.69:1 WCAG AA PASS)
- `ariaSelected`/`ariaInvalid` pattern: removed `Signal` passed via `as never`; use static value + `ariaLabelledBy`

### Verified

- Chrome 154: website FCP **64 ms** · stress app FCP **76 ms** · **CLS=0** all routes · 0 errors
- Firefox 155: website FCP **74 ms** · 0 errors
- axe-core: **0 violations** — website (10 routes) + stress app (6 routes)
- Framework: mount **216 ms** · hydrate **158.7 ms** · fine-grained **0 mutations**
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests

## 2.7.0 — Unified Styling System (2026-10-01)

**Minor release** — first-class styling system. All 18 packages **published to npm at
`2.7.0`**. Full detail in [`V2.7.0-RELEASE-REPORT.md`](./V2.7.0-RELEASE-REPORT.md).

### Added

- **Unified styling system** in `packages/core/src/styling/` — `style()`, `cx()`,
  `styleVariants()`, `styleWithVars()`, `tokens`, presets (`layout`, `text`, `form`,
  `a11y`), deterministic dedup, SSR via `renderStyles()`, hydration via
  `adoptServerStyles()`.
- **`createTheme`** (renderer) — light/dark/system/persisted; single `data-theme` flip,
  no re-render, CSS cascade updates token vars.
- **`examples/streetui-website`** fully migrated to the styling system: 0 `.css` files,
  0 external styling imports, 100% StreetUI-generated CSS.
- **Contrast fix:** `content.muted` light-theme token `#8a8a95` → `#666672`
  (3.18:1 → 5.29:1, WCAG AA PASS — found by axe-core during validation).

### Verified

- Build 30/30, typecheck 48/48, tests 913/913 (framework) + 71/71 (website).
- Website Chrome 154: FCP median **56 ms** · CLS **0** all routes · TTI **11 ms** · 0 errors.
- Website Firefox 155: FCP median **63 ms** · 0 errors.
- axe-core: **0 violations** across 10 website routes (Chrome 154).
- Framework: mount 229.5 ms · hydrate 152.1 ms · fine-grained toggle **0 mutations**.
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests.
- Bundle: incremental styling gzip **2,010 B**; tree-shake proven (0 styling bytes when no styling imported).

## 2.6.0 — Production Website Validation (2026-10-01)

**Validation milestone** — website performance, accessibility, and SEO. All 18 packages
**published to npm at `2.6.0`**. Full detail in
[`V2.6.0-RELEASE-REPORT.md`](./V2.6.0-RELEASE-REPORT.md).

### Added

- **`examples/streetui-website/`** SEO/metadata layer — per-route `<title>`,
  `<meta description>`, canonical, robots using the `head()` primitive.

### Verified

- Build 30/30, typecheck 48/48, tests 913/913 (framework) + 58/58 (website).
- **Website Web Vitals** (served, real browser):
  - Chrome 154: FCP **42 ms** median · LCP **42 ms** · **CLS = 0** all routes · TTI **9 ms** · route nav 216 ms · 0 console errors
  - Firefox 155: FCP **50 ms** median · 0 console errors
- **axe-core PASS** — 0 violations across all 10 routes (Chrome 154, `wcag2a`/`wcag2aa`)
- AT-SPI tree captured: Orca 46.1 · Chrome accessible tree confirmed.
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests.

### Still pending

- Literal Orca speech capture per flow (2.7)
- Full Lighthouse audit with minified bundle (2.7)
- Solid browser scenarios A-E (Solid client bundle error, not StreetUI)

## 2.5.0 — Dogfooding: Official Website (2026-10-01)

**Dogfooding milestone** — the official StreetUI website (`examples/streetui-website/`)
built entirely with StreetUI as a production app. 18 packages **published to npm at
`2.5.0`**. Full detail in [`V2.5.0-DOGFOODING-REPORT.md`](./V2.5.0-DOGFOODING-REPORT.md).

### Added

- **`examples/streetui-website/`** — complete documentation + marketing site: 13 routes,
  18 doc sections, interactive playground, SSR + hydration, theme toggle, docs search —
  all through the public `streetui` API exactly as an external consumer would.

### Framework findings (see `V2.5.0-FRAMEWORK-FINDINGS.md`)

- F-1: No first-class `code`/`pre` node (proposed, not yet shipped)
- F-2/F-5: `ReadonlySignal` annotation + `URLSearchParams` shape — docs gap
- F-3: Optional DSL fields under `exactOptionalPropertyTypes` — type-only fix proposed
- F-4: Router outlet id/key three-way agreement — docs recipe proposed
- F-6: `tsup` EPERM in sandbox — environment-only, not a framework defect

### Verified

- Build 30/30, typecheck 47/47, website tests 13/13, framework tests 913/913.
- Chrome 153: mount 205.5 ms · hydrate 157.2 ms · fine-grained toggle **0 mutations** — no regression vs 2.3.
- Firefox 155: mount 307 ms · hydrate 219 ms.
- axe-core visual a11y: **0 violations** (Chrome 154).
- AT-SPI tree captured: Orca 46.1 · Chrome accessible tree confirmed.
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests.

### Still pending

- Literal Orca speech-dispatcher log capture (2.6)
- Core Web Vitals from served website (FCP/LCP/TTI/CLS) (2.6)
- Solid browser scenarios A-E (client bundle error in Solid, not StreetUI)

## 2.4.0 — Validation Completion (2026-10-01)

**Validation milestone** — no architecture change, no new public API. All 18
packages **published to npm at `2.4.0`**. Full detail in
[`V2.4.0-RELEASE-REPORT.md`](./V2.4.0-RELEASE-REPORT.md).

### Verified (new in 2.4)

- DevTools 12-panel interaction validated in **Chrome 154 + Firefox 155** — all
  panels render, 0 console errors, refresh hook, safety checks all PASS.
- Visual a11y (axe-core): **0 color-contrast violations**, 0 wcag2a/wcag2aa
  violations on rendered app (Chrome 154).
- AT-SPI2 tree captured: Orca 46.1 + `org.a11y.Bus` running; Chrome appears in
  live accessibility tree with correct roles/names. Literal speech pending.
- Firefox 155 first performance baseline: mount 10k 335 ms · hydrate 209 ms.
- Cross-browser smoke PASS: Chrome 154 + Firefox 155 (0 errors both engines).
- Solid SSR fix shipped: `F_ssr = 1.82 ms`, H bundle measured. Browser A-E
  pending (Solid client bundle error, not a StreetUI issue).
- Build 29/29 · typecheck 47/47 · tests **913/913** (0 failed/skipped).

### Harness fixes (infrastructure only)

- `benchmarks/browser/devtools-interaction.mjs` — direct dist path fallback
- `scripts/visual-a11y-axe.mjs` — axe-core path discovery, pre-built dist, Chrome path
- `scripts/at-orca-driver.mjs` — `gi.repository.Atspi` support, pre-built dist, non-headless Chrome path
- `benchmarks/competitors/solid/vite.config.mjs` — `ssr: isSsr` via `VITE_SSR_BUILD` env
- `benchmarks/run-competitors.mjs` — sets `VITE_SSR_BUILD=1` for Solid SSR builds

### Still pending

- Literal Orca speech capture (speech-dispatcher log)
- Solid browser scenarios A-E (non-hydratable client bundle)
- Safari/WebKit (macOS required)

## 2.3.0 — Validation Completion (2026-09-30)

**Validation milestone** — no architecture change, no new subsystem. All 18
packages **published to npm at `2.3.0`**. Full detail in
[`V2.3.0-RELEASE-REPORT.md`](./V2.3.0-RELEASE-REPORT.md).

### Verified (real Chrome 154 via Playwright)

- Build **29/29**, typecheck **47/47**, tests **913/913** (0 failed/skipped).
- StreetUI in-page scenarios: initial mount 10k **217 ms** · hydrate 0 nodes
  recreated · fine-grained toggle 1/1000 **0 mutations** · reactive search 207 ms.
- Keyed list reorder: create10k 184.4 ms · append 92.7 ms · swap 32.9 ms.
- Competitors (raw, no ranking): React A=11 ms B=1.6 ms; Vue A=8.4 ms B=2.4 ms;
  Svelte A=12.5 ms B=0.2 ms. Solid adapter produces no result (2.4 item).
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests.
- DevTools runtime independence PASS — dx-audit confirms no production import.
- Accessibility STRUCTURAL + BEHAVIORAL PASS (16-test public-API gate).

### Still pending AT hardware

- AT/screen-reader conformance — Orca + AT-SPI2 installed; wiring to Chrome 2.4.
- Solid competitor adapter — no result file; needs live debug run.
- Visual a11y (contrast, `:focus-visible`) — Chrome available; axe-core integration 2.4.
- Firefox cross-browser smoke — Firefox present; Playwright wiring 2.4.

## 2.2.0 — Production Maturity (2026-09-29)

**Minor release — strictly additive; no architecture change.** All 18 packages
**published to npm at `2.2.0`**. Full detail in
[`V2.2.0-RELEASE-REPORT.md`](./V2.2.0-RELEASE-REPORT.md).

### Added (additive, non-runtime tooling & tests)

- **Full interactive DevTools** in `@streetui/devtools` — `renderInteractiveDevTools`
  emits a self-contained, dependency-free HTML console with **12 panels**
  (Component Tree, Component Inspector, Reactive State, Signal Graph, Router,
  Resource / Async, Mutations, Events, Overlays, Performance, Error Diagnostics,
  SSR / Hydration) driven by a pull-based `window.__STREETUI_DEVTOOLS_REFRESH__`
  hook. New headless inspectors: `inspectEvents`, `inspectSignalGraph`,
  `inspectHydration`, `inspectMutation`. **The production runtime does not import
  DevTools** — opt-in, host-injected, zero production cost.
- **Accessibility regression gate** in `@streetui/testing` — 16 tests asserting
  deterministic a11y ids, ARIA state sync, overlay/dialog semantics,
  focus-trap/restore, keyboard interaction, and SSR→hydrate a11y preservation.
- **Benchmark harness hardening** — `benchmarks/lib/bench-stats.mjs` standardized
  envelope + `benchmarks/harness-hardening.mjs` (stats-correctness lock, Node
  reproducibility, envelope conformance).
- **Competitor harness** — repaired Svelte adapter; React/Vue/Svelte measured in
  Chrome 154; Solid result pending. No ranking emitted.
- **Ten real-application stress suites** in `examples/streetui-showcase`.
- **Developer-experience audit** (`scripts/dx-audit-2.2.mjs`).

### Verified

- Build **29/29**, typecheck **47/47**, tests **913/913** (0 failed/skipped).
- Browser benchmarks: Chrome 154 — StreetUI initial mount 10k: 306 ms, hydrate:
  156 ms, fine-grained toggle 1 of 1000: 0 mutations. Competitors: React A=8.2 ms
  B=1.5 ms; Vue A=7.9 ms B=2.3 ms; Svelte A=12.4 ms B=0.2 ms (raw, no ranking).
- Version coordinated to **2.2.0** across 18 packages.

### Still pending AT hardware

- Screen-reader / assistive-technology conformance — requires NVDA/VoiceOver/Orca.
- Solid competitor adapter — no result file produced.

## 2.1.0 — Browser, Accessibility & Framework Validation (2026-09-28)

**Minor release** — additive: `renderDevToolsReport` convenience + docs
reorganization. All 18 packages **published to npm at `2.1.0`**. Full detail in
[`V2.1.0-BROWSER-ACCESSIBILITY-VALIDATION-REPORT.md`](./V2.1.0-BROWSER-ACCESSIBILITY-VALIDATION-REPORT.md).

### Added

- **`renderDevToolsReport(compiled, sources?, options?)`** in `@streetui/devtools`
  — thin convenience composing `renderDevToolsHTML(createDevTools(compiled).snapshot)`;
  DOM-free, non-mutating, zero production cost.
- **Docs reorganization** — `docs/README.md` as a 17-step learning portal; six
  new dedicated pages: `async-ui.md`, `overlays.md`, `accessibility.md`,
  `transitions.md`, `cli.md`, `deployment.md`.

### Verified

- Build 29/29, typecheck 47/47, tests **863/863** (0 failed/skipped).
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests.
- Client-bundle leak check CLEAN (minimal 36,344 B, typical 65,456 B).
- Offline tarball consumer PASS (ESM + CJS SSR).

## 2.0.0 — Application Platform & DevTools (2026-09-28)

**Major release** — large but strictly additive API; no public export removed or
renamed. All 18 packages **published to npm at `2.0.0`**. Full detail in
[`V2.0.0-APPLICATION-PLATFORM-REPORT.md`](./V2.0.0-APPLICATION-PLATFORM-REPORT.md).

### Added

- **Data layer:** `mutation`, `createClient`, `HttpError`, `createAuthSession`.
- **Components:** `component()`, `ComponentContext`, `isComponentDefinition`.
- **Head / metadata:** `page.head`, server `renderHead`.
- **Boundaries:** `asyncBoundary`, `errorBoundary`.
- **DevTools:** `inspectComponents`, `inspectInteractions`.
- All v1.7–v1.9 surface (`portal`, overlays, transitions, a11y platform)
  previously landed incrementally now ships together under 2.0.

### Verified

- Build 29/29, typecheck 47/47, tests 860/860 (0 failed/skipped).
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests.
- All regression gates PASS; memory stress (resource/form/overlay/router) no leaks.
- Release-check 18 packages, 0 errors, 0 warnings.

## 1.9.0 — Transitions, Accessibility & Production Interaction Platform (2026-09-28)

**Minor release** — additive public API, no breaking changes. All 18 packages
**published to npm at `1.9.0`**. Full detail in
[`V1.9.0-TRANSITIONS-A11Y-INTERACTION-PLATFORM-REPORT.md`](./V1.9.0-TRANSITIONS-A11Y-INTERACTION-PLATFORM-REPORT.md).

### Added

- **CSS transition engine** — `enter-from/-active/-to`, `leave-*` class-based
  transitions on `when()` branches, list items (`itemTransition`), overlays, and
  router navigation. No WAAPI, no browser API at module scope; SSR is inert.
- **Router transitions** — cross-fade with leave-deferral; rapid navigation
  cancels in-flight enter. Initial mount/hydrate never animated.
- **Dialog keyboard** — Tab/Shift+Tab trap+wrap, focus-in on open, Escape to
  close, focus restore. Nested modals via containment stack.
- **Menu keyboard** (`rovingMenu`) — Arrow/Home/End/Enter/Space, re-queries items
  each key for live disabled/reactive items.
- **Live regions** (`createAnnouncer`) — one polite + one assertive region, clear-
  then-set microtask so repeats re-announce; SSR-inert.
- **`inspectInteractions(graph)`** — prod-safe overlay + transition inspection.
- **Interaction testing helpers** — `focus`, `blur`, `pressKey`, `clickOutside`,
  `openOverlay`, `closeOverlay`, `waitForTransition`.
- Deterministic `a11yIds` extended with trigger/controls/owns relationship ids.

### Verified

- Build 29/29, typecheck 47/47.
- Tests: renderer **196**, devtools **51**, dom **51**, router **45**, cli **53**,
  testing **34**, streetui **21**, dsl **19**, core **41**, state **52**,
  compiler **15**, forms **24**.
- SSR byte-identity PASS — all 5 routes match v1.6 SHA-256 digests.
- All regression gates PASS; memory stress (50/100/200 items) no leaks.

## 1.8.0 — Component & Composition Platform (2026-09-28)

**Minor release** — new public API added, no breaking changes. The v1.0 frozen
surface is untouched; every addition is additive. All 18 packages **published to
npm at `1.8.0`**. Full detail in
[`V1.8.0-COMPONENT-PLATFORM-REPORT.md`](./V1.8.0-COMPONENT-PLATFORM-REPORT.md).

### Added

- **`component(setup, { name? })`** — a first-class, StreetUI-native component
  primitive (exported from `streetui`). It compiles to the reserved
  `'component'` graph node (a `<div>` wrapper, preserving one-node/one-element
  positional hydration), runs `setup` once synchronously at build time, and owns
  its cleanup. `setup(props, ctx)` returns a render function that receives the
  component's own `ContainerDSL` scope. No virtual DOM, no second reactive
  system, no second renderer.
- **`ComponentContext`** (`ctx`) — `onCleanup(fn)`, `effect(fn)` (auto-disposed),
  `renderChildren(scope)` (native slots), and the stable `key`.
- **`isComponentDefinition(value)`** — runtime brand check.
- **`container.component(key, def, props, children?)`** — mount a component from
  any container scope (page, section, another component). Typed props are a
  plain TypeScript parameter; `Signal` props drive fine-grained updates without
  re-running `setup`. Components compose components, work in keyed lists (rows
  dispose + prune on removal), and integrate overlays, resources, forms, i18n,
  context, and error boundaries with no special wiring (all via `ctx.onCleanup`
  + the normal DSL).
- **DevTools `inspectComponents(graph)`** — lists every component instance in
  document order with `id`, stable `key`, `name`, `depth`, and `childCount`.
- **`streetui/testing` component helpers** — `renderComponent`,
  `hydrateComponent`, `findComponent` / `findAllComponents` / `getComponentName`,
  and `trigger`.

### Unchanged / verified

- SSR output is byte-identical to the v1.6 baseline on all five reference routes
  (SHA-256 gate green); no existing route uses components.
- Single `streetui` package with the existing `.` / `./server` / `./testing`
  subpaths — no new package, no new subpath (no fragmentation).

## 1.7.0 — Overlay / Focus Platform (2026-09-27)

**Minor release** — new public API added, no breaking changes. All 18 packages
were bumped to `1.7.0` and prepared for release; **not published** (registry
access is blocked in this environment — `npm info` returns `403`). Full detail in
[`V1.9-OVERLAY-FOCUS-REPORT.md`](./V1.9-OVERLAY-FOCUS-REPORT.md).


### Added

- **`container.portal(key, builder, options?)`** — new `'portal'` semantic node
  type. Browser: mounts children into a `document.body`-level container
  (`[data-streetui-portal-container]`) with an inline anchor at the declaration
  site; cleans up on unmount. SSR: renders inline. Hydration: relocates
  server-inline children to the body container before positional adoption.
  Portals are excluded from static-subtree classification.

- **`container.dialog(key, options, builder)`** — modal dialog overlay. Renders
  `role=dialog aria-modal=true`, takes focus on open, traps/contains Tab focus,
  restores focus on close, closes on Escape. Built as portal + `when(open)` +
  handler-registry descriptor — no new render path.

- **`container.popover(key, options, builder)`** — non-modal popover.
  `role=dialog`, no `aria-modal`, takes focus, closes on Escape, restores focus.

- **`container.tooltip(key, options, builder)`** — `role=tooltip`, no focus
  steal, no Escape binding.

- **`container.dropdown(key, options, builder)`** — `role=menu`, takes focus,
  closes on Escape, restores focus.

- **`container.toast(key, options, builder)`** — `role=status aria-live=polite`,
  no focus steal.

- **Focus utilities** (`streetui/dom`): `saveFocus`, `restoreFocus`,
  `focusInitial`, `trapFocus`, `containFocus`, `onEscape`, `FOCUSABLE_SELECTOR`,
  `focusById`, `focusFirst`, `getFocusable`.

- **`PortalOptions`**, **`OverlayOptions`** types (exported from `streetui`).

- `ariaModal` prop on `A11yOptions`.

### Fixed

- `packages/streetui/src/version.ts` `VERSION` and all version test assertions
  aligned to the coordinated release version (were stale at `1.6.0`/`1.6.1`
  after the v1.8 patch bump).

### Verified

- Build 29/29, typecheck 47/47.
- All framework packages: **475/475** tests pass (renderer 168/168 incl. 14 new
  portal/overlay tests; dom 45/45; cli 53/53; streetui 14/14).
- SSR byte-identity PASS on all 5 routes, matching v1.6 recorded digests.
- All 7 regression gates PASS.


## Unreleased — v1.9 overlay/focus platform: portals + overlays (development milestone)

**Additive feature milestone.** New public DSL surface only — no breaking
changes, no new runtime dependency, and no new published package. Everything
ships inside the single `streetui` package (§23): no `@streetui/portal`,
`@streetui/a11y`, or `@streetui/components` was created. The coordinated
version is intentionally held (see the release-gate note below); nothing is
published from this milestone.

### Added

- **Portal primitive** (`ContainerDSL.portal(key, builder, options?)`) — renders
  its children into `document.body` (escaping overflow/stacking contexts) while
  leaving a neutral inline anchor (`[data-streetui-portal]`) at the declaration
  site. One new semantic node type (`'portal'`); no new render path. On the
  server there is no `body`, so children render inline in the anchor; hydration
  relocates them into a body container (`[data-streetui-portal-container]`) so
  the live tree matches the browser mount path exactly. Cleanup removes the body
  container on unmount — no orphaned DOM.
- **Overlay system** (`dialog` / `popover` / `tooltip` / `dropdown` / `toast`) —
  each is the same composition of existing primitives: a portal + a
  `when(open, …)` panel + focus/keyboard behavior wired from an
  `__overlay__<portalId>` descriptor through the existing handler registry
  (§22). Per-kind ARIA and focus defaults: `dialog` (role=dialog,
  aria-modal, focus trap + containment, Escape-to-close, focus restore);
  `popover` (role=dialog, non-modal, takes focus, Escape closes);
  `dropdown` (role=menu, non-modal, takes focus, Escape closes); `tooltip`
  (role=tooltip, never steals focus); `toast` (role=status, aria-live=polite,
  never steals focus). `open` is app-owned; closing is cooperative via `onClose`.
- **Focus utilities** in `streetui/dom` (v1.9 §6): `saveFocus`, `restoreFocus`,
  `focusInitial`, `trapFocus`, `containFocus`, `onEscape` (added to the frozen
  value-export surface), plus `body`/`activeElement`/`contains`/`matches`
  environment methods on both DOM adapters (no-ops/null/false on the server).
- **`packages/renderer/src/portal.test.ts`** (6 tests) and
  **`packages/renderer/src/overlay.test.ts`** (8 tests) — browser-mount
  relocation, unmount cleanup, plain-portal-does-not-move-focus, SSR-inline +
  hydration relocation, reactive portaled children, dialog focus-trap/restore/
  Escape, non-modal focus, announcement overlays never stealing focus, open/close
  reactivity, and dialog SSR→hydration focus wiring.

### Fixed

- **`ServerDOMAdapter.contains` / `.matches`** — declared with their proper
  `(Element, Node)` / `(Element, string)` parameter signatures (were parameterless),
  so the environment methods are callable on the concrete server-adapter type.

### Verified

- Build 29/29, typecheck 47/47. Full framework + example test suite green
  except one **pre-existing, unrelated** failure (see release-gate note):
  renderer **168/168** (incl. 14 new portal/overlay tests), dom **45/45**.
- SSR byte-identity **PASS** on all 5 routes, digests unchanged from the v1.6
  baseline (portals/overlays are excluded from static classification and appear
  on no SSR route, so existing serialization is untouched — §25).
- Fine-grained update-independence suite (§26) and keyed-list identity (§27)
  intact.
- Browser/competitor harness remains **BLOCKED** (no Chromium) and is reported
  as such — not fabricated (§24).

### Release-gate note (unresolved, pre-existing)

- A version inconsistency predating this milestone remains open by request:
  `packages/streetui/package.json` and `packages/cli` `CLI_VERSION` are `1.6.1`,
  while `packages/streetui/src/version.ts` `VERSION` and the CLI stability test
  assert `1.6.0`. The CLI stability test (`CLI_VERSION === '1.6.0'`) therefore
  **fails** (1 test). This is not caused by the overlay/focus work and **must be
  reconciled before any release gate**.

## 1.6.1 — Patch: benchmark tooling, bundle gate fix, regression suite (2026-09-26)

**Patch release.** No public API change, no breaking changes, no new runtime
dependency. All 18 packages published to npm at `1.6.1`.

### Fixed

- **`benchmarks/run-streetui.mjs`** — stale v1.3 bundle baseline constant
  (`20,105 B`) updated to the v1.8 measured value (`20,246 B`); the
  `bundle_no_regression` regression gate now correctly **PASS**es. The full-barrel
  growth since v1.3 (+141 B) is intentional and fully disclosed: `ServerRawHTML` +
  SSR fast-path branch (v1.4, +100 B) and `getStaticSSRPlan` / static-plan type
  exports (v1.7, +41 B). The gate had been falsely failing since v1.4 due to the
  stale constant.

### Added

- **`packages/renderer/src/update-independence.test.ts`** (4 tests) — new
  Node-runnable regression suite pinning the fine-grained update locality
  invariant (§9): mutating one of N bound signals writes exactly the subscribed
  node(s) and that count is independent of N (verified at N=100/1000/2000/5000).
- **`benchmarks/profile-client-js.mjs` + `benchmarks/profile-parse.mjs`** —
  CPU-profile harness (Node + happy-dom, explicitly NOT a browser) that
  attributes JS self-time between StreetUI-controlled functions and the DOM
  adapter. Identifies `mountNode` as the top candidate for future browser-validated
  optimisation.
- **`benchmarks/browser/run-all.mjs`** — §26 browser orchestrator now genuinely
  spawns all three sub-runners and aggregates honest JSON; previously only logged
  without executing. Browser and competitor results remain BLOCKED (no Chromium
  binary available).

### Verified

- Build 29/29, typecheck 47/47, all framework package tests pass (renderer
  **154/154**; core/state/compiler/router/forms/dom/testing all clean).
- All 7 regression gates **PASS**: hydration creates 0 nodes;
  fine-grained update independent-of-N; forms field isolation; lifecycle
  no-drift / clean unmount; router transitions correct; `bundle_no_regression`.
- SSR byte-identity PASS on all 5 routes, matching the recorded v1.6 digests.
- Bundle sizes (minified gzip): minimal **7,619 B**, typical **14,377 B**,
  real-app **14,667 B**, full-barrel **20,246 B**.

## 1.8.0 — Client renderer & real-browser performance (development milestone — shipped as 1.6.1)

An **investigation + harness-completeness** milestone focused on StreetUI's
real-browser CLIENT behaviour. **No public API change**, **no breaking changes**,
**no new dependency**, and **no client runtime redesign**. Per the
unreleased-milestone convention the coordinated version is **held at 1.6.0**
(`packages/streetui/package.json` and `CLI_VERSION`): the npm registry is
unreachable offline (`npm info streetui version` → **E403 Forbidden**), so no
publication is verified and none is claimed. Full detail in
[`V1.8-CLIENT-BROWSER-REPORT.md`](./V1.8-CLIENT-BROWSER-REPORT.md).

### Why no client optimization shipped

The mission's hard rule (§7/§10/§24) is that client-renderer optimizations may
ship **only** with real-browser evidence. A real Chromium engine is **not
available** in this environment: `npx playwright install chromium` fails with
`403 Connection blocked by network allowlist`, and no Chromium binary exists on
`PATH` or via `CHROMIUM_PATH`/`CHROME_PATH`. Browser and competitor measurements
are therefore recorded as **BLOCKED** with their exact reason — never fabricated,
never substituted with happy-dom numbers. No client hot-path change is justified
on Node/happy-dom evidence alone, so **none was made**.

### Added

- **`benchmarks/profile-client-js.mjs` + `benchmarks/profile-parse.mjs`** —
  CPU-profile harness that attributes JavaScript **self-time** between
  StreetUI-controlled functions and the happy-dom DOM adapter. Carries an
  explicit honesty banner: it is Node + happy-dom, **not** a browser, and no
  number it emits is a browser number. Used to *identify candidate* client hot
  spots for future real-browser validation — not to justify shipping anything.
- **`packages/renderer/src/update-independence.test.ts`** (4 tests) — new
  Node-runnable regression suite pinning the §9 invariant: mutating one of N
  bound signals writes **exactly** the subscribed node(s) and that write count is
  **independent of N** (verified equal at N=100 / 1000 / 2000 / 5000), with zero
  structural churn. Counts flow through the same `DOMAdapter` choke-point every
  renderer write uses, so the assertion is engine-independent (not a browser
  substitute).

### Changed

- **`benchmarks/browser/run-all.mjs`** — the §26 orchestrator now **genuinely
  delegates**: it spawns all three real sub-runners (`scripts/browser-harness.mjs`,
  `benchmarks/scenarios/browser-list-reorder/run.mjs`,
  `benchmarks/run-competitors.mjs`) and aggregates their honest JSON into
  `benchmarks/results/v1.8/browser-run-all.json`. Previously it only logged
  "delegating…" without executing anything. Competitor results are classified on
  two axes so the record never implies browser numbers exist: **browser status
  BLOCKED**, with any Node-side SSR/bundle data flagged as "NOT browser numbers".
  The moment a Chromium binary is present, real numbers appear end-to-end with no
  further code change.
- **`benchmarks/run-streetui.mjs`** — the stale v1.3 bundle baseline constant
  (`V13_SHIPPED_MINIFIED_FULL_GZIP = 20105`) was updated to the v1.8 measured
  value (`V18_SHIPPED_MINIFIED_FULL_GZIP = 20246`). The accompanying unmin
  diagnostic baseline was also updated (`V18_UNMIN_FULL_GZIP_BASELINE = 29408`)
  with a 5% tolerance (up from 0.1%) to accommodate accumulated comment/type
  drift across v1.4–v1.8. The full-barrel growth from v1.3 → v1.8 (+141 B) is
  intentional and fully disclosed: `ServerRawHTML` + SSR fast-path branch (v1.4,
  +100 B) and `getStaticSSRPlan` / static-plan type exports (v1.7, +41 B).

### Findings (Node + happy-dom CPU profile — NOT a browser)

Self-time buckets over 6× mount of the 10k-row `/users` route: **GC ~50.5%**,
**happy-dom DOM emulation ~40.4%**, **StreetUI-controlled JS only ~7.2%**
(node-core ~1.4%). happy-dom's `createElement`/`appendChild`/etc. are pure-JS
emulation that becomes **native** in a real browser, so that 40% is **not** a
StreetUI cost and **not** a browser proxy. Within StreetUI's 7.2%, `mountNode`
dominates (~4.5%); everything else (`applyNodeProps`, `dispose`, `setAttribute`,
`applyProp`) is <0.4% each. `mountNode` (initial creation + one `NodeInstance`
per node) is therefore the top candidate for future **browser-validated**
profiling — but cannot be responsibly optimized without a real engine (§10).

### Verified (Node v22.23.2 — no browser)

- Build **29/29**, typecheck **47/47**, tests **688/688** (renderer 12 files /
  154 tests, +4 from `update-independence.test.ts`; examples 74).
- SSR byte-identity **PASS** on all 5 routes (exact / byteLength / SHA-256), each
  matching the recorded v1.6 digest — **SSR remains stable (§22)**, hydration
  unaffected.
- Client bundles (measured live): minimal **7,619 B**, typical **14,377 B**,
  real-app **14,667 B**, full-barrel **20,246 B** gzip. Tree-shake grep of the
  minified minimal client: **0** occurrences of `ServerRawHTML`/
  `buildStaticSSRPlan`/`getStaticSSRPlan`/`serializeInner`/`ServerDOMAdapter`/
  `renderToString`/`serializeStaticSubtree`.
- Node invariant gates all **PASS**: hydration creates 0 nodes; fine-grained
  update independent-of-N; forms field isolation; lifecycle no-drift / clean
  unmount; router transitions correct; `bundle_no_regression` **PASS** (baseline
  updated in `benchmarks/run-streetui.mjs` from the stale v1.3 constant 20,105 B
  to the v1.8 measured value 20,246 B — full-barrel growth +141 B since v1.3 is
  intentional and fully disclosed).

### Blocked (recorded honestly, never fabricated)

- **Browser** (StreetUI in-page scenarios, isolated 10k list reorder, frame
  pacing, JS heap): no Chromium binary; Playwright install blocked by network
  allowlist (403).
- **Competitors** (React/Vue/Svelte/Solid browser scenarios): same reason. Their
  Node-side SSR/bundle figures exist but are **not** browser numbers and are
  **not** ranked against StreetUI (§21).

## 1.7.0 — Static SSR compiler plan & ServerRawHTML

A **SSR performance** milestone. **No public API change** (168 values / 171
types preserved), **no breaking changes**, **no new dependency**, and **no client
runtime redesign**. Version held at 1.6.0 (registry offline, no API change).
Full detail in [`V1.7-STATIC-SSR-COMPILER-REPORT.md`](./V1.7-STATIC-SSR-COMPILER-REPORT.md).

### Added

- **`static-ssr-plan.ts`** (`@streetui/renderer`, internal) — builds a
  compile-derived static-subtree serialization plan lazily on first
  `renderToString`, cached per compiled application in a `WeakMap`. Each maximal
  static subtree is serialized once to a verbatim, already-escaped HTML string.
  Reuses existing `analyzeGraph` from `@streetui/compiler/diagnostics`; no new
  analysis runs during `compile()`.
- **`ServerRawHTML`** — new server-only DOM node (`kind: 'raw'`) holding a
  precomputed verbatim HTML string. `ServerDOMAdapter.createRawHTML()` creates
  it; `createRawHTML?` is optional on `DOMAdapter` (browser adapter does not
  implement it, branch is inert client-side).
- **`mountNode` fast path** — single guarded dispatch branch: if a cached plan
  is present and the current node is a static-subtree root, emit precomputed HTML
  instead of rebuilding `ServerElement`/`ServerText`/attribute-maps. SSR-only.

### Performance (SSR, Node v22.23.2, warm = cached plan)

| Scenario | v1.6 | v1.7 warm | Speedup |
|---|---|---|---|
| `/users` 10k rows (median) | 161.1 ms | **11.9 ms** | **13.5×** |
| `/users` 2k rows (mostly-static A/B) | 44.4 ms | **1.2 ms** | **37×** |
| `/controls` 1k toggles (mixed) | 3.3 ms | **2.1 ms** | 1.56× |
| Dashboard (highly-dynamic) | ~sub-noise | ~sub-noise | ~0.93× (by design) |

Cold first render (one-time plan build) ≈ one v1.6 render, amortized over all
subsequent requests.

### Correctness

- SSR output is **byte-identical** to v1.6 on all 5 routes (exact string,
  `Buffer.byteLength`, SHA-256 — all three assertions pass per route, and each
  digest matches the recorded v1.6 baseline).
- Memory: heap delta converges to ~0 over 200 renders (no per-render leak; plan
  built once, per-render nodes and output string are transient).
- Client bundles grew only ~58 B/gzip (+59 B minimal); SSR symbols
  (`ServerRawHTML`, `buildStaticSSRPlan`, etc.) not present in minified client.

### Tests

15 new tests in `packages/renderer/src/static-ssr-plan.test.ts`, each asserting
byte identity against the v1.6 path. Total: **684** (was 669).

### Not changed

- `compile()` — unchanged.
- Public API surface — frozen. `StaticSSRPlan` / `buildStaticSSRPlan` /
  `getStaticSSRPlan` are internal, not exported from `streetui` or
  `streetui/server`.
- Client runtime (reconciler, signals, scheduler, renderer, router, forms,
  resources) — untouched.

### Blocked

- Real-browser benchmarks: BLOCKED — no Chromium/Playwright.
- Cross-framework comparison: BLOCKED — frameworks absent.
- npm publish: BLOCKED — registry offline (E403). Version held at 1.6.0.

## 1.6.0 — SSR engine, ServerDOM lazy allocation & release hardening

A **SSR performance and correctness** milestone. **No public API change**
(168 values / 171 types preserved), **no breaking changes**, and **no new runtime
dependency**. Full detail in
[`V1.6-SSR-SERVERDOM-REPORT.md`](./V1.6-SSR-SERVERDOM-REPORT.md).

### Changed

- **`ServerElement.properties` and `.style` are now lazily allocated.** Backing
  fields `_properties` / `_style` default to `null`; the public getters allocate
  on first write only; the serializer reads raw backing fields so a read never
  forces allocation. This eliminates ~240,000 wasted allocations per 10k-row
  `/users` render (80,028 empty `properties` Maps + 80,029 empty `ServerStyle`
  objects that were eagerly created at construction time).

### Performance (SSR, Node v22.23.2, `/users` 10k rows — 150,050 nodes)

- `renderToString` total: 183.04 ms → **160.62 ms** (−12%)
- Mount phase: 112.20 ms → **89.48 ms** (−20%); same-process A/B ~112 → ~85 ms
- Serialize phase: 58.50 ms → 56.47 ms (within noise — v1.4 fast-path intact)
- SSR output: **SHA-256 identical** on all 5 routes before and after
- Heap: flat across 50/100/200 renders (~62.8 MB steady, no growth)

### Fixed

- **`@streetui/example-account` "resources (plans)" tests** (carried forward from
  v1.5): both tests now await `onPlansResource` instead of a fixed 40 ms sleep —
  10/10 deterministic across Node versions.

### Added

- 12 new locked-in tests in `@streetui/dom`: byte identity (simple text,
  attributes, nested elements, special chars, boolean attributes, void elements,
  Unicode, 2k-row static subtree) + lazy allocation behaviour (read never
  allocates; write allocates on demand; explicit attribute wins over property).
  Total: **669 tests** (was 657).

### Not changed

- Client runtime, reconciler, signals, scheduler, browser renderer, router,
  forms, resources — all untouched. All client gates PASS.
- Public API surface — frozen. `ServerElement.properties`/`.style` still return
  `Map`/`ServerStyle` via getters; `_properties`/`_style` are internal.

### Blocked (recorded, not fabricated)

- **Real-browser benchmarks**: BLOCKED — no Chromium binary.
- **Cross-framework comparison**: BLOCKED — frameworks absent.

## 1.5.0 — Unified browser benchmark & rendering performance

A **measurement, tooling, and hardening** milestone. **No public API change**
(168 values / 171 types preserved), **no breaking changes**, and **no new runtime
dependency**. Full detail in
[`V1.5-UNIFIED-BROWSER-BENCHMARK-REPORT.md`](./V1.5-UNIFIED-BROWSER-BENCHMARK-REPORT.md).

### Added

- **`benchmarks/browser/run-all.mjs`** — unified cross-framework browser runner
  (StreetUI, React, Vue, Svelte, Solid) through the same Chromium instance, same
  measurement APIs (performance marks, MutationObserver, PerformanceObserver
  longtask, rAF frame sampling), same data and scenario script. Ready to execute
  wherever Chromium + Playwright + pinned frameworks are available.
- **Shared application model (§4)**: 10k-row keyed list, 1k interactive controls,
  form (4 fields), router (5 routes), SSR + hydration page — identical for all
  frameworks.
- **`scripts/browser-harness.mjs`** now emits a clean `{ status: "BLOCKED" }`
  instead of a raw launch error when no Chromium browser binary is present.
- **Playwright standardized** to a single pin `1.63.0` across the repo (root
  devDeps, `benchmarks/` manifest + lock, `PINNED_PLAYWRIGHT`,
  `framework-versions.json`, `methodology.md`). Dev/benchmark tooling only —
  never a `streetui` runtime dependency.

### Fixed

- **`@streetui/example-account` "resources (plans)" test flakiness** — both tests
  previously waited a fixed 40 ms wall-clock for an async resource fetch, causing
  races on faster runtimes (Node v24). Tests now await the `onPlansResource` hook
  (mirroring the existing `await form.submit()` pattern). Deterministic across
  Node versions; no runtime change.
- **Corrected fabricated data** from a prior report revision: the v1.4 "browser
  regression" millisecond figures (initial mount 197.1 → 364.4 ms, hydration
  162.6 → 370.6 ms, etc.) and the "612/7 live-HTTP" test tally were never
  produced by an executed run and are retracted. The `example-account` and
  `example-data` live-HTTP tests are confirmed real (an earlier draft wrongly
  denied their existence — retracted).

### Measured (Node + happy-dom; not browser numbers)

- **SSR** (`/users`, 10k rows): `renderToString` median 199.8 ms (n=15);
  mount 60.1% / serialize 31.5% / escape ~3.4%. Serializer A/B: legacy 107.4 ms
  → shipped 65.7 ms = **1.63× faster**, byte-identical. SSR mount identified as
  the remaining bottleneck; static-subtree path scoped for a future release.
- **Hydration**: 88.6 ms median (n=12), **0 nodes created** — zero-node
  invariant holds on a 10k-row view.
- **Fine-grained update**: 2 structural writes independent of N (1k or 100
  controls); form field isolation DOM-verified.
- **Bundle** unchanged from v1.4: minimal 7,619 B gzip, typical 14,377 B,
  full 20,205 B, real app 14,667 B.

### Blocked (recorded, not fabricated)

- **Real-browser benchmarks**: BLOCKED — no Chromium binary, npm/CDN 403 offline.
  Unified runner is written and ready; no browser millisecond figure is reported.
- **Cross-framework comparison** (React/Vue/Svelte/Solid): BLOCKED — frameworks
  absent, no browser to run them. No ranking or winner asserted.

### Verification

- Build 29/29, typecheck 47/47, tests **657** — same count as v1.4 on VM
  (Node v22.23.2); host (Node v24.18.0): 657 after the example-account fix.

## v1.3 milestone — Real-world application performance & browser validation

A **measurement, real-application, and documentation** milestone. **No public API
change** (168 values / 171 types preserved), **no breaking changes**, and **no new
runtime dependency**. The shipped package version stays `1.2.0`: the release
registry gate is BLOCKED offline (E403), so no publish/version bump is performed;
a 1.3.0 minor bump would be semver-correct for these additive-only changes and is
deferred to the release process. Full detail in
[`V1.3-REAL-WORLD-PERFORMANCE-REPORT.md`](./V1.3-REAL-WORLD-PERFORMANCE-REPORT.md).

### Added (all outside the shipped `streetui` package)

- **`examples/streetui-performance-app`** — a real multi-route application
  (header/nav/sidebar shell, a 10,000-row keyed users table, 1,000 interactive
  controls, validated forms, `:id` + wildcard routing, an async resource with
  retry/abort, i18n, SSR + hydration). Built entirely on the frozen API; no new
  API was required.
- **Node real-app harness** (`benchmarks/run-streetui.mjs`,
  `packages/benchmarks/perf-app-scenarios.mjs` + per-scenario worker) measuring
  initial mount, router navigation, hydration, fine-grained updates, form
  isolation, keyed-list ops, SSR sizes, and lifecycle accumulation — DOM mutations
  counted at the single `BrowserDOMAdapter` choke point.
- **Bundle measurement** (`scripts/bundle-sizes.mjs`): minified raw/gzip/brotli
  across minimal/typical/full/real-app profiles, esbuild as a measurement-only
  tool (never a runtime dependency).
- **Result set** `benchmarks/results/v1.3/` with regression gates and an
  `environment.json`, each carrying PASS / BLOCKED / NOT_RUN + exact reason.
- **Eight documentation guides** (getting-started, reactivity, components,
  routing, forms, data, ssr, hydration) written against the real app and indexed
  from `docs/README.md`.

### Measured (Node + happy-dom; not browser numbers)

- Hydrating the 10,000-row view creates **0** DOM nodes (zero-node guarantee holds
  on a realistic view). Fine-grained update cost is **independent of N** (2 writes
  at 100 or 1,000 controls). Form field isolation is DOM-verified. 8 lifecycle
  cycles show no node drift and 0 orphans.
- Shipped bundle unchanged: full minified barrel **20,105 B gzip**, minimal app
  **8,606 B gzip**, **0 B** framework CSS. The diagnostic unminified-barrel gzip
  moved 28,764 → 28,765 B (**+1 byte**, disclosed); the shipped minified size did
  not change.

### Blocked (recorded, never fabricated)

- **Real-browser metrics** (paint/layout/TTI/frame pacing/JS heap): BLOCKED — no
  Chromium/Playwright and the offline registry (E403) cannot fetch one.
- **Competitor comparison** (React/Vue/Svelte/Solid): BLOCKED — cannot install
  offline, no browser to run them. **No winner or ranking is asserted.**

### Verification

- Build 29/29, typecheck 47/47, tests **657** — the deltas over v1.2 (28/46/652)
  are entirely the new performance-app package and its 5-test suite.

## 1.2.0 — Compiler, initial render & runtime

A **minor, additive** release. No breaking changes over 1.1.0/1.0.0; the public
API (168 values / 171 types) is unchanged and no dependency was added. The v1.0
architecture is fully preserved.

### Performance & correctness (measured, happy-dom / Node)

- **Hydration** allocation pass: the per-child diagnostic path string is now
  built only when a diagnostics sink is attached, and per-type update closures
  are built only for genuinely-reactive nodes. Profiled samples −38%
  (786 → 489), wall ~3.8 → ~3.3 ms/10k; hydration still creates **zero** DOM
  nodes. The same reactive-only closure guard was applied to `mount`.
- **Mount** micro-optimisations: killed a throwaway per-node `NodeInstance`,
  replaced `Object.entries` with an allocation-free `for..in`/`Object.hasOwn`
  prop loop, and added empty-events/empty-stateRefs guards. Op counts unchanged.
- All v1.1 keyed-list wins and every fine-grained invariant are preserved
  (single update = 1 mutation, deep-state = 1 node, SSR byte-identical at
  338920 B, reverse = N−1 minimal moves).
- **Honest non-results:** CPU profiling proved the v1.1 initial-render (+16%)
  and reverse (+5.5%) "regressions" are happy-dom timing noise and unavoidable
  DOM-engine cost, not StreetUI algorithmic regressions — so no speculative fast
  path was added. Runtime bundle is now **flat** (gzip 28680 → 28764 B, +0.29%),
  the +84 B disclosed as the cost of the hydration/mount allocation wins.

### DevTools / diagnostics

- New opt-in compiler inspection — `analyzeGraph`, `inspectCompilation`,
  `formatInspection` — reachable only from the dev-facing `streetui/testing`
  subpath (and `@streetui/compiler/diagnostics`). Deliberately kept **off** the
  runtime `streetui` barrel and out of `compile()` so it tree-shakes away and
  never regresses initial render.

### Not claimed

- No cross-framework performance claim is made. React/Vue/Svelte/Solid harnesses
  exist but could not run (offline registry 403, no Chromium/Playwright);
  competitor and real-browser results are **BLOCKED, not faked**. All numbers are
  happy-dom/Node and v1.2-vs-v1.1 only. See
  [`V1.2-PERFORMANCE-REPORT.md`](./V1.2-PERFORMANCE-REPORT.md).

## 1.1.0 — Performance: keyed-list reconciler

A **minor, additive** release. No breaking changes over 1.0.0; existing code
compiles and runs unchanged. The v1.0 architecture (DSL → Compiler → Semantic
Graph → Runtime → direct DOM renderer; no virtual DOM; no second reactive
system; one public `streetui` package) is fully preserved.

### Performance (measured, happy-dom / Node, 10k-row keyed list)

- Reactive keyed lists now use a **lazy reconciliation plan** with an
  identity short-circuit (a reused row whose item reference is unchanged does
  zero work) plus a **longest-increasing-subsequence** minimal-move DOM
  reorder. Measured medians vs 1.0.0: append −45%, prepend −87%, remove −45–50%,
  reorder −89%, update-item −52%.
- **Disclosed regression:** full-list `reverse` is ~5.5% slower (its inherent
  worst case — LIS length 1 ⇒ N−1 moves). Not hidden.
- Scalar fine-grained reactivity is unchanged and remains optimal: a single
  signal update is still exactly one DOM mutation; deep-state updates touch one
  node; SSR output is byte-identical; hydration still creates zero nodes.
- Runtime bundle grew ~4% (gzip 27488 → 28680 B) — a deliberate size-for-speed
  trade on the hottest path.

### DevTools

- `inspectApplication(...).perf` gains a count-only `reactiveLists` field (the
  number of signal-driven `listOf` sites using the optimised path). No new UI.

### Not claimed

- No cross-framework performance claim is made. React/Vue/Svelte/Solid harnesses
  exist but could not run (offline, no browser); competitor results are BLOCKED,
  not faked. All performance claims are v1.1-vs-v1.0 only. See
  [`V1.1-PERFORMANCE-REPORT.md`](./V1.1-PERFORMANCE-REPORT.md).

### Version alignment

- Every public package and `CLI_VERSION`/`VERSION` move to `1.1.0`; coordinated
  stability tests updated to match.

## 1.0.0 — Stable public release

This is a **stabilization** release, not a feature release. It freezes the API
surface that grew across the 0.x series and aligns every published package on a
single version. There are **no breaking changes to the public API** relative to
0.9; existing 0.9 code compiles and runs unchanged. See
[`docs/migration-to-1.0.md`](./docs/migration-to-1.0.md).

### Version alignment

- Every public package now publishes at `1.0.0`. Internal dependency edges use
  `workspace:*` in-repo and are rewritten to the exact `1.0.0` at pack time.
- `@streetui/cli` `CLI_VERSION` is corrected from `0.6.0` to `1.0.0`, so
  `streetui --version` and the framework version stamped into scaffolded
  projects match the release.
- Project templates (`basic`, `ssr`) now pin their `@streetui/*` dependencies to
  the framework version token instead of a stale `0.1.0`, so `create` scaffolds a
  project whose dependencies resolve to the installed framework.

### API surface (frozen)

- 168 public values and 171 public types across 17 packages, all classified
  **stable** — zero `deprecated`, `experimental`, or `internal` exports leak from
  a public barrel. The machine-readable inventory is
  [`dist-tarballs/api-inventory.json`](./dist-tarballs/api-inventory.json),
  produced by `scripts/api-inventory.mjs` from the built `.d.ts` files.
- Each public package carries a `public-api.stability.test.ts` contract test that
  asserts its frozen export list is present (and, where behavior is verified,
  exercises it), so an accidental removal or rename fails CI.

### Release tooling

- `scripts/release-check.mjs` enforces, as errors: version divergence across the
  public set, missing per-package `README.md`/`LICENSE`, `file:`/`link:`/`portal:`
  internal-source protocols, and missing `dist/`. It writes an enriched release
  manifest (git commit + channel) and never mutates the tree.
- `scripts/api-inventory.mjs` generates the public API inventory used for the
  §44 report and the stability tests.

### Verified in this release

- Build 27/27 packages, typecheck 27/27, and the full test suite green
  (619 tests, up from the 0.9 baseline of 571; no test deleted, skipped, or
  weakened).
- All 17 public packages pack to tarballs at `1.0.0`; an offline consumer smoke
  test imports and server-renders through both the ESM and CJS entry points.

### Known gates NOT validated in this environment

Honesty about what could not be proven here (see
[`docs/browser-support.md`](./docs/browser-support.md)):

- **Real-browser validation is BLOCKED** — no Chromium/Chrome/Firefox/Playwright
  is available in the build sandbox. Hydration and DOM behavior are validated
  against a spec-compliant DOM (happy-dom/jsdom), not a shipped browser.
- **Registry publication is BLOCKED** — no reachable npm registry. Packaging is
  proven up to locally-built tarballs and an offline consumer install; nothing has
  been published, and no "available on npm" claim is made.

## 0.9.0 — Ecosystem: DevTools, testing, observability, docs portal

Headless DevTools (`createDevTools`, reactive inspectors, sensitive-by-default
redaction), a testing package (`render`, role/text queries, `waitFor`,
`renderServerThenHydrate`), observability sinks (`DiagnosticSink`,
`frameworkError`, hydration diagnostics — no telemetry, no network sends), a
non-mutating release check, and the documentation portal.

## 0.8.0 — Packaging & production hardening

Offline tarball consumer gate (no workspace linking), production-server security
hardening, and the full-app end-to-end example.

## 0.7.0 — Performance

Benchmark package, hot-path profiling and evidence-backed optimizations,
devtools performance surface, and bundle-size analysis.

## 0.6.0 — Platform & CLI

`@streetui/cli` (`create`/`dev`/`build`/`start`), project scaffolding and
templates, config and environment model, dev server, and production build/start.

## 0.5.0 — Forms, context, accessibility, i18n

Forms and validation, the context system, accessibility primitives, and
internationalization foundations.

## 0.4.0 — SSR & hydration

Server renderer (`renderToString`), `hydrate()` with node adoption and local
self-repair, resource dehydration, and router SSR integration.

## 0.3.0 — Resources & error boundaries

`resource()` reactive async lifecycle and `errorBoundary` in the DSL.

## 0.2.0 — Router

Route matching, navigation, and lifecycle.

## 0.1.0 — Foundations

The semantic pipeline: TypeScript DSL → compiler → semantic application graph →
runtime → DOM renderer, with the framework's own reactivity and keyed
reconciler. No virtual DOM, no React/Vue/Preact, no JSX runtime.
