# History Sources Reference

## Overview

StreetUI routing is history-source-agnostic. The router is decoupled from the browser's history API via a `RouterHistory` interface. The default is `createBrowserHistory` (window.history). For testing or non-DOM environments, use `createMemoryHistory`.

## createBrowserHistory — browser history

```typescript
import { createBrowserHistory } from 'streetui';

const history = createBrowserHistory();
// Uses window.history.pushState/replaceState and popstate listener
```

**Automatic:** `createRouter()` uses `createBrowserHistory()` by default when no `history` option is provided.

## createMemoryHistory — in-memory history (tests)

```typescript
import { createMemoryHistory } from 'streetui';

const history = createMemoryHistory({ initialEntries: ['/', '/about'] });
// In-memory stack; navigate with history.push()
```

Useful for:
- Unit tests (no browser environment needed)
- SSR (where `window` is unavailable)
- Non-DOM environments (Node.js, Web Workers)

## RouterHistory interface

```typescript
interface RouterHistory {
  location(): { pathname: string; search: string };
  push(pathname: string, search?: string): void;
  replace(pathname: string, search?: string): void;
  back(): void;
  forward(): void;
  listen(fn: () => void): () => void;  // returns unsubscribe
  dispose(): void;
}
```

## Using a custom history source

```typescript
const router = createRouter({
  routes: [...],
  history: {
    location: () => ({ pathname: '/custom', search: '' }),
    push(pathname, search) { customNavigate(pathname + search); },
    replace(pathname, search) { customReplace(pathname + search); },
    back: () => customGo(-1),
    forward: () => customGo(1),
    listen(fn) {
      customOnNavigate(fn);
      return () => customOffNavigate(fn);
    },
    dispose: () => {},
  },
});
```

## Using memory history in tests

```typescript
import { createMemoryHistory } from 'streetui';

test('navigates and shows correct page', async () => {
  const history = createMemoryHistory({ initialEntries: ['/'] });
  const router = createRouter({ routes: [...], history });

  // Navigate programmatically
  history.push('/about');

  expect(router.currentRoute.get().path).toBe('/about');

  router.destroy();  // clean up listeners
});
```

## History and SSR

On the server, use `createMemoryHistory` — browser history (`window.history`) is not available in Node.js:

```typescript
import { createMemoryHistory } from 'streetui';

// Server-side route matching (no actual navigation)
const serverHistory = createMemoryHistory();
const router = createRouter({ routes, history: serverHistory });
```

For SSR, you typically don't mount the router on the server — you use `renderToString()` which renders the matched route directly from `router.currentRoute` without needing history navigation.

## Navigation options

```typescript
router.navigate('/about');
router.navigate('/posts/tech/my-post?page=2', { replace: true });
```

The `replace` option calls `history.replace()` instead of `history.push()` — the current history entry is replaced rather than a new one added. Use for redirects, form submissions that don't create history entries, etc.

## isActive with MemoryHistory

```typescript
const isHome = router.isActive('/');                  // exact or prefix
const isDashboard = router.isActive('/dashboard', { exact: true });  // exact match
```