# M19 — Release Readiness Report: `3.4.0`

**Decision: `READY WITH EXPLICIT BLOCKERS` — publication APPROVED and EXECUTED 2026-12-06**

> **Publication record (2026-12-06T10:02–10:35Z):** with owner approval, the
> staged plan in §5 was executed end-to-end:
>
> 1. PR #8 marked ready and **merged** → merge commit `0b1026861913f5c0d6c527d1f82f907efd508932` on `main`.
> 2. Fresh `release-build.mjs --force` + `release-check.mjs` (`RELEASE CHECK OK`, 0 warnings) + `apply-publish-metadata.mjs --check` + `pack-tarballs.mjs` + `verify-tarballs.mjs` from the merged SHA → 19 tarballs, **byte-identical** to the preserved candidate.
> 3. `publish-packages.mjs --tag next` → **19/19 published** (dry-run first; re-run confirmed all 19 "already published").
> 4. Registry verification: **19/19** packuments showed `3.4.0`, `next=3.4.0`, `latest=3.3.1`; `consumer-smoke.mjs --target npm --version 3.4.0` → **PASSED** (ESM/CJS/CLI/strict-TS from the live registry).
> 5. `promote-packages.mjs --version 3.4.0 --candidate <candidate> --tag latest` → reconciliation **19/19 MATCH**, **PROMOTION OK — 19 packages at latest@3.4.0**; live check: `latest: 3.4.0`.
> 6. `git tag v3.4.0` pushed; GitHub Release <https://github.com/hassanmubiru/StreetUI/releases/tag/v3.4.0> created.
>
> Follow-up status (checked 2026-12-07T11:24–11:51Z): PR #9 and PR #10 are
> merged; `main` is at `9069f43128cc4e19ab6b7a71461669de807970e2` carrying the
> tracked `dist/` cleanup and this report. Website SSR remains healthy in live
> checks. Fresh Actions runs on final `main` still fail before job steps because
> the account billing lock remains.

The `3.4.0` candidate was verified and published from preserved artifacts. All
19 packages are live on npm at `3.4.0`, promoted to `latest`, and GitHub Release
`v3.4.0` is published. CI could not run because of the external GitHub Actions
billing lock; local and registry gates are recorded below.

All evidence below is labelled by target. `local-workspace` and `local-packed`
results are **not** `github-actions` or `npm-registry` evidence.

---

## 1. Release state

| Item | Value |
|---|---|
| Release branch | `release-v3.4.0` at `6f09217b506598827d3990f95fe2e9b0d4439131` |
| Main SHA | `9069f43128cc4e19ab6b7a71461669de807970e2` (PR #10 merge commit) |
| Release merge | `0b1026861913f5c0d6c527d1f82f907efd508932`; PR #8 merged 2026-12-06T10:02:50Z |
| Follow-ups | PR #9 merged 2026-12-06T20:23:56Z (`dist/` cleanup); PR #10 merged 2026-12-07 (report refresh) |
| Release tag | `v3.4.0` pushed; GitHub Release published |
| npm registry | Sampled core, CLI, `streetui`, and `create-streetui` remain at `3.4.0`; `latest=3.4.0`, `next=3.4.0` |
| Vercel website | Live checks 2026-12-07: `/` 200 text/html, 65,513 B; `/docs` 200 text/html, 52,729 B |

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

## 4. Build output tracking cleanup

`dist/` is listed in `.gitignore`, but the release tree contained **132 tracked
build outputs across 27 `packages/`, `examples/`, and `apps/` dist directories**.
The release verification found that some tracked package output was stale (the
CLI dist said 3.3.1 and core dist lacked the M18 token catalog); the release
pipeline rebuilt the sources before packing, so the published bytes were
correct.

**Follow-up status:** PR #9 merged to `main` at
`1925dfa83c10588b55d4d9433c13407c144ca512`. The commit removes these 132 files
from Git tracking with `git rm --cached`; generated files remain locally but are
ignored. Verified after merge: zero tracked paths matching
`^(packages|examples|apps)/.*/dist/`; `git check-ignore` confirms generated files
match `.gitignore:9`. `node scripts/release-build.mjs --force` passed after the
index cleanup.

**Separate repository hygiene finding:** `main` still contains 9,611 tracked
paths under root `node_modules/` and 87 paths under `.turbo/`, both listed in
`.gitignore`. The broader commit tree count was 18,366 paths under all
`node_modules/`, including vendored benchmark dependencies used by the offline
competitor harness. Those paths were left untouched; root pnpm-store files and
Turbo logs need a separate scope/impact review before removal.

## 5. Blockers

### B1 — GitHub Actions billing lock (external, hard)
Every Actions job fails to start in 2–3 s with `steps: []` and the annotation
*"The job was not started because your account is locked due to a billing
issue."* Reconfirmed 2026-12-07T11:24–11:51Z using the public GitHub API on
final `main` (`9069f431`): CI run `47809705466` and Browser validation run
`47809705439` failed at 2026-12-07T11:24:02Z; the report-refresh branch runs
`47809674371` / `47809674373` failed the same way at 11:23:51Z. Every executed
job has zero steps, and job annotations explicitly report the billing lock
(previously verified in detail on runs `47607747240` and `47697394502`). This is
the sole cause of the current `UNSTABLE` check state. Owner action:
<https://github.com/settings/billing>.

### B2 — Publication: resolved
Owner approval was received. PR #8 was merged, all 19 packages were published
with `next`, registry-verified, promoted to `latest`, and tagged/released as
`v3.4.0`; full execution evidence is in the publication record above.

### Open follow-ups
- **CI re-run:** blocked until the GitHub account billing lock clears. Runs
  `47809705466` and `47809705439` on final `main` failed before executing jobs
  (2026-12-07T11:24Z); local and `npm-registry` gates passed, but those are not
  GitHub Actions evidence.
- **Tracked ignored paths:** root `node_modules/` has 9,611 tracked paths and
  `.turbo/` has 87. Vendored benchmark dependencies remain in use; root-store
  and Turbo-log cleanup need a separate scope/impact review.
- **Dashboard preview redirect:** previously returned HTTP 302; target remains
  unverified.

## 6. Verdict

StreetUI `3.4.0` is **published**: all 19 packages are live on npm at `latest`,
with registry tarball reconciliation and live-registry consumer smoke passing.
The candidate also passed typecheck, tests, lint, packed consumer smoke, external
install, three-browser E2E, Node 18/20/22/24, SSR hydration, managed styles, and
axe. GitHub Actions remains unverified because the account billing lock prevented
jobs from starting, most recently on final `main` (`9069f431`) at
2026-12-07T11:24Z. The tracked `dist/` cleanup is merged on `main` and verified;
website SSR routing was verified live and remains healthy.
