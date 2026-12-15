#!/usr/bin/env node
// M28 suite orchestrator. Thin by design: it plans units, calls the existing
// live harness once per unit (so repeat recordings never overwrite each other),
// classifies blocked units with diagnose.mjs, and keeps a resumable manifest.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { classifyAgentFailure } from './diagnose.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const harness = join(__dirname, 'harness.mjs');

export const ALL_TASKS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'];
export const PRIORITY_TASKS = ['01', '04', '06', '08', '10'];
export const CONDITIONS = ['skills', 'no-skills'];
// Baseline counts as repeat sample 1, so four extra runs complete five samples.
export const REPEAT_SAMPLES = [2, 3, 4, 5];

const CODEX_BIN_DIR = '/tmp/kilo/codex-latest/node_modules/.bin';

export function planUnits({ agents, conditions = CONDITIONS, includeBaseline = true, includeRepeats = true }) {
  const units = [];
  for (const agent of agents) {
    for (const condition of conditions) {
      if (includeBaseline) {
        units.push({ agent, condition, suite: 'baseline', sample: 1, tasks: [...ALL_TASKS], runId: `m28-${agent}-${condition}-baseline-r1` });
      }
      if (includeRepeats) {
        for (const sample of REPEAT_SAMPLES) {
          units.push({ agent, condition, suite: 'repeats', sample, tasks: [...PRIORITY_TASKS], runId: `m28-${agent}-${condition}-repeats-r${sample}` });
        }
      }
    }
  }
  return units;
}

function recordingComplete(path, expectedTasks) {
  if (!existsSync(path)) return { complete: false, reason: 'missing' };
  let recording;
  try {
    recording = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return { complete: false, reason: 'unreadable' };
  }
  const tasks = Array.isArray(recording.tasks) ? recording.tasks : [];
  const ids = tasks.map((task) => task.taskId).sort();
  if (ids.join(',') !== [...expectedTasks].sort().join(',')) return { complete: false, reason: 'task-set-mismatch' };
  const blocked = tasks.find((task) => task.agentResult?.blockedReason);
  if (blocked) return { complete: false, reason: 'blocked', blockedReason: blocked.agentResult.blockedReason, blockedTask: blocked.taskId };
  return { complete: true, recording };
}

function spawnNode(args, { timeoutMs }) {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, args, {
      cwd: root,
      env: { ...process.env, PATH: `${CODEX_BIN_DIR}:${process.env.PATH ?? ''}` },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    const timer = setTimeout(() => { child.kill('SIGKILL'); }, timeoutMs);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolvePromise({ exitCode: code, signal, stdout, stderr });
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      resolvePromise({ exitCode: null, signal: null, stdout, stderr: `${stderr}${error.message}`, spawnError: error.message });
    });
  });
}

function writeManifest(manifestPath, manifest) {
  const temp = `${manifestPath}.tmp`;
  writeFileSync(temp, `${JSON.stringify(manifest, null, 2)}\n`);
  renameSync(temp, manifestPath);
}

async function runUnit(unit, opts, manifest) {
  const recordingsDir = join(opts.out, 'recordings');
  const reportsDir = join(opts.out, 'reports');
  const recordingPath = join(recordingsDir, `${unit.runId}.json`);
  const reportPath = join(reportsDir, `${unit.runId}.json`);
  const existing = recordingComplete(recordingPath, unit.tasks);
  const entry = manifest.units.find((candidate) => candidate.runId === unit.runId);
  if (existing.complete && !opts.force) {
    entry.status = 'complete';
    entry.reused = true;
    entry.tasks = unit.tasks;
    return entry;
  }

  const attempts = [
    { timeoutMs: opts.agentTimeoutMs, label: 'primary' },
    { timeoutMs: Math.min(opts.agentTimeoutMs * 2, 1800000), label: 'extended' }
  ];
  entry.tasks = unit.tasks;
  entry.attempts = [];
  for (const attempt of attempts) {
    console.log(`[m28] ${unit.runId} ${attempt.label} timeout=${attempt.timeoutMs}ms`);
    const started = Date.now();
    const result = await spawnNode([
      harness,
      '--mode', 'live',
      '--agent', unit.agent,
      '--condition', unit.condition,
      '--tasks', unit.tasks.join(','),
      '--run-id', unit.runId,
      '--recording', recordingPath,
      '--output', reportPath,
      '--agent-timeout', String(attempt.timeoutMs)
    ], { timeoutMs: attempt.timeoutMs * unit.tasks.length + 300000 });
    const durationMs = Date.now() - started;
    const check = recordingComplete(recordingPath, unit.tasks);
    const attemptRecord = { label: attempt.label, exitCode: result.exitCode, durationMs, outcome: check.complete ? 'complete' : `incomplete:${check.reason}` };
    if (!check.complete && check.blockedReason) {
      const diagnosis = classifyAgentFailure({ blockedReason: check.blockedReason, timedOut: result.signal !== null, exitCode: result.exitCode }, { timeoutMs: attempt.timeoutMs, durationMs });
      attemptRecord.phase = diagnosis.phase;
      attemptRecord.detail = diagnosis.evidence;
      entry.phase = diagnosis.phase;
      entry.blockedReason = check.blockedReason;
      entry.blockedTask = check.blockedTask;
    }
    entry.attempts.push(attemptRecord);
    if (check.complete) {
      entry.status = 'complete';
      entry.recording = recordingPath;
      entry.report = reportPath;
      entry.model = check.recording.agent?.model ?? null;
      entry.cliVersion = check.recording.agent?.cliVersion ?? null;
      delete entry.phase;
      delete entry.blockedReason;
      delete entry.blockedTask;
      return entry;
    }
    // Do not retry an account-level block: the extended attempt cannot fix it.
    if (['quota', 'auth', 'model-unavailable', 'cli-process'].includes(entry.phase)) {
      entry.status = 'blocked';
      return entry;
    }
  }
  entry.status = 'blocked';
  return entry;
}

function parseArgs(argv) {
  const opts = { planOnly: false, agents: ['codex'], conditions: CONDITIONS, baseline: true, repeats: true, out: null, agentTimeoutMs: 600000, force: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--plan-only') opts.planOnly = true;
    else if (arg === '--agent' && argv[i + 1]) opts.agents = argv[++i].split(',');
    else if (arg === '--condition' && argv[i + 1]) {
      const value = argv[++i];
      opts.conditions = value === 'both' ? [...CONDITIONS] : [value];
    }
    else if (arg === '--no-repeats') opts.repeats = false;
    else if (arg === '--no-baseline') opts.baseline = false;
    else if (arg === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (arg === '--agent-timeout' && argv[i + 1]) opts.agentTimeoutMs = Number.parseInt(argv[++i], 10);
    else if (arg === '--force') opts.force = true;
    else if (arg === '--help') { console.log('Usage: m28-suite.mjs [--plan-only] [--agent codex,claude] [--condition skills|no-skills|both] [--no-repeats] [--no-baseline] [--agent-timeout ms] [--out dir] [--force]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
  }
  opts.out = resolve(opts.out ?? join(root, 'benchmarks/results/ai-eval/m28'));
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const units = planUnits({ agents: opts.agents, conditions: opts.conditions, includeBaseline: opts.baseline, includeRepeats: opts.repeats });
  if (opts.planOnly) {
    for (const unit of units) console.log(`${unit.runId} [${unit.suite}] tasks=${unit.tasks.join(',')}`);
    console.log(`${units.length} units`);
    return;
  }
  mkdirSync(join(opts.out, 'recordings'), { recursive: true });
  mkdirSync(join(opts.out, 'reports'), { recursive: true });
  const manifestPath = join(opts.out, 'manifest.json');
  const manifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : { schema: 'streetui-m28-suite-manifest/v1', createdAt: new Date().toISOString(), units: [] };
  manifest.updatedAt = new Date().toISOString();
  for (const unit of units) {
    if (!manifest.units.some((entry) => entry.runId === unit.runId)) {
      manifest.units.push({ runId: unit.runId, agent: unit.agent, condition: unit.condition, suite: unit.suite, sample: unit.sample, status: 'pending' });
    }
    writeManifest(manifestPath, manifest);
    const entry = manifest.units.find((candidate) => candidate.runId === unit.runId);
    const result = await runUnit(unit, opts, manifest);
    writeManifest(manifestPath, manifest);
    console.log(`[m28] ${unit.runId} -> ${result.status}${result.phase ? ` (${result.phase})` : ''}`);
  }
  const complete = manifest.units.filter((entry) => entry.status === 'complete').length;
  const blocked = manifest.units.filter((entry) => entry.status === 'blocked').length;
  console.log(`[m28] units: ${manifest.units.length}, complete: ${complete}, blocked: ${blocked}`);
  console.log(`[m28] manifest: ${manifestPath}`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((error) => { console.error(`ERROR: ${error.message}`); process.exitCode = 1; });
