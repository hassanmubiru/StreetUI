import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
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
  const { files } = reconstructProject({
    targetDir: target,
    sourceFiles: [
      { path: 'app.ts', content: 'export const app = 1;\n' },
      { path: 'main.ts', content: 'export const main = 1;\n' }
    ]
  });
  assert.deepEqual(files, ['app.ts', 'main.ts']);
  assert.equal(readFileSync(join(target, 'src/app.ts'), 'utf8'), 'export const app = 1;\n');
  // Template files not overridden by the recording are preserved.
  assert.ok(existsSync(join(target, 'index.html')));
  assert.ok(existsSync(join(target, 'package.json')));
  assert.ok(existsSync(join(target, 'src/server.ts')));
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

test('tasks with no runtime criteria are UNVERIFIABLE without execution', async (t) => {
  const result = await verifyTaskRuntime({ taskId: '09', sourceFiles: [], engine: 'chromium', evidenceDir: tempDir(t, 'runtime-09-') });
  assert.equal(result.status, 'UNVERIFIABLE');
  assert.match(result.reason, /no runtime criteria/);
  assert.equal(result.checks.length, 0);
  assert.deepEqual(RUNTIME_CHECKS['09'], []);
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
