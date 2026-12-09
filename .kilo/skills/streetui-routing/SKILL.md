---
name: streetui-routing
description: Teach agents to implement navigation in StreetUI using createRouter(), mountRouter(), routerOutlet(), route definitions, navigation API, route parameters, layouts, and route transitions. Triggers when user asks about routing, navigation, URL parameters, or creating a multi-page StreetUI application.
---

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