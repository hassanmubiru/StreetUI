import test from 'node:test';
import assert from 'node:assert/strict';
import { SCORER_V2_VERSION, scoreApiSourcesV2, analyzeTypeScript, classifyBuild, scoreTaskV2 } from './scorer-v2.mjs';
import { scoreBuild } from './scorer.mjs';

test('m22-2 SSR template-literal HTML is not flagged as JSX', () => {
  const ssr = `import { compile } from 'streetui';
import { renderToString, renderStyles } from 'streetui/server';
const compiled = compile(app);
const body = renderToString(compiled);
const html = \`<!doctype html><html><head><style>\${renderStyles()}</style></head><body><div id="app">\${body}</div></body></html>\`;
console.log(html);`;
  assert.equal(scoreApiSourcesV2('08', [ssr]), 3);
});

test('m22-2 flags real JSX elements and attributes', () => {
  const jsx = `export const App = () => <div className="app">text</div>;`;
  assert.equal(scoreApiSourcesV2('01', [jsx]), 1);
  const selfClosing = `const icon = <Spinner size={16} />;`;
  assert.equal(scoreApiSourcesV2('02', [selfClosing]), 1);
});

test('m22-2 flags React-style escapes in .ts files', () => {
  const createElement = `import { createElement } from 'react';\nexport const node = createElement('div', { className: 'app' }, 'text');`;
  assert.equal(scoreApiSourcesV2('01', [createElement]), 1);
  const reactImport = `import React from 'react';\nexport const x = 1;`;
  assert.equal(scoreApiSourcesV2('01', [reactImport]), 1);
});

test('m22-2 does not flag DSL object properties like onClick:', () => {
  const dsl = `import { streetui } from 'streetui';
const app = streetui.app({ name: 'demo' });
app.page('home', (page) => {
  page.button({ label: 'Save', onClick: () => save() });
  page.text(signal<number>(0).toString());
});`;
  assert.equal(scoreApiSourcesV2('03', [dsl]), 3);
});

test('m22-2 flags internal @streetui/* imports', () => {
  const internal = `import { compile } from '@streetui/compiler';\ncompile(app);`;
  assert.equal(scoreApiSourcesV2('01', [internal]), 1);
  const dynamic = `const mod = await import('@streetui/graph');`;
  assert.equal(scoreApiSourcesV2('01', [dynamic]), 1);
});

test('m22-2 requires compile() only for tasks 01 and 08', () => {
  const withoutCompile = `import { streetui } from 'streetui';
const app = streetui.app({ name: 'demo' });
app.page('home', (page) => page.text('hi'));`;
  assert.equal(scoreApiSourcesV2('01', [withoutCompile]), 2);
  assert.equal(scoreApiSourcesV2('08', [withoutCompile]), 2);
  assert.equal(scoreApiSourcesV2('02', [withoutCompile]), 3);
});

test('m22-2 returns 0 when there is no readable source evidence', () => {
  assert.equal(scoreApiSourcesV2('01', []), 0);
  // A malformed entry parses as empty content, mirroring m22-1 on '' (task 01
  // still requires a compile call).
  assert.equal(scoreApiSourcesV2('01', [undefined]), 2);
});

test('m22-2 TypeScript analysis mirrors m22-1 bands with structured diagnostics', () => {
  assert.equal(analyzeTypeScript(null).score, null);
  assert.equal(analyzeTypeScript({ skipped: true, exitCode: null }).score, null);
  assert.equal(analyzeTypeScript({ exitCode: 0, output: '' }).score, 3);
  assert.equal(analyzeTypeScript({ exitCode: -2, output: 'killed' }).score, 1);
  const two = analyzeTypeScript({ exitCode: 2, output: 'src/app.ts(5,10): error TS2345: Argument of type A\nsrc/main.ts(12,1): error TS2304: Cannot find name x' });
  assert.equal(two.score, 2);
  assert.equal(two.rawCount, 2);
  assert.deepEqual(two.diagnostics.map((d) => [d.code, d.file, d.line, d.column, d.severity]), [
    ['TS2345', 'src/app.ts', 5, 10, 'error'],
    ['TS2304', 'src/main.ts', 12, 1, 'error']
  ]);
  const six = analyzeTypeScript({ exitCode: 2, output: Array(6).fill('src/a.ts(1,1): error TS1005: x').join('\n') });
  assert.equal(six.score, 1);
  assert.equal(six.rawCount, 6);
  const warningOnly = analyzeTypeScript({ exitCode: 1, output: 'warning TS5070: deprecated option' });
  assert.equal(warningOnly.rawCount, 0);
  assert.equal(warningOnly.score, 1);
  assert.equal(warningOnly.diagnostics[0].severity, 'warning');
  const bare = analyzeTypeScript({ exitCode: 1, output: 'error TS5057: Cannot find a tsconfig.json file' });
  assert.equal(bare.diagnostics[0].file, null);
  assert.equal(bare.diagnostics[0].code, 'TS5057');
});

test('m22-2 build classification separates implementation from infrastructure failures', () => {
  assert.equal(classifyBuild(null).score, null);
  assert.equal(classifyBuild({ skipped: true, exitCode: null }).classification, 'unavailable');
  const pass = classifyBuild({ exitCode: 0, output: '' });
  assert.equal(pass.score, 3);
  assert.equal(pass.classification, 'pass');
  assert.equal(pass.timedOut, false);
  assert.equal(pass.output, '');
  const timeout = classifyBuild({ exitCode: 1, output: 'error: build failed', timedOut: true });
  assert.equal(timeout.classification, 'timeout');
  const killed = classifyBuild({ exitCode: -2, output: '', signal: 'SIGKILL' });
  assert.equal(killed.classification, 'timeout');
  assert.equal(killed.score, 1);
  const infra = classifyBuild({ exitCode: 1, output: 'npm ERR! enoent spawn git ENOENT' });
  assert.equal(infra.classification, 'infrastructure-failure');
  const implementation = classifyBuild({ exitCode: 1, output: 'error: build failed' });
  assert.equal(implementation.classification, 'implementation-failure');
  assert.equal(implementation.score, 1);
  const warningOnly = classifyBuild({ exitCode: 1, output: 'warning: large module' });
  assert.equal(warningOnly.score, 2);
  assert.equal(warningOnly.classification, 'implementation-failure');
});

test('m22-2 build matrix covers every required failure class', () => {
  const cases = {
    success: { result: { exitCode: 0, output: 'built in 1s' }, classification: 'pass' },
    typescriptCompilationFailure: { result: { exitCode: 2, output: 'src/app.ts(1,1): error TS2322: bad type' }, classification: 'implementation-failure' },
    missingDependency: { result: { exitCode: 1, output: "Error: Cannot find module 'typescript'" }, classification: 'infrastructure-failure' },
    missingModuleAppRelative: { result: { exitCode: 1, output: "Error: Cannot find module './missing'" }, classification: 'implementation-failure' },
    buildTimeout: { result: { exitCode: 1, output: 'error: build failed', timedOut: true }, classification: 'timeout' },
    signalTermination: { result: { exitCode: -2, output: '', signal: 'SIGTERM' }, classification: 'timeout' },
    processExecutionFailure: { result: { exitCode: null, errorCode: 'ENOENT', output: '' }, classification: 'process-error' },
    infrastructureFailure: { result: { exitCode: 1, output: 'npm ERR! enoent ENOENT: no such file or directory' }, classification: 'infrastructure-failure' },
    warningOnlySuccess: { result: { exitCode: 1, output: 'warning: chunk size limit exceeded' }, classification: 'implementation-failure' },
    skipped: { result: { skipped: true, exitCode: null }, classification: 'unavailable' }
  };
  for (const [name, { result, classification }] of Object.entries(cases)) {
    const actual = classifyBuild(result);
    assert.equal(actual.classification, classification, `${name}: classification`);
    // Numeric parity with the frozen production scorer on the same result.
    assert.equal(actual.score, scoreBuild(result), `${name}: score parity with m22-1`);
  }
  assert.equal(classifyBuild(cases.warningOnlySuccess.result).score, 2);
  assert.equal(classifyBuild(cases.typescriptCompilationFailure.result).score, 1);
  assert.equal(classifyBuild(cases.processExecutionFailure.result).score, null);
});

test('m22-2 scoreTaskV2 mirrors the untouched-template semantics', () => {
  const untouched = scoreTaskV2({ taskId: '01', sourceFiles: [{ path: 'app.ts', content: 'const x = 1;' }], sourceModified: false });
  assert.deepEqual(untouched, { taskId: '01', api: 0, typescript: null, build: null, total: 0, maxScore: 3, sourceModified: false });
});

test('m22-2 scoreTaskV2 composes api, typecheck, and build bands', () => {
  const task = {
    taskId: '01',
    sourceFiles: [{ path: 'app.ts', content: `import { streetui, compile } from 'streetui';
const app = streetui.app({ name: 'demo' });
export const compiled = compile(app);` }],
    sourceModified: true,
    typecheckResult: { exitCode: 0, output: '' },
    buildResult: { exitCode: 0, output: '' }
  };
  const result = scoreTaskV2(task);
  assert.equal(result.api, 3);
  assert.equal(result.typescript, 3);
  assert.equal(result.build, 3);
  assert.equal(result.total, 9);
  assert.equal(result.maxScore, 9);
});

test('SCORER_V2_VERSION is m22-2', () => {
  assert.equal(SCORER_V2_VERSION, 'm22-2');
});
