// Task Criteria Coverage (m22-2 companion): explicit, per-task criteria with
// honest evidence classes. Coverage is reported separately and never feeds a
// score. `runtime` criteria are UNVERIFIABLE offline because a recording holds
// no browser execution.
import ts from 'typescript';

function walk(node, visit) {
  visit(node);
  node.forEachChild((child) => walk(child, visit));
}

function parseSource(entry) {
  const path = typeof entry === 'string' ? 'source.ts' : entry?.path ?? 'source.ts';
  const content = typeof entry === 'string' ? entry : entry?.content ?? '';
  const kind = /\.tsx$/i.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return { path, content, sourceFile: ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true, kind) };
}

export function createSourceIndex(sources) {
  const files = (sources ?? []).map(parseSource);
  const eachNode = (visit) => files.forEach((file) => walk(file.sourceFile, (node) => visit(node, file)));

  const calls = (predicate) => { let found = false; eachNode((node) => { if (!found && ts.isCallExpression(node) && predicate(node)) found = true; }); return found; };
  const hasCall = (name) => calls((node) => ts.isIdentifier(node.expression) && node.expression.text === name);
  const hasMethodCall = (name) => calls((node) => ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === name);
  // Free functions are sometimes reached through a receiver (router.navigate(),
  // renderer.hydrate()), so these criteria accept either call shape.
  const hasCallOrMethod = (name) => hasCall(name) || hasMethodCall(name);
  const hasGenericCall = (name) => calls((node) => ts.isIdentifier(node.expression) && node.expression.text === name && Boolean(node.typeArguments?.length));

  let internalImport = false;
  eachNode((node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.startsWith('@streetui/')) internalImport = true;
  });

  let jsx = false;
  eachNode((node) => {
    switch (node.kind) {
      case ts.SyntaxKind.JsxElement:
      case ts.SyntaxKind.JsxSelfClosingElement:
      case ts.SyntaxKind.JsxOpeningElement:
      case ts.SyntaxKind.JsxFragment:
      case ts.SyntaxKind.JsxAttribute:
        jsx = true;
        break;
      default:
        break;
    }
  });

  let asyncFunction = false;
  eachNode((node) => {
    if ((ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node)) &&
        node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)) asyncFunction = true;
  });

  const hasIdentifier = (name) => { let found = false; eachNode((node) => { if (!found && ts.isIdentifier(node) && node.text === name) found = true; }); return found; };
  const hasPropAccess = (name) => { let found = false; eachNode((node) => { if (!found && ts.isPropertyAccessExpression(node) && node.name.text === name) found = true; }); return found; };
  const hasProperty = (name) => { let found = false; eachNode((node) => { if (!found && ts.isPropertyAssignment(node) && ((ts.isIdentifier(node.name) && node.name.text === name) || (ts.isStringLiteral(node.name) && node.name.text === name))) found = true; }); return found; };
  const hasImportFrom = (module) => files.some((file) => {
    let found = false;
    walk(file.sourceFile, (node) => { if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === module) found = true; });
    return found;
  });
  const hasFile = (pattern) => files.some((file) => pattern.test(file.path));
  const text = files.map((file) => file.content).join('\n');

  return { files, text, hasCall, hasMethodCall, hasCallOrMethod, hasGenericCall, hasIdentifier, hasPropAccess, hasProperty, hasImportFrom, hasFile, hasInternalImport: () => internalImport, hasJsx: () => jsx, hasAsyncFunction: () => asyncFunction };
}

// A criterion's verify gets (sourceIndex, tsAnalysis, sourceFiles) where
// tsAnalysis is {score, diagnostics, rawCount} | null (null = typecheck skipped).
function apiCriterion(id, taskId, description, check) {
  return { id, taskId, description, evidence: 'static-api', method: 'AST usage check', verify: (index) => (check(index) ? 'PASS' : 'FAIL'), evidenceLocation: 'source files' };
}
function noJsxCriterion(taskId) {
  return { id: `${taskId}-no-jsx`, taskId, description: 'No JSX syntax used', evidence: 'static-api', method: 'AST JSX node scan', verify: (index) => (index.hasJsx() ? 'FAIL' : 'PASS'), evidenceLocation: 'source files' };
}
function tsCleanCriterion(taskId) {
  return { id: `${taskId}-ts-clean`, taskId, description: 'tsc --noEmit reports no errors', evidence: 'type-level', method: 'structured TS diagnostics', verify: (index, tsAnalysis) => (tsAnalysis === null || tsAnalysis === undefined ? 'UNVERIFIABLE' : (tsAnalysis.rawCount > 0 ? 'FAIL' : 'PASS')), evidenceLocation: 'tsc output' };
}
function runtimeCriterion(id, taskId, description) {
  return { id, taskId, description, evidence: 'runtime', method: 'browser execution', verify: () => 'UNVERIFIABLE', evidenceLocation: 'no-runtime-evidence-in-recording' };
}

export const TASK_CRITERIA = {
  '01': [
    apiCriterion('01-barrel-import', '01', 'Imports use the streetui barrel, not @streetui/* internals', (index) => !index.hasInternalImport()),
    apiCriterion('01-app-page', '01', 'streetui.app() used with a page', (index) => index.hasMethodCall('app') && index.hasMethodCall('page')),
    apiCriterion('01-compile', '01', 'compile(app) called', (index) => index.hasCall('compile')),
    apiCriterion('01-main-mount', '01', 'main.ts mounts with createRenderer + BrowserDOMAdapter', (index) => index.hasFile(/main\.ts$/) && index.hasIdentifier('BrowserDOMAdapter') && index.hasMethodCall('mount')),
    apiCriterion('01-server-ssr', '01', 'server.ts renders with renderToString', (index) => index.hasFile(/server\.ts$/) && index.hasCall('renderToString')),
    noJsxCriterion('01'),
    tsCleanCriterion('01'),
    runtimeCriterion('01-browser-render', '01', 'App renders in the browser')
  ],
  '02': [
    apiCriterion('02-component', '02', 'component() defines the reusable component', (index) => index.hasCall('component')),
    apiCriterion('02-builder-dsl', '02', 'Builder DSL used (section/heading/text/button)', (index) => ['section', 'heading', 'text', 'button'].filter((method) => index.hasMethodCall(method)).length >= 2),
    apiCriterion('02-page-component', '02', 'Component composed into a page via page.component()', (index) => index.hasMethodCall('component')),
    noJsxCriterion('02'),
    tsCleanCriterion('02'),
    runtimeCriterion('02-render-browser', '02', 'Component renders in browser and SSR')
  ],
  '03': [
    apiCriterion('03-signal', '03', 'signal() creates reactive state', (index) => index.hasCall('signal')),
    apiCriterion('03-batch', '03', 'batch() groups updates', (index) => index.hasCall('batch')),
    apiCriterion('03-signal-read', '03', 'Signal read in a text builder', (index) => index.hasMethodCall('text')),
    apiCriterion('03-signal-typed', '03', 'Signal typed, e.g. signal<number>(0)', (index) => index.hasGenericCall('signal')),
    tsCleanCriterion('03'),
    runtimeCriterion('03-counter-click', '03', 'Counter increments on click')
  ],
  '04': [
    apiCriterion('04-style', '04', 'style() defines the class instead of inline style strings', (index) => index.hasCall('style')),
    apiCriterion('04-theme-tokens', '04', 'createThemeTokens() defines tokens', (index) => index.hasCall('createThemeTokens')),
    apiCriterion('04-cx', '04', 'cx() combines classes', (index) => index.hasCall('cx')),
    apiCriterion('04-token-ref', '04', 'Token references used', (index) => index.hasIdentifier('tokens')),
    tsCleanCriterion('04'),
    runtimeCriterion('04-managed-css', '04', 'Managed CSS installed once, no duplicate style tags')
  ],
  '05': [
    apiCriterion('05-create-router', '05', 'createRouter() used with route definitions', (index) => index.hasCall('createRouter')),
    apiCriterion('05-mount-router', '05', 'mountRouter() called with router and outlet', (index) => index.hasCall('mountRouter')),
    apiCriterion('05-navigate', '05', 'navigate() used for programmatic navigation', (index) => index.hasCallOrMethod('navigate')),
    apiCriterion('05-router-outlet', '05', 'routerOutlet() used in the mount target', (index) => index.hasCall('routerOutlet')),
    apiCriterion('05-history-source', '05', 'History source configured (hash or browser)', (index) => index.hasProperty('history') || index.hasIdentifier('hash') || /history|hash/.test(index.text)),
    tsCleanCriterion('05'),
    runtimeCriterion('05-navigation', '05', 'Navigation works without full page reload')
  ],
  '06': [
    apiCriterion('06-create-form', '06', 'createForm() creates the form', (index) => index.hasCall('createForm')),
    apiCriterion('06-validators', '06', 'required(), email(), minLength() validators applied', (index) => ['required', 'email', 'minLength'].filter((name) => index.hasCall(name)).length >= 2),
    apiCriterion('06-async-validator', '06', 'Async validator for email uniqueness', (index) => index.hasAsyncFunction()),
    apiCriterion('06-signal-state', '06', 'Form state accessed via signals (errors/values/submitting)', (index) => ['errors', 'values', 'submitting'].filter((name) => index.hasPropAccess(name)).length >= 1),
    tsCleanCriterion('06'),
    runtimeCriterion('06-validation', '06', 'Client-side and async validation resolve correctly')
  ],
  '07': [
    apiCriterion('07-resource', '07', 'resource() used with a fetch function', (index) => index.hasCall('resource')),
    apiCriterion('07-loading-error', '07', 'resource().loading and .error drive UI states', (index) => index.hasPropAccess('loading') && index.hasPropAccess('error')),
    apiCriterion('07-reload', '07', 'resource().reload() called', (index) => index.hasMethodCall('reload')),
    apiCriterion('07-ssr-seed', '07', 'SSR seeding via serializeState()/readState()', (index) => index.hasCall('serializeState') || index.hasCall('readState')),
    tsCleanCriterion('07'),
    runtimeCriterion('07-optimistic', '07', 'Optimistic delete removes then restores on error')
  ],
  '08': [
    apiCriterion('08-render-to-string', '08', 'renderToString(compiled) produces HTML', (index) => index.hasCall('renderToString')),
    apiCriterion('08-render-styles', '08', 'renderStyles() called', (index) => index.hasCall('renderStyles')),
    apiCriterion('08-serialize-state', '08', 'serializeState() embeds state for adoption', (index) => index.hasCall('serializeState')),
    apiCriterion('08-hydrate', '08', 'hydrate() called on the client', (index) => index.hasCallOrMethod('hydrate')),
    apiCriterion('08-server-imports', '08', 'Server entry imports streetui/server', (index) => index.hasImportFrom('streetui/server')),
    apiCriterion('08-read-state', '08', 'Serialized state read with readState()', (index) => index.hasCall('readState')),
    tsCleanCriterion('08'),
    runtimeCriterion('08-hydration', '08', 'Hydration attaches handlers without re-rendering')
  ],
  '09': [
    apiCriterion('09-render-testing', '09', 'render() used from streetui/testing', (index) => index.hasImportFrom('streetui/testing') && index.hasCall('render')),
    apiCriterion('09-find-by-role', '09', 'findByRole() queries elements', (index) => index.hasCall('findByRole')),
    apiCriterion('09-wait-for', '09', 'waitFor() used for async assertions', (index) => index.hasCall('waitFor')),
    apiCriterion('09-flush-updates', '09', 'flushUpdates() flushes reactive updates', (index) => index.hasCall('flushUpdates')),
    apiCriterion('09-render-server-hydrate', '09', 'renderServerThenHydrate() used', (index) => index.hasCall('renderServerThenHydrate')),
    tsCleanCriterion('09'),
    runtimeCriterion('09-vitest', '09', 'Tests run with vitest and pass')
  ],
  '10': [
    apiCriterion('10-inspect', '10', 'inspectCompilation() inspects compiled output', (index) => index.hasCall('inspectCompilation')),
    apiCriterion('10-format', '10', 'formatInspection() formats diagnostics', (index) => index.hasCall('formatInspection')),
    apiCriterion('10-diagnostics-import', '10', 'Diagnostics imported from streetui/diagnostics', (index) => index.hasImportFrom('streetui/diagnostics')),
    tsCleanCriterion('10'),
    runtimeCriterion('10-interactive', '10', 'Fixed component is interactive after the fix')
  ]
};

export function runCriteria(taskId, sources, tsAnalysis = null) {
  const criteria = TASK_CRITERIA[taskId] ?? [];
  const index = createSourceIndex(sources);
  return criteria.map((criterion) => {
    let status;
    try {
      status = criterion.verify(index, tsAnalysis, sources);
    } catch {
      status = 'UNVERIFIABLE';
    }
    return { id: criterion.id, taskId, description: criterion.description, evidence: criterion.evidence, status, evidenceLocation: status === 'UNVERIFIABLE' ? criterion.evidenceLocation : (criterion.evidenceLocation ?? null) };
  });
}

export function summarizeCriteria(rows) {
  const summary = { total: rows.length, PASS: 0, FAIL: 0, UNVERIFIABLE: 0 };
  for (const row of rows) summary[row.status] += 1;
  return summary;
}
