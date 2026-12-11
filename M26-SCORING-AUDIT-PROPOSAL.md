# M26 Scoring Audit Proposal — `m22-1` API Heuristic

**Status:** Proposal only. Production scoring in `scripts/ai-eval/scorer.mjs` is frozen at `m22-1` for this milestone; nothing here is applied without a future approved milestone.

## Method

The audit compared every task file's Evaluation Criteria against what `scoreApiSources` actually enforces, using live M26 recordings as evidence (Codex 0.177.1, skills on/off).

## What `m22-1` actually checks

1. **API correctness**: penalizes `@streetui/*` imports and a JSX regex (`</…`, `className=`, `onClick=`, `onChange=`, `return <…`); requires `compile(` only for tasks 01 and 08.
2. **TypeScript**: counts `error TS` diagnostics in `tsc --noEmit` output (0 → 3, 1–5 → 2, 6+ → 1).
3. **Build**: exit-code based, with a blocking-error text heuristic.

## Findings

### A. False positive: SSR HTML strings scored as JSX (tasks 08, every run)

The JSX regex matches `</head>`, `</body>`, `</html>` and `<div id="app">` inside template-literal SSR HTML (`server.ts`). Every task-08 run across both conditions scored `api=1` for this reason alone, even though the generated code is idiomatic StreetUI SSR.

**Evidence:** `m26-codex-skills-r1` task 08 `api=1` with `server.ts` lines `'<title>…</title>'`, `` `<style data-streetui-css>${styles}</style>` ``, `'</head>'`, `` `<div id="app">${body}</div>` ``.

**Proposal:** exclude string/template-literal contents from the JSX scan, or restrict the JSX pattern to JSX in return positions (the existing `return <` branch already covers the real React-style case). Keep the internal-package and `className=`/handler-prop checks.

### B. `onClick:` in DSL options objects (latent)

StreetUI builder options use handlers like `onClick:`/`on:` — the current regex targets `onClick=` (JSX attribute syntax), so DSL usage is safe today, but a future rule change must keep that distinction. Any new check should match attribute syntax (`name=`) only, never `name:` object keys.

### C. Task criteria are not enforced

The scorer never checks most of what the task files require, e.g.:

| Task | Requirement | Enforced? |
|---|---|---|
| 01 | `streetui.app()` name+page, BrowserDOMAdapter mount, `renderToString` | only `compile(` |
| 03 | `signal()`, `batch()` usage, signal read in text builder | no |
| 04 | `style()`, `createThemeTokens()`, `cx()`, managed CSS | no |
| 05 | `createRouter`, `mountRouter`, `navigate`, `isActive` | no |
| 08 | `renderStyles`, `serializeState`, `hydrate`, style adoption | only `compile(` |
| 10 | `inspectCompilation`/`formatInspection` usage | no |

**Consequence:** the current benchmark measures "compiles, builds, no internal imports, no JSX" — a necessary-but-shallow bar. A run can score 9/9 while implementing the wrong feature entirely.

**Proposal:** per-task criteria checkers derived mechanically from each task file's API-correctness bullets (expected export names present, disallowed APIs absent), layered *under* the existing 3/2/1 bands so totals stay comparable, or as a separate reported "criteria coverage" metric beside the frozen score.

### D. TypeScript band is coarse

1–5 diagnostics and 6+ diagnostics are the only split inside "fails". A run with one trivial unused-import error and a run with six real API errors both land near the bottom. The M26 data shows most TS deductions are exactly one `error TS2353` ('on' does not exist in ButtonOptions) or a small cluster — the band hides that distinction.

**Proposal:** report raw diagnostic count alongside the band score; consider mapping count→score more granularly in a future scorer version (requires a new `scorerVersion`, replay of stored evidence makes this safe).

### E. Build score text heuristic is fragile

Blocking detection rests on `/error|failed|cannot find module/` absence of `warning`. With/without caches or a single warning string, identical outcomes can flip 2↔1. Exit code alone (0 vs non-0) is the trustworthy signal; the text tier adds noise.

**Proposal:** build score = 3 on exit 0; otherwise 1, unless diagnostics show only warnings, in which case 2 — driven by structured output, not substring search.

### F. Untouched-template false evidence (already fixed in M25)

The `sourceModified` guard prevents scoring the template itself. Keep it in any redesign.

## Recommended next scoring version (`m22-2`, proposed)

1. String-aware JSX scan fixing Finding A (replay-safe: recordings store sources).
2. Diagnostic counts reported next to bands (Finding D).
3. Per-task criteria coverage as a separate metric first; fold into bands only after a calibration run (Finding C).
4. Bump `SCORER_VERSION` and re-score stored recordings to compare `m22-1` vs `m22-2` on this exact evidence set before adopting.
