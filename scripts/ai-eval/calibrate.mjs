#!/usr/bin/env node
// Offline calibration: re-score recorded M26 evidence with the frozen
// production scorer (m22-1) and the experimental scorer (m22-2), plus criteria
// coverage. Never writes to existing reports or recordings.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { scoreApiSources, scoreTypeScript, scoreBuild, SCORER_VERSION } from './scorer.mjs';
import { SCORER_V2_VERSION, scoreApiSourcesV2, analyzeTypeScript, classifyBuild, scoreTaskV2 } from './scorer-v2.mjs';
import { runCriteria, summarizeCriteria } from './criteria.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const tasksDir = join(__dirname, 'tasks');
const templateDir = join(__dirname, 'templates/streetui-eval-template');
const TASK_SET_BASE_COMMIT = 'd994d7a7'; // the only commit that touched scripts/ai-eval/tasks
const ACCEPTED_PROMPT_REVISIONS = new Set(['m25-1']);
const ACCEPTED_SCORER_VERSIONS = new Set(['m22-1']);

const TASK_FILES = {
  '01': '01-basic-app.md', '02': '02-component-dsl.md', '03': '03-reactive-state.md',
  '04': '04-styling-theming.md', '05': '05-routing.md', '06': '06-forms-validation.md',
  '07': '07-data-fetching.md', '08': '08-ssr-hydration.md', '09': '09-testing-components.md',
  '10': '10-rendering-defect.md'
};

function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

// Path-independent content hash of the task set (harness taskSetHash hashes
// absolute paths and is therefore machine-dependent; see report).
function contentTaskSetHash() {
  const hash = createHash('sha256');
  for (const file of Object.values(TASK_FILES).sort()) {
    hash.update(file); hash.update('\0'); hash.update(readFileSync(join(tasksDir, file))); hash.update('\0');
  }
  return hash.digest('base64url');
}

function taskFilesUnchangedSinceBase() {
  try {
    const changed = execFileSync('git', ['-C', root, 'diff', '--name-only', TASK_SET_BASE_COMMIT, 'HEAD', '--', 'scripts/ai-eval/tasks'], { stdio: 'pipe' }).toString().trim();
    return changed.length === 0;
  } catch {
    return false;
  }
}

function templateSourceFingerprint() {
  const hash = createHash('sha256');
  const walk = (dir) => {
    for (const entry of existsSync(dir) ? readdirSync(dir) : []) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|jsx)$/.test(full)) { hash.update(full); hash.update('\0'); hash.update(readFileSync(full)); hash.update('\0'); }
    }
  };
  walk(join(templateDir, 'src'));
  return hash.digest('base64url');
}

function sourceChanged(sourceFiles) {
  const fingerprint = templateSourceFingerprint();
  const hash = createHash('sha256');
  for (const file of [...sourceFiles].sort((a, b) => String(a.path).localeCompare(String(b.path)))) {
    hash.update(`${file.path}\0${file.content}\0`);
  }
  return hash.digest('base64url') !== fingerprint;
}

function scoreM22_1(taskId, entry, fingerprintCheck) {
  const sourceModified = entry.sourceModified ?? fingerprintCheck;
  if (!sourceModified) return { api: 0, ts: null, build: null, total: 0, maxScore: 3, sourceModified };
  const api = scoreApiSources(taskId, (entry.sourceFiles ?? []).map((file) => file.content));
  const ts = scoreTypeScript(entry.typecheckResult);
  const build = scoreBuild(entry.buildResult);
  return { api, ts, build, total: api + (ts ?? 0) + (build ?? 0), maxScore: 3 + (ts === null ? 0 : 3) + (build === null ? 0 : 3), sourceModified };
}

function scoreM22_2(taskId, entry, fingerprintCheck) {
  const sourceModified = entry.sourceModified ?? fingerprintCheck;
  return scoreTaskV2({ taskId, sourceFiles: entry.sourceFiles ?? [], sourceModified, typecheckResult: entry.typecheckResult, buildResult: entry.buildResult });
}

function diffReason(m1, m2) {
  const parts = [];
  if (m1.api !== m2.api) parts.push(`api ${m1.api}→${m2.api}`);
  if (m1.ts !== m2.ts) parts.push(`ts ${m1.ts}→${m2.ts}`);
  if (m1.build !== m2.build) parts.push(`build ${m1.build}→${m2.build}`);
  if (m1.maxScore !== m2.maxScore) parts.push(`maxScore ${m1.maxScore}→${m2.maxScore}`);
  return parts.join(', ');
}

function parseArgs(argv) {
  const opts = { recordings: [], out: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--recording' && argv[i + 1]) opts.recordings.push(argv[++i]);
    else if (argv[i] === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (argv[i] === '--help') { console.log('Usage: calibrate.mjs --recording <recording.json> [--recording ...] [--out <dir>]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
  }
  if (!opts.recordings.length) throw new Error('--recording is required (repeatable)');
  opts.out = resolve(opts.out ?? join(root, 'benchmarks/results/ai-eval', `calibration-${Date.now()}`));
  return opts;
}

function verifyRecording(file) {
  const recording = JSON.parse(readFileSync(file, 'utf8'));
  const provenance = recording.provenance ?? {};
  const checks = {
    file,
    sha256: sha256File(file),
    schema: recording.schema ?? null,
    taskSetHash: provenance.taskSetHash ?? null,
    promptRevision: provenance.promptRevision ?? null,
    scorerVersion: provenance.scorerVersion ?? null,
    condition: provenance.condition ?? recording.agent?.condition ?? null,
    agent: recording.agent?.id ?? null,
    tasks: Array.isArray(recording.tasks) ? recording.tasks.length : 0
  };
  const failures = [];
  if (!ACCEPTED_PROMPT_REVISIONS.has(checks.promptRevision)) failures.push(`promptRevision ${checks.promptRevision} not accepted`);
  if (!ACCEPTED_SCORER_VERSIONS.has(checks.scorerVersion)) failures.push(`scorerVersion ${checks.scorerVersion} not accepted`);
  if (!Array.isArray(recording.tasks) || !recording.tasks.length) failures.push('no tasks array');
  return { checks, failures, recording };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const unchanged = taskFilesUnchangedSinceBase();
  const contentHash = contentTaskSetHash();
  console.log(`Task set (content hash ${contentHash}) unchanged since ${TASK_SET_BASE_COMMIT}: ${unchanged}`);
  if (!unchanged) {
    throw new Error(`scripts/ai-eval/tasks changed since ${TASK_SET_BASE_COMMIT}; recorded evidence no longer matches the task set`);
  }

  const runs = [];
  let aborted = false;
  for (const file of opts.recordings) {
    const resolved = resolve(file);
    const target = existsSync(resolved) && statSync(resolved).isDirectory() ? join(resolved, 'recording.json') : resolved;
    if (!existsSync(target)) throw new Error(`Recording not found: ${target}`);
    const { checks, failures, recording } = verifyRecording(target);
    if (failures.length) {
      aborted = true;
      console.error(`ABORT ${target}: ${failures.join('; ')}`);
      runs.push({ ...checks, failures, taskRows: [] });
      continue;
    }
    const fingerprintCheck = sourceChanged(recording.tasks[0]?.sourceFiles ?? []);
    const taskRows = recording.tasks.map((entry) => {
      const taskId = entry.taskId;
      const m22_1 = scoreM22_1(taskId, entry, fingerprintCheck);
      const m22_2full = scoreM22_2(taskId, entry, fingerprintCheck);
      const m22_2 = { api: m22_2full.api, ts: m22_2full.typescript, build: m22_2full.build, total: m22_2full.total, maxScore: m22_2full.maxScore };
      const changed = m22_1.api !== m22_2.api || m22_1.ts !== m22_2.ts || m22_1.build !== m22_2.build || m22_1.maxScore !== m22_2.maxScore;
      const tsAnalysis = analyzeTypeScript(entry.typecheckResult);
      const criteriaRows = runCriteria(taskId, entry.sourceFiles ?? [], tsAnalysis);
      return {
        taskId,
        sourceModified: m22_2full.sourceModified,
        m22_1,
        m22_2,
        changed,
        reason: changed ? diffReason(m22_1, m22_2) : null,
        criteria: criteriaRows,
        criteriaSummary: summarizeCriteria(criteriaRows)
      };
    });
    runs.push({ ...checks, failures: [], taskRows });
    const changedCount = taskRows.filter((row) => row.changed).length;
    console.log(`${relative(process.cwd(), target)}: ${taskRows.length} tasks, ${changedCount} changed under m22-2`);
  }

  mkdirSync(opts.out, { recursive: true });
  const calibration = {
    generatedAt: new Date().toISOString(),
    tool: 'scripts/ai-eval/calibrate.mjs',
    scorers: { production: SCORER_VERSION, experimental: SCORER_V2_VERSION },
    taskSet: { contentHash, unchangedSinceBase: unchanged, baseCommit: TASK_SET_BASE_COMMIT, note: 'recorded taskSetHash values hash absolute paths and are machine-dependent; content identity is verified via git instead' },
    recordings: runs
  };
  const outJson = join(opts.out, 'calibration.json');
  writeFileSync(outJson, `${JSON.stringify(calibration, null, 2)}\n`);

  const lines = ['# m22-1 vs m22-2 calibration', '', '| recording | task | m22-1 | m22-2 | changed | reason |', '|---|---|---|---|---|---|'];
  for (const run of runs) {
    for (const row of run.taskRows) {
      lines.push(`| ${run.condition ?? run.agent ?? 'run'} | ${row.taskId} | ${row.m22_1.total}/${row.m22_1.maxScore} | ${row.m22_2.total}/${row.m22_2.maxScore} | ${row.changed ? 'yes' : 'no'} | ${row.reason ?? ''} |`);
    }
  }
  const outMd = join(opts.out, 'calibration-diff.md');
  writeFileSync(outMd, `${lines.join('\n')}\n`);
  console.log(`Wrote ${outJson}`);
  console.log(`Wrote ${outMd}`);
  if (aborted) process.exitCode = 1;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((error) => { console.error(`ERROR: ${error.message}`); process.exit(1); });
