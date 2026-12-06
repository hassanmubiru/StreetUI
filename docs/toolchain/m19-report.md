# M19 — Release readiness and external verification

**Status:** `3.4.0` release commit created and pushed to `release-v3.4.0`; PR #8
is open as a draft. The two Vercel preview checks now pass. GitHub Actions CI is
still blocked by the account billing lock, so nothing has been merged, tagged,
published, or promoted. Latest published npm remains `3.3.1`.

This report distinguishes `local-workspace`, `local-packed`, `npm-registry`, and
`github-actions` evidence. A command is listed as passed only after it was run.

## Source and integration

- Original M15–M18 worktree HEAD: `558ecbf7`.
- Fetched integration base: `origin/main@eca76c3` (23 newer commits preserved).
- Release branch: `release-v3.4.0`.
- M15–M18 integration commit: **`fcbe6f3b`** (`feat: integrate framework and UI
  foundations (M15-M18)`), 105 source/docs/test/script paths.
- `3.4.0` release commit: **`fb665905`** (`feat: release 3.4.0 — M15-M18
  coordinated release`), version bump across 20 manifests plus M19 report,
  CHANGELOG, README, roadmap and release-process updates.
- Excluded: dependency installs, `dist`, `.turbo`, `.vite`, tarball metadata,
  benchmark outputs, `.kilo`, scratch probes, and the unrelated pre-existing
  wholesale `m15-12-report.md` rewrite.
- The old playground manifest and lockfile patches were not copied: current main
  already superseded them.

Integration repairs required by the newer main:

- `packages/playground/package.json` declares `@types/node`; without it the new
  main's own strict playground typecheck cannot find Node declarations. The
  lockfile was regenerated from manifests and frozen installation verified.
- The website redesign changed stable `#brand` to `#nav-brand` without updating
  tests/harnesses and removed home-route `head()` metadata. `#brand` and explicit
  home `page.head(...)` are restored without reverting the redesign.

## M19 release-safety changes

- `scripts/lib/tarball-integrity.mjs` centralizes SHA-512/SRI handling with three
  new regression tests.
- `scripts/reconcile-registry.mjs` now requires registry integrity to match the
  preserved candidate bytes. File-list equality alone is no longer a `MATCH`.
- `scripts/toolchain-registry-e2e.mjs --version` selects both the requested CLI
  artifact and expected CLI version.
- `scripts/toolchain-external-install.mjs --tarballs <dir>` and
  `scripts/m18-c5-packed-check.mjs <dir>` reuse the exact candidate.
- `scripts/promote-packages.mjs` provides read-only dry-run, exact reconciliation,
  ordered/idempotent dist-tag operations, and post-promotion verification. Root
  `release:promote` / `release:promote:dry` scripts expose it.

## Candidate evidence (`local-workspace`)

| Check | Result |
|---|---|
| Frozen dependency installation | Passed before integration and after the manifest repair |
| Full integrated typecheck | **52/52** after the playground declaration repair; repeated at 3.4.0 |
| Full integrated test run | 51/52 initially, with the two newer-main website regressions |
| Repaired website suite | 71/71 passed |
| Full 3.4.0 test run | **52/52** |
| ESLint `packages apps examples scripts` | Clean |
| Shared-lib tests after M19 helpers | **45/45** |
| CI workflow audit | **252 assertions**, OK |
| Dependency policy | 0 defects; 35 advisory occurrences confined to root dev tooling/an example |
| Publish metadata | Up to date across all 19 packages |
| Release build/check | Build and source/ESM/CJS/bin identities aligned; stable 3.4.0 manifest, 0 warnings |
| Public API inventory | 711 values / 476 types / 23 subpaths across 19 packages |
| Template audit | **PASS ×10** |
| Bundle budgets | Passed |
| Managed styles | **6/6 verified**, Chromium/Firefox/WebKit × dev/prod |
| General browser acceptance | **6/6 verified**, all scenarios on all three engines in dev/prod |
| SSR/hydration | **3/3 PASS**, plus dev SSR regeneration |
| Axe accessibility | **3/3 verified**, 0 violations across 7 routes per engine |

The interim 51/52 run is retained for diagnosis but is not represented as the
final gate; the final candidate run is 52/52.

## Packed and external candidate evidence (`local-packed`)

Candidate: `/tmp/kilo/m19-candidate-3.4.0-precommit-fcbe6f3b`, built from
`fcbe6f3b` plus the then-uncommitted M19 release changes. Nineteen SHA-256 and
SHA-512 pairs are preserved in `candidate-hashes.json`. A commit-specific pack is
required after the release commit and again after landing on main.

| Check | Result |
|---|---|
| Tarball verification | **19/19 @ 3.4.0**, names, versions, subpaths, bin entries and manifest aligned |
| Consumer smoke | ESM, CJS, installed CLI create→build→dev SSR, and strict NodeNext all passed; report written to `benchmarks/results/toolchain/m19/consumer-packed.json` |
| Packed SSR/type proof | `renderStyles` and token surface resolve from `streetui/server`; the 12 relabelled umbrella names still resolve as types |
| Offline external install | Both basic and SSR templates passed create/install/doctor/build; dev SSR also passed |
| Packed Node matrix | **18, 20, 22, 24: PASS** |
| Packed dashboard E2E | **3/3 VERIFIED** on Chromium 153.0.8010.12, Firefox 159.0 and WebKit 26.6; forms, navigation, filters, accessibility, theme, screenshots and clean consoles |

## Release commit, pull request and deploy repair

- `3.4.0` release commit `fb665905` created; `release-v3.4.0` pushed to origin.
- Draft PR #8 (`release-v3.4.0` → `main`) opened. Head SHA tracks the branch.
- Rebuilt `dist` from the release commit and repacked 19 tarballs. Compared to
  the precommit pack: 18/19 are byte-identical; `streetui` differs only in
  generated `.d.ts` comment formatting (Vercel/tsup build ordering), while the
  runtime `index.js`/`server.js` bundles are byte-identical.
- Vercel preview deploys were broken for both example projects and had been for
  at least seven days (production included) — a pre-existing dashboard
  misconfiguration, not a release regression. Repaired in `e79d5dad` and
  `698e14b1`:
  - `examples/streetjs-website/vercel.json`: perform a real build
    (`node build.mjs`, `npm ci`) instead of `echo 'dist already built'` (since
    `dist/` is gitignored), and route `/(.*)` to the `/api/render` serverless
    function endpoint rather than the static `.mjs` file. Vercel project root was
    corrected to `examples/streetjs-website` via the API.
  - `examples/streetui-dashboard/package.json`: invoke
    `node ./node_modules/@streetui/cli/dist/bin.js <cmd>` directly, avoiding the
    documented `streetui` named-bin collision that produced
    `streetui: command not found` on Vercel.
- Verified live: `streetjs-website` preview returns HTTP 200 with real SSR HTML;
  `streetui-dashboard` preview builds **Ready**. Both Vercel PR checks now pass.

## External gates (not run)

- PR and main `github-actions` workflows on the exact landed release SHA. Every
  Actions job fails to start with the annotation "The job was not started because
  your account is locked due to a billing issue." This is the sole blocker for
  `mergeStateStatus: UNSTABLE`.
- `3.4.0@next` publication and exact 19/19 registry reconciliation.
- npm consumer smoke, Node matrix, dashboard E2E, registry E2E and compatibility.
- Promotion to `latest`, fresh `npm create streetui@latest` acceptance, tag
  `v3.4.0`, and GitHub Release.

GitHub Actions remains unavailable while the account billing lock persists. If
that lock remains, M19 stops at candidate-ready/blocked; it cannot be called a
completed published release.
