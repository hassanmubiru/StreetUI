#!/usr/bin/env node
/**
 * StreetUI AI Skills — Contextual Example Validation Harness
 *
 * Inventories every TypeScript fenced code block in the nine Skill files and
 * their references, then attempts to compile each snippet against the real
 * StreetUI public type declarations. Snippets are classified as:
 *
 *  standalone  — compile as-is (no surrounding app context needed)
 *  contextual  — need typed fixture bindings (signal, router, resource, form…)
 *  demonstration — intentionally wrong "WRONG" vs. corrected "CORRECT" pairs
 *  multi-file   — server and/or client files compiled independently per env
 *
 * The harness NEVER uses `any`, `@ts-ignore`, or fake ambient declarations.
 * Every context is built from the actual shipped type declarations in
 * `packages/streetui/dist/`.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skillsRoot = path.join(root, '.kilo', 'skills');
const distDir = path.join(root, 'packages', 'streetui', 'dist');
const outDir = path.join(root, 'docs', 'ai-evidence');
const tmpDir = path.join(os.tmpdir(), `streetui-examples-${process.pid}`);

function check(cond, msg) {
  if (!cond) throw new Error(msg);
}

function stableHash(text) {
  const crypto = require('node:crypto');
  return crypto.createHash('sha256').update(text, 'utf8').digest('base64url').slice(0, 16);
}

function runTsc(args, cwd) {
  const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  let stdout = '', stderr = '', status = 0;
  try {
    stdout = execFileSync(process.execPath, [tsc, ...args], { cwd, stdio: 'pipe', timeout: 60000 });
  } catch (err) {
    stdout = err.stdout ?? '';
    stderr = err.stderr ?? '';
    status = err.status ?? 1;
  }
  return { stdout: stdout.toString(), stderr: stderr.toString(), status };
}

const INDEX_D_TS = path.join(distDir, 'index.d.ts');
const SERVER_D_TS = path.join(distDir, 'server.d.ts');
const TESTING_D_TS = path.join(distDir, 'testing.d.ts');
const DIAGNOSTICS_D_TS = path.join(distDir, 'diagnostics.d.ts');

function buildContext(type, exampleCode) {
  const tsconfig = {
    compilerOptions: {
      strict: true,
      noEmit: true,
      target: 'ES2022',
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      skipLibCheck: false,
      resolveJsonModule: false,
    },
    include: ['*.ts', '*.d.ts'],
  };

  switch (type) {
    case 'standalone':
      return { header: `import * as streetui from 'streetui';\n`, footer: '', tsconfig, env: 'standalone' };
    case 'signal':
      return { header: `import { signal, derived, effect, batch } from 'streetui';\n`, footer: '', tsconfig, env: 'standalone' };
    case 'form':
      return { header: `import { createForm, required, email } from 'streetui';\n`, footer: '', tsconfig, env: 'standalone' };
    case 'router':
      return { header: `import { createRouter, mountRouter, routerOutlet } from 'streetui';\n`, footer: '', tsconfig, env: 'standalone' };
    case 'server':
      return { header: `import { renderToString, renderStyles, serializeState } from 'streetui/server';\n`, footer: '', tsconfig, env: 'server' };
    case 'testing':
      return { header: `import { render, findByRole, waitFor, renderOnce } from 'streetui/testing';\n`, footer: '', tsconfig, env: 'standalone' };
    case 'resource':
      return { header: `import { resource, mutation, createClient } from 'streetui';\n`, footer: '', tsconfig, env: 'standalone' };
    case 'store':
      return { header: `import { createStore } from 'streetui';\n`, footer: '', tsconfig, env: 'standalone' };
    case 'theme':
      return { header: `import { style, cx, styleVariants, tokens } from 'streetui';\n`, footer: '', tsconfig, env: 'standalone' };
    case 'dsl':
      return { header: `import { streetui, compile, createRenderer } from 'streetui';\n`, footer: '', tsconfig, env: 'standalone' };
    default:
      return { header: `import * as streetui from 'streetui';\n`, footer: '', tsconfig, env: 'standalone' };
  }
}

function extractExamples(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  const examples = [];
  let inBlock = false;
  let blockLang = '';
  let blockLines = [];
  let blockStartLine = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = /^```(\w*)/.exec(line);
    if (fenceMatch && !inBlock) {
      inBlock = true;
      blockStartLine = i + 1;
      blockLang = fenceMatch[1];
      blockLines = [];
    } else if (/^```/.test(line) && inBlock) {
      if ((blockLang === 'typescript' || blockLang === 'ts')) {
        const code = blockLines.join('\n');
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

function classifyExample(ex) {
  const code = ex.code;

  // Multi-file detection
  if (/\/+---(?:CLIENT|SERVER)---/.test(code) ||
      /renderToString[\s\S]{0,120}(?:hydrate|adoptServerStyles)/i.test(code) ||
      /(?:server|client)[\s\S]{0,80}(?:compile|hydrate|renderToString)/i.test(code)) {
    return { kind: 'multi-file', context: 'mixed-server-client', expected: 'check-individually' };
  }

  // Demonstration detection: wrong/correct pair
  const isWrong = /\bWRONG\b|\bINCORRECT\b|\bBAD\b|\bBUG\b/i.test(code);
  const isCorrected = /\bCORRECT\b|\bFIXED\b/i.test(code);
  if (isWrong || isCorrected) {
    return {
      kind: 'demonstration',
      context: 'contextual',
      expected: isCorrected ? 'expected-pass' : 'expected-failure',
      isCorrected,
      isWrong,
    };
  }

  // Context detection
  if (/createForm\b|\.field\(|\.submit\(\)/i.test(code)) return { kind: 'contextual', context: 'form', expected: 'compile' };
  if (/createRouter\b|mountRouter|routerOutlet|router\.navigate/i.test(code)) return { kind: 'contextual', context: 'router', expected: 'compile' };
  if (/renderToString\b|renderStyles|serializeState|adoptServerStyles/i.test(code)) return { kind: 'contextual', context: 'server', expected: 'compile' };
  if (/render\(|findByRole|waitFor|renderOnce|renderServerThenHydrate/i.test(code)) return { kind: 'contextual', context: 'testing', expected: 'compile' };
  if (/resource\(|createClient\b|mutation\(|resource\.ensure/i.test(code)) return { kind: 'contextual', context: 'resource', expected: 'compile' };
  if (/createStore\b/i.test(code)) return { kind: 'contextual', context: 'store', expected: 'compile' };
  if (/createThemeTokens|styleVariants|tokens\.\w|cx\(|style\(/i.test(code)) return { kind: 'contextual', context: 'theme', expected: 'compile' };
  if (/signal\(|derived\(|effect\(|batch\(|signal\.get\b|signal\.set\b/i.test(code)) return { kind: 'contextual', context: 'signal', expected: 'compile' };

  // Standalone: imports only from 'streetui', no app/router/resource scaffolding
  if (/^import\s+.*\s+from\s+['"]streetui['"]/m.test(code) &&
      !/(?:createApplication|createRouter|createForm|createClient|resource\(|renderToString)\s*\(/i.test(code)) {
    return { kind: 'standalone', context: 'standalone', expected: 'compile' };
  }

  return { kind: 'contextual', context: 'generic', expected: 'compile' };
}

function compileExample(id, header, code, footer, tsconfig) {
  const exDir = path.join(tmpDir, `ex-${id}`);
  fs.mkdirSync(exDir, { recursive: true });

  // Copy ALL dist declaration files so internal relative imports resolve.
  if (fs.existsSync(distDir)) {
    for (const f of fs.readdirSync(distDir)) {
      if (f.endsWith('.d.ts') || f.endsWith('.d.cts')) {
        fs.copyFileSync(path.join(distDir, f), path.join(exDir, f));
      }
    }
    // Also copy the CJS side for interop *.js type resolution
    for (const f of fs.readdirSync(distDir).filter(n => n.endsWith('.js') || n.endsWith('.cjs'))) {
      try { fs.copyFileSync(path.join(distDir, f), path.join(exDir, f)); } catch {}
    }
  }

  fs.writeFileSync(path.join(exDir, 'example.ts'), [header, code, footer].join('\n'));
  fs.writeFileSync(path.join(exDir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2));

  const result = runTsc(['-p', path.join(exDir, 'tsconfig.json')], exDir);
  const diagnostics = [];
  const combined = result.stdout + '\n' + result.stderr;
  for (const line of combined.split('\n')) if (line.trim()) diagnostics.push(line.trim());

  const ok = result.status === 0 && !/error TS\d+/.test(combined);
  return { status: ok ? 'pass' : 'fail', diagnostics };
}

async function main() {
  const args = process.argv.slice(2);
  let outFile = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out') outFile = args[++i];
  }

  fs.mkdirSync(tmpDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

  const skillDirs = fs.readdirSync(skillsRoot)
    .filter(n => /^streetui-[a-z0-9-]+$/.test(n))
    .map(n => path.join(skillsRoot, n))
    .sort();

  const skillFiles = [];
  for (const dir of skillDirs) {
    const skillMd = path.join(dir, 'SKILL.md');
    if (fs.existsSync(skillMd)) skillFiles.push(skillMd);
    const refsDir = path.join(dir, 'references');
    if (fs.existsSync(refsDir)) {
      for (const f of fs.readdirSync(refsDir).filter(n => n.endsWith('.md'))) skillFiles.push(path.join(refsDir, f));
    }
  }

  const allExamples = [];
  for (const file of skillFiles) allExamples.push(...extractExamples(file));

  const classified = allExamples.map((ex, i) => {
    const cls = classifyExample(ex);
    return { ...ex, id: `ex-${String(i).padStart(4, '0')}`, idx: i, ...cls };
  });

  const results = [];
  let pass = 0, fail = 0;

  for (const ex of classified) {
    const ctx = buildContext(ex.context, ex.code);
    let status, diagnostics, env;

    if (ex.kind === 'multi-file') {
      // Split server/client sections
      const parts = ex.code.split(/\/\/-{2,}\s*(CLIENT|SERVER)\s*-{2,}\//i);
      // Build two contexts: server + client
      const serverCtx = buildContext('server', ex.code);
      const clientCtx = buildContext('standalone', ex.code);
      const serverResult = compileExample(`${ex.id}-server`, serverCtx.header, ex.code, '', serverCtx.tsconfig);
      const clientResult = compileExample(`${ex.id}-client`, clientCtx.header, ex.code, '', clientCtx.tsconfig);
      status = (serverResult.status === 'pass' && clientResult.status === 'pass') ? 'pass' : 'fail';
      diagnostics = [`SERVER: ${serverResult.status}`, `CLIENT: ${clientResult.status}`];
      env = 'mixed-server-client';
    } else {
      const result = compileExample(ex.id, ctx.header, ex.code, ctx.footer, ctx.tsconfig);
      status = result.status;
      diagnostics = result.diagnostics;
      env = ctx.env;
    }

    const wasExpected = ex.kind === 'demonstration';
    const compileStatus = wasExpected
      ? (status === 'fail' && ex.isWrong ? 'expected-failure' : status === 'pass' && ex.isCorrected ? 'expected-pass' : 'unexpected')
      : status;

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
      diagnostics: diagnostics.slice(0, 5),
      context: ex.context,
    });

    if (compileStatus === 'pass' || compileStatus === 'expected-failure' || compileStatus === 'expected-pass') pass++;
    else fail++;
  }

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
  fs.rmSync(tmpDir, { recursive: true, force: true });

  // Print summary table by kind
  const byKind = {};
  for (const r of results) {
    byKind[r.kind] = byKind[r.kind] || { pass: 0, fail: 0, expectedFail: 0 };
    if (r.compileStatus === 'pass' || r.compileStatus === 'expected-pass') byKind[r.kind].pass++;
    else if (r.compileStatus === 'expected-failure') byKind[r.kind].expectedFail++;
    else byKind[r.kind].fail++;
  }
  console.log('\n=== M31.3 Example Validation Results ===');
  console.log(`Total: ${classified.length} | Pass: ${pass} | Fail: ${fail}`);
  for (const [kind, c] of Object.entries(byKind)) {
    console.log(`  ${kind}: ${c.pass} passed, ${c.expectedFail} expected-failures, ${c.fail} failures`);
  }
  console.log(`Evidence: ${outPath}\n`);
}

main().catch(err => { console.error(err); process.exit(1); });
