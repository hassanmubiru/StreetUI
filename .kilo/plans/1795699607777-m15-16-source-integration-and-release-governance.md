# M15.16 — Final Source Integration and Release Governance

## Goal

Preserve the verified M15.15 state, prove how local / GitHub / npm compare, review
every M15.15 change, re-confirm CI status, and produce an exact, reviewable
source-only integration allowlist plus a 3.3.2 release decision.

**This milestone performs no Git mutations.** Nothing is staged, committed,
pushed, tagged, or published. The deliverable is the plan below plus the
already-written `docs/toolchain/m15-15-report.md`.

## Decisions (confirmed with the user)

| # | Decision | Resolution |
|---|----------|------------|
| 1 | Integration scope | **Plan-only.** No branch, commit, push, or PR. |
| 2 | Generated churn | **Exclude all.** No `packages/cli/dist/*`, no `dist-tarballs/tarballs.json`, no `.turbo/*.log`. |
| 3 | `docs/toolchain/m15-12-report.md` | **Exclude.** Pre-existing 592-line rewrite; leave dirty for a separate decision. |
| 4 | M15.15 evidence | **Leave ignored.** `benchmarks/results/` stays untracked per repo convention; paths recorded here. |
| 5 | 3.3.2 release | **No release now.** Batch the docs/declaration fixes into the next functional release. |

## Verified State (evidence for this plan)

- Worktree: `/home/error51/Downloads/StreetUI/.kilo/worktrees/neon-newspaper`, branch `m15-14-source-changes`, HEAD `558ecbf7fe5df2e1120a719ec9d3d43c0eafeac6`.
- `git rev-list --left-right --count origin/main...HEAD` → `2 0`: HEAD is an ancestor of `origin/main` (`d57d2161`).
- `git diff --stat 558ecbf7 d57d2161` → empty. Branch-tip tree is identical to `origin/main`; the two commits are merges (PR #6 `release-v3.3.0`, PR #7 `m15-14-source-changes`). A fresh branch off `origin/main` therefore carries exactly the dirty-worktree diff, with no rebase risk.
- PRs: #7, #6, #5, #3, #2, #1 MERGED; #4 CLOSED; **no open PRs**.
- npm: `streetui` `dist-tags.latest` = `3.3.1`.
- GitHub Actions: **BLOCKED** — account billing lock. `Browser validation` run `46255813197` and `CI` run `46217511953`; every job annotation reads `The job was not started because your account is locked due to a billing issue.` Owner action at `github.com/settings/billing`. Stays BLOCKED; local results never substitute.
- Dirty worktree: 107 tracked files modified + 5 untracked paths (`git status --porcelain`). Breakdown below.

## Comparison Classification

| Class | Items |
|-------|-------|
| **MATCH** | Committed tree vs `origin/main` (`d57d2161`) — byte-identical. |
| **LOCAL_ONLY** | Uncommitted M15.15 work (the allowlist) plus excluded pre-existing dirt. |
| **REMOTE_ONLY** | None. Nothing on `origin/main` is missing locally. |
| **DIVERGED** | None in Git. The only real divergence is **npm vs source**: published `streetui@3.3.1` tarball carries README "3.2.2" text and 12 `@streetui/*` JSDoc mentions that the rebuilt tarball does not. |
| **VERSION_MISMATCH** | None. Root `package.json`, all 19 packages, `dist-tags.latest`, and `tarballs.json` all agree on `3.3.1`. |
| **PACKAGE_CONTENT_MISMATCH** | 18/19 tarballs byte-identical to the preserved candidate; `streetui-3.3.1.tgz` differs by README + 4 `dist/*.d.ts` JSDoc-only edits; **zero differing `.js`/`.cjs`**. |
| **GENERATED_ONLY** | `packages/cli/dist/*` (12), `dist-tarballs/tarballs.json`, ~100 `.turbo/*.log` — excluded by decision. |

## Review of M15.15 Changes (all read and confirmed correct)

| File | Change | Verdict |
|------|--------|---------|
| `packages/streetui/src/streetui.public.test.ts` | hardcoded `3.2.2` → manifest-derived version | correct |
| `packages/cli/src/public-api.stability.test.ts` | `repoRoot` off-by-one (`'..','..','..'`) | correct — suite had never run before |
| `scripts/reconcile-registry.mjs` | 4 fixes: scoped baseline lookup via `tarballs.json`; `versions[targetVersion]` + `REGISTRY_VERSION_MISSING`; `sha512-` integrity normalisation; missing `return result` | correct |
| `scripts/release-build.mjs` | `scrub-dts.mjs` post-build hook; fails build on post-step error | correct |
| `scripts/toolchain-node-matrix.mjs` | `--tarballs` support | correct |
| `scripts/toolchain-external-developer-e2e.mjs` | npm path installs `create-streetui@<v>` | correct |
| `scripts/pack-tarballs.mjs` | `assertReleaseVersions(ROOT,{includeDist:true})` | correct |
| `scripts/lib/release-versions.test.mjs` | `allow-missing-dist` regression test | correct |
| `packages/playground/package.json` | declares `codemirror ^6.0.1`; duplicate keys removed | correct — unblocks `audit:dependencies` |
| `pnpm-lock.yaml` | regenerated importers (`create-streetui`, `playground`) | required — `--frozen-lockfile` was failing |
| Docs (`README.md`, `packages/streetui/README.md`, `AGENTS.md`, `examples/streetui-dashboard/README.md`, `CHANGELOG.md`, `docs/README.md`, `docs/toolchain/m15-14-report.md`) | version/doc corrections to 3.3.1 | correct |
| `docs/toolchain/m15-15-report.md` | new deliverable | correct |

## Exact Staging Allowlist (19 paths, source/docs only)

Staged from a branch created at `origin/main` `d57d2161`:

```
AGENTS.md
CHANGELOG.md
README.md
docs/README.md
docs/toolchain/m15-14-report.md
docs/toolchain/m15-15-report.md          # new (untracked)
docs/toolchain/m15-16-report.md          # new (untracked)
examples/streetui-dashboard/README.md
packages/cli/src/public-api.stability.test.ts
packages/playground/package.json
packages/streetui/README.md
packages/streetui/src/streetui.public.test.ts
pnpm-lock.yaml
scripts/lib/release-versions.test.mjs
scripts/pack-tarballs.mjs
scripts/reconcile-registry.mjs
scripts/release-build.mjs
scripts/toolchain-external-developer-e2e.mjs
scripts/toolchain-node-matrix.mjs
```

### Explicitly excluded

| Path | Reason |
|------|--------|
| `packages/cli/dist/*` (12 files) | tracked-but-generated; version-string churn only; reproducible via `release-build.mjs` |
| `dist-tarballs/tarballs.json` | tracked-but-generated; schema changed 3.2.1 → 3.3.1 objects |
| `**/.turbo/*.log` (76) | build cache noise |
| `docs/toolchain/m15-12-report.md` | pre-existing unrelated 592-line rewrite |
| `scripts/_probe-{axe,bench,fixture}.mjs` | untracked scratch |
| `.kilo/` | agent workspace |
| `benchmarks/results/**` | gitignored by convention |

## CI Recovery Evidence

- `ci.yml` gates that are BLOCKED: `checks` (node 18/20/22/24 → `--frozen-lockfile`, typecheck, lint, `test:ci`), `build` (audit:workflow, build, check:bundle, release:meta:check, release-check), `node-matrix` (packed matrix).
- `browser-validation.yml`: per-engine chromium/firefox/webkit + agent-api/agent-visual/external-developer — all BLOCKED.
- Two real CI-blocking defects were found and fixed by M15.15 (stale lockfile; undeclared `codemirror`), so CI can go green once billing is restored.
- Owner action required: `https://github.com/settings/billing`. Until then CI status remains BLOCKED and must never be reported as passing.

## 3.3.2 Decision

**Do not release 3.3.2 now.** Published defects are cosmetic only:

- `README.md` (npm) says "Current version: **3.2.2**".
- `streetui/diagnostics` labelled "**Unreleased — not in npm 3.2.2**".
- `streetui` `.d.ts` JSDoc contains 12 `@streetui/*` mentions (rebuilt has 0).

No runtime or type behaviour differs. Publishing while GitHub Actions is BLOCKED would repeat the M14 problem (release without CI evidence). Batch these fixes into the next functional release; they ride along at zero extra cost.

## Ordered Execution Steps (for an implementation-capable agent)

1. Confirm no Git state changed since this plan: `git rev-parse HEAD` = `558ecbf7…`, `git status --porcelain` matches the classified list.
2. Create an integration worktree from `origin/main` `d57d2161` (separate directory; do **not** touch the verified worktree).
3. `git add --` exactly the 19 allowlisted paths (18 M15.15 paths + `docs/toolchain/m15-16-report.md`). Verify with `git diff --cached --name-only` that the set equals the allowlist and nothing else.
4. Sanity-check the staged diff: `git diff --cached --stat` — expect 19 files, no `dist/`, no `.turbo/`, no `tarballs.json`.
5. Commit with a message naming M15.15 fixes + M15.16 governance (e.g. `fix(release): M15.15 post-publish acceptance fixes and M15.16 governance`). No tag.
6. Leave `docs/toolchain/m15-12-report.md`, `scripts/_probe-*.mjs`, `.kilo/`, and all generated churn untouched in the original worktree.
7. Do **not** push, open a PR, tag, or publish until GitHub Actions is unblocked.
8. Report: commit SHA, staged file list, and confirmation that CI is still BLOCKED.

## Validation Plan

- `git diff --cached --name-only` == the 19-path allowlist (exact set equality).
- `git diff --cached --stat` contains no `dist/`, `.turbo/`, or `tarballs.json` entries.
- Post-commit tree diff vs the verified worktree, restricted to the allowlist, is empty.
- Re-run `node scripts/ci-workflow-audit.mjs` and `node --test scripts/lib/*.test.mjs` from the integration worktree to prove the staged scripts are self-consistent.
- CI status re-checked and recorded as BLOCKED (run IDs above), never as passing.

## Preserved Artefacts (do not overwrite)

- `/tmp/kilo/m15-14-candidate-3.3.1/` — published candidate (`streetui-3.3.1.tgz` = `3d161c53…`).
- `/tmp/kilo/m15-13-baseline-3.3.0/`.
- `/tmp/kilo/m15-15-verify-3.3.1/` — 19 tarballs, `tarballs.json` sha256 `407dfa23…`, release manifests, `api-inventory.json`.
- `benchmarks/results/toolchain/m15-15/` — full evidence tree (intentionally untracked).

## Risks

| Risk | Mitigation |
|------|-----------|
| Worktree loss before an authorized integration run | Verified state is fully reproducible from the allowlist + preserved tarballs; plan records exact paths and hashes. |
| Generated churn leaking into the commit | Exact allowlist + `git diff --cached --name-only` set-equality gate. |
| CI permanently BLOCKED | Owner billing action required; plan never substitutes local results. |
| Cosmetic npm defects persisting | Documented; scheduled to ride the next functional release. |

## Out of Scope

- Any Git mutation, push, PR, tag, or publish.
- Fixing the GitHub billing lock.
- Force-adding gitignored evidence.
- Resolving the `docs/toolchain/m15-12-report.md` rewrite.
- Cutting 3.3.2.
