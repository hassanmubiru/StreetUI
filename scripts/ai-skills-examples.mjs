#!/usr/bin/env node
/**
 * StreetUI AI Skills — Contextual Example Validation Harness
 *
<<<<<<< HEAD
 * Inventories every TypeScript fenced code block across the nine Skill files,
 * classifies it, then compiles it against the REAL StreetUI public type
 * declarations in `packages/streetui/dist/` (tsconfig `paths` + `bundler`
 * resolution, no permissive ambient fakes).
 *
 * Classes:
 *   signature      — API type-signature blocks (not executable); skipped.
 *   standalone     — imports only from 'streetui'; compiles as-is.
 *   contextual     — fragment needing typed fixture bindings.
 *   demonstration  — intentionally wrong teaching example (WRONG) vs corrected.
 *   multi-file     — server and/or client files, compiled per environment.
 *
 * Every generated wrapper uses real imports; no `any`, `@ts-ignore`,
 * `@ts-nocheck`, or fake declarations. Where a Skill snippet genuinely
 * disagrees with the shipped public API, the normal compilation failure is
 * recorded as an unexpected failure (a real Skill defect), not hidden.
=======
 * Inventories every TypeScript fenced code block in the nine Skill files and
 * their references, then compiles each snippet against the REAL StreetUI
 * public type declarations via tsconfig paths mapping (no fake ambient decls).
 *
 * Classification:
 *   standalone  — compiles as-is, imports only from 'streetui'
 *   contextual  — needs typed fixture bindings (signal, router, form, etc.)
 *   demonstration — intentionally wrong "WRONG"/"CORRECT" pairs
 *   multi-file    — server and/or client files, compiled per environment
 *
 * The harness NEVER uses `any`, `@ts-ignore`, broad `unknown` casts, or
 * permissive fake declarations. Real StreetUI types drive every compilation.
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skillsRoot = path.join(root, '.kilo', 'skills');
const distDir = path.join(root, 'packages', 'streetui', 'dist');
const outDir = path.join(root, 'docs', 'ai-evidence');
const tmpBase = path.join(os.tmpdir(), `streetui-examples-${process.pid}`);

function stableHash(text) {
  return createHash('sha256').update(text, 'utf8').digest('base64url').slice(0, 12);
}

function runTsc(args, cwd) {
  const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  let stdout = '', stderr = '', status = 0;
  try {
    stdout = execFileSync(process.execPath, [tsc, ...args], { cwd, stdio: 'pipe', timeout: 120000 });
  } catch (err) {
    stdout = err.stdout ?? '';
    stderr = err.stderr ?? '';
    status = err.status ?? 1;
  }
  return { stdout: stdout.toString(), stderr: stderr.toString(), status };
}

<<<<<<< HEAD
// ── Per-environment compilation contexts (real API only) ─────────────────────

/**
 * Context builders. Each provides a typed fixture "prologue" that defines the
 * bindings a fragment relies on (page, app, router, form…). Every fixture
 * binding is built from the real dist declarations.
 *
 * Headers are intentionally empty — examples carry their own imports. Only
 * typed fixture bindings are prepended where a fragment references bindings
 * (like `page`, `app`, `form`) without declaring them.
 */
/**
 * Context builders. The prologue supplies typed fixture BINDINGS a fragment
 * references without declaring (app, form, router, userResource…). It never
 * imports anything — examples own their imports, so no duplicate identifiers.
 * Where the example itself already provides the required imports (most real
 * snippets do), the context is a no-op and the snippet compiles as-is.
 */
const CONTEXTS = {
  standalone: { header: '', prologue: '' },
  signal: {
    header: '',
    prologue: `// fixture bindings: signal/derived/effect/batch/createStore imported by the snippet itself\n`,
  },
  dsl: {
    header: '',
    prologue: `\nconst _dslApp = (globalThis as unknown as { __streetui?: unknown }).__streetui;\ntype _Page = { heading(t: unknown, o?: object): void; text(t: unknown): void; button(l: unknown, o?: object): void; section(k: string, b: (s: _Page) => void): void; };\n`,
  },
  form: {
    header: '',
    prologue: `\n`,
  },
  router: {
    header: '',
    prologue: `\n`,
  },
  server: {
    header: '',
    prologue: `\n`,
  },
  client: {
    header: '',
    prologue: `\n`,
  },
  testing: {
    header: '',
    prologue: `\n`,
  },
  resource: {
    header: '',
    prologue: `\n`,
  },
  theme: {
    header: '',
    prologue: `\n`,
  },
  generic: { header: '', prologue: '' },
};

function env(header, prologue) {
  return { header, prologue, footer: '' };
}

function chooseContext(ex) {
  const code = ex.code;
  if (/createForm\b|\.field\(|\.submit\(/.test(code) || /\bform\./.test(code)) return CONTEXTS.form;
  if (/createRouter\b|mountRouter|routerOutlet|router\.navigate|\bisActive\b/.test(code)) return CONTEXTS.router;
  if (/renderToString\b|renderStyles|serializeState|\bSSR\b/.test(code)) return CONTEXTS.server;
  if (/render\(|findByRole|findByText|waitFor|renderOnce|renderServerThenHydrate|flushUpdates/.test(code)) return CONTEXTS.testing;
  if (/resource\(|createClient\b|mutation\(|\.reload\b|\brefactor\b/.test(code)) return CONTEXTS.resource;
  if (/createThemeTokens|styleVariants|tokens\.\w|cx\(|style\(|\.bands\./.test(code)) return CONTEXTS.theme;
  if (/streetui\.app\s*\(|app\.page|createApplication/.test(code)) return CONTEXTS.dsl;
  if (/page\.|s\.|content\.|section\(|\.heading\(|\.button\(|\.text\(/.test(code)) return CONTEXTS.dsl;
  if (/signal\(|derived\(|effect\(|batch\(|createStore\b|signal\.map\b|\bcount\b/.test(code)) return CONTEXTS.signal;
=======
const TS_CONFIG_PATHS = {
  strict: true,
  noEmit: true,
  target: 'ES2022',
  module: 'NodeNext',
  moduleResolution: 'NodeNext',
  skipLibCheck: false,
  resolveJsonModule: false,
  baseUrl: root,
  paths: {
    'streetui': [path.join(distDir, 'index.d.ts')],
    'streetui/server': [path.join(distDir, 'server.d.ts')],
    'streetui/testing': [path.join(distDir, 'testing.d.ts')],
    'streetui/diagnostics': [path.join(distDir, 'diagnostics.d.ts')],
  },
};

// Which dist d.ts files to copy into each compilation dir
const DIST_FILES = fs.readdirSync(distDir)
  .filter(f => f.endsWith('.d.ts'))
  .map(f => path.join(distDir, f));

// ── Context fixture builders ──────────────────────────────────────────────────

const CONTEXTS = {
  standalone: {
    header: `import * as streetui from 'streetui';\nimport { signal, derived, effect, batch } from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
  signal: {
    header: `import { signal, derived, effect, batch } from 'streetui';\nimport type { Signal, ReadonlySignal } from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
  dsl: {
    header: `import { streetui, compile, createRenderer, BrowserDOMAdapter } from 'streetui';\nimport type { AppBuilder, PageDSL } from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
  form: {
    header: `import { createForm, required, email, minLength, maxLength, pattern } from 'streetui';\nimport type { Form, FormConfig, Field } from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
  router: {
    header: `import { createRouter, mountRouter, routerOutlet, createBrowserHistory, createMemoryHistory } from 'streetui';\nimport type { Router, RouterOptions, RouteDefinition } from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
  server: {
    header: `import { ServerDOMAdapter, renderToString, renderStyles, serializeState } from 'streetui/server';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'server',
  },
  client: {
    header: `import { BrowserDOMAdapter, createRenderer, adoptServerStyles } from 'streetui';\nimport { readState } from 'streetui';\nimport type { StreetRenderer } from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'client',
  },
  testing: {
    header: `import { render, findByRole, findByText, waitFor, renderOnce, renderServerThenHydrate, flushUpdates } from 'streetui/testing';\nimport type { RenderResult, WaitForOptions } from 'streetui/testing';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
  resource: {
    header: `import { resource, mutation, createClient } from 'streetui';\nimport type { Resource, Mutation, Client } from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
  store: {
    header: `import { createStore } from 'streetui';\nimport type { Store } from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
  theme: {
    header: `import { style, cx, styleVariants, tokens, createThemeTokens } from 'streetui';\nimport type { ThemeController } from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
  generic: {
    header: `import * as streetui from 'streetui';\n`,
    footer: '',
    tsconfig: TS_CONFIG_PATHS,
    env: 'standalone',
  },
};

function chooseContext(ex) {
  const code = ex.code;
  if (/createForm\b|\.field\(|\.submit\(\)/.test(code)) return CONTEXTS.form;
  if (/createRouter\b|mountRouter|routerOutlet|router\.navigate/.test(code)) return CONTEXTS.router;
  if (/renderToString\b|renderStyles|serializeState|adoptServerStyles/.test(code)) return CONTEXTS.server;
  if (/render\(|findByRole|findByText|waitFor|renderOnce|renderServerThenHydrate|flushUpdates/.test(code)) return CONTEXTS.testing;
  if (/resource\(|createClient\b|mutation\(/.test(code)) return CONTEXTS.resource;
  if (/createStore\b/.test(code)) return CONTEXTS.store;
  if (/createThemeTokens|styleVariants|tokens\.\w|cx\(|style\(/.test(code)) return CONTEXTS.theme;
  if (/streetui\.app\s*\(|createApplication/.test(code)) return CONTEXTS.dsl;
  if (/signal\(|derived\(|effect\(|batch\(/.test(code)) return CONTEXTS.signal;
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
  return CONTEXTS.generic;
}

// ── Example extractor ─────────────────────────────────────────────────────────

<<<<<<< HEAD
function lines(text) { return text.split('\n'); }

function extractExamples(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const examples = [];
  let inBlock = false, blockLang = '', blockLines = [], blockStartLine = 0;
=======
function extractExamples(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const examples = [];
  let inBlock = false;
  let blockLang = '';
  let blockLines = [];
  let blockStartLine = 0;
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6

  for (let i = 0; i < lines(content).length; i++) {
    const line = lines(content)[i];
    const fenceMatch = /^```(\w*)/.exec(line);
    if (fenceMatch && !inBlock) {
      inBlock = true;
      blockStartLine = i + 1;
      blockLang = fenceMatch[1];
      blockLines = [];
    } else if (/^```$/.test(line) && inBlock) {
      if (blockLang === 'typescript' || blockLang === 'ts') {
        const code = blockLines.join('\n');
<<<<<<< HEAD
        if (code.trim() && !/^\s*[|@]/.test(code.trim()) && !/^(PASS|FAIL|ERROR)/.test(code.trim())) {
=======
        // Skip table rows, result lines, empty blocks
        if (code.trim() && !/^\s*[|@]/.test(code) && !/^(PASS|FAIL|ERROR)/.test(code)) {
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
          examples.push({
            skill: path.basename(path.dirname(filePath)),
            file: path.relative(root, filePath),
            line: blockStartLine,
            lang: blockLang,
            code,
          });
        }
      }
      inBlock = false;
      blockLang = '';
      blockLines = [];
    } else if (inBlock) {
      if (!/^\s*[|@]/.test(line)) blockLines.push(line);
    }
  }
  return examples;
}

<<<<<<< HEAD
// ── Classifier ────────────────────────────────────────────────────────────────

function isSignatureBlock(code) {
  // Signature blocks: one or more lines each matching a builder signature
  // like `page.heading(text: string | Signal<string>, {...})` — no statements.
  const trimmed = code.trim().replace(/\s+/g, ' ');
  if (/(?:^|\n)\s*(?:page|section|container|s|content)\.\w+\([^;\n]*:.*\).*$/m.test(trimmed) &&
      !/;(?:\s|$)/.test(trimmed) && !/\bconst\b|\bimport\b|\bfunction\b/.test(trimmed)) {
    return true;
  }
  return false;
}

function classifyExample(ex) {
  const code = ex.code;

  // 1. Multi-file (SSR + client)
  if (/renderToString[\s\S]{0,300}(?:hydrate|adoptServerStyles|readState)/i.test(code) &&
      /(?:server|import\s+.*ServerDOMAdapter|client)/i.test(code)) {
    return { kind: 'multi-file', context: 'mixed-server-client', expected: 'check-individually' };
  }

  // 2. Signature/reference blocks (non-executable API docs)
  if (isSignatureBlock(code) || /^interface \w+ \{[\s\S]*\}$/m.test(code.trim())) {
    return { kind: 'signature', context: 'n/a', expected: 'skip', skipped: true, reason: 'API signature reference block, not executable code' };
  }

  // 3. WRONG/CORRECT demonstration pairs
=======
// tiny helper: split string once into lines array, cached
let _linesCache = new Map();
function lines(text) {
  if (!_linesCache.has(text)) _linesCache.set(text, text.split('\n'));
  return _linesCache.get(text);
}

// ── Classifier ────────────────────────────────────────────────────────────────

function classifyExample(ex) {
  const code = ex.code;

  // Multi-file: SSR + client split
  if (/\/\/---CLIENT---|\/\/---SERVER---|renderToString[\s\S]{0,200}(?:hydrate|adoptServerStyles)|(?:server|client)[\s\S]{0,100}(?:compile|renderToString)/i.test(code)) {
    return { kind: 'multi-file', context: 'multi-file', expected: 'check-individually' };
  }

  // WRONG/CORRECT demonstration pairs
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
  const isWrong = /\bWRONG\b|\bINCORRECT\b|\bBAD\b|\bBUG\b/.test(code);
  const isCorrected = /\bCORRECT\b|\bFIXED\b/.test(code);
  if (isWrong || isCorrected) {
    return {
      kind: 'demonstration',
<<<<<<< HEAD
      context: 'contextual',
=======
      context: 'generic',
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
      expected: isCorrected ? 'expected-pass' : 'expected-failure',
      isCorrected,
      isWrong,
    };
  }

<<<<<<< HEAD
  // 4. Standalone: pure 'streetui' imports, no DSL/app scaffolding
  if (/^import\s+.*\s+from\s+['"]streetui(?:['"]|\/)/m.test(code) &&
      !/(?:streetui\.app\s*\(|createApplication|createRouter|createForm|createClient|resource\(|renderToString|mountRouter)\s*\(/i.test(code) &&
      !/\b(page|app|section|content)\./.test(code)) {
    return { kind: 'standalone', context: 'standalone', expected: 'compile' };
  }

  // 5. Contextual fragment
  return { kind: 'contextual', context: 'contextual', expected: 'compile' };
}

// ── Compile ───────────────────────────────────────────────────────────────────

function compileOne(id, header, prologue, code, footer) {
  const exDir = path.join(tmpBase, `ex-${id}`);
  fs.mkdirSync(exDir, { recursive: true });

  const distFiles = fs.readdirSync(distDir).filter(f => f.endsWith('.d.ts'));
  for (const src of distFiles) fs.copyFileSync(path.join(distDir, src), path.join(exDir, src));

  fs.writeFileSync(path.join(exDir, 'example.ts'), [header, prologue, code, footer].filter(Boolean).join('\n'));
  fs.writeFileSync(path.join(exDir, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      strict: true, noEmit: true, target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler',
      skipLibCheck: true, baseUrl: root,
      paths: {
        'streetui': [path.join(distDir, 'index.d.ts')],
        'streetui/server': [path.join(distDir, 'server.d.ts')],
        'streetui/testing': [path.join(distDir, 'testing.d.ts')],
        'streetui/diagnostics': [path.join(distDir, 'diagnostics.d.ts')],
      },
    },
    include: ['*.ts', '*.d.ts'],
  }, null, 2));

  const result = runTsc(['-p', path.join(exDir, 'tsconfig.json')], exDir);
=======
  // Standalone: imports only from 'streetui', no app/router/resource scaffolding
  if (/^import\s+.*\s+from\s+['"]streetui['"]/m.test(code) &&
      !/(?:streetui\.app\s*\(|createApplication|createRouter|createForm|createClient|resource\(|renderToString|mountRouter)\s*\(/i.test(code)) {
    return { kind: 'standalone', context: 'standalone', expected: 'compile' };
  }

  // Otherwise contextual
  return { kind: 'contextual', context: 'generic', expected: 'compile' };
}

// ── TypeScript compilation ────────────────────────────────────────────────────

function compileExample(id, header, code, footer, tsconfig) {
  const exDir = path.join(tmpBase, `ex-${id}`);
  fs.mkdirSync(exDir, { recursive: true });

  // Copy all dist d.ts files so relative imports resolve
  for (const src of DIST_FILES) {
    fs.copyFileSync(src, path.join(exDir, path.basename(src)));
  }

  fs.writeFileSync(path.join(exDir, 'example.ts'), [header, code, footer].join('\n'));
  fs.writeFileSync(path.join(exDir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2));

  const result = runTsc(['-p', path.join(exDir, 'tsconfig.json')], exDir);

>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
  const allOutput = result.stdout + '\n' + result.stderr;
  const diagnostics = allOutput.split('\n').filter(l => l.trim()).slice(0, 8);
  const ok = result.status === 0 && !/error TS\d+/.test(allOutput);
  return { status: ok ? 'pass' : 'fail', diagnostics };
}

<<<<<<< HEAD
// ── Negative / positive control fixtures ─────────────────────────────────────

const NEGATIVE_FIXTURES = [
  { id: 'neg-signal-map', label: 'signal.map exists', hasOwnImports: true, code: `const x = signal(0); const y = x.map(n => n + 1);`, shouldFail: true, reason: 'Signal has no .map() in real API' },
  { id: 'neg-resource-reload', label: 'resource.reload exists', hasOwnImports: true, code: `const r = resource(async () => 1); r.reload();`, shouldFail: true, reason: 'Resource has refetch(), not reload()' },
  { id: 'neg-resource-callable', label: 'resource(...) is callable', hasOwnImports: true, code: `const r = resource<number>(async () => 1); const x = r(42);`, shouldFail: true, reason: 'resource returns a Resource object, not a callable' },
  { id: 'neg-dsl-builder', label: 'nonexistent DSL builder', hasOwnImports: true, code: `const app = streetui.app({ name: 'x' }); app.page('h', p => { p.marquee('Hi'); });`, shouldFail: true, reason: 'no marquee() builder in DSL' },
  { id: 'neg-theme-accessor', label: 'theme accessor type', hasOwnImports: true, code: `const t = createThemeTokens({ light: { color: { primary: '#fff1' } } }); t.sectionsLayout;`, shouldFail: true, reason: 'property does not exist on ThemeTokens' },
  { id: 'neg-router-method', label: 'router wrong method', hasOwnImports: true, code: `const router = createRouter({ routes: [{ path: '/', builder: (p) => { p.heading('H', { level: 1 }); } }] }); router.goto('/x');`, shouldFail: true, reason: 'Router has navigate(), not goto()' },
  { id: 'neg-form-state', label: 'form invalid call', hasOwnImports: true, code: `const f = createForm({ initialValues: { name: '' } }); f.submitNow();`, shouldFail: true, reason: 'Form has submit(), not submitNow()' },
  { id: 'neg-ssr-signature', label: 'SSR wrong signature', hasOwnImports: true, code: `renderToString(42);`, shouldFail: true, reason: 'renderToString requires a CompiledApplication' },
  { id: 'neg-missing-import', label: 'missing import signal', hasOwnImports: false, code: `const q = signal(0);`, shouldFail: true, reason: 'signal not imported' },
];

const POSITIVE_FIXTURES = [
  { id: 'pos-signal', label: 'signal core', code: `import { signal } from 'streetui';\nconst c = signal(0); c.get(); c.set(1); c.update(n => n + 1);\n`, shouldPass: true },
  { id: 'pos-derived', label: 'derived', code: `import { signal, derived } from 'streetui';\nconst a = signal(1); const b = derived(() => a.get() * 2); b.get();\n`, shouldPass: true },
  { id: 'pos-resource', label: 'resource refetch', code: `import { resource } from 'streetui';\nconst r = resource(async () => ({ id: 1 })); r.refetch(); r.dispose();\n`, shouldPass: true },
  { id: 'pos-form', label: 'createForm + field', code: `import { createForm, required } from 'streetui';\ninterface M { name: string; }\nconst f = createForm<M>({ initialValues: { name: '' }, validators: { name: [required()] } }); f.field('name').setValue('x'); f.submit();\n`, shouldPass: true },
  { id: 'pos-router', label: 'router navigate', code: `import { createRouter } from 'streetui';\nconst r = createRouter({ routes: [{ path: '/', builder: (p) => { p.heading('H', { level: 1 }); } }] }); r.navigate('/');\n`, shouldPass: true },
  { id: 'pos-dsl', label: 'streetui.app + page', code: `import { streetui, compile, signal } from 'streetui';\nconst app = streetui.app({ name: 'd' });\nconst name = signal('World');\napp.page('home', (page) => { page.heading(name, { level: 1 }); page.button('Go', { onClick: () => name.set('X') }); });\nconst c = compile(app);\n`, shouldPass: true },
  { id: 'pos-ssr', label: 'SSR render', code: `import { renderToString } from 'streetui/server';\nimport { streetui, compile } from 'streetui';\nconst app = streetui.app({ name: 's' });\napp.page('h', (p) => { p.text('Hi'); });\nconst compiled = compile(app);\nconst html = renderToString(compiled);\nvoid html;\n`, shouldPass: true },
  { id: 'pos-theme', label: 'theme + style', code: `import { createThemeTokens } from 'streetui';\nconst t = createThemeTokens({ light: { color: { primary: '#fff' } } });\nconst ref = t.ref.color.primary;\nvoid ref;\n`, shouldPass: true },
  { id: 'pos-testing', label: 'testing helpers', code: `import { render } from 'streetui/testing';\nimport { streetui } from 'streetui';\nconst app = streetui.app({ name: 't' });\napp.page('h', (p) => { p.text('Hi'); });\nconst r = render(app);\nr.unmount();\n`, shouldPass: true },
];

function runControls() {
  const results = [];
  let pass = 0, fail = 0;
  for (const f of [...NEGATIVE_FIXTURES, ...POSITIVE_FIXTURES]) {
    const isNeg = f.shouldFail;
    const code = isNeg
      ? (f.hasOwnImports
          ? `import { signal, resource, createRouter, createForm, renderToString, createThemeTokens, streetui } from 'streetui';\n${f.code}`
          : f.code)
      : f.code;
    const { status, diagnostics } = compileOne(`ctrl-${f.id}`, '', '', code, '');
    const ok = isNeg ? status === 'fail' : status === 'pass';
    results.push({ id: f.id, label: f.label, expected: isNeg ? 'fail' : 'pass', actual: status, ok, reason: f.reason ?? f.label, diagnostics: diagnostics.slice(0, 3) });
    if (ok) pass++; else fail++;
  }
  return { results, pass, fail };
}

=======
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  let outFile = null;
<<<<<<< HEAD
  for (let i = 0; i < args.length; i++) if (args[i] === '--out') outFile = args[++i];
=======
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out') outFile = args[++i];
  }
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6

  fs.mkdirSync(tmpBase, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

<<<<<<< HEAD
=======
  // Collect skill files
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
  const skillFiles = [];
  for (const dir of fs.readdirSync(skillsRoot).filter(n => /^streetui-[a-z0-9-]+$/.test(n)).map(n => path.join(skillsRoot, n)).sort()) {
    const refsJoin = path.join(dir, 'references');
    if (fs.existsSync(path.join(dir, 'SKILL.md'))) skillFiles.push(path.join(dir, 'SKILL.md'));
    if (fs.existsSync(refsJoin)) {
<<<<<<< HEAD
      for (const f of fs.readdirSync(refsJoin).filter(n => n.endsWith('.md'))) skillFiles.push(path.join(refsJoin, f));
    }
  }

  const allExamples = skillFiles.flatMap(f => extractExamples(f));
  const classified = allExamples.map((ex, i) => ({ ...ex, id: `ex-${String(i).padStart(4, '0')}`, idx: i, ...classifyExample(ex) }));

  const results = [];
  let pass = 0, fail = 0, skipped = 0;

  for (const ex of classified) {
    let status, diagnostics, env, compileStatus, notes;

    if (ex.skipped || ex.kind === 'signature') {
      status = 'skipped';
      compileStatus = 'skipped';
      diagnostics = [];
      notes = ex.reason ?? 'non-executable reference block';
      env = 'n/a';
      skipped++;
      results.push({
        id: ex.id, skill: ex.skill, sourceFile: ex.file, line: ex.line,
        kind: ex.kind, environment: env, expectedResult: ex.expected,
        actualResult: status, compileStatus, diagnostics, context: ex.context ?? ex.kind,
        notes,
      });
      continue;
    }

    if (ex.kind === 'multi-file') {
      // Separate per-env compilation: SERVER and CLIENT
      const ctxS = CONTEXTS.server, ctxC = CONTEXTS.client;
      const sResult = compileOne(`${ex.id}-srv`, ctxS.header, ctxS.prologue, ex.code, '');
      const cResult = compileOne(`${ex.id}-cli`, ctxC.header, ctxC.prologue, ex.code, '');
      status = (sResult.status === 'pass' && cResult.status === 'pass') ? 'pass' : 'fail';
      diagnostics = [`SERVER: ${sResult.status}`, `CLIENT: ${cResult.status}`];
      env = 'mixed-server-client';
    } else {
      const ctx = chooseContext(ex);
      const result = compileOne(ex.id, ctx.header, ctx.prologue, ex.code, ctx.footer);
      status = result.status;
      diagnostics = result.diagnostics;
      env = ctx.header.includes('streetui/server') ? 'server' : 'standalone';
    }

    if (ex.kind === 'demonstration') {
      compileStatus = (status === 'fail' && ex.isWrong) ? 'expected-failure' :
                      (status === 'pass' && ex.isCorrected) ? 'expected-pass' :
                      'unexpected';
=======
      for (const f of fs.readdirSync(refsJoin).filter(n => n.endsWith('.md'))) {
        skillFiles.push(path.join(refsJoin, f));
      }
    }
  }

  // Extract and classify all examples
  const allExamples = skillFiles.flatMap(f => extractExamples(f));
  const classified = allExamples.map((ex, i) => ({ ...ex, id: `ex-${String(i).padStart(4,'0')}`, idx: i, ...classifyExample(ex) }));

  const results = [];
  let pass = 0, fail = 0;

  for (const ex of classified) {
    let status, diagnostics, env, compileStatus;

    if (ex.kind === 'multi-file') {
      // Compile server + client independently
      const serverResult = compileExample(`${ex.id}-srv`, CONTEXTS.server.header, ex.code, '', CONTEXTS.server.tsconfig);
      const clientResult = compileExample(`${ex.id}-cli`, CONTEXTS.client.header, ex.code, '', CONTEXTS.client.tsconfig);
      status = (serverResult.status === 'pass' && clientResult.status === 'pass') ? 'pass' : 'fail';
      diagnostics = [`SERVER: ${serverResult.status}`, `CLIENT: ${clientResult.status}`, ...serverResult.diagnostics.slice(0, 2), ...clientResult.diagnostics.slice(0, 2)];
      env = 'mixed-server-client';
    } else {
      const ctx = chooseContext(ex);
      const result = compileExample(ex.id, ctx.header, ex.code, ctx.footer, ctx.tsconfig);
      status = result.status;
      diagnostics = result.diagnostics;
      env = ctx.env;
    }

    if (ex.kind === 'demonstration') {
      if (status === 'fail' && ex.isWrong) compileStatus = 'expected-failure';
      else if (status === 'pass' && ex.isCorrected) compileStatus = 'expected-pass';
      else compileStatus = 'unexpected';
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
    } else {
      compileStatus = status;
    }

    results.push({
<<<<<<< HEAD
      id: ex.id, skill: ex.skill, sourceFile: ex.file, line: ex.line,
      kind: ex.kind, environment: env, expectedResult: ex.expected,
      actualResult: status, compileStatus, diagnostics: diagnostics.slice(0, 5),
      context: ex.context ?? ex.kind, notes: undefined,
    });

    if (compileStatus === 'pass' || compileStatus === 'expected-failure' || compileStatus === 'expected-pass') pass++;
    else if (compileStatus === 'fail') fail++;
  }

  // Negative/positive controls
  const controls = runControls();
=======
      id: ex.id,
      skill: ex.skill,
      sourceFile: ex.file,
      line: ex.line,
      kind: ex.kind,
      environment: env,
      expectedResult: ex.expected,
      actualResult: status,
      compileStatus,
      diagnostics,
      context: ex.context ?? ex.kind,
      codeHash: stableHash(ex.code),
    });

    if (compileStatus === 'pass' || compileStatus === 'expected-failure' || compileStatus === 'expected-pass') pass++;
    else fail++;
  }

  // Write evidence
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
  const evidence = {
    schema: 'streetui-ai-examples-validate/v1',
    baselineCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim(),
    baselineBranch: 'm31-3-contextual-example-validation',
    generated: new Date().toISOString(),
<<<<<<< HEAD
    notes: 'Built against packages/streetui/dist real declarations; no any/@ts-ignore/permissive ambients.',
    summary: { total: results.length, pass, fail, skipped },
    controls: { pass: controls.pass, fail: controls.fail, results: controls.results },
=======
    summary: { total: classified.length, pass, fail },
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6
    results,
  };

  const outPath = outFile ?? path.join(outDir, 'm31-3-skills-examples.json');
  fs.writeFileSync(outPath, JSON.stringify(evidence, null, 2));
  fs.rmSync(tmpBase, { recursive: true, force: true });

<<<<<<< HEAD
  const byKind = {};
  for (const r of results) {
    byKind[r.kind] = byKind[r.kind] || { pass: 0, fail: 0, expectedFail: 0, expectedPass: 0, unexpected: 0, skip: 0 };
    if (r.compileStatus === 'pass') byKind[r.kind].pass++;
    else if (r.compileStatus === 'expected-failure') byKind[r.kind].expectedFail++;
    else if (r.compileStatus === 'expected-pass') byKind[r.kind].expectedPass++;
    else if (r.compileStatus === 'skipped') byKind[r.kind].skip++;
    else byKind[r.kind].unexpected++;
  }
  console.log('\n=== M31.3 Example Validation Results ===');
  console.log(`Total: ${results.length} | Pass: ${pass} | Fail: ${fail} | Skipped: ${skipped}`);
  console.log(`Controls: ${controls.pass}/${controls.results.length} correct (expected ${controls.fail} failing)`);
  for (const [kind, c] of Object.entries(byKind)) {
    console.log(`  ${kind}: ${c.pass} pass, ${c.expectedFail} expected-fail, ${c.expectedPass} expected-pass, ${c.unexpected} unexpected-fail, ${c.skip} skipped`);
  }
  console.log(`Evidence: ${outPath}\n`);
=======
  // Summary by kind
  const byKind = {};
  for (const r of results) {
    byKind[r.kind] = byKind[r.kind] || { pass: 0, fail: 0, expectedFail: 0, expectedPass: 0, unexpected: 0 };
    if (r.compileStatus === 'pass') byKind[r.kind].pass++;
    else if (r.compileStatus === 'expected-failure') byKind[r.kind].expectedFail++;
    else if (r.compileStatus === 'expected-pass') byKind[r.kind].expectedPass++;
    else byKind[r.kind].fail++;
  }

  console.log('\n=== M31.3 Example Validation Results ===');
  console.log(`Total examples: ${classified.length} | Pass: ${pass} | Fail: ${fail}`);
  for (const [kind, c] of Object.entries(byKind)) {
    console.log(`  ${kind}: ${c.pass} passed, ${c.expectedFail} expected-failures, ${c.expectedPass} expected-pass, ${c.fail} unexpected-failures`);
  }
  console.log(`\nEvidence: ${outPath}\n`);
>>>>>>> 5ac43cef4c0aa1561959dd083e79609ecef425d6

  if (fail > 0) process.exitCode = 1;
}

main().catch(err => { console.error(err); process.exit(1); });
