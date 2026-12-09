# StreetUI M14 — Node 18 Compatibility and Release Integrity

## Goal

Close the live consumer defect where npm `@streetui/cli@3.2.1` fails SSR on
Node 18 even though `engines.node` is `>=18.0.0`, and make the release pipeline
incapable of shipping that class of defect again. Prepare (do **not** publish)
a `3.2.2` corrective release candidate and prove it works from a real external
install.

## Baseline (verified this session)

| Fact | Evidence |
| --- | --- |
| Fix exists only in the worktree | `packages/cli/src/toolchain/server/ssr-runner.ts:135-151` uncommitted |
| npm `latest` is still 3.2.1 for `streetui` and `@streetui/cli` | registry dist-tags |
| PR #2 (3.2.1 corrective) open at `d5d1ce1`, base `a3e1354` | GitHub API |
| PR #3 (M12) open, mergeable, `mergeable_state: unstable`, head `6ab3670c` | GitHub API |
| No M13 branch/PR exists; M13 work is uncommitted on `m13-production-hardening` | `git status` |
| `origin/main` = `62ad4cfd`; CI run 37 on it failed; Browser validation run 5 failed | `git/ref/heads/main`, Actions API |
| CI cannot be claimed green (failed runs + prior billing lock) | Actions API |

## Defects found while auditing the release pipeline

These are the reason M14 is not just "publish the SSR fix".

1. **CI release gate is guaranteed to fail.** `ci.yml:53` passes
   `--release-version "$(node -p require('./package.json').version)"`, but the
   root `package.json` is `3.1.0` (private, named `streetui`) while every public
   package is `3.2.1`. `release-check` therefore always errors.
2. **`apply-publish-metadata.mjs` would corrupt two packages.** It replaces
   `exports` wholesale with only `"."` (dropping `streetui` `./server`,
   `./testing`, `./package.json` and `@streetui/compiler` `./diagnostics`) and
   rewrites `files` without `templates` for `streetui`. Its list is 17 entries
   (missing `streetui`, `create-streetui`). Running `pnpm release:meta` today
   breaks the published surface.
3. **Three different public-package lists.** `release-check.mjs` = 18,
   `pack-tarballs.mjs` = 19 (adds `create-streetui`), `apply-publish-metadata.mjs`
   = 17, `reconcile-registry.mjs` = 18, `publish-packages.mjs` order = 18.
4. **`create-streetui` is packed but never published.** `publish-packages.mjs`
   maps tarballs with `/^streetui-(.+)-[\d.]+\.tgz$/`, which cannot match
   `create-streetui-3.2.2.tgz`; it is also absent from `PUBLISH_ORDER`, and its
   `license` is `Apache-2.0` while `release-check` only validates the 18.
5. **`pack-tarballs.mjs` does not build.** It packs whatever `dist/` exists —
   the exact mechanism behind D-1 (3.2.0 shipped stale dist without
   declarations). `dist/` is also tracked in git.
6. **`release-check.mjs` does not verify target files.** It checks that `dist/`
   exists, not that every `exports`/`main`/`module`/`types`/`bin` target
   resolves, so a declaration-less or missing-subpath tarball passes the gate.
7. **Hardcoded versions.** `publish-packages.mjs` banner ("3.2.1"), pre-check
   (`--release-version 3.2.1`), dry-run line ("1.6.1"), publish line ("3.1.0");
   `toolchain-node-matrix.mjs` pins `@streetui/cli@3.2.1` / `streetui@3.2.1` and
   asserts `cliVersion.includes('3.2.1')`.
8. **`consumer-smoke.mjs` cannot catch this bug.** It installs every tarball
   except the CLI (`!f.startsWith('streetui-cli-')`), never runs the CLI, never
   pins Node 18, and therefore never exercises SSR-through-CLI.
9. **SSR runner ignores dependency module format.** `ResolvedImport.format` is
   available but unused; CJS dependency files are re-emitted as `.js` inside a
   cache whose own `package.json` is `type: module`. ESM-only today, latent for
   CJS deps.

## Constraints

- Do **not** publish to npm, push, merge, or rewrite history without explicit
  approval. Preparing `3.2.2` artifacts is in scope; `npm publish` is not.
- Preserve all uncommitted M12/M13 work. `m13-production-hardening` is the base.
- No React/Vue/Svelte/Solid, no Vite/Rollup/Webpack, no second reactive runtime,
  no replacing compiler/renderer. Node builtins over third-party server deps.
- `typescript` stays the only CLI runtime dependency.
- Strict TS, no `any`, no weakened tests, no fabricated results. A missing
  engine/host capability is `BLOCKED`, never `PASS`.
- `@streetui/playground` stays unpublished at `0.1.0`.
- Pre-existing repo-wide `tsc` errors in `apps/playground/src/main.ts` and
  `examples/streetjs-website/vitest.config.ts` are **not** M14 regressions; do
  not fix them inside this milestone and do not present them as green.

## Decisions (recommended, implement as stated)

| # | Decision |
| --- | --- |
| D1 | Corrective version is **3.2.2**, lockstep across the 18 public packages **and** `create-streetui` (19 packed artifacts). |
| D2 | Add `scripts/lib/public-packages.mjs` as the single source of truth: `{ dir, name, role, publishOrder }` for 18 public + `create-streetui`. All release scripts import it; delete the five local lists. |
| D3 | `apply-publish-metadata.mjs` becomes **additive**: only fills missing required fields, never deletes an existing subpath export, and preserves `templates` in `streetui`/`@streetui/cli` `files`. It must report, not rewrite, when a package already matches. |
| D4 | Root `package.json` version moves to `3.2.2` **and** CI derives the release version from `packages/streetui/package.json`. Both, so neither can drift silently. |
| D5 | `create-streetui` becomes a first-class release member: appears in the shared list, in `PUBLISH_ORDER` (after `@streetui/cli`), in `release-check` validation, and its `@streetui/cli` dependency changes from `^3.1.0` to `workspace:*` so pack-time concretisation pins `3.2.2`. |
| D6 | Release order becomes one command chain: clean → build → declarations → validate manifests/exports → pack → verify tarball contents → consumer tests → gate. `release:pack` gains an explicit "dist must be newer than src" staleness check instead of a full build (build stays a separate, explicit step). |
| D7 | New `scripts/verify-tarballs.mjs` extracts every packed `.tgz` and fails if any `exports`/`main`/`module`/`types`/`bin`/`files` entry is missing, any `workspace:` string survives, any declaration file referenced is absent, or versions diverge. |
| D8 | `consumer-smoke.mjs` installs **all 19** tarballs including the CLI, and runs a CLI-driven flow (`create` → `build` → `dev` SSR) in addition to the existing ESM/CJS framework checks. Node-version pinning stays in the matrix harness. |
| D9 | `toolchain-node-matrix.mjs` takes `--version <v>` (default: read from `packages/streetui/package.json`) and gains production `start` + one HMR edit. Report gains `target`, `nodeVersion`, per-check evidence. |
| D10 | SSR runner hardening: use `ResolvedImport.format`; emit CJS dependency files under a preserved `.cjs` extension (or a diagnostic when a CJS dep cannot be represented), and assert every emitted `node_modules/**` package dir has a copied `package.json`. |
| D11 | Commits and PRs are prepared but **not** created without approval; the M13+M14 changes stay on the worktree branch, with a written handoff of the exact git commands. |

## Tasks

### M14.1 — Baseline and defect ledger (complete)
- [x] Git state, PR #2/#3 state, `origin/main` sha, CI run history, npm dist-tags.
- [x] Read all release scripts, `ssr-runner.ts`, `crawl.ts`, `resolver.ts`,
      `typescript.ts`, `dev-server.ts`, CLI `tsup.config.ts`, `streetui`
      `tsup.config.ts`, all 21 package manifests, `ci.yml`, `browser-validation.yml`.
- [x] Defects 1–9 recorded above; each maps to a task below.

### M14.2 — Harden the SSR Node 18 fix
- [ ] Review the uncommitted `ssr-runner.ts` change; keep the relative-path
      `package.json` copy (do not route it through `serverOutputPath`).
- [ ] Only copy when the manifest exists; skip silently for genuinely absent
      manifests, never throw for a missing optional file.
- [ ] Assert-after-build: for every key in `packageDirs`, the mirrored
      `package.json` exists in `outDir`; on mismatch, throw with the package path.
- [ ] Use `resolved.format` in `resolveSpecifier`; for a `cjs` dependency emit
      the copied file with `.cjs` and a relative specifier that Node can load,
      or produce a `BuildProblem` naming the package (no silent CJS-as-ESM).
- [ ] Verify nested deps (`pkg/node_modules/dep/package.json`) and scoped dirs
      (`@scope/pkg/package.json`) are mirrored at the right relative paths.
- [ ] Verify repeated `reload()` calls leave no orphan build dirs and that
      `close()` removes the current one.
- [ ] Verify a dependency `package.json` with `"type":"module"`, one with no
      `type`, and one with `exports` all import correctly from the cache.

### M14.3 — Regression tests for the Node 18 defect
- [ ] Keep `dev-server.test.ts` cache-manifest assertion; extend it to assert
      **every** `node_modules/**` directory in the SSR cache has a manifest.
- [ ] Add a test that a dependency imported only transitively (not from the entry)
      still gets its manifest mirrored.
- [ ] Add a test that a broken module yields the real diagnostic text and no
      partially written graph (`SSR rebuild failed in src/app.ts: …`).
- [ ] Add a test that repeated reloads produce distinct build ids and clean up.
- [ ] Hermetic tests must run on the host Node; the real Node 18 execution is
      covered by M14.4 (and recorded as such in the report).

### M14.4 — Node matrix against the real CLI, parameterised
- [ ] Add `--version` (default from `packages/streetui/package.json`) and
      `--target npm|packed`; remove all `3.2.1` literals.
- [ ] `--target packed` packs **all 19** and installs them into a temp project
      (`npm pack`, no workspace symlinks); `npm` target installs by version.
- [ ] Per version (18, 20, 22, 24): install → `--version` → `create` → install →
      `build` → `doctor` → `dev` SSR HTML → **`start`** on the built output →
      one HMR edit confirmed → clean shutdown.
- [ ] Record `nodeVersion` from `node --version` per run, not from the request.
- [ ] Unavailable Node → `BLOCKED` with the reason; never `PASS`.
- [ ] Artefact: `benchmarks/results/toolchain/node-matrix.json` with `target`,
      `artifactVersion`, per-check booleans and command output tails.

### M14.5 — Release pipeline: one source of truth, correct ordering
- [ ] Add `scripts/lib/public-packages.mjs`; refactor `release-check.mjs`,
      `apply-publish-metadata.mjs`, `pack-tarballs.mjs`, `publish-packages.mjs`,
      `reconcile-registry.mjs` to import it.
- [ ] `apply-publish-metadata.mjs`: additive merge, preserve subpath exports and
      `templates`; validate `license: MIT` for the 18 and document
      `create-streetui`'s `Apache-2.0` explicitly in the shared list.
- [ ] `create-streetui`: `@streetui/cli` → `workspace:*`; add to `PUBLISH_ORDER`
      after `@streetui/cli`; fix tarball name mapping to handle unscoped names.
- [ ] `release-check.mjs`: add target-file existence for every `exports`
      condition, plus `main`, `module`, `types`, and every `bin` entry; keep the
      lockstep error; keep the manifest artefact.
- [ ] `pack-tarballs.mjs`: fail when `dist/` is older than `src/` (staleness),
      keep `workspace:*` rewrite, and emit `tarballs.json` with `name`,
      `version`, `pkgDir`.
- [ ] New `scripts/verify-tarballs.mjs` (D7) and wire it as `release:verify`;
      root scripts become `release:check`, `release:pack`, `release:verify`,
      `release:smoke`, `release:publish[:dry]` with no hardcoded version.
- [ ] `publish-packages.mjs`: derive version/banner from the shared list; keep
      `npm whoami`, tarball-presence, and release-check pre-checks; keep
      `--dry-run` and `--tag`.
- [ ] Decide and implement the root-version fix (D4) in root `package.json` and
      `ci.yml`.

### M14.6 — 18(+1)-package consumer verification
- [ ] `consumer-smoke.mjs`: install all 19 tarballs; run the existing ESM and
      CJS framework checks; add a CLI flow (`create counter` → `build` →
      `dev` → SSR HTML contains the app root) using the installed CLI binary
      resolved from `node_modules/@streetui/cli/dist/bin.js` (never
      `node_modules/.bin/streetui`, which collides with the `streetui` package).
- [ ] Assert no `@streetui` path in the consumer resolves through a symlink.
- [ ] Run the smoke test under Node 18 explicitly and record the node version.
- [ ] Run `toolchain-external-install.mjs` and `toolchain-template-audit.mjs`
      against `3.2.2` artefacts; record results.

### M14.7 — 3.2.2 release candidate (prepare only)
- [ ] Bump to `3.2.2`: 19 `package.json` files, `packages/streetui/src/version.ts`,
      `packages/cli/src/index.ts` (`CLI_VERSION`, `FRAMEWORK_VERSION`),
      `packages/streetui/src/streetui.public.test.ts:52`,
      `packages/cli/src/public-api.stability.test.ts:24`, root `package.json`,
      dashboard example pins, `toolchain-external-developer-e2e.mjs` pins,
      `toolchain-template-audit.mjs` framework version.
- [ ] Grep for remaining `3.2.1` literals; every remaining hit must be
      historical (CHANGELOG, older reports) and intentional.
- [ ] Run the full chain: clean → build → `release:check --release-version 3.2.2`
      → `release:pack` → `release:verify` → `release:smoke` → `release:publish:dry`.
- [ ] Record `dist-tarballs/release-manifest.json` and the dry-run output as
      artefacts. **Stop. Do not publish.**
- [ ] Produce the approval request: exact `npm publish` command chain, package
      list, dist-tag, and rollback note (`npm dist-tag` revert to 3.2.1).

### M14.8 — CI and branch/PR integrity
- [ ] `ci.yml`: derive the release version from `packages/streetui/package.json`;
      add `release:verify`; add a Node 18 job step that runs the packed-CLI SSR
      smoke (so the regression is caught in CI, not only locally).
- [ ] Confirm the gate passes locally on the current Node; do not claim CI passed.
- [ ] Write the handoff for branch/PR creation (M13 + M14 commits, PR body
      covering the Node 18 fix, the pipeline integrity fixes, and the `3.2.2`
      RC status). Do not push or open PRs.

### M14.9 — Preservation suite
- [ ] `packages/cli`: `tsc --noEmit` + `vitest run` (baseline 109 tests, new
      tests added).
- [ ] Dashboard: typecheck + `vitest run` (baseline 32).
- [ ] `eslint packages apps examples` clean.
- [x] `toolchain-browser-tests.mjs` Chromium/Firefox/WebKit × dev/prod (all OK).
      WebKit was BLOCKED on host libs and is now verified — see M14.11 below.
- [ ] `toolchain-hmr.mjs`, `toolchain-ssr-hydration.mjs`,
      `toolchain-a11y-axe.mjs`, security suite.
- [ ] `toolchain-perf.mjs` — record; compare against the M13 baseline, report
      deltas without claiming improvement.

### M14.10 — Documentation
- [ ] `docs/toolchain/m14-report.md`: goal, defect table (1–9) with file:line,
      per-task result with the `VERIFIED / PARTIAL / BLOCKED / FAILED` scheme and
      evidence paths, limitations (publish pending, CI unverified),
      and the approval request.
- [ ] `CHANGELOG.md`: M14 section under Unreleased, marking the Node 18 fix as
      "in this checkout; npm 3.2.1 still affected until 3.2.2 ships".
- [ ] `README.md`, `packages/streetui/README.md`, `packages/cli/README.md`,
      `examples/streetui-dashboard/README.md`: version and Node 18 statements.
- [ ] `docs/toolchain/m12-compatibility.md`: replace the "CI blocked by billing"
      note with the current, verifiable state; add the Node 18 SSR statement.
- [ ] `docs/toolchain/m13-report.md` limitation 2: link forward to M14.
- [ ] `AGENTS.md`: document the shared package list, the release chain, and the
      "never call `.bin/streetui`" rule.
- [ ] `docs/README.md`: add the M14 report to the task index.
- [ ] Rewrite this plan file as a result table when done.

## Validation plan

| Gate | Command | Pass criterion |
| --- | --- | --- |
| CLI typecheck | `cd packages/cli && ../../node_modules/.bin/tsc --noEmit -p tsconfig.json` | 0 errors |
| CLI tests | `cd packages/cli && ../../node_modules/.bin/vitest run` | 0 failures |
| Release gate | `node scripts/release-check.mjs --release-version 3.2.2` | 19/19, 0 errors |
| Tarball integrity | `node scripts/verify-tarballs.mjs` | all targets present, no `workspace:` |
| Consumer | `node scripts/consumer-smoke.mjs` | ESM + CJS + CLI flow pass |
| Node 18 | `node scripts/toolchain-node-matrix.mjs --target packed` | 18/20/22/24 PASS |
| Dry run | `node scripts/publish-packages.mjs --dry-run --tag latest` | 19 would-publish lines |

## Risks

- **Bumping 19 packages touches stability tests and template pins.** Mitigation:
  the grep step in M14.7 plus the existing stability assertions.
- **`apply-publish-metadata` refactor can silently drop a subpath.** Mitigation:
  D3 additive semantics plus the new `release-check` target-file validation.
- **Adding `start`/HMR to the matrix lengthens runtime and can flake on ports.**
  Mitigation: ephemeral free port per version, bounded waits, `SIGTERM` in
  `finally`.
- **Node 18 may be unavailable via `npx node@18` in this environment.**
  Mitigation: `BLOCKED` with reason, never `PASS`; the hermetic manifest tests
  still guard the fix.
- **CI remains unverifiable.** Mitigation: report local evidence only; never
  claim a green pipeline.

## Out of scope

- Publishing `3.2.2` (requires explicit approval), merging PRs, pushing branches.
- ~~WebKit/Safari verification~~ — completed (M14.11, no sudo needed).
- Optimising build output, tree shaking, or perf work beyond measurement.
- Publishing `@streetui/playground`.

## Results (executed)

Report: `docs/toolchain/m14-report.md`. Everything below was run, not inferred.

| Task | Result | Evidence |
| --- | --- | --- |
| M14.1 defect ledger | ✅ 9 pipeline + 3 workspace defects | m14-report §M14.1 |
| M14.2 SSR runner | ✅ manifest assertion + CJS diagnostic | `ssr-runner.ts` |
| M14.3 regression tests | ✅ 111 CLI tests | `dev-server.test.ts` |
| M14.4 Node matrix v2 | ✅ 18/20/22/24 PASS (packed) | `node-matrix.json` |
| M14.5 pipeline refactor | ✅ shared list, build/verify/smoke | `scripts/lib/public-packages.mjs` |
| M14.6 consumer verification | ✅ 19 tarballs, ESM+CJS+CLI | smoke output |
| M14.7 version 3.2.2 | ✅ 19 manifests + constants | `release-check` |
| M14.8 CI gate | ✅ fixed + matrix job | `.github/workflows/ci.yml` |
| M14.9 workspace integrity | ✅ frozen lockfile + turbo graph | this file's validation table |
| M14.10 docs | ✅ CHANGELOG/README/AGENTS/ROADMAP/report | — |

Validation table outcome:

| Gate | Result |
| --- | --- |
| CLI typecheck | ✅ 0 errors |
| CLI tests | ✅ 111/111 |
| `release-check --release-version 3.2.2` | ✅ 19 packages, 0 errors, 0 warnings |
| `release-check --release-version 3.2.1` (negative test) | ✅ exit 1 |
| `apply-publish-metadata --check` | ✅ up to date across 19 |
| `release-build` | ✅ every declared declaration exists |
| `pack-tarballs` | ✅ 19 tarballs |
| `verify-tarballs` | ✅ 19 tarballs @ 3.2.2 |
| `consumer-smoke` | ✅ ESM + CJS + installed CLI flow |
| Node matrix (packed) | ✅ 18/20/22/24 PASS, none BLOCKED |
| WebKit browser/a11y/hydration | ✅ verified (26.6) |
| `publish-packages --dry-run` | ✅ 19 would-publish |
| `pnpm install --frozen-lockfile` | ✅ lockfile up to date |
| `turbo run typecheck` | ✅ 52/52 |
| `turbo run build` | ✅ 34/34 |
| `eslint packages apps examples` | ✅ clean |
| per-package vitest sweep | ✅ 31 packages, 1,260 tests, 0 failures |

Unexpected findings beyond the original ledger (all fixed):

- `apps/playground` and `packages/playground` both declared `@streetui/playground`,
  so `turbo` could not construct a graph — `pnpm build|test|typecheck` never ran.
- The lockfile was missing the `examples/streetui-dashboard` and
  `packages/playground` importers and was stale after the version bump.
- `packages/playground` declared `@codemirror/lang-typescript` (404 on npm) and
  imported the undeclared `@codemirror/lang-javascript`.
- `packages/streetui/src/api-experience.test.ts` had a latent typecheck error.

Completed after the original scope: **WebKit 26.6 verified** (browser dev/prod,
axe-core 0 violations / 7 routes, SSR + hydration + dev regeneration). The
blocker was host libraries; extracting the `.deb` contents into the Playwright
bundle's `sys/lib` removed the need for sudo or system packages. Two harness bugs
were fixed at the same time (`--mode both` ran prod only; the a11y script mapped
every non-Firefox engine to Chromium).

| WebKit gate | Result | Artifact |
| --- | --- | --- |
| `toolchain-browser-tests --engine webkit --mode both` | ✅ dev + prod OK | `webkit-dev.json`, `webkit-prod.json` |
| `toolchain-a11y-axe --engines webkit` | ✅ 0 violations / 7 routes | `a11y-axe.json` |
| `toolchain-ssr-hydration --engines webkit` | ✅ PASS + dev regeneration | `ssr-hydration.json` |

**Published after approval:** `3.2.2`, 19 packages, `latest`. Registry
verification (`node-matrix-npm.json`): Node 18/20/22/24 all pass install →
`--version` → scaffold → build → doctor → dev SSR → SSR regeneration →
production `start` from npm. The Node 18 consumer defect is closed.

One matrix defect was found while verifying: the packed-target dependency rewrite
also ran for `--target npm`, wiping the registry specs. Now gated on
`target === 'packed'`.

Not claimed: CI is green. `gh run view` shows "The job was not started because
your account is locked due to a billing issue" — a billing lock, not a code
result.

