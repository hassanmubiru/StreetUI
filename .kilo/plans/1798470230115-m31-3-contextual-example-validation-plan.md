# M31.3 — Final Acceptance Corrections Plan

**Goal:** finish the M31.3 review-corrected acceptance work on `m31-3-contextual-example-validation` with accurate evidence, report prose, provenance, and validation, without editing framework/Skill/scorer code or rewriting history.

## Current verified state

- Clean worktree on `m31-3-contextual-example-validation`; local HEAD `cf607801`; baseline `67c607fd`; preserved original deliverable `a66fe679` remains reachable.
- Current evidence `docs/ai-evidence/m31-3-skills-examples.json` is schema `streetui-ai-examples-validate/v2`, `reviewCorrected: true`, `reviewRevision: 3`, digest `bd73a667cd4ad7e12a96057adfbf68a0300487ce1aa43d87129ebc2a19999932`.
- Evidence summary is internally consistent at 206 results:
  - status: `pass 39`, `fail 137`, `skipped 29`, `expected-failure 1`;
  - classification: `SUCCESS 39`, `DOCUMENTATION_DEFECT 42`, `HARNESS_CONTEXT_DEFECT 74`, `CLASSIFICATION_DEFECT 13`, `MISSING_DEPENDENCY 1`, `ENVIRONMENT_LIMITATION 7`, `INTENTIONAL_FAILURE 1`, `REFERENCE_ONLY 29`, `UNRESOLVED 0`;
  - kind: `contextual 106`, `signature 29`, `demonstration 1`, `multi-file 19`, `standalone 51`.
- Controls are **31/31 passing**: 17 negative + 12 positive + 2 meta.
  - Negative: `neg-signal-map`, `neg-resource-reload`, `neg-resource-callable`, `neg-resource-ensure`, `neg-dsl-builder`, `neg-theme-accessor`, `neg-theme-flat-def`, `neg-router-method`, `neg-router-history-shape`, `neg-form-state`, `neg-store-prop`, `neg-ssr-signature`, `neg-missing-import`, `neg-internal-import`, `neg-ssr-undefined-app`, `neg-multifile-missing-export`, `neg-server-config-client-only`.
  - Positive: `pos-signal`, `pos-derived`, `pos-resource`, `pos-form`, `pos-router`, `pos-dsl`, `pos-ssr`, `pos-theme`, `pos-testing`, `pos-vitest`, `pos-multifile-server`, `pos-multifile-client`.
  - Meta: `meta-intentional-failure-pair`, `meta-normal-defect-not-intentional`.
- `scripts/ai-skills-examples.mjs` defines exactly those 31 controls (`NEGATIVE_FIXTURES` at line 419, `POSITIVE_FIXTURES` at 439, `META_CONTROLS` at 456; control execution at 476–507) and produces the 206-record summary above.
- Report `docs/reports/m31-3-contextual-example-validation.md` is stale/contradictory: `Status: COMPLETE`; old 27/1/160/18 counts; old 18-control prose that lists only 16 negatives, claims 9 positives and 4 meta controls while only 2 exist; stale `sourceCommit: 09a141b2...`.
- Evidence currently records `sourceCommit: 2d468b91...` and `workingTreeClean: false`; final regeneration must make provenance truthful.
- M31.2 has no local or remote branch, commit, report, or evidence file in the visible repository. The supplied M31.2 claim cannot be verified from repo artifacts; do not invent its correction list. Final status must therefore be `PARTIAL` unless a verifiable M31.2 artifact is supplied and checked.
- F1 provenance is now resolved: M29 commit `bf8cdeac` (which adds the bare-function guard in `packages/dsl/src/builders.ts`) is **not an ancestor of the M31.3 branch**—`git branch -a --contains bf8cdeac` lists only `origin/m29-ai-development-quality`, `origin/m30-evidence-integrity`, and `origin/m31-1-dsl-api-misuse-audit`. M31.3 is based on the pre-M29 baseline, so `builders.ts` correctly lacks the guard. F1 is a fixture/branch-lineage mismatch (fixture expects post-M29 behavior on a pre-M29 branch), not a framework regression and not an M31.3 defect. Do not change the fixture or framework.
- `node scripts/docs-verify.mjs` currently exits 1 with three known findings (broken internal markdown links, missing `dist-tarballs/api-inventory.json`, blocked dashboard example typecheck/build). Baseline `67c607fd` comparison has not been run and must be attempted in an isolated worktree.

## Ordered implementation steps

1. **Preflight and preservation**
   - Confirm branch, HEAD, and clean status; record `git diff --name-only 67c607fd..HEAD` and note that prior verification commits modified tracked `.turbo/turbo-build.log` files. Do not amend/rebase/reset `a66fe679` or any existing commit.
   - Make no changes under `.kilo/skills`, `packages/*/src`, scorers (`m22-1`/`m22-2`), frozen eval tasks, or the M31.1 fixture. Do not add `any`, `@ts-ignore`, `@ts-nocheck`, permissive ambient declarations, or fake globals.
   - Stage only intended M31.3 harness/evidence/report/plan files in later commits; do not stage new build logs.

2. **Baseline `docs-verify` comparison**
   - Create a temporary detached worktree at `67c607fd` outside the working branch (e.g. `/tmp/streetui-m31-3-baseline`) with access to the same installed dependencies; run `node scripts/docs-verify.mjs` there and capture exit code plus `benchmarks/results/docs/docs-verify.json`.
   - Remove the temporary worktree afterward. If dependency installation/symlinking is impossible, record that exact limitation and compare the script and relevant docs/examples between `67c607fd` and HEAD instead.
   - Run `node scripts/docs-verify.mjs` fresh on the working branch and capture all findings. Classify each finding as pre-existing (present at baseline) or branch-introduced. Fix only branch-introduced documentation issues in M31.3 artifacts; do not scope-creep into unrelated docs/examples.

3. **M31.2 provenance treatment**
   - Re-run and record the exact absence checks (`git log --all --grep=m31-2`, branch/tag search, `docs/ai-evidence/m31-2-*`, reports). Record the M31.2 claim verbatim from the acceptance brief if available; otherwise state only that the supplied claim is absent and unverifiable.
   - State explicitly that no M31.2 corrections were applied or inferred, and that reconciliation is impossible without the artifact. Keep final status `PARTIAL` unless the artifact is actually supplied and verified.

4. **M31.3 artifact corrections**
   - Keep harness logic/control coverage as validated; edit only if defects are found (do not remove controls, weaken fixtures, or change example classification policy silently).
   - Regenerate evidence from the corrected tree. Ensure evidence records accurate `sourceCommit`, `workingTreeClean`, `resultsDigest`, schema/review metadata, 206 results, and 31 control results. If metadata/report revision changes, bump `reviewRevision` consistently in evidence and report (do not alter historical `a66fe679` content).
   - Run the harness twice consecutively and verify identical `resultsDigest`, results, and controls. Confirm IDs `ex-0000`…`ex-0205` each appear once; all summary totals reconcile; `UNRESOLVED` remains 0; no `UNEXPECTED`/`PENDING_AUDIT`; all 31 controls `ok: true`.
   - Prefer this provenance-safe sequence: run twice to a temp output for determinism; commit non-evidence corrections; rerun to write `docs/ai-evidence/m31-3-skills-examples.json` from a clean tree so evidence truthfully records clean status and the source commit; then commit the evidence and final report.

5. **Rewrite the report accurately**
   - Set status to `PARTIAL` (with exact reasons: M31.2 absent/unverified; compile-only scope; docs-verify baseline findings if unresolved; M31.4 not started). Use `BLOCKED` only for a genuine unresolvable blocker.
   - Replace stale counts with the verified 206-record summary and 9-way classification table above; fix `sourceCommit`/provenance fields to match regenerated evidence.
   - Replace the controls section with the exact **17 negative + 12 positive + 2 meta = 31/31** inventory and correct IDs; remove the false “original 18 / 9 positives / 4 meta” prose.
   - Correct the F1/M31.1 section to state the branch-lineage explanation above: fixture authored for post-M29 behavior on a pre-M29 branch; fresh run 10/11; no framework/fixture change made. Record exact fresh test results.
   - Update the commands/results table with fresh outputs for harness, `node --test scripts/ai-eval/*.test.mjs`, `node --test scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs`, current `docs-verify`, and the baseline comparison result.
   - Document limitations honestly: compile-time validation only; M31.2 unavailable; 7 `ENVIRONMENT_LIMITATION` and 1 `MISSING_DEPENDENCY` remain counted, not passes; docs-verify findings with pre-existing/branch-introduced status; no M31.4 started; no Skill/framework/scorer/frozen-task edits.
   - Ensure report contains no broken markdown links introduced by this revision.

6. **Final validation and commit**
   - Verify `git diff` against baseline includes only allowed M31.3 artifacts (plus note pre-existing tracked turbo-log noise); confirm Skills/framework/scorer/frozen tasks unchanged.
   - Commit in append-only history. Do not amend existing commits. Capture final HEAD SHA and report it in the handoff.
   - Handoff must include: final status, final commit SHA, evidence `sourceCommit`/`workingTreeClean`/`resultsDigest`, control total `31/31`, `UNRESOLVED 0`, M31.2 limitation, F1 lineage explanation, docs-verify baseline outcome, and test results.

## Acceptance gates

- 206/206 records classified with exactly one allowed category; `UNRESOLVED = 0`; total `206`.
- All 31 controls pass and are accurately described in report.
- Evidence metadata/digest/results are reproducible and consistent with report.
- F1 remains an unchanged fixture; explanation matches actual Git ancestry.
- M31.2 is not fabricated; status is honest (`PARTIAL` unless verifiable artifact appears).
- No framework/Skill/scorer/frozen-task edits, TS weakening, or history rewrite.
- Baseline and current `docs-verify` findings are documented with pre-existing/branch-introduced separation.
- No M31.4 work started.

## Open item to resolve before closing M31.2

Provide the M31.2 artifact (branch/commit/report/evidence or exact supplied correction list) if available; otherwise proceed with M31.2 recorded as absent/unverified and final status `PARTIAL`.
