# M20 — Documentation & Developer Experience Report

**Milestone:** M20 — Documentation & Developer Experience
**Baseline:** StreetUI 3.4.0 (`main` at `e1680d53`)
**Branch:** `m20-documentation`
**Date:** 2026-12-07

## 1. Inventory of existing documentation

Before M20, `docs/` contained 93 Markdown files, including subsystem guides, toolchain reports, roadmap/evidence registers, and playground notes. The task index was `docs/README.md`; the root `README.md` was the quickstart/marketing page. There was no machine-readable documentation index and no documentation verification script.

Key existing guides retained as detailed references:

- Getting started, components, reactivity, data, routing, forms, SSR, hydration, testing, accessibility, CLI, deployment.
- Architecture and styling-system documents.
- Toolchain reports and roadmap registers.

## 2. Coverage matrix (21 required sections)

| # | Section | Handbook page | Source guide | Status |
|---:|---|---|---|---|
| 1 | Introduction | `docs/handbook/01-introduction.md` | `docs/why-streetui.md` | Added |
| 2 | Installation | `docs/handbook/02-installation.md` | New | Added |
| 3 | Core concepts | `docs/handbook/03-core-concepts.md` | `docs/getting-started.md` | Added |
| 4 | Components | `docs/handbook/04-components.md` | `docs/components.md` | Added |
| 5 | Reactivity | `docs/handbook/05-reactivity.md` | `docs/reactivity.md` | Added |
| 6 | Async data | `docs/handbook/06-data.md` | `docs/data.md` | Added |
| 7 | Routing | `docs/handbook/07-routing.md` | `docs/routing.md` | Added |
| 8 | Forms | `docs/handbook/08-forms.md` | `docs/forms.md` | Added |
| 9 | Context | `docs/handbook/09-context.md` | `packages/context` | Added |
| 10 | Internationalization | `docs/handbook/10-internationalization.md` | `packages/i18n` | Added |
| 11 | Styling | `docs/handbook/11-styling.md` | `docs/architecture/styling-system.md` | Added |
| 12 | Accessibility | `docs/handbook/12-accessibility.md` | `docs/accessibility.md` | Added |
| 13 | SSR | `docs/handbook/13-ssr.md` | `docs/ssr.md` | Added |
| 14 | Hydration | `docs/handbook/14-hydration.md` | `docs/hydration.md` | Added |
| 15 | Testing | `docs/handbook/15-testing.md` | `docs/testing.md` | Added |
| 16 | DevTools and diagnostics | `docs/handbook/16-diagnostics.md` | `docs/devtools.md` | Added |
| 17 | CLI | `docs/handbook/17-cli.md` | `packages/cli/README.md` | Added |
| 18 | Deployment | `docs/handbook/18-deployment.md` | `docs/deployment.md` | Added |
| 19 | API reference | `docs/handbook/19-api-reference.md` | `docs/api-v1.0.md` | Added |
| 20 | Troubleshooting | `docs/handbook/20-troubleshooting.md` | New | Added |
| 21 | Performance | `docs/handbook/21-performance.md` | `docs/performance.md` | Added |

## 3. Missing documentation before M20

The following had no dedicated handbook-level guide and are now covered:

- Installation as a standalone task.
- Context usage.
- Internationalization usage.
- Troubleshooting.
- Performance measurement and harness evidence rules.

## 4. Implementation summary

- Added `docs/handbook/` with 21 Markdown guides.
- Each guide has structured front matter: `id`, `subsystem`, `imports`, `public-apis`, `prerequisites`, `example`, `testing`, `common-mistakes`, and `related`.
- Rewrote `docs/README.md` as the authoritative index for the 21 sections, examples, and reference records.
- Added `docs/ai-index.json`, a machine-readable index generated from handbook front matter.
- Added `scripts/docs-verify.mjs`, a documentation verification system.
- Added examples `examples/streetui-shop`, `examples/streetui-forms`, and `examples/streetui-i18n`.
- Added `audit:docs` to the root `package.json`.
- Updated stale present-tense release claims from 3.3.1 to 3.4.0 in checked entry points.

## 5. Example verification results

`node scripts/docs-verify.mjs` was run after the changes.

| Example | Typecheck | Build |
|---|---|---|
| `basic-app` | PASS | PASS |
| `streetui-dashboard` | BLOCKED | BLOCKED |
| `streetui-account` | PASS | PASS |
| `streetui-ssr` | PASS | PASS |
| `streetui-shop` | PASS | PASS |
| `streetui-forms` | PASS | PASS |
| `streetui-i18n` | PASS | PASS |

`streetui-dashboard` is blocked because its `@types/node` dev dependency is not installed in this workspace; this is an environment limitation, not a source failure. The dashboard source itself was not changed by M20.

## 6. API accuracy verification

- `node scripts/api-inventory.mjs` generated `dist-tarballs/api-inventory.json` from built declarations.
- `node scripts/docs-verify.mjs` verified all 46 public API symbols mentioned in handbook front matter against the generated inventory.
- Documentation uses public entry points only: `streetui`, `streetui/server`, `streetui/testing`, and `streetui/diagnostics`.
- No handbook code example imports internal `@streetui/*` packages.

## 7. AI readiness foundation

- Per-page metadata is provided in front matter and mirrored in `docs/ai-index.json`.
- Metadata includes subsystem, imports, public APIs, prerequisites, example, testing, common mistakes, and related pages.
- The verification script checks parity between front matter and the machine-readable index.
- No speculative agent integration or experimental behavior was added.

## 8. Limitations

- CI remains blocked by the account billing issue; no GitHub Actions evidence was produced.
- Browser harness results are not part of this milestone.
- The dashboard example remains blocked by a missing optional type dependency in this environment.
- Existing historical reports and roadmap documents retain their original version references where they describe past releases.
- Production output remains module-preserving ESM; no new optimization claims are made.

## 9. Verification command

```sh
node scripts/docs-verify.mjs
```

Result: `DOCS VERIFY PASS: 0 finding(s)`.
