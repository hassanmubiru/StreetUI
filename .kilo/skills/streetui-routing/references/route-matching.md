# Route Matching Reference

## Route table

Routes are defined as an ordered array of `RouteDefinition` objects:

```typescript
import { createRouter } from 'streetui';

const router = createRouter({
  routes: [
    { path: '/', builder: (page) => page.heading('Home', { level: 1 }) },
    { path: '/about', builder: (page) => page.heading('About', { level: 1 }) },
    { path: '/users/:id', builder: (page) => page.heading('User', { level: 1 }) },
    { path: '/posts/:category/:slug', builder: (page) => page.text('Post') },
  ],
});
```

**Order matters**: the first matching pattern wins.

## Route parameters

Parameters are extracted from the URL path and available in `match.params`:

```typescript
router.currentRoute.get().params['id']    // → '42'
router.currentRoute.get().params['category']  // → 'tech'
router.currentRoute.get().params['slug']    // → 'my-post'
```

## RouteDefinition interface

```typescript
interface RouteDefinition {
  readonly path: string;           // pattern (e.g., '/users/:id')
  readonly builder: (page: PageBuilder) => void;
  readonly meta?: Record<string, unknown>;  // arbitrary metadata
}
```

### Path patterns

| Pattern | Matches | Example params |
|---|---|---|
| `/` | exact `/` | — |
| `/about` | exact `/about` | — |
| `/users/:id` | `/users/42` | `{ id: '42' }` |
| `/posts/:category/:slug` | `/posts/tech/my-post` | `{ category: 'tech', slug: 'my-post' }` |
| `*` | any path (catch-all) | — |

## RouteMatch interface

```typescript
interface RouteMatch {
  readonly path: string;          // actual URL path
  readonly pattern: string;       // matched pattern
  readonly params: Record<string, string>;  // extracted params
  readonly query: URLSearchParams;  // query string params
  readonly route: RouteDefinition;  // matched route definition
  readonly meta: Record<string, unknown>;
  readonly isFallback: boolean;    // true if matched not-found (*) route
}
```

## Query string parameters

Query params are available via `match.query`:

```typescript
router.currentRoute.get().query.get('page')  // → '2'
router.currentRoute.get().query.get('sort')   // → 'name'
```

## Meta field

Attach arbitrary metadata to routes:

```typescript
const router = createRouter({
  routes: [
    {
      path: '/admin',
      builder: (page) => { /* ... */ },
      meta: { requiresAuth: true, roles: ['admin'] },
    },
  ],
});
```

Access in components:
```typescript
const isAuthRequired = router.currentRoute.get().meta['requiresAuth'];
```

## Pattern normalization

Paths are normalized before matching:
- Trailing slashes are stripped (`/about/` → `/about`)
- Multiple slashes collapsed (`//users//42` → `/users/42`)
- Percent-encoded sequences decoded

## Not-found route (fallback)

```typescript
const router = createRouter({
  routes: [...],
  notFound: {
    path: '*',
    builder: (page) => {
      page.heading('404', { level: 1 });
      page.text('The page you were looking for does not exist.');
    },
  },
});
```

The built-in default not-found page is used when `notFound` is not specified.

## Reactive route access

`currentRoute` is a signal — any derived computation based on it re-evaluates automatically:

```typescript
const pageTitle = derived(() => {
  const match = router.currentRoute.get();
  return match.pattern === '/' ? 'Home' : `Page: ${match.pattern}`;
});
```