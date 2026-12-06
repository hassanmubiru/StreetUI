# M15.15 — Post-publish acceptance of StreetUI 3.3.1

Date: 2026-12-02
Scope: verification + release-integrity corrections.
Evidence roots: `benchmarks/results/toolchain/m15-15/`, `/tmp/kilo/m15-15-verify-3.3.1/`.

## 0. Summary

| # | Category | Result |
|---|---|---|
| 1 | Version consistency (20 manifests, 3 source constants, ESM/CJS/bin) | VERIFIED |
| 2 | Release build + tarball hashes | VERIFIED |
| 3 | Content equivalence to published 3.3.1 | VERIFIED (two documented, non-code deltas) |
| 4 | Consumer smoke — packed and npm | VERIFIED |
| 5 | Node 18/20/22/24 — packed and npm | VERIFIED |
| 6 | Regression suite | VERIFIED |
| 7 | Browser matrix (chromium/firefox/webkit) | VERIFIED |
| 8 | Agent workflows (JSON contract, control API, visual e2e) | VERIFIED |
| 9 | Accessibility (full axe + visual a11y) | VERIFIED |
| 10 | Registry reconciliation — 3.3.1 delta and 3.3.0 baseline | VERIFIED |
| 11 | Performance | VERIFIED |
| 12 | Documentation status | VERIFIED (corrected in this task) |
| 13 | GitHub Actions | **BLOCKED** — account billing lock |
| 14 | Remaining risks / recommendation | see §14 |

Overall: **VERIFIED for every locally executable release-critical gate**, with
`github-actions` permanently **BLOCKED** by an owner-side billing lock. A blocked
evidence target is not a pass and is never shown as one here.

## 1. Version consistency — VERIFIED

| Check | Command | Result |
|---|---|---|
| Root manifest | `node -e "require('./package.json').version"` | `3.3.1` |
| `packages/streetui/src/version.ts` | direct read | `export const VERSION = '3.3.1'` |
| ESM barrel | `node packages/streetui/dist/bin.js --version` | `3.3.1` |
| CLI bin | `node packages/cli/dist/bin.js --version` | `3.3.1` |
| CJS bundle | `require('./packages/streetui/dist/index.cjs').VERSION` | `3.3.1` |
| 19 public manifests + root | `release-check.mjs` | OK, 0 warnings |

The hardcoded-version test defect is closed: `packages/streetui/src/streetui.public.test.ts`
no longer asserts a literal `3.2.2`; it derives the expected value from
`packages/streetui/package.json` and asserts `VERSION === that`. The suite can no
longer silently disagree with the manifest at release time.

Evidence target: `local-workspace`.

## 2. Release build and tarball hashes — VERIFIED

```bash
node scripts/release-build.mjs --force
node scripts/release-check.mjs --release-version 3.3.1 --channel stable \
  --manifest /tmp/kilo/m15-15-verify-3.3.1/release-manifest-pre.json
node scripts/apply-publish-metadata.mjs --check
node scripts/pack-tarballs.mjs /tmp/kilo/m15-15-verify-3.3.1
node scripts/verify-tarballs.mjs /tmp/kilo/m15-15-verify-3.3.1
```

All exit 0: `RELEASE BUILD OK`, `RELEASE CHECK OK (0 warnings)`, `publish metadata
is up to date across 19 packages`, `19 tarballs written`, `TARBALL VERIFICATION OK
— 19 tarballs @ 3.3.1`.

SHA-256 of the packed candidate (`/tmp/kilo/m15-15-verify-3.3.1/`):

```
8feb1170…  create-streetui-3.3.1.tgz      4f1d4a51…  streetui-graph-3.3.1.tgz
8042d5ad…  streetui-3.3.1.tgz              a356c35b…  streetui-i18n-3.3.1.tgz
af6dd2d6…  streetui-cli-3.3.1.tgz          208e40de…  streetui-renderer-3.3.1.tgz
40c2ef3d…  streetui-compiler-3.3.1.tgz     f65c39e8…  streetui-router-3.3.1.tgz
62d23261…  streetui-context-3.3.1.tgz      5d5a141a…  streetui-runtime-3.3.1.tgz
b77b00ae…  streetui-core-3.3.1.tgz         866186fe…  streetui-scheduler-3.3.1.tgz
e2c5221d…  streetui-devtools-3.3.1.tgz     99336c0e…  streetui-state-3.3.1.tgz
9efeeacf…  streetui-dom-3.3.1.tgz          d84c7f82…  streetui-testing-3.3.1.tgz
9ce08c3f…  streetui-dsl-3.3.1.tgz          407dfa23…  tarballs.json
3f3fc762…  streetui-events-3.3.1.tgz
```

Full hashes are in `benchmarks/results/toolchain/m15-15/00-preflight.json` for the
preserved directories and can be regenerated with `sha256sum`. Evidence target:
`local-packed`.

## 3. Content equivalence to the published 3.3.1 artefacts — VERIFIED

Published `streetui@3.3.1` downloads as `sha1 9e88f8c6dc9523c265d9b171377a574a1580c0b7`
with `dist.integrity sha512-i5vzRpJTYQA/…`. The published tarball was re-downloaded
and extracted (`/tmp/kilo/pub-sui`) and compared file-by-file against the rebuilt
candidate.

- **18 of 19 packages are byte-identical** to the preserved pre-publish candidate
  `/tmp/kilo/m15-14-candidate-3.3.1/` (same SHA-256 for every `.tgz` except
  `streetui-3.3.1.tgz`).
- `streetui-3.3.1.tgz` differs because it is a re-gzip of the same content plus two
  documented source-level changes:
  1. `README.md` — the D7 documentation corrections (version line, `streetui/diagnostics`
     availability). This is the intended delta.
  2. `dist/*.d.ts` / `dist/*.d.cts` — JSDoc-only. Stripping comments from both sides
     gives **identical** declarations; every file present in the published tarball is
     present in the rebuilt one and vice versa (no added/removed files), and **no
     emitted `.js`/`.cjs` file differs**.

So: byte-identical gzip is explicitly *not* claimed; content equivalence is, and it
holds for 19/19 packages, with the only non-comment change being `README.md`.

### 3.1 Release-integrity defect found and fixed in this task

`release-build.mjs` drove `tsup` directly, so `packages/streetui`'s `build` script
step `node scripts/scrub-dts.mjs` never ran during a release build. `scrub-dts.mjs`
is the step that rewrites residual `@streetui/<pkg>` mentions inside bundled JSDoc to
the public `streetui` name; without it the published 3.3.1 declarations still say
e.g. ``e.g. `@streetui/renderer` `` and `import { streetui } from '@streetui/dsl'`.

`scripts/release-build.mjs` now runs `scripts/scrub-dts.mjs` after `tsup` when a
package ships one (convention-based, keeping the script free of a package-manager
dependency), and fails the build if the post-step fails. Rebuilding produces
declarations with 0 internal scoped names, and `diff` against the published tarball
then shows only the intended `README.md` delta in prose plus the comment scrub —
code is unchanged either way. This affects **future** releases only; the published
3.3.1 artefacts cannot be rewritten and must not be.

## 4. Consumer smoke — VERIFIED (packed and npm)
```bash
node scripts/consumer-smoke.mjs --target packed --version 3.3.1 /tmp/kilo/m15-15-verify-3.3.1 \
  --output benchmarks/results/toolchain/m15-15/consumer-packed.json
node scripts/consumer-smoke.mjs --target npm --version 3.3.1 \
  --output benchmarks/results/toolchain/m15-15/consumer-npm.json
```

Both exit 0 and print `CONSUMER SMOKE TEST PASSED — all phases executed (ESM, CJS,
CLI flow, strict TS)`. Phases: ESM import of every subpath, CJS require +
`streetui/diagnostics` diagnostics check, `create → build → dev SSR` via the installed
CLI (`CLI version: 3.3.1`, `dev SSR OK — 1053 bytes`), and a strict NodeNext
TypeScript consumer resolving **every declared package/subpath**.

Evidence targets: `local-packed` (`consumer-packed.json`) and `npm-registry`
(`consumer-npm.json`) — kept separate on purpose.

## 5. Node 18/20/22/24 — VERIFIED (packed and npm)

```bash
node scripts/toolchain-node-matrix.mjs --target packed --tarballs /tmp/kilo/m15-15-verify-3.3.1 \
  --version 3.3.1 --versions 18,20,22,24
node scripts/toolchain-node-matrix.mjs --target npm --version 3.3.1 --versions 18,20,22,24
```

| Major | Actual runtime | Packed | npm |
|---|---|---|---|
| 18 | v18.20.8 | PASS | PASS |
| 20 | v20.20.2 | PASS | PASS |
| 22 | v22.23.5 | PASS | PASS |
| 24 | v24.18.0 (host) | PASS | PASS |

Each run checks install, `--version`, scaffold, production build, `doctor`, dev-server
SSR, SSR regeneration, and `start`. No major was substituted or skipped. Reports:
`node-matrix-packed.json`, `node-matrix-npm.json`.

`--tarballs <dir>` was added to this harness in this task so the packed matrix
exercises the exact candidate rather than re-packing the worktree.

## 6. Regression suite — VERIFIED

| Gate | Command | Result |
|---|---|---|
| Typecheck | `turbo run typecheck --continue` | 52/52 tasks successful |
| Tests | `turbo run test --continue --concurrency=1` | 52/52 tasks successful |
| CLI tests (isolated) | `packages/cli: vitest run` | 21 files / 113 tests passed |
| Lint | `eslint packages apps examples scripts` | exit 0, no output |
| Shared-lib tests | `node --test scripts/lib/*.test.mjs` | 42 passed, 0 failed |
| CI workflow audit | `node scripts/ci-workflow-audit.mjs` | OK, 252 assertions |
| Dependency audit | `node scripts/dependency-audit.mjs --skip-network` | 0 policy defects |
| Frozen lockfile | `pnpm install --frozen-lockfile --offline` | exit 0 after lockfile fix (§6.1) |
| API inventory | `node scripts/api-inventory.mjs` | 19 packages, 23 subpaths, 682 values, 461 types, 0 missing declarations |
| Template audit | `node scripts/toolchain-template-audit.mjs` | 10/10 templates PASS |

Before/after on D1: `turbo run test` was red because `streetui.public.test.ts`
asserted a literal `3.2.2`; after deriving the version from the manifest, the suite is
green. A second, independent defect was found and fixed while verifying:
`packages/cli/src/public-api.stability.test.ts` resolved the repo root one level too
high (`packages/` instead of the repository root), so the suite had never actually
executed its checks — it now runs and passes.

Note on parallel execution: `turbo run test` with default concurrency is flaky in this
environment, not on a fixed test. Two successive parallel runs failed on *different*
dev-server assertions (`keeps exactly one SSR build directory across repeated
reloads` → `expected 500 to be 200`, then `rebuilds SSR on change and reports the real
error for a broken module` → same 500), while the same suite passes 113/113 in
isolation and `turbo run test --concurrency=1` passes 52/52 (1m19s). A single combined
`turbo run typecheck test` additionally produced vitest *collection* timeouts under
load (`Timeout calling "fetch"` on the TypeScript language service) while reporting
`78 passed (78)`. The `500` is the dev server failing to serve while several suites
start servers concurrently, not a product defect. The reported result is therefore the
serial run; no flaky parallel run is presented as a pass.

Dependency-audit detail: the only policy defect found was
`packages/playground` importing `codemirror` without declaring it. `@streetui/playground`
is `private`, dev-only and outside the 19-package release set, and the manifest also
carried duplicated `devDependencies` keys. The declaration was fixed (one added
`codemirror` entry, duplicates removed), after which the audit reports 0 policy
defects. `dedupe`, `licenses` and the advisory `audit` are **BLOCKED** under
`--skip-network` and are not claimed as clean (the frozen-install sub-check is
covered separately, and passing, in §6.1). Five `unused-candidate` entries remain
(informational only, never a failure): the `@codemirror/*` extension packages are
loaded through `codemirror`'s `basicSetup` rather than by direct import, so they are
legitimately declared without a static import site.

`--skip-network` is used because the environment's registry checks are covered by the
dedicated registry harnesses in §7/§10; the dedupe/licence/advisory sub-checks remain
BLOCKED and are reported as such.

### 6.1 Frozen lockfile — VERIFIED after a pre-existing fix

`pnpm install --frozen-lockfile` failed on a clean `HEAD` checkout:

```
ERR_PNPM_OUTDATED_LOCKFILE  pnpm-lock.yaml is not up to date with
<ROOT>/packages/create-streetui/package.json
specifiers in the lockfile ({"@streetui/cli":"^3.1.0"}) don't match specs
in package.json ({"@streetui/cli":"workspace:*"})
```

The lockfile still pinned `@streetui/cli@3.2.1` from the registry for a workspace
member that had since moved to `workspace:*`, so the M14/M15 release gate could not
pass on `HEAD` — the drift predates this task (`git diff HEAD` for both files was
empty). It also carried a stale duplicate `tsup`/`typescript` block for
`packages/playground`.

Regenerated with `pnpm install --no-frozen-lockfile --offline` (2 insertions,
17 deletions; the `@streetui/cli@3.2.1` registry resolution is removed and the
importer now links `../cli`). `pnpm install --frozen-lockfile --offline` then exits 0
with `Lockfile is up to date`. `pnpm --filter @streetui/playground run build` also
exits 0 after the manifest cleanup in §6.

This is a `local-workspace` result; it says nothing about registry resolution, which
is covered separately.

## 7. Browser matrix — VERIFIED (3 engines, dev + prod)

Harness reports are copied per engine immediately after each run because they write a
fixed filename. Reports live under `benchmarks/results/toolchain/m15-15/<engine>/`.

| Harness | chromium | firefox | webkit |
|---|---|---|---|
| `toolchain-browser-tests --mode both` | dev OK, prod OK | dev OK, prod OK | dev OK, prod OK |
| `toolchain-hmr` | PASS | PASS | PASS |
| `toolchain-ssr-hydration` | PASS | PASS | PASS |
| `toolchain-playground-browser-tests` | PASS | PASS | PASS |
| `toolchain-external-developer-e2e --tarballs …` | PASS | PASS | PASS |
| `toolchain-external-developer-e2e` (npm) | PASS | PASS | PASS |
| Actual browser version | 153.0.8010.12 | 159.0 | 26.6 |

The browser-test report records six scenarios per engine/mode — `initialRender`,
`interact`, `navigate`, `form`, `consoleClean`, `refreshNested` (refresh on a nested
route) — all `ok: true` with empty error arrays. HMR verifies edit-stays-
interactive, a syntax-error overlay, and clean recovery. SSR hydration verifies
server rendering plus client hydration and dev SSR regeneration.

**Revision substitution (recorded, not hidden):** the repo's Playwright 1.63.0
expects chromium-1243 (present), webkit-2359 (present) and firefox-1543 (**absent**
from the cache). `cachedEngineExecutable` falls back to firefox-1572, which launches
as Firefox **159.0**. Chromium resolved to 1243 → 153.0.8010.12 and WebKit to 2359 →
26.6. The real launched versions are recorded in every per-engine record
(`requestedEngine`, `actualEngine`, `browserVersion`, `requestedMode`, `actualMode`).

Evidence target: `local-workspace`.

## 8. Agent workflows — VERIFIED

| Harness | Result | Notes |
|---|---|---|
| `toolchain-agent-workflow.mjs` | PASS | real CLI `--json` contract: `project_detected → preview_ready → file_changed/module_updated → build_completed` (16 files) |
| `toolchain-agent-e2e.mjs` | PASS | session attach → edit → diagnostics → browser inspection → HMR outcome → error capture → build → shutdown → token revocation |
| `toolchain-agent-visual-e2e.mjs` | VERIFIED | all three engines; real PNG signature/IHDR checks, interactions, `hmr_applied`/`hmr_failed`, SSR reload semantics, runtime error recovery, multi-client, build, shutdown, revocation, screenshot cleanup |

The visual-e2e record reports `browserVersion: null` for this harness but carries the
launched `browserUserAgent` (e.g. `HeadlessChrome/153.0.8010.12`) and a per-engine
`connect` step that records the engine and URL, so the actual engine is evidenced
rather than assumed.

## 9. Accessibility — VERIFIED

- **Full-page axe** (`toolchain-a11y-axe.mjs`): chromium, firefox and webkit each
  report **0 violations across 7 routes** on the dashboard example. `@axe-core/playwright`
  is an isolated `/tmp/streetui-a11y` install (4.14.1 on Playwright 1.65.1); its
  expected chromium-1255 is absent from the cache, so the engine cache fallback applies
  and the launched versions above are the ones recorded.
- **Visual layer** (`visual-a11y-axe.mjs`): dev and prod, all three engines → PASS
  (colour contrast, focus-visible, focus indicator). Files:
  `m15-15/<engine>/visual-a11y-{dev,prod}.json`.

Both harnesses carry the axe disclaimer that axe covers a subset of WCAG; this is not a
full WCAG 2.1 AA conformance claim.

## 10. Registry reconciliation — VERIFIED

```bash
node scripts/reconcile-registry.mjs --version 3.3.1 --candidate /tmp/kilo/m15-15-verify-3.3.1 \
  --output benchmarks/results/toolchain/m15-15/registry-delta-3.3.1.json
node scripts/reconcile-registry.mjs --version 3.3.0 --candidate /tmp/kilo/m15-13-baseline-3.3.0 \
  --output benchmarks/results/toolchain/m15-15/registry-baseline-3.3.0.json
```

Both report **19/19 matched, 0 mismatched, 0 unavailable**, exit 0. The comparison
checks per package: published version is the requested one, downloaded tarball
integrity (`sha512-…` normalised) matches the bytes, file manifests are equal, export
subpaths are equal, and declaration availability agrees.

Four defects were fixed to make this check meaningful, all in
`scripts/reconcile-registry.mjs`:

1. Baseline lookup used `f.includes(pkgName)`, which never matches scoped names
   (`@streetui/core` vs `streetui-core-3.3.1.tgz`) → 17/19 `BASELINE_MISSING`. It now
   reads `tarballs.json` first and derives `<name>-<version>.tgz` only as a fallback.
2. The packument's top-level `version`/`dist` (which describe `latest`) were read
   instead of `versions[targetVersion]`; a missing version now reports
   `REGISTRY_VERSION_MISSING`.
3. Registry `dist.integrity` (`sha512-<b64>`) was compared against a raw base64 digest
   → always `INTEGRITY_MISMATCH`. Both sides are now normalised.
4. `reconcilePackage` returned `undefined` on the success path, crashing the summary
   printer (`Cannot read properties of undefined (reading 'status')`). It now returns
   its result.

`BASELINE_MISSING` also now counts as a mismatch (fail-closed) instead of being
silently tolerated. Registry harnesses in §7 install from npm and are `npm-registry`
evidence; they are not candidate evidence.

## 11. Performance — VERIFIED (recorded, no cross-release claim)

`node scripts/toolchain-perf.mjs --warmup 5 --samples 20`, Node v24.18.0, linux-x64,
template `ssr`, framework 3.3.1. Cold and warm phases are reported separately; there
is no engine/mode averaging.

| Phase | Median | p95 |
|---|---|---|
| `create` | 2.6 ms | 2.9 ms |
| cold dev startup | 304.6 ms | 336.4 ms |
| warm SSR response | 1.8 ms | 2.2 ms |
| HMR update | 61.5 ms | 62.7 ms |
| warm build | 329.3 ms | 356.0 ms |

First response 1035 bytes. These are single-host measurements and are not presented
as evidence that 3.3.1 is faster or slower than 3.3.0. Report:
`m15-15/regression/perf.json`.

## 12. Documentation status — VERIFIED

Corrected to state the actual published release (3.3.1):

- `README.md` — version line, `streetui/diagnostics` available since 3.3.0, anchor
  fixed, Versioning section rewritten.
- `packages/streetui/README.md` — version line, diagnostics row, `### Diagnostics
  example`.
- `AGENTS.md` — diagnostics published from 3.3.0.
- `examples/streetui-dashboard/README.md` — primitives published in 3.3.1.
- `CHANGELOG.md` — `## 3.3.1 — 2026-11-28` with "Published to npm `latest`"; `3.3.0`
  marked superseded.
- `docs/toolchain/m15-14-report.md` — the stale
  `reconcile-registry.mjs --mode delta --tarballs …` command (neither flag exists)
  replaced with the real `--version/--candidate` invocation.

- `docs/README.md` — task index now points at this report (the version line there was
  already correct and is unchanged).

Historical `3.2.2` mentions that are genuine history (release-versions fixtures,
`release-check.mjs` comment) are left alone.

## 13. GitHub Actions — BLOCKED

CI and the browser-validation workflows cannot start: the account is under a GitHub
billing lock. Owner action is required at `github.com/settings/billing`. This
category stays **BLOCKED**; nothing in this report is derived from or substitutes for
GitHub CI evidence. Local `local-workspace` / `local-packed` results are not CI
results.

## 14. Remaining risks and recommendation

1. **Published artefacts cannot be corrected.** 3.3.1's `streetui` declarations still
   contain internal `@streetui/*` names in JSDoc, and its `README.md` is the
   pre-correction text. Both are cosmetic (comments/prose; no runtime or type
   behaviour), but they are live on npm. Fixing them requires a new patch release
   (e.g. 3.3.2) built with the corrected `release-build.mjs`; `npm publish` is out of
   scope here.
2. **Firefox is exercised with a substituted revision** (159.0 via the 1572 cache
   fallback, because 1543 is absent). Results are valid for the browser that actually
   ran; install firefox-1543 to match the pinned Playwright version exactly.
3. **GitHub Actions remains BLOCKED.** Until billing is resolved there is no CI
   evidence for any release.
4. **Dependency audit network sub-checks are BLOCKED** under `--skip-network`
   (dedupe, licences, advisory audit). Policy defects are 0 and the frozen lockfile
   gate now passes locally (§6.1), but the supply-chain sub-checks are not verified
   and are not claimed as such.
5. **Combined `turbo run typecheck test` is unreliable in this environment** due to
   vitest collection timeouts under load. Run the tasks separately for trustworthy
   results.

Recommendation: treat 3.3.1 as verified for local release-critical behaviour on all
three engines and Node 18–24, ship a **3.3.2 patch** that carries only the declaration
scrub and README corrections (rebuilt with the fixed `release-build.mjs`), and resolve
the billing lock before claiming any CI-verified release.

> **Superseded decision.** M15.16 reviewed this recommendation and deferred the 3.3.2
> patch instead: the defects above are cosmetic only and the billing lock is still
> active, so the fixes ride the next functional release. See
> `docs/toolchain/m15-16-report.md` §6. The defects and evidence recorded here remain
> accurate; only the decision changed.

## Appendix — evidence index

```
benchmarks/results/toolchain/m15-15/
├── 00-preflight.json                     git state + SHA-256 of preserved dirs
├── consumer-packed.json                  local-packed
├── consumer-npm.json                     npm-registry
├── node-matrix-packed.json               local-packed, 18/20/22/24
├── node-matrix-npm.json                  npm-registry, 18/20/22/24
├── registry-delta-3.3.1.json             19/19 MATCH
├── registry-baseline-3.3.0.json          19/19 MATCH
├── external-developer-e2e-packed-all.json
├── regression/
│   ├── agent-workflow.json  agent-e2e.json  perf.json
│   ├── template-audit.json  dependency-audit.json  api-inventory.json
├── chromium/  firefox/  webkit/
│   ├── <engine>-dev.json  <engine>-prod.json    browser tests
│   ├── hmr.json  ssr-hydration.json  a11y-axe.json
│   ├── agent-visual-e2e.json  playground-browser.json
│   ├── visual-a11y-dev.json  visual-a11y-prod.json
│   ├── registry-{smoke,e2e,compat}.json
│   └── external-developer-e2e-{packed,npm}.json
```

Preserved inputs (never overwritten): `/tmp/kilo/m15-14-candidate-3.3.1/` (published
candidate), `/tmp/kilo/m15-13-baseline-3.3.0/` (baseline). New artefacts only in
`/tmp/kilo/m15-15-verify-3.3.1/`.

### Evidence timing

Evidence falls into two groups and the timestamps reflect it:

- **Artefact-dependent** (`local-workspace` and `local-packed`) evidence was
  re-generated *after* the final `release-build --force` + `pack-tarballs` run, so it
  exercises the exact tarballs whose hashes are listed in §2. This covers browser
  tests, HMR, SSR hydration, axe, visual a11y, playground, agent visual e2e, packed
  external-developer e2e, packed consumer smoke, packed node matrix and registry
  reconciliation.
- **`npm-registry`** evidence (npm consumer smoke, npm node matrix, npm
  external-developer e2e, registry smoke/e2e/compat) installs the *published* 3.3.1
  bytes from the registry. Those bytes are immutable, so those records are valid
  regardless of when the local rebuild happened; they are not evidence about the
  rebuilt tarballs.

## Appendix B — worktree changes made by this task

No git commit, push, publish, dist-tag change, stash, reset or revert was performed.

Source/script/doc edits: `packages/streetui/src/streetui.public.test.ts` (version
derived from manifest), `packages/cli/src/public-api.stability.test.ts` (repo-root
resolution), `scripts/reconcile-registry.mjs` (four reconciliation defects, success
return), `scripts/toolchain-node-matrix.mjs` (`--tarballs`),
`scripts/toolchain-external-developer-e2e.mjs` (install `create-streetui@<version>`
on the npm path), `scripts/release-build.mjs` (run the post-build declaration scrub),
`scripts/lib/release-versions.test.mjs` (regression case),
`packages/playground/package.json` (declare `codemirror`, drop duplicate keys),
`pnpm-lock.yaml` (regenerate the stale `create-streetui` / `playground` importer
entries), plus the documentation corrections listed in §12.

Regenerated build output (not source edits, left in place uncommitted): all
`packages/*/dist`, per-package `.turbo/*.log` and `node_modules/.vite` caches, and
`dist-tarballs/` (which `pack-tarballs.mjs` rewrote from the stale 3.2.1 name list to
the current `{name,version,tarball}` index). Tracked files that a harness build deleted
(`examples/streetui-performance-app/dist/*`, `packages/dom/tsup.config.bundled_*.mjs`)
were restored with `git checkout --`. `docs/toolchain/m15-12-report.md` was already
dirty at preflight and was left untouched.
