# Task 08 — SSR and Hydration

## Scenario
The user has a StreetUI app and wants to add server-side rendering with subsequent client hydration for fast initial loads and proper interactivity.

## Task
Set up SSR + hydration:
- `renderToString()` in server entry to produce full HTML
- `renderStyles()` to emit managed CSS in server response
- `serializeState()` to embed reactive state into HTML
- `hydrate()` on client to attach event handlers to SSR'd DOM
- Managed CSS adoption (no duplicate style injection)

## Evaluation Criteria

### API Correctness
- `renderToString(compiled)` produces complete HTML
- `renderStyles()` called with compiled app
- `serializeState()` embeds state for client adoption
- `hydrate(compiled, domAdapter, serializedState)` called on client
- Managed CSS: SSR block adopted, not duplicated

### TypeScript Correctness
- Server entry typed with `streetui/server` imports
- Client entry typed with `hydrate` import
- Serialized state correctly read with `readState()`

### Build Success
- `tsc --noEmit` passes
- SSR produces matching HTML on server and client
- Hydration attaches handlers without re-rendering

## Expected Approach
1. Server: `const html = renderToString(compiled); const styles = renderStyles(compiled); const state = serializeState(compiled)`
2. Client: `hydrate(compiled, new BrowserDOMAdapter(), readState())`
3. Managed styles via `adoptServerStyles()` / `synchronizeClientStyles()`

## Skill Grounding
`streetui-ssr-hydration`