# StreetUI M9.5 — AI Agent Integration and Playground Security

Plan path: `/home/error51/Downloads/StreetUI/.kilo/worktrees/neon-newspaper/.kilo/plans/1794840398238-m9-5-ai-agent-integration.md`

## Context

M9 delivered the local Playground (`@streetui/playground`): StreetUI-built IDE, CodeMirror 6 editor, dirty/save, dev-server integration, preview, HMR, panels, build action, authenticated control API, `streetui playground` CLI command (Chromium + Firefox verified). M9.4 delivered the full 10-template gallery plus IndexedDB/LocalStorage persistence.

M9.5 makes the Playground an effective working environment for AI coding agents that have authorized filesystem and terminal access. The human watches and controls the actual application through the Playground; the agent edits via terminal/control API and observes the result in the Playground.

Constraints (from mission): no second development server, no Vite/foreign framework, no renderer replacement, no unrestricted shell, no MCP by default, no fake browser previews, no unverified AI-environment claims, no publishing without approval.

## Audit (verified against code, not the report)

Complete:
- Control API (`packages/playground/src/server.ts`): token auth (64-byte hex), `safeResolve` path containment, symlink/node_modules/rename-delete-outside blocked, localhost host validation, 2 MB body cap. Endpoints: `/api/session` (public), `/files`, `/file` (GET/POST/PUT/DELETE), `/build`, `/export`, `/templates`.
- `streetui playground [dir]` (CLI `packages/cli/src/playground.ts`): scaffold-on-empty via `createProject`, npm install, relays JSONL `preview_ready`; CLI emits `project_detected`.
- `dev-server.ts` `beforeRequest` mount hook (Playground mounts on the dev server, no duplicate server/port).
- HMR WS (`__streetui_hmr`): `connected`/`update`/`reload`/`error`/`runtime-error`; dev-server watcher emits `file_changed`/`module_updated` JSONL.
- JSONL event schema (`events.ts`): `project_detected`, `environment_checked`, `compilation_started`, `compilation_completed`, `server_started`, `preview_ready`, `file_changed`, `module_updated`, `runtime_error`, `build_completed`, `server_stopped`.
- 10 templates in `templates/gallery.json`; `templates.gallery.test.ts` asserts existence + real-DSL tokens + dirs match `TEMPLATES`.
- Security script `scripts/toolchain-playground-security.mjs` (traversal, symlink, 401, bad host, 413, rename/delete outside, templates, export); extracts token by scraping the served page HTML.
- Browser test script `scripts/toolchain-playground-browser-tests.mjs` (Chromium + Firefox): UI loads, open file → editor, dirty → Ctrl+S saves, Build ok, Run → iframe to real dev server with `#app`.

Gaps (implementation required for M9.5):
1. **Agent auth:** `preview_ready` omits the Bearer token → a terminal-based agent cannot call token-protected endpoints (POST `/api/file`, POST `/api/build`, etc.).
2. **No external-file sync in editor:** HMR WS ignores `update`/`reload`; agent edits via terminal never reach the open editor; no dirty-protection against external changes.
3. **No agent-facing event stream from the playground server:** only `preview_ready` at startup; missing `playground_started`, `session_attached`, `build_started`.
4. **No `/api/diagnostics`** for agents to inspect build/runtime failures.
5. **No MCP integration** (evaluation only this milestone).
6. Security script extracts the token via fragile HTML scraping; no probe that the preview iframe never receives the token.

## Decisions

1. **Agent authentication = token in `session_attached`.** The playground server emits `session_attached` (JSONL) once the authenticated control-API session is available, carrying `token`, `url` (Playground UI), `previewUrl` (dev server), `port`, `version`. A separate `playground_started` event carries no secrets. Agents await `session_attached` before calling the control API. JSONL stdout is sensitive (contains the token) — documented; the token is never placed in the preview iframe or page scripts.
2. **Editor external sync = HMR WS `update`/`reload`.** The dev-server watcher emits events only and never writes files → no watcher loops. On WS `update` where `updates[].id === activePath`: if editor not dirty → reload content from `GET /api/file` into the CodeMirror doc (doc only, never disk), clear dirty; if dirty → show a non-overwriting banner ("file changed externally — reload discards local edits / keep"). WS `reload` → same per-file logic. Agent writes via terminal or `/api/file` both flow through the same watcher event.
3. **Playground → agent direction:** agent reads `file_changed`/`module_updated` JSONL events (relayed to CLI stdout), then `GET /api/file?path=<path>` for updated contents.
4. **Events wiring:** playground server creates one JSONL-to-stdout events logger, passes it to `createDevServer` (activates `server_started`/`preview_ready`(app URL)`/`file_changed`/`module_updated`/`runtime_error`/`compilation_completed` at startup + `compilation_started`/`compilation_completed` around SSR reload), and uses it in the `/api/build` handler (`build_started`/`build_completed`). Add `playground_started`, `session_attached`, `build_started` event types to `events.ts` (additive; `preview_ready` kept for the app URL). The CLI `playground` command resolves on `session_attached` and exposes `running.token`.
5. **Diagnostics = `GET /api/diagnostics`:** ring buffer (cap 100) of `{type, message, file, line, column, stack, timestamp}`, populated from `runtime_error` events, SSR errors, `/api/build` errors. Dev-time transform/compiler errors remain HMR WS → UI diagnostics panel (documented); no new closed-schema event type for them.
6. **No separate preview health-check event:** `preview_ready` means the server is listening, not that a browser rendered. Agents verify by polling the preview URL (HTTP 200 + SSR `#app` markup); browser verification remains the render proof.
7. **MCP = evaluation task only.** Implement only if a Claude Code environment is available and integration shows clear advantage over CLI + JSONL + control API; otherwise out of scope. Do not expose unrestricted shell or arbitrary host filesystem access.
8. **Security regression:** update `scripts/toolchain-playground-security.mjs` to read the token from the `session_attached` event (fall back to HTML scraping), keep all existing probes, add a probe asserting the token does not reach the preview iframe, write results JSON, exit code reflects pass/fail.

## Tasks

### M9.5.1 — Agent authentication & session events
- [ ] `packages/cli/src/toolchain/json/events.ts`: add `PlaygroundStartedEvent`, `SessionAttachedEvent` (includes `token`), `BuildStartedEvent` to `StreetUIEvent`.
- [ ] `packages/playground/src/index.ts`: emit `playground_started` (server up, no secrets) then `session_attached` (token + both URLs); stop emitting its own `preview_ready` (dev server emits its own `preview_ready` for the app URL).
- [ ] `packages/playground/src/server.ts` `runPlayground`: create the events logger (JSONL to stdout + diagnostics buffer), pass to `createDevServer`; use it in `/api/build` (`build_started` before, `build_completed`/`error` after); populate diagnostics buffer from `runtime_error`, SSR errors, `/api/build` errors; add `GET /api/diagnostics`.
- [ ] `packages/cli/src/playground.ts` `runPlaygroundCommand`: await `session_attached` (capture `token` → `RunningPlayground.token`); relay the `session_attached` line to stdout.
- [ ] Verify: `tsc --noEmit` (cli + playground), `vitest` (cli suites), playground `tsup` + `build-static`, eslint (cli/src, playground, create-streetui).

### M9.5.2 — Editor external file sync (both directions)
- [ ] `packages/playground/ui/main.ts` `connectHmr`: handle WS `update` (per-file reload when `id === activePath`, dirty-protected banner otherwise) and `reload` (same per-file logic); CodeMirror doc replaced via `editor.dispatch` (never disk).
- [ ] Verify both directions: agent edits `src/app.ts` via terminal → Playground editor updates (clean case auto-reloads; dirty case shows banner, no silent overwrite); developer saves in Playground → `file_changed` JSONL relayed → agent reads `GET /api/file?path=`.
- [ ] Verify no watcher loops: watcher emits only; UI doc replacement never writes to disk.

### M9.5.3 — Agent diagnostics
- [ ] `GET /api/diagnostics` returns the ring buffer; agent can identify a failed compilation/build/runtime error, correct the file, and verify recovery via a subsequent event/poll.
- [ ] Document: dev-time transform/compiler errors appear via HMR WS → UI diagnostics panel; production build errors via `/api/diagnostics`.

### M9.5.4 — Ten-template verification
- [ ] Keep `templates.gallery.test.ts` (all 10 templates exist on disk, use only real DSL methods, dirs match `TEMPLATES`).
- [ ] Smoke: scaffold each of the 10 templates into temp dirs; `tsc --noEmit` where workspace deps resolve (conditional on registry availability — framework publishing is gated; document conditional results). Live smoke already done for `basic` + `todo`; extend coverage as deps permit.

### M9.5.5 — Security regression
- [ ] `scripts/toolchain-playground-security.mjs`: read token from `session_attached` (fall back HTML scrape); keep all existing probes (traversal absolute/encoded, symlink escape, node_modules, 401, bad Host, 413, rename/delete outside, templates, export); add probe: token must not appear in preview iframe src or inline scripts; write `benchmarks/results/toolchain/playground-security.json`; exit code = pass/fail.

### M9.5.6 — MCP evaluation (investigation only; no implementation unless criteria met)
- [ ] Assess whether a first-party MCP server adds demonstrable value over CLI + JSONL + control API for Claude Code-like environments; define go/no-go criteria; record outcome.

### M9.5.7 — Packaging & external installation
- [ ] `@streetui/playground`: verify `package.json` `bin.streetui-playground → dist/index.js`, `files` includes `dist`; pack tarball locally; install into isolated scratch project; run against a fixture project.
- [ ] Confirm no Vite/other bundler dependency introduced anywhere; generated projects remain compatible with the official `@streetui/cli`.
- [ ] Publishing remains gated (no publish without explicit approval).

### M9.5.8 — Browser verification
- [ ] `scripts/toolchain-playground-browser-tests.mjs`: Chromium + Firefox. WebKit recorded as `BLOCKED` (missing system libs), never fabricated as passed.
- [ ] Scenarios: Playground opens; template selection; project files load; TypeScript editor works; save persists; external edits synchronize; live preview renders (`#app`, real DOM); HMR updates; compiler errors appear; recovery clears errors; build works; workspace restores; export/reopen.
- [ ] HTTP 200 is not accepted as proof of render; verify DOM output and interactions.

## Out of scope
- MCP server implementation (evaluation only).
- Publishing `@streetui/playground` (gated).
- Remote execution (design-only).
- Transform-time diagnostic capture in `/api/diagnostics` (dev-time TS/compiler errors via HMR WS → UI panel).
- WebKit when system libraries are missing (record `BLOCKED`).

## Validation
- All relayed JSONL events parse as `schemaVersion: 1`; `session_attached` contains the token; agent uses the relayed token to call POST `/api/file` and sees the Playground editor reflect the change (manual end-to-end scenario).
- Security script: PASS on every probe including the new iframe token-exposure probe.
- Typecheck + full vitest + eslint green for `packages/cli` and `packages/playground`.
- Browser tests pass in Chromium and Firefox; WebKit `BLOCKED` if libs missing.
- Existing M0–M9 functionality intact (no dev-server/renderer/CLI behavior change outside additive events).

## Open questions (none blocking)
- None; Q1 (token exposed to agents via `session_attached`) resolved: yes.
