import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildComparison, spawnProcess } from './harness.mjs';
import { TASK_SET_HASH_SCHEMA, canonicalTaskSetHash } from './task-identity.mjs';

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

test('recorded mode requires an explicit recording instead of fabricating a run', async () => {
  const harness = join(evalDir, 'harness.mjs');
  const result = await spawnProcess(process.execPath, [harness, '--mode', 'recorded'], evalDir, '', 1000);
  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /Recorded mode requires --replay/);
});

test('recorded replay reproduces scores without running an agent or verification', async (t) => {
  const tempDir = mkdtempSync(join(resultsDir, 'replay-test-'));
  t.after(() => rmSync(tempDir, { recursive: true, force: true }));
  const harness = join(evalDir, 'harness.mjs');
  const recording = join(tempDir, 'recording.json');
  const originalOutput = join(tempDir, 'original.json');
  const replayOutput = join(tempDir, 'replay.json');
  const original = await spawnProcess(process.execPath, [harness, '--mode', 'sim', '--tasks', '01', '--skip-verify', '--recording', recording, '--output', originalOutput], evalDir, '', 10000);
  assert.equal(original.exitCode, 0, original.stderr);
  const replay = await spawnProcess(process.execPath, [harness, '--mode', 'recorded', '--replay', recording, '--tasks', '01', '--output', replayOutput], evalDir, '', 10000);
  assert.equal(replay.exitCode, 0, replay.stderr);
  const before = JSON.parse(readFileSync(originalOutput, 'utf8'));
  const after = JSON.parse(readFileSync(replayOutput, 'utf8'));
  assert.equal(after.mode, 'recorded');
  assert.equal(after.results[0].status, 'REPLAYED');
  assert.deepEqual(after.results[0].scoreResult, before.results[0].scoreResult);
  assert.match(replay.stdout, /offline re-score of recorded evidence/);
  assert.doesNotMatch(replay.stdout, /  sim:/);
  const recordingJson = JSON.parse(readFileSync(recording, 'utf8'));
  assert.equal(recordingJson.schema, 'streetui-ai-eval-recording/v2');
  assert.equal(typeof recordingJson.agent, 'object');
  assert.match(recordingJson.provenance.taskSetHash, /^[A-Za-z0-9_-]+$/);
  assert.equal(recordingJson.provenance.taskSetHashSchema, TASK_SET_HASH_SCHEMA);
  assert.equal(recordingJson.provenance.taskSetHash, canonicalTaskSetHash(join(evalDir, 'tasks'), join(evalDir, '../..')));
  assert.match(recordingJson.provenance.taskSetHashLegacy, /^[A-Za-z0-9_-]+$/);
  assert.match(recordingJson.provenance.skillRevision, /^[A-Za-z0-9_-]+$/);
  assert.match(recordingJson.provenance.scorerVersion, /^m22-\d+$/);
});

test('live mode rejects skipped verification for final measurements', async () => {
  const harness = join(evalDir, 'harness.mjs');
  const result = await spawnProcess(process.execPath, [harness, '--mode', 'live', '--skip-verify', '--tasks', '01'], evalDir, '', 2000);
  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /full verification/);
});

test('recorded replay rejects tasks absent from the recording', async (t) => {
  const tempDir = mkdtempSync(join(resultsDir, 'replay-missing-'));
  t.after(() => rmSync(tempDir, { recursive: true, force: true }));
  const recording = join(tempDir, 'recording.json');
  writeFileSync(recording, JSON.stringify({ schema: 'streetui-ai-eval-recording/v1', tasks: [] }));
  const harness = join(evalDir, 'harness.mjs');
  const result = await spawnProcess(process.execPath, [harness, '--mode', 'recorded', '--replay', recording, '--tasks', '01'], evalDir, '', 1000);
  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /Task 01 is not present in the recording/);
});

test('recorded replay rejects malformed source evidence', async (t) => {
  const tempDir = mkdtempSync(join(resultsDir, 'replay-invalid-'));
  t.after(() => rmSync(tempDir, { recursive: true, force: true }));
  const recording = join(tempDir, 'recording.json');
  writeFileSync(recording, JSON.stringify({ tasks: [{ taskId: '01', agentResult: {}, typecheckResult: {}, buildResult: {}, sourceFiles: [{ path: 'app.ts' }] }] }));
  const harness = join(evalDir, 'harness.mjs');
  const result = await spawnProcess(process.execPath, [harness, '--mode', 'recorded', '--replay', recording, '--tasks', '01'], evalDir, '', 1000);
  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /malformed source evidence/);
});

test('recorded replay accepts offline-rescored entries with stored scores', async (t) => {
  const tempDir = mkdtempSync(join(resultsDir, 'replay-rescored-'));
  t.after(() => rmSync(tempDir, { recursive: true, force: true }));
  const recording = join(tempDir, 'recording.json');
  const output = join(tempDir, 'replay.json');
  const stored = { taskId: '05', api: 3, typescript: 2, build: 3, total: 8, maxScore: 9, sourceModified: true };
  writeFileSync(recording, JSON.stringify({
    schema: 'streetui-ai-eval-recording/v2',
    tasks: [{
      taskId: '05',
      agentResult: { exitCode: 0, events: [] },
      sourceFiles: [{ path: 'app.ts', content: 'import { streetui } from \'streetui\';' }],
      sourceModified: true,
      scoreResult: stored,
      rescored: true
    }]
  }));
  const harness = join(evalDir, 'harness.mjs');
  const result = await spawnProcess(process.execPath, [harness, '--mode', 'recorded', '--replay', recording, '--tasks', '05', '--output', output], evalDir, '', 10000);
  assert.equal(result.exitCode, 0, result.stderr);
  const replay = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(replay.results[0].scoreResult.total, 8);
  assert.equal(replay.results[0].scoreResult.maxScore, 9);
  assert.match(result.stdout, /stored/);
});

test('compare mode produces per-agent summaries in simulation', async (t) => {
  const tempDir = mkdtempSync(join(resultsDir, 'compare-test-'));
  t.after(() => rmSync(tempDir, { recursive: true, force: true }));
  const output = join(tempDir, 'compare.json');
  const harness = join(evalDir, 'harness.mjs');
  const result = await spawnProcess(process.execPath, [harness, '--mode', 'sim', '--compare', 'claude,copilot', '--tasks', '01', '--skip-verify', '--output', output], evalDir, '', 10000);
  assert.equal(result.exitCode, 0, result.stderr);
  const report = JSON.parse(readFileSync(output, 'utf8'));
  assert.deepEqual(report.agents, ['claude', 'copilot']);
  assert.equal(report.comparison.length, 2);
  assert.equal(report.runs.length, 2);
  assert.ok(report.comparison.every((entry) => entry.scored === 1 && entry.blocked === 0));
  assert.match(result.stdout, /=== Agent Comparison ===/);
});

test('comparison rows preserve blocked agents without scoring them', () => {
  const comparison = buildComparison([{
    agent: 'claude',
    results: [{ status: 'BLOCKED' }],
    summary: { scored: 0, totalScore: 0, maxScore: 0, totalApi: 0, totalTs: 0, totalBuild: 0 }
  }]);
  assert.deepEqual(comparison, [{ agent: 'claude', condition: undefined, evidence: 'blocked', scored: 0, blocked: 1, totalScore: 0, maxScore: 0, api: 0, typescript: 0, build: 0 }]);
});
