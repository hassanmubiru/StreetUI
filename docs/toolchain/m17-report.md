# M17 — UI controls and forms completion: report

**Status:** complete for everything this environment can prove. The coordinated
version remains `3.3.1`; nothing was published, tagged, or pushed by this
milestone. Every number below is a real result from a command that was run in
this working tree.

**Evidence target for every gate in this report:** `local-workspace`, except the
tarball verification and consumer smoke, which are `local-packed`. No
`npm-registry` or `github-actions` evidence exists for M17.

---

## 1. Summary

| Area | Result | Evidence |
|---|---|---|
| `textarea` / `select`+`option` / `choice` / `radio` / `label` controls | PASS | `packages/dsl/src/form-controls.test.ts` (12), `packages/renderer/src/form-controls.test.ts` (26) |
| Compiler validation (`option` without a value, `select` without options) | PASS | `packages/compiler/src/validation/form-controls.test.ts` (4) |
| `FormValues` widening + `Field<V>` | PASS | `packages/forms/src/form-types.test.ts` (compile-time) |
| Async validation, last-run-wins | PASS | `packages/forms/src/async-validation.test.ts` (9) |
| Submission lifecycle + double-submit guard | PASS | `packages/forms/src/submission.test.ts` (9) |
| `dirty` array-by-value | PASS | `packages/forms/src/form.test.ts` |
| Full forms suite | PASS 49/49 | `packages/forms` `vitest run` |
| Dashboard adoption (settings route) | PASS 16/16 | `examples/streetui-dashboard/src/app.test.ts` |
| Repo typecheck | PASS 52/52 | `turbo run typecheck --concurrency=1` |
| Repo tests | PASS 52/52 | `turbo run test --concurrency=1` |
| Lint | PASS (no output) | `eslint packages apps examples` |
| Shared harness lib | PASS 42/42 | `node --test scripts/lib/*.test.mjs` |
| CI workflow assertions | PASS 252 | `node scripts/ci-workflow-audit.mjs` |
| Release check | PASS, 0 warnings | `node scripts/release-check.mjs` |
| Public API inventory | PASS, no new **value** exports | `node scripts/api-inventory.mjs` |
| Tarball pack + verify | PASS 19/19 @ 3.3.1 | `pack-tarballs.mjs`, `verify-tarballs.mjs` |
| Strict NodeNext consumer | PASS, all phases | `consumer-smoke.mjs dist-tarballs --target packed --version 3.3.1` |
| GitHub Actions | **BLOCKED** — account billing lock | not code |

---

## 2. What was built

### Stage 1 — the controls

Six new `SemanticNodeType`s (`textarea`, `select`, `option`, `checkbox`,
`radio`, `label`) and five new builder **methods** on `ContentDSL`. No new value
exports: the builders are methods, and `@streetui/dsl` still reports 17 values.

- `textarea()` — value is element text (never a `value` attribute), controlled
  with `value` + `onChange`.
- `select(builder, options)` — choices are child `option()` nodes, so each is a
  real graph node; `change` payload is `string`, or `string[]` when `multiple`.
- `choice(label, options)` / `radio(label, options)` — composites
  `<label><input …><span>label</span></label>`, so the accessible name is
  associative without id juggling; `change` payload is `boolean`.
- `label(content, options)` — text form and builder form, disambiguated by
  `typeof content === 'function'`.

Every control mounts, hydrates, and server-renders through the existing
pipeline — no raw HTML injection, one graph node → one element.

### Stage 2 — the form model

- `FormValues` widened to `Record<string, unknown>`, per-field `Field<V = string>`.
  `createForm<{ name: string }>` still yields `Signal<string>` with no call-site
  edits (pinned by compile-time assertions).
- Generic `SyncValidator<V>` / `AsyncValidator<V>` / `Validator<V>`; the built-ins
  stay `SyncValidator<string>` by design.
- Async validation with per-field `pending` / `asyncError` and a monotonic run id
  (last-run-wins), mirroring `resource()`; rejected validators become
  `'Validation failed'`, never a crash.
- `SubmitStatus` gains `'validationFailed'`; `submit()` returns
  `SubmitResult<T>`; concurrent calls share one in-flight run so `onSubmit` runs
  exactly once.
- `dirty` compares flat arrays by value; nested objects remain identity-compared
  (documented).

---

## 3. Defects found and fixed during verification

Three defects were found by the new tests and the dashboard adoption, and fixed
before the gates were declared green:

1. **Stale double-submit guard.** A second `submit()` in the same tick observed
   the first (settled) run's promise because the guard was released in a
   microtask. The invalid path now releases the guard synchronously, so a
   resubmit after fixing fields runs a fresh attempt. (`examples/streetui-showcase`
   stress suite caught this.)
2. **`<select value="…">` in SSR.** `value` is a JS property on `<select>`; the
   server serializer suppressed it for `<textarea>` but not `<select>`, emitting
   an invalid attribute. `serializeAttributes` now suppresses it for both.
3. **A bound `<select>` lost its SSR selection.** When the value was reactive,
   the static-SSR plan collapsed static `<option>` subtrees into opaque raw HTML,
   so the select could not mark the matching option `selected`. `<option>`
   subtrees are no longer collapsed, keeping the SSR selection deterministic.

Each is covered by a regression test.

---

## 4. Public API impact

`node scripts/api-inventory.mjs` → 693 values, 480 types, 23 subpaths across 19
packages.

- `@streetui/dsl` — **values 17 → 17 unchanged**; types 52 → 62 (+10 option/DSL
  types, all type-only).
- `@streetui/forms` — **values 7 unchanged** (`createForm` + five validators +
  `runValidators`); types 4 → 10.
- Umbrella `streetui` — the raw count moved only through type-only re-exports
  (the known tsup `export *` inventory quirk). Verified directly: the runtime
  export set is **255 → 255, added `[]`, removed `[]`**.

So no new value was exported; the type surface grew, which the plan permitted.

---

## 5. Known limitations

- `dirty` compares nested objects by identity.
- Form-level cross-field validation is out of scope (a validator sees one value).
- GitHub Actions remains **BLOCKED** by the account billing lock; all evidence
  here is local. `docs/api-v1.0.md` is a historical 1.0.0 statement and was not
  re-pinned.
