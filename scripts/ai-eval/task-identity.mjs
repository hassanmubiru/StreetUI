// Deterministic task-set identity.
//
// The original provenance hash (m22-1 harness) mixes the ABSOLUTE task-file path
// into the digest, so identical task content hashes differently in every
// checkout. The canonical hash below hashes repo-relative POSIX paths with an
// explicit schema version, making it checkout-independent. The legacy algorithm
// is kept only to identify what old recordings used.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const TASK_SET_HASH_SCHEMA = 'streetui-task-set/v2';

/** Task files in deterministic order: two-digit prefixed markdown, by name. */
export function taskFiles(tasksDir) {
  if (!existsSync(tasksDir)) return [];
  return readdirSync(tasksDir)
    .filter((name) => /^\d{2}-.+\.md$/.test(name))
    .sort()
    .map((name) => join(tasksDir, name));
}

function toPosix(path) {
  return path.split(sep).join('/');
}

/**
 * Checkout-independent hash: schema version + sorted repo-relative POSIX paths
 * + exact file contents.
 */
export function canonicalTaskSetHash(tasksDir, repoRoot) {
  const hash = createHash('sha256');
  hash.update(TASK_SET_HASH_SCHEMA);
  hash.update('\0');
  const files = taskFiles(tasksDir)
    .map((file) => ({ path: toPosix(relative(repoRoot, file)), file }))
    .sort((a, b) => a.path.localeCompare(b.path));
  for (const { path, file } of files) {
    hash.update(path);
    hash.update('\0');
    hash.update(readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('base64url');
}

/** Exact m22-1 harness algorithm (absolute paths), for identifying old recordings. */
export function legacyTaskSetHash(tasksDir) {
  const hash = createHash('sha256');
  for (const file of [...taskFiles(tasksDir)].sort()) {
    hash.update(file);
    hash.update('\0');
    hash.update(readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('base64url');
}

/**
 * Identify which algorithm produced a recorded hash. An old recording from a
 * checkout that no longer exists stays 'unidentified' (still readable; task-set
 * identity then needs content-level evidence).
 */
export function identifyTaskSetHash(recordedHash, tasksDir, repoRoot) {
  if (!recordedHash) return { algorithm: 'unidentified', matches: false };
  if (recordedHash === canonicalTaskSetHash(tasksDir, repoRoot)) return { algorithm: 'canonical-v2', matches: true };
  if (recordedHash === legacyTaskSetHash(tasksDir)) return { algorithm: 'legacy-absolute', matches: true };
  return { algorithm: 'unidentified', matches: false };
}
