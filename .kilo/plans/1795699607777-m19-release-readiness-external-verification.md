# M19 — Release readiness and external verification (`3.4.0`)

## Goal and fixed decisions

Produce a reproducible coordinated **3.4.0** release from the verified M15–M18 work, integrate it onto current `origin/main`, prove it locally and from real external consumers, and publish only through the approved staged workflow.

| Decision | Resolution |
|---|---|
| Release endpoint | Candidate first; real npm publication is a separate approved stage |
| Version | **3.4.0** (additive public APIs and functionality; no intentional breaking change) |
| Integration base | New branch/worktree from **current `origin/main`**, not stale HEAD `558ecbf7` |
| CI | Green GitHub Actions on the exact commit landed on `main` is a hard publish gate |
| External matrix | Full Node 18/20/22/24 + Chromium/Firefox/WebKit acceptance, packed before publish and npm after publish |
| npm rollout | `3.4.0@next` → exact-version registry acceptance → approved promotion to `latest` |
| Git workflow | One M15–M18 integration commit + one M19/`3.4.0` release commit; PR → merge → green main CI → publish |
| Final marking | Tag `v3.4.0` and GitHub Release only after successful `latest` promotion and verification |
| Publish/acceptance failure | Stop and reconcile; no unpublish, no blind retry, no promotion/tag/Release |

Out of scope: M20 developer-experience work, M21 performance work, new framework features, publishing `@streetui/playground`, and bypassing the billing lock.

## Current state and constraints

- Observed local HEAD: `558ecbf7`; observed `origin/main`: `eca76c3` (**23 commits ahead**). Fetch and re-resolve the actual base before branching; do not assume this SHA remains current.
- M15–M18 are uncommitted over the old HEAD. The dirty tree also contains `node_modules`, `dist`, `.turbo`, `.vite`, tarball metadata and scratch probes.
- `origin/main` already supersedes the local playground manifest repair: it contains deduplicated/newer CodeMirror dependencies and the `codemirror` dependency. `create-streetui` already uses `@streetui/cli: workspace:*` there.
- Required evidence labels remain distinct: `local-workspace`, `local-packed`, `npm-registry`, `github-actions`.
- Every commit, push, PR, merge, tag, publish, dist-tag promotion and GitHub Release requires its own explicit confirmation at execution time.

## 1. Preserve evidence and create the integration base

1. In the existing worktree, record `git status`, branch/HEAD, the tracked/untracked source diff and existing M15–M18 reports. **Do not clean, reset, stash or otherwise mutate that worktree.**
2. Preserve the existing M15/M17 baseline artefacts; never overwrite `/tmp/kilo/m15-*` or `/tmp/kilo/m17cmp/`.
3. After approval, fetch `origin`, record the new `origin/main` SHA, and create a separate worktree/branch **`release-v3.4.0`** from that SHA.
4. Install with `corepack pnpm@9.15.4 install --frozen-lockfile`. If the lockfile itself is inconsistent on the untouched base, stop and diagnose before applying M15–M18.

## 2. Transfer only the verified source changes

Use the M15.16 §5 allowlist for the M15.15 work, with these adjustments for the newer base, then add all M16–M18 source/tests/scripts/docs changes.

### Include

- The reviewed M15.15 script, test, README, report and source corrections.
- M16–M18 changes under `packages/*/src`, CLI templates, example `src` trees, package READMEs, relevant manifests, `scripts/`, `docs/`, root documentation and the new M16–M18 reports.
- New M18 harnesses and their source tests, including `scripts/toolchain-managed-styles.mjs` and `scripts/m18-c5-packed-check.mjs`.

### Exclude

- `node_modules/**`, `packages/*/dist/**`, `**/.turbo/**`, `**/.vite/**`, `dist-tarballs/**`, `benchmarks/results/**`, `.kilo/**`.
- `scripts/_probe-axe.mjs`, `_probe-bench.mjs`, `_probe-fixture.mjs`.
- The pre-existing wholesale `docs/toolchain/m15-12-report.md` rewrite. If a specific M16–M18 hunk is required, apply only that hunk and record why.
- Generated files are rebuilt, never copied into the commit.

### Conflict rules

- **`packages/playground/package.json`:** keep the `origin/main` version; the older local repair is semantically superseded.
- **`pnpm-lock.yaml`:** start from `origin/main`; do not apply the old lockfile patch. Regenerate only if the merged manifests actually differ, then require a clean frozen install.
- Preserve all 23 newer main commits, including the website redesign. Apply the M18 stylesheet-installer removal to `examples/streetui-website/src/website.ts` on top of them rather than restoring older website files.
- Review the final staged path set explicitly; no `git add -A`.

Run typecheck, tests, lint and `node --test scripts/lib/*.test.mjs` on the integrated tree. After they pass and the diff is reviewed, request confirmation and create the single **M15–M18 integration commit**.

## 3. Add the M19 release-safety corrections

Make these changes before the release commit and cover them with focused tests:

1. **Exact registry/candidate identity — `scripts/reconcile-registry.mjs`.**
   Current `MATCH` compares file lists and registry self-integrity, but not registry bytes against candidate bytes. Compute the candidate tarball SHA-512, populate `baselineIntegrity`, and require the registry `dist.integrity` (or a byte comparison fallback) to equal the candidate. Same-version/different-content must be `PACKAGE_CONTENT_MISMATCH` or `INTEGRITY_MISMATCH`, never `MATCH`.
   Factor the digest helpers into `scripts/lib/tarball-integrity.mjs` and add `scripts/lib/tarball-integrity.test.mjs` for known hashes, prefixed/unprefixed integrity, and matching/mismatching content.
2. **Version override — `scripts/toolchain-registry-e2e.mjs`.**
   `CLI_SPEC` and `EXPECTED_CLI_VERSION` currently use `WORKSPACE_VERSION`, ignoring `--version`. Derive both from `EXPECTED_VERSION` so `3.4.0@next` can be tested while `latest` is still 3.3.1.
3. **Exact-candidate reuse.**
   Add optional `--tarballs <dir>` to `scripts/toolchain-external-install.mjs`; when supplied, do not repack. Add an optional positional tarball directory to `scripts/m18-c5-packed-check.mjs`, defaulting to `dist-tarballs`. All M19 candidate checks must use one preserved candidate set.
4. **Reproducible promotion — new `scripts/promote-packages.mjs`.**
   Interface: `--version <v> --candidate <dir> [--tag latest] [--dry-run]`.
   - Derive all 19 targets from `scripts/lib/public-packages.mjs` and the candidate index.
   - Require `npm whoami` and a reconciliation report of **19/19 exact MATCH** before any tag mutation.
   - Dry-run prints every intended `npm dist-tag add <pkg>@<version> <tag>` and mutates nothing.
   - Real promotion adds the tag in publish order and verifies every package reports the requested version under that tag.
   - Add root `release:promote` and `release:promote:dry` scripts. The workflow-audit assertion count rises automatically for the new root script; record the new count rather than editing history.

## 4. Create the `3.4.0` release commit

1. Update the root manifest and all 19 public package manifests to `3.4.0`.
2. Update `packages/streetui/src/version.ts` and both constants in `packages/cli/src/index.ts`. Template versions are substituted from these constants; do not invent additional template literals.
3. Consolidate the M16–M18 `Unreleased` changelog content under a final **`3.4.0`** release entry, including the M19 release-safety changes. Do not claim npm publication or CI evidence before it exists.
4. Update current-version references and the stale `docs/release-process.md` statement that still describes 3.2.2 as the latest registry release. Mark M19 as candidate/in progress until the final evidence exists.
5. Start `docs/toolchain/m19-report.md` with source SHAs, integration allowlist/exclusions, commands, evidence labels and blocked stages.
6. Run the complete candidate gates below, then request confirmation and create the **M19 / 3.4.0 release commit**.

## 5. Candidate validation on the release branch

Run from the integrated release worktree and preserve a new candidate directory such as `/tmp/kilo/m19-candidate-3.4.0-<short-sha>/`; never overwrite an earlier candidate.

### Workspace and release gates

```bash
corepack pnpm@9.15.4 turbo run typecheck --continue --concurrency=1
corepack pnpm@9.15.4 turbo run test --continue --concurrency=1
./node_modules/.bin/eslint packages apps examples scripts
node --test scripts/lib/*.test.mjs
node scripts/ci-workflow-audit.mjs
node scripts/dependency-audit.mjs
node scripts/release-build.mjs
node scripts/apply-publish-metadata.mjs --check
node scripts/release-check.mjs --release-version 3.4.0 --channel stable --manifest
node scripts/api-inventory.mjs
node scripts/toolchain-template-audit.mjs
```

### Real-browser workspace gates

```bash
node scripts/toolchain-managed-styles.mjs --engines chromium,firefox,webkit --mode both
node scripts/toolchain-browser-tests.mjs --engines chromium,firefox,webkit --mode both
node scripts/toolchain-ssr-hydration.mjs --engines chromium,firefox,webkit
node scripts/toolchain-a11y-axe.mjs --engines chromium,firefox,webkit
```

Missing engines/dependencies are `BLOCKED`, never passes. Because CI is mandatory, any CI-only job that cannot be rehearsed locally must still pass on the PR and again on main.

### Exact packed-candidate and external gates

Pack into the preserved candidate directory and use that same directory everywhere:

```bash
node scripts/pack-tarballs.mjs <candidate>
node scripts/verify-tarballs.mjs <candidate>
node scripts/consumer-smoke.mjs <candidate> --target packed --version 3.4.0 --output benchmarks/results/toolchain/m19/consumer-packed.json
node scripts/m18-c5-packed-check.mjs <candidate>
node scripts/toolchain-external-install.mjs --tarballs <candidate>
node scripts/toolchain-node-matrix.mjs --target packed --tarballs <candidate> --version 3.4.0 --versions 18,20,22,24
node scripts/toolchain-external-developer-e2e.mjs --tarballs <candidate> --version 3.4.0 --engines chromium,firefox,webkit
```

Record candidate SHA-256/SHA-512 hashes, source SHA, tarball list, all JSON reports and any BLOCKED result in the M19 report. Do not open the release PR until all required candidate gates are green.

## 6. PR, merge and exact-main-CI gate

1. After separate confirmation, push `release-v3.4.0` and open a PR containing exactly the integration and release commits. Review the complete PR diff, including all 23 newer main commits preserved in the base.
2. Require green **CI** and **Browser validation** workflows for the PR: all Node versions, build/release gates, all browser engines, agent jobs and external-developer jobs. No failed job may be waived as “local pass”.
3. After approval, merge using the maintainer-selected merge strategy. Identify the exact commit landed on `main`; a merge/squash SHA is not interchangeable with the PR-head SHA.
4. Require green CI and Browser validation on that **exact main SHA**. If billing remains locked, stop here: M19 is only **candidate ready / publication BLOCKED**, not complete.

## 7. Rebuild the landed candidate and publish `next`

1. Check out the verified main release SHA in a clean worktree, run frozen install, rebuild and repeat §5’s artifact-producing checks and full packed external matrix from a new `<candidate-main>` directory. This prevents publishing PR-head or stale artifacts.
2. Confirm `npm whoami`, registry reachability, and the intended 19 targets. Initial publish requires every `name@3.4.0` to be absent; a resume follows §10 instead.
3. Run and review:

```bash
node scripts/publish-packages.mjs --tarballs <candidate-main> --tag next --dry-run
```

4. Only after explicit publish confirmation, run the same command without `--dry-run`.
5. Reconcile all 19 published tarballs against `<candidate-main>` and require 19/19 exact `MATCH` before acceptance testing.

## 8. Full npm-registry acceptance on `3.4.0@next`

Use the explicit version so the checks are valid while `latest` remains 3.3.1:

```bash
node scripts/consumer-smoke.mjs --target npm --version 3.4.0 --output benchmarks/results/toolchain/m19/consumer-npm-next.json
node scripts/toolchain-node-matrix.mjs --target npm --version 3.4.0 --versions 18,20,22,24
node scripts/toolchain-external-developer-e2e.mjs --version 3.4.0 --engines chromium,firefox,webkit
node scripts/toolchain-registry-e2e.mjs --version 3.4.0 --engines chromium,firefox,webkit
node scripts/toolchain-registry-compat.mjs --version 3.4.0 --engines chromium,firefox,webkit
```

All requested engines/versions must be reported accurately. Any product failure stops promotion; see §10.

## 9. Promote to `latest`, final acceptance, tag and Release

1. Run `node scripts/promote-packages.mjs --version 3.4.0 --candidate <candidate-main> --tag latest --dry-run`; review all 19 operations.
2. After separate promotion confirmation, run without `--dry-run`. Verify every package has `dist-tags.latest === 3.4.0`.
3. Run the latest-entry-point acceptance:

```bash
node scripts/toolchain-registry-smoke.mjs --version 3.4.0 --engines chromium,firefox,webkit
```

This must include fresh `npm create streetui@latest` for both templates, dev/JSONL, browser checks, HMR, build and preview. Re-run the npm consumer smoke if any package/tag changed during recovery.
4. Only after all latest checks pass and after separate confirmation, create and push annotated tag **`v3.4.0`** on the verified main SHA, then create GitHub Release **StreetUI 3.4.0** from the final 3.4.0 changelog notes with links to the CI and registry evidence.

## 10. Failure and recovery protocol

| Scenario | Required action |
|---|---|
| Integration conflict or unexpected base change | Stop; preserve both versions and re-run the allowlist/conflict review. Never discard the 23 newer main commits. |
| Any local/packed gate fails | No PR, merge or publish. Fix in the release branch and rerun affected plus downstream gates. |
| GitHub billing lock or red required CI job | Candidate only. Do not publish, promote, tag or create a Release. |
| Any target already exists before first publish | Treat as a resume case, not an overwrite request. Reconcile before proceeding. |
| Partial publish or network failure | Stop immediately. Record published/missing packages and integrity. Resume only when every target is either exact `MATCH` or `REGISTRY_VERSION_MISSING`; publish only missing artifacts. |
| Same version but different tarball content | Hard stop. Do not retry or unpublish. Present evidence and request a new patch-version decision. |
| `next` acceptance fails | Keep `latest` unchanged; no tag/Release. A product fix that changes package contents requires a new version and explicit approval. A harness/infrastructure-only fix must leave candidate bytes and integrity unchanged and be documented. |
| Partial dist-tag promotion | Record the per-package tag state. Do not tag/Release. Reconcile exact versions/integrity, then complete only missing tag operations and re-run latest acceptance. |

Never run `npm unpublish`, deprecate a version, force-push, or rewrite a tag without a separate explicit request.

## 11. Final documentation and completion criteria

After the release, update through a separately reviewed docs commit/PR (no artifact/tag mutation):

- `docs/toolchain/m19-report.md`: final source/tag SHAs, CI run URLs, candidate hashes, local-packed/npm-registry/github-actions matrices, recovery events and residual blockers.
- `CHANGELOG.md`: actual publication/promotion result and date, without altering historical evidence.
- `docs/ROADMAP.md`: M19 **Completed** only if every stage below is true; otherwise leave candidate/blocked status.
- `docs/README.md`, root/package READMEs, `SECURITY.md`, `docs/release-process.md`: current published version and accurate gate status.
- `AGENTS.md`: document the exact-integrity reconciliation, preserved-candidate workflow, and `release:promote` tooling added by M19.

M19 is complete only when:

1. M15–M18 and M19 changes are landed on current main with green PR and main CI on the exact release SHA.
2. All 19 `3.4.0` tarballs published under `next` reconcile exactly to the candidate built from that SHA.
3. The full packed and npm Node/browser/external matrices pass.
4. All 19 packages report `latest: 3.4.0`; fresh `npm create streetui@latest` acceptance passes on all three engines.
5. `v3.4.0` and the GitHub Release point to the verified main SHA.
6. Final reports distinguish every evidence target and contain no unexecuted or substituted passes.

No unresolved design questions remain. The only external blocker is the GitHub account billing lock and any maintainer approval required at the mutation gates above.
