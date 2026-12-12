import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeRecordings, DIMENSIONS } from './bench.mjs';

function recording({ label = 'skills-r1', condition = 'skills', tasks } = {}) {
  return {
    file: `${label}.json`,
    label,
    schema: 'streetui-ai-eval-recording/v2',
    mode: 'live',
    agent: { id: 'codex', condition, cliVersion: '0.177.1', model: 'gpt-6.2-sol' },
    provenance: { condition },
    tasks: tasks ?? [
      { taskId: '01', sourceModified: true, sourceFiles: [{ path: 'app.ts', content: 'import { streetui, compile } from \'streetui\';\nconst app = streetui.app({ name: \'x\' });\nexport const compiled = compile(app);' }], typecheckResult: { exitCode: 0, output: '' }, buildResult: { exitCode: 0, output: '' }, agentResult: { exitCode: 0, events: [] } },
      { taskId: '02', sourceModified: true, sourceFiles: [], typecheckResult: { exitCode: 0, output: '' }, buildResult: { exitCode: 0, output: '' }, agentResult: { blockedReason: 'quota-exhausted', exitCode: 1, events: [] } }
    ]
  };
}

test('blocked agent invocations are never counted as scored evaluations', () => {
  const { summaries, taskRows } = summarizeRecordings([recording()]);
  const group = summaries[0];
  assert.equal(group.tasksScored, 1);
  assert.equal(group.blockedTasks, 1);
  const blockedRow = taskRows.find((row) => row.taskId === '02');
  assert.equal(blockedRow.status, 'agent-blocked');
  assert.equal(blockedRow.blockedReason, 'quota-exhausted');
  assert.equal(blockedRow.total, undefined);
});

test('criteria and behavioural dimensions merge from calibration without blending', () => {
  const calibration = {
    recordings: [{
      label: 'skills-r1',
      taskRows: [{
        taskId: '01',
        criteriaSummary: { total: 8, PASS: 5, FAIL: 2, UNVERIFIABLE: 1 },
        runtime: [{ engine: 'chromium', status: 'PARTIAL', checks: [{ id: 'initial-render', status: 'PASS' }, { id: 'ssr-entry', status: 'UNVERIFIABLE' }] }]
      }]
    }]
  };
  const { taskRows, criteriaCoverage, behavioralCoverage } = summarizeRecordings([recording()], calibration);
  const row = taskRows.find((entry) => entry.taskId === '01');
  assert.deepEqual(row.taskCriteria, { total: 8, PASS: 5, FAIL: 2, UNVERIFIABLE: 1 });
  assert.deepEqual(row.behavioral, [{ engine: 'chromium', status: 'PARTIAL', checks: { 'initial-render': 'PASS', 'ssr-entry': 'UNVERIFIABLE' } }]);
  // The implementation score stays its own dimension.
  assert.equal(row.maxScore, 9);
  assert.deepEqual(criteriaCoverage, { PASS: 5, FAIL: 2, UNVERIFIABLE: 1 });
  assert.deepEqual(behavioralCoverage, { PARTIAL: 1 });
});

test('skills delta is computed per agent from paired conditions', () => {
  const skills = recording({ label: 'skills-r1', condition: 'skills' });
  const noSkills = recording({ label: 'no-skills-r1', condition: 'no-skills' });
  const { skillsDelta } = summarizeRecordings([skills, noSkills]);
  assert.equal(skillsDelta.length, 1);
  assert.equal(skillsDelta[0].agent, 'codex');
  assert.equal(skillsDelta[0].delta, 0);
});

test('dimensions are documented and separate', () => {
  assert.deepEqual(Object.keys(DIMENSIONS).sort(), ['behavioral', 'implementation', 'taskCriteria']);
  for (const dimension of Object.values(DIMENSIONS)) {
    assert.ok(dimension.source);
    assert.ok(dimension.meaning);
  }
  assert.ok(DIMENSIONS.taskCriteria.values.includes('UNVERIFIABLE'));
  assert.ok(DIMENSIONS.behavioral.values.includes('BLOCKED'));
});
