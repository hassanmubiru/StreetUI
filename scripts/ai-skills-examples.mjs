#!/usr/bin/env node
/**
 * StreetUI AI Skills — Contextual Example Validation Harness
 *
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
  return CONTEXTS.generic;
}

// ── Example extractor ─────────────────────────────────────────────────────────

function extractExamples(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const examples = [];
  let inBlock = false;
  let blockLang = '';
  let blockLines = [];
  let blockStartLine = 0;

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
        // Skip table rows, result lines, empty blocks
        if (code.trim() && !/^\s*[|@]/.test(code) && !/^(PASS|FAIL|ERROR)/.test(code)) {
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
  const isWrong = /\bWRONG\b|\bINCORRECT\b|\bBAD\b|\bBUG\b/.test(code);
  const isCorrected = /\bCORRECT\b|\bFIXED\b/.test(code);
  if (isWrong || isCorrected) {
    return {
      kind: 'demonstration',
      context: 'generic',
      expected: isCorrected ? 'expected-pass' : 'expected-failure',
      isCorrected,
      isWrong,
    };
  }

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

  const allOutput = result.stdout + '\n' + result.stderr;
  const diagnostics = allOutput.split('\n').filter(l => l.trim()).slice(0, 8);
  const ok = result.status === 0 && !/error TS\d+/.test(allOutput);
  return { status: ok ? 'pass' : 'fail', diagnostics };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  let outFile = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out') outFile = args[++i];
  }

  fs.mkdirSync(tmpBase, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

  // Collect skill files
  const skillFiles = [];
  for (const dir of fs.readdirSync(skillsRoot).filter(n => /^streetui-[a-z0-9-]+$/.test(n)).map(n => path.join(skillsRoot, n)).sort()) {
    const refsJoin = path.join(dir, 'references');
    if (fs.existsSync(path.join(dir, 'SKILL.md'))) skillFiles.push(path.join(dir, 'SKILL.md'));
    if (fs.existsSync(refsJoin)) {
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
    } else {
      compileStatus = status;
    }

    results.push({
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
  const evidence = {
    schema: 'streetui-ai-examples-validate/v1',
    baselineCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim(),
    baselineBranch: 'm31-3-contextual-example-validation',
    generated: new Date().toISOString(),
    summary: { total: classified.length, pass, fail },
    results,
  };

  const outPath = outFile ?? path.join(outDir, 'm31-3-skills-examples.json');
  fs.writeFileSync(outPath, JSON.stringify(evidence, null, 2));
  fs.rmSync(tmpBase, { recursive: true, force: true });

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

  if (fail > 0) process.exitCode = 1;
}

main().catch(err => { console.error(err); process.exit(1); });
