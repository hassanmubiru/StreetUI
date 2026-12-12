// Experimental scorer m22-2. It never imports the production scorer (m22-1):
// it exists to be calibrated offline against recorded evidence, not to replace
// production scoring.
import ts from 'typescript';

export const SCORER_V2_VERSION = 'm22-2';

const COMPILE_REQUIRED_TASKS = new Set(['01', '08']);
const REACT_ESCAPE_CALLEES = new Set(['createElement', 'jsx', 'jsxs', 'jsxDEV']);

function walk(node, visit) {
  visit(node);
  node.forEachChild((child) => walk(child, visit));
}

function sourceEntry(entry) {
  if (typeof entry === 'string') {
    // No path is known: only a JSX-looking source is parsed as TSX, so plain
    // TypeScript (generics, assertions) keeps the correct TS parse.
    const looksJsx = /<[A-Za-z][\w.-]*[\s/>]/.test(entry);
    return { name: looksJsx ? 'source.tsx' : 'source.ts', content: entry };
  }
  return { name: entry?.path ?? 'source.ts', content: entry?.content ?? '' };
}

function parseEntry(entry) {
  const { name, content } = sourceEntry(entry);
  const kind = /\.tsx$/i.test(name) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(name, content, ts.ScriptTarget.Latest, true, kind);
}

function hasInternalImport(sourceFile) {
  let found = false;
  walk(sourceFile, (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      if (node.moduleSpecifier.text.startsWith('@streetui/')) found = true;
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const isDynamicImport = callee.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(callee) && callee.text === 'require';
      const arg = node.arguments[0];
      if ((isDynamicImport || isRequire) && arg && ts.isStringLiteral(arg) && arg.text.startsWith('@streetui/')) found = true;
    }
  });
  return found;
}

function hasJsxNodes(sourceFile) {
  let found = false;
  walk(sourceFile, (node) => {
    switch (node.kind) {
      case ts.SyntaxKind.JsxElement:
      case ts.SyntaxKind.JsxSelfClosingElement:
      case ts.SyntaxKind.JsxOpeningElement:
      case ts.SyntaxKind.JsxFragment:
      case ts.SyntaxKind.JsxAttribute:
        found = true;
        break;
      default:
        break;
    }
  });
  return found;
}

// React-style escape hatches that a .ts parse cannot represent as JSX nodes.
function hasReactEscape(sourceFile) {
  let found = false;
  walk(sourceFile, (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === 'react') found = true;
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (ts.isIdentifier(callee) && REACT_ESCAPE_CALLEES.has(callee.text)) found = true;
      if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) &&
          callee.expression.text === 'React' && REACT_ESCAPE_CALLEES.has(callee.name.text)) found = true;
    }
  });
  return found;
}

function hasCompileCall(sourceFile) {
  let found = false;
  walk(sourceFile, (node) => {
    if (!ts.isCallExpression(node)) return;
    const callee = node.expression;
    if (ts.isIdentifier(callee) && callee.text === 'compile') found = true;
    else if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'compile') found = true;
  });
  return found;
}

export function scoreApiSourcesV2(taskId, sources) {
  if (!sources?.length) return 0;
  const sourceFiles = sources.map(parseEntry);
  const usesInternalPackage = sourceFiles.some(hasInternalImport);
  const usesJsx = sourceFiles.some((sourceFile) => hasJsxNodes(sourceFile) || hasReactEscape(sourceFile));
  if (usesInternalPackage || usesJsx) return 1;
  if (COMPILE_REQUIRED_TASKS.has(taskId) && !sourceFiles.some(hasCompileCall)) return 2;
  return 3;
}

const LOCATED_DIAGNOSTIC = /^(.*?\.[cm]?tsx?)\((\d+),(\d+)\):\s*(error|warning)\s+TS(\d+):\s*(.*)$/;
const BARE_DIAGNOSTIC = /(error|warning)\s+TS(\d+):\s*(.*)$/;

function parseDiagnostics(output) {
  const diagnostics = [];
  for (const line of output.split(/\r?\n/)) {
    const located = line.match(LOCATED_DIAGNOSTIC);
    if (located) {
      diagnostics.push({ code: `TS${located[5]}`, file: located[1], line: Number(located[2]), column: Number(located[3]), message: located[6].trim(), severity: located[4] });
      continue;
    }
    const bare = line.match(BARE_DIAGNOSTIC);
    if (bare) diagnostics.push({ code: `TS${bare[2]}`, file: null, line: null, column: null, message: bare[3].trim(), severity: bare[1] });
  }
  return diagnostics;
}

export function analyzeTypeScript(result) {
  if (!result || result.skipped || result.exitCode === null || result.errorCode === 'ENOENT') {
    return { score: null, diagnostics: [], rawCount: 0 };
  }
  const output = result.output ?? `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const diagnostics = parseDiagnostics(output);
  const rawCount = (output.match(/error TS\d+/g) ?? []).length;
  let score;
  if (result.exitCode === 0) score = 3;
  else if (result.exitCode === -2) score = 1;
  else if (rawCount === 0) score = 1;
  else if (rawCount <= 5) score = 2;
  else score = 1;
  return { score, diagnostics, rawCount };
}

const INFRASTRUCTURE_SIGNAL = /npm ERR! enoent|cannot find module ['"]?(typescript|@streetui\/)|command not found|not found: tsc|spawn .* ENOENT/i;
const APP_RELATIVE_MISSING_MODULE = /cannot find module ['"]\.{1,2}\//i;

export function classifyBuild(result) {
  const base = { score: null, classification: 'unavailable', signal: null, timedOut: false, exitCode: result?.exitCode ?? null, errorCode: result?.errorCode ?? null, output: null };
  if (!result || result.skipped) return base;
  if (result.errorCode === 'ENOENT' || (result.error && result.exitCode === null)) {
    // The process never executed (spawn failure): distinct from a build that
    // ran and failed.
    return { ...base, classification: 'process-error' };
  }
  if (result.exitCode === null) return base;
  const output = result.output ?? `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const timedOut = Boolean(result.timedOut) || (typeof result.signal === 'string' && /^SIG(TERM|KILL)$/.test(result.signal));
  let score;
  if (result.exitCode === 0) score = 3;
  else if (result.exitCode === -2) score = 1;
  else {
    const blocking = /error|failed|cannot find module/i.test(output) && !/warning/i.test(output);
    score = blocking ? 1 : 2;
  }
  let classification;
  if (result.exitCode === 0) classification = 'pass';
  else if (timedOut) classification = 'timeout';
  else if (INFRASTRUCTURE_SIGNAL.test(output) && !APP_RELATIVE_MISSING_MODULE.test(output)) classification = 'infrastructure-failure';
  else classification = 'implementation-failure';
  const signal = typeof result.signal === 'string' ? result.signal : null;
  return { score, classification, signal, timedOut, exitCode: result.exitCode, errorCode: result.errorCode ?? null, output };
}

// Same 0-3 bands and null-for-skipped semantics as the production scorer, but
// built on the AST analysis above.
export function scoreTaskV2(task) {
  const { taskId, sourceFiles = [], sourceModified } = task;
  if (!sourceModified) return { taskId, api: 0, typescript: null, build: null, total: 0, maxScore: 3, sourceModified: false };
  const api = scoreApiSourcesV2(taskId, sourceFiles);
  const typescript = analyzeTypeScript(task.typecheckResult);
  const build = classifyBuild(task.buildResult);
  const total = api + (typescript.score ?? 0) + (build.score ?? 0);
  const maxScore = 3 + (typescript.score === null ? 0 : 3) + (build.score === null ? 0 : 3);
  return { taskId, api, typescript: typescript.score, build: build.score, total, maxScore, sourceModified: true };
}
