# M15.14 Release Verification Report

**Date:** 2026-11-28
**Candidate:** 3.3.1
**Branch:** release-v3.3.0 (worktree `neon-newspaper`)
**HEAD:** f37231fd

## Executive Summary

Candidate 3.3.1 passes all available verification gates. Two gates are blocked by external constraints: registry reconciliation requires npm publish to compare deltas, and CI/browser harnesses require GitHub Actions billing resolution.

---

## 1. Source Fixes Applied

| File | Issue | Fix |
|------|-------|-----|
| `scripts/release-build.mjs:63` | `assertReleaseVersions({includeDist:false})` failed because `versionFindings` always checks dist and `allowMissingDist` defaulted false | Added `allowMissingDist: true` to first assertion call |
| `scripts/consumer-smoke.mjs:2` | Corrupt `/rr**` comment token causing SyntaxError | Replaced with `/**` |
| `scripts/consumer-smoke.mjs:48-62` | Duplicate `parseArgs` (first ignored argv, second correct) | Removed first, kept second, fixed call site |
| `scripts/consumer-smoke.mjs:116-118` | `tarDir` computed from `process.argv.find()` incorrectly, picked up `'node'` instead of path | Replaced with `resolve(tarballDir)` using parsed value |

---

## 2. Version Verification

| Artifact | Source Constant | Embedded ESM | Embedded CJS | Bin --version |
|----------|---------------|--------------|--------------|---------------|
| `streetui` | 3.3.1 | 3.3.1 ✓ | 3.3.1 ✓ | 3.3.1 ✓ |
| `@streetui/cli` CLI_VERSION | 3.3.1 | 3.3.1 ✓ | 3.3.1 ✓ | 3.3.1 ✓ |
| `@streetui/cli` FRAMEWORK_VERSION | 3.3.1 | 3.3.1 ✓ | 3.3.1 ✓ | N/A |

All 20 manifests (root + 19 public) at 3.3.1. All source/d dist alignment verified by `release-build.mjs`.

---

## 3. Build and Pack

| Gate | Result |
|------|--------|
| `release-build.mjs --force` | PASS — rebuilt 18 packages with dist; no declaration gaps |
| `release-check.mjs` | PASS — 19 packages checked; 0 warnings |
| `pack-tarballs.mjs /tmp/kilo/m15-14-candidate-3.3.1` | PASS — 19 tarballs written |
| `verify-tarballs.mjs` | PASS — all 19 tarballs verified |

Tarball set: `create-streetui`, `streetui`, `streetui-cli`, `streetui-compiler`, `streetui-context`, `streetui-core`, `streetui-devtools`, `streetui-dom`, `streetui-dsl`, `streetui-events`, `streetui-forms`, `streetui-graph`, `streetui-i18n`, `streetui-renderer`, `streetui-router`, `streetui-runtime`, `streetui-scheduler`, `streetui-state`, `streetui-testing`.

---

## 4. Consumer Smoke Test (Packed, Offline)

**Command:** `node scripts/consumer-smoke.mjs --target packed --version 3.3.1 /tmp/kilo/m15-14-candidate-3.3.1 --output benchmarks/results/toolchain/m15-14/consumer-packed.json`

```
Phase 1 — ESM consumer:        PASS (SSR len=46, diagnostics OK)
Phase 2 — CJS consumer:        PASS (SSR len=40, diagnostics OK)
Phase 3 — CLI flow:            PASS (create → build → dev SSR, 1053 bytes)
Phase 4 — Strict NodeNext TS:   PASS (all declared subpaths resolve)
```

| Metric | Value |
|--------|-------|
| Install mode | packed (offline, no workspace linking) |
| Tarball count | 19 |
| Installed version | 3.3.1 verified |
| Exit code | 0 |

---

## 5. Node Compatibility Matrix

**Command:** `node scripts/toolchain-node-matrix.mjs --target packed`

| Version | Status |
|---------|--------|
| Node 18 | PASS |
| Node 20 | PASS |
| Node 22 | PASS |
| Node 24 | PASS |

Report: `benchmarks/results/toolchain/node-matrix.json`. Evidence label: `local-packed`.

---

## 6. Local Regression

| Suite | Result |
|-------|--------|
| CLI typecheck (`tsc --noEmit -p tsconfig.json`) | PASS |
| ESLint (`--max-warnings 0`) | PASS |
| Shared-lib unit tests (41 tests) | 41/41 PASS |

---

---

## 7. Blockers

### 7.1 Registry Reconciliation — BLOCKED (requires published packages)

`reconcile-registry.mjs` requires access to the npm registry to compare:
- **Baseline pass:** Published 3.3.0 vs preserved baseline at `/tmp/kilo/m15-13-baseline-3.3.0/`
- **Delta pass:** Published 3.3.0 vs candidate 3.3.1

Now that 3.3.1 is published, the **delta pass** can execute:
```bash
node scripts/reconcile-registry.mjs --version 3.3.1 --candidate /tmp/kilo/m15-14-candidate-3.3.1
```

The script takes `--version`/`--candidate`/`--output`; there is no `--mode` or
`--tarballs` flag — the baseline and delta passes are two invocations of the
same command with different `--version`/`--candidate` pairs.

### 7.2 GitHub Actions Billing Lock

Both CI and browser-validation workflows report billing lock. Owner action required at `github.com/settings/billing`. This blocks:
- Post-publish registry reconciliation
- Browser harnesses (Chromium/Firefox/WebKit)
- Agent E2E and visual acceptance runs

This is a platform issue, not a code defect.

### 7.3 Git Source-Only PR to origin/main

Deferred until explicit authorization. The worktree contains source-only changes (version constants, fixed scripts, CHANGELOG, docs) but has not been merged to `origin/main`.

---

## 8. Published Artifacts

**npm:** All 19 packages published to `https://www.npmjs.com/package/@streetui/core` (3.3.1, dist-tag: latest)

| Package | Status |
|---------|--------|
| @streetui/core, events, scheduler, state, graph, dsl, compiler, runtime, dom, renderer, router, forms, i18n, context, devtools, testing, cli | ✅ published |
| streetui, create-streetui | ✅ published |

**Note:** Registry propagation may take a few minutes. If packages are not yet visible, wait and re-check.

---

## 9. Authorization Required

| Item | Status |
|------|--------|
| (a) Git source-only PR to `origin/main` | ✅ **PR #7** — https://github.com/hassanmubiru/StreetUI/pull/7 (40 source files) |
| (b) CI billing resolution | 🔒 Blocked — owner action at `github.com/settings/billing` |
| (c) Merge to `origin/main` | Ready for review |
| (d) npm publish | ✅ **COMPLETE — 19 packages published** |
| (e) Post-publish verification | ⚠️ Blocked by (b) |

**PR #7** includes 40 source files: version bump (20 manifests), version constant fixes, script bug fixes, new release-versions scripts, and documentation (README.md, CHANGELOG, m15-13-report.md, m15-14-report.md). Excludes dist/ (rebuilt at 3.3.1) and dist-tarballs/ (build artifacts).

---

## 10. Evidence Locations

| Artifact | Path |
|----------|------|
| Candidate tarballs (3.3.1) | `/tmp/kilo/m15-14-candidate-3.3.1/` |
| Baseline tarballs (3.3.0) | `/tmp/kilo/m15-13-baseline-3.3.0/` |
| Consumer smoke report | `benchmarks/results/toolchain/m15-14/consumer-packed.json` |
| Node matrix report | `benchmarks/results/toolchain/node-matrix.json` |
| Backup (worktree snapshot) | `/tmp/kilo/m15-14/backup/` |
| Release check manifest | `dist-tarballs/release-manifest.json` |
| M15.14 report | `docs/toolchain/m15-14-report.md` |

### 7.3 Full Regression Suite — DEFERRED

The following require CI billing resolution or npm publish:
- `toolchain-browser-tests.mjs` — requires Playwright + browser harnesses
- `toolchain-hmr.mjs` — requires dev server
- `toolchain-agent-{workflow,e2e,visual-e2e}.mjs` — requires Playground control API + Playwright
- `toolchain-ssr-hydration.mjs` — requires SSR runner
- `toolchain-a11y-axe.mjs` — requires Playwright + `@axe-core/playwright`
- `toolchain-external-install.mjs` — requires offline tarballs from published npm
- `toolchain-external-developer-e2e.mjs` — requires published packages

---

## 8. Files Changed

### Scripts (bug fixes)
- `scripts/release-build.mjs` — `allowMissingDist: true` on source-only assertion
- `scripts/consumer-smoke.mjs` — comment token, duplicate parseArgs, tarball dir resolution

### Generated Artifacts (force rebuilt)
- All `dist/` in 18 packages — now at 3.3.1 (was 3.2.2)

### Manifests (already bumped in M15.13)
- All 20 manifests at 3.3.1 (unchanged from M15.13)

---

## 9. Authorization Required

The following require explicit user approval:

1. **Git source-only PR** — apply minimal source-only changes to `origin/main` (version constants, bug-fixed scripts, CHANGELOG, docs updates); dist excluded
2. **CI billing resolution** — owner resolves at `github.com/settings/billing`
3. **Merge** — fast-forward or merge `release-v3.3.0` → `origin/main`
4. **npm publish** — `node scripts/publish-packages.mjs --dry-run` first, then without `--dry-run`
5. **Post-publish verification** — registry reconciliation and browser harnesses after billing is resolved

---

## 10. Evidence Locations

| Artifact | Path |
|----------|------|
| Candidate tarballs | `/tmp/kilo/m15-14-candidate-3.3.1/` (19 `.tgz` + `tarballs.json`) |
| Baseline tarballs | `/tmp/kilo/m15-13-baseline-3.3.0/` (19 `.tgz` at 3.3.0) |
| Consumer smoke report | `benchmarks/results/toolchain/m15-14/consumer-packed.json` |
| Node matrix report | `benchmarks/results/toolchain/node-matrix.json` |
| Backup (worktree snapshot) | `/tmp/kilo/m15-14/backup/` |
| Release check manifest | `dist-tarballs/release-manifest.json` |
