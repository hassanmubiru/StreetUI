import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSimScript, runSimulation } from './simulator.mjs';

test('simulation parser captures tool calls, errors, and exit status', () => {
  const result = parseSimScript(`READ [src/app.ts] existing source
WRITE [src/app.ts]
EXEC npm run build
ERROR simulated compiler error
EXIT 2`);
  assert.equal(result.simulated, true);
  assert.equal(result.events.length, 4);
  assert.equal(result.exitCode, 2);
  assert.equal(result.stderr, 'simulated compiler error');
  assert.match(result.stdout, /WRITE src\/app.ts \[simulated\]/);
});

test('task 01 simulation uses its committed task script', async () => {
  const result = await runSimulation('01', '', 'Create an app');
  assert.equal(result.simulated, true);
  assert.equal(result.events.length, 6);
  assert.equal(result.exitCode, 0);
  assert.doesNotMatch(result.stdout, /Agent completed task successfully/);
});

test('unknown tasks use an explicitly simulated generic fixture', async () => {
  const result = await runSimulation('99', '', 'Prompt');
  assert.equal(result.simulated, true);
  assert.match(result.stdout, /no task script found/);
  assert.doesNotMatch(result.stdout, /successfully/);
});
