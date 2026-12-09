# StreetUI M9.1 — Playground Completion, AI Integration & Release Readiness

Plan path: `/home/error51/Downloads/StreetUI/.kilo/worktrees/neon-newspaper/.kilo/plans/1794722516286-streetui-toolchain.md`

## Context

M9 delivered the local Playground (`@streetui/playground`): StreetUI-built IDE,
file explorer, CodeMirror 6 editor, dirty/save, dev-server integration, real
preview, HMR, panels, build action, authenticated control API, and the
`streetui playground` CLI command (Chromium + Firefox verified).

M9.1 completes the developer experience (template gallery, persistence, AI
integration, security hardening, editor/preview polish, export) and prepares a
controlled public release. No toolchain rewrite, no Vite/foreign framework, no
remote platform, no publishing without approval.

## Audit (verified)

- Control API (src/server.ts): `GET /session` (public), and token-protected
  `/files`, `/file` (GET/POST/PUT/DELETE), `/build`. Token = 16 random bytes,
  injected into the served page (`__PG_TOKEN__`). Paths go through
  `safeResolve` (`path.relative` containment).
- Static UI served from `dist/ui` (index.html placeholder `__PG_TOKEN__`);
  iframe sandbox `allow-scripts allow-same-origin allow-forms allow-popups
  allow-downloads` (same-origin needed so ESM modules load).
- `streetui playground [dir] [--port] [--host] [--template]` — create-on-empty
  (scaffold + npm install) already implemented; relays JSONL
  `preview_ready`.
- No `templates/` in the playground yet; `createProject` (CLI) is the template
  authority.
- Browser harness: `scripts/toolchain-playground-browser-tests.mjs`
  (Chromium + Firefox).

## Decisions

1. **AI integration = reuse CLI + control API.** No MCP server in M9.1.
   Document + test `streetui dev --json` + Playground control API + JSONL
   events. Evaluate MCP separately later.
2. **Templates extend the CLI system.** Add 10 templates to
   `packages/cli/templates/`; `streetui create --template <name>` and the
   Playground share `createProject`. Playground exposes `GET /api/templates`
   and `POST /api/create` (token-protected) calling `createProject`.
3. **Persistence = local-FS authoritative + localStorage workspace.** IndexedDB
   scaffolded only for future imported/browser-only snapshots (no dual
   authority for local files). Export = ordinary zip of the project directory.
4. **Zip export via `fflate`** (tiny, pure-JS) as the only new server dep;
   otherwise no new runtime deps.
5. **Security hardening** with regression tests for the control API boundary.
6. **Publishing gated** (explicit approval); this milestone prepares metadata.

## Tasks

### M9.1.1 — Template gallery (extend CLI templates)
- [ ] Add 10 templates under `packages/cli/templates/` (hello-world, counter,
  components-props, reactive-state, forms, routing, styling-themes, data-
  fetching, dashboard, complete-app). Each is a real StreetUI project using
  published `@streetui/*`; reuse `basic`/`ssr` scaffolding where appropriate.
- [ ] Add a template manifest (title, short description, preview description,
  `template` key) consumed by the gallery.
- [ ] Playground control additions: `GET /api/templates` (list), `POST
  /api/create` `{template, dir}` → `createProject`. Wire a "New project" gallery
  UI (cards + create into a target dir; no fake screenshots).
- [ ] Verify each template: generate → dev server boots → renders in preview →
  interactions work → production build succeeds (programmatic loop).

### M9.1.2 — Workspace persistence
- [ ] localStorage-backed workspace store: recent projects, open tabs, selected
  file, editor preferences, preview/device settings, last active project.
- [ ] Restore workspace on load; gracefully handle missing/deleted files
  (drop stale tabs, keep unsaved buffers visible), recover from storage
  failures (quota/parse errors).
- [ ] External filesystem change detection via the dev-server HMR
  `file_changed` events → refresh explorer/active file.
- [ ] IndexedDB scaffold (metadata-only) for future imported/browser-only
  snapshots; documented, not the authority for local projects.

### M9.1.3 — AI-agent workflow
- [ ] Rewrite `docs/playground/ai-agents.md` with the actual command, the JSONL
  event example, and the control-API workflow (detect → read version → list/
  read files → write → diagnostics → preview URL → build), distinguishing:
  agent can edit files / run CLI / obtain preview URL / host renders embedded
  preview. No Claude-artifact claim without direct testing.
- [ ] Test with an available agent environment if present (e.g., Claude Code);
  otherwise document the verified interface driven by the harness.

### M9.1.4 — Control API security hardening
- [ ] Hardening: token entropy (crypto random 32 bytes), per-session lifecycle +
  optional revocation; reject malformed/oversized bodies (limit), unexpected
  Host headers; normalized+realpath containment (plus symlink-escape check on
  read/write/rename/delete); no traversal through rename (`to` validated);
  WebSocket/HMR origin validation; CORS restricted to same-origin; CSRF guard
  (token required on all mutating endpoints); no shell execution; graceful
  shutdown.
- [ ] Regression tests (Vitest, reusing the dev-server integration pattern):
  absolute + encoded traversal, symlink escape, rename outside root, delete
  outside root, unauthorized requests (401), malformed body, oversized body,
  WS origin rejection, host header handling.
- [ ] Keep preview iframe from receiving control credentials (token is never
  injected into the iframe; it remains in the Playground page only).

### M9.1.5 — Editor & preview improvements
- [ ] Editor: TS syntax highlighting (already via lang-javascript), file tabs +
  unsaved dots (present), search/find-replace (CodeMirror `search` addon),
  keyboard shortcuts, theme consistency, responsive sizing; connect compiler
  diagnostics to line/column (surface `file`/`line` from diagnostics).
- [ ] Preview: loading/ready/compile-error/runtime states (never stale success
  on failed compile), refresh button, HMR update notification, device-size
  controls (present), nested-route handling.

### M9.1.6 — Export, package/CLI compatibility, release readiness
- [ ] Export: `POST /api/export` → zip (fflate) of the project directory
  (excluding node_modules/dist/caches); UI "Download archive"; exported project
  is ordinary (`npm install` → `dev`/`build`/`preview`).
- [ ] Reopen: restore last workspace + load project.
- [ ] CLI/package integration: verify `streetui playground`, `streetui playground
  my-app`, `streetui playground my-app --template basic`; ensure no duplicate
  dev servers/port conflicts; ensure the CLI runs a compatible `@streetui/
  playground` version (align version, pin in cli deps). Update `packages/
  playground/package.json` + README metadata (do not publish).

### Cross-cutting
- [ ] Extend `scripts/toolchain-playground-browser-tests.mjs` to cover: create
  from template, open/edit/save, disk verification, run/render, HMR, syntax
  error + recovery, build, export download, reopen/restore. Run Chromium +
  Firefox (WebKit best-effort).
- [ ] Run full regression: CLI Vitest, typecheck, lint, offline external-install,
  browser harness, security suite, agent workflow, compat matrix.
- [ ] `docs/playground/m9-1-report.md` (changed files, tests, browser results,
  security findings, limitations).

## Validation
```bash
cd packages/cli && ../../node_modules/.bin/tsc --noEmit -p tsconfig.json \
  && ../../node_modules/.bin/vitest run && ../../node_modules/.bin/eslint src
cd packages/playground && npm run build
node scripts/toolchain-playground-browser-tests.mjs --engines chromium,firefox
node scripts/toolchain-browser-tests.mjs --engine chromium,firefox --mode dev,prod
node scripts/toolchain-external-install.mjs
node scripts/toolchain-agent-workflow.mjs
```

## Risks / notes
- 10 templates is a large surface; ship them in order and gate on each
  generate→render→build check.
- `fflate` is the only new server dependency (zip export).
- WebKit best-effort; missing browser recorded BLOCKED, not passed.
- Do not introduce a second file authority; local FS remains authoritative.
- No publishing without explicit approval.

## Non-goals
- No MCP server in M9.1 (evaluate later).
- No remote cloud execution; no third-party execution platform dependency.
- No Vite/foreign framework; no toolchain rewrite.
- No fake preview/screenshot evidence.
