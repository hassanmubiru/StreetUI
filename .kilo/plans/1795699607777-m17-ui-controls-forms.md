# M17 — UI Controls and Forms Completion

Two independently verifiable stages. Stage 1 is purely additive (new node types,
no public type changes). Stage 2 widens the public `Form<T>` / `Field` /
`Validator` types and adds async validation + a fuller submission lifecycle.

Source of scope: `docs/roadmap/m16-framework-completion.md` P1, and
`docs/ROADMAP.md` → Planned.

## Non-negotiable constraints

- No React/Vue/Svelte/Preact/JSX, no external renderer, no second reactive
  runtime, no virtual DOM.
- No new value exports. All new API is **methods on existing DSL interfaces** and
  **exported types**. `api-inventory` value counts must not change.
- No raw-HTML injection for controls: every control is a graph node rendered
  through the existing mount/hydrate/SSR pipeline.
- One graph node → one element. Positional hydration must keep working.
- `FormValues` widening must keep every existing `createForm<{ name: string }>`
  call site compiling with `field('name').value: Signal<string>`.
- Never mark a stage complete without running its gates. Never claim a gate
  passed without running it.
- GitHub Actions is BLOCKED (account billing lock). Local evidence only.

## Decisions already made (do not re-litigate)

| # | Decision |
|---|---|
| D1 | Two sequenced stages; Stage 1 cannot be blocked by Stage 2 type design. |
| D2 | `select()` takes **child `option()` nodes**, not an options prop array. |
| D3 | Change payload is derived **per node type** in `events.ts`; existing `input()` payload stays `string`. |
| D4 | `FormValues` widens to `Record<string, unknown>`; per-field types derive from `T` itself via a generic `Field<V>`. |
| D5 | Async validators return `string \| undefined \| Promise<…>`, with per-field last-run-wins staleness protection. |
| D6 | Submission lifecycle is additive: double-submit guard, `validationFailed` outcome, richer `submit()` result. |
| D7 | `label()` is overloaded: `label(text, opts)` **and** `label(builder, opts)`. |
| D8 | Docs rewritten; adoption limited to `examples/streetui-dashboard` settings route. |

### Derived implementation decisions

- **D9** — Six new `SemanticNodeType` entries: `textarea`, `select`, `option`,
  `checkbox`, `radio`, `label`. `checkbox` and `radio` share one mount branch.
- **D10** — New builders are **methods** on `ContentDSL` (so they are available in
  `FormDSL`, `SectionDSL`, `PageDSL`, `ListDSL` without touching each interface).
- **D11** — `textarea` content is element **text**, never a `value` attribute
  (`value="…"` is invalid for `<textarea>` and `SERIALIZED_PROPERTIES` would emit
  it). The mount branch writes text content; the client also re-asserts the
  `.value` property so live state matches.
- **D12** — Arrays in Stage 2 compare **by value** for `dirty` (length + element
  `Object.is`). Nested objects are explicitly out of scope.

## Baseline facts confirmed by inspection

- `packages/core/src/node.ts:8-29` — `SemanticNodeType` has no control beyond
  `input`/`form`.
- `packages/renderer/src/tag-map.ts:7-41` — `TAG_MAP` is
  `Partial<Record<SemanticNodeType, string>>`; unknown types fall back to `'div'`
  via `resolveTag`.
- `packages/renderer/src/mount.ts:45-48` — `SKIP_PROP_KEYS` already contains
  `text`, `label`, `level`, `inputType`, `src`, `alt`, `href`, `external`,
  `value`, `placeholder`, `disabled`, `_renderKey`, `key`. **New controls need no
  `SKIP_PROP_KEYS` change.**
- `packages/renderer/src/attributes.ts:11-23` — `checked` and `selected` are in
  **both** `DOM_PROPERTIES` and `BOOLEAN_ATTRS`; `applyProp` checks
  `DOM_PROPERTIES` first, so they are set as JS properties. `multiple` is already
  a boolean attribute.
- `packages/dom/src/server-node.ts:133-137` — `SERIALIZED_PROPERTIES` reflects
  `value` (attr), `checked` and `selected` (boolean) into the serialized HTML. So
  `checked`/`selected` require **no** SSR work.
- `packages/renderer/src/hydrate.ts:382-403` — `expectedTag` falls through to
  `resolveTag`, so **TAG_MAP entries alone** give correct positional matching.
- `packages/renderer/src/events.ts:26-37` — receives the `GraphNode`; currently
  passes `target.value` for both `input` and `change`.
- `packages/forms/src/form.ts:24` — `FormValues = Record<string, string>`;
  `Field.value: Signal<string>`; `field(name): Field`.
- `packages/forms/src/validators.ts:12-18` — `Validator = (value: string) =>
  string | undefined`; header comment states async is intentionally excluded.
- `packages/forms/src/form.ts:92` — `// __FORM_IMPL__` is a stray comment, **not**
  a stub. The implementation below it is complete.
- `packages/devtools/src/inspect-reactive.ts:217-236` — `FormLike.values` is
  already `ReadonlySignal<Record<string, unknown>>` and `FormInspection.values`
  is `Record<string, unknown>`. **DevTools needs no change for Stage 2.**
- `packages/compiler/src/analysis/analyze.ts:23` — `TEXT_PROP_KEYS = {text,
  label, value}`, so a bound `value`/`label` already makes a node dynamic. No
  change needed.
- `packages/compiler/src/transform/transform.ts:20-43` — defaulting switch; add
  nothing unless a control needs a default (none do).

---

# Stage 1 — the five (six) controls

## Task 1.1 — node types

`packages/core/src/node.ts`: extend `SemanticNodeType` with `'textarea'`,
`'select'`, `'option'`, `'checkbox'`, `'radio'`, `'label'`.

No other change: no exhaustive `switch` outside the renderer, and `TAG_MAP` is a
`Partial` record.

Check before editing: `devtools/src/inspect-ssr.ts:57` and `nodeTypeStats` count
generically — confirm no change needed.

## Task 1.2 — tag map

`packages/renderer/src/tag-map.ts`: add

```ts
textarea: 'textarea',
select: 'select',
option: 'option',
label: 'label',
checkbox: 'input',
radio: 'input',
```

`resolveTag` and `hydrate.ts`'s `expectedTag` then behave correctly with no
further edits (verified: `expectedTag` defaults to `resolveTag`).

## Task 1.3 — DSL option types

`packages/dsl/src/dsl-types.ts`. Every field must be declared `?: T | undefined`
so it survives `exactOptionalPropertyTypes` (the rule enforced by
`packages/dsl/src/exact-optional.test.ts`).

```ts
export interface TextareaOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly rows?: number | undefined;
  readonly cols?: number | undefined;
  readonly disabled?: Bindable<boolean> | undefined;
  readonly required?: boolean | undefined;
  readonly autoComplete?: string | undefined;
  readonly maxLength?: number | undefined;
  readonly onChange?: ((value: string) => void) | undefined;
}

export interface SelectOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly disabled?: Bindable<boolean> | undefined;
  readonly required?: boolean | undefined;
  readonly multiple?: boolean | undefined;
  readonly size?: number | undefined;
  readonly value?: Bindable<string | string[]> | undefined;
  readonly onChange?: ((value: string | string[]) => void) | undefined;
}

export interface OptionOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly value: string;
  readonly disabled?: boolean | undefined;
  readonly selected?: boolean | undefined;
}

export interface ChoiceOptions extends A11yOptions {   // checkbox + radio
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly value?: string | undefined;
  readonly checked?: Bindable<boolean> | undefined;
  readonly disabled?: Bindable<boolean> | undefined;
  readonly required?: boolean | undefined;
  readonly onChange?: ((checked: boolean) => void) | undefined;
}

export interface LabelOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly for?: string | undefined;
}

export type LabelTarget = BindableText | LabelBuilder;
export type LabelBuilder = (label: LabelDSL) => void;
export interface LabelDSL extends ContainerDSL {}
```

`ContentDSL` gains (methods only — no new exports):

```ts
textarea(options?: TextareaOptions): void;
select(builder: (select: SelectDSL) => void, options?: SelectOptions): void;
choice(label: BindableText, options?: ChoiceOptions): void;   // checkbox
radio(label: BindableText, options?: ChoiceOptions): void;
label(content: LabelTarget | LabelBuilder, options?: LabelOptions): void;
export interface SelectDSL extends ContentDSL {
  option(label: BindableText, options?: OptionOptions): void;
}
```

**`label()` overload resolution.** The two forms are
`label(text, opts)` and `label(builder, opts)`. Disambiguate by
`typeof content === 'function'`. Both map to the same `'label'` node:
- text form → sets the node's `text` prop (rendered as bare label text, **no**
  `<span>` wrapper — same convention as `heading`);
- builder form → appends child nodes via `ContainerBuilderImpl`.

`checkbox` and `radio` take a **visible label** string so the accessible name is
associative without id juggling; internally they render
`<label><input type=…> text</label>` by creating a `'label'` node containing a
`'checkbox'`/`'radio'` child plus the text. If you instead emit two siblings the
`for`/`id` association must be supplied by the caller — so **wrap**. This is the
one place where a builder creates a composite; document it.

> If wrapping is rejected during implementation, fall back to a bare
> `<input>` plus a required `id` + `ariaLabelledBy`, and say so in the docs. Do
> not silently produce an unlabeled control.

## Task 1.4 — builders

`packages/dsl/src/builders.ts`, in `ContentBuilderBase`.

- `textarea(options)` → node `'textarea'`, props: `inputType`-free; set
  `placeholder`, `name`, `required`, `autocomplete`, `rows`, `cols`,
  `maxlength`, `class`, `id`, a11y; bind `value` (reuse `bindValue`) and
  `disabled`; register `input:`/`change:` handlers exactly like `input()`.
  `bind` is **not** offered (no `bind` field on `TextareaOptions`); callers use
  `value` + `onChange`, and `createForm`'s `field().value` works as `value` with
  an `onChange` that writes back — mirror `ControlledInputOptions` semantics.
  Add `value?: Bindable<string>` + `onChange`; do **not** add `bind` to avoid the
  `BoundInputOptions`/`ControlledInputOptions` ambiguity split again.
- `select(builder, options)` → node `'select'`; set `name`, `required`,
  `multiple`, `size`, `disabled`, `class`, `id`, a11y; bind `value`; register
  `change:`. Then run `builder(new SelectBuilderImpl(node, graph))`.
- `SelectBuilderImpl` extends `ContentBuilderBase`, `option(label, options)` →
  child node `'option'` with `value` (required), `selected`, `disabled`,
  `label` (bound via `bindValue` on `label`). `label` is in `SKIP_PROP_KEYS`, so
  the option branch owns the text; reactive option labels then flow through
  `patchNode`'s existing `label` case.
- `choice(label, options)` / `radio(...)` → composite as described in Task 1.3.
  The inner input gets `checked` (bound), `disabled` (bound), `name`, `value`,
  `required`, and a `change:` handler registered with a `(checked: boolean)`
  callback.
- `label(content, options)` → `'label'` node with `for`, `class`, `id`, a11y;
  text form sets `text`, builder form appends children.

## Task 1.5 — mount branches

`packages/renderer/src/mount.ts`, inserted before the structural fallback
(`:343`). All six call `wireEvents` and `wireSignalBindings` when non-empty.

| type | element | branch must |
|---|---|---|
| `textarea` | `textarea` | set `placeholder`, `rows`, `cols`, `maxlength`, static `disabled`; write **text content** from `value` (D11); apply props |
| `select` | `select` | apply props (incl. `multiple`, `size`, static `disabled`); set `.value` property from `value`; mount children into the element |
| `option` | `option` | set `value` **attribute** (it is in `SKIP_PROP_KEYS`); set text from `label`; apply props |
| `checkbox`/`radio` | `input` | set `type`; set `value` attribute; set `checked` and static `disabled`; apply props |
| `label` | `label` | set text from `text` (or leave children); apply props (incl. `for`) |

`select` and `label` are the only new types that hold children — both mount
children through the normal loop. `option`, `textarea`, `checkbox`, `radio` are
leaves.

Reactive update functions: **reuse `inputUpdate`** for `textarea`, `select`,
`checkbox`, `radio`. It already sets `value` as a property and routes everything
else (including `checked`) through `applyProp` → `setProperty`. Do not add new
update factories. `label` reuses `headingUpdate` (text → textContent).

## Task 1.6 — hydration

`packages/renderer/src/hydrate.ts`, add explicit `case` arms to `hydrateNode` —
do not rely on `default`, because `default` neither re-asserts properties nor
wires bindings.

- `textarea`: set `.value` property from the `value` prop; leave text content as
  the server wrote it; wire events + bindings via `inputUpdate`.
- `select`: set `.value` property; `hydrateChildren`; `wireSignalBindings` with
  `inputUpdate`.
- `option`: adopt; set `selected` if the prop says so; no children.
- `checkbox`/`radio`: set `.value` attribute and `checked` property; wire events
  + bindings.
- `label`: `hydrateChildren` when it has children; otherwise set text;
  `wireSignalBindings` with `headingUpdate`.

`expectedTag` needs no edit (verified).

## Task 1.7 — event payload

`packages/renderer/src/events.ts`. Keep the `input`/`change` branch but derive the
payload from `node.type` (D3):

```ts
const target = domEvent.target as HTMLInputElement & HTMLSelectElement;
let payload: unknown = target.value;
if (node.type === 'checkbox' || node.type === 'radio') payload = target.checked;
else if (node.type === 'select' && node.getProp('multiple') === true) {
  payload = [...target.selectedOptions].map((o) => o.value);
}
```

`input()` keeps receiving `string` — no behaviour change for existing apps.
`EventDescriptor` is untouched, so the graph serialization format is unchanged.

## Task 1.8 — compiler validation (minimal)

`packages/compiler/src/validation/validator.ts`, in `validateNode`:

- `option` with an empty `value` → `error` `COMPILER_OPTION_NO_VALUE`.
- `select` with zero `option` children → `warn` `COMPILER_SELECT_NO_OPTIONS`.

Nothing else. Do not add a `label`-association rule — implicit wrapping makes it
unnecessary and a false positive risk.

## Task 1.9 — Stage 1 tests

1. `packages/dsl/src/form-controls.test.ts` — builder → graph shape: node types
   exist, `option` children attached under `select`, `value`/`checked`/`label`
   props are (a) literal when given literals and (b) registered as `stateRefs` +
   `__signal__` handlers when given signals; `label` overload picks the right
   form; `select`'s `change:` handler key is registered.
2. `packages/renderer/src/form-controls.test.ts` — the parity matrix:
   - mount: correct tag, attributes (`name`, `required`, `multiple`, `rows`,
     `value` on option, `for` on label), static `disabled`/`checked` present at
     first paint;
   - SSR: `<textarea>` contains its value as **text**, never `value="…"`;
     `<option value>` present; `selected`/`checked` serialize bare; `<label for>`
     present;
   - hydration: node identity preserved, `.value`/`.checked` live properties
     correct, zero hydration diagnostics;
   - reactivity: setting a bound `value`/`checked`/option-label signal updates
     only that element;
   - events: checkbox/radio `change` delivers `boolean`; `select` delivers
     `string`, and `string[]` when `multiple`; `input()` still delivers `string`;
   - `FormData`: a form with named textarea/select/checkbox/radio produces the
     expected entries (checkbox only when checked).
3. `packages/compiler/src/validation/...` — the two new diagnostics fire and do
   not fire on valid input.

Mirror the structure of `packages/renderer/src/input-attributes.test.ts`.

## Task 1.10 — Stage 1 gates

```bash
cd packages/core        && ../../node_modules/.bin/tsc --noEmit -p tsconfig.json
cd packages/dsl         && ../../node_modules/.bin/tsc --noEmit -p tsconfig.json && ../../node_modules/.bin/tsup
cd packages/renderer    && ../../node_modules/.bin/tsc --noEmit -p tsconfig.json && ../../node_modules/.bin/tsup && ../../node_modules/.bin/vitest run
cd packages/compiler    && ../../node_modules/.bin/tsc --noEmit -p tsconfig.json && ../../node_modules/.bin/tsup
```

**Rebuild `dist/` after every source edit** — vitest resolves `@streetui/*` to
built dist, not src. Then the full serialized run:

```bash
env PATH=/tmp/kilo/bin:/usr/local/bin:/usr/bin:/bin ./node_modules/.bin/turbo run test --continue --concurrency=1
```

`--concurrency=1` is mandatory. Also run `eslint packages apps examples` and
`node scripts/api-inventory.mjs` — assert **value counts unchanged**; type counts
will rise by the number of new exported option types.

---

# Stage 2 — FormValues, async validation, submission

Start only after Stage 1 gates are green.

## Task 2.1 — widen `FormValues` (D4)

`packages/forms/src/form.ts`:

```ts
export type FormValues = Record<string, unknown>;

export interface Field<V = string> {
  readonly name: string;
  readonly value: Signal<V>;
  readonly error: ReadonlySignal<string | undefined>;
  readonly touched: ReadonlySignal<boolean>;
  readonly dirty: ReadonlySignal<boolean>;
  readonly valid: ReadonlySignal<boolean>;
  setValue(next: V): void;
  markTouched(touched?: boolean): void;
  reset(): void;
}

export interface Form<T extends FormValues> {
  …
  field<K extends keyof T & string>(name: K): Field<T[K]>;
  …
}
```

`Field<V = string>` **must** keep the default so `import type { Field }` (bare,
no argument) still compiles. `FormValidators<T>` and the internal `FieldInternal`
generalise the same way; `createForm` creates `signal<T[K]>(initial)`.

Compatibility check that must hold with **no** edits to existing call sites:
`createForm<{ name: string }>` ⇒ `field('name').value: Signal<string>`.
Verify by running the existing form/example suites before writing new ones.

## Task 2.2 — generic validators

`packages/forms/src/validators.ts`:

```ts
export type SyncValidator<V = string> = (value: V) => string | undefined;
export type AsyncValidator<V = string> = (value: V) => Promise<string | undefined>;
export type Validator<V = string> =
  | SyncValidator<V>
  | AsyncValidator<V>;
```

Built-ins (`required`, `minLength`, `maxLength`, `email`, `pattern`) stay
**string-only** — declare them as `SyncValidator<string>` (or keep their current
signatures) so `required()` cannot be passed to a `boolean` field by accident.

Add a value-aware helper for the widened cases rather than overloading built-ins:

```ts
export function requiredValue<V>(message?: string): SyncValidator<V>;  // null/undefined/''/[]/false
export function runValidators<V>(value: V, validators?: …): string | undefined;  // sync only
export function hasAsyncValidator<V>(validators?: …): boolean;
```

`Validator` gains a default type argument, so the existing bare
`Validator` in `FormValidators` continues to mean "string validator" for string
fields.

## Task 2.3 — async validation with staleness protection (D5)

Inside `createForm`, per field:

- Keep `error` as a **sync** `derived` (unchanged semantics) so `form.valid` stays
  synchronous and every existing consumer keeps working.
- Add per field: `asyncError: Signal<string | undefined>`,
  `pending: Signal<boolean>`, and a monotonic `runId`.
- On each value change, run the sync validators; if they all pass and the list
  contains async validators, `pending.set(true)`, capture
  `const myRun = ++runId`, then:
  ```ts
  const verdict = await runAsyncValidators(value, validators);
  if (myRun !== runId) return;           // superseded — discard
  asyncError.set(verdict); pending.set(false);
  ```
  awaiting only **after** all sync validators pass keeps the common case
  synchronous.
- Expose on `Field`:
  `readonly asyncError: ReadonlySignal<string | undefined>` and
  `readonly pending: ReadonlySignal<boolean>`.
- The effective per-field error used for display and submission is
  `syncError ?? asyncError`.

This mirrors `packages/state/src/resource.ts`'s supersede-by-run-id exactly; reuse
the pattern, do not invent a new one.

## Task 2.4 — submission lifecycle (D6)

All additive:

- `SubmitStatus` **gains** `'validationFailed'`; existing members unchanged.
- Add `private inFlight: Promise<SubmitResult> | null`. `submit()` returns the
  in-flight promise when one exists (double-submit guard) instead of starting a
  second run.
- `submit()` becomes `Promise<SubmitResult>` where
  ```ts
  export type SubmitResult =
    | { readonly ok: true; readonly values: T }
    | { readonly ok: false; readonly reason: 'invalid' | 'error'; readonly error?: unknown };
  ```
  `await form.submit()` still yields something ignoring-safe; nothing existing
  reads the return value, so this is source-compatible.
- Await any `pending` async validations before deciding validity:
  ```ts
  if (anyPending) await Promise.all(pendingPromises);
  ```
  then evaluate `valid.peek()`.
- Invalid ⇒ `status.set('validationFailed')`, touch all fields, do **not** enter
  `submitting`, return `{ ok: false, reason: 'invalid' }`.
- onSubmit throw ⇒ existing `'error'` + `submitError`, return
  `{ ok: false, reason: 'error', error }`.
- `reset()` clears `asyncError`, `pending`, `inFlight` and returns status to
  `'idle'`.
- `dispose()` bumps every field's `runId` so an in-flight async validator cannot
  write into a disposed form.

## Task 2.5 — `dirty` for arrays (D12)

`dirty` compares by `Object.is` today. Extend to:
`Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => Object.is(v, b[i])) : Object.is(a, b)`.
Nested objects remain identity-compared; state that limitation in the docs.

## Task 2.6 — Stage 2 tests

1. `packages/forms/src/form-types.test.ts` — **compile-time** assertions (same
   technique as `packages/dsl/src/exact-optional.test.ts`):
   - `createForm<{ name: string }>` ⇒ `field('name').value: Signal<string>` (this
     is the regression guard for D4);
   - `createForm<{ agree: boolean }>` ⇒ `Signal<boolean>`;
   - `createForm<{ tags: string[] }>` ⇒ `Signal<string[]>`;
   - `Field` with no type argument still resolves to `Field<string>`.
2. `packages/forms/src/async-validation.test.ts`
   - sync-only path never becomes `pending`;
   - async success/failure updates `asyncError`;
   - **staleness**: two rapid value changes with the first resolve delayed —
     flipping the resolution order must leave the *latest* verdict, proving
     last-run-wins (include a deliberate reversed-resolution case);
   - `dispose()` during an in-flight check does not throw and does not write.
3. `packages/forms/src/submission.test.ts`
   - invalid submit ⇒ `'validationFailed'`, `onSubmit` not called;
   - double `submit()` while submitting runs `onSubmit` exactly once and both
     promises resolve to the same result;
   - `submit()` waits for a pending async validator before deciding;
   - error path returns `{ ok: false, reason: 'error' }` and keeps `submitError`.
4. Extend `packages/forms/src/form-memory.test.ts` — after `dispose()`, zero
   observers remain with an async validator installed.

## Task 2.7 — Stage 2 gates

Same commands as Task 1.10, plus `packages/forms` and `packages/devtools`,
then the serialized whole-repo run, `eslint`, `api-inventory` (still zero new
values), `node --test scripts/lib/*.test.mjs`, and
`node scripts/dependency-audit.mjs --skip-network` (expect BLOCKED, not pass).

---

# Task 3 — docs and the dashboard

## 3.1 `docs/forms.md` — rewrite

Replace the "Scope: text-family inputs only" section (`:99-107`) entirely. Cover:
each new control with a runnable snippet, `FormValues` widening and the
`Field<V>` generic, async validators and the pending/stale behaviour, the
`SubmitResult` / `status` lifecycle, and the `dirty` array caveat. Keep the
existing "Field isolation" and "Cleanup" sections.

## 3.2 `docs/components.md`

Update the builder bullet list (`:33-47`) with `textarea`, `select`+`option`,
`checkbox`, `radio`, `label`. Note the composite nature of `checkbox`/`radio`
and both `label()` forms.

## 3.3 `examples/streetui-dashboard` settings route

`src/state.ts` and `src/app.ts` — extend the **workspace** form only:

- `FormValues` gains `bio: string`, `visibility: string`, `notifyEmail: boolean`,
  `notifyDigest: boolean`.
- `initialValues`, `validators` (e.g. `bio` `maxLength(280)`, `visibility`
  required), and the `onSubmit` message updated accordingly.
- `app.ts` renders: a `label` + `textarea` for `bio`, a `label` + `select` with
  three `option`s for `visibility`, and two wrapped `checkbox`es.
- Extend `src/app.test.ts` SSR assertions (the new controls are in the settings
  HTML) and add form-behaviour tests (a `select` value and a `checkbox` boolean
  reaching `onSubmit`).

Do **not** touch other examples, templates, or the showcase/stress apps.

## 3.4 Record keeping

- `CHANGELOG.md`: new `## Unreleased — M17 UI Controls and Forms Completion` entry
  above the M16 entry, with `### Added` / `### Documentation` / `### Verified` /
  `### Known limitations`, mirroring M16's structure. Version stays `3.3.1`.
- `docs/ROADMAP.md`: move the form-controls and `FormValues` bullets from
  Planned to Completed.
- `docs/roadmap/m16-framework-completion.md`: update the Forms and Form controls
  rows (`:32-33`) from PARTIAL to COMPLETE with the new test counts — this is the
  authoritative capability record, so it must not go stale.
- `docs/README.md`: mention the new controls in the Forms line.

Leave `docs/api-v1.0.md` alone: it is a historical 1.0.0 statement and its counts
are not re-pinned by later milestones. Say so in the CHANGELOG if needed.

# Final gates (after Task 3)

```bash
env PATH=/tmp/kilo/bin:/usr/local/bin:/usr/bin:/bin ./node_modules/.bin/turbo run typecheck
env PATH=/tmp/kilo/bin:/usr/local/bin:/usr/bin:/bin ./node_modules/.bin/turbo run test --continue --concurrency=1
./node_modules/.bin/eslint packages apps examples
node --test scripts/lib/*.test.mjs
node scripts/ci-workflow-audit.mjs
node scripts/api-inventory.mjs
node scripts/release-check.mjs
# pack + verify + consumer smoke, positional tarball dir is required:
node scripts/pack-tarballs.mjs
node scripts/verify-tarballs.mjs
node scripts/consumer-smoke.mjs dist-tarballs --target packed --version 3.3.1
```

Record the actual numbers. Do not report a gate that was not run.

## Risks and how they are contained

| Risk | Containment |
|---|---|
| `dist/` staleness makes failures look like source bugs | Rebuild the edited package before every test run (Task 1.10). |
| New node types break positional hydration | `expectedTag` defaults to `resolveTag`; explicit hydrate cases; a hydration test asserts node identity and zero diagnostics. |
| `<textarea>` emits `value="…"` and browsers ignore it | Branch writes text content; a dedicated SSR assertion forbids `value="` inside a textarea. |
| `Field<V>` default omitted ⇒ every `import type { Field }` breaks | `V = string` default is mandatory; the compile-time test pins it. |
| Async validator resolves after dispose | `runId` bump in `dispose()`; tested. |
| `submit()` richer return breaks callers | Return value is currently unread repo-wide; `void`/`await` both still compile; verified by the full build. |
| `validationFailed` breaks `status === 'idle'` assumptions | Zero existing call sites compare against `'validationFailed'`; the existing `'idle'` invalid test asserts `'idle'`, so it **must be updated** to `'validationFailed'` — call this out in the task, do not let it silently change. |

## Explicitly out of scope

- `slot`/`fragment` nodes, nested routes, lazy routes, DevTools panel, streaming
  SSR.
- File inputs, date pickers, `datalist`, `fieldset`/`legend` builders.
- Form-level cross-field validators (a field validator sees one value only).
- Template/showcase/stress-app adoption.
- GitHub Actions, publishing, tagging, pushing.
