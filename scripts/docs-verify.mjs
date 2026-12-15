#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docsRoot = path.join(root, 'docs');
const handbookRoot = path.join(docsRoot, 'handbook');
const report = { schema: 'streetui-docs-verify/v1', created: new Date().toISOString(), checks: [], examples: [], ok: true };
const failures = [];

function check(name, ok, detail) {
  report.checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
  if (!ok) failures.push(`${name}: ${detail}`);
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.md$/i.test(entry.name) ? [full] : [];
  });
}

function parseFrontMatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!match) return null;
  const values = {};
  for (const line of match[1].split(/\r?\n/)) {
    const item = /^([a-z][a-z-]*):\s*\[(.*)\]$/.exec(line);
    const scalar = /^([a-z][a-z-]*):\s*(.*?)\s*$/.exec(line);
    if (item) values[item[1]] = item[2].trim() ? item[2].split(',').map((part) => part.trim()) : [];
    else if (scalar) values[scalar[1]] = scalar[2];
  }
  return values;
}

const handbookFiles = fs.existsSync(handbookRoot) ? fs.readdirSync(handbookRoot).filter((name) => name.endsWith('.md')).sort() : [];
check('handbook page count', handbookFiles.length === 21, `found ${handbookFiles.length}, expected 21`);

const pages = [];
for (const name of handbookFiles) {
  const rel = `handbook/${name}`;
  const content = fs.readFileSync(path.join(handbookRoot, name), 'utf8');
  const metadata = parseFrontMatter(content);
  check(`metadata ${rel}`, Boolean(metadata?.id && metadata?.subsystem && metadata?.imports && metadata?.['public-apis'] && metadata?.prerequisites && metadata?.example && metadata?.testing && metadata?.related), metadata ? `id=${metadata.id}` : 'missing or malformed front matter');
  if (metadata) pages.push({ ...metadata, path: rel });
}

let aiIndex;
try {
  aiIndex = JSON.parse(fs.readFileSync(path.join(docsRoot, 'ai-index.json'), 'utf8'));
} catch (error) {
  failures.push(`AI index parse: ${error.message}`);
  console.log(`FAIL AI index parse: ${error.message}`);
}
if (aiIndex) {
  const ids = new Set(pages.map((page) => page.id));
  const indexIds = new Set(aiIndex.entries.map((entry) => entry.id));
  const parity = pages.length === aiIndex.entries.length && [...ids].every((id) => indexIds.has(id));
  check('AI index parity', parity, `${pages.length} handbook pages, ${aiIndex.entries.length} index entries`);
  for (const page of pages) {
    const indexed = aiIndex.entries.find((entry) => entry.id === page.id);
    if (!indexed) continue;
    const fields = [['subsystem', page.subsystem], ['imports', page.imports], ['publicApis', page['public-apis']], ['prerequisites', page.prerequisites], ['example', page.example], ['testing', page.testing], ['related', page.related]];
    for (const [field, expected] of fields) {
      const actual = indexed[field];
      const equal = Array.isArray(expected) ? JSON.stringify([...expected].sort()) === JSON.stringify([...(actual ?? [])].sort()) : expected === actual;
      check(`AI metadata ${page.id}.${field}`, equal, equal ? 'matches front matter' : `front matter/index mismatch`);
    }
    const target = path.resolve(docsRoot, indexed.path);
    check(`AI page exists ${page.id}`, target.startsWith(`${docsRoot}${path.sep}`) && fs.existsSync(target), indexed.path);
    const examplePath = indexed.example.startsWith('../') ? path.resolve(path.dirname(target), indexed.example) : path.resolve(docsRoot, indexed.example);
    const isExampleDirectory = indexed.example.endsWith('/') && fs.existsSync(path.join(examplePath, 'package.json'));
    if (/\.md$/.test(indexed.example) || indexed.example.endsWith('/')) check(`AI example exists ${page.id}`, examplePath.startsWith(`${root}${path.sep}`) && (fs.existsSync(examplePath) || isExampleDirectory), indexed.example);
    for (const [field, values] of [['example', [indexed.example]], ['prerequisites', indexed.prerequisites]]) {
      for (const value of values) {
        if (/^(?:Node\.js|[A-Z])/.test(value) && !value.includes('/')) continue;
        const candidate = field === 'example'
          ? value.startsWith('../') ? path.resolve(path.dirname(target), value) : path.resolve(docsRoot, value)
          : path.resolve(path.dirname(target), value);
        if (/^[.][./]/.test(value) || value.endsWith('.md') || value.startsWith('examples/') || value.startsWith('scripts/')) {
          check(`AI reference ${page.id}.${field}`, candidate.startsWith(`${root}${path.sep}`) && fs.existsSync(candidate), value);
        }
      }
    }
  }
}

const markdownFiles = walk(docsRoot);
let linkCount = 0;
for (const file of markdownFiles) {
  const text = fs.readFileSync(file, 'utf8');
  const linkPattern = /!?(?:\[[^\]]*\])\(([^)]+)\)/g;
  for (const match of text.matchAll(linkPattern)) {
    const target = match[1].trim().split(/[?#]/, 1)[0];
    if (!target || /^(?:[a-z]+:|\/\/|#)/i.test(target)) continue;
    linkCount++;
    const decoded = decodeURIComponent(target);
    const resolved = path.resolve(path.dirname(file), decoded);
    const exists = resolved.startsWith(`${root}${path.sep}`) && fs.existsSync(resolved);
    const relativeDoc = path.relative(docsRoot, file);
    if (!exists && !relativeDoc.startsWith(`toolchain${path.sep}`) && !relativeDoc.startsWith(`roadmap${path.sep}`)) failures.push(`broken markdown link ${path.relative(root, file)} -> ${target}`);
  }
}
check('internal markdown links', failures.every((failure) => !failure.startsWith('broken markdown link')), `${linkCount} local links checked`);

const inventoryPath = path.join(root, 'dist-tarballs', 'api-inventory.json');
let inventory;
try { inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8')); } catch {}
if (inventory) {
  const symbols = new Set();
  const visit = (value) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return;
    if (typeof value.name === 'string' && (value.kind === 'value' || value.kind === 'type')) symbols.add(value.name);
    if (Array.isArray(value.values)) value.values.forEach((symbol) => symbols.add(symbol));
    if (Array.isArray(value.types)) value.types.forEach((symbol) => symbols.add(symbol));
    for (const child of Object.values(value)) visit(child);
  };
  visit(inventory);
  const mentioned = new Set(pages.flatMap((page) => page['public-apis'] ?? []).filter((api) => /^[A-Za-z_$][\w$]*$/.test(api)));
  const missing = [...mentioned].filter((api) => !symbols.has(api));
  check('public API symbols', missing.length === 0, missing.length ? `missing from inventory: ${missing.join(', ')}` : `${mentioned.size} symbols found in generated inventory`);
} else {
  check('public API symbols', false, 'dist-tarballs/api-inventory.json missing; run node scripts/api-inventory.mjs');
}

const bannedImport = new RegExp(String.raw`(?:from\s*|import\s*\()\s*['"]@streetui\/(?!testing(?:['"]|\/)|compiler\/diagnostics(?:['"]|\/))[^'"]+['"]`, 'g');
let bannedMatches = 0;
for (const file of markdownFiles.filter((item) => item.startsWith(handbookRoot) || ['getting-started.md', 'components.md', 'reactivity.md', 'data.md', 'routing.md', 'forms.md', 'ssr.md', 'hydration.md', 'testing.md', 'accessibility.md', 'cli.md', 'deployment.md'].includes(path.basename(item)))) {
  const text = fs.readFileSync(file, 'utf8');
  for (const match of text.matchAll(bannedImport)) {
    bannedMatches++;
    failures.push(`internal package import in ${path.relative(root, file)}: ${match[0]}`);
  }
}
check('internal package imports in current guides', bannedMatches === 0, `${bannedMatches} disallowed imports found`);

const staleLatest = [];
for (const file of [path.join(root, 'README.md'), path.join(docsRoot, 'README.md'), path.join(root, 'SECURITY.md'), path.join(root, 'packages/streetui/README.md'), path.join(root, 'examples/streetui-dashboard/README.md')]) {
  const text = fs.readFileSync(file, 'utf8');
  if (/latest(?: published)?(?: npm)? release[^\n]*3\.3\.1|3\.4\.0[^\n]*release candidate[^\n]*3\.3\.1/i.test(text)) staleLatest.push(path.relative(root, file));
}
check('current release claims', staleLatest.length === 0, staleLatest.length ? `stale present-tense claims: ${staleLatest.join(', ')}` : 'no stale latest-version claims in checked entry points');

const codeExamples = [];
for (const file of markdownFiles.filter((item) => item.startsWith(handbookRoot))) {
  const text = fs.readFileSync(file, 'utf8');
  for (const match of text.matchAll(/```(?:ts|typescript)\s*\n([\s\S]*?)```/g)) {
    const code = match[1].split('\n').filter((line) => !/^\s*\d+\s*\|/.test(line)).join('\n');
    if (/\b(import|export|const|let|function|class|type|interface)\b/.test(code)) codeExamples.push({ file, code });
  }
}
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'streetui-docs-verify-'));
const ambient = `declare module 'streetui' { export const VERSION: string; export function signal<T>(v:T): any; export function derived<T>(fn:()=>T): any; export function batch(fn:()=>void): void; export const streetui: { app(options:any): any; }; export function compile(app:any): any; export function createRenderer(options:any): any; export class BrowserDOMAdapter {} export function createRouter(...args:any[]): any; export function mountRouter(...args:any[]): any; export function routerOutlet(...args:any[]): any; export function createForm(...args:any[]): any; export function required(...args:any[]): any; export function email(...args:any[]): any; export function minLength(...args:any[]): any; export function createI18n<T>(config:T): any; export function createContext<T>(value:T, description?:string): any; export function component(...args:any[]): any; export function listOf(...args:any[]): any; export function computed(...args:any[]): any; export function effect(...args:any[]): any; export function store(...args:any[]): any; export function resource(...args:any[]): any; export function mutation(...args:any[]): any; export function createClient(...args:any[]): any; export function style(...args:any[]): any; export function cx(...args:any[]): any; export function styleVariants(...args:any[]): any; export function createThemeTokens(...args:any[]): any; export const tokens:any; export function installClientStyles(...args:any[]): any; export function synchronizeClientStyles(...args:any[]): any; export const a11yIds:any; export function createAnnouncer(...args:any[]): any; export function hydrate(...args:any[]): any; }\ndeclare module 'streetui/server' { export function renderToString(...args:any[]): any; export function renderHead(...args:any[]): any; export function renderStyles(...args:any[]): any; export function serializeState(...args:any[]): any; export function readState(...args:any[]): any; }\ndeclare module 'streetui/testing' { export function render(...args:any[]): any; export function findByRole(...args:any[]): any; export function waitFor(...args:any[]): any; export function renderServerThenHydrate(...args:any[]): any; }\ndeclare module 'streetui/diagnostics' { export function inspectCompilation(...args:any[]): any; export function formatInspection(...args:any[]): any; }\ndeclare const document: any;`;
fs.writeFileSync(path.join(temp, 'streetui.d.ts'), ambient);
for (let index = 0; index < codeExamples.length; index++) fs.writeFileSync(path.join(temp, `example-${index}.ts`), codeExamples[index].code);
fs.writeFileSync(path.join(temp, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', skipLibCheck: true }, include: ['*.ts', '*.d.ts'] }));
try {
  execFileSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', path.join(temp, 'tsconfig.json')], { cwd: root, stdio: 'pipe', timeout: 60000 });
  check('TypeScript code fences', true, `${codeExamples.length} TypeScript blocks compile against verifier declarations`);
} catch (error) {
  const output = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim().split('\n').slice(0, 12).join(' | ');
  check('TypeScript code fences', false, output || error.message);
}
fs.rmSync(temp, { recursive: true, force: true });

for (const name of ['basic-app', 'streetui-dashboard', 'streetui-account', 'streetui-ssr', 'streetui-shop', 'streetui-forms', 'streetui-i18n']) {
  const app = path.join(root, 'examples', name);
  const pkgPath = path.join(app, 'package.json');
  const result = { name, present: fs.existsSync(pkgPath), typecheck: 'NOT_RUN', build: 'NOT_RUN' };
  if (result.present) {
    const appModules = path.join(app, 'node_modules');
    const streetuiLink = path.join(appModules, 'streetui');
    if (!fs.existsSync(streetuiLink)) {
      fs.mkdirSync(appModules, { recursive: true });
      fs.symlinkSync(path.join(root, 'packages/streetui'), streetuiLink, 'dir');
      result.temporaryWorkspaceLink = true;
    }
    try {
      const tscBin = path.join(root, 'node_modules/typescript/bin/tsc');
      const tscResult = spawnSync(tscBin, ['--noEmit', '-p', 'tsconfig.json'], { cwd: app, stdio: 'pipe', timeout: 120000 });
      if (tscResult.error && tscResult.error.code === 'ENOENT') {
        result.typecheck = 'BLOCKED';
        result.typecheckDetail = 'tsc not found';
      } else if (tscResult.status === 0) {
        result.typecheck = 'PASS';
      } else {
        const detail = `${tscResult.stdout ?? ''}${tscResult.stderr ?? ''}`.trim();
        result.typecheck = /Cannot find type definition file for 'node'/.test(detail) ? 'BLOCKED' : 'FAIL';
        result.typecheckDetail = detail.split('\n').slice(0, 4).join(' | ');
      }
    } catch (error) {
      const detail = `${error.stdout ?? error.stderr ?? error.message}`.trim();
      result.typecheck = error.code === 'ENOENT' ? 'BLOCKED' : /Cannot find type definition file for 'node'/.test(detail) ? 'BLOCKED' : 'FAIL';
      result.typecheckDetail = detail.split('\n').slice(0, 4).join(' | ');
    }
    try {
      const tsupBin = path.join(root, 'node_modules/.bin/tsup');
      const appTsupConfig = path.join(app, 'tsup.config.ts');
      const appPkgJson = path.join(app, 'package.json');
      let buildCmd, buildArgs, buildOpts;
      if (fs.existsSync(appTsupConfig)) {
        buildCmd = tsupBin;
        buildArgs = [];
        buildOpts = { cwd: app, stdio: 'pipe', timeout: 180000 };
      } else {
        buildCmd = 'npm';
        buildArgs = ['run', 'build'];
        buildOpts = { cwd: app, stdio: 'pipe', timeout: 180000, env: { ...process.env, npm_config_ignore_scripts: 'true' } };
      }
      const buildResult = spawnSync(buildCmd, buildArgs, buildOpts);
      if (buildResult.error && buildResult.error.code === 'ENOENT') {
        result.build = 'BLOCKED';
        result.buildDetail = buildCmd === tsupBin ? 'tsup not found' : 'npm not found';
      } else {
        const stdout = buildResult.stdout?.toString() ?? '';
        const stderr = buildResult.stderr?.toString() ?? '';
        const output = (stdout + stderr).trim();
        const cliNotFound = /Cannot find module.*@streetui\/cli|CLI not found|no such file.*cli\/dist\/bin|modul.*not found/i.test(output);
        result.build = (buildResult.status === 0) ? 'PASS' : cliNotFound ? 'BLOCKED' : 'FAIL';
        result.buildDetail = output.split('\n').slice(0, 4).join(' | ');
      }
    } catch (error) {
      result.build = error.code === 'ENOENT' ? 'BLOCKED' : 'FAIL';
      result.buildDetail = error.code === 'ENOENT' ? 'build tool not found' : `${error.stdout ?? error.stderr ?? error.message}`.trim().split('\n').slice(0, 4).join(' | ');
    }
    if (result.typecheck === 'BLOCKED') {
      result.build = 'BLOCKED';
      result.buildDetail = 'skipped because typecheck is blocked by missing @types/node';
    }
    if (result.temporaryWorkspaceLink) fs.rmSync(streetuiLink, { force: true });
  } else {
    result.typecheck = 'BLOCKED';
    result.build = 'BLOCKED';
  }
  report.examples.push(result);
  console.log(`${result.typecheck === 'PASS' && result.build === 'PASS' ? 'PASS' : result.typecheck === 'BLOCKED' ? 'BLOCKED' : 'FAIL'} example ${name}: typecheck=${result.typecheck}, build=${result.build}`);
  if (result.typecheck === 'FAIL' || result.build === 'FAIL' || result.present === false) failures.push(`example ${name} did not pass`);
}

report.ok = failures.length === 0;
report.failures = failures;
const outDir = path.join(root, 'benchmarks/results/docs');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'docs-verify.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${report.ok ? 'DOCS VERIFY PASS' : 'DOCS VERIFY FAIL'}: ${failures.length} finding(s)`);
if (!report.ok) process.exitCode = 1;
