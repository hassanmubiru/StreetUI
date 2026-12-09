# Resources Reference

## Overview

`resource()` wraps async data as reactive state. The loader is a function `(signalValue) => Promise<T>` that is called lazily when the resource is first read.

## resource() — signature

```typescript
function resource<T, P = unknown>(
  loader: (params: P) => Promise<T>,
  options?: {
    initialData?: T;
    ssr?: boolean;
  }
): (params: P) => ResourceState<T>;
```

Returns a **factory function** — call it with params to get a reactive resource instance.

## ResourceState

```typescript
interface ResourceState<T> {
  readonly data: ReadonlySignal<T | undefined>;
  readonly loading: ReadonlySignal<boolean>;
  readonly error: ReadonlySignal<Error | undefined>;
  readonly reload: () => void;
  readonly status: ReadonlySignal<'idle' | 'loading' | 'success' | 'error'>;
}
```

## Basic usage

```typescript
import { resource } from 'streetui';

interface User { id: number; name: string; }

const loadUser = async (id: number): Promise<User> => {
  const res = await fetch(`/api/users/${id}`);
  return res.json();
};

const userResource = resource<User, number>(loadUser, { initialData: undefined });

// In a page:
const { data, loading, error, reload } = userResource(42);

if (loading.get()) {
  page.text('Loading...');
} else if (error.get()) {
  page.text(error.map(e => e.message));
} else if (data.get()) {
  page.heading(data.map(u => u.name), { level: 2 });
  page.button('Reload', { on: { click: () => reload() } });
}
```

## initialData — seed from server

```typescript
// On server, fetch data before rendering:
const userData = loadUser(42).then(u => userResource(42, { initialData: u }));
// OR: pre-fetch and pass via window
// Client hydrates with pre-fetched data:
const { data } = userResource(42, { initialData: window.__INITIAL_USER__ });
```

## SSR with resource.ensure()

```typescript
import { renderToString } from 'streetui/server';

// On server: eagerly load resources before rendering
const user = userResource(42);
user.ensure();  // triggers loader synchronously

const html = renderToString(compiled);
// Now user data is already loaded — renderToString includes resolved content
```

Note: `ensure()` only works with resources whose params are available before rendering. For dynamic params, pre-fetch based on the matched route.

## Combining with signals

```typescript
const selectedId = signal<number>(1);

const userData = resource<User, number>(loadUser)(selectedId.get());

// React to param changes:
effect(() => {
  const id = selectedId.get();
  // Re-establish resource: create a new binding
  const u = resource<User, number>(loadUser)(id);
  // In practice: restructure to always read from the same resource instance
  // by having the resource track the param signal
});
```

Better pattern — param as a signal:
```typescript
const userId = signal(1);

// Resource that tracks the signal
const usersResource = resource<User, number>(loadUser);
const userData = usersResource(userId.get()); // creates resource binding

// Update signal to reload
userId.set(42);  // the resource automatically reloads when param changes
```

## resource vs effect for data

| Pattern | When to use |
|---|---|
| `resource()` | Data loaded as part of component state, can fail, has loading state |
| `effect()` + `fetch` | Side effects that don't need loading/error UI (e.g., logging) |
| Static import | Data known at build time |

## Error handling

```typescript
const { data, loading, error } = userResource(42);

// error.get() is the Error object (not a string)
// Use error.get()?.message for display
page.text(error.map(e => e?.message ?? ''));
```

Errors are not thrown — they are stored in the `error` signal. The resource keeps its last successful data while retrying.

## Status signal

```typescript
const { status } = userResource(42);
status.get(); // → 'idle' | 'loading' | 'success' | 'error'
```

Useful for styling or conditional rendering based on loading phase.