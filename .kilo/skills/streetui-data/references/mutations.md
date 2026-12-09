# Mutations Reference

## Overview

`mutation()` wraps write operations (POST, PUT, PATCH, DELETE) with reactive state tracking. Unlike `resource()`, mutations don't track loading state — they expose a `run()` method and reactive `status`/`data` signals.

## mutation() — signature

```typescript
function mutation<TInput, TResult>(
  mutator: (input: TInput) => Promise<TResult>,
  options?: {
    onSuccess?: (result: TResult) => void;
    onError?: (error: Error) => void;
  }
): Mutation<TInput, TResult>;
```

## Mutation API

```typescript
interface Mutation<TInput, TResult> {
  run(input: TInput): Promise<TResult>;   // execute the mutation
  readonly status: ReadonlySignal<'idle' | 'running' | 'success' | 'error'>;
  readonly result: ReadonlySignal<TResult | undefined>;
  readonly error: ReadonlySignal<Error | undefined>;
  readonly pending: ReadonlySignal<boolean>;
}
```

## Basic usage

```typescript
import { mutation } from 'streetui';

const updateUser = mutation<{ id: number; patch: Partial<User> }, User>(
  async ({ id, patch }) => {
    const res = await fetch(`/api/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return res.json();
  },
  {
    onSuccess: (updated) => { console.log('Updated:', updated); },
    onError: (err) => { console.error('Update failed:', err); },
  }
);

// Execute
const result = await updateUser.run({ id: 42, patch: { name: 'Alice' } });
```

## Reactive state

```typescript
const saveProfile = mutation(saveProfileFn);

saveProfile.run(profileData);
// OR
saveProfile.run(profileData).then(handleSuccess);

// Check state
if (saveProfile.pending.get()) {
  page.text('Saving...');
} else if (saveProfile.error.get()) {
  page.text('Save failed: ' + saveProfile.error.get()?.message);
}
```

## With forms

```typescript
const form = createForm<RegistrationForm>({ ... });

const submitForm = mutation(async (values) => {
  const res = await fetch('/api/register', {
    method: 'POST',
    body: JSON.stringify(values),
  });
  if (!res.ok) throw new Error('Registration failed');
  return res.json();
});

page.button('Register', {
  on: {
    async click() {
      const result = await form.submit();
      if (result.ok) {
        await submitForm.run(result.values);
      }
    },
  },
});
```

## Optimistic updates

Implement by updating signal state before the mutation resolves:

```typescript
const userName = signal('Alice');

const updateName = mutation(async (name: string) => {
  const res = await fetch('/api/user/name', {
    method: 'PUT',
    body: JSON.stringify({ name }),
  });
  return res.json();
});

// Optimistic update:
const optimistic = async (newName: string) => {
  userName.set(newName);  // immediate UI update
  try {
    await updateName.run(newName);
  } catch (e) {
    userName.set('Alice');  // rollback on error
  }
};
```

## Retry pattern

```typescript
const safeUpdate = mutation(async (data) => {
  let lastError: Error;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await doUpdate(data);
    } catch (e) {
      lastError = e as Error;
      await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));  // backoff
    }
  }
  throw lastError!;
});
```

## createClient — HTTP client factory

```typescript
import { createClient } from 'streetui';

const api = createClient({ baseURL: '/api' });

// GET
const users = await api.get<User[]>('/users');

// POST with typed body
const user = await api.post<User>('/users', { name: 'Bob', email: 'bob@example.com' });

// PATCH
const updated = await api.patch<User>(`/users/${id}`, { name: 'Alice' });

// DELETE
await api.delete(`/users/${id}`);
```

`createClient` returns typed promises. Errors are thrown as `Error` instances (HTTP error responses are not swallowed).