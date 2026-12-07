---
id: hydration
subsystem: hydration
imports: [streetui]
public-apis: [createRenderer, readState]
prerequisites: [13-ssr.md]
example: hydration.md
testing: [scripts/toolchain-ssr-hydration.mjs]
common-mistakes: [server/client locale or initial state mismatch, manually duplicating framework-managed style tags]
related: [10-internationalization.md, 11-styling.md, 13-ssr.md]
---

# 14. Hydration

Hydration adopts server-rendered DOM using the same compiled application model. It is not a second rendering implementation. Use the renderer's hydration API with the server markup and compatible initial state, and let managed styles adopt the SSR style block.

The [Hydration guide](../hydration.md) describes the adoption contract and supported behavior. Keep server and client inputs deterministic, including initial locale and serialized application state, to avoid mismatches.

Run `node scripts/toolchain-ssr-hydration.mjs` for the SSR/hydration harness. Browser-specific evidence must name the actual engine and mode; missing browser engines are blocked, not passed.
