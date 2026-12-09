#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skillsRoot = path.join(root, '.kilo', 'skills');
const docsRoot = path.join(root, 'docs');
const handbookRoot = path.join(docsRoot, 'handbook');
const report = { schema: 'streetui-ai-skills-verify/v1', created: new Date().toISOString(), checks: [], ok: true };
const failures = [];

const PUBLIC_SUBPATHS = ['streetui', 'streetui/server', 'streetui/testing', 'streetui/diagnostics'];

function check(name, ok, detail) {
  report.checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
  if (!ok) failures.push(`${name}: ${detail}`);
}

function parseFrontMatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!match) return null;
  const values = {};
  for (const line of match[1].split(/\r?\n/)) {
    const array = /^([a-z][a-z-]*):\s*\[(.*)\]$/.exec(line);
    const scalar = /^([a-z][a-z-]*):\s*(.*?)\s*$/.exec(line);
    if (array) values[array[1]] = array[2].trim() ? array[2].split(',').map((p) => p.trim()) : [];
    else if (scalar) values[scalar[1]] = scalar[2];
  }
  return values;
}

function collectSkillFiles(skillDir) {
  const files = [];
  const skillMd = path.join(skillDir, 'SKILL.md');
  if (fs.existsSync(skillMd)) files.push(skillMd);
  const refsDir = path.join(skillDir, 'references');
  if (fs.existsSync(refsDir) && fs.statSync(refsDir).isDirectory()) {
    for (const f of fs.readdirSync(refsDir)) {
      if (f.endsWith('.md')) files.push(path.join(refsDir, f));
    }
  }
  return files;
}

function computeSkillHash(skillDir) {
  const files = collectSkillFiles(skillDir).sort();
  const combined = files.map((f) => fs.readFileSync(f, 'utf8')).join('\x00');
  return createHash('sha256').update(combined, 'utf8').digest('base64url');
}

const skillDirs = fs.existsSync(skillsRoot)
  ? fs.readdirSync(skillsRoot)
      .map((n) => ({ name: n, dir: path.join(skillsRoot, n) }))
      .filter((s) => /^streetui-[a-z0-9-]+$/.test(s.name))
      .filter((s) => fs.statSync(s.dir).isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name))
  : [];

check('skill directories', skillDirs.length === 9, `found ${skillDirs.length}, expected 9`);

const skills = [];
for (const { name, dir } of skillDirs) {
  const skillMd = path.join(dir, 'SKILL.md');
  check(`SKILL.md exists ${name}`, fs.existsSync(skillMd), skillMd);

  if (fs.existsSync(skillMd)) {
    const content = fs.readFileSync(skillMd, 'utf8');
    const meta = parseFrontMatter(content);
    const hasName = Boolean(meta?.name);
    const hasDesc = Boolean(meta?.description);
    check(`YAML front-matter ${name}`, hasName && hasDesc, hasName && hasDesc ? `name="${meta.name}", description="${meta.description?.slice(0, 40)}..."` : `name=${!!meta?.name}, description=${!!meta?.description}`);

    if (hasName) {
      const validName = /^[a-z][a-z0-9-]+$/.test(meta.name) && meta.name.startsWith('streetui-');
      check(`skill naming ${name}`, validName, validName ? meta.name : `invalid: "${meta.name}"`);
    }

    if (hasDesc) {
      const descLen = meta.description.length;
      const genericPhrases = ['to use streetui', 'for streetui', 'streetui framework', 'the streetui'];
      const isGeneric = genericPhrases.some((p) => meta.description.toLowerCase().startsWith(p));
      check(`description completeness ${name}`, descLen >= 20 && !isGeneric, `${descLen} chars, generic=${isGeneric}`);
    }

    skills.push({ name, dir, path: skillMd, meta });
  } else {
    skills.push({ name, dir, path: skillMd, meta: null });
  }
}

const duplicateNames = skills.filter((s, i) => skills.findIndex((t) => t.name === s.name) !== i);
check('no duplicate skill names', duplicateNames.length === 0, duplicateNames.length ? duplicateNames.map((s) => s.name).join(', ') : 'none');

for (const skill of skills) {
  const skillMd = skill.path;
  if (!fs.existsSync(skillMd)) continue;

  const content = fs.readFileSync(skillMd, 'utf8');
  const linkPattern = /!?(?:\[[^\]]*\])\(([^)]+)\)/g;
  const skillDir = skill.dir;

  for (const match of content.matchAll(linkPattern)) {
    const rawTarget = match[1].trim().split(/[?#]/, 1)[0];
    if (!rawTarget || /^(?:[a-z]+:|\/\/|#)/i.test(rawTarget)) continue;

    const resolved = path.resolve(path.dirname(skillMd), rawTarget);
    const inRepo = resolved.startsWith(`${root}${path.sep}`);
    check(`internal link resolves ${skill.name}`, inRepo && fs.existsSync(resolved), `${rawTarget} -> ${inRepo ? (fs.existsSync(resolved) ? 'OK' : 'NOT FOUND') : 'OUTSIDE REPO'}`);

    if (rawTarget.startsWith('../docs/handbook/') || rawTarget.startsWith('docs/handbook/')) {
      const handbookPage = path.basename(rawTarget);
      const handbookExists = fs.existsSync(path.join(handbookRoot, handbookPage));
      check(`handbook reference ${skill.name}`, handbookExists, `../docs/handbook/${handbookPage}: ${handbookExists}`);
    }
  }

  for (const refFile of ['cli-commands.md', 'project-structure.md', 'dsl-builders.md', 'lifecycle.md', 'signals-deep-dive.md', 'scheduling.md', 'tokens.md', 'css-registry.md', 'route-matching.md', 'history-sources.md', 'validators.md', 'async-validation.md', 'resources.md', 'mutations.md', 'server-entry.md', 'hydration.md', 'render-api.md', 'interaction-helpers.md']) {
    const refPath = path.join(skillDir, 'references', refFile);
    if (content.includes(refFile)) {
      check(`reference file exists ${skill.name}`, fs.existsSync(refPath), `${refFile}: ${fs.existsSync(refPath)}`);
    }
  }

  const apiPattern = /from\s+['"]([^'"]*)['"]/g;
  for (const m of content.matchAll(apiPattern)) {
    const importPath = m[1];
    const isPublicSubpath = PUBLIC_SUBPATHS.some((sp) => importPath === sp || importPath.startsWith(`${sp}/`));
    const isInternal = importPath.startsWith('@streetui/') && !isPublicSubpath;
    if (isInternal) {
      check(`public API subpath ${skill.name}`, false, `internal import: ${importPath}`);
    }
  }
}

const hostFiles = {
  claude: path.join(root, 'CLAUDE.md'),
  copilot: path.join(root, '.github', 'copilot-instructions.md'),
  codex: path.join(root, '.codex', 'instructions.md'),
};
for (const [host, filePath] of Object.entries(hostFiles)) {
  check(`host file exists ${host}`, fs.existsSync(filePath), `${filePath}: ${fs.existsSync(filePath)}`);
}

const evalTasksDir = path.join(root, 'scripts', 'ai-eval', 'tasks');
if (fs.existsSync(evalTasksDir)) {
  const taskFiles = fs.readdirSync(evalTasksDir).filter((f) => f.endsWith('.md')).sort();
  check('evaluation tasks', taskFiles.length >= 10, `found ${taskFiles.length}, expected ≥10`);
} else {
  check('evaluation tasks', false, `${ evalTasksDir}: directory not found`);
}

for (const skill of skills) {
  const hash = computeSkillHash(skill.dir);
  check(`skill hash ${skill.name}`, Boolean(hash), `sha256:${hash.slice(0, 8)}...`);
}

const handbookPages = fs.existsSync(handbookRoot) ? fs.readdirSync(handbookRoot).filter((n) => n.endsWith('.md')).map((n) => path.join(handbookRoot, n)) : [];
const pages = [];
for (const hp of handbookPages) {
  const content = fs.readFileSync(hp, 'utf8');
  const meta = parseFrontMatter(content);
  if (meta?.id) pages.push(meta);
}
const handbookIds = new Set(pages.map((p) => p.id));
for (const skill of skills) {
  if (!skill.meta) continue;
  const content = fs.readFileSync(skill.path, 'utf8');
  const relatedMatch = content.match(/## Related Skills\n([\s\S]*?)(?=\n## |$)/);
  if (!relatedMatch) continue;
  for (const line of relatedMatch[1].split('\n')) {
    const m = line.match(/^\s*-\s*(\S+)\s*$/);
    if (m) {
      const referred = m[1];
      const referredExists = skills.find((s) => s.name === referred);
      check(`related skill exists ${skill.name}`, referredExists, `${referred}: ${!!referredExists}`);
    }
  }
}

report.ok = failures.length === 0;
report.failures = failures;
const outDir = path.join(root, 'benchmarks', 'results', 'ai-skills');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'ai-skills-verify.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${report.ok ? 'AI SKILLS VERIFY PASS' : 'AI SKILLS VERIFY FAIL'}: ${failures.length} finding(s)`);
if (!report.ok) process.exitCode = 1;
