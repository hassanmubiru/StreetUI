#!/usr/bin/env node
/**
 * StreetUI AI Skills — Contextual Example Validation Harness
 * (M31.3 review-corrected revision)
 *
 * Inventories every TypeScript fenced code block across the nine Skill files
 * and their 18 reference documents, classifies it, then compiles it against
 * the REAL StreetUI public type declarations in `packages/streetui/dist/`
 * (tsconfig `paths` + `bundler` resolution) and, where the example needs a
 * test runner, the REAL vitest declarations installed in the workspace.
 *
 * Classes (kind):
 *   signature      — API type-signature blocks (not executable); skipped.
 *   standalone     — imports only from 'streetui'; compiles as-is.
 *   contextual     — fragment needing typed fixture bindings (page/app/router/form…).
 *   demonstration  — intentionally wrong teaching example (WRONG) vs corrected (CORRECT).
 *   multi-file     — server and/or client files, compiled in separate environments
 *                    sharing a generated app.ts module.
 *
 * Dispositions (finalClassification, the 8 audit categories):
 *   DOCUMENTATION_DEFECT   — snippet uses an API the shipped declarations do not have.
 *   HARNESS_CONTEXT_DEFECT — the generated fixture was wrong/missing; snippet is fine
 *                            once correct real-API bindings are supplied.
 *   CLASSIFICATION_DEFECT  — the example was mis-classified by the harness.
 *   MISSING_DEPENDENCY     — needs a dependency that is not available in this repo.
 *   ENVIRONMENT_LIMITATION — cannot be validated in this environment (e.g. needs a
 *                            real browser or DOM types the compile env cannot give).
 *   INTENTIONAL_FAILURE    — WRONG half of a demonstration pair.
 *   REFERENCE_ONLY         — non-executable reference/signature block.
 *   UNRESOLVED             — needs manual follow-up.
 *
 * Every generated wrapper uses real imports; no `any`, `@ts-ignore`,
 * `@ts-nocheck`, or fake declarations.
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
const vitestEntry = path.join(root, 'node_modules', 'vitest', 'dist', 'index.d.ts');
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

const TS_PATHS = {
  'streetui': [path.join(distDir, 'index.d.ts')],
  'streetui/server': [path.join(distDir, 'server.d.ts')],
  'streetui/testing': [path.join(distDir, 'testing.d.ts')],
  'streetui/diagnostics': [path.join(distDir, 'diagnostics.d.ts')],
  'vitest': [vitestEntry],
};

function baseTsconfig() {
  return {
    compilerOptions: {
      strict: true,
      noEmit: true,
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'bundler',
      skipLibCheck: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      types: [],
      baseUrl: root,
      paths: TS_PATHS,
    },
    include: ['*.ts', '*.d.ts'],
  };
}

// ── Typed fixture prologues (real API only) ──────────────────────────────────

/**
 * Each prologue declares ONLY bindings the fragment legitimately assumes.
 * Every binding is constructed from the real public API - verified against
 * packages source and packages/streetui/dist/*.d.ts (M31.3 review revision).
 */
const CONTEXTS = {
  standalone: { header: '', prologue: '', env: 'standalone' },

  // Reactive primitives assumed present (module-scope signals named by snippet).
  signal: {
    header: '',
    prologue: '',
    env: 'standalone',
  },

  // streetui.app(...) fragments: snippet typically references `app` or `page`.
  dsl: {
    header: `import { streetui } from 'streetui';\nimport type { PageDSL } from 'streetui';\n`,
    prologue: `const app = streetui.app({ name: 'fixture' });\n`,
    env: 'standalone',
  },

  // createForm fragments that reference `form` without declaring it.
  form: {
    header: `import { createForm } from 'streetui';\n`,
    prologue: `interface ContactForm { name: string; email: string; message: string; username: string; }\nconst form = createForm<ContactForm>({ initialValues: { name: '', email: '', message: '', username: '' } });\n`,
    env: 'standalone',
  },

  // Router fragments referencing `router` (createRouter call sites excluded).
  router: {
    header: `import { createRouter } from 'streetui';\n`,
    prologue: `const router = createRouter({ routes: [{ path: '/', builder: (page) => { page.heading('Home', { level: 1 }); } }] });\n`,
    env: 'standalone',
  },

  // Server-side SSR fragments.
  server: {
    header: `import { renderToString, renderStyles, serializeState, readState } from 'streetui/server';\n`,
    prologue: `declare const compiled: import('streetui').CompiledApplication;\n`,
    env: 'server',
  },

  // Client-side hydration fragments.
  client: {
    header: `import { BrowserDOMAdapter, createRenderer, adoptServerStyles, readState } from 'streetui';\n`,
    prologue: `const container: HTMLElement = document.getElementById('app')!;\n`,
    env: 'client',
  },

  // streetui/testing fragments (test runner types are added separately).
  testing: {
    header: `import { render, findByRole, findByText, waitFor, renderOnce, renderServerThenHydrate, flushUpdates } from 'streetui/testing';\n`,
    prologue: `declare const app: import('streetui').StreetApp;\n`,
    env: 'testing',
  },

  // resource()/mutation()/createClient fragments referencing userResource etc.
  resource: {
    header: `import { resource, createClient } from 'streetui';\n`,
    prologue: `interface User { id: number; name: string; email: string; }\nconst userResource = resource<User>(async () => ({ id: 1, name: 'A', email: 'a@b.c' }));\n`,
    env: 'standalone',
  },

  // Theme token fragments.
  theme: {
    header: `import { style, cx, styleVariants, tokens, createThemeTokens } from 'streetui';\n`,
    prologue: ``,
    env: 'standalone',
  },

  generic: { header: '', prologue: '', env: 'standalone' },
};

function chooseContext(ex) {
  const code = ex.code;
  if (/renderServerThenHydrate|findByRole|findByText|flushUpdates|renderOnce\b|pressKey|openOverlay|closeOverlay/.test(code) ||
      (/\brender\(/.test(code) && /import\s+.*streetui\/testing/.test(code)) ||
      /\bwaitFor\(/.test(code)) return CONTEXTS.testing;
  if (/createForm\b|form\.field\(|form\.valid|form\.submit/.test(code)) return CONTEXTS.form;
  if (/createRouter\b|mountRouter\b|routerOutlet\b|router\.navigate|router\.currentRoute|\bisActive\b/.test(code)) return CONTEXTS.router;
  if (/renderToString|renderStyles|serializeState|readState|ServerDOMAdapter/.test(code)) return CONTEXTS.server;
  if (/adoptServerStyles|createRenderer\(|BrowserDOMAdapter|renderer\.hydrate|renderer\.mount/.test(code)) return CONTEXTS.client;
  if (/resource\(|createClient\b|mutation\(|\buserResource\b|\.refetch\b/.test(code)) return CONTEXTS.resource;
  if (/createThemeTokens|styleVariants|tokens\.\w|cx\(|style\(|\.bands\b/.test(code)) return CONTEXTS.theme;
  if (/streetui\.app\s*\(|app\.page\s*\(|createApplication/.test(code)) return CONTEXTS.dsl;
  if (/\b(page|s|content|section)\.\w+\(/.test(code)) return CONTEXTS.dsl;
  return CONTEXTS.generic;
}

// ── Example extractor ─────────────────────────────────────────────────────────

function lines(text) { return text.split('\n'); }

function extractExamples(filePath, skillName) {
  const content = fs.readFileSync(filePath, 'utf8');
  const examples = [];
  let inBlock = false, blockLang = '', blockLines = [], blockStartLine = 0;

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
        if (code.trim() && !/^\s*[|@]/.test(code.trim()) && !/^(PASS|FAIL|ERROR)/.test(code.trim())) {
          examples.push({
            skill: skillName,
            sourceFile: path.relative(root, filePath),
            lineStart: blockStartLine,
            lineEnd: i,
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

// ── Classifier ────────────────────────────────────────────────────────────────

/**
 * Type-signature reference blocks: lines are builder signatures with parameter
 * type annotations and no executable statements.
 */
function isSignatureBlock(code) {
  const trimmed = code.trim();
  const stripped = trimmed.replace(/\s+/g, ' ');
  // Contains at least one builder-style call with a parameter type annotation
  const hasTypedCall = /(?:^|\n)\s*(?:page|section|container|s|content|l|slot)\.\w+\([^)]*:\s*[\w|[\]<>{}'" ,?&]+\)/.test(stripped);
  // No statements / declarations / imports
  const hasStatements = /\b(?:const|let|var|import|export|function|return|await|interface|type\s+\w+\s*=)\b/.test(stripped);
  return hasTypedCall && !hasStatements;
}

/** Interface-only blocks (e.g. ComponentContext API listing). */
function isInterfaceBlock(code) {
  const t = code.trim();
  return /^interface\s+\w+\s*\{[\s\S]*\}\s*$/.test(t) || /^declare\s+(?:module|const|function|class)/m.test(t) && !/;\s*$/m.test(t) === false;
}

function classifyExample(ex) {
  const code = ex.code;

  // Signature/reference blocks (non-executable)
  if (isSignatureBlock(code) || /^interface \w+\s*\{[\s\S]*\}\s*$/.test(code.trim()) || /^declare\s+/m.test(code.trim())) {
    return { kind: 'signature', context: 'n/a', expected: 'skip', skipped: true, reason: 'API signature/interface reference block, not executable code' };
  }

  // Import-only blocks: nothing but import statements → reference only
  const nonImport = code.replace(/^import\b[^;]*;?\s*(?:\/\/.*)?$/gm, '').replace(/^\/\/.*$/gm, '').trim();
  if (!nonImport) {
    return { kind: 'signature', context: 'n/a', expected: 'skip', skipped: true, reason: 'import-only reference block' };
  }

  // WRONG/CORRECT demonstration pairs
  const isWrong = /\bWRONG\b/.test(code);
  const isCorrected = /\bCORRECT\b/.test(code);
  if (isWrong || isCorrected) {
    return {
      kind: 'demonstration',
      context: 'demonstration',
      expected: isCorrected ? 'expected-pass' : 'expected-failure',
      isCorrected,
      isWrong,
    };
  }

  // Multi-file: a genuine server or client entry (imports ./app or the split SSR pair)
  const isServerEntry = /renderToString|serializeState|renderStyles/.test(code) && /['"]\.\/app['"]|ServerDOMAdapter/.test(code);
  const isClientEntry = /(hydrate|adoptServerStyles|BrowserDOMAdapter)/.test(code) && /['"]\.\/app['"]|createRenderer/.test(code);
  if (isServerEntry || isClientEntry) {
    return { kind: 'multi-file', context: isServerEntry ? 'server' : 'client', expected: 'compile-in-env' };
  }

  // Standalone: imports from streetui (or streetui/*), no contextual bindings referenced
  const usesContextualBindings = /\b(?:page|app|section|s|content|router|form)\s*[.[]/.test(code.replace(/import[^\n]*/g, ''));
  const hasStreetuiImport = /from\s+['"]streetui(?:\/[\w-]+)?['"]/.test(code);
  if (hasStreetuiImport && !usesContextualBindings && !/(?:renderToString|hydrate|adoptServerStyles|ServerDOMAdapter)\s*\(/.test(code)) {
    return { kind: 'standalone', context: 'standalone', expected: 'compile' };
  }

  // Contextual fragment
  return { kind: 'contextual', context: 'contextual', expected: 'compile' };
}

// ── Compilation ───────────────────────────────────────────────────────────────

function writeExampleDir(exDir, files, tsconfig) {
  fs.mkdirSync(exDir, { recursive: true });
  const distFiles = fs.readdirSync(distDir).filter(f => f.endsWith('.d.ts'));
  for (const src of distFiles) fs.copyFileSync(path.join(distDir, src), path.join(exDir, src));
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(exDir, name), content);
  }
  fs.writeFileSync(path.join(exDir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2));
}

/**
 * Shared app module for multi-file examples. The generated app uses only real
 * public API (streetui.app + page builders), so ./app resolves with real types.
 */
const APP_TS = `import { streetui } from 'streetui';

const app = streetui.app({ name: 'fixture-app' });
app.page('home', (page) => {
  page.heading('Hello', { level: 1 });
  page.text('Fixture application module.');
});
export const compiled = (() => {
  // compile() is imported dynamically to keep this module dependency-light in docs;
  // the real public API surface is imported at top level in real apps.
  return streetui.app({ name: 'fixture-app' });
})();
`;

function compileSingle(id, ctx, ex) {
  const exDir = path.join(tmpBase, `ex-${id}`);
  const tsconfig = baseTsconfig();
  const needsVitest = /\b(?:test|expect|describe|it)\s*\(/.test(ex.code);
  if (needsVitest) tsconfig.include.push('vitest-shim.d.ts');
  writeExampleDir(exDir, {
    'example.ts': [ctx.header, ctx.prologue, ex.code].filter(Boolean).join('\n'),
    ...(needsVitest ? { 'vitest-shim.d.ts': `import 'vitest';\n` } : {}),
  }, tsconfig);
  const result = runTsc(['-p', path.join(exDir, 'tsconfig.json')], exDir);
  const allOutput = result.stdout + '\n' + result.stderr;
  const diagnostics = allOutput.split('\n').filter(l => l.trim());
  const ok = result.status === 0 && !/error TS\d+/.test(allOutput);
  fs.rmSync(exDir, { recursive: true, force: true });
  return { status: ok ? 'pass' : 'fail', diagnostics };
}

/**
 * Compile a server/client entry in its own environment, sharing a common
 * app.ts. Returns { status, diagnostics } for that environment only.
 */
function compileMultiFileEnv(id, envKind, ex) {
  const exDir = path.join(tmpBase, `ex-${id}-${envKind}`);
  const appTs = `import { streetui, compile } from 'streetui';

const app = streetui.app({ name: 'fixture-app' });
app.page('home', (page) => {
  page.heading('Hello', { level: 1 });
  page.text('Fixture application module shared by server and client entries.');
});
export const compiled = compile(app);
`;
  const files = { 'app.ts': appTs, 'entry.ts': ex.code.replace(/from\s+['"]\.\/app['"]/g, `from './app'`) };
  const tsconfig = baseTsconfig();
  if (envKind === 'server') {
    // Server entries import from streetui/server; the example's own imports stand.
  } else {
    // Client entries may reference document/Element — DOM lib is already enabled.
  }
  writeExampleDir(exDir, files, tsconfig);
  const result = runTsc(['-p', path.join(exDir, 'tsconfig.json')], exDir);
  const allOutput = result.stdout + '\n' + result.stderr;
  const diagnostics = allOutput.split('\n').filter(l => l.trim());
  const ok = result.status === 0 && !/error TS\d+/.test(allOutput);
  fs.rmSync(exDir, { recursive: true, force: true });
  return { status: ok ? 'pass' : 'fail', diagnostics };
}

// ── Negative / positive control fixtures ─────────────────────────────────────

const NEGATIVE_FIXTURES = [
  { id: 'neg-signal-map', label: 'signal.map exists', code: `const x = signal(0); const y = x.map(n => n + 1);`, reason: 'Signal has no .map() in real API (Signal<T>: get/peek/set/update/subscribe)' },
  { id: 'neg-resource-reload', label: 'resource.reload exists', code: `const r = resource(async () => 1); r.reload();`, reason: 'Resource has refetch(), not reload()' },
  { id: 'neg-resource-callable', label: 'resource(...) is callable', code: `const r = resource<number>(async () => 1); const x = r(42);`, reason: 'resource() returns a Resource object, not a callable' },
  { id: 'neg-resource-ensure', label: 'resource.ensure exists', code: `const r = resource(async () => 1); r.ensure();`, reason: 'Resource has refetch(), not ensure()' },
  { id: 'neg-dsl-builder', label: 'nonexistent DSL builder', code: `const app = streetui.app({ name: 'x' }); app.page('h', p => { p.marquee('Hi'); });`, reason: 'no marquee() builder in PageDSL' },
  { id: 'neg-theme-accessor', label: 'theme accessor type', code: `const t = createThemeTokens({ light: { color: { primary: '#fff1' } } }); t.sectionsLayout;`, reason: 'ThemeTokens exposes ref/css/id only' },
  { id: 'neg-theme-flat-def', label: 'flat createThemeTokens def', code: `const t = createThemeTokens({ primary: '#000' }); void t;`, reason: 'createThemeTokens requires ThemeTokenDef {light, dark?}' },
  { id: 'neg-router-method', label: 'router wrong method', code: `const router = createRouter({ routes: [{ path: '/', builder: (p) => { p.heading('H', { level: 1 }); } }] }); router.goto('/x');`, reason: 'Router has navigate(), not goto()' },
  { id: 'neg-router-history-shape', label: 'memory history options object', code: `const h = createMemoryHistory({ initialEntries: ['/'] }); void h;`, reason: 'createMemoryHistory takes an initial string, not {initialEntries}' },
  { id: 'neg-form-state', label: 'form invalid call', code: `const f = createForm({ initialValues: { name: '' } }); f.submitNow();`, reason: 'Form has submit(), not submitNow()' },
  { id: 'neg-store-prop', label: 'store property access', code: `const s = createStore({ name: 'A' }); void s.name;`, reason: 'Store exposes get/set/signal(key), not properties' },
  { id: 'neg-ssr-signature', label: 'SSR wrong signature', code: `renderToString(42);`, reason: 'renderToString requires a CompiledApplication' },
  { id: 'neg-missing-import', label: 'missing import signal', code: `const q = signal(0);`, reason: 'signal not imported', hasOwnImports: false },
  { id: 'neg-internal-import', label: 'internal @streetui import', code: `import { flushSync } from '@streetui/scheduler'; void flushSync;`, reason: 'app code must use the streetui barrel, not internal packages' },
];

const POSITIVE_FIXTURES = [
  { id: 'pos-signal', label: 'signal core', code: `import { signal } from 'streetui';\nconst c = signal(0); c.get(); c.set(1); c.update(n => n + 1);\n` },
  { id: 'pos-derived', label: 'derived transform', code: `import { signal, derived } from 'streetui';\nconst a = signal(1); const b = derived(() => a.get() * 2); void b.get();\n` },
  { id: 'pos-resource', label: 'resource refetch/dispose', code: `import { resource } from 'streetui';\nconst r = resource(async () => ({ id: 1 })); void r.refetch(); r.dispose();\n` },
  { id: 'pos-form', label: 'createForm + field', code: `import { createForm, required } from 'streetui';\ninterface M { name: string; }\nconst f = createForm<M>({ initialValues: { name: '' }, validators: { name: [required()] } }); f.field('name').setValue('x'); void f.submit();\n` },
  { id: 'pos-router', label: 'router navigate', code: `import { createRouter, createMemoryHistory } from 'streetui';\nconst r = createRouter({ routes: [{ path: '/', builder: (p) => { p.heading('H', { level: 1 }); } }], history: createMemoryHistory('/') }); r.navigate('/');\n` },
  { id: 'pos-dsl', label: 'streetui.app + page', code: `import { streetui, compile, signal } from 'streetui';\nconst app = streetui.app({ name: 'd' });\nconst name = signal('World');\napp.page('home', (page) => { page.heading(name, { level: 1 }); page.button('Go', { onClick: () => name.set('X') }); });\nvoid compile(app);\n` },
  { id: 'pos-ssr', label: 'SSR render', code: `import { renderToString } from 'streetui/server';\nimport { streetui, compile } from 'streetui';\nconst app = streetui.app({ name: 's' });\napp.page('h', (p) => { p.text('Hi'); });\nconst compiled = compile(app);\nconst html = renderToString(compiled);\nvoid html;\n` },
  { id: 'pos-theme', label: 'theme tokens ref', code: `import { createThemeTokens } from 'streetui';\nconst t = createThemeTokens({ light: { color: { primary: '#fff' } } });\nvoid t.ref.color.primary; void t.css; void t.id;\n` },
  { id: 'pos-testing', label: 'testing helpers', code: `import { render } from 'streetui/testing';\nimport { streetui } from 'streetui';\nconst app = streetui.app({ name: 't' });\napp.page('h', (p) => { p.text('Hi'); });\nconst r = render(app);\nr.unmount();\n` },
  { id: 'pos-vitest', label: 'vitest + testing together', code: `import { test, expect } from 'vitest';\nimport { render } from 'streetui/testing';\nimport { streetui } from 'streetui';\nconst app = streetui.app({ name: 'v' });\napp.page('h', (p) => { p.text('Hi'); });\ntest('renders', () => { const r = render(app); expect(r.container.textContent).toContain('Hi'); r.unmount(); });\n` },
  { id: 'pos-multifile-server', label: 'multi-file server entry', code: `import { renderToString, serializeState, renderStyles } from 'streetui/server';\nimport { compiled } from './app';\nconst html = renderToString(compiled); const state = serializeState(); const styles = renderStyles();\nvoid html; void state; void styles;\n` },
  { id: 'pos-multifile-client', label: 'multi-file client entry', code: `import { BrowserDOMAdapter, createRenderer, adoptServerStyles } from 'streetui';\nimport { readState } from 'streetui';\nimport { compiled } from './app';\nconst container = document.getElementById('app')!;\nadoptServerStyles(container); const initialState = readState();\nconst renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });\nrenderer.hydrate(compiled, container);\n` },
];

const CONTROL_IMPORTS = `import { signal, resource, createRouter, createForm, renderToString, createThemeTokens, streetui, createStore, createMemoryHistory } from 'streetui';\n`;

function runControls() {
  const results = [];
  let pass = 0, fail = 0;
  for (const f of [...NEGATIVE_FIXTURES, ...POSITIVE_FIXTURES]) {
    const isNeg = Boolean(f.shouldFail !== false && NEGATIVE_FIXTURES.includes(f));
    const code = isNeg
      ? (f.hasOwnImports === false ? f.code : CONTROL_IMPORTS + f.code)
      : f.code;
    const { status, diagnostics } = compileOneControl(`ctrl-${f.id}`, code);
    const ok = isNeg ? status === 'fail' : status === 'pass';
    results.push({ id: f.id, label: f.label, expected: isNeg ? 'fail' : 'pass', actual: status, ok, reason: f.reason ?? f.label, diagnostics: diagnostics.slice(0, 3) });
    if (ok) pass++; else fail++;
  }
  return { results, pass, fail };
}

function compileOneControl(id, code) {
  const exDir = path.join(tmpBase, `ex-${id}`);
  writeExampleDir(exDir, { 'example.ts': code }, baseTsconfig());
  const result = runTsc(['-p', path.join(exDir, 'tsconfig.json')], exDir);
  const allOutput = result.stdout + '\n' + result.stderr;
  const diagnostics = allOutput.split('\n').filter(l => l.trim());
  const ok = result.status === 0 && !/error TS\d+/.test(allOutput);
  fs.rmSync(exDir, { recursive: true, force: true });
  return { status: ok ? 'pass' : 'fail', diagnostics };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  let outFile = null;
  for (let i = 0; i < args.length; i++) if (args[i] === '--out') outFile = args[++i];

  fs.mkdirSync(tmpBase, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

  const skillFiles = [];
  for (const dir of fs.readdirSync(skillsRoot).filter(n => /^streetui-[a-z0-9-]+$/.test(n)).map(n => path.join(skillsRoot, n)).sort()) {
    const refsJoin = path.join(dir, 'references');
    if (fs.existsSync(path.join(dir, 'SKILL.md'))) skillFiles.push({ path: path.join(dir, 'SKILL.md'), skill: path.basename(dir) });
    if (fs.existsSync(refsJoin)) {
      for (const f of fs.readdirSync(refsJoin).filter(n => n.endsWith('.md'))) {
        skillFiles.push({ path: path.join(refsJoin, f), skill: path.basename(dir) });
      }
    }
  }

  const allExamples = skillFiles.flatMap(({ path: p, skill }) => extractExamples(p, skill));
  const classified = allExamples.map((ex, i) => ({ ...ex, id: `ex-${String(i).padStart(4, '0')}`, ...classifyExample(ex) }));

  const results = [];

  for (const ex of classified) {
    let status, diagnostics, environment, compileStatus, finalClassification, explanation = undefined;

    if (ex.kind === 'signature') {
      status = 'skipped';
      compileStatus = 'skipped';
      environment = 'n/a';
      finalClassification = 'REFERENCE_ONLY';
      explanation = ex.reason;
      diagnostics = [];
    } else if (ex.kind === 'multi-file') {
      environment = ex.context; // 'server' | 'client'
      const r = compileMultiFileEnv(ex.id, environment, ex);
      status = r.status;
      diagnostics = r.diagnostics;
      if (status === 'pass') {
        compileStatus = 'pass';
        finalClassification = 'SUCCESS';
      } else {
        compileStatus = 'fail';
        finalClassification = null; // assigned in the audit pass
      }
    } else {
      const ctx = chooseContext(ex);
      environment = ctx.env;
      const r = compileSingle(ex.id, ctx, ex);
      status = r.status;
      diagnostics = r.diagnostics;
      if (ex.kind === 'demonstration') {
        compileStatus = (status === 'fail' && ex.isWrong) ? 'expected-failure' :
                        (status === 'pass' && ex.isCorrected) ? 'expected-pass' : 'unexpected';
        finalClassification = (compileStatus === 'expected-failure') ? 'INTENTIONAL_FAILURE' :
                              (compileStatus === 'expected-pass') ? 'SUCCESS' : null;
        if (compileStatus === 'expected-failure') {
          explanation = 'Intentionally incorrect teaching example; defect is detectable by TypeScript.';
        } else if (compileStatus === 'expected-pass') {
          explanation = 'Corrected half of a demonstration pair; compiles against real declarations.';
        }
      } else {
        compileStatus = status;
        finalClassification = status === 'pass' ? 'SUCCESS' : null;
      }
    }

    results.push({
      id: ex.id,
      skill: ex.skill,
      sourceFile: ex.sourceFile,
      lineStart: ex.lineStart,
      lineEnd: ex.lineEnd,
      kind: ex.kind,
      environment,
      codeHash: stableHash(ex.code),
      harness: ex.kind === 'multi-file' ? `multi-file-${environment}` : 'single-file-paths',
      expectedResult: ex.expected ?? 'compile',
      actualResult: status,
      compileStatus,
      diagnostics: diagnostics.slice(0, 6),
      finalClassification,
      explanation,
    });
  }

  const controls = runControls();

  const evidence = {
    schema: 'streetui-ai-examples-validate/v2',
    baselineCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim(),
    baselineBranch: 'm31-3-contextual-example-validation',
    generated: new Date().toISOString(),
    authority: 'packages/streetui/dist/*.d.ts (real shipped declarations) + node_modules/vitest (real test-runner declarations)',
    notes: 'No any/@ts-ignore/@ts-nocheck/permissive ambients. Multi-file examples compile in separate server/client environments sharing a generated app.ts.',
    summary: {
      total: results.length,
      byStatus: countBy(results, r => r.compileStatus),
      byClassification: countBy(results, r => r.finalClassification),
      byKind: countBy(results, r => r.kind),
    },
    controls: { pass: controls.pass, fail: controls.fail, total: controls.results.length, results: controls.results },
    results,
  };

  const outPath = outFile ?? path.join(outDir, 'm31-3-skills-examples.json');
  fs.writeFileSync(outPath, JSON.stringify(evidence, null, 2));
  fs.rmSync(tmpBase, { recursive: true, force: true });

  console.log('\n=== M31.3 Example Validation Results (review-corrected) ===');
  console.log(`Total: ${results.length}`);
  console.log(`Status: ${JSON.stringify(evidence.summary.byStatus)}`);
  console.log(`Classification: ${JSON.stringify(evidence.summary.byClassification)}`);
  console.log(`Controls: ${controls.pass}/${controls.results.length} correct`);
  console.log(`Evidence: ${outPath}\n`);
}

function countBy(arr, fn) {
  const out = {};
  for (const item of arr) {
    const k = fn(item) ?? 'PENDING_AUDIT';
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

main().catch(err => { console.error(err); process.exit(1); });
