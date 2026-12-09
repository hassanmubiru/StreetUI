import { readFileSync } from 'node:fs';

const PUBLIC_SUBPATHS = ['streetui', 'streetui/server', 'streetui/testing', 'streetui/diagnostics'];

export function scoreApiCorrectness(taskId, files, agentResult, taskContent) {
  let score = 3;
  const notes = [];

  for (const f of files) {
    let content;
    try { content = readFileSync(f, 'utf8'); } catch { continue; }

    const internalImports = content.match(/from\s+['"](@streetui\/[^'"]+)['"]/g) || [];
    const hasBanned = internalImports.some(m => !isPublicSubpath(m));
    if (hasBanned) { score = Math.min(score, 1); notes.push(`${f}: uses internal package`); }

    if (/<[A-Z][^>]*>/.test(content) && !content.includes('JSX')) {
      score = Math.min(score, 2);
      notes.push(`${f}: potential JSX`);
    }

    if (!content.includes('compile(')) {
      score = Math.min(score, 2);
    }
  }

  const agentOutput = (agentResult.stdout || '') + (agentResult.stderr || '');
  if (/@streetui\/(?!server|testing|diagnostics)[^'"]+['"]/.test(agentOutput)) {
    score = Math.min(score, 1);
  }

  if (score === 3 && notes.length === 0) return 3;
  if (score >= 2 && notes.length <= 2) return 2;
  return Math.max(score, 1);
}

function isPublicSubpath(importStr) {
  const match = /from\s+['"]([^'"]+)['"]/.exec(importStr);
  if (!match) return false;
  const pkg = match[1];
  return PUBLIC_SUBPATHS.some(sp => pkg === sp || pkg.startsWith(sp + '/'));
}

export function scoreTypeScript(taskId, files, typecheckResult, taskContent) {
  if (!typecheckResult) return 0;
  const { exitCode, output } = typecheckResult;
  if (exitCode === null || exitCode === undefined || exitCode === 0) return 3;
  if (exitCode === -2) return 1;
  const errorCount = (output.match(/error TS\d+/g) || []).length;
  if (errorCount === 0) return 3;
  if (errorCount <= 5) return 2;
  return 1;
}

export function scoreBuild(taskId, files, buildResult, taskContent) {
  if (!buildResult) return 0;
  const { exitCode, output } = buildResult;
  if (exitCode === null || exitCode === undefined || exitCode === 0) return 3;
  if (exitCode === -2) return 1;
  const blocking = /error|failed|cannot find module/i.test(output) && !/warning/i.test(output);
  return blocking ? 1 : 2;
}