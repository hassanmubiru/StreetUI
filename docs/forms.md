# Forms

StreetUI forms are built on the same signals as everything else. `createForm`
gives you per-field value/validity/touched/dirty state as reactive signals, so a
form binds into the DSL without any special data flow.

## Creating a form

```ts
import { createForm, required, minLength, email } from 'streetui';

const form = createForm<{ displayName: string; contactEmail: string }>({
  initialValues: { displayName: '', contactEmail: '' },
  validators: {
    displayName: [required(), minLength(2)],
    contactEmail: [required(), email()],
  },
});
```

Built-in validators include `required`, `minLength`, `maxLength`, `email`, and
`pattern`. A validator is a function, so you can write your own with the same
shape and add it to the array.

## Field state

`form.field(name)` returns a handle whose pieces are all reactive:

```ts
const name = form.field('displayName');

name.value;       // Signal<string> — two-way bindable
name.error;       // ReadonlySignal<string | undefined> — synchronous verdict
name.asyncError;  // ReadonlySignal<string | undefined> — asynchronous verdict
name.pending;     // ReadonlySignal<boolean> — an async check is in flight
name.valid;       // ReadonlySignal<boolean>
name.touched;     // ReadonlySignal<boolean>
name.dirty;       // ReadonlySignal<boolean>
name.setValue('Ada');
name.markTouched();
name.reset();
```

`error` is the **synchronous** verdict only, so `form.valid` stays a plain
boolean signal that never waits on I/O. Display `name.error ?? name.asyncError`
to show either kind, and treat `name.pending` as "checking…". Asynchronous
verdicts that have not settled yet are absent from `form.errors`.

The form as a whole exposes `form.valid` (a `ReadonlySignal<boolean>`),
`form.submit()`, `form.reset()`, and `form.dispose()`.

## Field value types

A field's type is derived from the form's own `T`: `Field<V = string>`. A string
field is still `Signal<string>`, so existing `createForm<{ name: string }>` call
sites need no changes, while a boolean or array field keeps its real type:

```ts
import { createForm, maxLength, type SyncValidator } from 'streetui';

const mustAgree: SyncValidator<boolean> = (v) => (v ? undefined : 'Please agree');

const form = createForm<{ bio: string; notify: boolean; tags: string[] }>({
  initialValues: { bio: '', notify: true, tags: [] },
  validators: {
    bio: maxLength(280),
    notify: mustAgree,
  },
});

form.field('bio').value;    // Signal<string>
form.field('notify').value; // Signal<boolean>
form.field('tags').value;   // Signal<string[]>
```

### Named interfaces are supported

The constraint is structural: `T extends FormModel` where `FormModel = object`,
so a normal `interface` works with **no index signature** and no `any`:

```ts
interface Profile {
  displayName: string;
  bio: string;
}

const profile = createForm<Profile>({
  initialValues: { displayName: '', bio: '' },
});
```

`FormValues` remains exported as `Record<string, unknown>` for helper signatures
that genuinely want a loose record — the factory does not constrain on it.

### `ReturnType<typeof createForm>` is not portable

TypeScript instantiates an unapplied generic signature with its **constraint**,
not its default, so `ReturnType<typeof createForm>` is `Form<object>`. Because
`Form<T>` is invariant in `T` (through `field()`'s generic parameter), a
`Form<Profile>` is not assignable to it, and fields read through the unbound type
lose precision (`Field<unknown>` rather than `Field<string>`). Name the model
explicitly instead:

```ts
import type { Form } from 'streetui';

let active: Form<Profile> | null = null;
```

The built-in string validators (`required()`, `minLength()`, …) return a
`SyncValidator<string>` and stay type-compatible with `Validator<string>`. For a
non-string field, write a validator typed for that value
(`SyncValidator<boolean>`, `SyncValidator<string[]>`, …) — the built-ins are
string-only by design, so passing `required()` to a `boolean` field is a type
error rather than a runtime surprise.

## Binding fields in the DSL

Bind an input to a field's `value` signal with `bind`. Show a validation message
conditionally with `when`, and disable submit until the form is valid with a
reactive `disabled`:

```ts
import { derived } from 'streetui';

s.form('settings-form', (f) => {
  const name = form.field('displayName');
  const contact = form.field('contactEmail');

  f.input({ id: 'displayName', bind: name.value, placeholder: 'display name' });
  f.when(derived(() => name.touched.get() && !name.valid.get()), (b) =>
    b.text(derived(() => name.error.get() ?? ''), { id: 'displayName-error' }));

  f.input({ id: 'contactEmail', bind: contact.value, type: 'email', placeholder: 'email' });
  f.when(derived(() => contact.touched.get() && !contact.valid.get()), (b) =>
    b.text(derived(() => contact.error.get() ?? ''), { id: 'contactEmail-error' }));

  f.button('Save', { id: 'settings-save',
    disabled: derived(() => !form.valid.get()), onClick: () => void form.submit() });
  f.button('Reset', { id: 'settings-reset', onClick: () => form.reset() });
}, { id: 'settings-form' });
```

`bind` is two-way: typing updates `name.value`, and calling `name.setValue(...)`
updates the input. If you prefer one-way control, pass `value` + `onInput`
instead of `bind`. `textarea()` and `select()` are controlled-only (`value` +
`onChange`) — see below.

## Controls

Every control is a graph node rendered through the normal mount/hydrate/SSR
pipeline; none of them inject HTML. `checkbox()` and `radio()` are composites
(`<label><input …/><span>label</span></label>`) so they have an accessible name
without id juggling.

### textarea

The value is the element's text content — never a `value` attribute, which is
invalid for `<textarea>` — and the renderer re-asserts the `.value` property so
live state matches server-rendered markup.

```ts
f.label('Bio', { for: 'bio' });
f.textarea({
  id: 'bio',
  rows: 4,
  maxLength: 280,
  value: derived(() => form.field('bio').value.get()),
  onChange: (value) => form.field('bio').setValue(value),
});
```

### select and option

`select()` takes **child `option()` nodes** through a builder callback. `option`
requires a `value`; its label is the option text. The `change` payload is a
`string`, or `string[]` when `multiple` is set.

```ts
f.label('Visibility', { for: 'visibility' });
f.select((sel) => {
  sel.option('Public', { value: 'public' });
  sel.option('Members only', { value: 'members' });
  sel.option('Private', { value: 'private' });
}, {
  id: 'visibility',
  value: form.field('visibility').value,
  onChange: (value) => form.field('visibility').setValue(value),
});
```

### checkbox and radio

Both take a visible label plus a bindable `checked`; the `change` payload is a
boolean.

```ts
f.choice('Email me product updates', {
  id: 'notify-email',
  name: 'notifyEmail',
  checked: form.field('notifyEmail').value,
  onChange: (checked) => form.field('notifyEmail').setValue(checked),
});
f.radio('Weekly digest', {
  name: 'digest',
  value: 'weekly',
  checked: derived(() => form.field('digest').value.get() === 'weekly'),
  onChange: () => form.field('digest').setValue('weekly'),
});
```

`f.choice(...)` is the checkbox builder (`choice` is the name; `checkbox` is the
node type). Radios that share a `name` form a group natively.

### label

`label()` has two forms, disambiguated by the content argument. Pass text (or a
text signal) for a bare label, or a builder callback to fill the label with
arbitrary content; `for` associates it with a control's `id`:

```ts
f.label('Email', { for: 'contactEmail' });          // text form
f.label((l) => { l.text('Email'); l.link('help', { href: '/help' }); }); // builder form
```

## Async validation

A validator may return `string | undefined` or `Promise<string | undefined>`.
Asynchronous checks are tracked per field with last-run-wins supersession: a slow
earlier check can never overwrite a newer verdict, and a check that resolves after
`dispose()`/`reset()` is ignored.

```ts
const usernameTaken = async (value: string) => {
  const taken = await api.isTaken(value);
  return taken ? 'That username is taken' : undefined;
};

const form = createForm<{ username: string }>({
  initialValues: { username: '' },
  validators: { username: [required(), usernameTaken] },
});
```

Programmatic writes (`setValues`, `reset`) do not start async checks; `submit()`
recomputes them for the current values before deciding. A rejected validator is
treated as a validation failure (`'Validation failed'`), never as a form crash.

## Submission lifecycle

`submit()` touches every field, awaits any in-flight async validation, and then
either fails validation or runs `onSubmit`. `form.status` moves through
`'idle'` → `'submitting'` → `'success'` (or `'error'`), plus
`'validationFailed'` when the values are invalid — in that case `onSubmit` does
not run, entering `'submitting'` is skipped, and field errors are surfaced.

```ts
const result = await form.submit();
if (result.ok) {
  // result.values is the typed, validated snapshot
} else if (result.reason === 'invalid') {
  // field errors are already populated
} else {
  // result.error holds the thrown onSubmit error; form.submitError mirrors it
}
```

`SubmitResult` is a discriminated union, so ignoring the return value still
compiles. Concurrent `submit()` calls share the one in-flight run — `onSubmit`
executes exactly once and every caller sees the same result. A form with only
synchronous validators enters `'submitting'` synchronously.

## Input attributes

`input()` writes native form attributes straight onto the element, so inputs
work with `FormData`, browser autofill, and password managers:

```ts
f.input({
  id: 'contactEmail',
  bind: contact.value,
  type: 'email',
  name: 'email',            // participates in FormData / autofill
  required: true,           // boolean attribute
  autoComplete: 'email',
  inputMode: 'email',
  min: 0, max: 100, step: 1, // numeric inputs
});
```

All of these are optional and additive; `name` maps to the `name` attribute,
`autoComplete` to `autocomplete`, and `inputMode` to `inputmode`. A statically
set `disabled: true` is applied at first paint and in server-rendered HTML, not
only after the bound signal changes.

## Dirty comparison

`dirty` compares the current value with the initial value. Strings, numbers, and
booleans compare with `Object.is`; flat arrays compare by length and element
equality, so re-setting an equal array does not mark the field dirty. Nested
objects still compare by identity — construct a new object only when it really
changed, or track that change yourself.

## Field isolation

Because each field's DOM binds to that field's signals, typing in one field
updates only that field's nodes. The performance app proves this with DOM
mutation instrumentation: typing into `displayName` leaves the `contactEmail`
input's DOM `value` and its signal untouched, and touches only the regions the
edited field owns. See `formsFieldIsolation` in
[`streetui-node.json`](../benchmarks/results/v1.3/streetui-node.json) — the
unrelated input is verified unchanged at the DOM level, not merely assumed.

This falls out of the reactive model rather than being a special form
optimization: there is no form-wide re-render to avoid in the first place.

## Cleanup

Call `form.dispose()` when the form's owner unmounts to release its internal
subscriptions. In the performance app the route/app teardown does this alongside
disposing the resource.

Next: [Data](./data.md).
