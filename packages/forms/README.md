# @streetui/forms

A reactive form model and a small validation system — synchronous **and**
asynchronous — built **entirely** on `@streetui/state` signals. There is no
second state system: every piece of form state — `values`, `errors`, `touched`,
`dirty`, `valid`, and the submission lifecycle — is a signal or a derived
signal, so it composes with the renderer's existing reactive bindings and needs
no special integration.

```bash
# part of the StreetUI monorepo — no separate install
```

---

## The form model

`createForm<T>()` takes typed initial values, optional per-field validators, and
an `onSubmit` handler. The constraint is structural (`T extends FormModel =
object`), so string, boolean, and array fields keep their real types **and a
named interface works without an index signature**; each field is a
`Field<T[K]>`, and `Field<V = string>` defaults to `string` for text fields.

```ts
import { createForm, required, email, minLength } from '@streetui/forms';

interface SignupValues {
  name: string;
  email: string;
  password: string;
}

const form = createForm<SignupValues>({
  initialValues: { name: '', email: '', password: '' },
  validators: {
    name: required('Name is required'),
    email: [required('Email is required'), email()],   // ordered — first error wins
    password: [required(), minLength(8, 'At least 8 characters')],
  },
  onSubmit: async (values) => {
    await createAccount(values);   // any async function; may throw
  },
});
```

`ReturnType<typeof createForm>` is **not** a portable form type: TypeScript
instantiates an unapplied generic signature with its constraint, so it yields
`Form<object>`, and `Form<T>` is invariant in `T` through `field()` — a
`Form<SignupValues>` is not assignable to it and fields lose precision. Name the
model explicitly — `Form<SignupValues>` — when you need a form-typed variable.

### Form-level reactive state

| Accessor | Type | Meaning |
|---|---|---|
| `form.values` | `ReadonlySignal<T>` | Current values of every field. |
| `form.errors` | `ReadonlySignal<Partial<Record<keyof T, string>>>` | Only the fields that currently have an error. |
| `form.touched` | `ReadonlySignal<Partial<Record<keyof T, boolean>>>` | Per-field touched flags. |
| `form.dirty` | `ReadonlySignal<boolean>` | True if any field differs from its initial value. |
| `form.valid` | `ReadonlySignal<boolean>` | True when every field passes validation. |
| `form.submitting` | `ReadonlySignal<boolean>` | True while `onSubmit` is in flight. |
| `form.submitted` | `ReadonlySignal<boolean>` | True after a successful submit. |
| `form.status` | `ReadonlySignal<SubmitStatus>` | `'idle' \| 'submitting' \| 'success' \| 'error' \| 'validationFailed'`. |
| `form.submitError` | `ReadonlySignal<unknown>` | Whatever `onSubmit` threw, if anything. |

`form.submit()` returns a `SubmitResult<T>` discriminated union:
`{ ok: true, values }` or `{ ok: false, reason: 'invalid' | 'error', error? }`.
Ignoring the return value still compiles.

Because these are the same signals used everywhere else in StreetUI, they drop
straight into DSL bindings and `derived()`.

---

## Fields and input binding

`form.field(name)` returns the reactive state and setters for one field. The
field's `value` is a writable `Signal<T[K]>` — pass it directly to the DSL's
`input({ bind })`. That is the **one** binding the renderer already wires:
typing updates form state, and programmatic updates update the input. No
duplicate event listeners are added.

```ts
const emailField = form.field('email');

page.input({ bind: emailField.value, type: 'email' });
page.when(
  derived(() => emailField.touched.get() && emailField.error.get() !== undefined),
  (err) => err.text(derived(() => emailField.error.get() ?? ''), { role: 'alert' }),
);
```

A `Field` exposes `value` (writable signal), `error` (synchronous verdict),
`asyncError` (asynchronous verdict), `pending`, `touched`, `dirty`, `valid`
(read-only signals), and the imperative helpers `setValue()`, `markTouched()`,
and `reset()`. Display `field.error ?? field.asyncError`. Errors are computed
reactively from the validators, so surfacing them is a matter of reading the
field — usually gated on `field.touched` so a pristine field is not flagged
before the user has interacted with it.

---

## Submission lifecycle

`form.submit()` marks every field touched (so validation errors become visible),
awaits any in-flight asynchronous validation, then:

- if the form is **invalid**, it sets `'validationFailed'`, returns
  `{ ok: false, reason: 'invalid' }`, and never calls `onSubmit` — the
  now-visible field errors tell the user what to fix;
- if **valid**, it transitions `idle → submitting`, awaits `onSubmit(values)`,
  and settles on `success` or — if `onSubmit` throws — `error`, capturing the
  thrown value in `form.submitError`.

A form with only synchronous validators enters `'submitting'` synchronously.
Concurrent `submit()` calls share the one in-flight run, so `onSubmit` executes
exactly once and every caller sees the same result.

Wire it to both the button and the native form submit event; the renderer's
event system already calls `preventDefault()` for submit events, so no manual
handling is needed:

```ts
page.form('signup', (fb) => {
  // ...fields...
  fb.button(
    derived(() => (form.submitting.get() ? 'Creating…' : 'Create account')),
    { disabled: form.submitting, onClick: () => void form.submit() },
  );
}, { onSubmit: () => void form.submit() });
```

---

## Validators

A validator is `(value: V) => string | undefined` (`SyncValidator<V>`) or
`(value: V) => Promise<string | undefined>` (`AsyncValidator<V>`); `Validator<V>`
is either. Return a message to fail, `undefined` to pass. The built-ins below are
string-only (`SyncValidator<string>`) by design; for a widened field write a
validator typed for that value.

| Validator | Fails when |
|---|---|
| `required(message?)` | the trimmed value is empty |
| `minLength(n, message?)` | shorter than `n` characters |
| `maxLength(n, message?)` | longer than `n` characters |
| `email(message?)` | a non-empty value is not a plausible email |
| `pattern(regex, message?)` | a non-empty value does not match `regex` |

Per-field validators run **in order and the first error wins**, so list
`required` first for mandatory fields. A custom validator needs no wrapper:

```ts
const noSpaces: Validator = (v) => (/\s/.test(v) ? 'No spaces allowed' : undefined);

createForm({ initialValues: { handle: '' }, validators: { handle: [required(), noSpaces] } });
```

### Async validation

A validator may return a `Promise<string | undefined>`. Asynchronous checks are
tracked per field: `field.pending` is true while one is in flight, its verdict
lands in `field.asyncError`, and a monotonic run id gives **last-run-wins** —
a slow earlier check can never overwrite a newer verdict, and a check that
resolves after `dispose()`/`reset()` is ignored. `form.valid` stays a plain
synchronous boolean (`error` only); read `field.error ?? field.asyncError` to
display either kind.

```ts
const taken = async (v: string) =>
  (await api.isTaken(v)) ? 'That username is taken' : undefined;

createForm({ initialValues: { username: '' }, validators: { username: [required(), taken] } });
```

Programmatic writes (`setValues`, `reset`) do not start async checks; `submit()`
recomputes them for the current values before deciding. A rejected validator is
treated as a validation failure (`'Validation failed'`), never a crash.

---

## Lifecycle

`createForm()` allocates field subscriptions and derived signals. Call
`form.dispose()` when the owning subtree is torn down — inside a route this is
`ctx.onCleanup(() => form.dispose())` — to release every subscription and derived
signal. `form.reset()` restores initial values and clears errors, touched, dirty, async
state, and submission state without disposing.

A complete, runnable form (real HTTP submit, validation, error state, SSR +
hydration, i18n'd messages) lives in `examples/streetui-account`; the settings
route in `examples/streetui-dashboard` exercises every control (`textarea`,
`select`, checkbox).
