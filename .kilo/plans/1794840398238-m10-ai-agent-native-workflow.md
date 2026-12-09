# StreetUI M10 — AI Agent-Native Development Workflow

## Status: implemented and verified

- Phase 1–2 (protocol + threading): `eventId`/`sessionId` on every event, all
  new event types, threading through CLI/dev-server/builder/preview/playground.
- Phase 3 (HMR verification): `hmr_applied`/`hmr_failed` client→server messages
  and JSONL events, including the no-accept-handler path.
- Phase 4 (console/error capture): `browser_console`/`browser_error` events and
  bounded dev-server ring buffers.
- Phase 5 (control API): `WebSocketHub.sendToClient`/`sendRequest`/`clientIds`
  with response correlation + timeouts, `RunningDevServer.hub`, browser command
  handlers, `/api/browser/*` endpoints, `session_stopped` event + CLI relay.
- Phase 6 (security): token revocation on shutdown/stop, bounded playground
  event buffer (`eventsMaxSize`, default 1000), pending-request cleanup.
- Phase 7 (docs): `m10-agent-protocol.md`, `m10-control-api.md`,
  `m10-browser-inspection.md`, `m10-security.md`, `m10-workflow.md`,
  `ai-agents.md` updated.
- Phase 8 (E2E): `scripts/toolchain-agent-e2e.mjs` passes against the real CLI
  and Playwright Chromium (`browser: passed`, `ok: true`), covering
  session_attached → discover → edit → diagnostics → DOM/element inspection →
  HMR outcome → runtime-error capture → build → shutdown → revocation.
  SSR-module edits intentionally full-reload; the HMR assertion edits the
  client entry `src/main.ts`.

Verification: CLI `tsc` clean, 104 tests passing (incl. 3 new WS
request/response tests), playground `tsc` + `tsup` clean, ESLint clean,
M8.4 `toolchain-agent-workflow.mjs` still passes.

Harness hardening (post-implementation): `toolchain-playground-security.mjs`
and `toolchain-playground-browser-tests.mjs` still waited for `preview_ready`,
which the playground CLI no longer emits, so they timed out — and the security
script reported a vacuous PASS. Both now wait for `session_attached` (security
uses its bearer token; browser tests open `/__playground/`), and the security
script fails on `fatal`/missing probes instead of passing an empty result set.
Results: playground security probes all pass (exit 0); playground browser PASS
on Chromium **and** Firefox with zero page errors; `toolchain-hmr.mjs` PASS.

Resolved open questions: screenshot returns `E_UNSUPPORTED` in the preview
iframe; `onMessage` already receives the WS client; one `sessionId` per
playground process is used everywhere.

---

## Original plan

Plan path: `/home/error51/Downloads/StreetUI/.kilo/worktrees/neon-newspaper/.kilo/plans/1794840398238-m10-ai-agent-native-workflow.md`

## Context

M9.5.1 is complete: agent authentication via `session_attached` (with token), `playground_started`, `session_attached`, `build_started`/`build_completed` events, `/api/diagnostics` endpoint, CLI awaits `session_attached` and exposes `token`. CLI tests: 101 pass, eslint clean, typecheck clean, tsup builds pass.

M10 builds on M9.5.1 to make StreetUI fully AI-agent-operable: stable JSONL protocol with event IDs and session IDs, browser inspection, HMR verification feedback, console/error capture, security hardening, and end-to-end verification.

## Current state (audited against code)

### Implemented (M9 + M9.5.1)
- JSONL event system: `schemaVersion: 1`, `framework: "streetui"`, `timestamp`, `event`
- Event types: `project_detected`, `environment_checked`, `compilation_started`, `compilation_completed`, `server_started`, `preview_ready`, `file_changed`, `module_updated`, `runtime_error`, `build_started`, `build_completed`, `playground_started`, `session_attached`, `server_stopped`
- `EventLogger` interface (`emit`, `send`), `createEventLogger()`, `silentEventLogger`
- Dev server emits events on startup, file changes, HMR, SSR reload, server stop
- HMR WebSocket hub: server→client `connected`/`update`/`reload`/`error`/`runtime-error`/`ping`; client→server `connected`/`pong`/`runtime-error`/`log`
- HMR client applies CSS updates in place, accepted module re-runs, full reload fallback; sends `runtime-error` (window.error, unhandledrejection) and `log` back to server
- Playground control API: `/api/session` (public), `/api/files`, `/api/file` (GET/POST/PUT/DELETE), `/api/build`, `/api/diagnostics`, `/api/export`, `/api/templates`, `/api/create`
- Token auth (64-byte hex), localhost-only host validation, path traversal + symlink + node_modules protection
- CLI `streetui playground` relays `session_attached` with token to stdout, exposes `RunningPlayground.token`
- Browser harness scripts exist (Playwright-based) but no Chromium/Firefox binaries → BLOCKED in this env

### Gaps for M10
| Area | Gap |
|------|-----|
| M10.1 Protocol | No `eventId` or `sessionId` on events. Missing: `session_ready`, `hmr_applied`, `hmr_failed`, `diagnostics_updated`, `build_failed`, `browser_connected`, `browser_disconnected`, `browser_console`, `browser_error`, `preview_inspected` |
| M10.2 Control API | No browser inspection endpoints, no session shutdown, no structured error codes |
| M10.3 Diagnostics | No structured diagnostic IDs/severity/error codes/suggested resolutions. No browser runtime diagnostics as events |
| M10.4 Browser Inspection | Missing entirely — no DOM inspection, element lookup, screenshots, navigation, console retrieval via API |
| M10.5 HMR Verification | `module_updated` fires on broadcast, not on browser confirmation. No `hmr_applied`/`hmr_failed` |
| M10.6 Console/Error Capture | Partial: `runtime-error` from browser. No configurable buffer limits, no `browser_console`/`browser_error` events, no API retrieval |
| M10.7 Workflow Integration | No documented CLI/API interface for the complete machine-readable workflow |
| M10.8 Security | No session shutdown/token revocation, no buffer limits, no stale session cleanup |
| M10.9 Documentation | No comprehensive agent protocol documentation |
| M10.10 E2E Verification | No real E2E test script for the full agent workflow |

## Design decisions

1. **Protocol extension (additive, backward compatible)**: Add `eventId` (UUID v4 via `crypto.randomUUID()`) and `sessionId` to `EventBase`. All existing event types remain valid. `schemaVersion` stays at 1.

2. **Session management**: Playground server generates one `sessionId` per `runPlayground` call. All events from that session carry the same `sessionId`. Token is per-session, carried in `session_attached`.

3. **Browser inspection over HMR WS**: Extend the HMR protocol with request/response inspection commands. The HMR client already has `globalThis.__STREETUI_HMR_SEND__` exposed for sending to server. The WS hub's `onMessage` receives `(message, client)` — `client.send()` can reply to a specific browser. Add browser-side handlers for `inspect_dom`, `inspect_element`, `screenshot`, `navigate`, `reload`, `get_console`, `get_errors`. Server-side adds a pending-request map to correlate requestId with response.

4. **HMR verification flow**: file_changed → compilation → module_updated (broadcast) → browser applies → `hmr_applied` (JSONL) or `hmr_failed` (JSONL + full reload). Browser sends confirmation over WS after `import(update.url)` succeeds or accept callback runs.

5. **Console/error capture**: HMR client `log` messages (level: info|warn|error) → dev-server emits `browser_console`/`browser_error` JSONL events. Configurable ring buffer (default 1000 entries). Retrieval via `GET /api/diagnostics`.

6. **Security**: Add `POST /api/session/shutdown` (revokes token, stops server). Event buffer max size configurable. `session_attached` token documented as secret — never in preview iframe or page scripts (already enforced: token is deleted from `window.__PLAYGROUND_TOKEN__` at boot).

7. **No new dependencies**: Playwright remains optional dev-only for browser harness tests. No Vite, no React, no third-party dev server.

## Phase structure

Each phase is independently testable: typecheck → vitest → eslint → tsup → browser tests (where applicable).

### Phase 1 — Protocol foundation (M10.1)
**Files:**
- `packages/cli/src/toolchain/json/events.ts` — Add `eventId: string` and `sessionId: string` to `EventBase`. Add new event interfaces: `SessionReadyEvent`, `HmrAppliedEvent`, `HmrFailedEvent`, `DiagnosticsUpdatedEvent`, `BuildFailedEvent`, `BrowserConnectedEvent`, `BrowserDisconnectedEvent`, `BrowserConsoleEvent`, `BrowserErrorEvent`, `PreviewInspectedEvent`. Add all to `StreetUIEvent` union. Add `makeEventId()` helper.
- `packages/cli/src/toolchain/json/events.ts` — Update `EventLogger.send()` to accept optional `sessionId` and auto-generate `eventId`.

**Validation:** `tsc --noEmit` (cli), `vitest run` (cli), `eslint packages/cli/src/toolchain/json`.

### Phase 2 — Event ID + session ID threading (M10.1)
**Files:**
- `packages/cli/src/index.ts` (`runCli`/`dispatch`) — Pass `sessionId` and generate `eventId` for all `events?.emit()` calls in `dev`, `build`, `preview`, `start`, `playground`, `doctor` cases.
- `packages/cli/src/toolchain/server/dev-server.ts` — Add `sessionId` to `DevServerOptions`. Thread through all `events?.emit()` calls: `compilation_started`, `compilation_completed`, `server_started`, `preview_ready`, `file_changed`, `module_updated`, `runtime_error`, `server_stopped`.
- `packages/cli/src/toolchain/build/builder.ts` — Add `sessionId` to `BuildOptions`. Thread through `compilation_started`, `build_completed`.
- `packages/playground/src/server.ts` — Generate `sessionId` in `runPlayground`. Pass to `createDevServer` as `events` already carries it via the events logger. Update `eventsLogger.send()` calls to include `sessionId`.

**Validation:** `tsc --noEmit` (cli + playground), `vitest run` (cli), `eslint packages/cli packages/playground`.

### Phase 3 — HMR verification feedback (M10.5)
**Files:**
- `packages/cli/src/toolchain/hmr/protocol.ts` — Add client→server message types: `hmr_applied` (`{type: 'hmr_applied', requestId, updateId, ok}`), `hmr_failed` (`{type: 'hmr_failed', requestId, updateId, error}`). Add server→client: none needed (browser initiates confirmation).
- `packages/cli/src/toolchain/hmr/client.ts` — In `applyUpdates()`, after each update succeeds (CSS import resolves, accept callback runs), send `{type: 'hmr_applied', updateId: update.id, ok: true}`. On failure, send `{type: 'hmr_failed', updateId: update.id, error: String(error)}`. Track per-update request correlation.
- `packages/cli/src/toolchain/server/dev-server.ts` — In `onMessage`, handle `hmr_applied`/`hmr_failed`: emit `hmr_applied`/`hmr_failed` JSONL events with `file`, `accepted`, `error?`.
- `packages/cli/src/toolchain/json/events.ts` — Already added `HmrAppliedEvent`, `HmrFailedEvent` in Phase 1.

**Validation:** `tsc --noEmit` (cli), `vitest run` (cli), `eslint packages/cli/src/toolchain/hmr packages/cli/src/toolchain/server`.

### Phase 4 — Browser console and error capture (M10.6)
**Files:**
- `packages/cli/src/toolchain/json/events.ts` — `BrowserConsoleEvent`, `BrowserErrorEvent` already added in Phase 1. Add `DiagnosticsUpdatedEvent` with `diagnostics: ReadonlyArray<DiagnosticEntry>`.
- `packages/cli/src/toolchain/server/dev-server.ts` — In `onMessage`, handle `log` messages from browser: emit `browser_console` JSONL event (`level`, `message`, `file?`, `line?`). Handle `runtime-error` (already done): also emit `browser_error` JSONL event. Maintain a bounded ring buffer (max 1000) on the dev server.
- `packages/cli/src/toolchain/json/events.ts` — Add `DiagnosticEntry` interface (`id`, `severity`, `code`, `message`, `file?`, `line?`, `column?`, `stack?`, `suggestion?`).

**Validation:** `tsc --noEmit` (cli), `vitest run` (cli), `eslint packages/cli/src/toolchain/server`.

### Phase 5 — Control API extension (M10.2 + M10.3 + M10.4)
**Files:**
- `packages/playground/src/server.ts` —
  - Add `POST /__playground/api/session/shutdown` — revokes token, calls `dev.stop()`, emits `session_stopped`.
  - Add `GET /__playground/api/browser/status` — returns `{connected: boolean, url: string, title?: string, route?: string, readyState: string}` (derived from HMR client connection state + preview iframe).
  - Add `GET /__playground/api/browser/dom` — sends `inspect_dom` request over HMR WS to a specific browser client, waits for response, returns serialized DOM snapshot.
  - Add `GET /__playground/api/browser/element?selector=` — sends `inspect_element` request, returns `{attributes, dimensions, text, html}`.
  - Add `POST /__playground/api/browser/screenshot` — returns base64 PNG (browser-side captures via canvas or returns `unsupported` error if not available).
  - Add `POST /__playground/api/browser/navigate` — sends `navigate` request to browser.
  - Add `POST /__playground/api/browser/reload` — sends `reload` request via HMR `reload` type.
  - Add `GET /__playground/api/browser/console` — returns recent console entries from ring buffer.
  - Add `GET /__playground/api/browser/errors` — returns recent errors from ring buffer.
  - Structured error responses: `{error: {code, message, details?}}` with codes like `E_UNAUTHORIZED`, `E_PATH_TRAVERSAL`, `E_NOT_FOUND`, `E_BROWSER_UNAVAILABLE`, `E_INSPECTION_FAILED`, `E_UNSUPPORTED`.
- `packages/cli/src/toolchain/server/ws.ts` — Add `sendToClient(clientId, data)` method to `WebSocketHub` for request/response over WS. Add pending request tracking: `onMessage` receives client; dev-server can match responses by `requestId`.
- `packages/cli/src/toolchain/hmr/client.ts` — Add handlers for server→client inspection commands: `inspect_dom`, `inspect_element`, `screenshot`, `navigate`, `reload`, `get_console`, `get_errors`. Browser responds with `{type: '<cmd>_response', requestId, ok, payload?/error?}`.
- `packages/cli/src/toolchain/json/events.ts` — `BrowserConnectedEvent`, `BrowserDisconnectedEvent`, `PreviewInspectedEvent` already added in Phase 1.

**Validation:** `tsc --noEmit` (cli + playground), `vitest run` (cli), `eslint packages/cli packages/playground`, playground `tsup` build.

### Phase 6 — Security and session reliability (M10.8)
**Files:**
- `packages/playground/src/server.ts` — Session shutdown handler: invalidate token, close server, emit `session_stopped`. Track active sessions. Event buffer max size (default 1000, configurable via option). Stale session cleanup on server stop.
- `packages/cli/src/playground.ts` — Handle `session_stopped` event; clean up child process.
- `packages/cli/src/toolchain/json/events.ts` — `SessionStoppedEvent` already exists; ensure `sessionId` is included.

**Validation:** `tsc --noEmit` (cli + playground), `vitest run` (cli), `eslint packages/cli packages/playground`.

### Phase 7 — Documentation and examples (M10.9)
**Files (new):**
- `docs/toolchain/m10-agent-protocol.md` — JSONL protocol spec: event envelope, all event types with typed payloads, versioning, backward compatibility.
- `docs/toolchain/m10-control-api.md` — Control API reference: all endpoints, auth, error codes, request/response schemas.
- `docs/toolchain/m10-browser-inspection.md` — Browser inspection reference: DOM, element, screenshot, navigate, console, errors.
- `docs/toolchain/m10-security.md` — Security model: token handling, localhost binding, path restrictions, session shutdown, buffer limits.
- `docs/toolchain/m10-workflow.md` — Example agent workflow: start → session_attached → discover → modify → diagnose → HMR confirm → inspect → fix → build → verify → stop.
- `docs/toolchain/ai-agents.md` — Update to reference M10 protocol and new event types.

**Validation:** Docs exist, are internally consistent with code (event names match), no broken links.

### Phase 8 — End-to-end verification (M10.10)
**Files (new):**
- `scripts/toolchain-agent-e2e.mjs` — Real E2E test:
  1. Create fresh StreetUI project (`createProject`)
  2. Wire dependencies (symlink workspace packages)
  3. Start Playground (`streetui playground --json`)
  4. Wait for `session_attached`, capture token
  5. Call `GET /api/files` to discover files
  6. Call `POST /api/file` to modify `src/app.ts`
  7. Wait for `file_changed` + `module_updated` + `hmr_applied` events
  8. Verify file was written via `GET /api/file`
  9. Start a real browser (Chromium/Firefox via Playwright) at preview URL
  10. Inspect rendered page (DOM, `#app` present)
  11. Capture screenshot
  12. Retrieve browser console messages via `GET /api/browser/console`
  13. Introduce controlled runtime error (throw in app code)
  14. Confirm `browser_error` / `runtime_error` event detected
  15. Fix the error via `POST /api/file`
  16. Verify `hmr_applied` + app recovers
  17. Run `POST /api/build` production build
  18. Verify `build_completed` + output files exist
  19. Call `POST /api/session/shutdown`
  20. Confirm server stopped (`session_stopped` event), token revoked
- Run against Chromium and Firefox. WebKit recorded as `BLOCKED` if unavailable.

**Validation:** E2E script passes in Chromium and Firefox; WebKit BLOCKED documented; `vitest run` (cli) still passes; eslint clean.

## Out of scope
- MCP server implementation (evaluation only, M9.5.6 carried forward)
- Publishing `@streetui/playground` (gated)
- Remote execution / multi-host
- WebKit when system libraries missing (record `BLOCKED`, never fabricate)
- Tree shaking / scope hoisting / minification in builder (v1 limitation)

## Open questions (to resolve before implementation)
1. **Browser screenshot capture**: The HMR client runs in the preview iframe. Screenshot requires canvas rendering of the DOM — is this in scope for M10.4, or should screenshot return `E_UNSUPPORTED` when canvas is unavailable? Recommendation: attempt canvas-based screenshot; return structured `E_UNSUPPORTED` if canvas/OffscreenCanvas not available.
2. **Request/response over WS**: The dev-server `onMessage` callback currently only receives `message` (not `client`). Need to update to pass `client` so server can send responses to specific browsers. Confirm this is acceptable (it's an internal API change).
3. **Session ID scope**: One `sessionId` per playground server process, shared between dev-server events and playground control API events. Confirm this is the right granularity.

## Success criteria
- TypeScript strict: `tsc --noEmit` clean for `packages/cli` and `packages/playground`
- Tests: `vitest run` (cli) passes, no regressions
- Lint: `eslint packages/cli packages/playground` clean
- Builds: `tsup` for cli + playground succeeds
- Browser: E2E script passes in Chromium and Firefox; WebKit `BLOCKED` documented
- Security: token never in preview iframe/page scripts; session shutdown revokes token
- All M10 event types emit correctly with `eventId` and `sessionId`

## Files to create
- `.kilo/plans/1794840398238-m10-ai-agent-native-workflow.md` (this plan)
- `docs/toolchain/m10-agent-protocol.md`
- `docs/toolchain/m10-control-api.md`
- `docs/toolchain/m10-browser-inspection.md`
- `docs/toolchain/m10-security.md`
- `docs/toolchain/m10-workflow.md`
- `scripts/toolchain-agent-e2e.mjs`

## Files to modify
- `packages/cli/src/toolchain/json/events.ts` — EventBase extension, new event types, DiagnosticEntry
- `packages/cli/src/toolchain/server/dev-server.ts` — sessionId threading, browser console/error events, HMR applied/failed handling, ring buffer
- `packages/cli/src/toolchain/hmr/protocol.ts` — hmr_applied/hmr_failed client→server messages
- `packages/cli/src/toolchain/hmr/client.ts` — hmr_applied/hmr_failed sends, inspection command handlers
- `packages/cli/src/toolchain/server/ws.ts` — sendToClient for request/response
- `packages/cli/src/toolchain/build/builder.ts` — sessionId threading
- `packages/cli/src/index.ts` — sessionId/eventId for all CLI emit calls
- `packages/cli/src/playground.ts` — session_stopped handling
- `packages/playground/src/server.ts` — sessionId, control API extensions (browser inspection, shutdown, structured errors)
- `packages/playground/src/index.ts` — no changes needed (already removed preview_ready)
- `packages/playground/ui/main.ts` — no changes needed for M10 (inspection is via control API, not UI)
- `docs/toolchain/ai-agents.md` — Reference M10 protocol
