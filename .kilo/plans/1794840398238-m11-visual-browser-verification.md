# M11 — Visual Browser Verification and Agent Automation (completion plan)

**Status: complete.** Acceptance E2E VERIFIED on Chromium and Firefox (all 22
steps each); 108 unit tests, all regression harnesses, and external-install
packaging verification pass. Docs (`m11-browser-automation.md`,
`m11-visual-qa-workflow.md`), root/CLI/playground READMEs, CHANGELOG, and
`docs/toolchain/m11-report.md` delivered; tarball README inclusion verified with
`npm pack --dry-run --json`. No packages published by this milestone.

**New follow-up:** the mandatory GitHub / npm registry / release
synchronization requirement is planned in the **M11.12 section at the bottom of
this file**, including verified registry findings (`streetui` and
`@streetui/cli` are at `latest: 3.1.6` on npm; `@streetui/playground` is
unpublished) and the remaining sync work, which needs user approval for any
push, version bump, or publish.

**M11.12 execution status (2026-11-19):** registry audit (18 packages),
published tarball inspection, independent consumer installs, README badge
fixes, and the release gate are done — report at
`docs/toolchain/m11-release-sync.md` (mirrored to the main checkout).

**Release completed (approved):** all 18 public packages coordinated to
**3.2.0** and **published to npm** (verified `latest: 3.2.0` for every package
after propagation); `@streetui/playground` intentionally unpublished. Branch
committed and pushed, **PR #1** opened against `main`
(https://github.com/hassanmubiru/StreetUI/pull/1). `release-check.mjs` OK;
external-install verification passes with the 3.2.0 tarballs; CHANGELOG updated
in both checkouts.

Plan path: `.kilo/plans/1794840398238-m11-visual-browser-verification.md`

## Context

M10 is complete (`docs/toolchain/m10-report.md`). M11 implementation is **in
progress**: the automation provider, control API extensions, lifecycle events,
session-ID hardening, and the acceptance E2E script are already written. This
plan covers only the remaining execution, verification, and documentation work.
Do not rebuild the M10/M11 architecture.

## Already implemented (verify, do not rewrite)

- `packages/playground/src/automation.ts` — optional Playwright provider
  (lazy `import('playwright')`, structural types, no `any`, no runtime dep):
  connect/disconnect/status, real PNG screenshots (IHDR-derived dimensions,
  capped storage, id-only retrieval, per-session cleanup), interactions
  (`click`, `type`, `fill`, `select`, `press`, `submit`, `scroll`, `navigate`,
  `reload`, `resize`, `waitForSelector`, `waitForNavigation`, `waitForStable`,
  `evaluate`), structured visual inspection (url/title/route/viewport/document/
  visibleText/elements/diagnostics), console/pageerror/requestfailed/HTTP≥400
  capture, serialized operation queue, bounded buffers, `AutomationError` codes.
- `packages/playground/src/server.ts` — routes:
  `automation/connect|disconnect|status`, `browser/clients`, `browser/screenshot`
  (POST metadata + `GET /screenshot/<id>` binary), `browser/interact`,
  `browser/inspect`, `browser/disconnect`; multi-client `resolveBrowserTarget`
  (`E_CLIENT_REQUIRED`/`E_CLIENT_NOT_FOUND`/`E_BROWSER_UNAVAILABLE`) applied to
  `dom|element|navigate|reload|console|errors`; per-client console/error
  filtering; automation disconnect + screenshot cleanup on `stop()` and
  `/api/session/shutdown`; single `session_ready` emission.
- `packages/cli` — `clientId` on `browser_connected/disconnected/console/error`;
  non-empty session IDs everywhere (`createEventLogger`, dev server, builder,
  preview, start now use `options.sessionId ?? makeEventId()`); HMR
  `onConnect`/`onDisconnect` lifecycle events; `WebSocketHub.disconnect(id)`.
- Tests: `toolchain/json/events.test.ts` (3), `ws-request.test.ts` now 4 tests.
- `scripts/toolchain-agent-visual-e2e.mjs` — full M11.10 acceptance flow for
  Chromium + Firefox, writes `benchmarks/results/toolchain/agent-visual-e2e.json`.

Last known state: CLI + playground `tsc` clean, ESLint clean, playground `tsup`
built (incl. `evaluate`), 104 CLI tests + 7 targeted tests passing.

## Remaining tasks (in order)

1. **Run the acceptance E2E and fix real failures.**
   `node scripts/toolchain-agent-visual-e2e.mjs --engines chromium`, then
   `--engines firefox`, then both. Confirm every step: 503 before connect,
   `session_ready` exactly once, non-empty `sessionId` on all events, click/fill
   changing `#count-display`, `E_ELEMENT_NOT_FOUND`, PNG signature + IHDR match
   (900×600 viewport; 800px full-page), inspection limits + `screenshotId`,
   `hmr_applied` for the CSS module with visible `rgb(1, 2, 3)` and preserved
   counter state, `hmr_failed` + reload + state reset on `src/main.ts`, SSR edit
   clearing `window.__ssrMarker` with **no** `hmr_applied` for `app.ts`, real
   uncaught `agent-visual-boom` captured (`E_PAGE_ERROR`), recovery CSS,
   multi-client `E_CLIENT_REQUIRED`/404/disconnect, build output, shutdown +
   revocation + screenshots directory removed. Record per-engine
   VERIFIED/BLOCKED; never convert a failure into BLOCKED.

2. **Repair likely E2E hazards without weakening assertions.**
   - `waitForStable` uses `networkidle`; if the HMR WebSocket makes it flaky,
     keep the operation but wait on `load`/`domcontentloaded` + selector instead
     of relaxing the check.
   - SSR reload assertions depend on the SSR module graph being populated only
     after the first SSR render — keep the current ordering (render first, SSR
     edit last).
   - `window.open` for the second HMR client may be popup-limited; if so, open
     the second page from the E2E's own Playwright instance instead of changing
     multi-client expectations.
   - Full-page height is `>=` viewport height by design; do not assert equality.

3. **Regression pass.** `vitest run` (cli), `tsc`/`tsup`/ESLint for cli +
   playground, `toolchain-hmr.mjs`, `toolchain-agent-workflow.mjs`,
   `toolchain-agent-e2e.mjs`, `toolchain-playground-security.mjs`,
   `toolchain-playground-browser-tests.mjs --engines chromium,firefox`.
   M10 script must still pass with automation unused (single-HMR-client path).

4. **Documentation updates for behavior changed by M11.**
   - `m10-browser-inspection.md` / `m10-report.md` limitations: screenshot is no
     longer `E_UNSUPPORTED` by design (automation provider), first-client-only
     targeting is gone, reserved events are now emitted.
   - `m10-control-api.md` / `m10-agent-protocol.md` / `m10-security.md`: add new
     routes, `clientId` fields, lifecycle events, screenshot storage rules.
   - New `docs/toolchain/m11-browser-automation.md` (provider, operations,
     inspection schema, error codes) and `docs/toolchain/m11-visual-qa-workflow.md`
     (the 17-step agent workflow with exact calls + realistic JSON).

5. **README + changelog (mandatory completion gate).**
   - Root `README.md`: CLI list gains `preview|doctor|playground`; add agent
     automation/visual verification section + doc links; fix stale version text
     only if it disagrees with `packages/*/package.json` (do not bump versions).
   - `packages/cli/README.md`: playground + automation endpoints, updated event
     list, optional-Playwright note (`npm i --no-save playwright`).
   - Create `packages/playground/README.md` (standalone package docs; it is in
     that package's `files` list).
   - `CHANGELOG.md`: new `Unreleased — M11` entry (Added/Changed/Fixed/Security,
     verification summary). No invented release numbers, no publish claims.
   - `AGENTS.md`: M11 notes + `toolchain-agent-visual-e2e.mjs` harness entry.

6. **Tarball verification (no publishing).**
   `npm pack --dry-run --json` in `packages/cli` and `packages/playground`;
   assert `README.md` is present in each file list. Run
   `scripts/toolchain-external-install.mjs` only if it completes in this
   environment; otherwise record it as not run with the reason.

7. **Final M11 report** (`docs/toolchain/m11-report.md`) with the required 19
   sections and VERIFIED/PARTIAL/BLOCKED/NOT IMPLEMENTED per capability,
   including screenshot and HMR evidence, multi-client results, security review,
   per-engine results, WebKit status (not run unless available), README/changelog
   and tarball verification status, and exact reproduction commands.

## Constraints

No new mandatory runtime dependencies; Playwright stays optional/dev-only; no
React/Vite/etc.; strict TypeScript, no `any`; no publishing; no fabricated
browser, screenshot, or HMR results; do not weaken existing acceptance tests —
repair stale harnesses instead.

## Open questions

None blocking. If Firefox or WebKit binaries are missing, record those engines
as BLOCKED and finish the report with the engines that actually ran.

---

# M11.12 — GitHub / npm registry / release synchronization plan

Goal: make the local repo, the public GitHub repo, and the published npm
packages tell one accurate story, without publishing or pushing anything
without explicit approval.

## Verified current state (inspected 2026-11-19, read-only)

- Local worktree `neon-newspaper`: branch `build-streetui-toolchain`, HEAD
  `ccccfff3d830c7d9a78aa76c1dbefad83e34d60a`, with large **uncommitted** M8–M11
  changes. Remote: `origin https://github.com/hassanmubiru/StreetUI.git`.
- GitHub `main` (via `git ls-remote`): `7244bf2e04635607f8beff5d3c6790eeb092288d`
  — different from local HEAD; nothing has been pushed.
- npm dist-tags (registry HTTPS API): `streetui` and `@streetui/cli` are both
  `{ prev: "2.3.0", latest: "3.1.6" }`. Published 3.1.6 artifacts were packed
  **from this worktree** (`_from: …/neon-newspaper/dist-tarballs/…`) around
  2026-11-16, i.e. **before** M10/M11. `streetui@3.1.6` exports `.`,
  `./server`, `./testing`, `./package.json` (ESM+CJS); `@streetui/cli@3.1.6`
  exports `.`; both `typescript: ^5.6.3`, `sideEffects: false`, MIT.
- `@streetui/playground`: **404 on the registry — not published.**
- Main checkout `/home/error51/Downloads/StreetUI`: packages at **3.1.1**;
  only docs were mirrored there (README, CHANGELOG M10/M11 entries,
  `docs/toolchain/` M10+M11 set). Worktree packages are at **3.1.6**.

### Discrepancy classification

| Item | Status |
|------|--------|
| M10/M11 implementation (worktree) | `LOCAL_ONLY` — uncommitted, not on GitHub main, not on npm |
| `streetui` / `@streetui/cli` versions | worktree `3.1.6` == npm `latest` (but published content predates M10/M11 → `PACKAGE_CONTENT_MISMATCH` for new features) |
| Main checkout vs worktree | `DIVERGED` (3.1.1 vs 3.1.6; docs partially synced) |
| `@streetui/playground` | `LOCAL_ONLY` — no npm publication exists |
| Root README version text | stale (`3.0.2`) in both checkouts' top badge; Versioning sections fixed to 3.1.1/3.1.6 |

## Ordered tasks for the implementation agent

1. **Full registry audit** for every package in `scripts/publish-packages.mjs`
   `PUBLISH_ORDER` (17 + `streetui`): `npm view <pkg> --json` (or the registry
   HTTPS API when npm is blocked), recording versions, dist-tags, `time`,
   `readme`, `exports`, `bin`, `dependencies`, `engines`, deprecation. Mark any
   unreachable package `BLOCKED` with the exact error.
2. **Published tarball inspection** for `streetui@3.1.6` and
   `@streetui/cli@3.1.6`: `npm pack <pkg>@3.1.6` into `/tmp/streetui-npm-audit`,
   extract, verify file list, `package.json`, README, `bin`/`exports` targets,
   declarations, templates, and scan for secrets/temp files. Compare against
   local `npm pack --dry-run --json` output; record content mismatches
   (expected: M10/M11 absent from published tarballs).
3. **Independent consumer installs** outside the monorepo: install the
   *published* `streetui@3.1.6` and `@streetui/cli@3.1.6`; verify
   `import * as StreetUI from 'streetui'`, `streetui/server`,
   `streetui/testing` (they exist in the published `exports`), CLI `--help`,
   `create`, generated-project install, `dev`, `build`, `preview`. No workspace
   links or aliases. Confirm the published artifacts lack only the new M10/M11
   features, not existing ones.
4. **GitHub sync (approval-gated)**: review `git status`/`git diff`, update the
   stale root README version badge (`3.0.2` → actual), review `AGENTS.md`, then
   commit M8–M11 work on `build-streetui-toolchain` and push/PR only after
   explicit user approval. Do not rewrite history or force-push.
5. **Release readiness gate (no publish)**: typecheck, unit tests, builds,
   lint, browser tests, M10+M11 E2E, external-install, exports map, runtime
   deps (`typescript` only for CLI; Playwright optional), Node `>=18`, README
   inclusion in tarballs, changelog accuracy, version compatibility, tarball
   contents, and a secrets/private-file scan. Use `scripts/release-check.mjs`
   and `scripts/pack-tarballs.mjs` per repo process.
6. **Final sync report** appended to `docs/toolchain/m11-report.md` (or a new
   `m11-release-sync.md`): local git status, GitHub sync status, npm
   versions/dist-tags, metadata and tarball findings, independent install
   results, README/changelog status, remaining discrepancies, files awaiting
   commit, and release work awaiting approval.

## Constraints

- **No npm publish, no GitHub releases, no push, no version bumps** without
  explicit user approval and a release plan.
- Do not publish `@streetui/playground` without approval; it is currently
  unpublished by design.
- Do not claim published artifacts contain M10/M11 features; they predate them.
- Never discard local uncommitted work during inspection or sync.

## Open questions (need user decision before execution completes)

1. Release version for the M10/M11 content: patch (`3.1.7`) or minor (`3.2.0`)?
   Recommendation: minor, since the feature set is large and additive.
2. Publish `@streetui/playground` in that release or keep it local-only?
   Recommendation: keep it local-only until explicitly requested.
3. GitHub sync method: PR from `build-streetui-toolchain` (recommended) or
   direct push to `main`?

---

# M11.13 — 3.2.0 Release Closure plan

Goal: prove the published 3.2.0 release end to end and reconcile GitHub `main`
with it. **No republish, no dist-tag edits, no history rewrite, no merge
without explicit authorization.**

## Verified state (2026-11-19, read-only)

- All 18 packages were verified at `latest: 3.2.0` after publication and
  propagation (full-set check completed in the previous turn).
- **PR #1 is OPEN, `mergeable: CONFLICTING`, `mergeStateStatus: DIRTY`** —
  head `build-streetui-toolchain` @ `b8d7833eca6b07b0da2fb9050e13447511f25bdf`,
  base `main` @ `7244bf2e…`. Main diverged from the branch base `ccccfff3`;
  conflicts must be resolved before any merge.
- PR checks: **Vercel = fail** on the `streetjs-website` deployment
  (`dpl_7Y1C3ZQPtWLDTXgJ1Hf4opgcdakP`); Vercel Preview Comments = pass.
  The deployment targets `examples/streetjs-website` (a separate docs site),
  so it may be an unrelated integration — but that must be proven from logs,
  not assumed. Copilot review was quota-blocked: **not a real review**.

## Ordered tasks for the implementation agent

1. **Registry completion re-verification (no republish).** For all 18
   packages: `npm view <pkg> version|dist-tags|time --json`. Assert `latest`
   is exactly `3.2.0` for each and record `time`. If any tag still lags, wait
   and re-check; never republish to fix propagation.
2. **Published 3.2.0 tarball verification (all 18).** `npm pack <pkg>@3.2.0`
   into `/tmp/streetui-release-3.2.0/`, extract, and check manifest, README,
   `exports`/`bin` targets, declarations, templates, runtime files, integrity,
   and secrets. Confirm M10/M11 capabilities exist in the `streetui` and
   `@streetui/cli` artifacts (CLI `playground` command + updated READMEs).
3. **Independent consumer installs of the published release.**
   - `streetui@3.2.0`: ESM + CJS + `streetui/server` + `streetui/testing`
     imports, SSR smoke, installed version recorded.
   - `@streetui/cli@3.2.0`: `--version` = 3.2.0, `--help`, `create`, registry
     `npm install`, `dev` (+ an HMR edit), `build`, `start`, `doctor`, and the
     documented agent workflow where applicable. Confirm Playwright remains
     optional/absent by default. No workspace links.
4. **PR investigation.** `gh pr view 1 --json commits,files,reviews,comments`
   for commit/file counts and review state; `gh pr checks 1` for CI results.
   Get the Vercel failure cause (`npx vercel inspect
   dpl_7Y1C3ZQPtWLDTXgJ1Hf4opgcdakP --logs`, or the Vercel dashboard if auth is
   missing) and classify it: unrelated site integration vs real build failure
   vs misconfigured project, and whether it is a *required* check.
5. **Targeted manual review** of the critical diffs: toolchain resolver/
   transform, dev server, HMR client/protocol, builder, playground control API,
   automation provider, session auth/token revocation, publish scripts, and the
   3.2.0 version coordination. Record findings; do not treat Copilot's quota
   failure as a review.
6. **Conflict resolution (no history rewrite).** `git fetch origin`, merge
   `origin/main` into `build-streetui-toolchain` (merge commit, **not** rebase),
   resolve conflicts in README/CHANGELOG/manifests/version files, keeping the
   3.2.0 coordination and both sides' compatible changes. Re-run the full
   verification suite (unit tests, typecheck, builds, release-check, M10+M11
   E2E where affected) before pushing the merge commit.
7. **Merge only with explicit user authorization.** Then verify the merge
   commit on `main`, the presence of M8–M11 sources on `main`, README/CHANGELOG
   on GitHub, and that merged source corresponds to the published 3.2.0
   artifacts.
8. **Final acceptance report** appended to `docs/toolchain/m11-release-sync.md`
   (and mirrored to the main checkout): all 18 versions + dist-tags, tarball
   integrity results, independent install results, PR + merge-commit status,
   Vercel findings and disposition, review status, remaining discrepancies —
   each classified VERIFIED / PARTIAL / BLOCKED / FAILED. Remove any stale
   "propagation pending" language.

## Constraints

- No republish, no version bumps, no dist-tag modification, no GitHub releases
  without new explicit approval; `@streetui/playground` stays unpublished.
- No merge, force-push, rebase, or history rewrite; merging PR #1 requires the
  user's explicit go-ahead after conflicts are resolved and checks understood.
- Do not dismiss the Vercel failure without its actual log-based cause.

## Open questions

1. After conflicts are resolved and verification passes, may PR #1 be merged?
   (Authorization required — this is the only remaining gate for GitHub/main
   synchronization.)
2. If the Vercel deployment is an unrelated/misconfigured integration for
   `examples/streetjs-website`, should it be disabled/repointed by the user
   rather than treated as a release blocker? Recommendation: document it as
   unrelated to the framework release and let the user adjust the Vercel
   project settings.

---

# PART A — M11.13 final 3.2.1 closure (plan)

Verified state (2026-11-19, read-only):

- PR #2: **OPEN, MERGEABLE (UNSTABLE)**, head `187dadde`, target `main`.
  Copilot review quota-blocked again (not a real review).
- CI on PR #2: Node 18/20/22/24 all fail in ~3 s with the same annotation —
  **"The job was not started because your account is locked due to a billing
  issue."** Build/release gates skipped as a consequence. This is still an
  account-level blocker, not a code failure. Owner action required: resolve
  GitHub billing so jobs can start.
- Vercel deployment for `streetjs-website` fails again (`dpl_AtEbVQfLArqwBbkTzTvDBiSSfhr1`);
  unrelated docs-site integration, logs require Vercel auth.
- npm: 3.2.1 was verified live for all 18 packages with declarations in the
  published `@streetui/core` artifact (consumer `tsc` passes).

Tasks for the implementation agent (verification only, no merges/publishes):

1. Re-verify all 18 dist-tags + versions + `time` at 3.2.1; download all 18
   published tarballs, check manifests, README inclusion, exports, declarations,
   dependencies, integrity; run the TS consumer check for **all 11** packages
   affected by D-1 (not just core), in independent consumer projects. Confirm
   D-1 resolved in every affected package.
2. Document discrepancies: `main`'s root README still says **3.2.0** while the
   changelog says **3.2.1** (PR #1 merged before the corrective work). This is
   resolved only by merging PR #2 — classify PARTIAL until then, do not edit
   `main` directly. CLI docs already include the `playground` command and the
   AI-agent workflow (published 3.2.1 README).
3. GitHub metadata: recommend (do not apply) the proposed description and the
   topic list `typescript, frontend-framework, ui-framework, compiler, reactive,
   dom-renderer, server-side-rendering, developer-tools, ai-agents`; check
   license/links/releases and report gaps.
4. Final closure classification appended to `docs/toolchain/m11-release-sync.md`
   §14: PR #2 OPEN/MERGEABLE, CI BLOCKED (billing), Vercel FAILED (unrelated),
   npm 3.2.1 VERIFIED incl. declarations, docs PARTIAL until PR #2 merges.
   **Stop before merging PR #2 — it needs explicit approval.**

# PART B — M12 developer adoption (plan)

Goal: prove an external developer can discover, install, build, debug, and
deploy a real StreetUI application using only published packages and accurate
documentation. No random new framework features.

Branch: create `m12-developer-adoption` **after PR #2 merges** (clean,
synchronized base). If the user does not approve that merge, branch from
`build-streetui-toolchain` instead and record the divergence.

## Phases (each ends with typecheck, tests, build, lint, docs, changelog)

1. **M12.1 Onboarding audit** using only published 3.2.1: full 14-step journey
   (discover → install → create → install deps → dev → structure → component →
   state → routing → forms → data → styling → build → production). Record every
   confusing/broken/undocumented step in `docs/toolchain/m12-onboarding-audit.md`
   and fix genuine onboarding defects (not framework rewrites).
2. **M12.2 Starter template audit** for all 10 templates (basic, ssr, counter,
   todo, form, routing, signals, components, data-fetching, interactive):
   install, current public APIs, accurate TS types (post-D-1), run, build,
   structure, README clarity, error handling. Improve weak templates while
   preserving compatibility; separate introductory examples from
   production-oriented starters in the template READMEs.
3. **M12.3 Complete example application** — inspect `examples/` first to avoid
   duplicating `streetui-stress-app` ("Ledger" console). If a production-style
   SaaS dashboard is distinct, build `examples/streetui-dashboard` entirely with
   public StreetUI APIs: shell, multiple routes/navigation, reusable components,
   reactive state, validated forms, data fetching with loading/error states,
   tables/filtering, theming, responsive layout, accessibility, auth integration
   points (documented, not faked), SSR where appropriate, and tests. Real API
   integration only where available; demo data clearly labeled. No
   React/Vue/Svelte.
4. **M12.4 Documentation system** reorganization into the six required sections
   (getting started, core concepts, application development, server rendering,
   developer tools, production) with an index in `docs/README.md`; every code
   example verified against the actual implementation — no hypothetical APIs.
5. **M12.5 API + TypeScript audit**: confusing names/signatures, inference,
   generic complexity, error quality, config consistency; representative public
   API tests; ESM + CJS entry verification. No breaking renames — prepare an ADR
   + compatibility plan for anything proposed as breaking.
6. **M12.6 Deployment readiness**: verified workflows for conventional Node
   hosting, a Dockerfile example, static hosting limits (no SSR claims), and
   SSR-capable hosting. Document build/start commands, env vars, assets, health
   checks, logging, graceful shutdown; test them against a real scaffolded app.
7. **M12.7 Accessibility/responsive audit** of examples and the Playground:
   semantic HTML, keyboard/focus, form labels, error announcements, dialog
   behavior, responsive layouts, reduced motion, measurable contrast. Fix only
   genuine framework-level defects; separate app-design issues from framework
   bugs.
8. **M12.8 Performance evidence** using existing harnesses
   (`scripts/toolchain-perf.mjs`, browser benchmarks): startup, build, render,
   hydration, reactive updates, keyed lists, route transitions, memory where
   measurable. Record environment, methodology, warm-up, sample counts,
   variance, limitations. No unverified optimizations or competitor claims.
9. **M12.9 Compatibility**: supported browser/Node matrix within available
   engines, ESM/CJS behavior, CSS/asset handling, package resolution,
   unsupported patterns doc (`docs/toolchain/npm-compatibility.md` update).
   Preserve the independent toolchain; no bundler compatibility layer.
10. **M12.10 Community readiness**: CONTRIBUTING.md, issue/PR templates, code
    of conduct, security policy, and a public roadmap with classified items
    (completed / in progress / planned / under consideration, no dates).
11. **M12.11 npm release quality**: full release gate + consumer verification
    (metadata, README, exports, declarations, version coordination, tarballs,
    independent installs). No publish without approval; playground unpublished.
12. **M12.12 AI-agent DX preservation**: re-run M10 agent E2E and M11 visual
    E2E to prove create/modify/diagnose/inspect/screenshot/interact/HMR/build
    still work; improve agent docs/workflows. No MCP server.
13. **M12.13 External developer acceptance test**:
    `scripts/toolchain-external-developer-e2e.mjs` implementing the full
    18-step acceptance (install published packages → create → multi-page app →
    components → state → navigation → validated form → data fetch →
    loading/error → styling → production build → production start → real
    browser interactions → screenshot → console/runtime error checks → content
    assertions) in Chromium and Firefox, with BLOCKED for unavailable engines
    and machine-readable results under `benchmarks/results/toolchain/`.

## Final M12 report (`docs/toolchain/m12-report.md`)

The 18 required sections (executive summary, release closure, onboarding,
templates, example app, docs, API audit, deployment, accessibility, performance,
compatibility, community, npm verification, AI-agent workflow, Chromium and
Firefox results, limitations, GitHub synchronization, reproduction commands),
each capability classified VERIFIED / PARTIAL / BLOCKED / NOT IMPLEMENTED.

## Constraints

- No merges, publishes, dist-tag edits, GitHub releases, or settings changes
  without explicit approval; `@streetui/playground` stays unpublished.
- No history rewrite/force-push; preserve unrelated work; no hypothetical APIs,
  benchmarks, hosting adapters, or fabricated browser results.
- Backwards compatibility throughout; breaking proposals only via ADR.

## Open questions

1. **May PR #2 be merged now?** Recommended yes: it makes `main` match the
   published 3.2.1 and gives M12 a clean base. Without it, M12 branches from
   `build-streetui-toolchain` and `main` stays at 3.2.0 docs.
2. Example application: new `examples/streetui-dashboard` (recommended if
   distinct from Ledger) or extend `examples/streetui-stress-app`?
3. May the repo description/topics be updated by the agent, or will the user
   apply them? Recommended: user applies — settings changes need approval.

---

# M13 — Independent Adoption and Production Hardening (plan)

Goal: prove StreetUI apps integrate with real HTTP services, pass meaningful
accessibility checks, run reliably across supported environments, and deploy
with documented production workflows. No framework rewrite.

## Verified baseline (2026-11-22, read-only)

- npm `streetui` and `@streetui/cli`: `latest: 3.2.1` (all 18 published at 3.2.1).
- PR #2 (3.2.1 corrective): OPEN at `d5d1ce1`; PR #3 (M12 adoption): OPEN at
  `6ab3670`, MERGEABLE (UNSTABLE). PR #1 merged (M8–M11 on main).
- Dashboard example exists with populated SSR, 13 tests, and a Dockerfile.
- CI still blocked by the GitHub billing lock; Vercel `streetjs-website` fails
  on an unrelated docs-site integration.

## Ordered phases

1. **Baseline + integration audit.** `git log --graph`, PR states, README/
   changelog/metadata consistency (3.2.1). Do not merge PRs without approval.
   When PR #2 is authorized to merge, integrate latest `main` into the M12
   branch with a normal merge commit (no rebase/force-push).
2. **M13.2 Full axe-core accessibility audit.** Install axe-core as an
   optional dev-only tool (no runtime dependency). Add
   `scripts/toolchain-a11y-axe.mjs` to audit `/`, `/users`, `/projects`,
   `/settings`, forms, nav, theme controls, loading/error states, and 404 on
   the dashboard in real Chromium + Firefox. Machine-readable report at
   `benchmarks/results/toolchain/a11y-axe.json` with violations classified
   (framework vs application vs tooling). Fix genuine issues in the dashboard
   (and framework only if a real framework defect is shown). BLOCKED if
   axe-core cannot be installed.
3. **M13.3 WebKit verification.** Try `npx playwright install webkit` plus
   system deps (`npx playwright install-deps webkit` where permitted). If it
   launches: run dashboard dev + production SSR, routing, forms, reactive
   updates, CSS/assets, hydration, HMR, console cleanliness, and the M11
   automation workflow on WebKit. Otherwise record BLOCKED with exact commands
   and missing dependencies. Publish an explicit browser matrix
   (Chromium/Firefox/WebKit × dev/prod/HMR/forms/SSR).
4. **M13.4 Node compatibility matrix.** Node 18/20/22/24: package install,
   CLI startup, scaffolding, typecheck, dev server, HMR, build, start,
   playground, and the developer acceptance workflow where appropriate. Use
   locally available runtimes (`npx node@<v>` or version managers); record
   BLOCKED for any version that cannot actually run. CI remains owner-action
   (billing) and must not be reported as passing.
5. **M13.5 Docker production verification.** If Docker exists: build the
   dashboard image, inspect output files, run the container, verify SSR,
   assets, nested routes, health check, graceful shutdown, env vars, and clean
   exit. Record image size and unnecessary files. Otherwise BLOCKED with the
   exact commands. Do not optimize size without measurements.
6. **M13.6 Real HTTP integration.** Add a deterministic local JSON test API
   (separate Node process, no frontend server logic): list/fetch/search/create/
   update with validation errors, server errors, simulated delays, and retry
   scenarios. Point the dashboard at it through `createClient({ baseUrl })`
   behind a config flag (`DATA_SOURCE=demo|http`), keeping the demo-data mode
   intact. Demonstrate loading/success/empty/network errors/validation errors/
   mutation success+failure/retry/cancellation with real HTTP transport.
7. **M13.7 Resource and mutation reliability.** Tests for repeated/concurrent
   requests, cancellation, stale responses, error recovery, retries, loading
   transitions, mutation failures, disposal, and memory cleanup. Fix only
   demonstrated defects; no new resource system.
8. **M13.8 SSR + hydration reliability.** Verify initial SSR, awaited data,
   nested routes, 404, server errors, hydration state transfer, asset URLs,
   CSS handling, nested-route refresh, graceful shutdown, and real browser DOM
   after hydration (mismatch detection where measurable).
9. **M13.9 Production security review.** Escaping/XSS, URL handling, env var
   exposure, SSR data serialization, auth integration boundaries, file/asset
   handling, server config, error responses. No secrets in browser bundles; no
   invented identity provider. Document the frontend/backend security boundary.
10. **M13.10 Performance baseline.** CLI/dev startup and build timings (existing
    `toolchain-perf.mjs`) plus browser initial render/hydration/reactive
    updates/routing/large lists with methodology (engine, OS, Node version,
    sample count, warm-up, variance). No speculative optimizations or
    cross-framework claims.
11. **M13.11 Preservation suite.** Unit tests, typechecks, builds, lint,
    template audit, external-install, agent workflow E2E, visual browser E2E,
    external developer E2E, accessibility audit, Docker acceptance, SSR
    acceptance — separated per engine, no skipped failures, no weakened tests.
12. **M13.12–13 Docs + reference quality.** Browser support matrix, Node
    matrix, accessibility guide, Docker deployment guide, external API
    integration guide, SSR/hydration troubleshooting, production security
    guidance, resource/mutation behavior, and known limitations. Keep the
    dashboard easy to install/understand/typecheck/build; separate demo
    content from production integration code.

## Constraints

- No merges, publishes, dist-tag edits, GitHub releases, or settings changes
  without explicit approval; `@streetui/playground` stays unpublished.
- axe-core, the local test API, and any browser binaries are dev/test-only —
  never runtime dependencies.
- No fabricated results: unavailable WebKit/Docker/Node versions are BLOCKED
  with exact commands and reasons. No weakening of existing tests.
- Backwards compatibility throughout; no second reactive/resource system, no
  React/Vue/Svelte, no replacement toolchain.

## Validation commands (per phase)

- `node scripts/toolchain-a11y-axe.mjs --engines chromium,firefox`
- `node scripts/toolchain-external-developer-e2e.mjs --engines chromium,firefox,webkit`
- `node scripts/toolchain-agent-visual-e2e.mjs --engines chromium,firefox,webkit`
- `node scripts/toolchain-template-audit.mjs`
- `node scripts/toolchain-external-install.mjs`
- `node scripts/release-check.mjs`
- `node scripts/toolchain-perf.mjs`
- Dashboard: `tsc --noEmit`, `vitest run`, `streetui build`, `streetui start`

## Open questions (need user decision)

1. May PR #2 and PR #3 be merged (recommended before the M13 integration step,
   so M13 branches from synchronized `main`)?
2. Is a dev-only `npm install --no-save @axe-core/playwright axe-core` allowed
   (required for the accessibility audit)?
3. May I run `npx playwright install webkit` (and `install-deps` if needed) in
   this environment, and is Docker available for the container verification?
4. For the HTTP integration example: use a Node-built deterministic JSON test
   API on localhost (recommended) or an external public test API?

