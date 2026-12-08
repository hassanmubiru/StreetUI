---
id: api-reference
subsystem: reference
imports: [streetui, streetui/server, streetui/testing, streetui/diagnostics]
public-apis: [VERSION, signal, derived, streetui, compile, createRenderer, createRouter, createForm, createI18n, createContext]
prerequisites: [02-installation.md]
example: api-v1.0.md
testing: [scripts/api-inventory.mjs, scripts/consumer-smoke.mjs]
common-mistakes: [importing undeclared subpaths, relying on internal @streetui package paths]
related: [03-core-concepts.md, 15-testing.md]
---

# 19. API reference

Application imports are provided by these public package entry points:

- `streetui`: framework API and `VERSION`.
- `streetui/server`: server rendering and style emission helpers.
- `streetui/testing`: testing utilities.
- `streetui/diagnostics`: opt-in compiler diagnostics.

The [API v1.0 reference](../api-v1.0.md) contains the stable historical API overview; subsystem guides in this handbook explain current usage. The generated `dist-tarballs/api-inventory.json` inventories declarations from built public packages. `node scripts/api-inventory.mjs` regenerates it, and `node scripts/consumer-smoke.mjs` verifies external TypeScript consumption.

Do not infer a supported import from internal source paths. Check the package `exports` map and public API inventory.
