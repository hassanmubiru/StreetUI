import test from 'node:test';
import assert from 'node:assert/strict';
import { TASK_CRITERIA, createSourceIndex, runCriteria, summarizeCriteria } from './criteria.mjs';

test('criteria registry covers all 10 tasks with evidence classes', () => {
  for (const taskId of ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']) {
    const criteria = TASK_CRITERIA[taskId];
    assert.ok(criteria?.length, `task ${taskId} has criteria`);
    for (const criterion of criteria) {
      assert.equal(criterion.taskId, taskId);
      assert.ok(['static-api', 'type-level', 'structural', 'runtime'].includes(criterion.evidence));
      assert.equal(typeof criterion.verify, 'function');
      assert.ok(['high', 'medium', 'low'].includes(criterion.confidence), `task ${taskId} criterion ${criterion.id} declares confidence`);
      assert.ok(Array.isArray(criterion.limitations), `task ${taskId} criterion ${criterion.id} declares limitations`);
    }
    assert.ok(criteria.some((criterion) => criterion.evidence === 'runtime'), `task ${taskId} has an honest runtime criterion`);
  }
});

test('runtime criteria resolve only from executed runtime results', () => {
  const offline = runCriteria('03', [], null);
  const offlineRow = offline.find((row) => row.id === '03-counter-click');
  assert.equal(offlineRow.status, 'UNVERIFIABLE');
  const executed = runCriteria('03', [], null, new Map([['interactive-update', 'PASS']]));
  assert.equal(executed.find((row) => row.id === '03-counter-click').status, 'PASS');
  const failed = runCriteria('03', [], null, new Map([['interactive-update', 'FAIL']]));
  assert.equal(failed.find((row) => row.id === '03-counter-click').status, 'FAIL');
});

test('runtime criteria are UNVERIFIABLE offline', () => {
  const rows = runCriteria('01', [], null);
  const runtime = rows.filter((row) => row.id === '01-browser-render');
  assert.equal(runtime.length, 1);
  assert.equal(runtime[0].status, 'UNVERIFIABLE');
  assert.equal(runtime[0].evidenceLocation, 'no-runtime-evidence-in-recording');
});

test('type-level criteria depend on the TS analysis being available', () => {
  const sources = [{ path: 'app.ts', content: `import { streetui, compile } from 'streetui';\nconst app = streetui.app({ name: 'x' });\nexport const compiled = compile(app);` }];
  const skipped = runCriteria('01', sources, null).find((row) => row.id === '01-ts-clean');
  assert.equal(skipped.status, 'UNVERIFIABLE');
  const clean = runCriteria('01', sources, { score: 3, diagnostics: [], rawCount: 0 }).find((row) => row.id === '01-ts-clean');
  assert.equal(clean.status, 'PASS');
  const failing = runCriteria('01', sources, { score: 2, diagnostics: [{ code: 'TS2304', severity: 'error' }], rawCount: 2 }).find((row) => row.id === '01-ts-clean');
  assert.equal(failing.status, 'FAIL');
});

test('static-api criteria verify usage on a complete task-01 app', () => {
  const sources = [
    { path: 'app.ts', content: `import { streetui, compile } from 'streetui';\nconst app = streetui.app({ name: 'demo' });\napp.page('home', (page) => page.text('Welcome'));\nexport const compiled = compile(app);` },
    { path: 'main.ts', content: `import { BrowserDOMAdapter, createRenderer } from 'streetui';\nimport { compiled } from './app';\ncreateRenderer({ domAdapter: new BrowserDOMAdapter() }).mount(compiled, document.getElementById('app')!);` },
    { path: 'server.ts', content: `import { renderToString } from 'streetui/server';\nimport { compiled } from './app';\nconsole.log(renderToString(compiled));` }
  ];
  const rows = runCriteria('01', sources, { score: 3, diagnostics: [], rawCount: 0 });
  const byId = Object.fromEntries(rows.map((row) => [row.id, row.status]));
  assert.equal(byId['01-barrel-import'], 'PASS');
  assert.equal(byId['01-app-page'], 'PASS');
  assert.equal(byId['01-compile'], 'PASS');
  assert.equal(byId['01-main-mount'], 'PASS');
  assert.equal(byId['01-server-ssr'], 'PASS');
  assert.equal(byId['01-no-jsx'], 'PASS');
  assert.equal(byId['01-ts-clean'], 'PASS');
});

test('static-api criteria fail on JSX and internal imports', () => {
  const jsx = [{ path: 'app.tsx', content: `import { compile } from '@streetui/compiler';\nexport const App = () => <div className="x">hi</div>;` }];
  const rows = runCriteria('01', jsx, null);
  const byId = Object.fromEntries(rows.map((row) => [row.id, row.status]));
  assert.equal(byId['01-barrel-import'], 'FAIL');
  assert.equal(byId['01-no-jsx'], 'FAIL');
});

test('task-08 SSR criteria recognize the server/hydration split', () => {
  const sources = [
    { path: 'server.ts', content: `import { renderToString, renderStyles, serializeState } from 'streetui/server';\nimport { compiled } from './app';\nconst html = \`<html><head>\${renderStyles()}</head><body>\${renderToString(compiled)}<script>\${serializeState(state)}</script></body></html>\`;` },
    { path: 'main.ts', content: `import { hydrate } from 'streetui';\nimport { readState } from 'streetui';\nimport { compiled } from './app';\nhydrate(compiled, adapter, readState());` }
  ];
  const rows = runCriteria('08', sources, null);
  const byId = Object.fromEntries(rows.map((row) => [row.id, row.status]));
  assert.equal(byId['08-render-to-string'], 'PASS');
  assert.equal(byId['08-render-styles'], 'PASS');
  assert.equal(byId['08-serialize-state'], 'PASS');
  assert.equal(byId['08-hydrate'], 'PASS');
  assert.equal(byId['08-server-imports'], 'PASS');
  assert.equal(byId['08-read-state'], 'PASS');
});

test('summarizeCriteria counts statuses', () => {
  const rows = runCriteria('01', [], null);
  const summary = summarizeCriteria(rows);
  assert.equal(summary.total, rows.length);
  assert.equal(summary.PASS + summary.FAIL + summary.UNVERIFIABLE, summary.total);
  assert.ok(summary.UNVERIFIABLE >= 1);
});

test('createSourceIndex exposes honest AST helpers', () => {
  const index = createSourceIndex([{ path: 'a.ts', content: `import { signal } from 'streetui';\nconst count = signal<number>(0);\npage.button({ onClick: () => count.set(1) });` }]);
  assert.equal(index.hasCall('signal'), true);
  assert.equal(index.hasGenericCall('signal'), true);
  assert.equal(index.hasProperty('onClick'), true);
  assert.equal(index.hasPropAccess('set'), true);
  assert.equal(index.hasJsx(), false);
  assert.equal(index.hasImportFrom('streetui'), true);
  assert.equal(index.hasInternalImport(), false);
});

test('usage-aware helpers separate presence from use', () => {
  const index = createSourceIndex([{ path: 'a.ts', content: `import { tokens } from 'streetui';
const theme = createThemeTokens({ primary: '#000' });
const count = signal(0);
page.text(\`\${count()}\`);
page.button({ onClick: () => count.set(1) });
streetui.app({ name: 'demo' });` }]);
  // 'tokens' only appears in the import: not a reference.
  assert.equal(index.referencesOutsideImports('tokens'), false);
  assert.equal(index.referencesOutsideImports('count'), true);
  assert.equal(index.hasCallWithObjectArg('app'), true);
  assert.equal(index.hasCallWithObjectArg('signal'), false);
  assert.equal(index.signalReadInText(), true);
});
