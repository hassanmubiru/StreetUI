---
id: testing
subsystem: testing
imports: [streetui/testing]
public-apis: [render, findByRole, waitFor, renderServerThenHydrate]
prerequisites: [03-core-concepts.md]
example: testing.md
testing: [packages/testing, packages/streetui]
common-mistakes: [using internal package imports in consumer tests, treating simulated DOM as browser layout evidence]
related: [12-accessibility.md, 14-hydration.md]
---

# 15. Testing

Import testing helpers from `streetui/testing`, including `render`, `findByRole`, `waitFor`, and `renderServerThenHydrate`. Keep tests close to the application behavior they protect, and prefer role/name-based queries for user-visible controls.

See the [Testing guide](../testing.md) for setup and examples. Unit and simulated-DOM tests do not establish browser paint, layout, or assistive-technology behavior; use the browser harnesses for those claims.

Run package tests with `./node_modules/.bin/vitest run` from the package or repo root. See `AGENTS.md` for repository test commands.
