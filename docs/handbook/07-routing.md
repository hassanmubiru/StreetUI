---
id: routing
subsystem: navigation
imports: [streetui]
public-apis: [createRouter, mountRouter, routerOutlet]
prerequisites: [03-core-concepts.md]
example: routing.md
testing: [packages/router]
common-mistakes: [forgetting router cleanup, assuming route changes recreate the whole application]
related: [06-data.md, 13-ssr.md, 18-deployment.md]
---

# 7. Routing

StreetUI routing is provided by `createRouter`, `mountRouter`, and route-aware builders such as `routerOutlet`. Route state participates in the framework's normal reactive lifecycle.

Read the [Routing guide](../routing.md) for route definitions, parameters, navigation, active links, and cleanup. For a full application, see `examples/streetui-dashboard`, which combines routing with resources, forms, and SSR.

When serving production routes, ensure the host forwards application paths to the StreetUI server. See [Deployment](18-deployment.md) for production server behavior.
