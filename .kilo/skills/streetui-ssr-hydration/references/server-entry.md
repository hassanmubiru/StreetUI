# Server Entry Reference

## Minimal SSR entry

```typescript
// src/server.ts
import { ServerDOMAdapter, renderToString } from 'streetui/server';
import { compiled } from './app';

const html = renderToString(compiled);
console.log(html);
// Send to HTTP response
```

## Full SSR with state transfer

```typescript
import {
  ServerDOMAdapter,
  renderToString,
  renderStyles,
  serializeState,
} from 'streetui/server';
import { compiled } from './app';
import { styleRegistry } from 'streetui/core';

const html = renderToString(compiled);
const styles = renderStyles();   // managed CSS stylesheet
const state = serializeState();  // reactive state transfer

const page = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${styles}
</head>
<body>
  <div id="app">${html}</div>
  <script type="application/json" id="__streetui_state__">${state}</script>
</body>
</html>`;
```

## Entry with resource pre-fetching

```typescript
// Pre-fetch data before rendering
const userData = loadUser(42);  // Promise<User>
const user = await userData;  // await before rendering

// Seed resource with pre-fetched data
const { data, loading, error } = userResource(42, { initialData: user });

// Now renderToString includes resolved content
const html = renderToString(compiled);
```

## renderToString(options?) — full signature

```typescript
function renderToString(
  compiled: CompiledApplication,
  options?: {
    domAdapter?: ServerDOMAdapter;  // default: new ServerDOMAdapter()
    staticPlan?: ReadonlyMap<string, string> | null;  // for benchmarking
  }
): string
```

The `staticPlan` option is for byte-equivalence benchmarking — it controls whether the v1.7 static SSR plan is used (default: yes). Output is byte-identical regardless of this value.

## renderStyles(options?) — full signature

```typescript
function renderStyles(
  options?: {
    registry?: StyleRegistry;  // default: process-wide styleRegistry
  }
): string
```

Returns `''` when the registry is empty — ensuring byte-stable SSR output when no styles are used.

## serializeState() — state transfer

```typescript
import { serializeState } from 'streetui/server';

// Called AFTER renderToString (after reactive state has been set up during SSR)
const state = serializeState();
// Embed in <script type="application/json">...</script>
```

`serializeState()` serializes all current signal values into a JSON payload for client hydration. The client reads this via `readState()`.

## ServerDOMAdapter

```typescript
import { ServerDOMAdapter } from 'streetui/server';

const adapter = new ServerDOMAdapter();
const html = renderToString(compiled, { domAdapter: adapter });
```

A fresh adapter is created per call to ensure concurrent SSR renders don't share state.

## Node.js HTTP handler example

```typescript
import { createServer } from 'node:http';
import { ServerDOMAdapter, renderToString, renderStyles, serializeState } from 'streetui/server';
import { compiled } from './app/server.js';

const server = createServer(async (req, res) => {
  try {
    const html = renderToString(compiled);
    const styles = renderStyles();
    const state = serializeState();

    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<!DOCTYPE html>...
      <div id="app">${html}</div>
      <style>${styles}</style>
      <script type="application/json" id="__streetui_state__">${state}</script>
    `);
  } catch (err) {
    res.writeHead(500);
    res.end('SSR Error: ' + (err as Error).message);
  }
});

server.listen(3000);
```

## Cleanup (SSR root disposal)

After `renderToString()`, call dispose on the SSR root instance to tear down subscriptions:

```typescript
// renderToString() calls dispose() internally
// The server has no live runtime — all subscriptions are torn down after serialization
```

This is handled automatically by `renderToString()`. You do not need to call it manually unless you use the lower-level `mountGraph()` API directly.