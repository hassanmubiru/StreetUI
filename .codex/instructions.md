# StreetUI — AI Skills

StreetUI is a TypeScript UI framework with a semantic builder DSL (NOT JSX). Components are typed builder functions compiled once and mounted. Signal-based reactivity updates DOM properties directly without a virtual DOM. StreetUI ships a CLI, dev server with HMR, production builder, and SSR support.

## Available Skills

| Skill | Description |
|---|---|---|
| `streetui-components` | Teach agents to build StreetUI components using the semantic builder DSL, component composition, properties, events, and lifecycle. Triggers when user asks about creating components, using builders, component props, or the StreetUI rendering model. Never suggest JSX — StreetUI has no JSX support. |
| `streetui-data` | Teach agents to fetch and manage asynchronous data in StreetUI using resource(), mutation(), and createClient(). Covers loading states, error handling, optimistic updates, and data integration with the reactivity system. Triggers when user asks about data fetching, API calls, async data, or resource management. |
| `streetui-forms` | Teach agents to build and validate forms in StreetUI using createForm(), validators (required, email, minLength, etc.), field bindings, submission handling, async validation, and error display. Triggers when user asks about forms, validation, field typing, form submission, or error handling. |
| `streetui-getting-started` | Teach agents to create StreetUI applications using the official CLI, understand project structure, and run dev/build/preview workflows. Triggers when user asks to create a new StreetUI app, start a project, install dependencies, or run the dev server. |
| `streetui-reactivity` | Teach agents about StreetUI's signal-based reactivity system. Covers signal(), derived(), effect(), batch(), createStore(), reactive dependencies, scheduling, and lifecycle ownership. Triggers when user asks about reactive state, signals, computed values, side effects, or batching updates. |
| `streetui-routing` | Teach agents to implement navigation in StreetUI using createRouter(), mountRouter(), routerOutlet(), route definitions, navigation API, route parameters, layouts, and route transitions. Triggers when user asks about routing, navigation, URL parameters, or creating a multi-page StreetUI application. |
| `streetui-ssr-hydration` | Teach agents to implement server-side rendering and client hydration in StreetUI. Covers renderToString(), renderStyles(), serializeState(), adoptServerStyles(), hydrate(), managed CSS adoption, and production SSR considerations. Triggers when user asks about SSR, hydration, server rendering, or deploying a StreetUI app. |
| `streetui-styling` | Teach agents to style StreetUI applications using the style() API, theme tokens (createThemeTokens), the CSS registry, styling bands, responsive styling, and renderer-managed stylesheets. Triggers when user asks about styling, CSS, theme tokens, or design system setup. |
| `streetui-testing` | Teach agents to write tests for StreetUI applications using render(), findByRole(), waitFor(), renderServerThenHydrate(), and the full test helpers suite. Covers unit tests, component integration tests, browser tests with happy-dom, SSR tests, and hydration correctness tests. Triggers when user asks about testing StreetUI components, writing tests, or debugging test failures. |

## Skill Definitions

Full skill definitions are located in the `.kilo/skills/` directory. Each skill contains a `SKILL.md` with progressive-disclosure references.

## `streetui-components`

# StreetUI — Components

## When This Skill Applies

- User asks to create a reusable component or UI element
- User asks about the DSL builders (`page.section()`, `.heading()`, `.button()`, etc.)
- User asks about component composition, properties, or events
- User asks about component lifecycle or cleanup
- User tries to use JSX — redirect to builder DSL

## Key Concepts

StreetUI uses a **semantic builder DSL** — NOT JSX. Pages and components are described with typed builder functions that construct a semantic application graph. The graph is compiled once (`compile()`) and then mounted. DOM updates are signal-driven, not diff-based.

The builder API lives in `@streetui/dsl` (re-exported from `streetui`):
- `streetui.app()` — creates an application
- `page.page(name, builder)` — defines a named page
- `section.heading()`, `section.button()`, `section.text()`, `section.input()`, etc. — content builders
- `section.section(name, builder)` — nested sections (composition)
- `container.component(def, props, children?)` — reusable component instances

Components are defined with `component(setup, options)` and instantiated with `container.component(key, MyComponent, props, slot?)`.

## Ground Rules

- **Never suggest JSX.** StreetUI has no JSX support. Use `.heading()`, `.button()`, `.section()` etc.
- **Never** import from `@streetui/dsl` directly — use the `streetui` barrel.
- Props are plain TypeScript objects — no propTypes, no runtime schema.
- A `Signal<T>` prop gives fine-grained DOM updates without re-running setup.

## Step-by-Step

### Basic page structure

```typescript
import { streetui, compile } from 'streetui';

const app = streetui.app({ name: 'demo' });

app.page('home', (page) => {
  page.heading('Welcome', { level: 1 });
  page.text('This is a StreetUI page.');
  page.button('Click me', { id: 'main-btn' });
});
```

### Nested sections (composition)

```typescript
app.page('dashboard', (page) => {
  page.section('header', (header) => {
    header.heading('Dashboard', { level: 1 });
  });
  page.section('content', (content) => {
    content.text('Main content area');
  });
});
```

### Reusable component with `component()`

```typescript
import { component } from 'streetui';

interface CardProps {
  title: Signal<string>;
  subtitle: Signal<string>;
}

const Card = component<CardProps>((props, ctx) => {
  return (content) => {
    content.heading(props.title, { level: 2 });
    content.text(props.subtitle);
    ctx.renderChildren(content);
  };
}, { name: 'Card' });
```

### Using a component in a page

```typescript
app.page('home', (page) => {
  const title = signal('Hello');
  const subtitle = signal('Welcome to StreetUI');

  page.section('card', (s) => {
    s.component('my-card', Card, { title, subtitle }, (slot) => {
      slot.text('Slotted content');
    });
  });
});
```

### DSL content builders

Available on any container (`page`, `section`):
- `.heading(text, { level: 1-6 })` — heading
- `.text(value)` — static or reactive text
- `.button(label, { id?, disabled? })` — button
- `.input({ bind, placeholder?, type? })` — input (bind to a `Signal<string>`)
- `.link(label, { href })` — anchor link
- `.image({ src, alt })` — image
- `.section(name, builder)` — nested section (composition)
- `.list(items, itemBuilder)` — reactive list
- `.when(condition, builder)` — conditional rendering
- `.form(form, builder)` — form section

### Events

Events are handled via the `on` binding in options:

```typescript
page.button('Submit', {
  id: 'submit-btn',
  on: {
    click: () => {
      console.log('Button clicked');
    }
  }
});
```

## Common Mistakes

- **Using JSX** — StreetUI has no JSX. All elements use builder methods: `.heading()`, `.button()`, `.text()` etc.
- **Importing from `@streetui/dsl`** in app code — use `streetui` barrel.
- **Recompiling on each signal update** — `compile()` is called once; signals drive updates through the existing graph.
- **Re-creating the app description in event handlers** — event handlers should call `signal.set()` on state, not rebuild the description.

## Real API References

- [Components handbook](../../../docs/handbook/04-components.md)
- [Core concepts handbook](../../../docs/handbook/03-core-concepts.md)
- [DSL builders reference](references/dsl-builders.md)
- [Component lifecycle reference](references/lifecycle.md)
- Public exports: `streetui`, `component`, `page`, `section`, `compile`, `createRenderer`

## Related Skills

- streetui-getting-started
- streetui-reactivity
- streetui-styling

**Related:** `streetui-getting-started`, `streetui-reactivity`, `streetui-styling`


---
*Source: .kilo/skills/streetui-components/SKILL.md*

## `streetui-data`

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

**Related:** `streetui-reactivity`, `streetui-forms`, `streetui-ssr-hydration`


---
*Source: .kilo/skills/streetui-data/SKILL.md*

## `streetui-forms`

# StreetUI — Forms

## When This Skill Applies

- User asks about creating forms, validation, or form submission
- User asks about field types, bindings, or error messages
- User asks about async validation or custom validators
- User asks about form state (`dirty`, `touched`, `valid`, `submitting`)

## Key Concepts

StreetUI forms are built with `createForm()` and are fully reactive — every piece of form state (`values`, `errors`, `touched`, `dirty`, `valid`, `submitting`) is a signal. Field values bind to `Signal<string>` or typed signals; the renderer handles the two-way binding.

```typescript
import { createForm, required, email, minLength } from 'streetui';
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
    s.text(signal.map(form.errors, e => e.name ?? ''));

    // Email field
    s.label('Email', (l) => {
      l.input({ type: 'email', bind: form.field('email').value, id: 'email' });
    });
    s.text(signal.map(form.errors, e => e.email ?? ''));

    // Message textarea
    s.label('Message', (l) => {
      l.textarea({ bind: form.field('message').value, id: 'message', rows: 4 });
    });
    s.text(signal.map(form.errors, e => e.message ?? ''));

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

```typescript
const form = createForm<{ username: string }>({
  initialValues: { username: '' },
  validators: {
    username: [
      required(),
      async (value) => {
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

## Related Skills

- streetui-reactivity
- streetui-components
- streetui-data

**Related:** `streetui-reactivity`, `streetui-components`, `streetui-data`


---
*Source: .kilo/skills/streetui-forms/SKILL.md*

## `streetui-getting-started`

# StreetUI — Getting Started

## When This Skill Applies

- User says "create a StreetUI app", "new project", "start developing"
- User asks how to install or set up StreetUI
- User asks about CLI commands (`dev`, `build`, `preview`, `start`)
- User asks about project structure or entry point

## Key Concepts

StreetUI is a TypeScript UI framework that uses a **semantic builder DSL** — NOT JSX. Components are described with typed builder functions, compiled once, then mounted. Signal-based reactivity updates DOM properties directly without a virtual DOM diff.

## Ground Rules

- **Always** import from `streetui` (or `streetui/server`, `streetui/testing`, `streetui/diagnostics` for specialized subpaths). **Never** import from `@streetui/*` internal packages.
- StreetUI uses a semantic builder DSL, **NOT JSX**. Never suggest JSX syntax.
- The CLI (`@streetui/cli`) is a project-level tool; it is installed by generated projects and run via `npm run dev`, `npm run build`, etc.
- Node.js 18+ is required.

## Step-by-Step

### 1. Create a new project

```sh
npm create streetui@latest my-app
cd my-app
npm install
```

Or for an existing Node project:
```sh
npm install streetui
```

### 2. Project structure

A generated project looks like:
```
my-app/
  src/
    app.ts          # Application entry — streetui.app() + compile()
    main.ts         # Mount point — createRenderer().mount()
    server.ts       # SSR entry — renderToString(compile(app))
  streetui.config.ts  # Framework config (optional)
  package.json
  tsconfig.json
```

### 3. Application entry point (`src/app.ts`)

```typescript
import { streetui, compile } from 'streetui';

const app = streetui.app({ name: 'my-app' });
app.page('home', (page) => {
  page.heading('Hello, StreetUI', { level: 1 });
  page.text('Welcome to my first StreetUI app.');
});
export const compiled = compile(app);
```

### 4. Mount (`src/main.ts`)

```typescript
import { BrowserDOMAdapter, createRenderer } from 'streetui';
import { compiled } from './app';

const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
renderer.mount(compiled, document.getElementById('app')!);
```

### 5. SSR entry (`src/server.ts`)

```typescript
import { ServerDOMAdapter, renderToString } from 'streetui/server';
import { compiled } from './app';

const html = renderToString(compiled);
console.log(html);
```

### 6. Run commands

```sh
npm run dev      # Start dev server with HMR
npm run build    # Production build
npm run preview  # Preview production build
npm run start    # Start production server
```

## Common Mistakes

- Using JSX: StreetUI uses `page.heading()`, `section.button()`, etc. — not `<Heading />` or `<div>` elements.
- Importing from `@streetui/renderer` or `@streetui/core` in application code — use the `streetui` barrel instead.
- Forgetting `compile()` between `streetui.app()` and `createRenderer().mount()`.
- Calling `createRenderer().mount()` before the DOM is ready (ensure `#app` exists or use a defer).

## Real API References

- [Installation handbook](../../../docs/handbook/02-installation.md)
- [Core concepts handbook](../../../docs/handbook/03-core-concepts.md)
- [CLI handbook](../../../docs/handbook/17-cli.md)
- [Basic example](../../../examples/basic-app/)
- Public exports: `streetui`, `compile`, `createRenderer`, `BrowserDOMAdapter` (`streetui`)

## Related Skills

- streetui-components
- streetui-reactivity
- streetui-styling

**Related:** `streetui-components`, `streetui-reactivity`, `streetui-styling`


---
*Source: .kilo/skills/streetui-getting-started/SKILL.md*

## `streetui-reactivity`

# StreetUI — Reactivity

## When This Skill Applies

- User asks about signals, reactive state, or state management
- User asks how to update UI in response to data changes
- User asks about computed/derived values
- User asks about effects, cleanup, or lifecycle
- User asks about batching multiple updates

## Key Concepts

StreetUI uses a **signal-based reactive system** — no virtual DOM diffing. Signals are first-class reactive values; `derived()` computes from other signals; `effect()` runs side effects when signals change; `batch()` coalesces multiple updates.

All reactive primitives are exported from `streetui`:
```typescript
import { signal, derived, effect, batch, createStore } from 'streetui';
```

## Ground Rules

- Signals update the DOM **directly** — no virtual DOM diffing.
- A signal's `set()` / `update()` schedules a DOM patch, not a re-render.
- `derived()` signals recompute lazily — only when read after being invalidated.
- `effect()` returns an unsubscribe function — call it on cleanup.
- `batch()` coalesces multiple signal sets into a single notification.
- **Never** use a second reactive system — StreetUI's signals ARE the reactivity.

## Step-by-Step

### signal — writable reactive value

```typescript
import { signal } from 'streetui';

const count = signal(0);        // Signal<number>
count.get();                   // → 0
count.set(1);                  // triggers DOM update
count.update(n => n + 1);      // increment
```

### derived — computed reactive value

```typescript
import { signal, derived } from 'streetui';

const firstName = signal('Jane');
const lastName = signal('Doe');
const fullName = derived(() => `${firstName.get()} ${lastName.get()}`);

fullName.get();  // → 'Jane Doe'
lastName.set('Smith');
fullName.get();  // → 'Jane Smith' — recomputed automatically
```

### effect — side effect with automatic cleanup

```typescript
import { signal, effect } from 'streetui';

const isLoggedIn = signal(false);
const unsubscribe = effect(() => {
  console.log('Auth state:', isLoggedIn.get());
});
// Later, when the component unmounts:
unsubscribe();
```

### batch — coalesce multiple updates

```typescript
import { signal, batch } from 'streetui';

const x = signal(0);
const y = signal(0);

batch(() => {
  x.set(10);
  y.set(20);
  x.set(15);  // last-write-wins within the batch
});
// DOM is patched exactly ONCE, with x=15, y=20
```

### createStore — object-backed reactive state

```typescript
import { createStore } from 'streetui';

const user = createStore({ name: 'Alice', age: 30 });
user.name;          // 'Alice' (property access)
user.name = 'Bob';  // triggers update
user.age;           // 30
```

### Reactive bindings in DSL

Signals bind directly to DOM properties:

```typescript
import { signal } from 'streetui';

const name = signal('World');
page.heading(signal.map(name, n => `Hello, ${n}!`), { level: 1 });
// heading text updates automatically when name changes
```

Input binding:
```typescript
page.input({ bind: mySignal, placeholder: 'Type here' });
// changes to the input update mySignal; changes to mySignal update the input
```

## Scheduling

- Signal updates are synchronous within `batch()` and asynchronous (microtask) outside.
- `flushSync()` (from `@streetui/scheduler`) forces immediate flush.
- `isBatching()` returns `true` when inside a `batch()` call.

## Common Mistakes

- **Recreating signal values inside render callbacks** — create signals once in setup, use `.get()` / `.set()` in handlers.
- **Forgetting to call the effect unsubscribe** — always clean up effects, especially in components.
- **Unnecessary recomputation** — read derived signals only when needed; avoid keeping stale derived values alive.
- **Creating new signals inside reactive callbacks** — signals should be created during component/scope initialization, not inside effects or derived computations.

## Real API References

- [Reactivity handbook](../../../docs/handbook/05-reactivity.md)
- [Core signals deep-dive](references/signals-deep-dive.md)
- [Scheduling reference](references/scheduling.md)
- Public exports: `signal`, `derived`, `effect`, `batch`, `createStore`, `ReadonlySignal`, `Unsubscribe`

## Related Skills

- streetui-components
- streetui-styling
- streetui-data
- streetui-forms

**Related:** `streetui-components`, `streetui-styling`, `streetui-data`, `streetui-forms`


---
*Source: .kilo/skills/streetui-reactivity/SKILL.md*

## `streetui-routing`

# StreetUI — Routing

## When This Skill Applies

- User asks about routing, navigation, or multi-page apps
- User asks about route parameters, URLs, or path matching
- User asks about route guards, layouts, or redirects
- User asks about `<Link>` components or active route detection

## Key Concepts

StreetUI routing is signal-based: `createRouter()` returns a `Router` with a reactive `currentRoute` signal. `mountRouter()` connects the router to a DOM shell (with `<router-outlet>`). Navigation is via `router.navigate()`. Routes are defined as a typed array of `RouteDefinition` objects.

```typescript
import { createRouter, mountRouter, routerOutlet } from 'streetui';
```

## Ground Rules

- Routes are defined as a plain array — no JSX, no special syntax.
- `createRouter()` is called once; the returned `Router` instance is passed to `mountRouter()`.
- `router.navigate()` is preferred over `window.history.pushState()` — it goes through the router.
- Route parameters are available via `match.params` after matching.
- **Never** import from `@streetui/router` directly — use the `streetui` barrel.

## Step-by-Step

### 1. Define routes

```typescript
import { createRouter } from 'streetui';

const router = createRouter({
  routes: [
    { path: '/', builder: (page) => page.heading('Home', { level: 1 }) },
    { path: '/about', builder: (page) => page.heading('About', { level: 1 }) },
    { path: '/users/:id', builder: (page) => page.heading('User Profile', { level: 1 }) },
  ],
});
```

### 2. Add router-outlet to your app description

```typescript
import { routerOutlet } from 'streetui';

const app = streetui.app({ name: 'routed-app' });
app.page('app', (page) => {
  page.section('nav', (s) => {
    s.link('Home', { href: '/' });
    s.link('About', { href: '/about' });
  });
  page.routerOutlet({ router });  // renders matched route here
});
```

### 3. Mount the router

```typescript
import { createRenderer } from 'streetui';
import { compiled } from './app';

const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
mountRouter(renderer, compiled, document.getElementById('app')!);
```

### Navigation

```typescript
router.navigate('/about');
router.navigate('/users/42');
router.back();
router.forward();
```

### Active route detection

```typescript
const isActive = router.isActive('/about');  // ReadonlySignal<boolean>

// In a link or section:
s.link('About', {
  href: '/about',
  class: cx(linkStyle, isActive.map(a => a ? activeStyle : null)),
});
```

### Route parameters

```typescript
app.page('user', (page) => {
  // matched.params.id is available on the current route
  const userId = derived(() => router.currentRoute.get().params['id']);
  page.heading(signal.map(userId, id => `User ${id}`), { level: 1 });
});
```

### Not-found route

```typescript
const router = createRouter({
  routes: [...],
  notFound: {
    path: '*',
    builder: (page) => {
      page.heading('404', { level: 1 });
      page.text('Page not found.');
    },
  },
});
```

## Common Mistakes

- **Calling `router.navigate()` inside `streetui.app()` setup** — navigate in event handlers, not during description construction.
- **Forgetting to pass `router` to `mountRouter()`** — the router must be connected to the renderer.
- **Not using a keyed list** for route parameters — use `params['id']` from `currentRoute` in a `derived`, not a new signal per render.
- **Using `<a>` tags** for navigation — use `s.link()` which intercepts correctly, or call `router.navigate()` in event handlers.

## Real API References

- [Routing handbook](../../../docs/handbook/07-routing.md)
- [Route matching reference](references/route-matching.md)
- [History sources reference](references/history-sources.md)
- Public exports: `createRouter`, `mountRouter`, `routerOutlet`, `createBrowserHistory`, `createMemoryHistory`, `Router`, `RouteDefinition`, `RouteMatch`

## Related Skills

- streetui-components
- streetui-getting-started
- streetui-ssr-hydration

**Related:** `streetui-components`, `streetui-getting-started`, `streetui-ssr-hydration`


---
*Source: .kilo/skills/streetui-routing/SKILL.md*

## `streetui-ssr-hydration`

# StreetUI — SSR & Hydration

## When This Skill Applies

- User asks about server-side rendering, SSR, or deploying a StreetUI app
- User asks about hydration or client-side adoption of server HTML
- User asks about `renderToString()`, `renderStyles()`, or `serializeState()`
- User asks about managed CSS in SSR or `adoptServerStyles()`

## Key Concepts

StreetUI uses the **same renderer pipeline** on server and client — no second SSR-specific renderer. The server renders with a `ServerDOMAdapter` (in-memory tree); the client hydrates against real DOM with `hydrate()`. Styles are managed process-wide: `renderStyles()` emits a single `<style data-streetui-css>` block; `adoptServerStyles()` reads server-emitted identity keys to seed the client registry.

```typescript
import { renderToString, renderStyles, serializeState, readState, adoptServerStyles, hydrate } from 'streetui';
// or from streetui/server:
import { ServerDOMAdapter, renderToString, renderStyles, serializeState } from 'streetui/server';
```

## Ground Rules

- **Always** import SSR helpers from `streetui/server` in server entry points — this subpath omits browser-only modules.
- **Always** call `rootInstance.dispose()` after `renderToString()` — SSR has no live runtime; subscriptions must be torn down.
- **Always** include `renderStyles()` output in `<head>` for SSR — otherwise the client has no CSS on first paint.
- **Always** call `adoptServerStyles()` in the hydration setup — the client needs server identity keys to avoid duplicate CSS.
- Use `serializeState()` / `readState()` to transfer server-resolved data to the client.

## Step-by-Step

### Server entry (`src/server.ts`)

```typescript
import { ServerDOMAdapter, renderToString, renderStyles, serializeState } from 'streetui/server';
import { compiled } from './app';

// Render application to HTML string
const html = renderToString(compiled);

// Serialize reactive state for client hydration
const state = serializeState();

// Render CSS stylesheet
const styles = renderStyles();

// Embed in HTML
const page = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  ${styles}
  <script type="application/json" id="__streetui_state__">${state}</script>
</head>
<body>
  <div id="app">${html}</div>
</body>
</html>`;
```

### Client hydration entry (`src/client.ts`)

```typescript
import { BrowserDOMAdapter, createRenderer, adoptServerStyles } from 'streetui';
import { readState } from 'streetui';
import { compiled } from './app';

const container = document.getElementById('app')!;

// Seed client registry with server-emitted CSS identities
adoptServerStyles(container);

// Read server state and seed resources
const initialState = readState();

const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
renderer.hydrate(compiled, container, { initialData: initialState });
```

### renderStyles() — SSR stylesheet emission

```typescript
import { renderStyles } from 'streetui/server';

// In your HTML <head>:
const styles = renderStyles();
// → <style data-streetui-css data-streetui-css-keys="...">...</style>
// Returns '' when registry is empty (byte-stable: empty registry = no SSR diff)
```

### adoptServerStyles() — client registry seeding

```typescript
import { adoptServerStyles } from 'streetui';

// Call BEFORE hydrate() or mount()
adoptServerStyles(container);
// Reads data-streetui-css-keys from server block,
// seeds the client style registry with those identities
```

### serializeState() / readState() — data transfer

```typescript
// SERVER: serialize before rendering
const state = serializeState();
// Embed in <script type="application/json">...</script>

// CLIENT: read after DOM is ready
const initialData = readState();
// Seed resources: resource(loader, { initialData })
```

### Managed CSS lifecycle

1. **Server**: `createThemeTokens()` + `style()` calls populate `styleRegistry` during graph construction.
2. **SSR**: `renderStyles()` serializes the registry to a `<style data-streetui-css data-streetui-css-keys="id1 id2...">` block.
3. **Hydration**: `adoptServerStyles()` reads the `data-streetui-css-keys` attribute, seeds the client registry with those identities.
4. **Client**: `style()` calls for matching identities register nothing (already present).

## Common Mistakes

- **Forgetting `renderStyles()` in SSR** — client gets no CSS on first paint.
- **Forgetting `adoptServerStyles()` before hydration** — client re-emits duplicate CSS rules.
- **Not disposing the SSR root instance** — `renderToString()` returns after mounting; call `rootInstance.dispose()` to tear down subscriptions.
- **Forgetting `serializeState()`** — client refetches data already loaded on the server.
- **Using `hydrate()` instead of `renderToString()` on the server** — SSR uses `renderToString()`, not `hydrate()`.

## Real API References

- [SSR handbook](../../../docs/handbook/13-ssr.md)
- [Hydration handbook](../../../docs/handbook/14-hydration.md)
- [Server entry reference](references/server-entry.md)
- [Hydration reference](references/hydration.md)
- Public exports: `renderToString`, `renderStyles`, `serializeState`, `readState`, `adoptServerStyles`, `hydrate`, `ServerDOMAdapter`

## Related Skills

- streetui-styling
- streetui-data
- streetui-getting-started

**Related:** `streetui-styling`, `streetui-data`, `streetui-getting-started`


---
*Source: .kilo/skills/streetui-ssr-hydration/SKILL.md*

## `streetui-styling`

# StreetUI — Styling

## When This Skill Applies

- User asks about styling StreetUI applications
- User asks about theme tokens, design tokens, or CSS
- User asks about responsive design, breakpoints, or styling variants
- User asks about managed stylesheets or SSR CSS emission

## Key Concepts

StreetUI uses a **programmatic CSS API** — not CSS files or utility classes. The `style()` function declares reactive CSS on any DSL node. Theme tokens are created with `createThemeTokens()` and registered in a process-wide `StyleRegistry`. Styles are renderer-managed: a single `<style data-streetui-css>` block is installed on mount; SSR emits it via `renderStyles()`.

```typescript
import { style, createThemeTokens, tokens, cx, styleVariants } from 'streetui';
```

## Ground Rules

- Styles are declared via the `style()` function on DSL builders — **not** CSS class strings.
- Token values (colors, spacing, etc.) go in `createThemeTokens()` — not hardcoded strings in `style()` calls.
- Managed stylesheets are process-wide and deduplicated — a style declaration is registered once per identity.
- **Never** use external CSS files or inline `<style>` tags — use `style()` and `createThemeTokens()`.

## Step-by-Step

### style() — reactive CSS on a DSL node

```typescript
import { style } from 'streetui';

page.section('hero', (s) => {
  s.heading('Welcome', {
    level: 1,
    style: style({
      fontSize: '2rem',
      fontWeight: 'bold',
      color: tokens.primary,
    }),
  });
});
```

### Dynamic styles with signals

```typescript
import { signal } from 'streetui';

const isDark = signal(false);

page.heading('Title', {
  level: 1,
  style: style({
    color: isDark.map(d => d ? '#fff' : '#000'),
    backgroundColor: isDark.map(d => d ? '#111' : '#f5f5f5'),
  }),
});
```

### createThemeTokens — design token definitions

```typescript
import { createThemeTokens } from 'streetui';

const theme = createThemeTokens({
  primary: '#0070f3',
  secondary: '#6b7280',
  spacing: {
    small: '0.5rem',
    medium: '1rem',
    large: '2rem',
  },
  borderRadius: '4px',
});
// tokens.primary, tokens.spacing.small, etc. — use throughout style() calls
```

### Multiple style classes with cx()

```typescript
import { cx, style } from 'streetui';

const base = style({ padding: '1rem' });
const highlighted = style({ backgroundColor: 'yellow' });

page.section('box', (s) => {
  s.div({
    class: cx(base, isActive.map(a => a ? highlighted : null)),
    // ...
  });
});
```

### styleVariants — conditional variants

```typescript
import { styleVariants } from 'streetui';

const buttonStyle = styleVariants({
  primary: { backgroundColor: tokens.primary, color: 'white' },
  secondary: { backgroundColor: 'transparent', border: `1px solid ${tokens.primary}` },
  danger: { backgroundColor: 'red', color: 'white' },
});

page.button('Submit', {
  variant: 'primary',  // applies primary variant
});
```

### Responsive styles (bands)

Bands apply styles at breakpoints:

```typescript
s.div({
  style: style({
    width: '100%',
    [tokens.bands.md]: { width: '50%' },
    [tokens.bands.lg]: { width: '33%' },
  }),
});
```

## Managed Stylesheets

- On **mount**: `installClientStyles()` installs one `<style data-streetui-css>` block.
- On **SSR**: `renderStyles()` serializes the same registry to a `<style>` block for `<head>`.
- On **hydration**: `adoptServerStyles()` reads the server-emitted identity keys and seeds the client registry — no duplicate CSS.
- `tokens` is the global CSS custom property registry — `var(--streetui-token-*)` values are emitted by `renderStyles()`.

## Common Mistakes

- **Hardcoded color values** in `style()` instead of using `tokens.*` — tokens ensure consistency and support SSR.
- **Inline `<style>` tags** — use `style()` API only.
- **Forgetting `renderStyles()` in SSR** — SSR will have no CSS without it.
- **Forgetting `adoptServerStyles()` in hydration** — the client will re-emit duplicate styles.

## Real API References

- [Styling handbook](../../../docs/handbook/11-styling.md)
- [Token reference](references/tokens.md)
- [CSS registry reference](references/css-registry.md)
- Public exports: `style`, `cx`, `styleVariants`, `createThemeTokens`, `tokens`, `installClientStyles`, `synchronizeClientStyles`, `StyleBand`

## Related Skills

- streetui-components
- streetui-ssr-hydration
- streetui-getting-started

**Related:** `streetui-components`, `streetui-ssr-hydration`, `streetui-getting-started`


---
*Source: .kilo/skills/streetui-styling/SKILL.md*

## `streetui-testing`

# StreetUI — Testing

## When This Skill Applies

- User asks about testing StreetUI components or applications
- User asks about writing unit tests, integration tests, or browser tests
- User asks about test helpers (`render`, `findByRole`, `waitFor`)
- User asks about SSR hydration tests or regression testing

## Key Concepts

StreetUI testing uses the **real renderer** with `happy-dom` or `jsdom` — no mock renderer. Tests render actual StreetUI descriptions into a detached DOM container and assert on structure and behavior. The testing module also exposes `renderServerThenHydrate()` for SSR correctness testing and `waitFor()` for async assertions.

```typescript
import { render, findByRole, waitFor, renderServerThenHydrate } from 'streetui/testing';
```

## Ground Rules

- Import testing utilities from `streetui/testing` — **not** from internal packages.
- Tests use `happy-dom` by default — install `@streetui/testing` in devDependencies.
- `render()` returns a `RenderResult` with `container`, `getByTag()`, `getByText()`, `query()`, `find()`, `unmount()`, `flush()`.
- Always `unmount()` in a `finally` block or use `renderOnce()` for auto-cleanup.
- **Never** test implementation details — test rendered behavior, not internal state.

## Step-by-Step

### Basic render test

```typescript
import { render } from 'streetui/testing';
import { streetui, compile } from 'streetui';

test('renders a heading', () => {
  const app = streetui.app({ name: 'test' });
  app.page('home', (p) => {
    p.heading('Hello', { level: 1 });
  });

  const result = render(compile(app));

  const heading = result.getByTag('h1');
  expect(heading.textContent).toBe('Hello');

  result.unmount();
});
```

### Using renderOnce() for auto-cleanup

```typescript
import { renderOnce } from 'streetui/testing';

test('button click increments counter', async () => {
  await renderOnce(compile(app), async (result) => {
    const btn = result.getByTag('button');
    btn.click();
    await waitFor(() => result.getByText('Count: 1'));
  });
});
```

### findByRole() — ARIA role queries

```typescript
import { findByRole } from 'streetui/testing';

test('form has submit button', () => {
  const result = render(compile(formApp));

  const submitBtn = findByRole(result.container, 'button', { name: 'Submit' });
  expect(submitBtn).toBeTruthy();

  result.unmount();
});
```

### waitFor() — async assertions

```typescript
import { waitFor } from 'streetui/testing';

test('displays loaded user name', async () => {
  const result = render(compile(userApp));

  await waitFor(() => {
    const name = result.getByText('Alice');
    expect(name).toBeTruthy();
  });

  result.unmount();
});
```

### renderServerThenHydrate() — SSR correctness

```typescript
import { renderServerThenHydrate } from 'streetui/testing';

test('SSR output matches hydration', () => {
  const result = renderServerThenHydrate(() => buildApp());

  expect(result.serverHtml).toContain('<h1');
  expect(result.diagnostics).toHaveLength(0);  // no hydration mismatches

  result.unmount();
});
```

### flushUpdates() — force pending scheduler work

```typescript
import { flushUpdates } from 'streetui/testing';

test('signal update reflects in DOM', async () => {
  const result = render(compile(app));

  countSignal.set(42);
  await flushUpdates();

  expect(result.getByText('42')).toBeTruthy();
  result.unmount();
});
```

### Testing interactive components

```typescript
import { pressKey, focus, blur } from 'streetui/testing';

test('Escape closes dialog', async () => {
  const result = render(compile(dialogApp));

  const dialog = findByRole(result.container, 'dialog');
  expect(dialog).toBeTruthy();

  focus(dialog);
  pressKey('Escape');

  await flushUpdates();
  // dialog should be closed

  result.unmount();
});
```

## Debugging

- `result.container.innerHTML` — inspect rendered HTML
- `result.handle.flush()` — force flush pending DOM patches
- `result.diagnostics` — hydration mismatch details (from `renderServerThenHydrate`)
- Set `vitest --reporter=verbose` for detailed output

## Common Mistakes

- **Forgetting to unmount** — always call `result.unmount()` or use `renderOnce()`.
- **Not awaiting async state** — always use `waitFor()` for assertions that depend on async resolution.
- **Testing internal reactive state** — test DOM output, not signal values.
- **Using `render()` instead of `renderServerThenHydrate()` for SSR testing** — the latter tests actual server output and hydration correctness.

## Real API References

- [Testing handbook](../../../docs/handbook/15-testing.md)
- [Render API reference](references/render-api.md)
- [Interaction helpers reference](references/interaction-helpers.md)
- Public exports: `render`, `renderOnce`, `findByRole`, `findAllByRole`, `findByText`, `waitFor`, `flushUpdates`, `renderServerThenHydrate`, `pressKey`, `focus`, `blur`, `openOverlay`, `closeOverlay`

## Related Skills

- streetui-components
- streetui-reactivity
- streetui-ssr-hydration

**Related:** `streetui-components`, `streetui-reactivity`, `streetui-ssr-hydration`


---
*Source: .kilo/skills/streetui-testing/SKILL.md*


---

*Auto-generated by scripts/sync-skills.mjs — do not edit directly*


<!--StreetUI AI Skills v1.0 -->