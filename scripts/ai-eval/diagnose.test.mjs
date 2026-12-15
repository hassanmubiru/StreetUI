import test from 'node:test';
import assert from 'node:assert/strict';
import { FAILURE_PHASES, classifyAgentFailure, isBlockedResult } from './diagnose.mjs';

test('every phase is declared', () => {
  assert.deepEqual([...FAILURE_PHASES].sort(), [
    'auth', 'backend-latency', 'cli-process', 'evaluation-timeout-config',
    'model-unavailable', 'quota', 'tool-execution', 'unknown'
  ]);
});

test('Claude quota block classifies as quota, not as a task failure', () => {
  const result = { exitCode: 1, stdout: 'Credit balance is too low\n', stderr: '', timedOut: false, blockedReason: 'quota-exhausted' };
  const diagnosis = classifyAgentFailure(result);
  assert.equal(diagnosis.phase, 'quota');
  assert.equal(diagnosis.timedOut, false);
  assert.equal(isBlockedResult(result), true);
});

test('Copilot model-unavailable classifies from stderr', () => {
  const result = { exitCode: 1, stdout: '', stderr: 'Execution failed: Model "claude-opus-4.5" is not available.\nAI Credits 0', timedOut: false };
  assert.equal(classifyAgentFailure(result).phase, 'model-unavailable');
});

test('pure quota text without a model string is quota', () => {
  const result = { exitCode: 1, stdout: '', stderr: 'Credit balance is too low', timedOut: false };
  assert.equal(classifyAgentFailure(result).phase, 'quota');
});

test('auth failures classify as auth', () => {
  assert.equal(classifyAgentFailure({ exitCode: 1, stdout: '', stderr: 'not logged in', timedOut: false }).phase, 'auth');
});

test('a timeout with API timeout markers is backend latency', () => {
  const result = { exitCode: -2, stdout: '', stderr: 'failed to refresh available models: request timed out\nTimed out after 120000ms', timedOut: true };
  const diagnosis = classifyAgentFailure(result, { timeoutMs: 600000, durationMs: 120000 });
  assert.equal(diagnosis.phase, 'backend-latency');
});

test('hitting the configured limit with no signal is evaluation-timeout-config', () => {
  const result = { exitCode: -2, stdout: 'partial output', stderr: 'Timed out after 600000ms', timedOut: true };
  const diagnosis = classifyAgentFailure(result, { timeoutMs: 600000, durationMs: 600100 });
  assert.equal(diagnosis.phase, 'evaluation-timeout-config');
});

test('a shorter timeout with no signal stays unknown', () => {
  const result = { exitCode: -2, stdout: '', stderr: '', timedOut: true };
  const diagnosis = classifyAgentFailure(result, { timeoutMs: 600000, durationMs: 30000 });
  assert.equal(diagnosis.phase, 'unknown');
});

test('tool errors classify as tool-execution', () => {
  const result = { exitCode: 1, stdout: 'exec npm run build\ncommand failed: permission denied', stderr: '', timedOut: false };
  assert.equal(classifyAgentFailure(result).phase, 'tool-execution');
});

test('a missing CLI is cli-process', () => {
  assert.equal(classifyAgentFailure({ exitCode: null, errorCode: 'ENOENT', stdout: '', stderr: '' }).phase, 'cli-process');
  assert.equal(classifyAgentFailure({ exitCode: 127, stdout: '', stderr: 'command not found: claude' }).phase, 'cli-process');
});

test('missing input is unknown rather than a guess', () => {
  assert.equal(classifyAgentFailure(null).phase, 'unknown');
});
