#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, rmSync, readdirSync, statSync, symlinkSync, lstatSync } from 'node:fs';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { TASK_SET_HASH_SCHEMA, canonicalTaskSetHash, legacyTaskSetHash } from './task-identity.mjs';
import { captureResources, codeSources } from './capture.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const templateDir = join(__dirname, 'templates/streetui-eval-template');
const resultsDir = join(__dirname, 'results');
const tasksDir = join(__dirname, 'tasks');
const skillsRoot = join(root, '.kilo/skills');
const TASK_IDS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'];

const TASK_NAMES = {
  '01': 'basic-app', '02': 'component-dsl', '03': 'reactive-state',
  '04': 'styling-theming', '05': 'routing', '06': 'forms-validation',
  '07': 'data-fetching', '08': 'ssr-hydration', '09': 'testing-components',
  '10': 'rendering-defect'
};

const TASK_FILES = {
  '01': '01-basic-app.md', '02': '02-component-dsl.md', '03': '03-reactive-state.md',
  '04': '04-styling-theming.md', '05': '05-routing.md', '06': '06-forms-validation.md',
  '07': '07-data-fetching.md', '08': '08-ssr-hydration.md', '09': '09-testing-components.md',
  '10': '10-rendering-defect.md'
};

const PROMPT_REVISION = 'm25-1';
const SKILL_HOST_FILES = ['CLAUDE.md', '.github/copilot-instructions.md', '.codex/instructions.md'];

function hashFiles(files) {
  const hash = createHash('sha256');
  for (const file of [...files].sort()) {
    hash.update(file);
    hash.update('\0');
    hash.update(readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('base64url');
}

function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  const walk = (current) => {
    for (const entry of readdirSync(current)) {
      const full = join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(full);
    }
  };
  walk(dir);
  return out;
}

function skillRevision() {
  if (!existsSync(skillsRoot)) return 'none';
  const files = walkFiles(skillsRoot).filter((file) => file.endsWith('.md'));
  return files.length ? hashFiles(files) : 'none';
}

function provenance(condition) {
  return {
    taskSetHash: canonicalTaskSetHash(tasksDir, root),
    taskSetHashSchema: TASK_SET_HASH_SCHEMA,
    taskSetHashLegacy: legacyTaskSetHash(tasksDir),
    promptRevision: PROMPT_REVISION,
    skillRevision: condition === 'skills' ? skillRevision() : 'none',
    condition
  };
}

function printHelp() {
  console.log(`Usage: node harness.mjs [options]
Options:
  --mode <sim|live|recorded>    Execution mode (default: sim)
  --agent <claude|copilot|codex>  AI agent for live mode (default: claude)
  --compare <agent,agent,...>   Run the same tasks with two or more agents
  --condition <skills|no-skills> Skill condition for live runs (default: skills)
  --run-id <id>                 Isolated run directory identifier
  --repeat <n>                  Repeat the task set n times (distinct run ids)
  --agent-timeout <ms>          Per-task live agent timeout (default: 600000)
  --replay <path>               Recording JSON or directory for recorded mode
  --recording <path>            Recording output for a single-agent run
  --tasks <01,02,...>           Filter tasks to run (default: all)
  --skip-build                  Do not run production builds (sim/recorded only)
  --skip-typecheck              Do not run TypeScript checks (sim/recorded only)
  --skip-verify                 Skip both build and TypeScript checks (sim/recorded only)
  --output <path>               JSON report path (default: results/eval-<timestamp>.json)
  --help                        Show this help

Live runs require full verification and reject skip flags. Single-agent sim/live
runs write results/recording.json by default; compare writes recording-<agent>.json.
Replay never spawns an agent or rebuilds.`);
}

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { mode: 'sim', agent: 'claude', compare: null, condition: 'skills', runId: null, repeat: 1, agentTimeoutMs: 600000, replay: null, recording: null, taskFilter: null, skipBuild: false, skipTypecheck: false, output: null };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--mode' && args[i + 1]) opts.mode = args[++i];
    else if (arg === '--agent' && args[i + 1]) opts.agent = args[++i];
    else if (arg === '--compare' && args[i + 1]) opts.compare = [...new Set(args[++i].split(',').map((agent) => agent.trim()).filter(Boolean))];
    else if (arg === '--condition' && args[i + 1]) opts.condition = args[++i];
    else if (arg === '--run-id' && args[i + 1]) opts.runId = args[++i];
    else if (arg === '--repeat' && args[i + 1]) opts.repeat = Number.parseInt(args[++i], 10);
    else if (arg === '--agent-timeout' && args[i + 1]) opts.agentTimeoutMs = Number.parseInt(args[++i], 10);
    else if (arg === '--replay' && args[i + 1]) opts.replay = args[++i];
    else if (arg === '--recording' && args[i + 1]) opts.recording = args[++i];
    else if (arg === '--tasks' && args[i + 1]) opts.taskFilter = args[++i].split(',').map((n) => n.padStart(2, '0'));
    else if (arg === '--skip-build') opts.skipBuild = true;
    else if (arg === '--skip-typecheck') opts.skipTypecheck = true;
    else if (arg === '--skip-verify') opts.skipBuild = opts.skipTypecheck = true;
    else if (arg === '--output' && args[i + 1]) opts.output = args[++i];
    else if (arg === '--help') { printHelp(); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
  }
  if (!['sim', 'live', 'recorded'].includes(opts.mode)) throw new Error(`Invalid mode: ${opts.mode}`);
  if (!['skills', 'no-skills'].includes(opts.condition)) throw new Error(`Invalid condition: ${opts.condition}`);
  if (!Number.isInteger(opts.repeat) || opts.repeat < 1) throw new Error(`Invalid repeat count: ${opts.repeat}`);
  if (!Number.isInteger(opts.agentTimeoutMs) || opts.agentTimeoutMs <= 0) throw new Error(`Invalid agent timeout: ${opts.agentTimeoutMs}`);
  if (opts.runId && !/^[A-Za-z0-9._-]+$/.test(opts.runId)) throw new Error(`Invalid run id: ${opts.runId}`);
  const agents = opts.compare ?? [opts.agent];
  const invalidAgents = agents.filter((agent) => !['claude', 'copilot', 'codex'].includes(agent));
  if (invalidAgents.length) throw new Error(`Invalid agent(s): ${invalidAgents.join(', ')}`);
  if (opts.compare && opts.compare.length < 2) throw new Error('--compare requires at least two distinct agents');
  if (opts.compare && opts.mode === 'recorded') throw new Error('--compare cannot be combined with recorded mode');
  if (opts.compare && opts.repeat > 1) throw new Error('--repeat cannot be combined with --compare in M25');
  if (opts.compare && opts.recording) throw new Error('--recording is only supported for single-agent runs');
  if (opts.mode === 'recorded' && !opts.replay) throw new Error('Recorded mode requires --replay <recording.json|directory>');
  if (opts.replay && opts.mode !== 'recorded') throw new Error('--replay requires --mode recorded');
  if (opts.mode === 'live' && (opts.skipBuild || opts.skipTypecheck)) {
    throw new Error('Live final measurements must run full verification; remove --skip-build/--skip-typecheck/--skip-verify');
  }
  const invalidTasks = (opts.taskFilter ?? []).filter((id) => !TASK_FILES[id]);
  if (invalidTasks.length) throw new Error(`Unknown task(s): ${invalidTasks.join(', ')}`);
  return opts;
}

function loadTask(taskId) {
  const taskPath = join(tasksDir, TASK_FILES[taskId]);
  return existsSync(taskPath) ? readFileSync(taskPath, 'utf8') : null;
}

export function linkRepoDependencies(projectDir) {
  const modulesDir = join(projectDir, 'node_modules');
  mkdirSync(join(modulesDir, '.bin'), { recursive: true });
  mkdirSync(join(modulesDir, '@streetui'), { recursive: true });
  const links = [
    [join(root, 'packages/streetui'), join(modulesDir, 'streetui')],
    [join(root, 'packages/cli'), join(modulesDir, '@streetui/cli')],
    [join(root, 'node_modules/typescript'), join(modulesDir, 'typescript')]
  ];
  for (const [target, link] of links) {
    if (existsSync(target) && !existsSync(link) && !lstatSync(link, { throwIfNoEntry: false })) {
      symlinkSync(target, link, 'dir');
    }
  }
  const binLink = join(modulesDir, '.bin/streetui');
  if (!existsSync(binLink)) symlinkSync(join('..', '@streetui/cli/dist/bin.js'), binLink);
}

// Test tooling for the evaluation template's runner. Only packages that
// actually resolve from the repo root are linked; anything missing stays a
// documented BLOCKED/UNVERIFIABLE outcome instead of a fake pass.
export const TEST_TOOLING = ['vitest', 'happy-dom', 'vite', '@vitest', '@vitejs'];

export function linkTestTooling(projectDir) {
  const modulesDir = join(projectDir, 'node_modules');
  const linked = [];
  for (const name of TEST_TOOLING) {
    const target = join(root, 'node_modules', name);
    const link = join(modulesDir, name);
    if (!existsSync(target)) continue;
    if (existsSync(link) || lstatSync(link, { throwIfNoEntry: false })) { linked.push(name); continue; }
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(target, link, 'dir');
    linked.push(name);
  }
  const binTarget = join(root, 'node_modules/vitest/vitest.mjs');
  const binLink = join(modulesDir, '.bin/vitest');
  if (existsSync(binTarget) && !existsSync(binLink)) symlinkSync(join('..', 'vitest', 'vitest.mjs'), binLink);
  return linked;
}

export function setupRunDir(agent, taskId, condition, runId) {
  const taskDir = join(resultsDir, 'runs', runId, agent, condition, `task-${taskId}`);
  const projectDir = join(taskDir, 'project');
  if (existsSync(taskDir)) rmSync(taskDir, { recursive: true });
  mkdirSync(taskDir, { recursive: true });
  cpSync(templateDir, projectDir, { recursive: true });
  linkRepoDependencies(projectDir);
  if (condition === 'skills') {
    for (const file of SKILL_HOST_FILES) {
      const source = join(root, file);
      if (!existsSync(source)) continue;
      const destination = join(projectDir, file);
      mkdirSync(dirname(destination), { recursive: true });
      cpSync(source, destination);
    }
    writeFileSync(join(projectDir, 'SKILLS.md'), `# StreetUI skill revision\n\n${skillRevision()}\n`);
  }
  return taskDir;
}

function skippedVerification(reason) {
  return { exitCode: null, output: '', skipped: true, reason };
}

async function verifyTypecheck(taskDir, skip) {
  if (skip) return skippedVerification('--skip-typecheck');
  const { runProcess } = await import('./process.mjs');
  const projectDir = join(taskDir, 'project');
  const localTsc = join(projectDir, 'node_modules/typescript/bin/tsc');
  const rootTsc = join(root, 'node_modules/typescript/bin/tsc');
  const tscBin = existsSync(localTsc) ? localTsc : rootTsc;
  if (!existsSync(tscBin)) return skippedVerification('TypeScript is not installed');
  const result = await runProcess(process.execPath, [tscBin, '--noEmit', '-p', 'tsconfig.json'], { cwd: projectDir, timeoutMs: 60000 });
  return { ...result, output: `${result.stdout}${result.stderr}` };
}

async function verifyBuild(taskDir, skip) {
  if (skip) return skippedVerification('--skip-build');
  const { runProcess } = await import('./process.mjs');
  const projectDir = join(taskDir, 'project');
  const result = await runProcess('npm', ['run', 'build'], { cwd: projectDir, timeoutMs: 120000 });
  return { ...result, output: `${result.stdout}${result.stderr}` };
}

function captureSources(taskDir) {
  const captured = captureResources(join(taskDir, 'project'));
  return {
    files: captured.files,
    capture: { schema: captured.schema, allowlist: captured.allowlist, limits: captured.limits, excluded: captured.excluded }
  };
}

function extractTaskPrompt(taskContent) {
  const scenario = taskContent.match(/## Scenario\n([\s\S]*?)(?=\n## Task)/)?.[1].trim() ?? '';
  const task = taskContent.match(/## Task\n([\s\S]*?)(?=\n## |$)/)?.[1].trim() ?? '';
  return `You are a StreetUI expert. Complete the following task using the public StreetUI API:\n\n${scenario}\n\nTask: ${task}\n\nWhen done, ensure npm run build succeeds.`;
}

function templateSourceFingerprint() {
  // Relative POSIX paths: the recorded sources are relative too, so an
  // untouched template compares equal regardless of checkout location.
  const srcDir = join(templateDir, 'src');
  const files = walkFiles(srcDir)
    .filter((file) => /\.(ts|tsx|js|jsx)$/.test(file))
    .map((file) => ({ path: relative(srcDir, file).split(sep).join('/'), file }))
    .sort((a, b) => a.path.localeCompare(b.path));
  const hash = createHash('sha256');
  for (const { path, file } of files) hash.update(`${path}\0${readFileSync(file, 'utf8')}\0`);
  return hash.digest('base64url');
}

/**
 * Validity guard: true when the captured code sources differ from the frozen
 * template. Both sides must cover the SAME file set with the SAME path
 * convention:
 *  - code sources only (complete captures also record index.html/package.json,
 *    which would otherwise make the comparison structurally unequal — the M25
 *    and M28 contamination mechanism);
 *  - recorded paths normalized (M27+ captures use `src/app.ts`, the template
 *    fingerprint uses `app.ts`; M25-era captures use `app.ts` directly).
 */
export function sourceChanged(sourceFiles) {
  const fingerprint = templateSourceFingerprint();
  const hash = createHash('sha256');
  const code = codeSources(sourceFiles)
    .map((file) => ({ path: file.path.replace(/\\/g, '/').replace(/^src\//, ''), content: file.content }))
    .sort((a, b) => a.path.localeCompare(b.path));
  for (const file of code) hash.update(`${file.path}\0${file.content}\0`);
  return hash.digest('base64url') !== fingerprint;
}

async function scoreTask(taskId, sourceFiles, typecheckResult, buildResult, { sourceModified }) {
  const { scoreApiSources, scoreTypeScript, scoreBuild } = await import('./scorer.mjs');
  if (!sourceModified) {
    // An untouched template means the agent produced no task evidence:
    // API 0, and TypeScript/build are not assessed as agent work.
    return { taskId, api: 0, typescript: null, build: null, total: 0, maxScore: 3, sourceModified };
  }
  const api = scoreApiSources(taskId, codeSources(sourceFiles).map((file) => file.content));
  const typescript = scoreTypeScript(typecheckResult);
  const build = scoreBuild(buildResult);
  const total = api + (typescript ?? 0) + (build ?? 0);
  const maxScore = 3 + (typescript === null ? 0 : 3) + (build === null ? 0 : 3);
  return { taskId, api, typescript, build, total, maxScore, sourceModified };
}

function verificationLabel(result) {
  if (!result) return 'recorded (stored score)';
  if (result.skipped) return `SKIP (${result.reason})`;
  if (result.exitCode === null) return 'BLOCKED';
  return `exit=${result.exitCode}`;
}

function buildSummary(results) {
  const scored = results.filter((result) => result.scoreResult);
  return scored.reduce((acc, result) => {
    const score = result.scoreResult;
    acc.scored += 1;
    acc.totalApi += score.api;
    acc.totalTs += score.typescript ?? 0;
    acc.totalBuild += score.build ?? 0;
    acc.totalScore += score.total;
    acc.maxApi += 3;
    acc.maxTs += score.typescript === null ? 0 : 3;
    acc.maxBuild += score.build === null ? 0 : 3;
    acc.maxScore += score.maxScore;
    return acc;
  }, { scored: 0, totalApi: 0, totalTs: 0, totalBuild: 0, totalScore: 0, maxApi: 0, maxTs: 0, maxBuild: 0, maxScore: 0 });
}

async function recordingEntries(results) {
  const { redact } = await import('./agents.mjs');
  return results.filter((result) => result.scoreResult).map((result) => {
    const safe = redact({
      taskId: result.taskId,
      agentResult: result.agentResult,
      typecheckResult: result.typecheckResult,
      buildResult: result.buildResult,
      sourceFiles: result.sourceFiles,
      ...(result.capture ? { capture: result.capture } : {}),
      sourceModified: result.scoreResult.sourceModified
    });
    return { ...safe.value, redactions: safe.redactions };
  });
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

export function loadRecording(replayPath) {
  const resolved = resolve(replayPath);
  const file = existsSync(resolved) && statSync(resolved).isDirectory() ? join(resolved, 'recording.json') : resolved;
  if (!existsSync(file)) throw new Error(`Recording not found: ${file}`);
  let recording;
  try {
    recording = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid recording JSON: ${error.message}`);
  }
  const entries = Array.isArray(recording) ? recording : recording.tasks;
  if (!Array.isArray(entries)) throw new Error('Recording must contain a tasks array');
  const byTask = new Map();
  for (const entry of entries) {
    if (!entry || !TASK_FILES[entry.taskId]) throw new Error(`Recording contains an unknown task: ${entry?.taskId}`);
    if (byTask.has(entry.taskId)) throw new Error(`Recording contains duplicate task: ${entry.taskId}`);
    const hasSourceEvidence = Array.isArray(entry.sourceFiles);
    const hasScoreResult = entry.scoreResult && typeof entry.scoreResult === 'object';
    const hasVerification = entry.typecheckResult && typeof entry.typecheckResult === 'object' &&
      entry.buildResult && typeof entry.buildResult === 'object';
    if (!entry.agentResult || typeof entry.agentResult !== 'object') {
      throw new Error(`Recording task ${entry.taskId} is missing agentResult`);
    }
    // A recording entry is replayable when it carries either fresh verification
    // results (live capture) or stored source + score evidence (offline rescore).
    if (!hasSourceEvidence || (!hasVerification && !hasScoreResult)) {
      throw new Error(`Recording task ${entry.taskId} is missing results or source evidence`);
    }
    if (entry.sourceFiles.some((fileEntry) => !fileEntry || typeof fileEntry.path !== 'string' || typeof fileEntry.content !== 'string')) {
      throw new Error(`Recording task ${entry.taskId} contains malformed source evidence`);
    }
    byTask.set(entry.taskId, entry);
  }
  return { byTask, recording };
}

async function runEvaluation(opts, agent, runId, replay = null) {
  const { runAgent } = await import('./agents.mjs');
  const tasks = opts.taskFilter ?? TASK_IDS;
  const results = [];
  for (const taskId of tasks) {
    const taskContent = loadTask(taskId);
    if (!taskContent) throw new Error(`Task file not found: ${TASK_FILES[taskId]}`);
    console.log(`\n[${taskId}] ${TASK_NAMES[taskId]}`);

    let agentResult;
    let typecheckResult;
    let buildResult;
    let sourceFiles;
    let captureMeta = null;
    let storedScore = null;
    let status = 'SCORED';

    if (opts.mode === 'recorded') {
      const entry = replay.byTask.get(taskId);
      if (!entry) throw new Error(`Task ${taskId} is not present in the recording`);
      ({ agentResult, typecheckResult, buildResult, sourceFiles } = entry);
      storedScore = entry.scoreResult ?? null;
      status = 'REPLAYED';
      console.log(`  replay: ${agentResult.events?.length ?? 0} recorded events`);
    } else {
      const taskDir = setupRunDir(agent, taskId, opts.condition, runId);
      const taskPrompt = extractTaskPrompt(taskContent);
      if (opts.mode === 'sim') {
        const { runSimulation } = await import('./simulator.mjs');
        agentResult = await runSimulation(taskId, taskDir, taskPrompt);
        console.log(`  sim: ${agentResult.events.length} events`);
      } else {
        agentResult = await runAgent(agent, { cwd: join(taskDir, 'project'), prompt: taskPrompt, timeoutMs: opts.agentTimeoutMs });
        if (agentResult.blockedReason) {
          console.log(`  agent: BLOCKED (${agentResult.blockedReason})`);
          results.push({ taskId, mode: opts.mode, agent, condition: opts.condition, status: 'BLOCKED', agentResult });
          continue;
        }
        console.log(`  agent: exit=${agentResult.exitCode}, events=${agentResult.events.length}`);
      }
      typecheckResult = await verifyTypecheck(taskDir, opts.skipTypecheck);
      buildResult = await verifyBuild(taskDir, opts.skipBuild);
      const captured = captureSources(taskDir);
      sourceFiles = captured.files;
      captureMeta = captured.capture;
    }

    console.log(`  typecheck: ${verificationLabel(typecheckResult)}`);
    console.log(`  build: ${verificationLabel(buildResult)}`);
    const modified = opts.mode === 'recorded'
      ? (replay.byTask.get(taskId)?.sourceModified ?? sourceChanged(sourceFiles))
      : sourceChanged(sourceFiles);
    // A stored score (offline rescore) is trusted only when the recording has
    // no fresh verification evidence to re-derive it from.
    const hasVerification = typecheckResult && buildResult;
    const scoreResult = storedScore && !hasVerification
      ? { taskId, ...storedScore }
      : await scoreTask(taskId, sourceFiles, typecheckResult, buildResult, { sourceModified: modified });
    console.log(`  score: api=${scoreResult.api} ts=${scoreResult.typescript ?? 'skip'} build=${scoreResult.build ?? 'skip'} total=${scoreResult.total}/${scoreResult.maxScore}${storedScore && !hasVerification ? ' (stored)' : ''}`);
    results.push({ taskId, mode: opts.mode, agent, condition: opts.condition, status, scoreResult, sourceFiles, capture: captureMeta, agentResult, typecheckResult, buildResult });
  }
  return { agent, condition: opts.condition, runId, results, summary: buildSummary(results) };
}

function printSummary(run, taskCount, mode) {
  const { summary, results } = run;
  console.log(`\n=== Aggregate${run.agent ? ` — ${run.agent}` : ''} ===`);
  console.log(`  Tasks scored: ${summary.scored}/${taskCount}; blocked: ${results.length - summary.scored}`);
  console.log(`  API: ${summary.totalApi}/${summary.maxApi}`);
  console.log(`  TypeScript: ${summary.totalTs}/${summary.maxTs}`);
  console.log(`  Build: ${summary.totalBuild}/${summary.maxBuild}`);
  console.log(`  TOTAL: ${summary.totalScore}/${summary.maxScore}`);
  if (mode === 'sim') console.log('  STATUS: SIMULATION COMPLETE — infrastructure smoke test only, not agent proficiency evidence');
  else if (mode === 'recorded') console.log('  STATUS: REPLAY COMPLETE — offline re-score of recorded evidence, not a new agent run');
  else if (summary.scored === 10 && summary.totalScore >= 23) console.log('  STATUS: StreetUI Proficient');
  else if (summary.scored) console.log('  STATUS: Evaluation complete; proficiency requires all 10 tasks and at least 23/27');
}

export function buildComparison(runs) {
  return runs.map((run) => ({
    agent: run.agent,
    condition: run.condition,
    evidence: run.results.some((result) => result.status === 'BLOCKED') && run.summary.scored === 0 ? 'blocked' : (run.results[0]?.mode === 'live' ? 'live-agent' : 'simulated'),
    scored: run.summary.scored,
    blocked: run.results.length - run.summary.scored,
    totalScore: run.summary.totalScore,
    maxScore: run.summary.maxScore,
    api: run.summary.totalApi,
    typescript: run.summary.totalTs,
    build: run.summary.totalBuild
  }));
}

async function detectionReport(agents) {
  const { detectAgent, redact } = await import('./agents.mjs');
  const reports = [];
  for (const agent of agents) {
    const detected = await detectAgent(agent);
    reports.push(redact({
      ...detected,
      helpText: detected.helpText?.slice(0, 500)
    }).value);
  }
  return reports;
}

async function main() {
  const opts = parseArgs();
  const { SCORER_VERSION } = await import('./scorer.mjs');
  const { redact } = await import('./agents.mjs');
  console.log(`\n=== StreetUI AI Evaluation Harness ===`);
  console.log(`Mode: ${opts.mode} | Agent: ${opts.compare ? opts.compare.join(',') : opts.agent} | Condition: ${opts.condition}\n`);
  mkdirSync(resultsDir, { recursive: true });
  const replay = opts.mode === 'recorded' ? loadRecording(opts.replay) : null;
  const taskCount = (opts.taskFilter ?? TASK_IDS).length;
  const reportFile = opts.output ? resolve(opts.output) : join(resultsDir, `eval-${Date.now()}.json`);
  const baseRunId = opts.runId ?? new Date().toISOString().replace(/[:.]/g, '-');
  const allRuns = [];

  if (opts.compare) {
    for (const agent of opts.compare) {
      console.log(`\n=== Agent: ${agent} ===`);
      const run = await runEvaluation(opts, agent, `${baseRunId}-${agent}`);
      // Detection probes real CLIs; it is only meaningful (and only cheap
      // enough) for live runs, matching the single-agent path.
      const detection = opts.mode === 'live' ? await detectionReport([agent]) : [];
      allRuns.push({ ...run, detection: detection[0], provenance: provenance(opts.condition) });
      printSummary(run, taskCount, opts.mode);
      const recordingPath = join(resultsDir, `recording-${agent}.json`);
      writeJson(recordingPath, redact({
        schema: 'streetui-ai-eval-recording/v2',
        generatedAt: new Date().toISOString(),
        mode: opts.mode,
        agent: { id: agent, cliVersion: detection[0]?.cliVersion ?? null, adapter: detection[0]?.adapter ?? agent, authAvailable: detection[0]?.authAvailable ?? 'unknown', model: run.results.find((r) => r.agentResult?.model)?.agentResult.model ?? null },
        provenance: { ...provenance(opts.condition), scorerVersion: SCORER_VERSION },
        tasks: await recordingEntries(run.results)
      }).value);
    }
    const comparison = buildComparison(allRuns);
    console.log('\n=== Agent Comparison ===');
    for (const row of comparison) console.log(`  ${row.agent} [${row.condition}/${row.evidence}]: ${row.totalScore}/${row.maxScore}, scored=${row.scored}, blocked=${row.blocked}`);
    writeJson(reportFile, redact({ timestamp: new Date().toISOString(), mode: opts.mode, agents: opts.compare, comparison, runs: allRuns }).value);
    console.log(`\nResults: ${reportFile}`);
    if (allRuns.every((run) => run.summary.scored === 0)) process.exitCode = 1;
    return;
  }

  for (let repeat = 1; repeat <= opts.repeat; repeat++) {
    const runId = opts.repeat > 1 ? `${baseRunId}-r${repeat}` : baseRunId;
    const run = await runEvaluation(opts, opts.agent, runId, replay);
    const detection = opts.mode === 'live' ? await detectionReport([opts.agent]) : [];
    allRuns.push({ ...run, detection: detection[0], provenance: provenance(opts.condition) });
    printSummary(run, taskCount, opts.mode);
    if (opts.mode !== 'recorded') {
      const recordingPath = opts.recording ? resolve(opts.recording) : join(resultsDir, 'recording.json');
      writeJson(recordingPath, redact({
        schema: 'streetui-ai-eval-recording/v2',
        generatedAt: new Date().toISOString(),
        mode: opts.mode,
        agent: { id: opts.agent, cliVersion: detection[0]?.cliVersion ?? null, adapter: detection[0]?.adapter ?? opts.agent, authAvailable: detection[0]?.authAvailable ?? 'unknown', model: run.results.find((r) => r.agentResult?.model)?.agentResult.model ?? null },
        provenance: { ...provenance(opts.condition), scorerVersion: SCORER_VERSION },
        tasks: await recordingEntries(run.results)
      }).value);
      console.log(`Recording: ${recordingPath}`);
    }
  }

  writeJson(reportFile, redact({ timestamp: new Date().toISOString(), mode: opts.mode, agent: opts.agent, results: allRuns[0]?.results, summary: allRuns[0]?.summary, runs: allRuns }).value);
  console.log(`\nResults: ${reportFile}`);
  if (allRuns.every((run) => run.summary.scored === 0)) process.exitCode = 1;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

export async function spawnProcess(cmd, args, cwd, input = '', timeoutMs = 120000) {
  const { runProcess } = await import('./process.mjs');
  return runProcess(cmd, args, { cwd, input, timeoutMs });
}
if (isMain) {
  main().catch((error) => {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  });
}
