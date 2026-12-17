import test from 'node:test';
import assert from 'node:assert/strict';
import { auditCalibration, auditBenchmark } from './benchmark-audit.mjs';

const calibration = {
  recordings: [
    { label: 'a', taskRows: [
      { taskId: '01', criteriaSummary: { total: 8, PASS: 5, FAIL: 2, UNVERIFIABLE: 1 }, runtime: [{ engine: 'chromium', status: 'PARTIAL' }] },
      { taskId: '02', criteriaSummary: { total: 6, PASS: 4, FAIL: 1, UNVERIFIABLE: 1 }, runtime: [] }
    ] },
    { label: 'b', taskRows: [
      { taskId: '01', criteriaSummary: { total: 8, PASS: 6, FAIL: 1, UNVERIFIABLE: 1 } }
    ] }
  ]
};

test('audit recomputes criteria totals from task rows', () => {
  const audit = auditCalibration(calibration);
  assert.equal(audit.recordings, 2);
  assert.equal(audit.taskRows, 3);
  assert.equal(audit.criteria.total, 22);
  assert.equal(audit.criteria.PASS, 15);
  assert.equal(audit.criteria.FAIL, 4);
  assert.equal(audit.criteria.UNVERIFIABLE, 3);
  assert.deepEqual(audit.runtime, { PARTIAL: 1 });
});

test('audit handles missing fields without inventing counts', () => {
  const audit = auditCalibration({ recordings: [{ label: 'x', taskRows: [{}] }] });
  assert.equal(audit.criteria.total, 0);
  assert.deepEqual(audit.runtime, {});
});

test('bench audit keeps dimensions separate', () => {
  const audit = auditBenchmark({
    summaries: [{ agent: 'codex', condition: 'skills', repeats: 5, tasksScored: 30, blockedTasks: 0, totalScore: 238, maxScore: 270 }],
    skillsDelta: [{ agent: 'codex', delta: -0.6, apiDelta: 0 }]
  });
  assert.equal(audit.groups[0].totalScore, 238);
  assert.deepEqual(audit.delta, [{ agent: 'codex', delta: -0.6, apiDelta: 0 }]);
});

test('crossCheckReplay flags drifted summary totals', async () => {
  const { crossCheckReplay } = await import('./benchmark-audit.mjs');
  const bench = { summaries: [{ agent: 'codex', condition: 'skills', totalScore: 238, maxScore: 270 }] };
  const ok = crossCheckReplay(bench, { 'codex:skills': { totalScore: 238, maxScore: 270 } });
  assert.deepEqual(ok.mismatches, []);
  const drifted = crossCheckReplay(bench, { 'codex:skills': { totalScore: 229, maxScore: 261 } });
  assert.equal(drifted.mismatches.length, 1);
  assert.match(drifted.mismatches[0], /238\/270 vs replayed 229\/261/);
  const missing = crossCheckReplay(bench, {});
  assert.match(missing.mismatches[0], /no replayed evidence/);
});
