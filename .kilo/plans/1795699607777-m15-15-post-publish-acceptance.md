# M15.15 — Post-publish acceptance of StreetUI 3.3.1

## Goal

Prove, from local artefacts and the live registry, that the published **3.3.1** release
is the one that was verified — and leave the repository's version claims and
verification tooling consistent with that fact.

Scope chosen: **verification + release-integrity corrections**. The corrections are
required because a red test and self-contradicting documentation cannot be reported
around in an acceptance document.

## Ground truth (verified, not assumed)

- `streetui@3.3.1` is live on npm. `_from: file:/tmp/kilo/m15-14-candidate-3.3.1/streetui-3.3.1.tgz`,
  `dist.integrity sha512-i5vzRpJTYQA/…`, `dist.shasum 9e88f8c6…`, `_nodeVersion 24.18.0`,
  and its manifest already declares `./diagnostics` (the D-1 defect is fixed in the
  published artefact).
- `origin/main` = `d57d2161` (PR #7 merged). Worktree branch `m15-14-source-changes`,
  HEAD `558ecbf7`.
- Root manifest, all 19 public manifests, `packages/streetui/src/version.ts:10`,
  `packages/cli/src/index.ts:57,64`, and all rebuilt `dist/` embed `3.3.1`.
- Candidate tarballs `/tmp/kilo/m15-14-candidate-3.3.1/` (19 `.tgz` + `tarballs.json`);
  baseline `/tmp/kilo/m15-13-baseline-3.3.0/`.

## Hard boundaries

- No git commit/push/PR/merge/rebase/stash/reset, no `npm publish`, no dist-tag change.
- Do not overwrite `/tmp/kilo/m15-14-candidate-3.3.1/` or `/tmp/kilo/m15-13-baseline-3.3.0/`.
  New artefacts go to `/tmp/kilo/m15-15-verify-3.3.1/`.
- Keep `local-workspace`, `local-packed`, `npm-registry`, `github-actions` separate.
  Never infer PASS from BLOCKED.
- GitHub Actions stays **BLOCKED** (account billing lock). Do not relabel.

## Confirmed defects to correct first

| # | File | Defect |
|---|---|---|
| D1 | `packages/streetui/src/streetui.public.test.ts:52` | Asserts `expect(VERSION).toBe('3.2.2')`; the workspace is 3.3.1, so `turbo run test` is red. |
| D2 | `scripts/reconcile-registry.mjs:144` | Baseline lookup `f.includes(pkgName)` never matches scoped packages (`streetui-core-3.3.1.tgz` vs `@streetui/core`) → 17/19 `BASELINE_MISSING`. |
| D3 | `scripts/reconcile-registry.mjs:155-173` | Reads packument top-level `meta.version` / `meta.dist` instead of `meta.versions[targetVersion]`. |
| D4 | `scripts/reconcile-registry.mjs:219` | Compares registry `dist.integrity` (`sha512-<b64>`) against a raw base64 digest → always `INTEGRITY_MISMATCH`. |
| D5 | `scripts/toolchain-node-matrix.mjs:48` | `--target packed` re-packs the worktree; there is no `--tarballs` flag, so the matrix cannot exercise the exact candidate. |
| D6 | `scripts/lib/release-versions.test.mjs` | No regression proving `allowMissingDist` warns on absent dist but still errors on present-but-wrong dist. |
| D7 | `README.md:17,45,455,459,462,468`, `packages/streetui/README.md:11,146,153`, `AGENTS.md:34`, `examples/streetui-dashboard/README.md:59`, `CHANGELOG.md:8` | Still describe npm as **3.2.2** / call 3.3.1 "Unreleased", contradicting `docs/README.md:8` and the registry. |

Non-defects (do not "fix"): `toolchain-external-developer-e2e.mjs` already supports
`--tarballs`; `visual-a11y-axe.mjs` accepts `--engine`/`--engines` via `enginesFromArgv`;
`--mode` in `m15-14-report.md:107` is stale documentation of a flag that does not exist.

## Tasks

### 1. Freeze and preflight
1. Record `git status --short`, HEAD, `origin/main`, remote branch tips into
   `benchmarks/results/toolchain/m15-15/00-preflight.json` plus a SHA-256 list of the
   preserved candidate and baseline directories.
2. `mkdir -p benchmarks/results/toolchain/m15-15 /tmp/kilo/m15-15-verify-3.3.1`.

### 2. Correct D1–D6 (implementation agent only)
1. **D1** — derive the expected version the way `packages/cli/src/public-api.stability.test.ts:11`
   does: read `packages/streetui/package.json` (resolve repo root via
   `fileURLToPath(import.meta.url)`), assert `VERSION === that version`.
2. **D2** — resolve candidate/baseline tarballs through the directory's `tarballs.json`
   (`name → tarball`), exactly as `scripts/consumer-smoke.mjs:118` and
   `scripts/publish-packages.mjs:70` do. Fall back to `<name>`-derived filename
   (`streetui-core-<v>.tgz` / `create-streetui-<v>.tgz`) only when the index is absent.
3. **D3** — select `meta.versions[targetVersion]`; use its `version` and `dist`;
   report `REGISTRY_VERSION_MISSING` when that version is not published.
4. **D4** — normalise both sides before comparing: strip a leading `sha512-`, compare
   base64 digests of the downloaded bytes. Keep tarball-integrity and
   extracted-content equivalence as separate checks (MATCH must not depend on
   byte-identical gzip).
5. **D5** — add `--tarballs <dir>` to `toolchain-node-matrix.mjs`; when present, use
   that directory's `.tgz` files and skip `packArtifacts()`. Keep `--target npm|packed`.
6. **D6** — add two cases to `scripts/lib/release-versions.test.mjs`:
   `versionFindings(evidenceWithoutDist, {allowMissingDist:true})` → single `warn`;
   `versionFindings(evidenceWithDistMismatch, {allowMissingDist:true})` → still `error`.
7. `node --check` every edited script; run
   `node --test scripts/lib/release-versions.test.mjs scripts/lib/public-packages.test.mjs`.

### 3. Correct D7 (documentation only)
1. Root `README.md`, `packages/streetui/README.md`, `AGENTS.md`,
   `examples/streetui-dashboard/README.md`: published npm release is **3.3.1**;
   `streetui/diagnostics` and the M13–M15 dashboard helpers **are available** in it.
2. `CHANGELOG.md`: move the `3.3.1` entry out of `Unreleased` to a dated published
   entry; keep `3.3.0` history and the intentional `3.2.2` fixtures
   (`scripts/lib/release-versions.test.mjs`, `scripts/release-check.mjs:246` comment)
   as history, not current claims.
3. Leave `docs/README.md:8` unchanged (already correct) and leave
   `docs/toolchain/m15-12-report.md` untouched (separate historical report; it is
   already dirty in the worktree — do not stage or revert it implicitly).

### 4. Rebuild and verify the exact candidate
```bash
node scripts/release-build.mjs --force
node scripts/release-check.mjs --release-version 3.3.1 --channel stable \
  --manifest /tmp/kilo/m15-15-verify-3.3.1/release-manifest-pre.json
node scripts/apply-publish-metadata.mjs --check
node scripts/pack-tarballs.mjs /tmp/kilo/m15-15-verify-3.3.1
node scripts/verify-tarballs.mjs /tmp/kilo/m15-15-verify-3.3.1
node packages/streetui/dist/bin.js --version   # expect exactly 3.3.1
node packages/cli/dist/bin.js --version        # expect exactly 3.3.1
node scripts/api-inventory.mjs --out /tmp/kilo/m15-15-verify-3.3.1/api-inventory.json
```
- Record SHA-256 for all 19 tarballs and `tarballs.json`.
- Cross-check each tarball's extracted `package.json` version and file set against the
  published `dist.integrity`/`fileCount` for 3.3.1; expect byte differences from
  re-gzip — compare **content**, and say so explicitly in the report.
- `release-check` runs after `pack-tarballs` too (manifest written into the candidate dir).

### 5. Regression preservation
```bash
./node_modules/.bin/turbo run typecheck
./node_modules/.bin/turbo run build
./node_modules/.bin/turbo run test          # must now be green after D1
./node_modules/.bin/eslint packages apps examples
node --test scripts/lib/*.test.mjs
node scripts/ci-workflow-audit.mjs
node scripts/dependency-audit.mjs
node scripts/api-inventory.mjs
node scripts/toolchain-template-audit.mjs
node scripts/toolchain-external-install.mjs
node scripts/toolchain-agent-workflow.mjs
node scripts/toolchain-agent-e2e.mjs
```
Copy each fixed-name report into `benchmarks/results/toolchain/m15-15/regression/` immediately.

### 6. Consumer proof (both evidence targets)
```bash
node scripts/consumer-smoke.mjs --target packed --version 3.3.1 \
  /tmp/kilo/m15-15-verify-3.3.1 --output benchmarks/results/toolchain/m15-15/consumer-packed.json
node scripts/consumer-smoke.mjs --target npm --version 3.3.1 \
  --output benchmarks/results/toolchain/m15-15/consumer-npm.json
node scripts/toolchain-node-matrix.mjs --target packed --tarballs /tmp/kilo/m15-15-verify-3.3.1 \
  --version 3.3.1 --versions 18,20,22,24
node scripts/toolchain-node-matrix.mjs --target npm --version 3.3.1 --versions 18,20,22,24
```
- A missing Node major is BLOCKED for that major; never substitute the host runtime.

### 7. Browser / agent matrix — one engine at a time, copy before the next run
Harnesses write fixed filenames under `benchmarks/results/toolchain/`, so after **each**
engine copy the JSON to `benchmarks/results/toolchain/m15-15/<engine>/`.

```bash
# for E in chromium firefox webkit
node scripts/toolchain-browser-tests.mjs --engine $E --mode both
node scripts/toolchain-hmr.mjs --engine $E
node scripts/toolchain-ssr-hydration.mjs --engines $E
node scripts/toolchain-a11y-axe.mjs --engines $E
node scripts/toolchain-agent-visual-e2e.mjs --engines $E
node scripts/toolchain-playground-browser-tests.mjs --engines $E
node scripts/toolchain-external-developer-e2e.mjs --engines $E --version 3.3.1 \
  --tarballs /tmp/kilo/m15-15-verify-3.3.1
node scripts/toolchain-external-developer-e2e.mjs --engines $E --version 3.3.1
node scripts/visual-a11y-axe.mjs --engine $E --mode dev  --out=benchmarks/results/toolchain/m15-15/$E/visual-a11y-dev.json
node scripts/visual-a11y-axe.mjs --engine $E --mode prod --out=benchmarks/results/toolchain/m15-15/$E/visual-a11y-prod.json
node scripts/toolchain-registry-smoke.mjs --engines $E --version 3.3.1
node scripts/toolchain-registry-e2e.mjs   --engines $E --version 3.3.1
node scripts/toolchain-registry-compat.mjs --engines $E --version 3.3.1
```
- Require `requestedEngine`, `actualEngine`, `browserVersion`, `requestedMode`,
  `actualMode` on every record, including blocked/failed ones.
- Known environment facts: repo Playwright 1.63.0 expects chromium-1243 (present) and
  webkit-2359 (present) but firefox-1543 (**absent**); the cache fallback in
  `scripts/lib/browser-engines.mjs:150` launches firefox-1572 / Firefox 159.0. Record the
  real `browserVersion`; note the revision substitution in the report.
- `toolchain-a11y-axe.mjs` prefers the isolated `/tmp/streetui-a11y` Playwright (1.65.1,
  chromium-1255 absent) — same cache fallback applies. If a launch fails, that engine is
  BLOCKED with the real diagnostic; do not drop it silently.

### 8. Registry reconciliation (after D2–D4)
```bash
node scripts/reconcile-registry.mjs --version 3.3.1 --candidate /tmp/kilo/m15-15-verify-3.3.1 \
  --output benchmarks/results/toolchain/m15-15/registry-delta-3.3.1.json
node scripts/reconcile-registry.mjs --version 3.3.0 --candidate /tmp/kilo/m15-13-baseline-3.3.0 \
  --output benchmarks/results/toolchain/m15-15/registry-baseline-3.3.0.json
```
- Expect 19/19 `MATCH` for the 3.3.1 delta pass (published artefact vs rebuilt candidate
  content equivalence) and 19/19 for the 3.3.0 baseline pass.
- Network failure → every package `REGISTRY_UNAVAILABLE`, classification BLOCKED. Do not
  extrapolate from spot checks.

### 9. Repeatable performance
```bash
node scripts/toolchain-perf.mjs --warmup 5 --samples 20
```
Record cold and warm phases separately; copy `perf.json` before any later run.

### 10. Write `docs/toolchain/m15-15-report.md`
Classify each category **VERIFIED / PARTIAL / BLOCKED / FAILED**, with command, exit code,
evidence path, and evidence target:

1. Version consistency (20 manifests + 3 source constants + ESM/CJS/bin).
2. Release build and tarball hashes.
3. Content equivalence to the published 3.3.1 artefacts.
4. Consumer smoke — packed and npm.
5. Node 18/20/22/24 — packed and npm, with actual versions.
6. Regression suite (note the D1 fix and its before/after state).
7. Browser matrix per engine, with actual browser versions and any revision substitution.
8. Agent workflows (JSON contract, control API, visual e2e).
9. Accessibility (full axe + visual a11y).
10. Registry reconciliation — 3.3.1 delta and 3.3.0 baseline.
11. Performance.
12. Documentation status (what changed, what stayed historical).
13. GitHub Actions — BLOCKED by billing lock; required owner action.
14. Remaining risks and the recommendation.

Overall VERIFIED requires every release-critical local gate to pass; the report must not
use a green checkmark for anything BLOCKED.

## Risks

- Re-packed tarballs will not be byte-identical to the published ones (gzip
  non-determinism). Content equivalence is the correct assertion — state it plainly.
- `release-build --force` rewrites tracked `packages/cli/dist/*` (already dirty in the
  worktree). Do not commit; do not revert the pre-existing churn.
- Firefox/Chromium revision fallback changes reported versions relative to
  `benchmarks/results/toolchain/hmr.json` (1572/159.0 vs 1543). Report the actuals.
- The full browser matrix is the long pole; a single BLOCKED engine downgrades the
  browser category to PARTIAL, not the whole report.
- `toolchain-registry-*` harnesses install from npm; they are `npm-registry` evidence and
  must not be presented as candidate evidence.

## Open questions

1. Should the npm-target Node matrix run at all, given it re-downloads 3.3.1 from the
   registry for four runtimes? Recommendation: **yes** — it is the only check that a
   real consumer's runtime story holds on the published bytes, and runtimes already
   passed in M15.14.
2. Should `reconcile-registry.mjs` gain a real `--mode baseline|delta` flag as the M15.14
   report implies, or keep the two-invocation `--candidate` form? Recommendation:
   **keep two invocations** and fix only the stale command in
   `docs/toolchain/m15-14-report.md:107`; a mode flag adds no verification value.
