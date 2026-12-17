#!/usr/bin/env node
// M30.5 — AI Skills example validation. Extracts TypeScript code blocks from
// skill markdown, compiles them against the workspace packages with a strict
// config, and flags obsolete APIs. A skill whose front matter passes
// ai-skills-verify can still contain broken examples; this closes that gap.
// Examples are NOT executed (documented limitation): compilation + import
// verification + obsolete-API detection only.
import { readFileSync, readdirSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { runProcess } from './ai-eval/process.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..'); // scripts/ → repo root
const skillsRoot = join(root, '.kilo/skills');

/** Skills edited in M29 (priority order), then the rest. */
export const PRIORITY_SKILLS = [
  'streetui-components', 'streetui-reactivity', 'streetui-ssr-hydration',
  'streetui-testing', 'streetui-data', 'streetui-forms', 'streetui-routing',
  'streetui-styling', 'streetui-getting-started'
];

/** APIs that must not appear in documented examples (removed / never existed). */
export const OBSOLETE_APIS = [
  { pattern: /\bsignal\s*\.\s*map\s*\(/, reason: 'signal.map() does not exist; use derived(() => ...)' },
  { pattern: /\badoptServerStyles\s*\(\s*\)/, reason: 'adoptServerStyles requires (dom, root) arguments' },
  { pattern: /\breadState\s*\(\s*\)/, reason: 'readState requires (dom, root) arguments' },
  { pattern: /\bserializeState\s*\(\s*\)/, reason: 'serializeState requires a state map argument' },
  { pattern: /\.text\s*\(\s*\(\s*\)\s*=>/, reason: 'text() rejects bare functions; pass a signal or derived(...)' }
];

/** Extract fenced ```typescript blocks (and their line offsets) from markdown. */
export function extractExamples(markdown) {
  const blocks = [];
  const lines = markdown.split(/\r?\n/);
  let inBlock = false;
  let start = 0;
  let buffer = [];
  for (let index = 0; index < lines.length; index++) {
    const fence = /^\s*```(typescript|ts)\s*$/i.exec(lines[index]);
    if (!inBlock && fence) {
      inBlock = true;
      start = index + 2; // 1-based, first line after the fence
      buffer = [];
      continue;
    }
    if (inBlock && /^\s*```\s*$/.test(lines[index])) {
      inBlock = false;
      blocks.push({ code: buffer.join('\n'), line: start });
      continue;
    }
    if (inBlock) buffer.push(lines[index]);
  }
  return blocks;
}

/** Strip markdown-specific fragments that are not compilable as-is. */
export function makeCompilable(code) {
  return code
    .replace(/^\s*\/\/\s*(\.+|…|\.\.\.)\s*$/gm, '') // elision comments
    .replace(/^\s*\/\/\s*\.\.\.[^\n]*$/gm, '');
}

export function detectObsoleteApis(code) {
  return OBSOLETE_APIS
    .filter((entry) => entry.pattern.test(code))
    .map((entry) => entry.reason);
}

const TS_CONFIG = `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["vitest/globals"],
    "baseUrl": ".",
    "paths": {
      "streetui": ["../../../../packages/streetui/dist/index.d.ts"],
      "streetui/server": ["../../../../packages/streetui/dist/server.d.ts"],
      "streetui/testing": ["../../../../packages/streetui/dist/testing.d.ts"]
    }
  },
  "include": ["*.ts"]
}
`;

/**
 * Classify a block: `standalone` (has imports — compiled), or `contextual`
 * (a fragment that assumes surrounding setup, e.g. bare `page`/`app`; reported
 * as unverified rather than failed).
 */
export function classifyBlock(code) {
  // A "✗ WRONG / ✓ CORRECT" demonstration block intentionally shows invalid
  // code; compile-checking it would always fail by design.
  if (/^\s*\/\/\s*✗\s*WRONG/m.test(code)) return 'demonstration';
  // A continuation fragment explicitly marked as assuming earlier setup.
  if (/^\/\/\s*Continuation:/m.test(code)) return 'contextual';
  // A multi-file example (two modules shown in one fence for brevity).
  if (/^\/\/\s*Multi-file example:/m.test(code)) return 'multi-file';
  if (/(?:from|import)\s+['"]\.\//.test(code)) return 'multi-file';
  if (!/^\s*import\s/m.test(code) && !/^\s*export\s/m.test(code)) return 'contextual';
  // Uses an undeclared `page`/`app` receiver: a DSL fragment that assumes the
  // surrounding setup code from earlier in the skill.
  const usesContextReceiver = /\b(?:page|app)\s*\./.test(code);
  const declaresContext = /\b(?:const|let|var|function)\s+(?:page|app)\b/.test(code);
  if (usesContextReceiver && !declaresContext) return 'contextual';
  return 'standalone';
}

/** Validate one skill's examples: returns per-example rows. */
export async function validateSkillExamples(skillName, { timeoutMs = 120000 } = {}) {
  const skillDir = join(skillsRoot, skillName);
  const markdownPath = join(skillDir, 'SKILL.md');
  if (!existsSync(markdownPath)) return { skill: skillName, error: 'SKILL.md not found', examples: [] };
  const markdown = readFileSync(markdownPath, 'utf8');
  const blocks = extractExamples(markdown);
  const examples = [];
  const workDir = join(root, 'ci-artifacts', 'm30-skills-examples', skillName);
  rmSync(workDir, { recursive: true, force: true });

  for (let index = 0; index < blocks.length; index++) {
    const { code, line } = blocks[index];
    const obsolete = detectObsoleteApis(code);
    const kind = classifyBlock(code);
    const name = `example-${String(index + 1).padStart(2, '0')}`;
    const row = {
      index: index + 1,
      line,
      file: `${name}.ts`,
      kind,
      obsoleteApis: obsolete,
      compile: 'not-run'
    };
    if (obsolete.length) {
      row.compile = 'skipped-obsolete-api';
      examples.push(row);
      continue;
    }
    if (kind === 'contextual' || kind === 'multi-file' || kind === 'demonstration') {
      // A fragment that assumes surrounding setup: reported as unverified, not
      // failed — compiling it standalone would produce false errors.
      row.compile = 'skipped-contextual';
      examples.push(row);
      continue;
    }
    // Isolated compile: one directory and tsconfig per example so top-level
    // declarations cannot collide across examples.
    const exampleDir = join(workDir, name);
    mkdirSync(exampleDir, { recursive: true });
    writeFileSync(join(exampleDir, `${name}.ts`), makeCompilable(code));
    writeFileSync(join(exampleDir, 'tsconfig.json'), TS_CONFIG);
    const result = await runProcess(
      join(root, 'node_modules/.bin/tsc'),
      ['--noEmit', '-p', join(exampleDir, 'tsconfig.json')],
      { cwd: root, timeoutMs }
    );
    if (result.exitCode === 0) {
      row.compile = 'pass';
    } else {
      row.compile = 'fail';
      row.diagnostics = `${result.stdout ?? ''}${result.stderr ?? ''}`
        .split(/\r?\n/)
        .filter((output) => /error TS/.test(output))
        .slice(0, 6);
    }
    examples.push(row);
  }
  const summary = {
    skill: skillName,
    total: examples.length,
    standalone: examples.filter((example) => example.kind === 'standalone').length,
    contextual: examples.filter((example) => example.kind === 'contextual' || example.kind === 'multi-file' || example.kind === 'demonstration').length,
    passed: examples.filter((example) => example.compile === 'pass').length,
    failed: examples.filter((example) => example.compile === 'fail').length,
    obsolete: examples.filter((example) => example.obsoleteApis.length).length,
    examples
  };
  return summary;
}

/** Validate the priority skills; returns the full report object. */
export async function validateAllSkills(skillNames = PRIORITY_SKILLS) {
  const skills = [];
  for (const skill of skillNames) {
    skills.push(await validateSkillExamples(skill));
  }
  return {
    schema: 'streetui-m30-skills-examples/v1',
    generatedAt: new Date().toISOString(),
    note: 'Examples are compiled against workspace sources with strict TypeScript; they are not executed. Obsolete-API detection flags removed or mis-signatured calls.',
    totals: {
      examples: skills.reduce((sum, skill) => sum + skill.total, 0),
      standalone: skills.reduce((sum, skill) => sum + (skill.standalone ?? 0), 0),
      contextual: skills.reduce((sum, skill) => sum + (skill.contextual ?? 0), 0),
      passed: skills.reduce((sum, skill) => sum + skill.passed, 0),
      failed: skills.reduce((sum, skill) => sum + skill.failed, 0),
      obsolete: skills.reduce((sum, skill) => sum + skill.obsolete, 0)
    },
    skills
  };
}

function parseArgs(argv) {
  const opts = { out: null, skills: PRIORITY_SKILLS };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (argv[i] === '--skills' && argv[i + 1]) opts.skills = argv[++i].split(',');
    else if (argv[i] === '--help') { console.log('Usage: ai-skills-examples.mjs [--out <path>] [--skills name,name,...]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
  }
  return opts;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  const report = await validateAllSkills(opts.skills);
  const out = resolve(opts.out ?? join(root, 'docs/ai-evidence/m30-skills-examples.json'));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`[m30] skills examples: ${report.totals.examples} total, ${report.totals.passed} compiled, ${report.totals.failed} failed, ${report.totals.obsolete} obsolete-API`);
  console.log(`[m30] report: ${out}`);
  if (report.totals.failed > 0) process.exitCode = 1;
}
