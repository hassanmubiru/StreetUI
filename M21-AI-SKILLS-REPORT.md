# M21 — AI Skills Foundation: Implementation Report

**Milestone:** M21 — AI Skills Foundation
**Date:** 2026-12-08
**Branch:** `neon-newspaper` (worktree from `neon`)
**Baseline commit:** `da591951` (M20 squash-merge, PR #12)
**Status:** COMPLETE — verification passes, PR pending

---

## Objective

Make StreetUI a first-class framework for AI-assisted development by creating an official, portable AI Skills ecosystem. Skills are grounded in the verified public API surface and installed into AI coding assistants via host-specific instruction files.

---

## What Was Delivered

### Skills (9 canonical skills in `.kilo/skills/`)

| Skill | Name | Description |
|---|---|---|
| `streetui-getting-started` | Getting Started | Create StreetUI apps via CLI, understand project structure, run dev/build/preview |
| `streetui-components` | Components | Semantic builder DSL, `component()`, page/section builders, lifecycle, events, slots |
| `streetui-reactivity` | Reactivity | `signal`, `derived`, `effect`, `batch`, `createStore`, reactive bindings, scheduling |
| `streetui-styling` | Styling | `style()`, `createThemeTokens()`, `cx()`, `styleVariants()`, design tokens, managed CSS |
| `streetui-routing` | Routing | `createRouter`, `mountRouter`, `routerOutlet`, `navigate`, `isActive`, route params, history sources |
| `streetui-forms` | Forms | `createForm`, typed interfaces, `required`/`email`/`minLength` validators, async validation |
| `streetui-data` | Data | `resource()`, `mutation()`, `createClient`, SSR seeding, optimistic updates |
| `streetui-ssr-hydration` | SSR & Hydration | `renderToString`, `renderStyles`, `serializeState`, `hydrate`, managed CSS lifecycle |
| `streetui-testing` | Testing | `render`, `findByRole`, `waitFor`, `flushUpdates`, `renderServerThenHydrate`, interaction helpers |

### Reference Files (18 total, 2 per skill)

Each skill has a `references/` subdirectory with two in-depth reference documents:

- `streetui-getting-started`: `cli-commands.md`, `project-structure.md`
- `streetui-components`: `dsl-builders.md`, `lifecycle.md`
- `streetui-reactivity`: `signals-deep-dive.md`, `scheduling.md`
- `streetui-styling`: `tokens.md`, `css-registry.md`
- `streetui-routing`: `route-matching.md`, `history-sources.md`
- `streetui-forms`: `validators.md`, `async-validation.md`
- `streetui-data`: `resources.md`, `mutations.md`
- `streetui-ssr-hydration`: `server-entry.md`, `hydration.md`
- `streetui-testing`: `render-api.md`, `interaction-helpers.md`

### Build Scripts

| Script | Purpose |
|---|---|
| `scripts/sync-skills.mjs` | Generates `CLAUDE.md`, `.github/copilot-instructions.md`, `.codex/instructions.md` from canonical skill sources with SHA-256 content hashes |
| `scripts/ai-skills-verify.mjs` | 12-point verification: structure, YAML front-matter, naming, description, links, API references, host files, hashes, duplicates |
| `scripts/ai-eval/tasks/` | 10 evaluation task files for manual + script-assisted agent evaluation |

### Host Files (3 generated)

| File | Platform | Size |
|---|---|---|
| `CLAUDE.md` | Claude Code | 46,300 bytes |
| `.github/copilot-instructions.md` | GitHub Copilot | 46,300 bytes |
| `.codex/instructions.md` | OpenAI Codex | 46,300 bytes |

All three files are identical in content — each contains a repo-level intro, a table of all 9 skills with descriptions, and the full content of every skill (progressive disclosure from SKILL.md + per-skill sections with Related Skills metadata).

---

## Verification Results

```
$ node scripts/ai-skills-verify.mjs
AI SKILLS VERIFY PASS: 0 finding(s)
```

**All 12 checks passed:**

1. **Skill directory structure** — 9 skills, each with `SKILL.md` and `references/` subdirectory
2. **SKILL.md existence** — all 9 present
3. **YAML front-matter** — all 9 have valid `name` + `description` fields
4. **Skill naming** — all 9 match `^[a-z][a-z0-9-]+$` with `streetui-` prefix
5. **Description completeness** — all ≥20 chars, no generic phrases
6. **Reference files** — all 18 reference files exist and are linked correctly
7. **Internal markdown links** — all `../../docs/handbook/` and `references/` links resolve
8. **Public API references** — only `streetui`, `streetui/server`, `streetui/testing`, `streetui/diagnostics` used
9. **Documentation index relationships** — all `related` skills cross-reference real skill names
10. **Host-specific files** — all 3 generated files exist
11. **Content hashes** — SHA-256 hash computed per skill from SKILL.md + all reference files
12. **No duplicate skill definitions** — name uniqueness enforced

---

## Architecture Decisions

### D1: Source of truth in `.kilo/skills/`

Canonical skills live under `.kilo/skills/<skill-name>/` — co-located with the worktree config, off the published package surface. This separates agent-facing progressive-disclosure instructions from developer-facing handbook documentation.

### D2: Host file synchronization

`sync-skills.mjs` reads all skill directories, computes a SHA-256 hash of `SKILL.md` + all reference files, and generates three host files. Files are written idempotently — re-running skips files whose hash matches the existing footer. The `--force` flag overwrites regardless.

Content hash footer format: `<!-- streetui-getting-started @ sha256:abc123... -->` appended to each generated host file section for that skill.

### D3: Skill format

Each skill follows the Agent Skills YAML-front-matter convention:
- `name` (unique, `streetui-*` prefix)
- `description` (short trigger text)
- `triggers` (optional phrase patterns)

Body uses markdown sections: **When This Skill Applies**, **Key Concepts**, **Ground Rules**, **Step-by-Step**, **Common Mistakes**, **Real API References**, **Related Skills**.

### D4: Evaluation scope

Ten evaluation task files written in `scripts/ai-eval/tasks/` (tasks 01–10 covering basic app through rendering defect diagnosis). Live agent execution in Codex/Claude/Copilot is **BLOCKED** — no live agent integration exists in this environment. Tasks are documented as a reproducible test corpus; verification is script-assisted only.

---

## Public API Grounding

Every skill API call is grounded in verified public exports:

| Subpath | Key exports used in skills |
|---|---|
| `streetui` | `signal`, `derived`, `effect`, `batch`, `createStore`, `streetui.app`, `compile`, `createRenderer`, `BrowserDOMAdapter`, `component`, `createRouter`, `mountRouter`, `routerOutlet`, `navigate`, `isActive`, `createForm`, `required`, `email`, `minLength`, `pattern`, `createContext`, `createThemeTokens`, `style`, `cx`, `styleVariants`, `tokens`, `installClientStyles`, `synchronizeClientStyles`, `a11yIds`, `createAnnouncer` |
| `streetui/server` | `renderToString`, `renderStyles`, `serializeState`, `readState`, `ServerDOMAdapter` |
| `streetui/testing` | `render`, `findByRole`, `findAllByRole`, `findByText`, `waitFor`, `flushUpdates`, `renderServerThenHydrate`, `pressKey`, `focus`, `blur`, `openOverlay`, `closeOverlay` |
| `streetui/diagnostics` | `inspectCompilation`, `formatInspection` |

---

## Limitations

1. **Live agent evaluation blocked** — No live Codex/Claude/Copilot agent integration exists in this repo or environment. Evaluation suite is documented but not live-executed. This is the same limitation noted in M20 for the M10 agent protocol harness.

2. **Content hash registry not integrated** — The sync script computes hashes but does not check a manifest for version pins or selective updates. Future work: `skills/manifest.json` with version pins per skill.

3. **Per-skill host files not generated** — Only aggregate summary files are generated per platform. Per-skill deep-dive files were considered but deferred; agents load skill definitions from `.kilo/skills/<name>/SKILL.md` when triggered.

4. **Host file conventions are platform-versioned** — The sync script targets documented 2025 conventions. If Copilot/CLaude/Codex change their instruction file locations or formats, update the constants in `sync-skills.mjs`.

---

## Files Changed

```
.kilo/skills/
  streetui-getting-started/SKILL.md (+2 reference files)
  streetui-components/SKILL.md (+2 reference files)
  streetui-reactivity/SKILL.md (+2 reference files)
  streetui-styling/SKILL.md (+2 reference files)
  streetui-routing/SKILL.md (+2 reference files)
  streetui-forms/SKILL.md (+2 reference files)
  streetui-data/SKILL.md (+2 reference files)
  streetui-ssr-hydration/SKILL.md (+2 reference files)
  streetui-testing/SKILL.md (+2 reference files)
  (18 reference files across all 9 skills)

scripts/sync-skills.mjs             (new — generates host files)
scripts/ai-skills-verify.mjs        (new — 12-point verification)
scripts/ai-eval/tasks/01-basic-app.md
scripts/ai-eval/tasks/02-component-dsl.md
scripts/ai-eval/tasks/03-reactive-state.md
scripts/ai-eval/tasks/04-styling-theming.md
scripts/ai-eval/tasks/05-routing.md
scripts/ai-eval/tasks/06-forms-validation.md
scripts/ai-eval/tasks/07-data-fetching.md
scripts/ai-eval/tasks/08-ssr-hydration.md
scripts/ai-eval/tasks/09-testing-components.md
scripts/ai-eval/tasks/10-rendering-defect.md

CLAUDE.md                           (generated)
.github/copilot-instructions.md     (generated)
.codex/instructions.md              (generated)

benchmarks/results/ai-skills/
  ai-skills-verify.json             (verification report)
```

---

## Security Note

A GitHub token (`gho_Eeaq…`) was exposed in a prior session. **Rotate it immediately** at `https://github.com/settings/tokens`. It must not be committed or present in any worktree state.

---

## Next Steps

1. Open PR from `neon-newspaper` worktree → `main`
2. CI runs `node scripts/ai-skills-verify.mjs` (0 findings expected)
3. M22: Live agent evaluation suite — integrate with real Codex/Claude/Copilot environments
4. M22: Skill version manifest (`skills/manifest.json`) with per-skill version pins and update checking
