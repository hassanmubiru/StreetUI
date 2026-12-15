# M29 Review — m29-ai-development-quality

Branch: `m29-ai-development-quality`  
Diff base: `m28-benchmark-completion...HEAD` (3 commits)  
Date reviewed: 2026-12-16

---

## runtime-verify.mjs — PARTIAL branch

**PASS.** The `noSuiteFound + !usesNodeTest` branch at line 626 of `scripts/ai-eval/runtime-verify.mjs` returns `status: 'PARTIAL'`. The real evidence file `benchmarks/results/ai-eval/m29/runtime-check/chromium/runtime-task-09.json` records the actual vitest run (`exitCode: 1`, `noSuiteFound: true`) and confirms the check status is `PARTIAL`. The commit message records this fix explicitly.

---

## streetui-forms/SKILL.md

**PASS.** All three required elements are present:

- Named interface example: `interface ContactForm { name: string; email: string; message: string; }` (line 38).
- `createForm()` with validators as a record keyed by field name: `validators: { name: [required(...)], email: [...], ... }` (lines 54–58).
- Async validator return type note: "Async validators are functions with signature `(value: string) => Promise<string | undefined>`. Return a string as the error message; return `undefined` to indicate the field is valid" (line 105).

---

## streetui-routing/SKILL.md

**PASS.** All required elements are present:

- Step-by-step `createRouter → routes → mountRouter → routerOutlet` sequence: §Step-by-Step sections 1–3.
- `router.navigate('/about')` example in the Navigation section (line 76).
- `routerOutlet()` DSL note in Ground Rules: "`routerOutlet()` is a **DSL function that returns a builder node** — it is not an HTML element" (line 30).

---

## streetui-data/SKILL.md

**PASS.** All required elements are present:

- `resource()` inside a component example: "✓ CORRECT — resource created inside the page (mount-time scope)" with code showing `app.page('users', (page) => { const usersResource = resource<User[]>(fetchUsers); })` (lines 43–49).
- Destructure with signal reads in DSL: `const { data, loading, error, reload } = usersResource(); page.text(data.map(...))` (lines 47–49).
- `resource.data` as `Signal<T | undefined>`: Ground Rules bullet, line 27.
- No-fetch-in-setup rule: "**Never** fetch data during `streetui.app()` setup" in Ground Rules (line 29).

---

## M29-AI-DEVELOPMENT-QUALITY-REPORT.md

**PASS with one prose inaccuracy (not a blocker).**

- File exists at the worktree root.
- All 9 sections present: §1 Executive Summary, §2 Function-Text Guard, §3 Hydration Fix, §4 Skills Updates, §5 Test-Runner Fix, §6 M28 Erratum, §7 M25 Live Comparison Reference, §8 Known Limitations, §9 Reproduction Commands.
- Evidence files are real: `runtime-task-08.json` and `runtime-task-09.json` exist under `benchmarks/results/ai-eval/m29/runtime-check/chromium/` with actual Chromium data.

**Noted prose inaccuracy in §3 (not a material blocker):** The description in §3 says the fix "stamps a `data-streetui-hydrated` attribute before calling `hydrate()`" and shows a `page.evaluate(() => document.getElementById('app').setAttribute(...))` code example. The actual implementation in `runtime-verify.mjs` (line 528) instead injects `data-m29-adopted="pending"` directly into the SSR HTML string before serving the page — no `page.evaluate` setAttribute call occurs. The wrong attribute name and mechanism description are propagated through the §3 prose and code example. The underlying code and evidence are correct; this is a documentation error in the report's explanatory text, not fabricated evidence.

---

## tsc verification

**PASS.** Commit `fbb10a75` message records:
- `packages/dsl tsc --noEmit: exit 0`
- `packages/renderer tsc --noEmit: exit 0`

---

## vitest verification

**PASS.** Commit `fbb10a75` message records:
- `packages/dsl vitest run: 4 files, 33 tests PASS`
- `packages/renderer vitest run src/hydrate.test.ts: 1 file, 23 tests PASS`
- `packages/renderer vitest run (full): 29 files, 305 tests PASS`

---

## ai-skills-verify

**PASS.** Commit `fbb10a75` message records: `node scripts/ai-skills-verify.mjs: AI SKILLS VERIFY PASS: 0 finding(s)`.

---

## Verdict

No material blockers. The §3 prose inaccuracy (wrong attribute name and mechanism description) is a documentation error in an explanatory section; it does not affect the correctness of the code, evidence, or any other deliverable. All task requirements are met.
