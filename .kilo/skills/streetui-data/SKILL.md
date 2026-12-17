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
- `resource.data` is a **`Signal<T | undefined>`** — read it with `.get()` in component logic or bind it directly in the DSL (e.g. `.text(data.map(d => d?.name ?? ''))`).
- Use `readState()` on the server to serialize resource state; seed resources on the client with `initialData`.
- **Never** fetch data during `streetui.app()` setup — use `resource()` or `effect()` in a mounted component.

## Step-by-Step

### resource() placement — inside components, not app setup

Always create `resource()` calls inside a component or page section callback. Creating them during `streetui.app()` setup (top-level, before any component scope) causes them to fire before the DOM is ready and before component lifecycle events have run.

```typescript
// ✗ WRONG — resource created during app setup
const app = streetui.app({ name: 'my-app' });
const usersResource = resource<User[]>(fetchUsers); // too early!
app.page('users', (page) => { /* ... */ });

// ✓ CORRECT — resource created inside the page (mount-time scope)
const app = streetui.app({ name: 'my-app' });
app.page('users', (page) => {
  const usersResource = resource<User[]>(fetchUsers); // correct placement
  const { data, loading, error, reload } = usersResource();
  page.text(loading.map(l => l ? 'Loading...' : ''));
  page.text(data.map(d => d?.map(u => u.name).join(', ') ?? ''));
});
```

### resource() — async data with reactive state

```typescript
import { derived, resource } from 'streetui';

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
    s.text(derived(() => error.get()?.message ?? 'Error'));
    s.button('Retry', { on: { click: () => reload() } });
  } else if (data.get()) {
    s.heading(data.map(d => d.name), { level: 2 });
    s.text(data.map(d => d.email));
  }
});
```

### mutation() — write operations

```typescript
// Continuation: assumes a `User` type from your app module.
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
// Continuation: assumes a `User` type from your app module.
import { createClient } from 'streetui';

const api = createClient({ baseUrl: '/api' });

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
// Multi-file example: SERVER (src/server.ts) and CLIENT (src/main.ts) are two
// separate modules — shown together for brevity. Continuation: assumes
// `userResource` and `compiled` from your app module.
import { renderToString, readState, ServerDOMAdapter } from 'streetui/server';

const userData = userResource(42);
userData.ensure(); // triggers loader synchronously
const html = renderToString(compiled);
const initialData = readState(new ServerDOMAdapter(), container); // read the state island for the client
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

<!-- M29: added based on M28 task-07 evidence -->
## Common Failure Patterns (M28 task-07)

M28 task-07 recordings show three consistent failures: `07-loading-error`, `07-reload`, and `07-ssr-seed`. Agents used `resource()` correctly but omitted the loading/error UI branches, the reload button, and SSR seeding.

### Always render all three resource states

```typescript
page.section('users', (s) => {
  const { data, loading, error, reload } = userResource();

  // 1. Loading state
  s.section('loading', (l) => {
    // show only while loading
    l.text(derived(() => loading.get() ? 'Loading...' : ''));
  });

  // 2. Error state with reload button
  s.section('error', (e) => {
    e.text(derived(() => error.get()?.message ?? ''));
    e.button('Retry', {
      on: { click: () => reload() },  // ← reload() required
    });
  });

  // 3. Data state
  s.section('list', (l) => {
    // render from data.get()
  });
});
```

### reload() is a function, not a signal

`reload()` triggers a fresh fetch; it must be called, not observed. Assign it from destructuring and call it in a click handler:

```typescript
const { reload } = userResource();
s.button('Refresh', { on: { click: () => reload() } });
```

### SSR seeding: serializeState() on server, readState() on client

Without seeding, the client refetches data already loaded on the server. The correct sequence:

```typescript
// Multi-file example: SERVER (src/server.ts) and CLIENT (src/main.ts).
// Multi-file example: SERVER (src/server.ts) and CLIENT (src/main.ts) are two
// separate modules — shown together for brevity. Continuation: assumes
// `userResource` and `compiled` from your app module.
// SERVER (src/server.ts)
import { renderToString, serializeState } from 'streetui/server';

const userRef = userResource();
userRef.ensure(); // eagerly load
const html = renderToString(compiled);
const state = serializeState({ users: userRef.data.get() });
// embed state in HTML

// CLIENT (src/main.ts) — read state BEFORE mounting/hydrating. Continuation: assumes `userResource` and `compiled` from your app module.
import { readState } from 'streetui/server';
const initialData = readState(domAdapter, container);
const userRef = userResource({ initialData: initialData.users });
```

<!-- M29: added based on M28 task-07 evidence -->
## resource().refetch() — Explicit Reload

M28 task-07 recordings show that agents omit an explicit reload control (`07-reload` criterion), leaving the UI with no mechanism to refresh data. Use `resource.refetch()` (the method is named `refetch`, not `reload`) to trigger an on-demand load:

```typescript
const usersResource = resource<User[]>(async () => {
  const response = await fetch('/api/users');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<User[]>;
});

page.button('Refresh', {
  id: 'reload-users',
  on: { click: () => { void usersResource.refetch(); } },
});
```

`refetch()` returns a `Promise<void>`. It keeps the current `data` visible (there is no flash to loading state) until the new data resolves.

### asyncBoundary — the preferred loading/error container

M28 recordings also failed `07-loading-error` by not rendering distinct loading and error UI. Use `asyncBoundary` to cover all three states from one call:

```typescript
page.asyncBoundary('users-state', usersResource, {
  loading: (content) => content.text('Loading…', { id: 'users-loading' }),
  error: (content, err, retry) => {
    content.text(`Error: ${err instanceof Error ? err.message : String(err)}`);
    content.button('Try again', { on: { click: () => retry() } });
  },
  success: (content) => {
    content.listOf('rows', usersResource.data, (user, _i, row) => {
      row.text(user.name);
    });
  },
});
```

## SSR Seeding — serializeState() / readState()

M28 task-07 recordings consistently missed `07-ssr-seed` by not serializing server-loaded data for the client. The two-step pattern is:

**Server entry** — serialize after rendering:

```typescript
import { renderToString, renderStyles, serializeState } from 'streetui/server';
import { compiled } from './app';

// Eagerly load resources
await usersResource.refetch();

const html = renderToString(compiled);
const styles = renderStyles();
const state = serializeState({ users: usersResource.data.peek() });

console.log(`<!DOCTYPE html><html><head>${styles}</head><body>
  <div id="app">${html}${state}</div>
  <script type="module" src="/src/main.ts"></script>
</body></html>`);
```

**Client entry** — read state before mounting:

```typescript
import { BrowserDOMAdapter, createRenderer } from 'streetui';
import { readState } from 'streetui/server';
import { compiled } from './app';

const dom = new BrowserDOMAdapter();
const container = document.getElementById('app')!;
const initialData = readState(dom, container);  // must be before hydrate/mount

const renderer = createRenderer({ domAdapter: dom });
renderer.mount(compiled, container);
```

Call `readState()` **before** mounting — mounting removes surplus container children including the state `<script>` island.

## Related Skills

- streetui-reactivity
- streetui-forms
- streetui-ssr-hydration