import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, cpSync } from 'node:fs';
import { join, dirname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { TASK_SET_HASH_SCHEMA, taskFiles, canonicalTaskSetHash, legacyTaskSetHash, identifyTaskSetHash } from './task-identity.mjs';

const evalDir = dirname(fileURLToPath(import.meta.url));
const tasksDir = join(evalDir, 'tasks');
const repoRoot = join(evalDir, '../..');

function fixture(t, contents) {
  const root = mkdtempSync(join(tmpdir(), 'task-identity-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'scripts/ai-eval/tasks');
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(contents)) writeFileSync(join(dir, name), content);
  return { root, dir };
}

test('canonical hash is checkout-independent while the legacy hash is not', (t) => {
  const contents = { '01-basic-app.md': '# one\n', '02-component-dsl.md': '# two\n' };
  const a = fixture(t, contents);
  const b = fixture(t, contents);
  assert.equal(canonicalTaskSetHash(a.dir, a.root), canonicalTaskSetHash(b.dir, b.root));
  assert.notEqual(legacyTaskSetHash(a.dir), legacyTaskSetHash(b.dir));
});

test('canonical hash changes when task content changes', (t) => {
  const a = fixture(t, { '01-basic-app.md': '# one\n' });
  const b = fixture(t, { '01-basic-app.md': '# one changed\n' });
  assert.notEqual(canonicalTaskSetHash(a.dir, a.root), canonicalTaskSetHash(b.dir, b.root));
});

test('canonical hash normalizes the repo root spelling', (t) => {
  const a = fixture(t, { '01-basic-app.md': '# one\n' });
  const withoutTrailing = canonicalTaskSetHash(a.dir, a.root);
  const withTrailing = canonicalTaskSetHash(a.dir, `${a.root}${sep}`);
  assert.equal(withoutTrailing, withTrailing);
});

test('canonical hash ignores non-task files and orders deterministically', (t) => {
  const a = fixture(t, { '01-basic-app.md': '# one\n', '02-component-dsl.md': '# two\n' });
  const b = fixture(t, { '02-component-dsl.md': '# two\n', '01-basic-app.md': '# one\n', 'notes.txt': 'ignore me\n' });
  assert.equal(canonicalTaskSetHash(a.dir, a.root), canonicalTaskSetHash(b.dir, b.root));
});

test('identifies canonical, legacy, and unknown recorded hashes', () => {
  const canonical = canonicalTaskSetHash(tasksDir, repoRoot);
  const legacy = legacyTaskSetHash(tasksDir);
  assert.deepEqual(identifyTaskSetHash(canonical, tasksDir, repoRoot), { algorithm: 'canonical-v2', matches: true });
  assert.deepEqual(identifyTaskSetHash(legacy, tasksDir, repoRoot), { algorithm: 'legacy-absolute', matches: true });
  assert.deepEqual(identifyTaskSetHash('not-a-real-hash', tasksDir, repoRoot), { algorithm: 'unidentified', matches: false });
  assert.deepEqual(identifyTaskSetHash(undefined, tasksDir, repoRoot), { algorithm: 'unidentified', matches: false });
});

test('the real task set exposes the schema version and all ten tasks', () => {
  assert.equal(TASK_SET_HASH_SCHEMA, 'streetui-task-set/v2');
  assert.equal(taskFiles(tasksDir).length, 10);
});
