# StreetUI roadmap

Status is recorded as **Completed**, **In progress**, **Planned**, or **Under
consideration**. No delivery dates are promised.

## Completed

- Independent TypeScript frontend toolchain (resolver, transform, dev server,
  HMR, production builder, preview server, CLI) — M8/M9
- AI-agent-native development workflow: JSONL protocol with
  `eventId`/`sessionId`, authenticated control API, browser-confirmed HMR,
  console/error capture, session shutdown and token revocation — M10
- Visual browser verification and agent automation: real PNG screenshots,
  interactions, structured visual inspection, multi-client sessions, lifecycle
  events — M11
- Coordinated 3.2.0 release (18 packages) and the 3.2.1 corrective release
  (TypeScript declarations restored in all packages)
- M12 developer adoption: onboarding audit, template audit (all 10 templates
  pass), production dashboard example, external developer acceptance test in
  Chromium and Firefox, deployment and compatibility guides, API experience
  tests, community readiness files
- M13 production hardening: Node 18 SSR cache fix, axe-core audits (Chromium and
  Firefox, 0 violations), SSR/hydration harness, Docker verification
- M14 release integrity: nine release-pipeline defects fixed, one shared public
  package list, pack/verify/smoke gates, Node 18/20/22/24 matrix on packed
  artifacts, and `3.2.2` published (19 packages, `latest`)
- WebKit verification: browser, a11y and SSR/hydration harnesses pass on WebKit
  26.6; `browser-validation.yml` gained a WebKit job
- M15 CI/ecosystem reliability: one shared harness exit contract
  (`scripts/lib/harness-status.mjs`) with browser-evidence fields on every
  record, `mutation` cancellation contract documented and tested, real HTTP
  integration in the dashboard reference app, dependency and public-API audits
  (19 packages, 23 subpaths), sampled performance measurement, and the
  `streetui/diagnostics` declaration defect fixed
- M16 framework completion: full subsystem audit recorded in
  [`docs/roadmap/m16-framework-completion.md`](./roadmap/m16-framework-completion.md)
  (three stale audits marked superseded), plus the P0 additive corrections —
  `input()` native-attribute passthrough (`name`/`required`/`autocomplete`/
  `min`/`max`/`step`/`inputmode`) and the static-`disabled` first-paint fix,
  `resource({ retry })` with bounded backoff, router `meta`/`redirect`/
  `beforeEnter` with a bounded redirect chain, and the performance app's modal
  migrated to `dialog()`
- M17 UI controls and forms completion: `textarea`, `select`+`option`,
  `choice` (checkbox), `radio`, and `label()` builders as real graph nodes;
  `FormValues` widened to `Record<string, unknown>` with per-field `Field<V>`,
  async validators with last-run-wins supersession, and the full
  `SubmitResult` / `'validationFailed'` submission lifecycle
- M18 UI foundation integrity: renderer-managed stylesheet ownership (mount +
  hydrate install/adopt one `data-streetui-css` block), order-independent token
  identity, `reset()`-safe token declarations, OS-tracking `system` theme with a
  guarded storage read, the curated `streetui/server` styling surface, and
  structural (not index-signature) constraints for `createForm` and
  `createThemeTokens`; register C1–C9 in
  [`docs/roadmap/m18-ui-foundation-integrity.md`](./roadmap/m18-ui-foundation-integrity.md)

## In progress

- M19 release readiness and external verification: coordinated `3.4.0` candidate
  integrated onto current main, exact candidate/registry integrity checks, full
  packed and npm external matrices, and gated `next` → `latest` rollout.
  Evidence: [`docs/toolchain/m19-report.md`](./toolchain/m19-report.md)
- GitHub CI reliability: the account billing lock prevents CI jobs from starting
  (owner action required, not a code issue)
- Vercel deployment integration for `streetjs-website` (owner configuration)

## Planned

- Nested routes, lazy/dynamic route loading, route-level data resolution, and
  event-handler/renderer error trapping beyond build-time throws (P2)
- Documentation consolidation: keep `docs/README.md`, package READMEs, and the
  M8–M16 reports consistent with the published release
- Expanded production deployment examples (health-check route pattern,
  graceful shutdown verification in Docker)
- Performance baselines: startup, build, render, hydration, reactive updates,
  keyed lists, route transitions, memory — recorded with environment and
  methodology. M15 supplies the sampling and cold/warm separation; a published
  baseline table per engine is still outstanding
- Registry and GitHub CI re-verification once the billing lock is cleared;
  until then evidence stays `local-workspace` / `local-packed` only

## Under consideration

- Actually creating `slot`/`fragment` nodes for named children, a mounted
  DevTools panel (the headless layer and string builders already exist), and
  broader compiler validation/transform coverage (P3)
- Publishing `@streetui/playground` on npm (currently intentionally
  unpublished; requires an explicit decision)
- Screenshot formats beyond PNG (JPEG/WebP) and image diffing
- Additional starter templates for production patterns (authentication flows,
  data-table CRUD)
- Browser automation beyond the verified Chromium/Firefox/WebKit coverage:
  cross-engine screenshot diffing and visual baselines
- An MCP server for the agent control API, only if a separate architectural
  proposal demonstrates clear need
