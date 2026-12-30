# M31.3 — Final Review and Completion Plan (review-corrected)

**Goal:** finish the review-corrected M31.3 validation of all 206 Skill examples without rewriting history or weakening type checking.

## Verified state (read-only inspection, 2026-12-30)

- Branch `m31-3-contextual-example-validation`, local HEAD `a2247976`; working tree clean. Baseline `67c607fd`; preserved commit `a66fe679` remains reachable.
- `a66fe679` is the original M31.3 deliverable: 411-line harness, schema v1 evidence, and the `COMPLETE` report (27 pass, 1 expected failure, 160 unexpected failures, 18 skipped).
- Current harness `scripts/ai-skills-examples.mjs` is the 656-line v2 rewrite; current evidence is schema v2 with summary:
  - Status: `{fail:152, pass:32, skipped:21, expected-failure:1}`
  - Classification: `{UNRESOLVED:84, SUCCESS:32, HARNESS_CONTEXT_DEFECT:38, REFERENCE_ONLY:21, INTENTIONAL_FAILURE:1, ENVIRONMENT_LIMITATION:8, DOCUMENTATION_DEFECT:14, CLASSIFICATION_DEFECT:7, MISSING_DEPENDENCY:1}`
  - Kind: `{contextual:114, signature:21, demonstration:1, multi-file:19, standalone:51}`
- Controls are currently **24/27**, not complete. Exact failures from `/tmp/test-output.json`:
  - `pos-vitest`: `TS2307 Cannot find module 'vitest'`
  - `pos-multifile-server`: `TS2307 Cannot find module './app'`
  - `pos-multifile-client`: `TS2307 Cannot find module './app'`
- `docs/reports/m31-3-contextual-example-validation.md` is stale/contradictory: it still says `Status: COMPLETE`, 27/1/160/18, 18 controls, and old multi-file/Vitest limitations.
- Current evidence records `baselineCommit: 1592acb2`, not the current commit, because it was generated before later commits.
- M31.1 provenance: report `docs/reports/m31-1-dsl-api-misuse-audit.md` exists only in commit `d8dabfd9`; it is absent from the current tree and `docs/reports/`. Remote branch `origin/m31-1-dsl-api-misuse-audit` is at `f1b1aeaf`. The fixture `scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs` is in the current tree, but its history includes `f6ea0a3c`; compare its bytes against both `d8dabfd9` and `f1b1aeaf`.
- M31.2 provenance: no local/remote branch, commit, or evidence file found (`git log --all --grep=m31-2` is empty). The supplied M31.2 report/110-of-110 claim is not present in the repository and cannot be reconciled from local evidence.
- Current `scripts/ai-skills-examples.mjs` has three concrete implementation gaps:
  1. `TS_PATHS` maps only `vitest/globals`, not bare `vitest`; controls and examples cannot resolve `import ... from 'vitest'`.
  2. Control compilation uses single-file `compileOneControl`, so `./app` multi-file controls cannot resolve.
  3. `compileMultiFileEnv` creates `app.ts` + `entry.ts`, not a real `server.ts`/`client.ts` pair with separate server/client tsconfigs.
- Previously observed checks (must be rerun and recorded fresh): `node scripts/docs-verify.mjs` exited 1 with 3 findings; `node --test scripts/ai-eval/*.test.mjs` reported 29/29; `misuse-repro.test.mjs` is an 11-test fixture requiring built package dists. Do not copy these numbers into the final report without a fresh run.

## Implementation steps

1. **Freeze provenance and preservation rules**
   - Do not amend, rebase, squash, or reset `a66fe679` or any existing commit. Append new commits only.
   - Keep the Skills, framework source, scorer (`m22-1`/`m22-2`), and frozen eval tasks unchanged. Do not add `any`, `@ts-ignore`, `@ts-nocheck`, permissive ambient declarations, or edit examples to pass.
   - Record exact `git rev-parse HEAD`, `git status`, branch layout, and remote refs in the report. For M31.1, compare the current fixture with `d8dabfd9` and `f1b1aeaf` using `git show <rev>:path` and state whether the report is integrated or only recoverable from history. For M31.2, state the exact absence commands and that the claimed 110/110 cannot be verified; if a supplied M31.2 artifact is located, hash it and compare per-example counts.

2. **Fix the real-dependency compile environment**
   - Inspect `node_modules/vitest/package.json` and map bare `vitest` (and any required subpath) to the real installed declaration path; keep `vitest/globals` mapped to the real `globals.d.ts`. Do not create a fake vitest declaration.
   - Ensure the temp tsconfig resolves the real `@types/node` only from the installed workspace when a test genuinely needs it; if it is not available as a real dependency for that context, record `ENVIRONMENT_LIMITATION`, do not invent types.
   - Verify with a tiny real control that `import { test, expect } from 'vitest'` and globals compile with the same configuration used for examples.

3. **Correct controls and preserve all original 18**
   - Retain the original 18 control IDs/codes from `a66fe679` (9 negative, 9 positive) and keep the additional controls already present (resource ensure, flat theme, history shape, store property, internal import, undefined SSR, vitest, multi-file server/client).
   - Fix `pos-vitest` through the real vitest mapping; fix the two multi-file controls by compiling them in the generator’s `app.ts` + server/client environment, not single-file mode.
   - Add explicit controls (and record exact expected/actual/diagnostics for every one) for:
     - multi-file `./app` resolution and a negative unresolvable/missing-export case;
     - server/client tsconfig separation (a client-only declaration must fail in server config or vice versa, using real compiler libs);
     - real `vitest`/`vitest/globals` testing imports;
     - contextual fixture declarations (positive real typed binding; negative nonexistent builder/API);
     - intentional-failure classification of a WRONG/CORRECT demonstration pair, and that a normal documentation defect is not mislabeled `INTENTIONAL_FAILURE`;
     - invalid StreetUI API detection (existing negatives plus, if needed, a wrong `createThemeTokens`/resource shape).
   - Make controls run through the same compile path as examples, not a divergent shortcut.

4. **Complete multi-file validation**
   - Audit all current and candidate multi-file blocks against source; correct over/under-classification (`CLASSIFICATION_DEFECT` where the kind was wrong).
   - For genuine multi-file examples, generate a shared `app.ts` exporting a real compiled application, plus `server.ts` and `client.ts` entries. Provide separate `tsconfig.server.json` and `tsconfig.client.json` sharing `app.ts` but with explicit `lib`/`types` boundaries: server without browser DOM, client with DOM; include real node types only in server config where genuinely required.
   - Validate imports, shared types/exports, SSR rendering (`streetui/server`), and client hydration/adoption (`streetui`/testing as applicable) in the appropriate environment. Record which files and configs were used, and whether each side passed or produced a documented environment limitation.

5. **Resolve all 206 examples individually**
   - Review each `ex-0000`..`ex-0205` record against its source file/line and complete diagnostics, including the 84 `UNRESOLVED`. Use exact diagnostic codes/messages and the shipped declarations in `packages/streetui/dist/*.d.ts`; do not use broad string-presence rules that swallow unrelated errors.
   - Explicitly audit the special areas: signal `.map()`/`derived()`, resource callability/`refetch()`/state, theme-token shape, event-handler and DSL-builder signatures, store access, SSR/hydration signatures, missing imports, and Vitest globals.
   - Assign exactly one allowed final classification per example:
     `SUCCESS`/`PASS`, `DOCUMENTATION_DEFECT`, `HARNESS_CONTEXT_DEFECT`, `CLASSIFICATION_DEFECT`, `MISSING_DEPENDENCY`, `ENVIRONMENT_LIMITATION`, `INTENTIONAL_FAILURE`, `REFERENCE_ONLY`, `UNRESOLVED`.
     Never emit `UNEXPECTED` or `PENDING_AUDIT`.
   - Classification policy:
     - `SUCCESS`: compiles in the correct, real-dependency environment.
     - `DOCUMENTATION_DEFECT`: after the correct context/environment, the snippet still uses an API/import/shape/signature absent from the shipped declarations; cite the declaration evidence.
     - `HARNESS_CONTEXT_DEFECT`: failures caused solely by missing/incorrect fixture context that cannot legitimately be supplied (or remains after correction); if the corrected fixture makes it compile, record the corrected outcome as `SUCCESS` and keep the prior cause separately.
     - `CLASSIFICATION_DEFECT`: a block was validated in the wrong kind/context (for example a signature or SSR fragment treated as standalone); correct the kind/context and re-evaluate in the proper environment.
     - `REFERENCE_ONLY`: non-executable signature/interface/import-only reference blocks.
     - `MISSING_DEPENDENCY`: a real required dependency is genuinely unavailable; name it and the attempted resolution.
     - `ENVIRONMENT_LIMITATION`: a real external/browser/runtime constraint prevents compile validation; state the constraint.
     - `INTENTIONAL_FAILURE`: the WRONG half of a teaching pair; the CORRECT half is validated normally.
     - `UNRESOLVED`: only if a genuine blocker remains; list the exact reason. Target zero.
   - Preserve source file, real line/fence number (document `lineStart` convention), stable ID, code hash, full diagnostic text/codes, and a specific explanation for every record.

6. **Regenerate review-corrected evidence**
   - Keep `a66fe679` as the preserved original. Write the new evidence with an explicit review-corrected schema/version and top-level metadata: original commit, current source commit/working-tree state, authority declarations, real dependency paths, environment versions (Node/TypeScript/Vitest), and `reviewCorrected: true`.
   - Include summary counts by status, kind, and all 9 classifications; controls with expected/actual/ok/reason/full diagnostics; per-example records; multi-file fixture/config details; and a deterministic results digest (verify two consecutive runs have the same digest, excluding the timestamp).
   - Confirm `ex-0000` through `ex-0205` each appear exactly once and totals reconcile to 206.
   - Use clearly labeled review-corrected artifact names or a clearly labeled revision header; do not erase the original evidence/report from history.

7. **Rewrite the report as a review-corrected revision**
   - Replace the stale `COMPLETE` status with **`PARTIAL`** unless every requirement is genuinely complete; use **`BLOCKED`** only if a material item cannot be completed. Explain why M31.2 cannot be verified and why the report remains PARTIAL (at minimum: M31.2 absent/unverified, compile-only scope, M31.4 not started, any residual limitations).
   - Include exact current counts, the 9-way classification totals, control results, every changed/corrected record, and the provenance comparisons above. Explicitly separate documentation defects from harness/classification defects and environment limitations.
   - Reconcile the supplied M31.2 “110/110” claim against M31.3 “29/29” with exact commands, files, counts, and branch differences. State that the M31.2 report/evidence is absent from the repository and that the claim is unverified rather than claiming reconciliation.
   - Record fresh results and full output locations for:
     - `node scripts/ai-skills-examples.mjs --out <review-corrected evidence>`
     - `node --test scripts/ai-eval/*.test.mjs`
     - `node --test scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs`
     - `node scripts/docs-verify.mjs` (exit code plus every finding)
     - baseline comparison at `67c607fd` in a temporary detached worktree if feasible; if not, state the exact limitation and compare source diffs.
   - Note that no M31.4 work was started.

8. **Final verification gates**
   - 206/206 records have exactly one allowed classification, no `UNEXPECTED`/`PENDING_AUDIT`, and no unexplained `UNRESOLVED`.
   - All controls pass (including original 18 preserved); report exact IDs and count.
   - Real multi-file server/client compilation is complete for every genuine multi-file example, or each exception is individually justified.
   - Vitest examples are validated with real installed Vitest declarations; no fabricated globals.
   - No Skill/framework/scorer/frozen-task edits, no permissive type escapes, no history rewrite.
   - Report status is accurate (`PARTIAL`/`BLOCKED`, never `COMPLETE` unless all items truly close), and its numbers match regenerated evidence exactly.
   - Previous `a66fe679` artifacts and current pre-change work remain recoverable via git history.
