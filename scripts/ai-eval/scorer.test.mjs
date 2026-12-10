import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreApiCorrectness, scoreTypeScript, scoreBuild } from './scorer.mjs';

const resultsDir = join(dirname(fileURLToPath(import.meta.url)), 'results');
mkdirSync(resultsDir, { recursive: true });

function sourceFile(t, source) {
  const dir = mkdtempSync(join(resultsDir, 'scorer-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'app.ts');
  writeFileSync(file, source);
  return [file];
}

test('API scorer accepts the public DSL and TypeScript generics', (t) => {
  const files = sourceFile(t, `import { streetui, compile } from 'streetui';
interface CardProps<T> { value: T; }
const app = streetui.app({ name: 'demo' });
export const compiled = compile(app);`);
  assert.equal(scoreApiCorrectness('01', files), 3);
});

test('API scorer does not require compile for component test tasks', (t) => {
  const files = sourceFile(t, `import { render } from 'streetui/testing';
const result = render(component);`);
  assert.equal(scoreApiCorrectness('09', files), 3);
});

test('API scorer rejects internal packages and JSX', (t) => {
  const internal = sourceFile(t, `import { compile } from '@streetui/compiler';\ncompile(app);`);
  assert.equal(scoreApiCorrectness('01', internal), 1);
  const jsx = sourceFile(t, `export const App = () => <div className="app">text</div>;`);
  assert.equal(scoreApiCorrectness('01', jsx), 1);
});

test('API scorer requires compile where the task requires it', (t) => {
  const files = sourceFile(t, `import { streetui } from 'streetui';\nconst app = streetui.app({ name: 'demo' });`);
  assert.equal(scoreApiCorrectness('01', files), 2);
});

test('API scorer returns zero when there is no readable source evidence', () => {
  assert.equal(scoreApiCorrectness('01', []), 0);
});

test('TypeScript scoring distinguishes passes, code errors, and skipped checks', () => {
  assert.equal(scoreTypeScript({ skipped: true, exitCode: null }), null);
  assert.equal(scoreTypeScript({ exitCode: 0, output: '' }), 3);
  assert.equal(scoreTypeScript({ exitCode: 1, output: 'error TS1005\nerror TS2000' }), 2);
  assert.equal(scoreTypeScript({ exitCode: 1, output: Array(6).fill('error TS1005').join('\n') }), 1);
  assert.equal(scoreTypeScript({ exitCode: 1, output: 'tool failed before compilation' }), 1);
});

test('Build scoring distinguishes passes, warnings, failures, and skipped checks', () => {
  assert.equal(scoreBuild({ skipped: true, exitCode: null }), null);
  assert.equal(scoreBuild({ exitCode: 0, output: '' }), 3);
  assert.equal(scoreBuild({ exitCode: 1, output: 'warning: large module' }), 2);
  assert.equal(scoreBuild({ exitCode: 1, output: 'error: build failed' }), 1);
});
