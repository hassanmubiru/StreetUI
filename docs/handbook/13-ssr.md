---
id: ssr
subsystem: server-rendering
imports: [streetui/server]
public-apis: [renderToString, renderHead, renderStyles, serializeState, readState]
prerequisites: [03-core-concepts.md]
example: ssr.md
testing: [scripts/toolchain-ssr-hydration.mjs, examples/streetui-ssr]
common-mistakes: [importing browser-only APIs in server entry points, serializing secrets into hydration state]
related: [14-hydration.md, 18-deployment.md]
---

# 13. Server-side rendering

Import server rendering helpers from `streetui/server`. `renderToString()` produces HTML from the compiled application; `renderHead()` and `renderStyles()` emit document metadata and managed CSS; `serializeState()` and `readState()` support the documented state transfer flow.

Read the [SSR guide](../ssr.md) and [Production server guide](../production-server.md) for entry-point and request handling details. Treat serialized state as client-visible data: never include credentials or other server secrets.

The same app and initial state should be used by the client when hydrating. See [Hydration](14-hydration.md).
