---
id: components
subsystem: composition
imports: [streetui]
public-apis: [streetui, component]
prerequisites: [03-core-concepts.md]
example: components.md
testing: [examples/streetui-dashboard]
common-mistakes: [treating the builder DSL as JSX, rebuilding components for ordinary state updates]
related: [05-reactivity.md, 09-context.md]
---

# 4. Components

StreetUI composition is expressed through typed builder functions and the semantic DSL. A component factors repeated UI construction into a named, reusable unit; it does not introduce a separate virtual tree or rendering lifecycle.

Start from [Components](../components.md) for the full supported builder API and examples. Prefer the public `streetui` import in application code. Keep component setup deterministic, and pass reactive values through signal-aware bindings when UI should update after mount.

Useful patterns in the existing guide include nested sections, lists, conditionals, lifecycle cleanup, and typed component props. The production dashboard at `examples/streetui-dashboard` demonstrates composition in a larger routed app.
