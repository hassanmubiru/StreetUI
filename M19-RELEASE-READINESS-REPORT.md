# M19 — Release Readiness Report: `3.4.0`

**Decision: `READY WITH EXPLICIT BLOCKERS` — publication APPROVED and EXECUTED 2026-12-06**

> **Publication record (2026-12-06T10:02–10:35Z):** with owner approval, the
> staged plan in §5 was executed end-to-end:
>
> 1. PR #8 marked ready and **merged** → merge commit `0b1026861913f5c0d6c527d1f82f907efd508932` on `main`.
> 2. Fresh `release-build.mjs --force` + `release-check.mjs` (`RELEASE CHECK OK`, 0 warnings) + `apply-publish-metadata.mjs --check` + `pack-tarballs.mjs` + `verify-tarballs.mjs` from the merged SHA → 19 tarballs, **byte-identical** to the preserved candidate.
> 3. `publish-packages.mjs --tag next` → **19/19 published** (dry-run first; re-run confirmed all 19 "already published").
> 4. Registry verification: **19/19** packuments show `3.4.0`, `next=3.4.0`, `latest=3.3.1`; `consumer-smoke.mjs --target npm --version 3.4.0` → **PASSED** (ESM/CJS/CLI/strict-TS from the live registry).
> 5. `promote-packages.mjs --version 3.4.0 --candidate <candidate> --tag latest` → reconciliation **19/19 MATCH**, **PROMOTION OK — 19 packages at latest@3.4.0**; live check: `latest: 3.4.0`.
> 6. `git tag v3.4.0` pushed; GitHub Release <https://github.com/hassanmubiru/StreetUI/releases/tag/v3.4.0> created.
>
> Remaining follow-ups are unchanged (stale tracked `dist/` §4, website SSR §5,
> CI green re-run once the billing lock clears).

The `3.4.0` candidate is verified and shippable from preserved artifacts. It
cannot be published, tagged, or promoted until two external blockers clear (a
GitHub Actions billing lock and owner approval), and one release-integrity
finding should be resolved before the merge so the branch records the artifacts
it was verified against.

All evidence below is labelled by target. `local-workspace` and `local-packed`
results are **not** `github-actions` or `npm-registry` evidence.

---

## 1. Release state

| Item | Value |
|---|---|
| Branch | `release-v3.4.0` |
| Head SHA | `6f09217b506598827d3990f95fe2e9b0d4439131` |
| Base `main` | `eca76c3bd5bcacbbd5c8f8a969849cc2e40c369b` |
| Divergence | `0 behind / 5 ahead` |
| Release commit | `fb665905` (version bump across 19 packages) |
| PR | #8 (draft) — `mergeable=MERGEABLE`, `mergeStateStatus=UNSTABLE` |
| Published npm | `3.3.1` (unchanged; nothing promoted; `@streetui/cli@3.4.0` → E404 re-confirmed live 2026-12-06T09:26Z) |
| Vercel | streetjs-website previews `Ready` (latest 5 h old); `Vercel Preview Comments` check SUCCESS on PR #8 |

Commit chain on the branch: `fcbe6f3b` (M15–M18 integration) → `fb665905`
(release 3.4.0) → `e79d5dad` / `698e14b1` (Vercel fixes) → `6f09217b` (report).

Version alignment confirmed: `3.4.0` across all 19 manifests,
`packages/streetui/src/version.ts`, and CLI `CLI_VERSION` / `FRAMEWORK_VERSION`.

## 2. Candidate artifact (`local-packed`)

Preserved at `/tmp/kilo/m19-candidate-3.4.0-head-6f09217b` (`candidate-hashes.json`,
created `2026-12-06T04:50:06.700Z`, `source: release-v3.4.0@6f09217b`).

- `release-build.mjs --force` → OK
- `release-check.mjs --release-version 3.4.0 --channel stable` → `RELEASE CHECK OK (0 warning(s))`
- `apply-publish-metadata.mjs --check` → OK
- `pack-tarballs.mjs` → 19 tarballs
- `verify-tarballs.mjs 3.4.0` → `TARBALL VERIFICATION OK — 19 tarballs @ 3.4.0`
- **Reproducibility re-check:** a fresh `pack-tarballs.mjs` run from the current
  worktree produced byte-identical tarballs (`diff -rq` shows only the extra
  `candidate-hashes.json`). The preserved candidate matches a clean repack.

Key hashes: `streetui-3.4.0.tgz` sha256 `f5f5ed0d…` / 1,619,417 B;
`streetui-core-3.4.0.tgz` sha256 `a5858a82…` / 130,969 B.

## 3. Gates run against the `6f09217b` candidate

### `local-workspace` (prior run, re-confirmed at 3.4.0)

| Gate | Result |
|---|---|
| `turbo run typecheck` | 52/52 |
| `turbo run test` | 52/52 |
| ESLint (`packages apps examples`) | clean |
| `node --test scripts/lib/*.test.mjs` | 45/45 |
| `ci-workflow-audit.mjs` | 252 assertions, OK |
| `dependency-audit.mjs` | 0 policy defects |
| `api-inventory.mjs` | 711 values / 476 types / 23 subpaths |
| `toolchain-template-audit.mjs` | PASS ×10 |
| `bundle-budget.mjs` | pass |

### `local-packed` (this session, against the preserved candidate)

All gates below were **re-run live on 2026-12-06T09:25–09:45Z** against the
preserved `6f09217b` candidate; every hash in `candidate-hashes.json` was
re-verified first (19/19 match, sha256 + sha512 + byte counts).

| Gate | Result |
|---|---|
| Candidate hash re-verification | **19/19 ALL_MATCH** (sha256 hex + sha512 base64 + bytes) |
| `consumer-smoke.mjs --tarballs <candidate>` | `CONSUMER SMOKE TEST PASSED` (ESM/CJS SSR + diagnostics, CLI create→build, dev SSR, strict NodeNext) |
| `m18-c5-packed-check.mjs <candidate>` | `C5 PACKED PROOF OK` (+12 styling/diagnostic type symbols) |
| `toolchain-external-install.mjs --tarballs <candidate>` | `EXTERNAL INSTALL VERIFICATION PASSED` — basic + SSR templates create/doctor/build |
| `toolchain-external-developer-e2e.mjs --tarballs <candidate>` | **3/3 VERIFIED** — Chromium, Firefox, WebKit each `verified=1 failed=0 blocked=0` |
| `toolchain-node-matrix.mjs --target packed --tarballs <candidate>` | **18 / 20 / 22 / 24: PASS** (`benchmarks/results/toolchain/node-matrix.json`) |
| `toolchain-managed-styles.mjs --engines chromium,firefox,webkit --mode both` | **6/6 verified** |
| `toolchain-ssr-hydration.mjs --engines chromium,firefox,webkit` | **3/3 PASS** + dev SSR regeneration |
| `toolchain-a11y-axe.mjs --engines chromium,firefox,webkit` | **3/3 verified**, 0 violations / 7 routes per engine |

## 4. Release-integrity finding — stale tracked `dist/`

`dist/` is listed in `.gitignore`, but 48 files under `packages/{cli,core,
compiler,dom,dsl,forms,renderer,router,state}/dist/` are **still tracked** from
earlier releases. At the branch head those tracked files are stale:

- `packages/cli/dist/bin.js` and `packages/cli/dist/index.js` at `HEAD` report
  `CLI_VERSION = "3.3.1"` (source and rebuilt output report `3.4.0`).
- `packages/core/dist/index.js` at `HEAD` has **no** M18 token catalog
  (`registerTokenVariables` / `restoreReferencedTokenDeclarations` absent),
  while source and rebuilt output contain it.

Impact: a clean checkout of the branch is `git status`-clean yet ships stale
build output. The release pipeline is not fooled — `release-build.mjs`,
`pack-tarballs.mjs` (mtime staleness guard), and CI's `pnpm build` before
`release-check` all rebuild — and the preserved candidate tarballs contain the
**correct** 3.4.0 output (verified). So this is a reproducibility/cleanliness
hazard, not a defect in the shipped bytes.

Recommended fix before merge (owner decision, not applied here): either
`git rm --cached` the legacy tracked `dist/` files so `dist/` is uniformly
untracked build output, or commit the rebuilt `dist/` in the release commit.
The former matches the documented `.gitignore` intent.

## 5. Blockers

### B1 — GitHub Actions billing lock (external, hard)
Every Actions job fails to start in 2–3 s with `steps: []` and the annotation
*"The job was not started because your account is locked due to a billing
issue."* Affected runs include `ci.yml` `47607747240` and
`browser-validation.yml` `47607747258`. Re-confirmed live
2026-12-06T09:30Z: latest runs on `6f09217b` still fail; all six jobs of run
`47607747240` report `completed/failure` with `steps: []`, and `gh run view
47607747240` shows the billing annotation on every job. This is the sole cause
of `mergeStateStatus: UNSTABLE`. Owner action: <https://github.com/settings/billing>.

### B2 — Publication not started (gated on B1 + owner approval)
No `npm publish --tag next`, registry reconciliation, `latest` promotion,
`v3.4.0` tag, or GitHub Release has occurred. Staged promotion is mandatory:

1. Merge PR #8.
2. Rebuild + repack from the merged `main` SHA (a commit-specific pack is required).
3. `npm publish --tag next` for all 19 packages.
4. External verification against `npm-registry` (consumer smoke, Node matrix,
   dashboard E2E, registry E2E/compat).
5. `promote-packages.mjs` / `npm dist-tag add latest`.
6. `git tag v3.4.0` + GitHub Release.

### Open follow-ups (non-blocking)
- Website root still serves raw `api/render.mjs` source instead of rendered HTML
  (`outputDirectory="."` + route resolves as a static asset; needs `rewrites` /
  function wiring). Pre-existing, not a 3.4.0 regression.
- Dashboard preview returns HTTP 302; redirect target unverified.

## 6. Verdict

The `3.4.0` candidate is **release-ready**: 19 tarballs verified, reproducible,
and green across typecheck, tests, lint, packed consumer smoke, external
install, three real browsers (dev + prod), Node 18/20/22/24, SSR hydration,
managed styles, and axe. It is **not publishable** until B1 clears and the owner
approves, and the stale tracked `dist/` finding (§4) should be resolved so the
branch records the artifacts it was verified against.
