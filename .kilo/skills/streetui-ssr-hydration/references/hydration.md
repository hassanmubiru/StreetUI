# Hydration Reference

## hydrate() — client-side adoption

```typescript
import { createRenderer, BrowserDOMAdapter } from 'streetui';

const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
const handle = renderer.hydrate(compiled, document.getElementById('app')!);
```

`hydrate()` takes the **already-rendered server HTML** inside the container and attaches reactive bindings to it — without re-rendering. The DOM is reused; only event listeners and reactive bindings are attached.

## Hydration setup with adoptServerStyles()

```typescript
import { adoptServerStyles } from 'streetui';

const container = document.getElementById('app')!;

// Seed client style registry with server-emitted identity keys FIRST
adoptServerStyles(container);

// Then hydrate
const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
renderer.hydrate(compiled, container);
```

**Important:** `adoptServerStyles()` must be called **before** `hydrate()`.

## State hydration with readState()

```typescript
import { readState } from 'streetui';

// Read server-emitted state
const serverState = readState();
// serverState is a plain object: { [key: string]: unknown }

// Seed resources with server state
const userResource = resource<User, number>(loadUser, {
  initialData: serverState['user'] as User,
});
```

`readState()` reads from `<script type="application/json" id="__streetui_state__">` in the DOM. It returns `undefined` if no state script tag is found.

## renderServerThenHydrate() — testing SSR correctness

```typescript
import { renderServerThenHydrate } from 'streetui/testing';

const result = renderServerThenHydrate(() => buildApp(), {
  collectDiagnostics: true,
});

result.serverHtml;    // the rendered HTML string
result.diagnostics;  // hydration mismatch diagnostics (if any)
result.handle;       // the live render handle
result.unmount();    // cleanup
```

This renders the app on a mock server (ServerDOMAdapter), then mounts that HTML into a container and hydrates it — exactly the production SSR path. Use to verify SSR/hydration correctness in tests.

## Hydration diagnostics

Collect hydration mismatches in dev mode:

```typescript
import { createHydrationDiagnosticCollector } from 'streetui/renderer';

const collector = createHydrationDiagnosticCollector();
const renderer = createRenderer({
  domAdapter: new BrowserDOMAdapter(),
  hydrationDiagnostics: collector.sink,
});
renderer.hydrate(compiled, container);

const mismatches = collector.diagnostics;
// → HydrationDiagnostic[] with { path, serverValue, clientValue }
```

Mismatches indicate where the server HTML and client rendering differ. These are usually caused by non-deterministic content (e.g., `Date.now()` during render) or missing SSR-specific handling.

## adoptServerStyles() — full signature

```typescript
function adoptServerStyles(
  dom: DOMAdapter,
  root?: Element  // defaults to document.body
): void
```

Reads `data-streetui-css-keys` from the server-emitted `<style data-streetui-css>` block and seeds the client `styleRegistry` with those identity keys. Subsequent `style()` calls for matching identities register nothing.

## SSR byte-equivalence guarantee

Because StreetUI uses the same graph → mount pipeline on server and client:
- Server renders using `renderToString()` with `ServerDOMAdapter`
- Client hydrates using `hydrate()` with `BrowserDOMAdapter` against that same HTML

Any discrepancy (hydration mismatch) indicates a difference between server and client graph construction — usually caused by client-only APIs being called during SSR (e.g., `window`, `document`, `localStorage`).

## Managed CSS hydration lifecycle

1. **Server** registers styles during graph construction via `style()` calls
2. **SSR** serializes CSS via `renderStyles()` → `<style data-streetui-css data-streetui-css-keys="id1 id2">`
3. **Hydration** calls `adoptServerStyles()` which reads `data-streetui-css-keys`
4. **Client** `style()` calls for matching identities register nothing (already present)

## Common hydration errors

| Error | Cause | Fix |
|---|---|---|
| Duplicate CSS rules | `adoptServerStyles()` not called | Call before `hydrate()` |
| FOUC (flash of unstyled content) | `renderStyles()` not included in SSR HTML | Add styles to `<head>` |
| `window is not defined` during SSR | Browser API used during render | Guard with `typeof window !== 'undefined'` |
| Hydration mismatch | Server/client produce different HTML | Avoid non-deterministic content during render |