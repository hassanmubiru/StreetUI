# M19 Finalization — StreetUI 3.4.0 Release Readiness Plan

## Objective
Complete the remaining M19 release-readiness work and reach a defensible
release decision for StreetUI 3.4.0. Publisher/promoter/tagger cannot be
executed without explicit owner approval; CI is currently blocked by a GitHub
billing lock, so the outcome is decision-only, not a live release.

**Execution target worktree:** `/home/error51/Downloads/StreetUI/.kilo/worktrees/m19-release-3-4-0`
(branch `release-v3.4.0`). Do not operate in `neon-newspaper`.

---

## Reconciled current state (verified 2026-12-06 04:37 UTC)
- PR #8: `OPEN`, **draft**, `mergeable=MERGEABLE`, `mergeStateStatus=UNSTABLE`,
  base `main`, head `6f09217b506598827d3990f95fe2e9b0d4439131`.
- Release branch tip `6f09217b`; `origin/main=eca76c3b`; divergence `0 behind / 5 ahead`.
- Commits above main: `fcbe6f3b` (M15–M18 integration) → `fb665905` (3.4.0) →
  `e79d5dad` (Vercel deploy fix) → `698e14b1` (SSR route fix) → `6f09217b` (report).
- Worktree clean.
- GitHub Actions: every job fails in ~2–3 s. Annotation (both `ci.yml` and
  `browser-validation.yml`): **"The job was not started because your account is locked due to a billing issue."**
- Vercel: `streetjs-website` and `streetui-dashboard` both **PASS** ("Deployment has completed").
- npm dist-tags: `streetui` `latest=3.3.1`; `@streetui/cli` `latest=3.3.1`;
  `create-streetui` `latest=3.3.1`. **3.4.0 not published; no `next` tag.**

### Discrepancies to carry into the report
- Task states "last known release commit `fb665905`"; actual PR head is `6f09217b`
  (3 fix/report commits added afterward). Treat `6f09217b` as the true head.
- `M19-RELEASE-READINESS-REPORT.md` does not exist yet (only `docs/toolchain/m19-report.md`).
  Recommend creating `M19-RELEASE-READINESS-REPORT.md` at the **release worktree root**.

---

## Evidence-labeling rules (mandatory)
- `local-workspace` = typecheck/tests/lint on the release worktree.
- `local-packed` = results from locally generated tarballs (candidate).
- `npm-registry` = results against the live registry after publish.
- `github-actions` = CI-only. **Never** present local/packed results as CI evidence.
- A candidate built pre-merge is **not** proof of the merged release; re-derive after merge.

---

## Phase 1 — Re-confirm state at execution time (read-only)
Do not trust this snapshot. Re-run and record:
1. `gh pr view 8 --repo hassanmubiru/StreetUI --json state,isDraft,mergeStateStatus,mergeable,headRefOid,baseRefName,updatedAt`
2. `gh pr checks 8 --repo hassanmubiru/StreetUI`
3. `git -C <release-worktree> rev-parse HEAD origin/main origin/release-v3.4.0`
4. `git -C <release-worktree> rev-list --left-right --count origin/main...origin/release-v3.4.0`
5. `git -C <release-worktree> status --short`
6. Registry tags via `https://registry.npmjs.org/-/package/<name>/dist-tags`
   for `streetui`, `@streetui/cli`, `create-streetui`.

---

## Phase 2 — CI readiness (investigate; do not fabricate)
1. Confirm the billing-lock annotation on a current failing job:
   `gh api repos/hassanmubiru/StreetUI/check-runs/<id>/annotations`.
2. Record exact failure text, and list affected workflows: `.github/workflows/ci.yml`
   (build, checks ×4, packed-artifacts) and `.github/workflows/browser-validation.yml`
   (chromium/firefox/webkit, agent-api, agent-visual ×3, external-developer ×3).
3. Required owner action (not executable by agent): resolve billing at
   `https://github.com/settings/billing` (owner/org). Do NOT attempt to bypass.
4. If the lock is resolved: un-draft PR (owner/authorized), re-run checks, record
   `github-actions` evidence per job.
5. Preserve all existing local/packed evidence regardless of CI outcome.

**Gate:** Phase 3 merged-release evidence and all of Phase 5 require CI green + owner approval.

---

## Phase 3 — Release candidate integrity (fresh; label `local-packed`, pre-merge)
Source = PR head `6f09217b`. These are build/pack (mutating) steps → run in an
implementation-capable agent.
1. Confirm source SHA and that M19 changes are included:
   `git -C <release-worktree> diff --stat eca76c3b..6f09217b`.
2. Confirm version `3.4.0` across root + 19 packages:
   `node -e` scan of `packages/*/package.json`, `packages/streetui/src/version.ts`,
   `packages/cli/src/index.ts`.
3. Clean build from checkout:
   `node scripts/release-build.mjs --release-version 3.4.0 --channel stable`
   `node scripts/release-check.mjs --release-version 3.4.0 --channel stable`
   `node scripts/apply-publish-metadata.mjs --check`
4. Fresh tarballs into a new dir:
   `node scripts/pack-tarballs.mjs --release-version 3.4.0 --channel stable`
   (outputs `./3.4.0/`); move/copy to a preserved candidate dir, e.g.
   `/tmp/kilo/m19-candidate-3.4.0-head-6f09217b`.
5. Verify tarballs: `node scripts/verify-tarballs.mjs` (confirm exact flags first
   with `head scripts/verify-tarballs.mjs`); expect 19/19 @ 3.4.0.
6. SHA-512/SRI: compute and save `candidate-hashes.json` (SHA-256 + SHA-512 for all 19).
   Compare to `/tmp/kilo/m19-candidate-3.4.0-precommit-fcbe6f3b` only as a sanity
   signal; document any delta (previously: `streetui` `.d.ts` comment-only diff,
   runtime bundles identical).
7. Packed consumer + NodeNext: `node scripts/consumer-smoke.mjs --target packed --version 3.4.0`.
8. Packed SSR/types: `node scripts/m18-c5-packed-check.mjs <candidate-dir>`.
9. External install: `node scripts/toolchain-external-install.mjs --tarballs <candidate-dir>`.
10. Preserve machine-readable reports under `benchmarks/results/toolchain/m19/` and the candidate hash file.

**After merge to main:** repeat Phase 3 from the merged SHA; that run — not this
pre-merge run — is the merged-release proof.

---

## Phase 4 — External compatibility (exact candidate tarballs)
Run with `<candidate-dir>` from Phase 3; honest `BLOCKED` when prerequisites (Node
versions, Playwright engines) are unavailable:
- ESM / CJS / declarations / CLI scaffold / SSR / prod build → covered by
  `consumer-smoke --target packed` and `toolchain-external-install --tarballs`.
- Styling / forms / routing / hydration / prod builds in real browsers →
  `node scripts/toolchain-external-developer-e2e.mjs --tarballs <candidate-dir>`
  (Chromium/Firefox/WebKit).
- SSR/hydration: `node scripts/toolchain-ssr-hydration.mjs --engines chromium,firefox,webkit`.
- Managed styles: `node scripts/toolchain-managed-styles.mjs --engines chromium,firefox,webkit --mode both`.
- A11y: `node scripts/toolchain-a11y-axe.mjs --engines chromium,firefox,webkit`.
- Node matrix: `node scripts/toolchain-node-matrix.mjs --target packed --tarballs <candidate-dir> --versions 18,20,22,24`.

Record each as VERIFIED / BLOCKED with requested vs actual engine/mode per harness rules.

---

## Phase 5 — Publication plan (PREPARE ONLY — requires explicit owner approval)
Do not execute publish/promote/tag/merge on a local pass. `--dry-run` is allowed.
Preconditions: billing resolved, CI green on head, PR merged, merged-SHA candidate re-built.
1. Publish under `next`:
   `node scripts/publish-packages.mjs --dry-run --tag next` then `--tag next` (owner-approved).
2. Registry reconciliation: `node scripts/reconcile-registry.mjs --version 3.4.0 --candidate <candidate-dir>` → expect 19/19 MATCH.
3. npm-installed consumer: `node scripts/consumer-smoke.mjs --target npm --version 3.4.0`.
4. Integrity: confirm published `dist.integrity` equals candidate SHA-512 for all 19.
5. Promotion to latest: `node scripts/promote-packages.mjs --version 3.4.0 --candidate <candidate-dir> --dry-run`, then `--tag latest` (owner-approved).
6. Tag: `git tag v3.4.0 <merged-sha>`; `git push origin v3.4.0`.
7. GitHub Release: `gh release create v3.4.0 ...` from CHANGELOG `## 3.4.0`.

---

## Phase 6 — Write the final report
Create `M19-RELEASE-READINESS-REPORT.md` at the release worktree root, with:
merged commit (or "none — unmerged"), PR head `6f09217b` and merge status,
CI evidence (billing-lock annotation verbatim, affected workflows), package
integrity (19/19, SRI, candidate-hashes), registry verification (or "not
published; 3.3.1 latest"), external consumer results (per engine/node, VERIFIED/BLOCKED),
outstanding blockers, and the release decision.

**Recommended decision: `READY WITH EXPLICIT BLOCKERS`.**
Rationale: candidate/validation is strong and code is release-shaped; the blockers
are external/non-code — GitHub billing lock (blocks CI + merge) and pending
explicit owner approval for publish/promote/tag. Not `READY FOR RELEASE` because CI
has never run and 3.4.0 is unpublished; not `NOT READY` because no candidate defect remains.

---

## Risks / edge cases
- Un-drafting/merging and publishing are owner-gated; an agent must stop there.
- Do not reuse the pre-merge candidate as merged-release proof; re-run post-merge.
- Packed browser/Node harnesses may be `BLOCKED` without Playwright/Node 18–24; record honestly, never fabricate.
- If billing lock persists, M19 stops at candidate-ready/blocked; it is **not** a completed release.

## Definition of done
- Phase 1–2 facts recorded with timestamps and exact CI annotation.
- Fresh `local-packed` candidate from `6f09217b` with 19/19 verified + SRI + consumer/NodeNext + external install.
- External compatibility recorded per engine/version as VERIFIED or BLOCKED.
- `M19-RELEASE-READINESS-REPORT.md` written with decision `READY WITH EXPLICIT BLOCKERS` and the precise owner actions.
- No unrelated framework features introduced.

## Open decision (recommendation applied)
- Report path: create `M19-RELEASE-READINESS-REPORT.md` at the **release worktree root**
  (task names this file; it does not exist; `docs/toolchain/m19-report.md` remains as the detailed log).
