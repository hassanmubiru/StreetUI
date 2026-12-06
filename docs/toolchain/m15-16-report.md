# M15.16 — Final Source Integration and Release Governance

Date: 2026-12-02
Scope: preserve the verified state, compare local / GitHub / npm, review every
M15.15 change, re-confirm CI status, and produce an exact source-only integration
allowlist plus a 3.3.2 release decision.

**No Git mutation was performed by this milestone.** Nothing was staged, committed,
pushed, tagged, or published. The index is empty (`git diff --cached --name-only`
returns nothing). This report and `docs/toolchain/m15-15-report.md` are the
deliverables.

Authority: `.kilo/plans/1795699607777-m15-16-source-integration-and-release-governance.md`.

## 0. Summary

| # | Category | Result |
|---|---|---|
| 1 | Preserved state (HEAD, branch, origin/main, dirty set) | VERIFIED — unchanged |
| 2 | Local vs GitHub vs npm comparison | VERIFIED — one real divergence (npm content) |
| 3 | Review of all M15.15 source changes | VERIFIED — 17 tracked files + 2 new reports |
| 4 | CI recheck | **BLOCKED** — account billing lock still active |
| 5 | Staging allowlist | DEFINED — 19 paths, generated churn excluded |
| 6 | 3.3.2 decision | **DEFERRED** — batch into the next functional release |
| 7 | Local validation of the staged script set | VERIFIED — workflow audit + 42 lib tests |

## 1. Preserved State — VERIFIED

| Item | Value |
|---|---|
| Worktree | `/home/error51/Downloads/StreetUI/.kilo/worktrees/neon-newspaper` |
| Branch | `m15-14-source-changes` |
| HEAD | `558ecbf7fe5df2e1120a719ec9d3d43c0eafeac6` |
| `origin/main` | `d57d2161cc048fe9b2b957c976f6f73acefc99e5` |
| `git rev-list --left-right --count origin/main...HEAD` | `2 0` |
| `git diff --stat 558ecbf7 d57d2161` | empty |

`origin/main` is two merge commits ahead of HEAD:

```
d57d2161 Merge pull request #7 from hassanmubiru/m15-14-source-changes
558ecbf7 docs: update M15.14 report with PR status
f0006cfb docs: update published release to 3.3.1
```

Because the branch-tip tree is byte-identical to `origin/main`, a branch created at
`d57d2161` carries exactly the current dirty-worktree diff and needs no rebase. This
was re-verified in this milestone, not assumed from M15.15.

Pull requests: #7, #6, #5, #3, #2, #1 MERGED; #4 CLOSED; **no open PRs**.

Preserved artefact directories (hashed in
`benchmarks/results/toolchain/m15-15/00-preflight.json`, not modified here):

- `/tmp/kilo/m15-14-candidate-3.3.1/` — published candidate; `streetui-3.3.1.tgz`
  sha256 `3d161c53…`, `tarballs.json` sha256 `407dfa23…`.
- `/tmp/kilo/m15-13-baseline-3.3.0/` — 3.3.0 baseline.
- `/tmp/kilo/m15-15-verify-3.3.1/` — 19 verified tarballs, `release-manifest-pre.json`,
  `release-manifest-final.json`, `api-inventory.json`.

## 2. Comparison: local vs GitHub vs npm — VERIFIED

| Class | Result |
|---|---|
| **MATCH** | Worktree tree == `origin/main` tree (`d57d2161`). Byte-identical. |
| **LOCAL_ONLY** | The uncommitted M15.15 work (19-path allowlist) plus deliberately excluded pre-existing dirt. |
| **REMOTE_ONLY** | None. Nothing present on `origin/main` is missing locally. |
| **DIVERGED** | None in Git. The only divergence is **npm vs source content** — see below. |
| **VERSION_MISMATCH** | None. Root + 19 manifests + `dist-tags.latest` + `tarballs.json` all say `3.3.1`. |
| **PACKAGE_CONTENT_MISMATCH** | 18/19 rebuilt tarballs byte-identical to the published candidate; `streetui-3.3.1.tgz` differs. |
| **GENERATED_ONLY** | `packages/cli/dist/*` (12 tracked files), `dist-tarballs/tarballs.json`, 76 `.turbo/*.log`. Excluded. |

npm state, re-checked this milestone: `streetui` `dist-tags` = `{ prev: 2.3.0, latest: 3.3.1 }`.

The single real divergence: the **published** `streetui@3.3.1` tarball contains the
pre-correction `README.md` (says "Current version: **3.2.2**", labels
`streetui/diagnostics` "**Unreleased — not in npm 3.2.2**") and 12 `@streetui/*`
mentions in `dist/*.d.ts` JSDoc that the rebuilt tarball does not. File sets are equal
in both directions, declarations are code-identical ignoring comments, and **zero
`.js`/`.cjs` files differ**. This is a docs/comment delta, not a behaviour delta.

## 3. Review of M15.15 Source Changes — VERIFIED

Every diff was re-read in this milestone. 17 tracked files, +179/−75 lines, plus two
new untracked reports.

| File | Change | Verdict |
|---|---|---|
| `packages/streetui/src/streetui.public.test.ts` | hardcoded `'3.2.2'` → version derived from `packages/streetui/package.json` | correct — the suite can no longer disagree with the manifest |
| `packages/cli/src/public-api.stability.test.ts` | `repoRoot` `'..','..'` → `'..','..','..'` (import.meta.dirname is `packages/cli/src`) | correct — the suite had never resolved the root before |
| `scripts/reconcile-registry.mjs` | (1) read `tarballs.json` first, filename fallback for scoped names; (2) read `versions[targetVersion]` instead of latest-level `dist`, new `REGISTRY_VERSION_MISSING`; (3) normalise `sha512-` integrity; (4) `return result` on the success path; `BASELINE_MISSING` now counts as a mismatch | correct — all four were real, fail-open or crashing defects |
| `scripts/release-build.mjs` | convention-based post-build hook: runs `packages/*/scripts/scrub-dts.mjs`, records a failure and skips declaration checks | correct — restores the declaration scrub that `tsup`-only driving had dropped |
| `scripts/pack-tarballs.mjs` | `assertReleaseVersions(ROOT, { includeDist: true })` before packing | correct — packing can no longer produce a mislabelled tarball |
| `scripts/lib/release-versions.test.mjs` | +20 lines regression cases (`allow-missing-dist` downgrade, fatal by default, wrong-dist still fatal) | correct |
| `scripts/toolchain-node-matrix.mjs` | `--tarballs <dir>` so the matrix can exercise an already-verified candidate; rejects non-`packed` targets | correct |
| `scripts/toolchain-external-developer-e2e.mjs` | npm path also installs `create-streetui@<version>` | correct — the path previously failed on a missing initializer |
| `packages/playground/package.json` | declares `codemirror ^6.0.1`; removes 5 duplicate keys (dup `@codemirror/language`/`commands`/`autocomplete`/`lang-css` and a stale `lang-javascript ^6.2.2`) | correct — unblocks `audit:dependencies` |
| `pnpm-lock.yaml` | `create-streetui` `^3.1.0`→`workspace:*` (`link:../cli`), drops stale `@streetui/cli@3.2.1` package/snapshot, drops obsolete playground `tsup`/`typescript` | required — `pnpm install --frozen-lockfile` was failing before this |
| `README.md` | version `3.3.1`, diagnostics "Available since `3.3.0`", anchor fixed, Versioning section rewritten | correct |
| `packages/streetui/README.md` | version line, diagnostics row, `### Diagnostics example` heading | correct |
| `AGENTS.md` | diagnostics "published from `3.3.0` onward" | correct |
| `examples/streetui-dashboard/README.md` | primitives "published in npm `3.3.1`", helpers are example code | correct |
| `CHANGELOG.md` | `## 3.3.1 — 2026-11-28` + "Published to npm `latest`"; `3.3.0` marked superseded | correct |
| `docs/toolchain/m15-14-report.md` | stale `--mode delta --tarballs` command replaced with the real `--version/--candidate`, plus a note that neither flag exists | correct |
| `docs/README.md` | task index points at `m15-15-report.md` and `m15-16-report.md` | correct |
| `docs/toolchain/m15-15-report.md` | new deliverable (470 lines); §14 recommendation annotated as superseded by M15.16 §6 | correct |
| `docs/toolchain/m15-16-report.md` | this report | correct |

Nothing in this set changes runtime behaviour of the framework or toolchain: the
source edits are test-only, script-only, manifest-only, or documentation. The
lockfile change is dependency-graph metadata.

## 4. CI Recheck — BLOCKED

Re-confirmed live in this milestone with `gh run list` / `gh run view`:

```
X main Browser validation · 46255813197   schedule  4s   2026-11-29T11:09:15Z
X Merge pull request #7 …      CI · 46217511953   push  5s   2026-11-29T02:48:48Z
X Merge pull request #7 …      Browser validation · 46217511941
```

All 10 jobs of run `46255813197` carry the same annotation:

> `The job was not started because your account is locked due to a billing issue.`

`gh run view 46255813197 --log-failed` returns `log not found` precisely because no
job ever started — there are no logs to fetch. This category stays **BLOCKED**. It is
never relabelled and never substituted by local runs.

Owner action: `https://github.com/settings/billing`.

Two genuine CI-blocking defects were nevertheless repaired by M15.15 and are worth
recording here, because they mean CI can go green on the first run after billing is
restored:

1. the stale lockfile made `pnpm install --frozen-lockfile` fail regardless of billing;
2. the undeclared `codemirror` dependency made `audit:dependencies` fail without
   `--skip-network`.

## 5. Staging Allowlist — DEFINED

Create a branch at `origin/main` `d57d2161`, then `git add --` exactly these 19 paths.
No other path may be staged.

```
AGENTS.md
CHANGELOG.md
README.md
docs/README.md
docs/toolchain/m15-14-report.md
docs/toolchain/m15-15-report.md
docs/toolchain/m15-16-report.md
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

That is **19 paths**: the 18 M15.15 paths plus `docs/toolchain/m15-16-report.md`,
which this milestone adds.

Verified: no allowlist path is gitignored (`git check-ignore --no-index` returned
nothing), `docs/toolchain/m15-15-report.md` and `docs/toolchain/m15-16-report.md` are
untracked as expected, and a `git add -n --` dry run over exactly these 19 paths lists
those 19 paths and nothing else. The index was left empty.

### Explicitly excluded

| Path | Reason |
|---|---|
| `packages/cli/dist/*` (12 files: `bin`, `create-bin`, `index` × `js/cjs/map`) | tracked-but-generated; version-string churn only; reproducible via `release-build.mjs` |
| `dist-tarballs/tarballs.json` | tracked-but-generated; schema changed from a 3.2.1 name list to `{name,version,pkgDir,tarball}` objects |
| `**/.turbo/*.log` (76 files) | build cache noise from running the suites |
| `docs/toolchain/m15-12-report.md` | pre-existing unrelated 592-line rewrite; was already dirty at M15.15 preflight |
| `scripts/_probe-axe.mjs`, `_probe-bench.mjs`, `_probe-fixture.mjs` | untracked scratch probes |
| `.kilo/` | agent workspace |
| `benchmarks/results/**` | gitignored by repo convention |

### M15.15 evidence remains untracked by design

`benchmarks/results/` is gitignored, so the full evidence tree is not committed. Local
paths, for anyone reproducing or auditing:

```
benchmarks/results/toolchain/m15-15/
├── 00-preflight.json
├── consumer-packed.json  consumer-npm.json
├── node-matrix-packed.json  node-matrix-npm.json
├── registry-delta-3.3.1.json  registry-baseline-3.3.0.json
├── external-developer-e2e-packed-all.json
├── regression/{agent-workflow,agent-e2e,perf,template-audit,dependency-audit,api-inventory}.json
└── {chromium,firefox,webkit}/  (14 JSON files each)
```

`docs/toolchain/m15-15-report.md` is the reviewable in-repo summary and is on the
allowlist; the raw JSON is not, and nothing was staged in this milestone.

## 6. 3.3.2 Decision — DEFERRED

**Do not release 3.3.2 now.** The live npm defects are cosmetic:

- `README.md` on npm says "Current version: **3.2.2**".
- `streetui/diagnostics` is labelled "**Unreleased — not in npm 3.2.2**".
- `streetui` `.d.ts` JSDoc contains 12 `@streetui/*` mentions (rebuilt has 0).

There are no runtime or type-behaviour differences, so a 3.3.2 would be a
documentation-and-comment patch only. Publishing it while GitHub Actions is BLOCKED
would repeat the M14 failure mode — a release with no CI evidence — for no functional
gain. These fixes are already in the source tree and will ride the next functional
release at zero extra cost.

This supersedes the 3.3.2 recommendation in §14 of `m15-15-report.md`; the defects and
their evidence there remain accurate, only the decision changes.

## 7. Local Validation of the Staged Script Set — VERIFIED

Run from the worktree representing the staged content:

```bash
node scripts/ci-workflow-audit.mjs
# WORKFLOW AUDIT OK — 252 assertions

node --test scripts/lib/*.test.mjs
# tests 42  pass 42  fail 0
```

The `release-versions` cases added by M15.15 are included in that 42 and pass. These
are `local-workspace` results and are not CI evidence.

## 8. Ordered Execution Steps (not performed here)

For a future authorized run:

1. Confirm `git rev-parse HEAD` = `558ecbf7…` and `git status --porcelain` still
   matches §5/§3.
2. Create an integration worktree from `origin/main` `d57d2161`; do not touch this
   verified worktree.
3. `git add --` the 19 paths in §5. Do not `git add -A`.
4. Gate: `git diff --cached --name-only` must equal the allowlist exactly.
5. Gate: `git diff --cached --stat` must contain no `dist/`, `.turbo/`,
   `tarballs.json`, `m15-12-report.md`, `_probe-`.
6. Commit; no tag.
7. Do not push, open a PR, tag, or publish until GitHub Actions is unblocked.

## 9. Remaining Risks

| Risk | Mitigation |
|---|---|
| Worktree loss before an authorized integration run | Verified state is reproducible from §5 + the hashed preserved artefacts in §1. |
| Generated churn leaking into a future commit | Exact allowlist plus the `git diff --cached --name-only` set-equality gate in §8. |
| CI permanently BLOCKED | Owner billing action required; never substituted by local results. |
| npm advertising a stale README | Documented; deferred by decision in §6 to the next functional release. |
| `docs/toolchain/m15-12-report.md` rewrite drifting further | Excluded from the allowlist; still needs its own decision. |

## 10. Out of Scope

- Any Git mutation, push, PR, tag, or publish.
- Fixing the GitHub billing lock.
- Force-adding gitignored evidence.
- Resolving the `docs/toolchain/m15-12-report.md` rewrite.
- Cutting 3.3.2.
