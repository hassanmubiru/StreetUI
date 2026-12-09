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