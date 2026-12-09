# M15 — CI recovery, ecosystem integration and reliability

## Objective and hard boundaries

Finish M15 locally on top of the existing M8–M14 work without weakening a gate.
The published release remains **3.2.2** (18 coordinated packages plus
`create-streetui`, 19 total). Do not bump a version or publish anything.
`@streetui/playground` stays private and outside the release set.

No branch switch, stage, commit, push, PR creation/merge, rebase, force-push,
history rewrite, tag, GitHub release, or destructive cleanup is authorized. Never
use `git add -A`. Do not claim repository synchronization while M13–M15 exists
only locally. Only a successful GitHub Actions run is GitHub CI evidence; the
account billing lock remains **BLOCKED**.

Keep the independent toolchain and existing compiler/runtime/renderer. No React,
Vue, Svelte, Preact, Solid, Vite/Webpack/Rollup replacement, second reactive
runtime, `any`, new CLI runtime dependency, automatic audit fix, or test
weakening. Run server/browser harnesses sequentially.

## Confirmed starting state — re-read before editing

- HEAD is `6ab3670c` on `m13-production-hardening`; the tree contains many
  tracked generated changes/deletions plus uncommitted source/docs/tests and
  untracked M13–M15 files. Regenerate inventories rather than trusting old path
  counts. Earlier `/tmp/streetui-m15-*` backups are not sufficient for the new
  content/checksum requirements and must be preserved, not overwritten.
- Many M15 edits already exist. Review and complete them; do not recreate them:
  shared browser/dev-server helpers, workflow rewrites, state mutation/client
  edits and tests, and dashboard `http-data.ts`, `http-patterns.ts`,
  `http-data.test.ts`, `http-e2e.test.ts`.
- `scripts/lib/public-packages.mjs` currently has a malformed `'context'` entry;
  fix this before expecting any importer to run. `public-packages.test.mjs`,
  `perf-stats.mjs`/test, `dependency-audit.mjs`, the HTTP/API guides and M15
  report are still absent even though package scripts/workflows reference some.
- `scripts/visual-a11y-axe.mjs` writes
  `benchmarks/results/v2.5/visual-a11y.json`, while the workflow uploads
  `benchmarks/results/visual-a11y-axe.json`; its last recorded browser run was
  `ERROR` with a closed page/context/browser. Align the workflow to the existing
  versioned artifact path and repair the launch/readiness/cleanup sequence.
- `toolchain-registry-e2e.mjs` still has a non-Firefox→Chromium fallback and
  pins 3.1.6. `toolchain-registry-smoke.mjs` also checks 3.1.0 and incorrectly
  says `create-streetui` is unpublished. Derive registry expectations from the
  workspace/current target and remove stale narrative in both.
- Browser artifacts generally lack one or more of requested/actual engine and
  requested/actual mode. Several harnesses exit 0 for `BLOCKED`, `FAIL`, or
  `ERROR`, so a GitHub job could be green without a verified scenario.
- The committed mutation allowed overlapping transports with last-run-wins
  state/callbacks; it was not serialized. The current uncommitted edit adds a
  per-run signal and aborts the previous same-instance transport. This must be
  reviewed against the contract below, not accepted merely because tests exist.
- `examples/streetui-dashboard/src/data.ts` names the wrong environment variable;
  implementation/tests use `STREETUI_PUBLIC_DASHBOARD_API_URL`. The server-only
  auth/retry/CRUD/upload helpers need real-socket coverage and actual SSR use.

## Ordered implementation

### 0. Mandatory preservation before any further source/config/test change

1. Create a new, uniquely timestamped `/tmp/streetui-m15-prechange-*` directory.
   Keep it and all earlier backups throughout M15.
2. Record HEAD, branch/upstream, `git status --short --branch`, porcelain `-z`
   status, and complete changed/untracked path lists. Save a full-index **binary**
   diff of tracked changes (`git diff --binary --full-index HEAD`).
3. Archive the actual contents of all non-ignored untracked files from
   `git ls-files --others --exclude-standard -z` into a tar archive; an inventory
   alone is insufficient. Preserve paths, including source, docs, tests and the
   current plan. Do not archive the repository's generated dependency trees.
4. Classify every path into:
   - intentional source/config/docs/tests;
   - generated evidence/reports/benchmark output;
   - generated dependencies/build/cache (`node_modules`, `.turbo`, `dist`,
     `dist-tarballs`, `.vite`, logs, tsbuildinfo).
   Maintain a source-only allowlist for any later isolated copy or approved
   staging. Generated evidence may support reports but is not a source commit.
5. Write SHA-256 checksums for the patch, archive and metadata; verify them and
   list the archive. Record file counts and byte sizes. Confirm the patch is
   non-empty and binary-safe. Do not start implementation until this succeeds.

### M15.1 — Synchronization and external CI status

1. Re-run `toolchain-sync-audit.mjs` and `reconcile-registry.mjs` against all 19
   packages. Keep committed/pushed/PR/main/npm as separate columns; matching npm
   tarball integrity does not prove Git synchronization. Add
   `reconcile-registry.mjs --check` for machine-readable version/publication
   mismatches without changing the registry.
2. Record local/remote SHAs, PR #2/#3, releases/tags and the separate Vercel
   failure. Re-read Actions annotations. If billing still prevents startup,
   record the exact owner action and `CI: BLOCKED`; do not dispatch or substitute
   local results as a workaround.
3. Git integration remains an approval gate. If later approved, prefer a new
   separate worktree based on the approved source commit, reviewed source-only
   commits, and one consolidated PR. Do not contaminate this worktree, merge, or
   close existing PRs. Until then final GitHub synchronization is BLOCKED.

### M15.2/M15.3 — Workflow recovery and browser-test integrity

1. Retain frozen installs, all M14 release gates, read-only permissions,
   push/PR/dispatch triggers, ref-scoped concurrency, timeouts, Node 18/20/22/24,
   JUnit output and `if: always()` artifact uploads. Ensure `test:ci` cannot
   overwrite another package's XML and uploads cover root/package/example/app
   artifact locations.
2. Complete `scripts/lib/browser-engines.mjs` as the strict shared boundary:
   reject unknown engines/modes; expand `both` to exactly `dev` and `prod`;
   deduplicate without reordering surprises; use only same-engine executable
   fallback; assert `browserType().name()` after launch. Add unit tests for all
   engines, aliases, invalid values, fallback and mismatched launched engines.
3. Every maintained Playwright harness invoked by CI/M15 must emit, including on
   BLOCKED/FAIL/ERROR where actual values may be null:
   `requestedEngine`, `actualEngine`, `browserVersion`, `requestedMode`,
   `actualMode`. Keep legacy `engine`/`mode` aliases only where consumers need
   them. Fixed-purpose Chromium/dev harnesses must declare those requested values
   explicitly rather than omitting them. Actual mode comes from the fixture/server
   construction, not by copying the requested string.
4. Migrate `toolchain-registry-e2e.mjs`, `toolchain-registry-smoke.mjs`,
   `toolchain-hmr.mjs`, `visual-a11y-axe.mjs`, agent/registry/playground variants
   and any remaining launch sites found by the audit. Chromium-only assistive or
   agent runs may remain intentionally single-engine, but must use verified
   launch and truthful identity fields. Never replace WebKit/Firefox with
   Chromium, or prod with dev.
5. Have `startDevFixture` report `mode: 'dev'` and expose startup diagnostics.
   For visual axe, use shared launch, explicit app readiness instead of arbitrary
   sleeps, page/browser disconnect diagnostics, and ordered page → browser →
   fixture cleanup. Preserve axe tags/rules, focus checks and scenario catalogue.
   Change the workflow upload to `benchmarks/results/v2.5/visual-a11y.json` and
   add a workflow-audit assertion so the paths cannot drift again.
6. Compare pre/post-migration scenario names and assertions for browser,
   Firefox, website performance/axe, visual axe and Orca harnesses. Preserve the
   workload; remove stale esbuild comments. Do not compare performance produced
   by different modes/workloads.
7. Add shared, unit-tested exit semantics: FAIL/ERROR always nonzero; BLOCKED is
   nonzero under CI/`--require` and remains an explicitly recorded local
   capability result otherwise. A requested engine/mode with no verified result
   must fail CI. No `continue-on-error`, `|| true`, or overall pass based on only
   one engine when several were requested.
8. Extend `ci-workflow-audit.mjs` beyond string self-checks: validate required
   artifact paths, strict exit wiring, no stale engine fallback/undeclared
   esbuild import, and no hardcoded registry release version in active harnesses.
   Keep node-matrix packed/npm outputs target-specific.

### M15.4 — Release governance (local/dry-run only)

1. Repair and unit-test `scripts/lib/public-packages.mjs`: exact 19 names, unique
   membership, dependency-topological `PUBLISH_ORDER`, manifests/licenses,
   required exports/files, 18-package lockstep plus `create-streetui`, and
   playground exclusion/private status. Set `packages/playground/package.json`
   `"private": true`; do not add it to any inventory used for publication.
2. Reuse this inventory in `api-inventory.mjs` and every release/registry script.
   Remove hardcoded 3.1.x/current-publication assumptions. Registry tests use a
   workspace-derived expected version or explicit override and record whether
   the target is local-packed or npm-registry.
3. Extend consumer smoke with a strict NodeNext TypeScript consumer for every
   package/subpath that exposes a library API, including `streetui/server`,
   `streetui/testing` and compiler diagnostics. Check `create-streetui` through
   its bin contract rather than inventing a root library export.
4. Run only: release build/check/metadata-check → pack → verify → consumer smoke
   → publish **dry-run** → read-only registry verification/npm-target matrix.
   Never invoke real publish. Confirm exactly 19 intended tarballs and no
   playground tarball.

### M15.5 — Public API and mutation concurrency

1. Make `api-inventory.mjs` cover all 19 package manifests and declared subpaths;
   bin-only packages are classified explicitly. Use TypeScript's checker for
   declaration/re-export reachability instead of expanding regex guesses. Compare
   declaration exports with runtime ESM/CJS exports where loadable, config types,
   collisions, dependency declarations and README coverage. Emit JSON and
   `docs/toolchain/m15-api-consistency.md`, separating reproduced defects from
   ADR-only proposals. No breaking renames/removals in M15.
2. Preserve the established mutation contract:
   - calls on one mutation are **last-run-wins/superseding for state and
     callbacks**, not serialized; the previous same-instance run may therefore
     be aborted when a newer run starts;
   - independent mutation instances remain concurrent and must never abort one
     another;
   - one-argument mutators, existing promise settlement, reset semantics and
     legacy post-dispose invocation behavior stay compatible;
   - each live run receives a fresh `MutationRunContext { signal }` as the second
     argument; dispose aborts only the active run and releases its controller;
     stale resolutions/rejections never write state or fire newest-run callbacks.
   Document the transport-cancellation behavior explicitly in the state README
   and changelog so it is not a silent behavior change. Do not introduce a new
   global concurrency mode unless a test proves this contract insufficient.
3. Review/complete `mutation.test.ts` and `client.test.ts` for: one-argument
   compatibility; same-instance abort; independent-instance concurrency; fresh
   signals; abort-on-dispose/idempotent cleanup; abort rejection never becoming
   success; transport ignoring abort still cannot overwrite newer state; real
   `Client.mutation` signal forwarding. Keep the case-insensitive header test and
   change header merging only for a reproduced defect.
4. State plainly in API docs/tests: HTTP abort cancels client waiting/transport
   where supported; it is **not server-side rollback**, and a server write may
   already have completed.

### M15.6/M15.7 — Real HTTP integration and examples

1. Extend the existing dashboard/showcase/account examples; add no duplicate app
   or production backend. Record an examples coverage table.
2. Complete the dashboard's existing helpers for REST/JSON, injected Bearer auth,
   pagination/filter/search, CRUD + refetch, cancellation, typed errors,
   idempotent-read retry/backoff/`Retry-After`, and FormData upload. Fix the env
   name drift. Writes pass through once unless an application supplies an
   idempotency key and server support; do not implement unsafe automatic write
   retries.
3. Wire `server.ts` to inject a server-only client/data source into `createState`;
   the browser continues to receive only the public base URL and serialized data.
   Never put credentials in `STREETUI_PUBLIC_*`, HTML, state islands or browser
   bundles. Document HttpOnly-cookie alternatives.
4. Expand the existing test-only `node:http` server to real-socket coverage for
   query-reflected pages, auth success/401, 404/409, bounded 429/500 retries,
   delayed aborts, CRUD/refetch, multipart bodies and live-api SSR. Use dummy
   tokens only; close servers/sockets in teardown. Add focused unit tests for
   `http-patterns.ts` rather than relying only on mocks.
5. Write `docs/toolchain/http-integration.md`, link dashboard/docs/state README,
   and document that `createClient` JSON bodies are not an upload API. Typecheck,
   test, build and SSR-run each changed example; preserve mock-mode operation.

### M15.8 — Dependency and supply-chain audit

1. Add `scripts/dependency-audit.mjs` with TypeScript compiler API + Node
   built-ins. Check declared vs imported dependencies across source/config/
   scripts, internal `workspace:*` consistency, lockfile importers, licenses and
   duplicate/unused candidates. Fail deterministic first-party policy defects;
   report removal candidates only after source/graph proof.
2. Encode narrowly documented exceptions for optional Playwright loading and
   build-time/transitive inputs. Verify CLI/streetui TypeScript runtime use,
   playground `fflate`, CodeMirror/basicSetup inputs, and dev-only tsup/types/
   Playwright before any removal. Rebuild/test after every dependency change;
   do not remove packages merely to silence a warning.
3. Record frozen install, `pnpm dedupe --check`, license JSON and `pnpm audit
   --json` separately. Registry unavailability is BLOCKED, never clean. Never run
   an automatic audit fix. Write target-labelled `dependency-audit.json`.

### M15.9 — Performance measurement quality

1. Add `scripts/lib/perf-stats.mjs` and tests. Preserve raw observations and
   compute count, min/max, mean, median, population variance/stddev and
   nearest-rank p95; define empty/single-sample behavior without NaN leaks.
2. Extend toolchain and real-browser performance harnesses with `--warmup`
   (default **5**) and `--samples` (default **20**), validation and target-specific
   output. Do not silently reduce counts on failure; record incomplete samples.
3. Define and separate measurements:
   - create: fresh target/process each observation;
   - cold dev startup/first SSR: fresh project/server, no claim of OS cache drops;
   - warm dev/SSR/build: explicitly reused prepared project/server as applicable;
   - HMR: warm running server after warmups;
   - CLI startup: new process each time;
   - browser initial render/hydration/reactive work: same existing workload, one
     requested/actual engine and actual version per artifact.
   Never average engines, modes, cold/warm samples or different workloads.
4. Record OS/CPU/memory, Node/pnpm/CLI/Playwright versions, HEAD/dirty state,
   target, mode, sample/warmup counts and load conditions. Compare M13/M14/M15
   only on equivalent host/workload/mode; historical single samples are context,
   not a regression/improvement claim. Profile with `node --cpu-prof` or opt-in
   phase timings only if repeated equivalent measurements demonstrate a cause.

### M15.10 — Documentation

Update README, AGENTS.md, CHANGELOG, docs index, CONTRIBUTING/SECURITY as needed,
ROADMAP and affected package READMEs to match verified behavior. AGENTS.md must
include `create-streetui`, playground/playground-demo/benchmarks, every CLI
command including `playground`, the exact 19-package release set/sequence,
CI/browser/Node/a11y/agent commands and M15. Fix the malformed M14 arrow and stale
Chrome/Firefox-only, WebKit-BLOCKED and unpublished-initializer statements.
Link API, HTTP and M15 reports. Keep published 3.2.2 separate from unreleased
local M13–M15 changes; every claim needs a command/artifact.

### M15.11 — Acceptance and final integrity

Run sequentially, without concurrent servers, and preserve logs/JSON/XML labelled
`local-workspace`, `local-packed`, `npm-registry`, or `github-actions`:

1. `corepack pnpm@9.15.4 install --frozen-lockfile`
2. `corepack pnpm@9.15.4 run typecheck`
3. `corepack pnpm@9.15.4 run build`
4. `corepack pnpm@9.15.4 run lint`
5. `corepack pnpm@9.15.4 test` and `run test:ci`; `run test:scripts`
6. workflow/dependency/API/sync audits
7. release build/check/metadata-check, pack/verify, consumer smoke, template audit
8. node matrix on 18/20/22/24 separately for packed and npm targets
9. functional browser tests for each engine with `--mode both`
10. HMR, CLI security, a11y axe, SSR hydration, agent API/visual and external
    developer E2E for their requested engines
11. external install, both fixed registry harnesses, legacy browser/visual axe/
    website/Orca harnesses affected by migration, and sampled performance suite
12. changed dashboard/showcase/account typecheck, tests, builds and SSR checks.

A clean-checkout final-source run cannot be claimed from this uncommitted tree.
Local workspace/packed evidence is valid only under those labels; clean GitHub
checkout evidence remains BLOCKED until Git integration and billing are resolved.
Classify every acceptance row VERIFIED, PARTIAL, BLOCKED or FAILED with its exact
command, artifact and, for GitHub only, run ID/URL/conclusion.

Write `docs/toolchain/m15-report.md` with: executive summary; synchronization; CI;
workflow improvements; release governance; API; HTTP examples; dependencies;
performance; docs; Node; Chromium; Firefox; WebKit; accessibility; blockers;
exact reproduction commands.

Finally:

- verify the original branch/HEAD and original worktree are preserved, no staged
  changes exist, and no backup/checksum/archive was removed or altered;
- list all added/modified/deleted intentional source paths separately from
  generated evidence and generated files that must remain uncommitted;
- record every test/artifact and its evidence target;
- verify all 19 npm packages still report 3.2.2 and state that no publication or
  version bump occurred;
- state that no Git integration operation occurred without authorization and
  leave GitHub synchronization/CI BLOCKED while changes are local-only;
- do not delete or “clean up” tracked generated files as part of M15.

## Remaining external gates

- **Git integration:** requires explicit user authorization; none is assumed.
- **GitHub Actions:** requires owner resolution of the billing lock, then runs on
  an authorized synchronized branch. Vercel is separate evidence.
- **Unavailable local capabilities:** retain exact BLOCKED reasons; never
  fabricate an engine, mode, sample, CI result or server rollback.
