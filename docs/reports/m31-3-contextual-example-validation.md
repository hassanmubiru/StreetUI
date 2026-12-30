# M31.3 — Contextual Example Validation (Review-Corrected)

**Milestone:** M31.3 (validation-infrastructure only; no framework/Skill API changes)  
**Branch:** `m31-3-contextual-example-validation`  
**Status:** PARTIAL

---

## 1. Provenance and status

- **Baseline commit:** `67c607fd22fe173c36eecce6c028089c8b5319bf` (`fix(eval): replay offline-rescored recordings with stored scores (#21)`).
- **Preserved original M31.3 deliverable:** `a66fe679d17ff7ad26392d11dbfff578e0c7203d` (original harness, schema v1 evidence, original report). It remains reachable in Git history and was not rewritten.
- **Source commit at evidence generation:** `09a141b2adf7440563a03c7b3a63d913de42c4e4` (HEAD on the working branch); `workingTreeClean: false` because the review-corrected harness and evidence were uncommitted at generation time.
- **Original commit metadata** is recorded in `docs/ai-evidence/m31-3-skills-examples.json` under `originalCommit`, `baselineCommit`, `sourceCommit`, and `workingTreeClean`.

This is a **review-corrected revision**. The previous report's `COMPLETE` status and its 27/1/160/18 counts are superseded by the results below.

## 2. M31.1 and M31.2 provenance

### M31.1
- `docs/reports/m31-1-dsl-api-misuse-audit.md` exists in commit `d8dabfd9` and on `origin/m31-1-dsl-api-misuse-audit` (`f1b1aeaf`), but is absent from the current working tree.
- `scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs` is present in the current tree (tracked via `f6ea0a3c`) and is a 138-line fixture requiring built package `dist/` outputs.
- Fresh run: **BLOCKED** — `node --test scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs` failed because `packages/dsl/dist/index.js` is not built in this checkout. The fixture cannot be treated as passing without building the required package dists.

### M31.2
- No local or remote `m31-2` branch, commit, report, or evidence file was found (`git log --all --grep=m31-2` empty; no `docs/ai-evidence/m31-2-*` file).
- The supplied M31.2 “110/110” claim therefore **cannot be verified or reconciled** from this repository. M31.3's `29/29` result is the `scripts/ai-eval/*.test.mjs` Node test suite, not an M31.2 per-example record.

## 3. Skills and examples — review-corrected counts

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

## 4. Harness corrections in this revision

`scripts/ai-skills-examples.mjs` was corrected to:

1. **Resolve real Vitest declarations:** `TS_PATHS` now maps bare `vitest` → `node_modules/vitest/dist/index.d.ts` and `vitest/globals` → `node_modules/vitest/globals.d.ts`. No vitest shim is fabricated.
2. **Compile multi-file examples in real server/client environments:** a shared `app.ts` exports a real compiled application; `tsconfig.server.json` omits DOM and uses the installed real `@types/node` when present; `tsconfig.client.json` includes browser DOM. Each multi-file example is compiled against the environment matching its kind.
3. **Use the same multi-file path for controls:** `pos-multifile-server`, `pos-multifile-client`, and `pos-vitest` now compile through the real paths rather than a single-file shortcut.
4. **Remove fixture collisions:** snippets that declare their own `app`, `router`, `form`, or `container` no longer receive duplicate harness prologue declarations. The form fixture's `ContactForm` shape now matches the Skill's `{ name, email, message }` model with optional `username` for contextual examples.
5. **Improve context imports:** form, testing, and component contexts import the real public types/helpers they legitimately need (`Signal`, `ReadonlySignal`, validators, `compile`, testing helpers, etc.).
6. **Recognize reference/signature blocks:** DSL signature blocks and generic interfaces (e.g. `interface Mutation<TInput, TResult>`) are classified `REFERENCE_ONLY` instead of being compiled as executable code.
7. **Correct failure classification:** added evidence-based rules for `signal.map`, callable resources, `Mutation.run`/mutator shape, `Field.triggerAsync`/`awaitPendingValidations`, strict `unknown` catch / nullable DOM errors, `CompiledApplication` vs `StreetApp` testing mismatch, `RenderHandle.getSignal`, `ThemeTokens.bands`, `installClientStyles`, SSR arity mismatches, duplicate snippet declarations, parse-error pseudo-code, and missing fixture bindings.

## 5. Controls

**27/27 controls correct** (`pass: 27`, `fail: 0` in the control report), including the preserved original 18:

- Original 9 negative: `neg-signal-map`, `neg-resource-reload`, `neg-resource-callable`, `neg-dsl-builder`, `neg-theme-accessor`, `neg-router-method`, `neg-form-state`, `neg-ssr-signature`, `neg-missing-import`.
- Original 9 positive: `pos-signal`, `pos-derived`, `pos-resource`, `pos-form`, `pos-router`, `pos-dsl`, `pos-ssr`, `pos-theme`, `pos-testing`.
- Additional 9: `neg-resource-ensure`, `neg-theme-flat-def`, `neg-router-history-shape`, `neg-store-prop`, `neg-internal-import`, `neg-ssr-undefined-app`, `pos-vitest`, `pos-multifile-server`, `pos-multifile-client`.

All control IDs, expected/actual outcomes, and diagnostics are recorded in `docs/ai-evidence/m31-3-skills-examples.json` under `controls.results`.

## 6. Fresh verification results

| Command | Result |
|---|---|
| `node scripts/ai-skills-examples.mjs --out docs/ai-evidence/m31-3-skills-examples.json` | **exit 0** — 206 examples; classification totals in §3; controls **27/27** |
| `node --test scripts/ai-eval/*.test.mjs` | **PASS** — 29 tests, 29 pass, 0 fail |
| `node --test scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs` | **BLOCKED** — 1 test file failed to load: `packages/dsl/dist/index.js` missing (required package dists not built) |
| `node scripts/docs-verify.mjs` | **exit 1** — 3 findings: (1) internal markdown links FAIL (180 local links checked); (2) public API symbols FAIL (`dist-tarballs/api-inventory.json` missing); (3) `example streetui-dashboard` typecheck/build BLOCKED. All other handbook/API/example checks passed. |

Baseline comparison at `67c607fd` in a temporary worktree was not performed in this pass; the current evidence records the exact baseline SHA and the original deliverable SHA so the comparison can be reproduced. This limitation is part of the `PARTIAL` status.

## 7. Remaining limitations and scope boundaries

1. **Compile-time validation only** — the harness does not execute examples at runtime.
2. **M31.2 is absent** — the claimed 110/110 evidence is not in this repository and cannot be verified.
3. **M31.1 fixture requires built packages** — fresh execution is blocked until the required package `dist/` outputs exist.
4. **Pre-existing docs-verify findings** — the 3 findings above are recorded, not hidden or fixed by this milestone.
5. **`ENVIRONMENT_LIMITATION` (7)** and **`MISSING_DEPENDENCY` (1)** remain explicitly recorded in the evidence; they are not counted as passes.
6. **No M31.4 work was started.** No Skill content, framework source, `m22-1`/`m22-2` scorer, frozen eval task, or history was rewritten.
7. Original `a66fe679` artifacts remain preserved in Git history; this revision adds new evidence/report content rather than altering prior commits.

## 8. Artifacts

- `scripts/ai-skills-examples.mjs` — review-corrected harness.
- `docs/ai-evidence/m31-3-skills-examples.json` — schema `streetui-ai-examples-validate/v2`, `reviewCorrected: true`, `reviewRevision: 3`, complete 206-record results and 27-control results.
- `docs/reports/m31-3-contextual-example-validation.md` — this review-corrected report.
- Preserved original: commit `a66fe679d17ff7ad26392d11dbfff578e0c7203d`.
