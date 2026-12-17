---
name: streetui-forms
description: Teach agents to build and validate forms in StreetUI using createForm(), validators (required, email, minLength, etc.), field bindings, submission handling, async validation, and error display. Triggers when user asks about forms, validation, field typing, form submission, or error handling.
---

# StreetUI — Forms

## When This Skill Applies

- User asks about creating forms, validation, or form submission
- User asks about field types, bindings, or error messages
- User asks about async validation or custom validators
- User asks about form state (`dirty`, `touched`, `valid`, `submitting`)

## Key Concepts

StreetUI forms are built with `createForm()` and are fully reactive — every piece of form state (`values`, `errors`, `touched`, `dirty`, `valid`, `submitting`) is a signal. Field values bind to `Signal<string>` or typed signals; the renderer handles the two-way binding.

```typescript
import { createForm, derived, required, email, minLength } from 'streetui';
```

Named TypeScript interfaces are used for form models — **not** index signatures (StreetUI's type system uses structural types, not index signatures).

## Ground Rules

- Define a **named TypeScript interface** for form values: `interface RegistrationForm { email: string; password: string; }`
- Use `required`, `email`, `minLength`, `maxLength`, `pattern` validators — all return `SyncValidator<string>`.
- Pass validators as a record keyed by field name in `FormConfig.validators`.
- **Never** use `ReturnType<typeof createForm>` as a form type — name the model explicitly: `Form<MyForm>`.
- Async validators are supported but run in the background; track with `field.pending` and `field.asyncError`.

## Step-by-Step

### 1. Define the form model interface

```typescript
interface ContactForm {
  name: string;
  email: string;
  message: string;
}
```

### 2. Create the form

```typescript
const form = createForm<ContactForm>({
  initialValues: {
    name: '',
    email: '',
    message: '',
  },
  validators: {
    name: [required('Name is required')],
    email: [required('Email is required'), email('Enter a valid email')],
    message: [required('Message is required'), minLength(10, 'At least 10 characters')],
  },
  onSubmit: async (values) => {
    await fetch('/api/contact', {
      method: 'POST',
      body: JSON.stringify(values),
    });
  },
});
```

### 3. Render field bindings

```typescript
app.page('contact', (page) => {
  page.section('form', (s) => {
    // Name field
    s.label('Name', (l) => {
      l.input({ bind: form.field('name').value, id: 'name' });
    });
    // Show error if any
    s.text(derived(() => form.errors.get().name ?? ''));

    // Email field
    s.label('Email', (l) => {
      l.input({ type: 'email', bind: form.field('email').value, id: 'email' });
    });
    s.text(derived(() => form.errors.get().email ?? ''));

    // Message textarea
    s.label('Message', (l) => {
      l.textarea({ bind: form.field('message').value, id: 'message', rows: 4 });
    });
    s.text(derived(() => form.errors.get().message ?? ''));

    // Submit button (disabled while submitting or invalid)
    const canSubmit = derived(() => form.valid.get() && !form.submitting.get());
    s.button('Send', {
      type: 'submit',
      disabled: !canSubmit.get(),
      on: { click: () => form.submit() },
    });
  });
});
```

### 4. Async validation

Async validators are functions with signature `(value: string) => Promise<string | undefined>`. Return a string as the error message; return `undefined` to indicate the field is valid:

```typescript
const form = createForm<{ username: string }>({
  initialValues: { username: '' },
  validators: {
    username: [
      required(),
      // Async validator: return string = error, undefined = valid
      async (value): Promise<string | undefined> => {
        const exists = await checkUsernameAvailable(value);
        return exists ? 'Username taken' : undefined;
      },
    ],
  },
});

// Track async state
const usernameError = derived(() => {
  const f = form.field('username');
  return f.pending.get() ? 'Checking...' : (f.asyncError.get() ?? f.error.get() ?? '');
});
```

### Form state signals

| Signal | Type | Description |
|---|---|---|
| `form.values` | `ReadonlySignal<T>` | Current form values |
| `form.errors` | `ReadonlySignal<Partial<Record<K, string>>>` | Per-field errors |
| `form.valid` | `ReadonlySignal<boolean>` | True when all fields valid |
| `form.dirty` | `ReadonlySignal<boolean>` | True when any field changed |
| `form.submitting` | `ReadonlySignal<boolean>` | True during `onSubmit` |
| `form.submitted` | `ReadonlySignal<boolean>` | True after successful submit |
| `form.status` | `ReadonlySignal<SubmitStatus>` | `'idle'|'submitting'|'success'|'error'|'validationFailed'` |

### Field helpers

```typescript
const nameField = form.field('name');
nameField.setValue('Alice');          // programmatic set
nameField.markTouched();               // mark as touched
nameField.reset();                      // restore initial value
```

## Common Mistakes

- **Using `ReturnType<typeof createForm>`** as a type — name the model explicitly: `Form<MyForm>`.
- **Not displaying async validation state** — always check `field.pending` before showing `field.asyncError`.
- **Missing `required`** as the first validator — validators run in order; first error wins.
- **Calling `submit()` without awaiting** — `submit()` returns a `Promise<SubmitResult<T>>`; you can await it.
- **Not handling `submitError`** — check `form.submitError.get()` for submission-level errors.

## Real API References

- [Forms handbook](../../../docs/handbook/08-forms.md)
- [Validators reference](references/validators.md)
- [Async validation reference](references/async-validation.md)
- Public exports: `createForm`, `required`, `email`, `minLength`, `maxLength`, `pattern`, `Field`, `Form`, `SyncValidator`, `AsyncValidator`

<!-- M29: added based on M28 task-06 evidence -->
## Form Error-State Patterns

M28 task-06 recordings show repeated `06-signal-state` failures: agents manually tracked errors with local signals instead of using `form.errors`, and TypeScript errors (`06-ts-clean`) followed because index-signature types broke the structural generics. The fix is to always use the form's own signal accessors.

### Always use form signals, not local state

Errors, submission state, and validity are all reactive signals on the form. Do not shadow them with local `signal()` calls:

```typescript
// ✗ WRONG — duplicates state the form already tracks
const errorMsg = signal('');
// ... later ...
errorMsg.set('Name is required');

// ✓ CORRECT — the form already has these
const nameError = derived(() => form.errors.get().name ?? '');
const isSubmitting = form.submitting;
const isValid = form.valid;
```

### Render error state from form.errors

```typescript
page.section('form', (s) => {
  s.label('Name', (l) => {
    l.input({ bind: form.field('name').value, id: 'name' });
  });
  // form.errors is a ReadonlySignal<Partial<Record<K, string>>>
  // Use derived() to map it to the per-field message
  s.text(derived(() => form.errors.get().name ?? ''));

  s.button('Submit', {
    type: 'submit',
    on: { click: () => form.submit() },
  });
});
```

### TypeScript: use a named interface, not an index signature

The form generic `Form<T>` works with structural named interfaces. Index signatures (`[key: string]: string`) bypass the structural constraint and cause type errors:

```typescript
// ✗ WRONG — index signature breaks structural generics
interface BadForm { [key: string]: string; }

// ✓ CORRECT — named fields
interface ContactForm {
  name: string;
  email: string;
  message: string;
}
const form = createForm<ContactForm>({ ... });
```

## Related Skills

- streetui-reactivity
- streetui-components
- streetui-data