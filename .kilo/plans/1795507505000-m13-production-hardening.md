# StreetUI M13 — Production Hardening

## Context

M10/M11 delivered the agent-native JSONL workflow and visual browser verification.
M12 delivered the dashboard example, onboarding audit, and 10-template ecosystem.
M13 hardens the toolchain for production: multi-engine browser verification,
Node compatibility, SSR/hydration, security audit, and performance baseline.

Full findings and evidence: `docs/toolchain/m13-report.md`.

## Result

| Task | Result | Evidence |
|------|--------|----------|
| M13.1 Baseline audit | ✅ | git log, m13-report.md |
| M13.2 axe-core a11y (Chromium + Firefox) | ✅ 0 violations / 7 routes | `a11y-axe.json` |
| M13.3 WebKit | ⛔ BLOCKED (host libs) | `webkit-dev.json` |
| M13.4 Node 18/20/22/24 | ✅ all PASS | `node-matrix.json` |
| M13.5 Docker production | ✅ build/health/routes/graceful stop | m13-report.md |
| M13.6 Real HTTP integration + reliability | ✅ 32 dashboard tests + live API SSR | `src/http-*.test.ts` |
| M13.7 Preservation | ✅ typecheck, lint, 109 CLI tests, harnesses | m13-report.md |
| M13.8 SSR + hydration | ✅ Chromium + Firefox + dev regeneration | `ssr-hydration.json` |
| M13.9 Security | ✅ 7/7 | `security.test.ts` |
| M13.10 Performance baseline | ✅ measured | `perf.json` |
| M13.final Docs + changelog | ✅ | `m13-report.md`, `CHANGELOG.md` |

## Tasks

### M13.1 — Baseline audit
- [x] Git graph mapped; PR #1 merged (build-streetui-toolchain → main)
- [x] Release docs M8–M12 exist in `docs/toolchain/`
- [x] Branch `m13-production-hardening` created at `6ab3670c`

### M13.2 — axe-core accessibility audit
- [x] Chromium: 0 violations / 7 routes
- [x] Firefox: 0 violations / 7 routes
- [x] Harness `scripts/toolchain-a11y-axe.mjs`; report `a11y-axe.json`

### M13.3 — WebKit verification + browser matrix
- [x] WebKit: BLOCKED — `libevent-2.1.so.7` and other host libraries missing
- [x] Requires `sudo npx playwright install-deps` — unavailable in this environment
- [x] Harness now records a missing OS library as BLOCKED, not ERROR
- [x] Matrix: Chromium ✅ (dev+prod), Firefox ✅ (dev+prod), WebKit ⛔

### M13.4 — Node compatibility matrix
- [x] Root cause: SSR cache omitted dependency `package.json`; Node 18 has no ESM
      syntax detection → CommonJS link failure (`Named export 'compile' not found`)
- [x] Fix in `packages/cli/src/toolchain/server/ssr-runner.ts` (copy dependency
      manifests via mirrored relative path, not the extension-rewriting helper)
- [x] Regression test in `packages/cli/src/dev-server.test.ts`
- [x] Node 18/20/22/24 all PASS (install, scaffold, build, doctor, dev server)

### M13.5 — Docker production verification
- [x] `docker build` succeeds (node:22-alpine, multi-stage)
- [x] Container reports `healthy`
- [x] `/`, `/users`, `/projects`, `/settings`, `/does-not-exist` → 200
- [x] `/styles.css` → 200 `text/css; charset=utf-8`
- [x] `docker stop -t 10` → exit 0, `OOMKilled=false`

### M13.6 — Real HTTP integration example + resource reliability
- [x] `DataSource` contract in `data.ts`; `createMockDataSource()`
- [x] `http-data.ts` — real HTTP source via `createClient({ baseUrl })`
- [x] Selected by `STREETUI_PUBLIC_DASHBOARD_API_URL` (SSR + client agree)
- [x] Typed `HttpError` for non-2xx; shape validation for malformed payloads
- [x] 14 tests: mapping, abort, errors, retry, refetch-keeps-data, stale race, dispose
- [x] 5 live-HTTP tests: real `node:http` API → real SSR HTML

### M13.7 — Preservation suite
- [x] Dashboard `role="banner"` / `role="main"` landmarks retained (axe still 0)
- [x] `scripts/toolchain-a11y-axe.mjs`, `toolchain-node-matrix.mjs`,
      `toolchain-ssr-hydration.mjs` added; `toolchain-perf.mjs` extended
- [x] CLI typecheck ✅, CLI vitest 109/109 ✅, dashboard typecheck ✅,
      dashboard vitest 32/32 ✅, eslint ✅
- [x] Browser harness ✅, HMR harness ✅, Node matrix ✅

### M13.8 — SSR/hydration verification
- [x] Server markup complete with JavaScript disabled (`of 24 users`, 8 keyed rows)
- [x] Probed server nodes adopted on hydration; no duplicated tree (106 → 106)
- [x] Interactive after hydration; state island matches route
- [x] Dev SSR cache regeneration on edit, and restore on revert
- [x] Bonus fix: SSR rebuild now reports the real diagnostic, not
      `Cannot find module`

### M13.9 — Security review
- [x] `src/security.test.ts` 7/7 pass (traversal plain/encoded, outside-project
      access, WS origin, malformed frames)
- [x] M10 hardening unmodified (bounded buffers, `eventsMaxSize`, revocation)

### M13.10 — Performance baseline
- [x] `scripts/toolchain-perf.mjs` measures create, cold start, first response,
      HMR broadcast, build
- [x] Recorded in `benchmarks/results/toolchain/perf.json`
- [x] 601 ms dev cold start, ~61 ms HMR (60 ms debounce floor), 393 ms build

### M13.final — Docs, changelog, M13 report
- [x] `docs/toolchain/m13-report.md` — findings, changed files, limitations
- [x] `CHANGELOG.md` — M13 section
- [ ] Commit — awaiting explicit approval

## Non-goals
- No WebKit without system deps (recorded as BLOCKED, not fabricated)
- No publishing without explicit approval
- No Vite/foreign framework

## Risks / open items
- WebKit blocked until `sudo` access is available for system deps
- Node 18 SSR fix exists only in the worktree; npm 3.2.1 still fails Node 18
