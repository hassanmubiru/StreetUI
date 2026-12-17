import test from 'node:test';
import assert from 'node:assert/strict';
import { detectTemplateBaseline, detectDenial, classifyTask, classifyRecording, readArtifact, buildRegister } from './evidence-register.mjs';

const templateApp = { path: 'app.ts', content: `import { streetui, compile } from 'streetui';\n\nconst app = streetui.app({ name: 'eval-task' });\n\napp.page('task', (page) => {\n  page.text('Task in progress...');\n});\n\nexport const compiled = compile(app);\n` };
const genuineApp = { path: 'app.ts', content: `import { streetui, compile, signal } from 'streetui';\n\nconst count = signal(0);\nconst app = streetui.app({ name: 'eval-task' });\n\napp.page('task', (page) => {\n  page.text(count);\n  page.button('Add', { onClick: () => count.set(count.get() + 1) });\n});\n\nexport const compiled = compile(app);\n` };

test('detectTemplateBaseline flags only fully template-identical source sets', () => {
  assert.equal(detectTemplateBaseline([templateApp]).baseline, true);
  assert.equal(detectTemplateBaseline([genuineApp]).baseline, false);
  assert.equal(detectTemplateBaseline([]).baseline, false);
  // Task 09: untouched app.ts but a NEW test file is genuine work, not a baseline.
  const task09 = { path: 'counter.test.ts', content: `import { describe, it, expect } from 'vitest';\ndescribe('counter', () => { it('works', () => { expect(1).toBe(1); }); });\n` };
  const result = detectTemplateBaseline([templateApp, task09]);
  assert.equal(result.baseline, false);
  assert.match(result.reason, /counter\.test\.ts/);
});

test('detectDenial recognizes agent transcripts that wrote nothing', () => {
  assert.equal(detectDenial({ stdout: 'Changes    +0 -0\nNo files were modified' }).denied, true);
  assert.equal(detectDenial({ events: ['Waiting on your answer above — nothing has been written yet.'] }).denied, true);
  assert.equal(detectDenial({ stdout: 'Created src/app.ts' }).denied, false);
});

test('classifyTask: placeholder source overrides a 9/9 score', () => {
  const task = { taskId: '02', status: 'SCORED', scoreResult: { total: 9 }, sourceModified: true, sourceFiles: [templateApp], agentResult: { exitCode: 0, timedOut: false } };
  const verdict = classifyTask(task);
  assert.equal(verdict.verdict, 'template-baseline');
  assert.equal(verdict.score, 9); // the recorded score is kept, the verdict reclassifies it
  assert.equal(verdict.proof.templateBaseline, 'all-code-sources-match-template');
});

test('classifyTask: denial transcript flags template-baseline even with a score', () => {
  const task = { taskId: '07', status: 'SCORED', scoreResult: { total: 9 }, sourceFiles: [templateApp], agentResult: { exitCode: 0, events: ['Edit src/app.ts Permission denied', 'No files were modified'] } };
  assert.equal(classifyTask(task).verdict, 'template-baseline');
});

test('classifyTask: blocked beats scored; genuine passes detection', () => {
  const blocked = classifyTask({ taskId: '03', status: 'BLOCKED', sourceFiles: [genuineApp], agentResult: { blockedReason: 'quota-exhausted' } });
  assert.equal(blocked.verdict, 'blocked');
  const genuine = classifyTask({ taskId: '03', status: 'SCORED', scoreResult: { total: 8 }, sourceFiles: [genuineApp], agentResult: { exitCode: 0, timedOut: false } });
  assert.equal(genuine.verdict, 'genuine');
});

test('classifyRecording: the M25 codex recording shape (10 placeholder tasks) is template-baseline', () => {
  const tasks = Array.from({ length: 10 }, (_, index) => ({
    taskId: String(index + 1).padStart(2, '0'),
    status: 'SCORED',
    scoreResult: { total: 9 },
    sourceFiles: [templateApp],
    agentResult: { exitCode: 0, timedOut: false }
  }));
  const run = classifyRecording({ agent: { id: 'codex', cliVersion: '0.114.0' }, tasks, provenance: { condition: 'skills' } });
  assert.equal(run.verdict, 'template-baseline');
  assert.equal(run.counts.templateBaseline, 10);
});

test('classifyRecording: claude 5-task blocked shape classifies as blocked/mixed', () => {
  const tasks = ['01', '05', '08', '09', '10'].map((taskId) => ({
    taskId, status: 'SCORED', scoreResult: { total: 9 }, sourceFiles: [templateApp], agentResult: { exitCode: 0, timedOut: false }
  }));
  const run = classifyRecording({ agent: { id: 'claude' }, tasks });
  assert.equal(run.counts.templateBaseline, 5);
  assert.equal(run.verdict, 'template-baseline');
});

test('readArtifact reads filesystem paths and reports missing ones honestly', (t) => {
  const existing = readArtifact(new URL(import.meta.url).pathname);
  assert.equal(existing.available, true);
  assert.ok(existing.content.includes('detectTemplateBaseline'));
  const missing = readArtifact('/definitely/not/here.json');
  assert.equal(missing.available, false);
});

test('buildRegister emits the M25 erratum and verdict spread', () => {
  const register = buildRegister({ m25RecordingsDir: '/definitely/missing' });
  assert.equal(register.schema, 'streetui-m30-evidence-register/v1');
  assert.match(register.erratum.claim, /90\/90/);
  assert.match(register.erratum.rootCause, /fingerprint/i);
  assert.ok(register.entries.some((entry) => entry.milestone === 'M25' && entry.verdict === 'template-baseline'));
  assert.ok(register.entries.some((entry) => entry.milestone === 'M25' && entry.verdict === 'unverified-superseded'));
});
