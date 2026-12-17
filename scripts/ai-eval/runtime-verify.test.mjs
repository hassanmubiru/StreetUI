import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { RUNTIME_CHECKS, sanitizeSourcePath, reconstructProject, ensureClientEntry, resolveBrowserSupport, verifyTaskRuntime } from './runtime-verify.mjs';

const evalDir = dirname(fileURLToPath(import.meta.url));
const resultsDir = join(evalDir, 'results');
mkdirSync(resultsDir, { recursive: true });

function tempDir(t, prefix) {
  const dir = mkdtempSync(join(resultsDir, prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('source paths are sanitized against escapes', () => {
  assert.equal(sanitizeSourcePath('app.ts'), 'app.ts');
  assert.equal(sanitizeSourcePath('nested/app.ts'), 'nested/app.ts');
  assert.throws(() => sanitizeSourcePath('/etc/passwd'), /absolute/);
  assert.throws(() => sanitizeSourcePath('../escape.ts'), /escapes/);
  assert.throws(() => sanitizeSourcePath('a/../../b.ts'), /escapes/);
  assert.throws(() => sanitizeSourcePath(''), /empty/);
});

test('applications are reconstructed from recorded sources plus the frozen template', (t) => {
  const target = join(tempDir(t, 'runtime-reconstruct-'), 'project');
  const { files, skipped } = reconstructProject({
    targetDir: target,
    sourceFiles: [
      { path: 'app.ts', content: 'export const app = 1;\n' },
      { path: 'main.ts', content: 'export const main = 1;\n' },
      { path: 'src/extra.ts', content: 'export const extra = 1;\n' },
      { path: 'public/icon.svg', content: '<svg></svg>\n' },
      { path: '../escape.ts', content: 'nope\n' }
    ]
  });
  // Legacy src-relative entries land under src/, root-relative entries keep
  // their location, and unsafe paths are skipped, not written.
  assert.deepEqual(files, ['public/icon.svg', 'src/app.ts', 'src/extra.ts', 'src/main.ts']);
  assert.deepEqual(skipped.map((entry) => entry.path), ['../escape.ts']);
  assert.equal(readFileSync(join(target, 'src/app.ts'), 'utf8'), 'export const app = 1;\n');
  assert.equal(readFileSync(join(target, 'public/icon.svg'), 'utf8'), '<svg></svg>\n');
  // Template files not overridden by the recording are preserved.
  assert.ok(existsSync(join(target, 'index.html')));
  assert.ok(existsSync(join(target, 'package.json')));
  assert.ok(existsSync(join(target, 'src/server.ts')));
});

test('reconstruction verifies recorded sha256 hashes and drops tampered files', (t) => {
  const target = join(tempDir(t, 'runtime-hash-'), 'project');
  const good = Buffer.from('export const ok = 1;\n');
  const { files, skipped, hashesVerified } = reconstructProject({
    targetDir: target,
    sourceFiles: [
      { path: 'ok.ts', content: good.toString('utf8'), encoding: 'utf8', sha256: createHash('sha256').update(good).digest('hex') },
      { path: 'tampered.ts', content: 'changed', encoding: 'utf8', sha256: '0'.repeat(64) }
    ]
  });
  assert.deepEqual(files, ['src/ok.ts']);
  assert.equal(hashesVerified, 2);
  assert.deepEqual(skipped.map((entry) => [entry.path, entry.reason]), [['tampered.ts', 'sha256-mismatch']]);
});

test('reconstruction never depends on the original agent directory', (t) => {
  const a = join(tempDir(t, 'runtime-a-'), 'project');
  const b = join(tempDir(t, 'runtime-b-'), 'project');
  const sourceFiles = [{ path: 'app.ts', content: 'export const x = 1;\n' }];
  reconstructProject({ sourceFiles, targetDir: a });
  reconstructProject({ sourceFiles, targetDir: b });
  assert.equal(readFileSync(join(a, 'src/app.ts'), 'utf8'), readFileSync(join(b, 'src/app.ts'), 'utf8'));
});

test('the client entry is injected once into the template index.html', (t) => {
  const target = join(tempDir(t, 'runtime-entry-'), 'project');
  reconstructProject({ sourceFiles: [], targetDir: target });
  assert.equal(ensureClientEntry(target), true);
  assert.equal(ensureClientEntry(target), false);
  const html = readFileSync(join(target, 'index.html'), 'utf8');
  assert.equal((html.match(/data-runtime-entry/g) ?? []).length, 1);
  assert.match(html, /src="\/src\/main\.ts"/);
});

test('a missing browser is BLOCKED, never PASS', async (t) => {
  const out = tempDir(t, 'runtime-blocked-');
  const support = await resolveBrowserSupport('not-an-engine');
  assert.equal(support.ok, false);
  const result = await verifyTaskRuntime({ taskId: '01', sourceFiles: [], engine: 'not-an-engine', evidenceDir: out });
  assert.equal(result.status, 'BLOCKED');
  assert.ok(result.checks.length > 0);
  assert.ok(result.checks.every((check) => check.status === 'BLOCKED'));
  // Runtime evidence is preserved even for blocked runs.
  const evidence = JSON.parse(readFileSync(join(out, 'runtime-task-01.json'), 'utf8'));
  assert.equal(evidence.status, 'BLOCKED');
  assert.equal(evidence.actualEngine, null);
});

test('an unexecuted test suite is UNVERIFIABLE, never PASS', async (t) => {
  const result = await verifyTaskRuntime({ taskId: '09', sourceFiles: [], engine: 'chromium', evidenceDir: tempDir(t, 'runtime-09-') });
  const check = result.checks.find((entry) => entry.id === 'test-runner');
  assert.equal(check.status, 'UNVERIFIABLE');
  assert.equal(check.evidence.reason, 'no-test-file');
  assert.notEqual(result.status, 'VERIFIED');
});

test('runtime evidence records engine identity and check outcomes', async (t) => {
  const out = tempDir(t, 'runtime-exec-');
  const support = await resolveBrowserSupport('chromium');
  const result = await verifyTaskRuntime({ taskId: '01', sourceFiles: [], engine: 'chromium', evidenceDir: out });
  if (!support.ok) {
    assert.equal(result.status, 'BLOCKED');
    assert.match(result.reason, /Playwright|binary|dependencies/);
    return;
  }
  // The untouched template renders a placeholder, so the render check must
  // have actually executed against a real engine.
  assert.ok(['VERIFIED', 'PARTIAL'].includes(result.status), `unexpected status ${result.status}: ${result.reason ?? ''}`);
  assert.equal(result.actualEngine, 'chromium');
  assert.match(result.browserVersion, /\d+\./);
  const initial = result.checks.find((check) => check.id === 'initial-render');
  assert.equal(initial.status, 'PASS');
  const evidence = JSON.parse(readFileSync(join(out, 'runtime-task-01.json'), 'utf8'));
  assert.equal(evidence.actualEngine, 'chromium');
  assert.ok(evidence.checks.some((check) => check.status === 'PASS'));
});

test('cross-browser execution reports per-engine identity or BLOCKED', async (t) => {
  const out = tempDir(t, 'runtime-engines-');
  for (const engine of ['chromium', 'firefox', 'webkit']) {
    const support = await resolveBrowserSupport(engine);
    const result = await verifyTaskRuntime({ taskId: '01', sourceFiles: [], engine, evidenceDir: join(out, engine) });
    if (!support.ok) {
      assert.equal(result.status, 'BLOCKED', `${engine} must be BLOCKED`);
      assert.ok(result.checks.every((check) => check.status === 'BLOCKED'), engine);
      continue;
    }
    assert.equal(result.requestedEngine, engine);
    assert.equal(result.actualEngine, engine);
    assert.ok(result.browserVersion, `${engine} records a real browser version`);
    assert.notEqual(result.status, 'BLOCKED', engine);
    const initial = result.checks.find((check) => check.id === 'initial-render');
    assert.equal(initial.status, 'PASS', `${engine} renders the template app`);
  }
});

test('server rendering and hydration checks execute against the template app', async (t) => {
  const out = tempDir(t, 'runtime-ssr-');
  const support = await resolveBrowserSupport('chromium');
  const result = await verifyTaskRuntime({ taskId: '08', sourceFiles: [], engine: 'chromium', evidenceDir: out });
  if (!support.ok) {
    assert.equal(result.status, 'BLOCKED');
    return;
  }
  const byId = Object.fromEntries(result.checks.map((check) => [check.id, check.status]));
  assert.equal(result.buildForSsr, 'succeeded');
  assert.equal(byId['ssr-entry'], 'PASS');
  // Hydration checks must execute: the template mounts instead of adopting
  // markup, so their outcome is honestly FAIL/UNVERIFIABLE, never missing.
  assert.ok(byId['hydration-adopts-markup'] === 'FAIL' || byId['hydration-adopts-markup'] === 'UNVERIFIABLE');
  assert.ok(byId['no-duplicate-stylesheet'] === 'FAIL' || byId['no-duplicate-stylesheet'] === 'UNVERIFIABLE');
});

test('test-runner executes the agent suite and reports assertions', async (t) => {
  const passing = [
    { path: 'counter.test.ts', content: `import { describe, it, expect } from 'vitest';
import { signal } from 'streetui';
describe('counter', () => {
  it('increments', () => {
    const count = signal(0);
    count.set(count.get() + 1);
    expect(count.get()).toBe(1);
  });
});` }
  ];
  const result = await verifyTaskRuntime({ taskId: '09', sourceFiles: passing, engine: 'chromium', evidenceDir: tempDir(t, 'runtime-runner-') });
  const check = result.checks.find((entry) => entry.id === 'test-runner');
  assert.ok(check, 'test-runner check executes');
  assert.equal(check.status, 'PASS', JSON.stringify(check.evidence).slice(0, 600));

  const failing = [
    { path: 'counter.test.ts', content: `import { describe, it, expect } from 'vitest';
describe('counter', () => {
  it('fails', () => {
    expect(1).toBe(2);
  });
});` }
  ];
  const failed = await verifyTaskRuntime({ taskId: '09', sourceFiles: failing, engine: 'chromium' });
  const failedCheck = failed.checks.find((entry) => entry.id === 'test-runner');
  assert.equal(failedCheck.status, 'FAIL');
  assert.equal(failedCheck.evidence.failedAssertion, true);
});

test('hydration negative control: replaced server descendant is detected', async (t) => {
  // A source whose client entry rebuilds the container (replacing the marked
  // server child) must FAIL the adoption check — proving the check detects
  // replacement rather than passing unconditionally.
  const replacingSources = [
    { path: 'app.ts', content: `import { streetui, compile } from 'streetui';\nconst app = streetui.app({ name: 'rebuild' });\napp.page('home', (page) => { page.text('rebuilt'); });\nexport const compiled = compile(app);` },
    { path: 'main.ts', content: `import { BrowserDOMAdapter, createRenderer } from 'streetui';\nimport { compiled } from './app';\n// Deliberately REPLACES the container content (not hydration): the marked\n// server descendant is destroyed.\nconst container = document.getElementById('app')!;\ncontainer.replaceChildren();\ncreateRenderer({ domAdapter: new BrowserDOMAdapter() }).mount(compiled, container);` },
    { path: 'server.ts', content: `import { renderToString } from 'streetui/server';\nimport { compiled } from './app';\nconsole.log(\`<div id="app">\${renderToString(compiled)}</div>\`);` }
  ];
  const support = await resolveBrowserSupport('chromium');
  const result = await verifyTaskRuntime({ taskId: '08', sourceFiles: replacingSources, engine: 'chromium', evidenceDir: tempDir(t, 'runtime-negctl-') });
  if (!support.ok) {
    assert.equal(result.status, 'BLOCKED');
    return;
  }
  const check = result.checks.find((entry) => entry.id === 'hydration-adopts-markup');
  assert.equal(check.status, 'FAIL');
  assert.equal(check.evidence.descendantSameNode, false);
});

test('hydration descendant identity passes on the real M28 task-08 recording', async (t) => {
  const { readFileSync } = await import('node:fs');
  const recordingPath = join(evalDir, '../../benchmarks/results/ai-eval/m28/recordings/m28-codex-skills-baseline-r1.json');
  if (!existsSync(recordingPath)) t.skip('M28 recordings not present on this machine');
  const entry = JSON.parse(readFileSync(recordingPath, 'utf8')).tasks.find((task) => task.taskId === '08');
  const support = await resolveBrowserSupport('chromium');
  const result = await verifyTaskRuntime({ taskId: '08', sourceFiles: entry.sourceFiles, engine: 'chromium', evidenceDir: tempDir(t, 'runtime-desc-') });
  if (!support.ok) {
    assert.equal(result.status, 'BLOCKED');
    return;
  }
  const check = result.checks.find((entry) => entry.id === 'hydration-adopts-markup');
  assert.equal(check.status, 'PASS', JSON.stringify(check.evidence).slice(0, 400));
  assert.equal(check.evidence.descendantSameNode, true);
  assert.equal(check.evidence.descendantAttributeSurvived, true);
});

test('task-09 semantics: suite-not-collected is FAIL with machine-readable semantics', async (t) => {
  // A test file that vitest collects but registers no executable suite in.
  const sources = [
    { path: 'counter.test.ts', content: `import { describe, it, expect } from 'vitest';
// Only comments — no registered tests.
describe('counter', () => {});` }
  ];
  const result = await verifyTaskRuntime({ taskId: '09', sourceFiles: sources, engine: 'chromium', evidenceDir: tempDir(t, 'runtime-sem-') });
  const check = result.checks.find((entry) => entry.id === 'test-runner');
  const support = await resolveBrowserSupport('chromium');
  if (!support.ok) {
    assert.equal(check.evidence.semantics, 'execution-blocked');
    return;
  }
  assert.equal(check.status, 'FAIL');
  assert.equal(check.evidence.semantics, 'suite-not-collected');
});

test('task-09 semantics: node:test suites execute via node --test', async (t) => {
  const sources = [
    { path: 'counter.test.ts', content: `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signal } from 'streetui';
test('signal set updates value', () => {
  const count = signal(0);
  count.set(count.get() + 1);
  assert.equal(count.get(), 1);
});` }
  ];
  const result = await verifyTaskRuntime({ taskId: '09', sourceFiles: sources, engine: 'chromium' });
  const check = result.checks.find((entry) => entry.id === 'test-runner');
  const support = await resolveBrowserSupport('chromium');
  if (!support.ok) {
    assert.equal(check.evidence.semantics, 'execution-blocked');
    return;
  }
  assert.equal(check.status, 'PASS', JSON.stringify(check.evidence).slice(0, 500));
  assert.equal(check.evidence.runner, 'node --test');
  assert.equal(check.evidence.semantics, 'suite-passed');
});
