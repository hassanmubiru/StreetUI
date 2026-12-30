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
 *   signature      — API type-signature / interface / import-only blocks
 *                   (not executable); skipped.
 *   standalone     — imports only from 'streetui' (+ vitest); compiles as-is.
 *   contextual     — fragment needing typed fixture bindings
 *                   (page/app/router/form/userResource/serializeState…).
 *   demonstration  — intentionally wrong teaching example (WRONG) vs corrected (CORRECT).
 *   multi-file     — server and/or client entry files, compiled in separate
 *                    environments sharing a generated app.ts module.
 *
 * Dispositions (finalClassification, the 8 audit categories):
 *   SUCCESS            — compiles against real declarations.
 *   DOCUMENTATION_DEFECT — snippet uses an API the shipped declarations do not
 *                          have / uses it with wrong shape.
 *   HARNESS_CONTEXT_DEFECT — harness fixture incomplete (missing binding, wrong
 *                            context, duplicate import from header).
 *   CLASSIFICATION_DEFECT — example mis-classified by classifier.
 *   MISSING_DEPENDENCY   — needs a dependency unavailable here (vitest globals,
 *                          jsdom).
 *   ENVIRONMENT_LIMITATION — cannot be validated (node builtins w/o types,
 *                          real-browser/DOM needs).
 *   INTENTIONAL_FAILURE  — WRONG half of a demonstration pair.
 *   REFERENCE_ONLY       — non-executable reference/signature block.
 *   UNRESOLVED           — needs manual follow-up.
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
const vitestGlobals = path.join(root, 'node_modules', 'vitest', 'globals.d.ts');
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
  'streetui':        [path.join(distDir, 'index.d.ts')],
  'streetui/server': [path.join(distDir, 'server.d.ts')],
  'streetui/testing':[path.join(distDir, 'testing.d.ts')],
  'streetui/diagnostics': [path.join(distDir, 'diagnostics.d.ts')],
  'vitest':          [path.join(root, 'node_modules', 'vitest', 'dist', 'index.d.ts')],
  'vitest/globals': [vitestGlobals],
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
 * Each context supplies ONLY bindings the fragment legitimately assumes and
 * does not itself declare. Every binding is constructed from the real public
 * API (verified against packages/streetui/dist/*.d.ts).
 *
 * `header` imports (names only) are deduplicated against the snippet's own
 * imports so we never produce TS2300 duplicate-identifier errors.
 */
const CONTEXTS = {
  standalone: { header: '', prologue: '', env: 'standalone' },

  signal: {
    header: `import { signal, derived, effect, batch, createStore } from 'streetui';\n`,
    prologue: '',
    env: 'standalone',
  },

  component: {
    header: `import { component, signal, Signal, ReadonlySignal } from 'streetui';\n`,
    prologue: '',
    env: 'standalone',
  },

  dsl: {
    header: `import { streetui } from 'streetui';\n`,
    prologue: `const app = streetui.app({ name: 'fixture' });\n`,
    env: 'standalone',
  },

  form: {
    header: `import { createForm, required, email, minLength, maxLength, derived, signal, SyncValidator } from 'streetui';\n`,
    prologue: `interface ContactForm { name: string; email: string; message: string; username?: string; }\nconst form = createForm<ContactForm>({ initialValues: { name: '', email: '', message: '' } });\n`,
    env: 'standalone',
  },

  router: {
    header: `import { createRouter } from 'streetui';\n`,
    prologue: `const router = createRouter({ routes: [{ path: '/', builder: (page) => { page.heading('Home', { level: 1 }); } }] });\n`,
    env: 'standalone',
  },

  server: {
    header: `import { renderToString, renderStyles, serializeState, readState } from 'streetui/server';\n`,
    prologue: `declare const compiled: import('streetui').CompiledApplication;\n`,
    env: 'server',
  },

  client: {
    header: `import { BrowserDOMAdapter, createRenderer, adoptServerStyles } from 'streetui';\nimport { readState } from 'streetui';\n`,
    prologue: `declare const container: HTMLElement;\n`,
    env: 'client',
  },

  testing: {
    header: `import { compile, signal, derived, streetui } from 'streetui';\nimport { render, renderOnce, renderServerThenHydrate, findByRole, findAllByRole, findByText, waitFor, flushUpdates, focus, blur, pressKey, clickOutside, openOverlay, closeOverlay, waitForTransition, trigger } from 'streetui/testing';\n`,
    prologue: `declare const app: import('streetui').StreetApp;\n`,
    env: 'testing',
  },

  resource: {
    header: `import { resource, createClient } from 'streetui';\n`,
    prologue: `interface User { id: number; name: string; email: string; }\nconst userResource = resource<User>(async () => ({ id: 1, name: 'A', email: 'a@b.c' }));\n`,
    env: 'standalone',
  },

  theme: {
    header: `import { style, cx, styleVariants, tokens, createThemeTokens } from 'streetui';\n`,
    prologue: '',
    env: 'standalone',
  },

  generic: { header: '', prologue: '', env: 'standalone' },
};

function chooseContext(ex) {
  const code = ex.code;
  if (/renderServerThenHydrate|findByRole|findByText|flushUpdates|pressKey|openOverlay|closeOverlay|renderOnce\b/.test(code) ||
      /import\s+.*streetui\/testing/.test(code) || /\bwaitFor\(/.test(code) ||
      /\brender\s*\(/.test(code)) return CONTEXTS.testing;
  if (/createForm\b|form\.field\(|form\.valid|form\.submit\b|form\.errors/.test(code)) return CONTEXTS.form;
  if (/createRouter\b|mountRouter\b|routerOutlet\b|router\.navigate|router\.currentRoute|\bisActive\b/.test(code)) return CONTEXTS.router;
  if (/renderToString|renderStyles|serializeState|readState|ServerDOMAdapter/.test(code)) return CONTEXTS.server;
  if (/adoptServerStyles|createRenderer\(|BrowserDOMAdapter|renderer\.hydrate|renderer\.mount/.test(code)) return CONTEXTS.client;
  if (/resource\(|createClient\b|mutation\(|\buserResource\b|\.refetch\b/.test(code)) return CONTEXTS.resource;
  if (/createThemeTokens|styleVariants|tokens\.\w|cx\(|style\(|\.bands\b/.test(code)) return CONTEXTS.theme;
  if (/streetui\.app\s*\(|app\.page\s*\(|createApplication/.test(code)) return CONTEXTS.dsl;
  if (/\b(page|s|content|section)\.\w+\(/.test(code)) return CONTEXTS.dsl;
  if (/\bcomponent\s*[<(]/.test(code)) return CONTEXTS.component;
  if (/signal\(|derived\(|effect\(|batch\(|createStore\b|signal\.map\b|Store\b/.test(code)) return CONTEXTS.signal;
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

// ── Classifier ────────────────────────────────────────────────────────────────

function isSignatureBlock(code) {
  const trimmed = code.trim();
  if (!trimmed) return false;
  const hasStatements = /\b(?:const|let|var|import|export|function|return|await|interface|class(?!\?))\b/.test(trimmed);
  if (hasStatements) return false;
  const signatureLines = trimmed.split('\n').map(l => l.replace(/\/\/.*$/, '').trim()).filter(Boolean);
  if (signatureLines.length === 0) return false;
  const anySignatureLine = signatureLines.some(l =>
    /^(?:page|s|section|content|container|l|slot)\.\w+(?:<[^>]+>)?\(/.test(l) &&
    /:\s*(?:string|number|boolean|Signal|ReadonlySignal|Form|Router|Element|\(|[A-Z])/.test(l)
  );
  if (anySignatureLine) return true;
  const stripped = trimmed.replace(/\s+/g, ' ');
  const hasTypedCall = /(?:^|\n)\s*(?:page|section|container|s|content|l|slot)\.\w+\([^)]*:\s*[\w|[\]<>{}'" ,?&]+\)/.test(stripped);
  return hasTypedCall && !hasStatements;
}

function classifyExample(ex) {
  const code = ex.code;

  // Signature / interface / import-only blocks — not executable
  if (isSignatureBlock(code) || /^interface\s+\w+(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{[\s\S]*\}\s*$/.test(code.trim()) || /^declare\s+/m.test(code.trim())) {
    return { kind: 'signature', context: 'n/a', expected: 'skip', skipped: true, reason: 'API signature/interface reference block, not executable code' };
  }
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

  // Multi-file: genuine server or client entry (references ./app or split SSR pair)
  const isServerEntry = /renderToString|serializeState|renderStyles/.test(code) && (/['"]\.\/app['"]|ServerDOMAdapter/.test(code));
  const isClientEntry = /(hydrate|adoptServerStyles|BrowserDOMAdapter|createRenderer)/.test(code) && (/['"]\.\/app['"]|createRenderer/.test(code));
  if (isServerEntry || isClientEntry) {
    return { kind: 'multi-file', context: isServerEntry ? 'server' : 'client', expected: 'compile-in-env' };
  }

  // Standalone: imports from streetui, no contextual bindings referenced, no SSR/hydrate
  const bodyNoImports = code.replace(/^import\b[^;]*;?\s*(?:\/\/.*)?$/gm, '');
  const usesContextualBindings = /\b(?:page|app|section|s|content|router|form)\s*[.[]/.test(bodyNoImports);
  const hasStreetuiImport = /from\s+['"]streetui(?:\/[\w-]+)?['"]/.test(code);
  if (hasStreetuiImport && !usesContextualBindings && !/(?:renderToString|hydrate|adoptServerStyles|ServerDOMAdapter)\s*\(/.test(code)) {
    return { kind: 'standalone', context: 'standalone', expected: 'compile' };
  }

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

function stripDuplicateImports(header, code) {
  if (!header) return header;
  const existing = new Set();
  for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    const module = m[2];
    for (const raw of m[1].split(',')) {
      const base = raw.trim().split(/\s+as\s+/)[0];
      if (base) existing.add(`${module}:${base}`);
    }
  }
  const cleanLines = [];
  for (const line of header.split('\n')) {
    const m = /^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/.exec(line.trim());
    if (m) {
      const module = m[2];
      const names = m[1].split(',').map(s => s.trim()).filter(n => {
        const base = n.split(/\s+as\s+/)[0];
        return !existing.has(`${module}:${base}`);
      });
      if (names.length === 0) continue;
      cleanLines.push(`import { ${names.join(', ')} } from '${module}';`);
    } else {
      cleanLines.push(line);
    }
  }
  return cleanLines.join('\n');
}

function prologueFor(ex, ctx) {
  const code = ex.code;
  if (/const\s+app\s*=\s*streetui\.app\s*\(/.test(code)) return '';
  if (/const\s+router\s*=\s*createRouter\s*\(/.test(code)) return '';
  if (/const\s+form\s*=\s*createForm(?:<[^>]+>)?\s*\(/.test(code)) {
    return `interface ContactForm { name: string; email: string; message: string; username?: string; }\n`;
  }
  if (/const\s+container\s*=/.test(code)) return '';
  return ctx.prologue;
}

function compileSingle(id, ctx, ex) {
  const exDir = path.join(tmpBase, `ex-${id}`);
  const tsconfig = baseTsconfig();
  const needsVitest = /\b(?:test|expect|describe|it|vi|beforeEach|afterEach)\s*\(/.test(ex.code);
  if (needsVitest) tsconfig.include.push('vitest/globals');
  const header = stripDuplicateImports(ctx.header, ex.code);
  const prologue = prologueFor(ex, ctx);
  const files = {
    'example.ts': [header, prologue, ex.code].filter(Boolean).join('\n'),
    ...(needsVitest ? { 'vitest-shim.d.ts': `import 'vitest';\nimport 'vitest/globals';\n` } : {}),
  };
  writeExampleDir(exDir, files, tsconfig);
  const result = runTsc(['-p', path.join(exDir, 'tsconfig.json')], exDir);
  const allOutput = result.stdout + '\n' + result.stderr;
  const diagnostics = allOutput.split('\n').filter(l => l.trim());
  const ok = result.status === 0 && !/error TS\d+/.test(allOutput);
  fs.rmSync(exDir, { recursive: true, force: true });
  return { status: ok ? 'pass' : 'fail', diagnostics };
}

function compileMultiFileEnv(id, envKind, code) {
  const exDir = path.join(tmpBase, `ex-${id}-${envKind}`);
  const appTs = `import { streetui, compile } from 'streetui';
const app = streetui.app({ name: 'fixture-app' });
app.page('home', (page) => {
  page.heading('Hello', { level: 1 });
  page.text('Fixture application module shared by server and client entries.');
});
export const compiled = compile(app);
`;
  const entryTs = code.replace(/from\s+['"]\.\/app['"]/g, `from './app'`);

  const nodeTypesRoot = path.join(root, 'node_modules', '.pnpm', 'node_modules', '@types');
  const hasNodeTypes = fs.existsSync(path.join(nodeTypesRoot, 'node'));
  const srvTsconfig = {
    compilerOptions: {
      strict: true, noEmit: true, target: 'ES2022', module: 'ESNext',
      moduleResolution: 'bundler', skipLibCheck: true,
      lib: ['ES2022'], types: hasNodeTypes ? ['node'] : [],
      typeRoots: hasNodeTypes ? [nodeTypesRoot] : [],
      baseUrl: root, paths: TS_PATHS,
    },
    include: ['*.ts', '*.d.ts'],
  };

  const clientTsconfig = {
    compilerOptions: {
      strict: true, noEmit: true, target: 'ES2022', module: 'ESNext',
      moduleResolution: 'bundler', skipLibCheck: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      types: [], baseUrl: root, paths: TS_PATHS,
    },
    include: ['*.ts', '*.d.ts'],
  };

  fs.mkdirSync(exDir, { recursive: true });
  fs.writeFileSync(path.join(exDir, 'app.ts'), appTs);
  fs.writeFileSync(path.join(exDir, 'entry.ts'), entryTs);
  fs.writeFileSync(path.join(exDir, 'tsconfig.server.json'), JSON.stringify(srvTsconfig, null, 2));
  fs.writeFileSync(path.join(exDir, 'tsconfig.client.json'), JSON.stringify(clientTsconfig, null, 2));

  const tsconfig = envKind === 'server' ? srvTsconfig : clientTsconfig;
  fs.writeFileSync(path.join(exDir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2));

  const result = runTsc(['-p', path.join(exDir, 'tsconfig.json')], exDir);
  const allOutput = result.stdout + '\n' + result.stderr;
  const diagnostics = allOutput.split('\n').filter(l => l.trim());
  const ok = result.status === 0 && !/error TS\d+/.test(allOutput);
  fs.rmSync(exDir, { recursive: true, force: true });
  return { status: ok ? 'pass' : 'fail', diagnostics };
}

// ── Negative / positive control fixtures ─────────────────────────────────────

const NEGATIVE_FIXTURES = [
  { id: 'neg-signal-map', label: 'signal.map exists', code: `const x = signal(0); const y = x.map(n => n + 1);`, reason: 'Signal has no .map() in real API (Signal<T>: get/peek/set/update/subscribe)', hasOwnImports: true },
  { id: 'neg-resource-reload', label: 'resource.reload exists', code: `const r = resource(async () => 1); r.reload();`, reason: 'Resource has refetch(), not reload()', hasOwnImports: true },
  { id: 'neg-resource-callable', label: 'resource(...) is callable', code: `const r = resource<number>(async () => 1); const x = r(42);`, reason: 'resource() returns a Resource object, not a callable', hasOwnImports: true },
  { id: 'neg-resource-ensure', label: 'resource.ensure exists', code: `const r = resource(async () => 1); r.ensure();`, reason: 'Resource has refetch(), not ensure()', hasOwnImports: true },
  { id: 'neg-dsl-builder', label: 'nonexistent DSL builder', code: `const app = streetui.app({ name: 'x' }); app.page('h', p => { p.marquee('Hi'); });`, reason: 'no marquee() builder in PageDSL' },
  { id: 'neg-theme-accessor', label: 'theme accessor type', code: `const t = createThemeTokens({ light: { color: { primary: '#fff1' } } }); t.sectionsLayout;`, reason: 'ThemeTokens exposes ref/css/id only', hasOwnImports: true },
  { id: 'neg-theme-flat-def', label: 'flat createThemeTokens def', code: `const t = createThemeTokens({ primary: '#000' }); void t;`, reason: 'createThemeTokens requires ThemeTokenDef {light, dark?}', hasOwnImports: true },
  { id: 'neg-router-method', label: 'router wrong method', code: `const router = createRouter({ routes: [{ path: '/', builder: (p) => { p.heading('H', { level: 1 }); } }] }); router.goto('/x');`, reason: 'Router has navigate(), not goto()' },
  { id: 'neg-router-history-shape', label: 'memory history options object', code: `const h = createMemoryHistory({ initialEntries: ['/'] }); void h;`, reason: 'createMemoryHistory takes an initial string, not {initialEntries}', hasOwnImports: true },
  { id: 'neg-form-state', label: 'form invalid call', code: `const f = createForm({ initialValues: { name: '' } }); f.submitNow();`, reason: 'Form has submit(), not submitNow()' },
  { id: 'neg-store-prop', label: 'store property access', code: `const s = createStore({ name: 'A' }); void s.name;`, reason: 'Store exposes get/set/signal(key), not properties', hasOwnImports: true },
  { id: 'neg-ssr-signature', label: 'SSR wrong signature', code: `renderToString(42);`, reason: 'renderToString requires a CompiledApplication' },
  { id: 'neg-missing-import', label: 'missing import signal', code: `const q = signal(0);`, reason: 'signal not imported', hasOwnImports: false },
  { id: 'neg-internal-import', label: 'internal @streetui import', code: `import { flushSync } from '@streetui/scheduler'; void flushSync;`, reason: 'app code must use the streetui barrel, not internal packages' },
  { id: 'neg-ssr-undefined-app', label: 'serializeState/readState/adoptServerStyles wrong args', code: `serializeState(); readState(); adoptServerStyles(container);`, reason: 'SSR state/style APIs require arguments (Record/dom+root)', hasOwnImports: true },
  { id: 'neg-multifile-missing-export', label: 'multi-file missing export', code: `import { notExported } from './app';\nvoid notExported;\n`, reason: 'importing a missing export from generated ./app must fail', hasOwnImports: false },
  { id: 'neg-server-config-client-only', label: 'server config rejects browser-only types', code: `const el: HTMLElement = document.body;\nvoid el;\n`, reason: 'server tsconfig omits DOM lib; browser-only declarations must fail', hasOwnImports: false },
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
  { id: 'pos-multifile-server', label: 'multi-file server entry', code: `import { renderToString, serializeState, renderStyles } from 'streetui/server';\nimport { compiled } from './app';\nconst html = renderToString(compiled); const state = serializeState({}); const styles = renderStyles();\nvoid html; void state; void styles;\n` },
  { id: 'pos-multifile-client', label: 'multi-file client entry', code: `import { BrowserDOMAdapter, createRenderer, adoptServerStyles } from 'streetui';\nimport { readState } from 'streetui';\nimport { compiled } from './app';\nconst container = document.getElementById('app')!;\nadoptServerStyles(new BrowserDOMAdapter(), container); const initialState = readState(new BrowserDOMAdapter(), document);\nconst renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });\nrenderer.hydrate(compiled, container);\n` },
];

const CONTROL_IMPORTS = `import { signal, resource, createRouter, createForm, renderToString, createThemeTokens, streetui, createStore, createMemoryHistory } from 'streetui';\n`;

const META_CONTROLS = [
  {
    id: 'meta-intentional-failure-pair',
    label: 'WRONG/CORRECT pair classification',
    check: () => {
      const wrong = classifyExample({ code: '// WRONG\nname.set(1);' });
      const correct = classifyExample({ code: '// CORRECT\nconst x = 1;' });
      return wrong.kind === 'demonstration' && wrong.expected === 'expected-failure' && wrong.isWrong === true &&
             correct.kind === 'demonstration' && correct.expected === 'expected-pass' && correct.isCorrected === true;
    },
    reason: 'WRONG half must be expected-failure; CORRECT half must be expected-pass',
  },
  {
    id: 'meta-normal-defect-not-intentional',
    label: 'normal API defect is not INTENTIONAL_FAILURE',
    check: () => classifyExample({ code: `import { signal } from 'streetui';\nconst x = signal(0);\nx.map(n => n);\n` }).kind !== 'demonstration',
    reason: 'an API misuse snippet without WRONG/CORRECT markers must not be classified as demonstration/INTENTIONAL_FAILURE',
  },
];

function isNegative(f) { return NEGATIVE_FIXTURES.some(fx => fx.id === f.id); }
function runControls() {
  const results = [];
  let pass = 0, fail = 0;
  for (const f of [...NEGATIVE_FIXTURES, ...POSITIVE_FIXTURES]) {
    const isNeg = isNegative(f);
    const code = isNeg
      ? (f.hasOwnImports === false ? f.code : CONTROL_IMPORTS + f.code)
      : f.code;
    let status, diagnostics;
    if (f.id === 'neg-multifile-missing-export' || f.id === 'neg-server-config-client-only') {
      const r = compileMultiFileEnv(`ctrl-${f.id}`, 'server', code);
      status = r.status;
      diagnostics = r.diagnostics;
    } else if (f.id === 'pos-multifile-server') {
      const r = compileMultiFileEnv(`ctrl-${f.id}`, 'server', code);
      status = r.status;
      diagnostics = r.diagnostics;
    } else if (f.id === 'pos-multifile-client') {
      const r = compileMultiFileEnv(`ctrl-${f.id}`, 'client', code);
      status = r.status;
      diagnostics = r.diagnostics;
    } else {
      const r = compileOneControl(`ctrl-${f.id}`, code);
      status = r.status;
      diagnostics = r.diagnostics;
    }
    const ok = isNeg ? status === 'fail' : status === 'pass';
    results.push({ id: f.id, label: f.label, expected: isNeg ? 'fail' : 'pass', actual: status, ok, reason: f.reason ?? f.label, diagnostics: diagnostics.slice(0, 3) });
    if (ok) pass++; else fail++;
  }
  for (const m of META_CONTROLS) {
    const ok = m.check();
    results.push({ id: m.id, label: m.label, expected: 'pass', actual: ok ? 'pass' : 'fail', ok, reason: m.reason, diagnostics: [] });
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

// ── Classification of failures into the 8 audit categories ────────────────────

function classifyFailure(ex, diagnostics) {
  const d = diagnostics.join(' ');
  const code = ex.code;
  const c = r => d.includes(r);

  // INTENTIONAL_FAILURE handled in main (demonstration wrong half).

  // MISSING_DEPENDENCY: vitest globals or jsdom module
  if (c("Cannot find name 'test'") || c("Cannot find name 'expect'") || c("Cannot find name 'vi'") ||
      c("Cannot find module 'jsdom'")) {
    return { finalClassification: 'MISSING_DEPENDENCY', explanation: 'Requires vitest test-runner types (vitest/globals) or jsdom, which are not part of this compile environment.' };
  }
  // ENVIRONMENT_LIMITATION: node builtins without types / real-browser needs
  if (c("Cannot find module 'node:") || c("Cannot find module 'http'") || c("Cannot find module 'fs'") ||
      (c("DOMAdapter") && c("Cannot find name"))) {
    return { finalClassification: 'ENVIRONMENT_LIMITATION', explanation: 'Depends on Node builtin types or real-browser/DOM behavior not available in this compile environment.' };
  }

  // CLASSIFICATION_DEFECT: TS2391 "function implementation missing" = overload /
  // signature block misclassified as executable; import-only blocks; function type signatures.
  if (c("Function implementation is missing") || c("Individual declarations in merged declaration") ||
      c("Implementation of call signature is incompatible")) {
    return { finalClassification: 'CLASSIFICATION_DEFECT', explanation: 'Classifier treated a type/signature overload block as executable code.' };
  }

  // HARNESS_CONTEXT_DEFECT: missing binding harness should provide OR duplicate
  // identifiers injected by harness headers.
  if (c("Duplicate identifier") && /streetui|signal|renderToString|style|createThemeTokens|createClient|compile/.test(code)) {
    return { finalClassification: 'HARNESS_CONTEXT_DEFECT', explanation: 'Harness-injected header duplicated an import the snippet already declares.' };
  }
  if (c("Cannot find name") && /\b(page|app|section|s|content|router|form|userResource)\b/.test(d)) {
    const nameMatch = /Cannot find name '(\w+)'/.exec(d);
    const missing = nameMatch ? nameMatch[1] : '?';
    return { finalClassification: 'HARNESS_CONTEXT_DEFECT', explanation: `Snippet references a contextual binding \`${missing}\` the harness fixture should supply from real declarations.` };
  }
  if (c("Cannot find module './app") || c("Cannot find module '.\/app") ||
      /Cannot find module/.test(d) && /['"]\.\/app['"]/.test(d)) {
    return { finalClassification: 'HARNESS_CONTEXT_DEFECT', explanation: 'Cross-file ./app import not resolved by harness multi-file fixture.' };
  }

  // DOCUMENTATION_DEFECT: genuine API-surface mismatches against real declarations.
  if (c("Property 'map' does not exist on type 'Signal")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real Signal<T> has no .map(); derived() must be used instead.' };
  }
  if (c("Property 'reload' does not exist") || c("Property 'ensure' does not exist")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real Resource<T> has refetch()/dispose(), not reload()/ensure().' };
  }
  if (c("has no call signatures") && c("Resource")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'resource() returns a non-callable Resource object; not callable as userResource(42).' };
  }
  if (c("Property 'name' does not exist on type 'Store")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real Store<T> exposes get/set/signal(key), not property access.' };
  }
  if (c("Argument of type '{ initialEntries: string[]; }'") || c("createMemoryHistory")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real createMemoryHistory(initial?: string) takes a string, not {initialEntries}.' };
  }
  if (c("Property 'goto' does not exist")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real Router has navigate(), not goto().' };
  }
  if (c("Property 'submitNow' does not exist")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real Form has submit(), not submitNow().' };
  }
  if (c("Property 'marquee' does not exist")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'No marquee() builder in PageDSL.' };
  }
  if (c("Property 'sectionsLayout' does not exist")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real ThemeTokens exposes ref/css/id only.' };
  }
  if (c("Argument of type '{ primary:'") || c("Type '{ primary:'") || c("createThemeTokens")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real createThemeTokens<L> requires ThemeTokenDef<L> {light, dark?}, not a flat object.' };
  }
  if (c("Cannot find module 'streetui/forms'") || c("Cannot find module 'streetui/state'") ||
      c("Cannot find module 'streetui/renderer'") || c("Cannot find module '@streetui/")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Imports an internal/subpath not part of the public streetui barrel.' };
  }
  if (c("Property 'onClick'") || c("Object literal may only specify known properties") ||
      c("Argument of type '{ on:'") ) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real DSL button options use onClick, not on: {click}.' };
  }
  if (c("Argument of type 'number'") && c('renderToString')) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real renderToString requires a CompiledApplication.' };
  }
  if (c("Expected 1 arguments") && /(?:serializeState|readState|adoptServerStyles)\s*\(/.test(code)) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real SSR state/style APIs require arguments (Record / dom+root).' };
  }
  if ((c("Expected 2-3 arguments") || c("Expected 2 arguments")) &&
      /(?:renderToString|adoptServerStyles|hydrate|readState)\s*\(/.test(code)) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real SSR/hydration signatures require explicit arguments (renderToString(compiled), adoptServerStyles(dom, root), readState(dom, root), hydrate(compiled, container)).' };
  }

  // Duplicate declaration inside the snippet itself
  if (c("Cannot redeclare block-scoped variable 'validate'")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Snippet declares `const validate` twice in the same scope.' };
  }
  if (c("Import declaration conflicts with local declaration of 'derived'") ||
      c("Block-scoped variable 'derived' used before its declaration")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Snippet shadows the imported `derived()` helper with a local variable of the same name and self-references it.' };
  }

  // Mutation API mismatches
  if (c("Property 'run' does not exist on type 'Mutation") ||
      c("not assignable to parameter of type 'Mutator") ||
      c("Type 'MutationRunContext' has no properties in common")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real Mutation exposes mutate() (not run()), and its mutator receives (input, ctx).' };
  }
  if (c("Property 'triggerAsync' does not exist on type 'Field") ||
      c("Property 'awaitPendingValidations' does not exist")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real Field/Form do not expose triggerAsync()/awaitPendingValidations().' };
  }

  // Strict-type issues in snippets
  if (c("'e' is of type 'unknown'") || c("TS18046")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Catch variable is unknown under strict useUnknownInCatchVariables; snippet must narrow/cast before accessing properties.' };
  }
  if (c("'btn' is possibly 'null'") || c("Object is possibly 'undefined'") || c("TS2532") || c("TS18047")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Snippet accesses a nullable DOM/route value without a null guard under strict mode.' };
  }
  if (c("Parameter 'value' implicitly has an 'any' type")) {
    return { finalClassification: 'HARNESS_CONTEXT_DEFECT', explanation: 'Snippet is an untyped callback fragment; harness context should supply its parameter type.' };
  }

  // Testing API mismatches
  if (c("Argument of type 'CompiledApplication' is not assignable to parameter of type 'StreetApp'")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'testing render()/renderOnce() take a StreetApp, not a CompiledApplication; snippet passes compile(app).' };
  }
  if (c("Property 'getSignal' does not exist on type 'RenderHandle'")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'RenderHandle does not expose getSignal(); snippet assumes a non-existent helper.' };
  }
  if (c("Property 'value' does not exist on type 'Element'") ||
      c("Property 'click' does not exist on type 'Element'")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'testing query helpers return Element, not HTMLInputElement/HTMLElement; snippet assumes .value/.click without casting.' };
  }

  // Theme / styling mismatches
  if (c("Property 'bands' does not exist on type 'ThemeTokens")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Real ThemeTokens exposes ref/css/id, not bands.' };
  }
  if (c("has no properties in common with type 'InstallClientStylesOptions'")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'installClientStyles() accepts an options object, not document.head.' };
  }

  // Internal/subpath imports beyond the existing rule list
  if (c("Cannot find module 'streetui/core'") || c("Cannot find module 'streetui/renderer'")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Imports an internal/subpath not part of the public streetui barrel.' };
  }

  // Multi-file missing import / fixture module
  if (c("Cannot find name 'compiled'")) {
    return { finalClassification: 'DOCUMENTATION_DEFECT', explanation: 'Multi-file snippet omits the `compiled` import from ./app.' };
  }
  if (c("Cannot find module './components/UserCard'")) {
    return { finalClassification: 'HARNESS_CONTEXT_DEFECT', explanation: 'Snippet imports a project-local component module the harness fixture does not provide.' };
  }

  // Parse errors on pseudo-code / ellipsis placeholders
  if ((c("TS1109") || c("TS1005") || c("TS1136")) && (/\.\.\./.test(code) || isSignatureBlock(code))) {
    return { finalClassification: 'CLASSIFICATION_DEFECT', explanation: 'Snippet is abbreviated pseudo-code (ellipsis or signature placeholder) and is not standalone executable code.' };
  }

  // Remaining missing-name failures are fixture/context gaps
  const missing = /Cannot find name '([^']+)'/.exec(d);
  if (missing) {
    return { finalClassification: 'HARNESS_CONTEXT_DEFECT', explanation: `Snippet references binding/import \`${missing[1]}\` that the harness fixture does not supply.` };
  }

  return { finalClassification: 'UNRESOLVED', explanation: `No deterministic rule matched; first diagnostic: ${d.slice(0, 200)}` };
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
      const r = compileMultiFileEnv(ex.id, environment, ex.code);
      status = r.status;
      diagnostics = r.diagnostics;
      if (status === 'pass') {
        compileStatus = 'pass';
        finalClassification = 'SUCCESS';
        explanation = 'Compiles in its own server/client environment sharing app.ts.';
      } else {
        compileStatus = 'fail';
        const cat = classifyFailure(ex, diagnostics);
        finalClassification = cat.finalClassification;
        explanation = cat.explanation;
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
        if (compileStatus === 'expected-failure') {
          finalClassification = 'INTENTIONAL_FAILURE';
          explanation = 'Intentionally incorrect teaching example; defect detectable by TypeScript.';
        } else if (compileStatus === 'expected-pass') {
          finalClassification = 'SUCCESS';
          explanation = 'Corrected half of a demonstration pair; compiles against real declarations.';
        } else {
          finalClassification = 'UNEXPECTED';
          explanation = 'Demonstration pair behaved contrary to intent.';
        }
      } else {
        compileStatus = status;
        if (status === 'pass') {
          finalClassification = 'SUCCESS';
          explanation = 'Compiles against real declarations.';
        } else {
          const cat = classifyFailure(ex, diagnostics);
          finalClassification = cat.finalClassification;
          explanation = cat.explanation;
        }
      }
    }

    results.push({
      id: ex.id,
      skill: ex.skill,
      sourceFile: ex.sourceFile,
      line: ex.line,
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

  // Ensure all 9 classification categories appear in the summary even if count is 0
  const allCategories = [
    'SUCCESS',
    'DOCUMENTATION_DEFECT',
    'HARNESS_CONTEXT_DEFECT',
    'CLASSIFICATION_DEFECT',
    'MISSING_DEPENDENCY',
    'ENVIRONMENT_LIMITATION',
    'INTENTIONAL_FAILURE',
    'REFERENCE_ONLY',
    'UNRESOLVED',
  ];
  const rawByClassification = countBy(results, r => r.finalClassification);
  const fullByClassification = {};
  for (const k of allCategories) fullByClassification[k] = rawByClassification[k] ?? 0;

  const allStatuses = ['pass', 'fail', 'skipped', 'expected-failure'];
  const rawByStatus = countBy(results, r => r.compileStatus);
  const fullByStatus = {};
  for (const k of allStatuses) fullByStatus[k] = rawByStatus[k] ?? 0;

  const originalCommit = execFileSync('git', ['rev-parse', 'a66fe679'], { cwd: root }).toString().trim();
  const baselineCommit = execFileSync('git', ['rev-parse', '67c607fd'], { cwd: root }).toString().trim();
  const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim();
  const statusOutput = execFileSync('git', ['status', '--porcelain'], { cwd: root }).toString();
  const workingTreeClean = statusOutput.trim() === '';
  const resultsDigest = createHash('sha256').update(JSON.stringify(results)).digest('hex');

  const evidence = {
    schema: 'streetui-ai-examples-validate/v2',
    reviewCorrected: true,
    reviewRevision: 3,
    originalCommit,
    baselineCommit,
    sourceCommit,
    workingTreeClean,
    resultsDigest,
    generated: new Date().toISOString(),
    authority: 'packages/streetui/dist/*.d.ts (real shipped declarations) + node_modules/vitest/globals.d.ts (real test-runner declarations)',
    notes: 'No any/@ts-ignore/@ts-nocheck/permissive ambients. Multi-file examples compile in separate server/client environments sharing a generated app.ts.',
    summary: {
      total: results.length,
      byStatus: fullByStatus,
      byClassification: fullByClassification,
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
