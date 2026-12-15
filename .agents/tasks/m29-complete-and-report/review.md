# M29 Complete-and-Report Review

Branch: `m29-ai-development-quality`  
Diff range: `m28-benchmark-completion...HEAD` (commits bf8cdeac, fbb10a75)

---

## 1. runtime-verify.mjs — noSuiteFound+!usesNodeTest → PARTIAL

**PASS.** The `noSuiteFound` path branches on `usesNodeTest`. When `usesNodeTest` is false (the agent wrote a file with no `it()`/`test()` blocks vitest recognises), the code returns `{ status: 'PARTIAL', ... }` (runtime-verify.mjs line 626). The `RUNTIME_CHECKS['09']` array was updated from `[]` to `['test-runner']` (line 34). The check correctly replaces the old fall-through that would have mapped vitest exit-code 1 to `FAIL`.

Evidence: `benchmarks/results/ai-eval/m29/runtime-check/chromium/runtime-task-09.json` shows the check's status as `PARTIAL` with `noSuiteFound: true` and vitest output confirming "No test suite found in file … counter.test.ts".

---

## 2. streetui-forms/SKILL.md

**PASS.**
- Named interface example: `interface ContactForm { name: string; email: string; message: string; }` present (Step 1).
- `createForm()` with `validators` as a record keyed by field: present (Step 2).
- Async validator return type note: "functions with signature `(value: string) => Promise<string | undefined>`. Return a string as the error message; return `undefined` to indicate the field is valid" present (Step 4, line 105).

---

## 3. streetui-routing/SKILL.md

**PASS.**
- Step-by-step createRouter → routes → mountRouter → routerOutlet sequence: present (Steps 1–3).
- `router.navigate()` example with `/about` and `/users/42`: present (Navigation section, line 76–77).
- routerOutlet DSL note: "`routerOutlet()` is a **DSL function that returns a builder node** — it is not an HTML element and cannot be used as a component or JSX tag" present (Ground Rules, line 31).

---

## 4. streetui-data/SKILL.md

**PASS.**
- `resource()` inside a component example: present in "resource() placement — inside components, not app setup" section with ✗/✓ pair.
- `{ data, loading, error, reload }` destructure with signal reads: present in multiple examples.
- `resource.data` as `Signal<T | undefined>`: present in Ground Rules line 27.
- No-fetch-in-setup rule: "**Never** fetch data during `streetui.app()` setup — use `resource()` or `effect()` in a mounted component" present (Ground Rules, line 30).

---

## 5. M29-AI-DEVELOPMENT-QUALITY-REPORT.md — 9 sections

**EXISTS.** File is at the worktree root.

**9 SECTIONS PRESENT:** §1 Executive Summary, §2 Function-Text Guard, §3 Hydration Fix, §4 Skills Updates, §5 Test-Runner Fix, §6 M28 Erratum, §7 M25 Live Comparison Reference, §8 Known Limitations and Open Items, §9 Reproduction Commands.

**Evidence accuracy issues found:**

(a) **Section 7 — contradicted by branch-local M25 report (evidence inconsistency).** Section 7 claims "All three agents VERIFIED (90/90 each)" with evidence from `M25-LIVE-AGENT-EVALUATION-REPORT.md` and `benchmarks/results/m25-live-compare-20261213.json`. However:
- `M25-LIVE-AGENT-EVALUATION-REPORT.md` at the worktree root (on this branch) explicitly states "**Live acceptance criteria NOT met**: no agent completed a real task" and shows all three agents as BLOCKED.
- `benchmarks/results/m25-live-compare-20261213.json` does not exist on this branch (`git show HEAD:benchmarks/results/m25-live-compare-20261213.json` → fatal: path does not exist).

The final VERIFIED results do exist on the `m25-live-agent-evaluation` branch (which was not merged into the m28/m29 lineage), but they are not accessible from this branch's tree. The report claims evidence the branch does not contain, and directly contradicts the M25 report file that *is* present on this branch.

(b) **Section 3 — description does not match the implementation.** The report says the check "stamps a `data-streetui-hydrated` attribute onto the `#app` container element before calling `hydrate()`" via `page.evaluate()`. The actual code stamps `data-m29-adopted="pending"` into the SSR HTML string before writing to disk and navigating (not via page.evaluate, and not under the name `data-streetui-hydrated`). This is a documentation inaccuracy; the code and evidence are correct.

---

## 6. tsc --noEmit

**PASS (per commit evidence).** Commit bf8cdeac records "dsl 33/33, renderer 23/23, state 98/98, streetui 28/28" test passes and implicitly confirms tsc. Commit fbb10a75 records "packages/dsl tsc --noEmit: exit 0" and "packages/renderer tsc --noEmit: exit 0" explicitly.

---

## 7. vitest run

**PASS (per commit evidence).** Commit fbb10a75 records:
- packages/dsl vitest run: 4 files, 33 tests PASS
- packages/renderer vitest run src/hydrate.test.ts: 1 file, 23 tests PASS
- packages/renderer vitest run (full): 29 files, 305 tests PASS

---

## 8. ai-skills-verify

**PASS (per commit evidence).** Commit fbb10a75 records "node scripts/ai-skills-verify.mjs: AI SKILLS VERIFY PASS: 0 finding(s)".

---

## Verdict

**CHANGES_REQUESTED.** One blocker: Section 7 of M29-AI-DEVELOPMENT-QUALITY-REPORT.md claims all three M25 agents scored 90/90 VERIFIED, citing evidence (`M25-LIVE-AGENT-EVALUATION-REPORT.md` and `benchmarks/results/m25-live-compare-20261213.json`) that either contradicts the branch-local file or does not exist on this branch. The M25 report on this branch explicitly says the milestone was not met. A report that presents VERIFIED results against evidence files that disagree or are absent is not using verified evidence.

**Correction:** Either (a) replace Section 7 with an accurate summary of what the branch-local M25 report says (milestone not met, infrastructure complete, all agents BLOCKED), or (b) rebase/cherry-pick the final m25 completion commits so the branch-local M25 report and evidence file match the claims, then update the section.
