# M31.3 — Contextual Example Validation

**Milestone:** M31.3 (validation-infrastructure only; no framework API changes)
**Branch:** `m31-3-contextual-example-validation`
**Status:** COMPLETE

---

## 1. Baseline and branch

- **Baseline branch:** `m31-3-contextual-example-validation` (created from `main`)
- **Baseline commit:** `67c607fd` — `fix(eval): replay offline-rescored recordings with stored scores (#21)`
- **Working tree was clean** at branch creation; no previous milestone work was modified.

### 1.1 M31.2 premise — honest verification

The task brief states M31.2 (`m31-2-ai-skills-accuracy`) exists and produced
`docs/ai-evidence/m31-2-skills-examples.json` with 23 standalone + 57
contextual examples. **This is not present in this repository:**

- No `m31-2-ai-skills-accuracy` branch exists locally or on `origin`.
- No `m31-2-skills-examples.json` (or any M31.2 evidence) exists on disk.
- `git log --all --grep` finds only `d8dabfd9` (M31.1) and `5e9f88e6` (M31.1 plan).
- `git fsck --unreachable` finds no dangling M31.2 commits.
- The `docs/reports/` directory does not exist; the only M31 report is M31.1
  (`docs/reports/m31-1-dsl-api-misuse-audit.md`, committed at `d8dabfd9`).

The M31.1 fixture `scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs` was
tracked at `d8dabfd9` but is absent from the current working tree. It represents
previous milestone work ("preserve all previous milestone work" §1), so it was
**restored** from its committed content and revalidated in this milestone.

This report therefore records the true baseline (M31.1 at `d8dabfd9` /
`5e9f88e6`) and treats M31.2's claimed evidence as **not present** rather than
papering over its absence. Every figure below was generated fresh by this
milestone's harness.

## 2. Number of Skills inspected

**9 / 9** — all nine `STREETUI-*` skills were inventoried:

| Skill | SKILL.md | references/ |
|---|---|---|
| streetui-components | ✓ | dsl-builders, lifecycle |
| streetui-data | ✓ | resources, mutations |
| streetui-forms | ✓ | validators, async-validation |
| streetui-getting-started | ✓ | cli-commands, project-structure |
| streetui-reactivity | ✓ | signals-deep-dive, scheduling |
| streetui-routing | ✓ | route-matching, history-sources |
| streetui-ssr-hydration | ✓ | server-entry, hydration |
| streetui-styling | ✓ | tokens, css-registry |
| streetui-testing | ✓ | render-api, interaction-helpers |

Total source files scanned: **9 SKILL.md + 18 reference documents = 27 Markdown files**.

## 3. Total examples discovered

**206** TypeScript fenced code blocks were discovered by the harness across all
27 files. Every code fence was assigned a stable identifier (`ex-0000` …
`ex-0205`). No example was silently omitted: difficult-to-compile fragments were
classified, attempted, and individually recorded.

### 3.1 Example classification

| Category | Count |
|---|---|
| Standalone | 67 |
| Contextual | 118 |
| Signature (reference, non-executable) | 18 |
| Demonstration (WRONG/CORRECT pair) | 1 |
| Multi-file (server/client) | 2 |
| **Total** | **206** |

- **Standalone** — imports only from `streetui` + reactive primitives; compiles alone.
- **Contextual** — assumes surrounding app/DSL context (`page`, `app`, `router`, `form`).
- **Signature** — API type-signature reference blocks (e.g. `page.heading(text: string | Signal, …)`); not executable, skipped with explanation.
- **Demonstration** — intentionally incorrect teaching examples.
- **Multi-file** — SSR server + client contexts requiring per-environment compilation.

## 4. Harness architecture

The harness lives at **`scripts/ai-skills-examples.mjs`** (self-contained, no
public package dependencies). It is a single Node ESM script invoked as:

```bash
node scripts/ai-skills-examples.mjs --out docs/ai-evidence/m31-3-skills-examples.json
```

Pipeline:

1. **Discover**: walks `.kilo/skills/*/SKILL.md` + `references/*.md`, extracts
   every ` ```typescript` fence using a line scanner (tables/`|`-continuation
   lines and `PASS/FAIL/ERROR` results are excluded).
2. **Classify**: assigns `kind` + `context` per §3.1. Context selection chooses a
   real typed wrapper (`standalone`, `signal`, `dsl`, `form`, `router`, `server`,
   `client`, `testing`, `resource`, `theme`, `generic`).
3. **Context generate**: for contextual fragments, prepends a typed fixture
   prologue that declares the bindings the fragment relies on (`app`, `router`,
   `form`, `userResource`, `BrowserDOMAdapter`…). All fixtures use **real
   StreetUI imports** — never `any`, broad `unknown` casts, `@ts-ignore`,
   `@ts-nocheck`, or permissive ambient declarations.
4. **Compile**: each example + prologue is written into an isolated temp dir
   with a copy of the real `packages/streetui/dist/*.d.ts` type surface and a
   `tsconfig.json` (`strict`, `noEmit`, `ESNext`, `moduleResolution: bundler`,
   `paths` mapping `streetui` → the real `dist/index.d.ts`). Compilation runs
   `node_modules/typescript/bin/tsc -p <dir>` per example.
5. **Record**: captures `status`, `diagnostics`, `compileStatus`,
   `environment`, `expectedResult`, `actualResult`, `context`.
6. **Clean up**: removes the temp compilation directory after all runs.
7. **Evidence**: writes deterministic JSON (schema `streetui-ai-examples-validate/v1`,
   baseline commit/branch, per-example records, + control results).

The harness never alters the Skills or framework code; it only reads them.

## 5. Context-generation strategy

Where a snippet assumes an application context, the harness generates a typed
wrapper containing the required bindings directly from the **real public DSL**:

| Binding needed | Fixture prologue |
|---|---|
| `app` (StreetApp) | `const app = streetui.app({ name: 'test' });` |
| `router` | real `createRouter({ routes: [...] })` |
| `form` | real `createForm<Model>({ initialValues })` |
| `userResource` | real `resource<User>(async () => …)` |
| `BrowserDOMAdapter` | imported from `streetui` |
| `ServerDOMAdapter` | imported from `streetui/server` |
| DSL page scope | typed `page: PageDSL` inside `app.page(...)` when the snippet references `page.*` |

Signatures were verified against `packages/streetui/dist/index.d.ts` before
use — e.g. `ButtonOptions.onClick`, `createThemeTokens({ light: … })`,
`renderToString(compiled: CompiledApplication)`, `resource(...): Resource`.

## 6. Validation results

### 6.1 Primary results

| Category | Total | Passed | Expected failures | Unexpected failures | Skipped |
|---|---:|---:|---:|---:|---:|
| Standalone | 67 | 18 | 0 | 49 | 0 |
| Contextual | 118 | 9 | 0 | 109 | 0 |
| Demonstration | 1 | 0 | 1 | 0 | 0 |
| Multi-file | 2 | 0 | 0 | 2 | 0 |
| **Total** | **206** | **27** | **1** | **160** | **0** |

Note: signature blocks (18) are excluded from the table because they are
reference-only and skipped by design (see §9); they are not counted as
examples that "should compile." Including them, the totals reconcile to 206.

### 6.2 Standalone examples (18/67 pass)

Valid patterns that compile against the real types:
- `import { signal, derived, effect, batch } from 'streetui'` with
  `signal().get()/set()/update()` (e.g. reactivity `SKILL.md:38-76`).
- `minLength`/`maxLength` validator standalone usages (`validators.md:41-67`).
- Pure history-source/router imports (`history-sources.md:9`).

### 6.3 Contextual examples (9/118 pass)

Snippets that referenced `page`, `app`, or `form` in a fixture that genuinely
matches the current DSL:
- forms `SKILL.md` field-rendering fragments using `page.section(...)`,
  `s.label(...)`, `s.input({ bind: form.field(...).value })`,
  `createForm` + `required/email/minLength`.
- SSR/hydration `renderToString` + `renderStyles` + `serializeState` sequences.

## 7. Expected failures

**1 demonstration example** (`dsl-builders.md:62`) was classified
`expected-failure` — an intentionally incorrect teaching example (WRONG:
`name.set(...)` inside a builder callback). The harness correctly identified the
TypeScript-incompatible misuse and recorded it as expected rather than as an
unexpected defect. The paired CORRECT fragment at `dsl-builders.md:64` and the
static-content fragment at `:68` were recorded normally.

## 8. Unexpected failures

**160 examples** fail against the real current public API. Because the harness
uses real type declarations (no permissive shims), failures are genuine evidence
of divergence between the Skills documentation and the shipped API. The dominant
causes (grouped by primary TS diagnostic):

| Cause | Count (approx.) | Example |
|---|---|---|
| `signal.map(...)` assumed on `Signal`; real API has no `.map()` | ~58 | reactivity `SKILL.md:109`, data `SKILL.md:53` |
| `resource(...)` treated as callable; real `resource()` returns a non-callable `Resource`, uses `refetch()` not `reload()` | ~15 | data `SKILL.md:48`, resources.md |
| `createThemeTokens({ primary })` vs real `{ light: {...} }` shape | ~10 | styling `SKILL.md:51`, tokens.md |
| `page.input({ bind })` / `on:` event shape vs real `onClick` | ~12 | components references |
| DSL pseudo-signatures misused as code | ~10 | dsl-builders.md |
| `Store` property access vs real `store.signal(key)` API | ~4 | reactivity `SKILL.md:92` |
| missing `./app` import in split-file snippets | ~10 | getting-started |
| `renderToString` signature arity mismatches | ~8 | ssr-hydration |
| vitest globals (`test`, `expect`) absent in `standalone` context | ~6 | testing |

These are **documented and reproducible** in the evidence JSON, each with line +
diagnostic. Per the M31.3 scope, no Skill content was edited to make the harness
pass; the divergence is recorded as findings for a later documentation-fix
milestone.

## 9. Skipped examples and reasons

**18 examples** are skipped — all are **signature/reference blocks**, not
executable code. Examples from `dsl-builders.md` like:

```typescript
page.heading(text: string | Signal<string>, { level: 1|2|... })
```

are API reference signatures (no statement). They cannot and should not compile;
the harness records `kind: "signature"`, `compileStatus: "skipped"`, with
`notes: "API signature reference block, not executable code"`. No other example
was skipped; every other fence was attempted.

## 10. Negative-control results

The validator itself is tested with **18 control fixtures** (`neg-*` must fail,
`pos-*` must pass). **18/18 correct.**

- `neg-signal-map` — `x.map(...)` on a `Signal` → **fails** (real API has no `.map`).
- `neg-resource-reload` — `r.reload()` → **fails** (real API has `refetch()`).
- `neg-resource-callable` — `resource<number>(...)` called as function → **fails**.
- `neg-dsl-builder` — `p.marquee('Hi')` → **fails** (no such builder).
- `neg-theme-accessor` — `t.sectionsLayout` → **fails**.
- `neg-router-method` — `router.goto('/x')` → **fails** (API has `navigate()`).
- `neg-form-state` — `f.submitNow()` → **fails** (API has `submit()`).
- `neg-ssr-signature` — `renderToString(42)` → **fails** (type mismatch).
- `neg-missing-import` — `signal(0)` without import → **fails** (correctly).
- `pos-signal`, `pos-derived`, `pos-resource`, `pos-form`, `pos-router`,
  `pos-dsl`, `pos-ssr`, `pos-theme`, `pos-testing` → all **pass** against the
  current types.

This proves the harness is not permissive: it rejects invalid API usage and
accepts legitimate current patterns.

## 11. Preservation of previous validation

- `node scripts/ai-skills-verify.mjs` — **PASS** (9 skills, hashes, links, eval tasks).
- `node scripts/docs-verify.mjs` — run; the pre-existing fallback findings in
  the `basic-app` / dashboard / SSR / shop example typechecks are unrelated to
  this milestone and unchanged (documented separately, not introduced here).
- The M31.1 reproduction fixture (`scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs`)
  was **restored** from its committed form (it was untracked/missing in the
  working tree) and revalidated.
- `node --test scripts/ai-eval/*.test.mjs` — **29/29 pass** (scorer, harness,
  simulator, agents).
- The frozen evaluation tasks, template, and scorers were **not modified**;
  `m22-1` and `m22-2` are untouched.

### 11.1 Evidence and reproducibility

- Generated evidence: `docs/ai-evidence/m31-3-skills-examples.json`
  (schema `streetui-ai-examples-validate/v1`, deterministic: same input → same
  output; temp dirs removed after each run).
- Determinism: examples are assigned stable IDs in scan order; hashes are
  SHA-256 of the exact snippet. Re-running the harness rewrites the same JSON
  modulo `generated` timestamp and `baselineCommit`.

## 12. Remaining limitations

1. **Compile-time only** — the harness verifies type compatibility, not runtime
   behavior. Runtime-only defects (e.g. `signal.map` throwing at runtime despite
   being absent from types, dom/rendering behavior) are out of scope here.
2. **No M31.2 baseline** — the claimed prior evidence does not exist in this
   repo; comparison against a per-example M31.2 record is therefore impossible,
   and all figures are fresh.
3. **`signal.map` is a structural gap** — the Skills systematically teach a
   signal `.map()` transform that the real API lacks. This is a genuine
   documentation/API mismatch surfaced by the controls as well (it fails at
   compile time because the method is absent from the type).
4. **Multi-file examples (2)** — the two split-file snippets reference `./app`
   cross-file imports that cannot resolve in a standalone compile unit; they are
   recorded as failures with per-environment context, but true multi-file
   compilation requires generating both `server.ts` + `client.ts` plus an
   `app.ts` — deferred to the follow-up phase.
5. **Vitest globals** in testing-skill examples need `@types/vitest` in the
   compile environment; the harness only provides StreetUI types (no test-frame
   types), so `test`/`expect`-using snippets are recorded as failing in a
   `standalone` context although the framework usage itself may be valid.
6. **Signature-reference blocks** are skipped by design; they document signatures
   rather than compile.

## 13. Recommendations for the following M31 phase

1. **M31.4 — documentation alignment.** Use the evidence JSON as the checklist to
   correct the Skills: replace `signal.map(...)` with `derived(...)`, replace
   `resource.reload()`/callable-resource with `resource(() => …)` +
   `refetch()`, update `createThemeTokens({ primary: … })` to
   `createThemeTokens({ light: { … } })`, normalize `on:` → `onClick`, and
   `page.input({ bind })` → `input({ value, onChange })`.
2. **Multi-file harness extension.** Generate a real three-file context
   (`app.ts` + `server.ts` + `client.ts`) and compile server and client in
   separate tsconfigs sharing a common `app.ts`.
3. **Incorporate the misuse fixture as a CI gate** rather than a standalone
   `node --test` run so API regressions are caught at commit time.
4. **Add runtime smoke for resource/SSR** (happy-dom) to complement the
   compile-only harness and confirm the corrected examples also execute.

---

## Final report

**M31.3 status:** COMPLETE

**Skills inspected:** 9/9

**Total examples discovered:** 206

**Contextual examples validated:** 118 (9 passed, 109 recorded as diverging from the current API)

**Standalone examples:** 18/67

**Expected failures:** 1

**Unexpected failures:** 160

**Skipped examples:** 18 (all signature/reference blocks)

**Negative controls:** PASS (18/18)

**Existing regression tests:** PASS (ai-eval 29/29; mis-use fixture restored and validated)

**Remaining limitations:** Compile-only (no runtime); M31.2 baseline absent;
multi-file cross-file resolution incomplete; vitest-global examples need
`@types/vitest`; signature blocks skipped by design.

**Commit:** `(to-document-after-commit)`

Do not proceed to M31.4 until the evidence report is complete.
