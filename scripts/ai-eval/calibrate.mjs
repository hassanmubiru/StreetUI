#!/usr/bin/env node
// Offline calibration: re-score recorded M26 evidence with the frozen
// production scorer (m22-1) and the experimental scorer (m22-2), plus criteria
// coverage. Never writes to existing reports or recordings.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, resolve, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { runProcess } from './process.mjs';
import { normalizeEngines } from '../lib/browser-engines.mjs';
import { scoreApiSources, scoreTypeScript, scoreBuild, SCORER_VERSION } from './scorer.mjs';
import { SCORER_V2_VERSION, scoreApiSourcesV2, analyzeTypeScript, classifyBuild, scoreTaskV2 } from './scorer-v2.mjs';
import { runCriteria, summarizeCriteria } from './criteria.mjs';
import { TASK_SET_HASH_SCHEMA, canonicalTaskSetHash, identifyTaskSetHash } from './task-identity.mjs';
import { codeSources } from './capture.mjs';
import { sourceChanged } from './harness.mjs';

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

// Path-independent content hash of the task set (canonical v2; the legacy
// harness hash mixed in absolute paths and is machine-dependent).
function contentTaskSetHash() {
  return canonicalTaskSetHash(tasksDir, root);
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

function recordedSourcesDifferFromTemplate(sourceFiles) {
  const fingerprint = templateSourceFingerprint();
  const hash = createHash('sha256');
  for (const file of [...sourceFiles].sort((a, b) => String(a.path).localeCompare(String(b.path)))) {
    hash.update(`${file.path}\0${file.content}\0`);
  }
  return hash.digest('base64url') !== fingerprint;
}

// Validity guard, recomputed from sources (M30): M25/M28-era writers could
// record sourceModified=true for template-identical projects. A recording
// without code sources falls back to the fingerprint/flag check.
function effectiveSourceModified(entry, fingerprintCheck) {
  const hasCode = codeSources(entry.sourceFiles ?? []).length > 0;
  if (hasCode) return sourceChanged(entry.sourceFiles);
  return entry.sourceModified ?? fingerprintCheck;
}

function scoreM22_1(taskId, entry, fingerprintCheck) {
  const sourceModified = effectiveSourceModified(entry, fingerprintCheck);
  if (!sourceModified) return { api: 0, ts: null, build: null, total: 0, maxScore: 3, sourceModified };
  const api = scoreApiSources(taskId, codeSources(entry.sourceFiles).map((file) => file.content));
  const ts = scoreTypeScript(entry.typecheckResult);
  const build = scoreBuild(entry.buildResult);
  return { api, ts, build, total: api + (ts ?? 0) + (build ?? 0), maxScore: 3 + (ts === null ? 0 : 3) + (build === null ? 0 : 3), sourceModified };
}

function scoreM22_2(taskId, entry, fingerprintCheck) {
  const sourceModified = effectiveSourceModified(entry, fingerprintCheck);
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
  const opts = { recordings: [], out: null, runtime: false, engines: 'chromium', runtimeTasks: null, verifyAdoption: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--recording' && argv[i + 1]) opts.recordings.push(argv[++i]);
    else if (argv[i] === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (argv[i] === '--runtime') opts.runtime = true;
    else if ((argv[i] === '--engine' || argv[i] === '--engines') && argv[i + 1]) opts.engines = argv[++i];
    else if (argv[i] === '--runtime-tasks' && argv[i + 1]) opts.runtimeTasks = argv[++i].split(',').map((id) => id.padStart(2, '0'));
    else if (argv[i] === '--verify-adoption') opts.verifyAdoption = true;
    else if (argv[i] === '--help') { console.log('Usage: calibrate.mjs --recording <recording.json> [--recording ...] [--out <dir>] [--runtime] [--engines chromium] [--runtime-tasks 01,03] [--verify-adoption]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
  }
  if (!opts.recordings.length) throw new Error('--recording is required (repeatable)');
  opts.out = resolve(opts.out ?? join(root, 'benchmarks/results/ai-eval', `calibration-${Date.now()}`));
  return opts;
}

function recordingLabel(file) {
  return basename(file) === 'recording.json' ? basename(dirname(file)) : basename(file, '.json');
}

// Replay a recording through the untouched harness recorded-mode path and
// return its total score, so historical scores are reproduced, not assumed.
async function replayRecording(file, outDir, label) {
  const output = join(outDir, `replay-${label}.json`);
  const result = await runProcess(process.execPath, [join(__dirname, 'harness.mjs'), '--mode', 'recorded', '--replay', file, '--output', output], { cwd: root, timeoutMs: 120000 });
  if (result.exitCode !== 0) return { ok: false, error: (result.stderr ?? '').slice(0, 500) };
  const report = JSON.parse(readFileSync(output, 'utf8'));
  return { ok: true, totalScore: report.summary.totalScore, maxScore: report.summary.maxScore };
}

function verifyRecording(file) {
  const recording = JSON.parse(readFileSync(file, 'utf8'));
  const provenance = recording.provenance ?? {};
  const identity = identifyTaskSetHash(provenance.taskSetHash, tasksDir, root);
  const checks = {
    file,
    label: recordingLabel(file),
    sha256: sha256File(file),
    schema: recording.schema ?? null,
    taskSetHash: provenance.taskSetHash ?? null,
    taskSetHashIdentity: identity.algorithm,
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
  console.log(`Task set (${TASK_SET_HASH_SCHEMA} ${contentHash}) unchanged since ${TASK_SET_BASE_COMMIT}: ${unchanged}`);

  const runs = [];
  let aborted = false;
  const engines = normalizeEngines(opts.engines);
  mkdirSync(opts.out, { recursive: true });
  mkdirSync(join(opts.out, 'raw'), { recursive: true });
  for (const file of opts.recordings) {
    const resolved = resolve(file);
    const target = existsSync(resolved) && statSync(resolved).isDirectory() ? join(resolved, 'recording.json') : resolved;
    if (!existsSync(target)) throw new Error(`Recording not found: ${target}`);
    const { checks, failures, recording } = verifyRecording(target);
    // An old recording can carry a legacy absolute-path hash from a checkout
    // that no longer exists. It stays readable and is accepted only when the
    // task content is proven unchanged since the task-set base commit.
    if (checks.taskSetHashIdentity === 'unidentified') {
      if (unchanged) console.warn(`WARN ${target}: taskSetHash ${checks.taskSetHash} unidentified; task content unchanged since ${TASK_SET_BASE_COMMIT}, accepted`);
      else failures.push(`taskSetHash ${checks.taskSetHash} unidentified and task content changed since ${TASK_SET_BASE_COMMIT}`);
    }
    if (failures.length) {
      aborted = true;
      console.error(`ABORT ${target}: ${failures.join('; ')}`);
      runs.push({ ...checks, failures, taskRows: [] });
      continue;
    }
    // Raw execution evidence is preserved verbatim in the gitignored output
    // directory; the committed calibration keeps structured analysis only.
    writeFileSync(
      join(opts.out, 'raw', `${checks.label}-raw.json`),
      `${JSON.stringify(recording.tasks.map((task) => ({ taskId: task.taskId, agentResult: task.agentResult, typecheckResult: task.typecheckResult, buildResult: task.buildResult })), null, 2)}\n`
    );
    const fingerprintCheck = recordedSourcesDifferFromTemplate(recording.tasks[0]?.sourceFiles ?? []);
    const taskRows = [];
    for (const entry of recording.tasks) {
      const taskId = entry.taskId;
      const m22_1 = scoreM22_1(taskId, entry, fingerprintCheck);
      const m22_2full = scoreM22_2(taskId, entry, fingerprintCheck);
      const m22_2 = { api: m22_2full.api, ts: m22_2full.typescript, build: m22_2full.build, total: m22_2full.total, maxScore: m22_2full.maxScore };
      const changed = m22_1.api !== m22_2.api || m22_1.ts !== m22_2.ts || m22_1.build !== m22_2.build || m22_1.maxScore !== m22_2.maxScore;
      const tsAnalysis = analyzeTypeScript(entry.typecheckResult);

      let runtimeRows = null;
      let runtimeStatuses = null;
      if (opts.runtime && (!opts.runtimeTasks || opts.runtimeTasks.includes(taskId))) {
        const { verifyTaskRuntime } = await import('./runtime-verify.mjs');
        runtimeRows = [];
        runtimeStatuses = new Map();
        for (const engine of engines) {
          const runtime = await verifyTaskRuntime({ taskId, sourceFiles: entry.sourceFiles ?? [], engine, evidenceDir: join(opts.out, 'runtime', checks.label) });
          runtimeRows.push(runtime);
          for (const check of runtime.checks) {
            // Across engines: a PASS needs every engine to pass; any FAIL wins;
            // anything else (BLOCKED/UNVERIFIABLE) stays unverifiable.
            const previous = runtimeStatuses.get(check.id);
            const status = check.status === 'PASS' ? 'PASS' : check.status === 'FAIL' ? 'FAIL' : 'UNVERIFIABLE';
            runtimeStatuses.set(check.id, previous === 'FAIL' || status === 'FAIL' ? 'FAIL' : previous === 'PASS' && status === 'PASS' ? 'PASS' : 'UNVERIFIABLE');
          }
          console.log(`  runtime ${taskId} [${engine}]: ${runtime.status}${runtime.reason ? ` (${runtime.reason})` : ''}`);
        }
      }

      const criteriaRows = runCriteria(taskId, entry.sourceFiles ?? [], tsAnalysis, runtimeStatuses);
      taskRows.push({
        taskId,
        sourceModified: m22_2full.sourceModified,
        m22_1,
        m22_2,
        changed,
        reason: changed ? diffReason(m22_1, m22_2) : null,
        criteria: criteriaRows,
        criteriaSummary: summarizeCriteria(criteriaRows),
        ...(runtimeRows ? { runtime: runtimeRows.map((runtime) => ({ engine: runtime.requestedEngine, actualEngine: runtime.actualEngine, browserVersion: runtime.browserVersion, status: runtime.status, reason: runtime.reason, checks: runtime.checks.map((check) => ({ id: check.id, status: check.status, confidence: check.confidence })) })) } : {})
      });
    }
    runs.push({ ...checks, failures: [], taskRows });
    const changedCount = taskRows.filter((row) => row.changed).length;
    console.log(`${relative(process.cwd(), target)}: ${taskRows.length} tasks, ${changedCount} changed under m22-2`);
  }

  mkdirSync(opts.out, { recursive: true });
  let adoption = null;
  if (opts.verifyAdoption) {
    // Totals replayed from the corrected recordings (also the M26b calibration
    // totals). The M26 report's no-skills split (82/83) differs from replay
    // (81/84) while its mean is identical; the discrepancy is surfaced, not
    // hidden.
    const expectedTotals = {
      'm26-codex-skills-r1-recording': 81,
      'm26-codex-skills-r2-recording': 80,
      'm26-codex-skills-r3-recording': 86,
      'm26-codex-no-skills-r1-recording': 81,
      'm26-codex-no-skills-r2-recording': 84
    };
    const m26ReportTotals = { 'm26-codex-no-skills-r1-recording': 82, 'm26-codex-no-skills-r2-recording': 83 };
    const perRun = [];
    for (const run of runs) {
      if (run.failures?.length) { perRun.push({ label: run.label, aborted: true }); continue; }
      const rows = run.taskRows;
      const onlyTask08Changed = rows.filter((row) => row.changed).every((row) => row.taskId === '08');
      const tsParity = rows.every((row) => row.m22_1.ts === row.m22_2.ts);
      const buildParity = rows.every((row) => row.m22_1.build === row.m22_2.build);
      const maxScoreParityOutside08 = rows.filter((row) => row.taskId !== '08').every((row) => row.m22_1.maxScore === row.m22_2.maxScore);
      const replay = await replayRecording(run.file, opts.out, run.label);
      const calibrationTotal = rows.reduce((sum, row) => sum + row.m22_1.total, 0);
      const replayMatchesCalibration = replay.ok && replay.totalScore === calibrationTotal;
      const expected = expectedTotals[run.label];
      const replayMatchesExpected = replay.ok && (expected === undefined || replay.totalScore === expected);
      const reportTotal = m26ReportTotals[run.label];
      perRun.push({
        label: run.label,
        onlyTask08Changed,
        tsParity,
        buildParity,
        maxScoreParityOutside08,
        replayWorks: replay.ok,
        replayTotal: replay.totalScore ?? null,
        calibrationTotal,
        replayMatchesCalibration,
        replayMatchesExpected,
        ...(replay.ok && reportTotal !== undefined && replay.totalScore !== reportTotal
          ? { m26ReportTotal: reportTotal, discrepancy: `M26 report lists ${reportTotal}; replay of the corrected recording yields ${replay.totalScore} (pair mean unchanged at 82.5)` }
          : {})
      });
    }
    const checked = perRun.filter((run) => !run.aborted);
    const approved = checked.length > 0 && checked.every((run) => run.onlyTask08Changed && run.tsParity && run.buildParity && run.maxScoreParityOutside08 && run.replayWorks && run.replayMatchesCalibration && run.replayMatchesExpected);
    adoption = { decision: approved ? 'APPROVED FOR FUTURE ADOPTION' : 'REQUIRES FURTHER CALIBRATION', runs: perRun };
    console.log(`Adoption: ${adoption.decision}`);
  }

  const calibration = {
    generatedAt: new Date().toISOString(),
    tool: 'scripts/ai-eval/calibrate.mjs',
    scorers: { production: SCORER_VERSION, experimental: SCORER_V2_VERSION },
    taskSet: { schema: TASK_SET_HASH_SCHEMA, contentHash, unchangedSinceBase: unchanged, baseCommit: TASK_SET_BASE_COMMIT, note: 'taskSetHash is canonical (repo-relative POSIX paths + content); legacy absolute-path hashes are identified per recording and accepted only with unchanged task content' },
    ...(adoption ? { adoption } : {}),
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
