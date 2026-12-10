import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnProcess } from './harness.mjs';

const evalDir = dirname(fileURLToPath(import.meta.url));
const resultsDir = join(evalDir, 'results');
mkdirSync(resultsDir, { recursive: true });

test('spawnProcess returns command output without leaving a timeout handle', async () => {
  const result = await spawnProcess(process.execPath, ['-e', 'process.stdout.write("ok")'], evalDir, '', 1000);
  assert.equal(result.exitCode, 0);
  assert.equal(result.stdout, 'ok');
});

test('spawnProcess reports unavailable commands as blocked', async () => {
  const result = await spawnProcess('streetui-command-that-does-not-exist', [], evalDir, '', 1000);
  assert.equal(result.exitCode, -1);
  assert.equal(result.errorCode, 'ENOENT');
});

test('fast simulation produces a complete machine-readable smoke report', async (t) => {
  const tempDir = mkdtempSync(join(resultsDir, 'harness-test-'));
  t.after(() => rmSync(tempDir, { recursive: true, force: true }));
  const output = join(tempDir, 'report.json');
  const harness = join(evalDir, 'harness.mjs');
  const result = await spawnProcess(process.execPath, [harness, '--mode', 'sim', '--tasks', '01,02', '--skip-verify', '--output', output], evalDir, '', 10000);
  assert.equal(result.exitCode, 0, result.stderr);
  const report = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(report.results.length, 2);
  assert.equal(report.summary.maxScore, 6);
  assert.equal(report.summary.maxTs, 0);
  assert.equal(report.summary.maxBuild, 0);
  assert.ok(report.results.every((entry) => entry.status === 'SCORED'));
  assert.match(result.stdout, /infrastructure smoke test only/);
});

test('recorded mode fails explicitly instead of fabricating a run', async () => {
  const harness = join(evalDir, 'harness.mjs');
  const result = await spawnProcess(process.execPath, [harness, '--mode', 'recorded'], evalDir, '', 1000);
  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /Recorded mode is not implemented/);
});
