---
name: streetui-ssr-hydration
description: Teach agents to implement server-side rendering and client hydration in StreetUI. Covers renderToString(), renderStyles(), serializeState(), adoptServerStyles(), hydrate(), managed CSS adoption, and production SSR considerations. Triggers when user asks about SSR, hydration, server rendering, or deploying a StreetUI app.
---

# StreetUI — SSR & Hydration

## When This Skill Applies

- User asks about server-side rendering, SSR, or deploying a StreetUI app
- User asks about hydration or client-side adoption of server HTML
- User asks about `renderToString()`, `renderStyles()`, or `serializeState()`
- User asks about managed CSS in SSR or `adoptServerStyles()`

## Key Concepts

StreetUI uses the **same renderer pipeline** on server and client — no second SSR-specific renderer. The server renders with a `ServerDOMAdapter` (in-memory tree); the client hydrates against real DOM with `hydrate()`. Styles are managed process-wide: `renderStyles()` emits a single `<style data-streetui-css>` block; `adoptServerStyles()` reads server-emitted identity keys to seed the client registry.

```typescript
// Server entry points import from streetui/server:
import { renderToString, renderStyles, serializeState, readState, ServerDOMAdapter } from 'streetui/server';
// adoptServerStyles is browser-side — import it from the main streetui entry:
import { adoptServerStyles } from 'streetui';
// Client hydration is a renderer method — no free-function `hydrate` export:
//   createRenderer({ domAdapter }).hydrate(compiled, container)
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
import { renderToString, renderStyles, serializeState } from 'streetui/server';
import { compiled } from './app';

// Render application to HTML string
const html = renderToString(compiled);

// Serialize the state map you want the client to adopt (returns '' when empty)
const state = serializeState({ user: await loadUser() });

// Render CSS stylesheet
const styles = renderStyles();

// Embed in HTML
const page = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  ${styles}
</head>
<body>
  <div id="app">${html}${state}</div>
  <script type="module" src="/src/main.ts"></script>
</body>
</html>`;
```

### Client hydration entry (`src/main.ts`)

```typescript
import { BrowserDOMAdapter, createRenderer } from 'streetui';
import { readState } from 'streetui/server';
import { compiled } from './app';

const domAdapter = new BrowserDOMAdapter();
const container = document.getElementById('app')!;

// Read the serialized server state island from the container
const initialState = readState(domAdapter, container);

const renderer = createRenderer({ domAdapter });
renderer.hydrate(compiled, container);
```

`hydrate()` adopts the server markup and calls `installClientStyles()` itself: an
existing server-emitted `<style data-streetui-css>` block is adopted, never
duplicated or rewritten. Read state **before** hydrating, because hydration
removes surplus container children (including the state `<script>` island).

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
import { BrowserDOMAdapter } from 'streetui';

// Optional: hydrate() already adopts the server block. Call this only when
// seeding the registry BEFORE mounting/hydrating manually.
const dom = new BrowserDOMAdapter();
adoptServerStyles(dom, document.getElementById('app'));
// Reads data-streetui-css-keys from the server block and seeds the registry
```

### serializeState() / readState() — data transfer

```typescript
// SERVER: serialize a state map; '' when the map is empty
const state = serializeState({ todos, user });
// → <script type="application/json" data-streetui-state>…</script>

// CLIENT: read the island from the container (DOM adapter + root element)
const initialData = readState(new BrowserDOMAdapter(), container);
// Seed resources: resource(loader, { initialData })
```

### Managed CSS lifecycle

1. **Server**: `createThemeTokens()` + `style()` calls populate `styleRegistry` during graph construction.
2. **SSR**: `renderStyles()` serializes the registry to a `<style data-streetui-css data-streetui-css-keys="id1 id2...">` block.
3. **Hydration**: `adoptServerStyles()` reads the `data-streetui-css-keys` attribute, seeds the client registry with those identities.
4. **Client**: `style()` calls for matching identities register nothing (already present).

## Common Mistakes

- **Forgetting `renderStyles()` in SSR** — client gets no CSS on first paint.
- **Reading state after hydrating** — hydration removes the state `<script>` island as a surplus child; call `readState(dom, container)` first.
- **Calling `serializeState()` with no argument** — it takes the state map and returns `''` for an empty map.
- **Not disposing the SSR root instance** — `renderToString()` returns after mounting; call `rootInstance.dispose()` to tear down subscriptions.
- **Forgetting `serializeState()`** — client refetches data already loaded on the server.
- **Using `hydrate()` instead of `renderToString()` on the server** — SSR uses `renderToString()`, not `hydrate()`.

<!-- M29: M28 task-08 recordings show 08-ts-clean failures in 4/10 runs. The pattern is incorrect import paths — importing from 'streetui' instead of 'streetui/server' in server entry points. Always use 'streetui/server' for renderToString, renderStyles, serializeState. -->
### TypeScript: server entry imports

Always import SSR helpers from `streetui/server`, never from `streetui`. The bare `streetui` import includes browser-only modules that fail in a server (Node.js) context and cause type errors:

```typescript
// ✗ WRONG
import { renderToString, renderStyles } from 'streetui';

// ✓ CORRECT
import { renderToString, renderStyles, serializeState } from 'streetui/server';
```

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