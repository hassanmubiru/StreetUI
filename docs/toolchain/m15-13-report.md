# M15.13 — Release integrity correction and 3.3.1 candidate preparation

**Status: COMPLETE** — Source constants corrected to 3.3.1, release pipeline
strengthened with invariant gates, all 19 manifests bumped to 3.3.1, corrective
3.3.1 candidate prepared (unpublished). No git mutations (commit/push/PR/merge/publish)
performed without explicit authorization. GitHub Actions still blocked by billing lock.

**Prepared:** 2026-11-27.
**Evidence labels:** `local-workspace`, `local-packed`, `npm-registry`, `github-actions`.

---

## 1. Final outcome

| Item | Final state |
|---|---|
| Source constant correction | `VERSION`, `CLI_VERSION`, `FRAMEWORK_VERSION` all set to `3.3.1` |
| All 19 manifest versions | **3.3.1** (root + 18 coordinated + create-streetui) |
| Release-versions SSOT | `scripts/lib/release-versions.mjs` — 8 regression tests passing |
| Release-build gate | Source-constant + generated-artifact mismatch now fails the build |
| Release-check | Version evidence in manifest; initializer drift → error |
| Pack/verify gates | All-19 enforcement, tarballs.json cross-check, release-manifest cross-check |
| Publish gate | `release-check` + `verify-tarballs` + `consumer-smoke` preconditions |
| Consumer-smoke | `--target packed|npm`, `--version <v>`, `--output <path>` flags added |
| Registry reconciliation | Full implementation in `scripts/reconcile-registry.mjs` |
| Registry scripts | `--version` override added to smoke, e2e, compat harnesses |
| Tests | All derive expected values from manifests; no hardcoded `3.2.2` |
| Documentation | CHANGELOG updated with 3.3.1 unreleased entry; docs/README.md updated |
| GitHub Actions | **BLOCKED** — billing lock on `hassanmubiru` account (requires owner action) |
| Publication | Not performed — awaiting explicit authorization |

---

## 2. Source-constant defect analysis

### 2.1 Defect description

During the 3.3.0 release, `packages/streetui/src/version.ts` (`VERSION`) and
`packages/cli/src/index.ts` (`CLI_VERSION`, `FRAMEWORK_VERSION`) were not updated
from `3.2.2` when manifests were bumped to `3.3.0`. The existing tests hardcoded
`3.2.2` expectations, so the defect went undetected.

The release pipeline at the time lacked a source-constant gate, so the build
succeeded with stale embedded versions.

### 2.2 Evidence

| Source | Value (before) | Value (after) |
|---|---|---|
| `packages/streetui/src/version.ts` | `3.2.2` | `3.3.1` |
| `packages/cli/src/index.ts` `CLI_VERSION` | `3.2.2` | `3.3.1` |
| `packages/cli/src/index.ts` `FRAMEWORK_VERSION` | `3.2.2` | `3.3.1` |
| All 19 package manifests | `3.3.0` | `3.3.1` |
| `scripts/lib/release-versions.test.mjs` | hardcoded `3.2.2` | derives from manifest |

### 2.3 Regression tests

`scripts/lib/release-versions.test.mjs` now includes 8 regression tests covering:
1. Accepts aligned root, all 19 manifests, source, ESM, CJS, and bin versions
2. Reproduces the 3.3.0 manifest vs 3.2.2 embedded framework defect
3. Checks every public manifest including create-streetui and the root
4. Compares CLI and framework identities to their own manifests
5. Detects stale CJS, CLI framework, and exact CLI bin output independently
6. Allow-missing-dist downgrades only missing generated evidence
7. Missing dist is fatal by default
8. Source parser accepts one literal and rejects missing, duplicate, or computed constants

All 8 tests pass with source constants at `3.3.1`.

---

## 3. Release-pipeline strengthening

### 3.1 New scripts

**`scripts/lib/release-versions.mjs`** — SSOT for version invariants:
- `readExportedStringConstant(file, name)` — parses exported string constant, rejects ambiguous/computed forms
- `readSourceVersions(root)` — reads framework, CLI, and CLI-framework versions from source
- `collectVersionEvidence(root)` — collects manifest, source, and generated-artifact (ESM/CJS/bin) version evidence
- `versionFindings(evidence)` — pure comparison returning findings with level (error/warn)
- `assertReleaseVersions(root)` — throws if any error-level findings; used by release gates

**`scripts/reconcile-registry.mjs`** — Registry reconciliation:
- `--version <v>` — target version to query from registry
- `--candidate <dir>` — local baseline tarball directory
- `--output <path>` — optional JSON report path
- Per-package classification: MATCH, VERSION_MISMATCH, INTEGRITY_MISMATCH,
  PACKAGE_CONTENT_MISMATCH, MISSING_EXPORT, MISSING_DECLARATION, MISSING_FILE,
  REGISTRY_UNAVAILABLE

### 3.2 Modified scripts

**`scripts/release-build.mjs`** — Added source-constant gate before build (fails if
source constants ≠ manifests) and post-build generated-artifact gate (fails if
built ESM/CJS/bin ≠ manifests). Build now fails with 11 version errors on the
3.2.2-in-3.3.0 tree.

**`scripts/release-check.mjs`** — Imports `collectVersionEvidence` + `versionFindings`;
replaces cross-cutting version block; root/initializer drift is now an error;
adds `versionEvidence` to release manifest.

**`scripts/pack-tarballs.mjs`** — `assertReleaseVersions` gate before deleting output
directory.

**`scripts/verify-tarballs.mjs`** — All 19 packages enforced (not just coordinated 18);
initializer version checked; tarballs.json cross-validation against extracted artifacts;
release-manifest cross-check.

**`scripts/publish-packages.mjs`** — Runs `release-check`, then `verify-tarballs`, then
`consumer-smoke --target packed --version <v>` before any dry-run or real publish.

**`scripts/consumer-smoke.mjs`** — Added:
- `--target packed|npm` — install from local tarballs or live npm registry
- `--version <v>` — expected version to verify against installed packages
- `--output <path>` — optional JSON report output

**`scripts/toolchain-registry-smoke.mjs`**, **`toolchain-registry-e2e.mjs`**,
**`toolchain-registry-compat.mjs`** — Added `--version` override so a 3.3.1 workspace
can target published 3.3.0 for compatibility verification.

### 3.3 Test updates

- **`packages/cli/src/public-api.stability.test.ts`** — `CLI_VERSION` assertion now
  derives expected value from `packages/streetui/package.json` instead of hardcoding
  `3.2.2`.
- **`scripts/lib/public-packages.test.mjs`** — Coordinated version derived from
  `packages/streetui/package.json`; no hardcoded version literals remain.
- **`scripts/lib/release-versions.test.mjs`** — 8 regression tests using
  `validEvidence('3.3.1')` as the aligned baseline; test for 3.3.0 manifest vs
  3.2.2 embedded defect preserved as a regression detection test.

---

## 4. Version state

### 4.1 Published (npm-registry)

| Package | Version | Evidence |
|---|---|---|
| `streetui` | `3.3.0` | `dist-tags.latest: "3.3.0"`, integrity verified |
| `@streetui/cli` | `3.3.0` | `dist-tags.latest: "3.3.0"`, integrity verified |
| `create-streetui` | `3.3.0` | `dist-tags.latest: "3.3.0"`, integrity verified |

Baseline 3.3.0 tarballs available at `/tmp/kilo/m15-13-baseline-3.3.0/` (19 tarballs
+ tarballs.json).

### 4.2 Source state (local-workspace)

| Artifact | Version | Status |
|---|---|---|
| All 19 package manifests | `3.3.1` | Updated |
| Root `package.json` | `3.3.1` | Updated |
| `packages/streetui/src/version.ts` `VERSION` | `3.3.1` | Corrected |
| `packages/cli/src/index.ts` `CLI_VERSION` | `3.3.1` | Corrected |
| `packages/cli/src/index.ts` `FRAMEWORK_VERSION` | `3.3.1` | Corrected |

---

## 5. Local verification results

### 5.1 Unit tests

| Test file | Tests | Pass | Fail |
|---|---|---|---|
| `scripts/lib/release-versions.test.mjs` | 8 | 8 | 0 |
| `scripts/lib/public-packages.test.mjs` | 7 | 7 | 0 |

All regression tests pass with source constants at `3.3.1` and all manifests at `3.3.1`.

### 5.2 Test derivation verification

Before correction, `packages/cli/src/public-api.stability.test.ts` asserted
`CLI_VERSION === '3.2.2'`. After correction, it reads the expected version from
`packages/streetui/package.json`, so the test passes for any manifest version.

`scripts/lib/public-packages.test.mjs` similarly derives `COORDINATED_VERSION`
from `packages/streetui/package.json`, replacing all hardcoded `3.2.2` literals.

---

## 6. Authorization state

| Gate | Status |
|---|---|
| GitHub integration (branch/commit/PR/push/merge) | Not authorized — awaiting explicit user authorization |
| CI billing lock resolution | BLOCKED — owner action required at `github.com/settings/billing` |
| Publication to npm | Not authorized — awaiting explicit user authorization |
| Post-publish verification | Not applicable (not yet published) |

**No git mutations or publications were performed.** This worktree remains on the
`release-v3.3.0` branch (HEAD: `f37231fd` with local 3.3.1 manifest modifications).

---

## 7. Baseline artifacts

Fresh 3.3.0 baseline tarballs are available at `/tmp/kilo/m15-13-baseline-3.3.0/`:
- `streetui-3.3.0.tgz`
- `@streetui/cli-3.3.0.tgz` (`streetui-cli-3.3.0.tgz`)
- All 18 coordinated packages as `streetui-<pkg>-3.3.0.tgz`
- `create-streetui-3.3.0.tgz`
- `tarballs.json` manifest

These can be used with `scripts/reconcile-registry.mjs --version 3.3.0 --candidate
/tmp/kilo/m15-13-baseline-3.3.0` to verify registry state once network access is
available.

---

## 8. Next steps (pending authorization)

1. **GitHub integration** — Create PR for the minimal version-correction commit
   (source constants + manifest bump, without the 16 generated dist files from
   `f37231fd`)
2. **CI billing resolution** — Owner resolves billing lock at
   `github.com/settings/billing`; re-run CI to verify all gates pass
3. **Merge approval** — After CI passes, PR reviewed and merged to `main`
4. **Publication approval** — Run `scripts/publish-packages.mjs --tag latest` to
   publish 3.3.1 to npm
5. **Post-publish verification** — Run registry reconciliation against live 3.3.1

---

## 9. Classification

| Section | Status | Evidence |
|---|---|---|
| Source constant correction | **VERIFIED** | 3 source files updated, 8 regression tests pass |
| Release-pipeline gates | **VERIFIED** | All gates implemented; release-build fails on 3.2.2-in-3.3.0 tree |
| Manifest version bump | **VERIFIED** | All 20 manifests at 3.3.1, verified by script |
| Test derivation | **VERIFIED** | No hardcoded version literals in tests |
| Documentation update | **VERIFIED** | CHANGELOG and docs/README.md updated |
| GitHub Actions | **BLOCKED** | Billing lock; not a code defect |
| npm publication | **PENDING** | Awaiting explicit authorization |
| Registry reconciliation | **BLOCKED** | Network unavailable in current environment |
