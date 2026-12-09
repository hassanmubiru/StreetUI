---
name: streetui-data
description: Teach agents to fetch and manage asynchronous data in StreetUI using resource(), mutation(), and createClient(). Covers loading states, error handling, optimistic updates, and data integration with the reactivity system. Triggers when user asks about data fetching, API calls, async data, or resource management.
---

# StreetUI — Data

## When This Skill Applies

- User asks about fetching data, API calls, or HTTP requests
- User asks about loading states, error handling, or data loading indicators
- User asks about mutations, optimistic updates, or write operations
- User asks about combining data with the signal system

## Key Concepts

StreetUI data primitives are signal-based: `resource()` wraps async data as reactive state; `mutation()` wraps write operations; `createClient()` creates an HTTP client with typed request/response. All integrate with the signal system — loading and error states are `Signal<boolean>` / `Signal<Error | undefined>`.

```typescript
import { resource, mutation, createClient } from 'streetui';
```

## Ground Rules

- Resources are created with a **loader function** — not a promise directly. The loader is called lazily when the resource is first read.
- `resource()` state is: `{ data, loading, error, reload }` — all are signals.
- Use `readState()` on the server to serialize resource state; seed resources on the client with `initialData`.
- **Never** fetch data during `streetui.app()` setup — use `resource()` or `effect()` in a mounted component.

## Step-by-Step

### resource() — async data with reactive state

```typescript
import { signal, resource } from 'streetui';

interface User { id: number; name: string; email: string; }

const userResource = resource<User>(async (id) => {
  const response = await fetch(`/api/users/${id}`);
  if (!response.ok) throw new Error('Failed to load user');
  return response.json() as Promise<User>;
});

// In a page:
page.section('user-profile', async (s) => {
  // resource() reads the loader lazily; call reload to trigger
  const { data, loading, error, reload } = userResource(42);

  if (loading.get()) {
    s.text('Loading...');
  } else if (error.get()) {
    s.text(signal.map(error, e => e?.message ?? 'Error'));
    s.button('Retry', { on: { click: () => reload() } });
  } else if (data.get()) {
    s.heading(data.map(d => d.name), { level: 2 });
    s.text(data.map(d => d.email));
  }
});
```

### mutation() — write operations

```typescript
import { mutation } from 'streetui';

const updateUser = mutation(async (id: number, patch: Partial<User>) => {
  const response = await fetch(`/api/users/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return response.json() as Promise<User>;
});

// Usage in event handler:
const handleSave = async () => {
  updateUser.run(42, { name: 'Alice' });
};
```

### createClient() — typed HTTP client

```typescript
import { createClient } from 'streetui';

const api = createClient({ baseURL: '/api' });

// GET
const users = await api.get<User[]>('/users');

// POST
const newUser = await api.post<User>('/users', { name: 'Bob', email: 'bob@example.com' });
```

### Combining with forms

```typescript
const form = createForm<{ name: string; email: string }>({ ... });

const saveUser = mutation(async (values) => {
  await api.post('/users', values);
});

page.button('Save', {
  on: {
    async click() {
      const result = await form.submit();
      if (result.ok) {
        await saveUser.run(result.values);
      }
    },
  },
});
```

### Server-side rendering with resource

On the server, call `resource.ensure()` to eagerly load:
```typescript
import { renderToString, readState } from 'streetui/server';

const userData = userResource(42);
userData.ensure(); // triggers loader synchronously
const html = renderToString(compiled);
const serializedState = readState(); // serialize resource state for client
```

On the client, seed with `initialData`:
```typescript
const userResource = resource<User>(loader, { initialData: window.__INITIAL_DATA__.user });
```

## Common Mistakes

- **Creating resources during app description** — resources should be created at module scope or in mounted components, not inside `streetui.app()`.
- **Not handling loading/error states** — always check `loading` and `error` signals before rendering data.
- **Forgetting `resource.ensure()` on the server** — SSR won't include resource data without it.
- **Not using `initialData` on hydration** — the client will refetch data already loaded on the server.

## Real API References

- [Async data handbook](../../../docs/handbook/06-data.md)
- [Resources reference](references/resources.md)
- [Mutations reference](references/mutations.md)
- Public exports: `resource`, `mutation`, `createClient`

## Related Skills

- streetui-reactivity
- streetui-forms
- streetui-ssr-hydration