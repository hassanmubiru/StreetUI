import { readFileSync } from 'node:fs';

const COMPILE_REQUIRED_TASKS = new Set(['01', '08']);

export const SCORER_VERSION = 'm22-1';

export function scoreApiCorrectness(taskId, files) {
  const sources = [];
  for (const file of files) {
    try {
      sources.push(readFileSync(file, 'utf8'));
    } catch {
      // Unreadable files cannot be used as evidence.
    }
  }
  return scoreApiSources(taskId, sources);
}

export function scoreApiSources(taskId, sources) {
  if (!sources.length) return 0;

  const source = sources.join('\n');
  const usesInternalPackage = /(?:from\s*|import\s*\()\s*['"]@streetui\//.test(source);
  const usesJsx = /<\/[A-Za-z]|\b(?:className|onClick|onChange)=|\breturn\s*\(?\s*<[A-Za-z]/.test(source);
  if (usesInternalPackage || usesJsx) return 1;
  if (COMPILE_REQUIRED_TASKS.has(taskId) && !/\bcompile\s*\(/.test(source)) return 2;
  return 3;
}

export function scoreTypeScript(result) {
  if (!result || result.skipped || result.exitCode === null || result.errorCode === 'ENOENT') return null;
  if (result.exitCode === 0) return 3;
  if (result.exitCode === -2) return 1;
  const output = result.output ?? `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const errorCount = (output.match(/error TS\d+/g) ?? []).length;
  if (errorCount === 0) return 1;
  if (errorCount <= 5) return 2;
  return 1;
}

export function scoreBuild(result) {
  if (!result || result.skipped || result.exitCode === null || result.errorCode === 'ENOENT') return null;
  if (result.exitCode === 0) return 3;
  if (result.exitCode === -2) return 1;
  const output = result.output ?? `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const blocking = /error|failed|cannot find module/i.test(output) && !/warning/i.test(output);
  return blocking ? 1 : 2;
}
