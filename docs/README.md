# StreetUI documentation

This index is the documentation entry point for StreetUI 3.4.0. The npm release is **3.4.0**. Application code uses the public `streetui` package and its documented subpaths, not internal `@streetui/*` packages.

## Handbook

| # | Guide | Topic |
|---:|---|---|
| 1 | [Introduction](handbook/01-introduction.md) | Framework model and fit |
| 2 | [Installation](handbook/02-installation.md) | Create a project and install dependencies |
| 3 | [Core concepts](handbook/03-core-concepts.md) | Describe, compile, mount, update |
| 4 | [Components](handbook/04-components.md) | Composition with the semantic DSL |
| 5 | [Reactivity](handbook/05-reactivity.md) | Signals, derived values, effects, batching |
| 6 | [Async data](handbook/06-data.md) | Resources, mutations, HTTP clients |
| 7 | [Routing](handbook/07-routing.md) | Navigation and route lifecycle |
| 8 | [Forms](handbook/08-forms.md) | Typed fields, validation, submission |
| 9 | [Context](handbook/09-context.md) | Synchronous typed provider scope |
| 10 | [Internationalization](handbook/10-internationalization.md) | Reactive messages and locales |
| 11 | [Styling](handbook/11-styling.md) | Managed styles and design tokens |
| 12 | [Accessibility](handbook/12-accessibility.md) | Semantic controls and validation |
| 13 | [SSR](handbook/13-ssr.md) | Server rendering and state serialization |
| 14 | [Hydration](handbook/14-hydration.md) | Adopting server-rendered DOM |
| 15 | [Testing](handbook/15-testing.md) | Testing utilities and browser evidence |
| 16 | [DevTools and diagnostics](handbook/16-diagnostics.md) | Runtime inspection and compiler diagnostics |
| 17 | [CLI](handbook/17-cli.md) | Project, dev, build, and server commands |
| 18 | [Deployment](handbook/18-deployment.md) | Production build and hosting |
| 19 | [API reference](handbook/19-api-reference.md) | Public entry points and inventory |
| 20 | [Troubleshooting](handbook/20-troubleshooting.md) | Environment and common failures |
| 21 | [Performance](handbook/21-performance.md) | Measurement and harnesses |

## Existing in-depth guides

These remain available as detailed subsystem references: [Getting started](getting-started.md), [Components](components.md), [Reactivity](reactivity.md), [Data](data.md), [Routing](routing.md), [Forms](forms.md), [SSR](ssr.md), [Hydration](hydration.md), [Testing](testing.md), [Accessibility](accessibility.md), [CLI](cli.md), and [Deployment](deployment.md).

## Examples

- [Basic app](../examples/basic-app/): minimal public API application.
- [Dashboard](../examples/streetui-dashboard/): production reference with routing, resources, forms, theming, SSR, and tests.
- [Account app](../examples/streetui-account/): authentication-oriented flows, context, i18n, forms, and SSR.
- [SSR example](../examples/streetui-ssr/): server rendering and hydration.
- [Shop example](../examples/streetui-shop/): typed catalog and reactive cart state, without payment processing.
- [Forms example](../examples/streetui-forms/): form model, validators, and submission lifecycle.
- [Internationalization example](../examples/streetui-i18n/): reactive locale switching.

The repository also contains full-app, data, showcase, documentation, performance, and stress examples under `examples/`.

## Reference and project records

- [Public API overview](api-v1.0.md)
- [Architecture](architecture.md)
- [Toolchain documentation](toolchain/)
- [Roadmap and evidence registers](roadmap/)
- [Machine-readable AI index](ai-index.json): per-page subsystem, imports, public APIs, prerequisites, examples, tests, and related pages.
- [Root quickstart](../README.md)

The handbook page front matter is authoritative for the generated AI index. Regenerate the API declaration inventory with `node scripts/api-inventory.mjs`; verify documentation with `node scripts/docs-verify.mjs`.
