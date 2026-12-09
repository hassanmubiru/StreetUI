# Async Validation Reference

## Overview

StreetUI forms support asynchronous validators alongside synchronous ones. Async validators run in the background after synchronous validation passes. Each field tracks `pending` (正在验证) and `asyncError` states. Last-run-wins ensures a stale async check can never overwrite a newer one.

## Adding async validators

```typescript
import { createForm } from 'streetui';

const form = createForm({
  initialValues: { username: '' },
  validators: {
    username: [
      required('Username is required'),
      minLength(3, 'At least 3 characters'),
      async (value) => {
        const available = await checkUsername(value);
        return available ? undefined : 'Username is already taken';
      },
    ],
  },
});
```

The async validator is just a plain async function. It runs after sync validators pass.

## Field async state

```typescript
const field = form.field('username');

field.pending.get();       // → boolean (true while async validator is in flight)
field.asyncError.get();   // → string | undefined (latest async verdict)
field.error.get();        // → string | undefined (sync error)
field.valid.get();        // → boolean (true when no sync AND no settled async error)
```

## Displaying async validation state

```typescript
import { derived } from 'streetui';

// Show pending indicator and error
const usernameStatus = derived(() => {
  const f = form.field('username');
  if (f.pending.get()) return 'Checking...';
  return f.asyncError.get() ?? f.error.get() ?? '';
});

page.text(usernameStatus);
```

Or in the template:
```typescript
s.text(signal.map(usernameStatus, s => s || ''), { id: 'username-feedback' });
```

## Pending indicator during submission

```typescript
const submitLabel = derived(() => {
  const f = form.field('username');
  return f.pending.get() ? 'Checking availability...' : 'Register';
});
```

## Last-run-wins

Each async validator gets a monotonic run ID. Only the newest in-flight run may write state. A slower earlier check that resolves after a newer one started is discarded:

```typescript
const myRun = ++runId;  // capture current run
pending.set(true);
const settled = doAsyncCheck(value);
settled.then(
  (verdict) => {
    if (disposed || myRun !== runId) return;  // ← stale check, discarded
    asyncError.set(verdict);
    pending.set(false);
  }
);
```

This means typing "alice" and immediately typing "bob" — where "alice" check resolves after "bob" check — results in the correct "bob" error, not a stale "alice" error.

## Async validation on submit

When `form.submit()` is called, all async validators are triggered for the current field values, and the submit waits for all in-flight checks to settle before proceeding:

```typescript
const result = await form.submit();
// If username has an in-flight check, submit waits for it to resolve
// If still invalid after async settles, submit returns { ok: false, reason: 'invalid' }
```

## awaitPendingValidations — explicit wait

```typescript
async function forceValidate() {
  // Trigger all async validators for current values
  for (const name of Object.keys(form.values.peek())) {
    form.field(name).triggerAsync(form.field(name).value.peek());
  }
  // Wait for all in-flight async validators
  await form.awaitPendingValidations?.();
}
```

Note: `awaitPendingValidations` is internal but can be called in advanced scenarios where you need to force validation before an action.

## Timeout for async validators

Implement a timeout in your async validator:

```typescript
async (value: string) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(`/api/validate?value=${value}`, {
      signal: controller.signal,
    });
    const { valid } = await response.json();
    return valid ? undefined : 'Validation failed';
  } catch (e) {
    if (e.name === 'AbortError') return 'Validation timed out';
    return 'Validation error';
  } finally {
    clearTimeout(timeout);
  }
};
```

## Common async validation patterns

```typescript
// Username availability
async (value) => {
  if (value.length < 3) return undefined;  // skip for short values
  const res = await fetch(`/api/check-username?u=${encodeURIComponent(value)}`);
  const { taken } = await res.json();
  return taken ? 'Username taken' : undefined;
}

// Email domain whitelist
async (value) => {
  const domain = value.split('@')[1];
  const res = await fetch(`/api/whitelist?domain=${encodeURIComponent(domain)}`);
  const { allowed } = await res.json();
  return allowed ? undefined : 'Email domain not allowed';
}
```