# M31.3 — Contextual Example Validation (Review Revision 4)

**Milestone:** M31.3 (validation-infrastructure only; no framework/Skill API changes)  
**Branch:** `m31-3-contextual-example-validation`  
**Status:** PARTIAL

---

## 1. Provenance and status

- **Baseline commit:** `67c607fd22fe173c36eecce6c028089c8b5319bf` (`fix(eval): replay offline-rescored recordings with stored scores (#21)`).
- **Preserved original M31.3 deliverable:** `a66fe679d17ff7ad26392d11dbfff578e0c7203d` (original harness, schema v1 evidence, original report). It remains reachable in Git history and was not rewritten.
- **Source commit at evidence generation:** `27ffaaddd3614fa6629fb7f22c48f13eb273dae4`; `workingTreeClean: true` (evidence was regenerated from the clean tree after the review-revision-4 harness change).
- **Review revision:** `reviewRevision: 4` in `docs/ai-evidence/m31-3-skills-examples.json`; `resultsDigest: bd73a667cd4ad7e12a96057adfbf68a0300487ce1aa43d87129ebc2a19999932`, confirmed identical across consecutive harness runs.
- **Why PARTIAL:** M31.2 has no recoverable repository artifact, so its claimed corrections cannot be verified or reconciled; validation remains compile-time only. The three pre-existing `docs-verify` findings are documented below; M31.4 was not started.

## 2. M31.1 and M31.2 provenance

### M31.1
- `docs/reports/m31-1-dsl-api-misuse-audit.md` exists in commit `d8dabfd9` and on `origin/m31-1-dsl-api-misuse-audit` (`f1b1aeaf`), but is absent from the current working tree.
- `scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs` is present in the current tree (tracked via `f6ea0a3c`) and was preserved unchanged.
- Fresh `node --test scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs`: **10/11 pass**; only `F1 bare-thunk text throws the M29 function-value error at builder time` fails with `AssertionError: expected a throw, got null` at `misuse-repro.test.mjs:43`.
- **F1 root cause:** M29 commit `bf8cdeac5a0905fdd24038f8e92d910576e57a8a` added the bare-function guard in `packages/dsl/src/builders.ts` (`bindValue`), but `bf8cdeac` is not an ancestor of this M31.3 branch (`git branch -a --contains bf8cdeac` lists only `origin/m29-ai-development-quality`, `origin/m30-evidence-integrity`, and `origin/m31-1-dsl-api-misuse-audit`). M31.3 is based on pre-M29 `67c607fd`, so current `builders.ts` correctly lacks the guard. F1 is a fixture/branch-lineage mismatch, not an M31.3 framework regression. The fixture and framework were not modified.

### M31.2
- No local or remote `m31-2` branch, commit, tag, report, or evidence file was found (`git log --all --oneline --grep=m31-2`, `git branch -a --list '*m31-2*'`, `git tag -l '*m31-2*'` all empty; no `docs/**/*m31-2*` file).
- The supplied M31.2 claims therefore **cannot be verified or reconciled** from this repository. No M31.2 corrections were applied or inferred. Final status remains `PARTIAL` unless a verifiable M31.2 artifact is supplied.

## 3. Skills and examples — verified counts

- **27 Markdown files:** 9 `SKILL.md` + 18 reference documents.
- **206 TypeScript fenced examples** (`ex-0000` … `ex-0205`), each with exactly one final classification from the allowed nine-category set.
- **Kind totals:** `contextual: 106`, `standalone: 51`, `signature: 29`, `multi-file: 19`, `demonstration: 1`.
- **Compile/run status:** `pass: 39`, `fail: 137`, `skipped: 29`, `expected-failure: 1`.

### Classification totals

| Classification | Count |
|---|---:|
| `SUCCESS` | 39 |
| `DOCUMENTATION_DEFECT` | 42 |
| `HARNESS_CONTEXT_DEFECT` | 74 |
| `CLASSIFICATION_DEFECT` | 13 |
| `MISSING_DEPENDENCY` | 1 |
| `ENVIRONMENT_LIMITATION` | 7 |
| `INTENTIONAL_FAILURE` | 1 |
| `REFERENCE_ONLY` | 29 |
| `UNRESOLVED` | 0 |
| **Total** | **206** |

No record uses `UNEXPECTED` or `PENDING_AUDIT`, and no `UNRESOLVED` remains.

## 4. Harness corrections retained in this revision

`scripts/ai-skills-examples.mjs`:

1. **Resolve real Vitest declarations:** `TS_PATHS` maps bare `vitest` → `node_modules/vitest/dist/index.d.ts` and `vitest/globals` → `node_modules/vitest/globals.d.ts`. No vitest shim is fabricated.
2. **Compile multi-file examples in real server/client environments:** a shared `app.ts` exports a real compiled application; `tsconfig.server.json` omits DOM and uses the installed real `@types/node` when present; `tsconfig.client.json` includes browser DOM. Each multi-file example is compiled against the environment matching its kind.
3. **Use the same multi-file path for controls:** `pos-multifile-server`, `pos-multifile-client` compile through the real paths rather than a single-file shortcut.
4. **Remove fixture collisions:** snippets that declare their own `app`, `router`, `form`, or `container` do not receive duplicate harness prologue declarations. The form fixture's `ContactForm` shape matches the Skill's `{ name, email, message }` model with optional `username`.
5. **Improve context imports:** form, testing, and component contexts import the real public types/helpers they legitimately need.
6. **Recognize reference/signature blocks:** DSL signature blocks and generic interfaces are classified `REFERENCE_ONLY` instead of being compiled as executable code.
7. **Negative controls:** `neg-multifile-missing-export` and `neg-server-config-client-only` test missing-export resolution and server-config rejection of browser-only types.
8. **Meta controls:** verify intentional-failure pair classification and that normal defects are not mislabeled `INTENTIONAL_FAILURE`.

## 5. Controls

**31/31 controls correct** (`pass: 31`, `fail: 0`):

- **17 negative controls (must `fail`):** `neg-signal-map`, `neg-resource-reload`, `neg-resource-callable`, `neg-resource-ensure`, `neg-dsl-builder`, `neg-theme-accessor`, `neg-theme-flat-def`, `neg-router-method`, `neg-router-history-shape`, `neg-form-state`, `neg-store-prop`, `neg-ssr-signature`, `neg-missing-import`, `neg-internal-import`, `neg-ssr-undefined-app`, `neg-multifile-missing-export`, `neg-server-config-client-only`.
- **12 positive controls (must `pass`):** `pos-signal`, `pos-derived`, `pos-resource`, `pos-form`, `pos-router`, `pos-dsl`, `pos-ssr`, `pos-theme`, `pos-testing`, `pos-vitest`, `pos-multifile-server`, `pos-multifile-client`.
- **2 meta controls:** `meta-intentional-failure-pair`, `meta-normal-defect-not-intentional`.

Control details are listed under `controls.results` in the evidence JSON, with exact expected/actual outcomes and diagnostics for each.

## 6. Fresh verification results

| Command | Result |
|---|---|
| `node scripts/ai-skills-examples.mjs --out docs/ai-evidence/m31-3-skills-examples.json` | **exit 0** — 206 examples; §3 summary; controls **31/31**; digest `bd73a667cd4ad7e12a96057adfbf68a0300487ce1aa43d87129ebc2a19999932` |
| `node --test scripts/ai-eval/*.test.mjs` | **28/29 pass** — `harness.test.mjs:128 compare mode produces per-agent summaries in simulation` timed out after 10000ms (`-2 !== 0`); it reproduced when run isolated. This is an existing harness simulation timeout, unrelated to M31.3 artifacts. |
| `node --test scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs` | **10/11 pass** — `F1` expected pre-M29 guard on a pre-M29 branch; see §2 |
| `node scripts/docs-verify.mjs` | **exit 1** — 3 pre-existing findings: (1) internal markdown links (180 local links checked; broken link `docs/api-v1.0.md -> ../dist-tarballs/api-inventory.json`); (2) public API symbols (`dist-tarballs/api-inventory.json` missing); (3) `streetui-dashboard` example typecheck/build **BLOCKED** by missing `@types/node`. All other handbook/API/example checks passed. |
| Baseline `node scripts/docs-verify.mjs` at `67c607fd` in detached worktree `/tmp/streetui-m31-3-baseline` | **exit 1 — same 3 findings** after syncing built package `dist` and example symlinks into the worktree (initial run without built dist produced 9 findings because package `dist` is not tracked; not a baseline code difference). |
| Determinism check | Two consecutive runs produced identical `resultsDigest`, `results`, and `controls`. |

## 7. Documented limitations and scope boundaries

1. **Compile-time validation only** — the harness does not execute examples at runtime.
2. **M31.2 is absent/unverified** — the claimed corrections and any quantitative M31.2 result are not in this repository; final status is `PARTIAL`.
3. **M31.1 fixture** — 10/11 tests pass; F1 is a branch-lineage mismatch explained in §2; the fixture and framework are preserved unchanged.
4. **`ENVIRONMENT_LIMITATION` (7)** and **`MISSING_DEPENDENCY` (1)** remain explicitly recorded in the evidence; they are not counted as passes.
5. **`docs-verify` findings are pre-existing** — they reproduce at baseline `67c607fd`; they are recorded, not hidden or fixed by this milestone.
6. **One ai-eval test intermittently/times out** — `compare mode produces per-agent summaries in simulation` exceeds the existing 10000ms timeout in this environment; unchanged by M31.3.
7. **No M31.4 work was started.** No Skill content, framework source, `m22-1`/`m22-2` scorer, frozen eval task, or history was rewritten.
8. Original `a66fe679` artifacts remain preserved in Git history; this revision adds new evidence/report content rather than altering prior commits.

## 8. Artifacts

- `scripts/ai-skills-examples.mjs` — review-corrected harness (31 controls, real Vitest paths, multi-file server/client compilation, meta-control checks), review revision 4.
- `docs/ai-evidence/m31-3-skills-examples.json` — schema `streetui-ai-examples-validate/v2`, `reviewCorrected: true`, `reviewRevision: 4`, `resultsDigest: bd73a667cd4ad7e12a96057adfbf68a0300487ce1aa43d87129ebc2a19999932`, complete 206-record results and 31-control results.
- `docs/reports/m31-3-contextual-example-validation.md` — this review-corrected report.
- Preserved original: commit `a66fe679d17ff7ad26392d11dbfff578e0c7203d`.
