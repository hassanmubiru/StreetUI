#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreApiSources, scoreTypeScript, scoreBuild } from './scorer.mjs';
import { codeSources } from './capture.mjs';
import { sourceChanged } from './harness.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { recordings: [], output: null, calibration: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--recording' && args[i + 1]) opts.recordings.push(args[++i]);
    else if (args[i] === '--output' && args[i + 1]) opts.output = args[++i];
    else if (args[i] === '--calibration' && args[i + 1]) opts.calibration = args[++i];
    else if (args[i] === '--help') { console.log('Usage: bench.mjs --recording <path> [--recording <path> ...] --output <path> [--calibration <calibration.json>]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${args[i]}`);
  }
  if (!opts.recordings.length) throw new Error('At least one --recording is required');
  if (!opts.output) throw new Error('--output is required');
  return opts;
}

// Independent evaluation dimensions. Each keeps its own scale; they are never
// blended into one number.
export const DIMENSIONS = Object.freeze({
  implementation: { source: 'm22-1 scorer', values: ['api 0-3', 'typescript 0-3|null', 'build 0-3|null', 'total', 'maxScore'], meaning: 'whether the recorded source modifies the app and passes API/type/build checks' },
  taskCriteria: { source: 'criteria.mjs', values: ['PASS', 'FAIL', 'UNVERIFIABLE', 'BLOCKED'], meaning: 'explicit per-task requirements with evidence classes; UNVERIFIABLE never counts as success' },
  behavioral: { source: 'runtime-verify.mjs', values: ['VERIFIED', 'PARTIAL', 'FAIL', 'UNVERIFIABLE', 'BLOCKED'], meaning: 'real-browser behaviour of the reconstructed app; heuristic checks carry confidence and limitations' }
});

function mean(values) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

function variance(values) {
  if (values.length < 2) return 0;
  const m = mean(values);
  return values.reduce((acc, v) => acc + (v - m) ** 2, 0) / values.length;
}

export function loadRecordingFile(path) {
  const resolvedPath = resolve(path);
  // Directory-form recordings (rescore outputs) are addressed by their
  // recording.json, exactly like the harness and calibrate tools.
  const resolved = existsSync(resolvedPath) && statSync(resolvedPath).isDirectory() ? join(resolvedPath, 'recording.json') : resolvedPath;
  const raw = JSON.parse(readFileSync(resolved, 'utf8'));
  if (!raw || !Array.isArray(raw.tasks)) throw new Error(`Recording missing tasks array: ${path}`);
  return {
    file: basename(resolved),
    label: basename(resolved) === 'recording.json' ? basename(dirname(resolved)) : basename(resolved, '.json'),
    schema: raw.schema ?? 'streetui-ai-eval-recording/v1',
    mode: raw.mode ?? 'unknown',
    generatedAt: raw.generatedAt ?? null,
    agent: raw.agent ?? { id: 'unknown' },
    provenance: raw.provenance ?? {},
    tasks: raw.tasks
  };
}

export function summarizeRecordings(recordings, calibration = null) {
  // Criteria/behavioural dimensions come from a calibration run keyed by
  // recording label + task id. Absent entries stay absent (never fabricated).
  const calibrationByLabel = new Map();
  for (const run of calibration?.recordings ?? []) {
    calibrationByLabel.set(run.label, new Map((run.taskRows ?? []).map((row) => [row.taskId, row])));
  }
  const groups = new Map();
  const taskRows = [];

  for (const rec of recordings) {
    const agentId = rec.agent?.id ?? 'unknown';
    const condition = rec.provenance?.condition ?? 'unknown';
    const model = rec.agent?.model ?? null;
    const key = `${agentId}|${condition}|${model ?? 'unknown-model'}`;
    if (!groups.has(key)) {
      groups.set(key, {
        agent: agentId,
        condition,
        model,
        cliVersion: rec.agent?.cliVersion ?? null,
        authAvailable: rec.agent?.authAvailable ?? 'unknown',
        mode: rec.mode,
        repeats: 0,
        tasksScored: 0,
        blockedTasks: 0,
        totalScore: 0,
        maxScore: 0,
        apiTotal: 0,
        apiMax: 0,
        typescriptSuccess: 0,
        typescriptRuns: 0,
        buildSuccess: 0,
        buildRuns: 0,
        completionScores: [],
        perTaskScores: new Map(),
        runFiles: []
      });
    }
    const group = groups.get(key);
    group.repeats += 1;
    group.runFiles.push(rec.file);

    for (const task of rec.tasks) {
      // A blocked agent invocation is never a scored evaluation, unless the
      // entry was later rescored from preserved evidence (scoreResult).
      if (task.agentResult?.blockedReason && !task.scoreResult) {
        group.blockedTasks += 1;
        taskRows.push({ agent: agentId, condition, model, taskId: task.taskId, status: 'agent-blocked', blockedReason: task.agentResult.blockedReason, file: rec.file });
        continue;
      }
      // Validity guard, recomputed from the captured sources rather than
      // trusting the recorded flag: M25/M28-era writers could record
      // sourceModified=true for template-identical projects (the harness bug
      // fixed in M30). A recording without sources falls back to the flag.
      const modified = (task.sourceFiles ?? []).some((file) => /\.(ts|tsx|js|jsx)$/.test(file?.path ?? ''))
        ? sourceChanged(task.sourceFiles)
        : task.sourceModified !== false;
      // Prefer a stored scoreResult (rescored recordings carry one); otherwise
      // re-derive with the frozen m22-1 rules from the stored evidence.
      const score = task.scoreResult
        ? { ...task.scoreResult }
        : (modified ? {
            api: scoreApiSources(task.taskId, codeSources(task.sourceFiles).map((f) => f.content)),
            typescript: scoreTypeScript(task.typecheckResult),
            build: scoreBuild(task.buildResult)
          } : { api: 0, typescript: null, build: null });
      if (!task.scoreResult) {
        score.total = score.api + (score.typescript ?? 0) + (score.build ?? 0);
        score.maxScore = 3 + (score.typescript === null ? 0 : 3) + (score.build === null ? 0 : 3);
        score.sourceModified = task.sourceModified ?? null;
      }
      if (!modified) {
        group.blockedTasks += 1;
        taskRows.push({ agent: agentId, condition, model, taskId: task.taskId, status: 'no-modification', file: rec.file });
        continue;
      }
      group.tasksScored += 1;
      group.totalScore += score.total;
      group.maxScore += score.maxScore;
      group.apiTotal += score.api;
      group.apiMax += 3;
      if (score.typescript !== null && score.typescript !== undefined) {
        group.typescriptRuns += 1;
        if (score.typescript === 3) group.typescriptSuccess += 1;
      }
      if (score.build !== null && score.build !== undefined) {
        group.buildRuns += 1;
        if (score.build === 3) group.buildSuccess += 1;
      }
      group.completionScores.push(score.total);
      if (!group.perTaskScores.has(task.taskId)) group.perTaskScores.set(task.taskId, []);
      group.perTaskScores.get(task.taskId).push(score.total);
      const calibrationRow = calibrationByLabel.get(rec.label)?.get(task.taskId) ?? null;
      taskRows.push({
        agent: agentId, condition, model, taskId: task.taskId, status: 'scored',
        api: score.api, typescript: score.typescript, build: score.build,
        total: score.total, maxScore: score.maxScore, sourceModified: score.sourceModified,
        ...(calibrationRow ? {
          taskCriteria: calibrationRow.criteriaSummary ?? null,
          behavioral: (calibrationRow.runtime ?? []).map((runtime) => ({ engine: runtime.engine, status: runtime.status, checks: Object.fromEntries((runtime.checks ?? []).map((check) => [check.id, check.status])) }))
        } : {}),
        file: rec.file
      });
    }
  }

  const summaries = [...groups.values()].map((g) => ({
    agent: g.agent,
    condition: g.condition,
    model: g.model,
    cliVersion: g.cliVersion,
    authAvailable: g.authAvailable,
    mode: g.mode,
    evidence: g.mode === 'live' ? (g.tasksScored > 0 ? 'live-agent' : 'blocked') : 'simulated',
    repeats: g.repeats,
    runFiles: g.runFiles,
    tasksScored: g.tasksScored,
    blockedTasks: g.blockedTasks,
    meanRunScore: g.repeats ? g.totalScore / g.repeats : null,
    totalScore: g.totalScore,
    maxScore: g.maxScore,
    apiMeanPerTask: g.tasksScored ? g.apiTotal / g.tasksScored : null,
    typescriptSuccessRate: g.typescriptRuns ? g.typescriptSuccess / g.typescriptRuns : null,
    buildSuccessRate: g.buildRuns ? g.buildSuccess / g.buildRuns : null,
    perTask: Object.fromEntries([...g.perTaskScores.entries()].sort().map(([taskId, scores]) => [taskId, {
      scores,
      mean: mean(scores),
      variance: variance(scores),
      min: Math.min(...scores),
      max: Math.max(...scores)
    }]))
  })).sort((a, b) => `${a.agent}|${a.condition}`.localeCompare(`${b.agent}|${b.condition}`));

  const skillsDelta = [];
  const byAgent = new Map();
  for (const s of summaries) {
    if (!byAgent.has(s.agent)) byAgent.set(s.agent, {});
    byAgent.get(s.agent)[s.condition] = s;
  }
  for (const [agent, conds] of byAgent) {
    if (conds.skills && conds['no-skills']) {
      skillsDelta.push({
        agent,
        modelSkills: conds.skills.model,
        modelNoSkills: conds['no-skills'].model,
        meanScoreSkills: conds.skills.meanRunScore,
        meanScoreNoSkills: conds['no-skills'].meanRunScore,
        delta: conds.skills.meanRunScore - conds['no-skills'].meanRunScore,
        apiDeltaPerTask: conds.skills.apiMeanPerTask - conds['no-skills'].apiMeanPerTask
      });
    }
  }

  const criteriaCoverage = {};
  const behavioralCoverage = {};
  for (const row of taskRows) {
    for (const [status, count] of Object.entries(row.taskCriteria ?? {})) {
      if (status === 'total') continue;
      criteriaCoverage[status] = (criteriaCoverage[status] ?? 0) + count;
    }
    for (const runtime of row.behavioral ?? []) {
      behavioralCoverage[runtime.status] = (behavioralCoverage[runtime.status] ?? 0) + 1;
    }
  }

  return { summaries, skillsDelta, taskRows, criteriaCoverage, behavioralCoverage };
}

function main() {
  const opts = parseArgs();
  const recordings = opts.recordings.map(loadRecordingFile);
  const calibration = opts.calibration ? JSON.parse(readFileSync(resolve(opts.calibration), 'utf8')) : null;
  const result = summarizeRecordings(recordings, calibration);
  const output = resolve(opts.output);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, `${JSON.stringify({
    schema: 'streetui-ai-eval-benchmark/v1',
    generatedAt: new Date().toISOString(),
    dimensions: DIMENSIONS,
    recordings: recordings.map((r) => ({ file: r.file, schema: r.schema, mode: r.mode, agent: r.agent, provenance: r.provenance })),
    ...result
  }, null, 2)}\n`);
  console.log(`Wrote ${output}`);
  for (const s of result.summaries) {
    console.log(`${s.agent} [${s.condition}] (${s.evidence}) repeats=${s.repeats} scored=${s.tasksScored} blocked=${s.blockedTasks} meanRun=${s.meanRunScore?.toFixed(2) ?? 'n/a'} ts=${s.typescriptSuccessRate ?? 'n/a'} build=${s.buildSuccessRate ?? 'n/a'}`);
  }
  for (const d of result.skillsDelta) {
    console.log(`SKILLS DELTA ${d.agent}: skills=${d.meanScoreSkills?.toFixed(2)} no-skills=${d.meanScoreNoSkills?.toFixed(2)} delta=${d.delta?.toFixed(2)} (api/task delta ${d.apiDeltaPerTask?.toFixed(3)})`);
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main();
}
