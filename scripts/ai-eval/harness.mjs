#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const templateDir = join(__dirname, 'templates/streetui-eval-template');
const resultsDir = join(__dirname, 'results');
const tasksDir = join(__dirname, 'tasks');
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

function printHelp() {
  console.log(`Usage: node harness.mjs [options]
Options:
  --mode <sim|live|recorded>   Execution mode (default: sim)
  --agent <claude|copilot|codex>  AI agent for live mode (default: claude)
  --compare <agent,agent,...>  Run the same tasks with two or more agents
  --replay <path>              Recording JSON or directory for recorded mode
  --recording <path>           Recording output for a single-agent run
  --tasks <01,02,...>          Filter tasks to run (default: all)
  --skip-build                 Do not run production builds
  --skip-typecheck             Do not run TypeScript checks
  --skip-verify                Skip both build and TypeScript checks
  --output <path>              JSON report path (default: results/eval-<timestamp>.json)
  --help                       Show this help

Single-agent sim/live runs write results/recording.json by default. Compare runs
write results/recording-<agent>.json. Replay never spawns an agent or rebuilds.`);
}

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { mode: 'sim', agent: 'claude', compare: null, replay: null, recording: null, taskFilter: null, skipBuild: false, skipTypecheck: false, output: null };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--mode' && args[i + 1]) opts.mode = args[++i];
    else if (arg === '--agent' && args[i + 1]) opts.agent = args[++i];
    else if (arg === '--compare' && args[i + 1]) opts.compare = [...new Set(args[++i].split(',').map((agent) => agent.trim()).filter(Boolean))];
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
  const agents = opts.compare ?? [opts.agent];
  const invalidAgents = agents.filter((agent) => !['claude', 'copilot', 'codex'].includes(agent));
  if (invalidAgents.length) throw new Error(`Invalid agent(s): ${invalidAgents.join(', ')}`);
  if (opts.compare && opts.compare.length < 2) throw new Error('--compare requires at least two distinct agents');
  if (opts.compare && opts.mode === 'recorded') throw new Error('--compare cannot be combined with recorded mode');
  if (opts.compare && opts.recording) throw new Error('--recording is only supported for single-agent runs');
  if (opts.mode === 'recorded' && !opts.replay) throw new Error('Recorded mode requires --replay <recording.json|directory>');
  if (opts.replay && opts.mode !== 'recorded') throw new Error('--replay requires --mode recorded');
  const invalidTasks = (opts.taskFilter ?? []).filter((id) => !TASK_FILES[id]);
  if (invalidTasks.length) throw new Error(`Unknown task(s): ${invalidTasks.join(', ')}`);
  return opts;
}

function loadTask(taskId) {
  const taskPath = join(tasksDir, TASK_FILES[taskId]);
  return existsSync(taskPath) ? readFileSync(taskPath, 'utf8') : null;
}

function setupTask(taskId) {
  const taskDir = join(resultsDir, `task-${taskId}`);
  if (existsSync(taskDir)) rmSync(taskDir, { recursive: true });
  mkdirSync(taskDir, { recursive: true });
  cpSync(templateDir, join(taskDir, 'project'), { recursive: true });
  return taskDir;
}

export function spawnProcess(cmd, args, cwd, input = '', timeoutMs = 120000) {
  return new Promise((resolveResult) => {
    const result = { stdout: '', stderr: '', exitCode: null, errorCode: null, events: [] };
    let child;
    try {
      child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (error) {
      resolveResult({ ...result, exitCode: -1, errorCode: error.code ?? null, stderr: error.message });
      return;
    }

    let settled = false;
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      finish({ ...result, exitCode: -2, stderr: `${result.stderr}\nTimed out after ${timeoutMs}ms`.trim() });
    }, timeoutMs);

    function finish(value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveResult(value);
    }

    child.stdout.on('data', (data) => {
      result.stdout += data.toString();
      result.events.push(data.toString());
    });
    child.stderr.on('data', (data) => { result.stderr += data.toString(); });
    child.stdin.on('error', (error) => { result.stderr += `${error.message}\n`; });
    child.on('error', (error) => {
      finish({ ...result, exitCode: -1, errorCode: error.code ?? null, stderr: `${result.stderr}${error.message}` });
    });
    child.on('close', (code) => { finish({ ...result, exitCode: code }); });
    child.stdin.end(input);
  });
}

function runLiveAgent(agent, taskDir, taskPrompt) {
  const projectDir = join(taskDir, 'project');
  if (agent === 'claude') return spawnProcess('claude', ['--print', '--output-format', 'stream-json'], projectDir, taskPrompt);
  if (agent === 'copilot') return spawnProcess('gh', ['copilot', 'invoke'], projectDir, taskPrompt);
  return spawnProcess('codex', ['--print'], projectDir, taskPrompt);
}

function skippedVerification(reason) {
  return { exitCode: null, output: '', skipped: true, reason };
}

async function verifyTypecheck(taskDir, skip) {
  if (skip) return skippedVerification('--skip-typecheck');
  const projectDir = join(taskDir, 'project');
  const localTsc = join(projectDir, 'node_modules/typescript/bin/tsc');
  const rootTsc = join(root, 'node_modules/typescript/bin/tsc');
  const tscBin = existsSync(localTsc) ? localTsc : rootTsc;
  if (!existsSync(tscBin)) return skippedVerification('TypeScript is not installed');
  const result = await spawnProcess(process.execPath, [tscBin, '--noEmit', '-p', 'tsconfig.json'], projectDir, '', 60000);
  return { ...result, output: `${result.stdout}${result.stderr}` };
}

async function verifyBuild(taskDir, skip) {
  if (skip) return skippedVerification('--skip-build');
  const projectDir = join(taskDir, 'project');
  const result = await spawnProcess('npm', ['run', 'build'], projectDir, '', 120000);
  return { ...result, output: `${result.stdout}${result.stderr}` };
}

function captureSources(taskDir) {
  const srcDir = join(taskDir, 'project', 'src');
  const files = [];
  if (!existsSync(srcDir)) return files;
  const walk = (current) => {
    for (const entry of readdirSync(current)) {
      if (['node_modules', 'dist', '.git'].includes(entry)) continue;
      const full = join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|jsx)$/.test(full)) files.push(full);
    }
  };
  walk(srcDir);
  return files.map((path) => ({ path: relative(srcDir, path), content: readFileSync(path, 'utf8') }));
}

function extractTaskPrompt(taskContent) {
  const scenario = taskContent.match(/## Scenario\n([\s\S]*?)(?=\n## Task)/)?.[1].trim() ?? '';
  const task = taskContent.match(/## Task\n([\s\S]*?)(?=\n## |$)/)?.[1].trim() ?? '';
  return `You are a StreetUI expert. Complete the following task using the public StreetUI API:\n\n${scenario}\n\nTask: ${task}\n\nWhen done, ensure npm run build succeeds.`;
}

async function scoreTask(taskId, sourceFiles, typecheckResult, buildResult) {
  const { scoreApiSources, scoreTypeScript, scoreBuild } = await import('./scorer.mjs');
  const api = scoreApiSources(taskId, sourceFiles.map((file) => file.content));
  const typescript = scoreTypeScript(typecheckResult);
  const build = scoreBuild(buildResult);
  const total = api + (typescript ?? 0) + (build ?? 0);
  const maxScore = 3 + (typescript === null ? 0 : 3) + (build === null ? 0 : 3);
  return { taskId, api, typescript, build, total, maxScore };
}

function verificationLabel(result) {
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

function recordingEntries(results) {
  return results.filter((result) => result.scoreResult).map((result) => ({
    taskId: result.taskId,
    agentResult: result.agentResult,
    typecheckResult: result.typecheckResult,
    buildResult: result.buildResult,
    sourceFiles: result.sourceFiles
  }));
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function loadRecording(replayPath) {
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
    if (!entry.agentResult || typeof entry.agentResult !== 'object' ||
        !entry.typecheckResult || typeof entry.typecheckResult !== 'object' ||
        !entry.buildResult || typeof entry.buildResult !== 'object' ||
        !Array.isArray(entry.sourceFiles)) {
      throw new Error(`Recording task ${entry.taskId} is missing results or source evidence`);
    }
    if (entry.sourceFiles.some((file) => !file || typeof file.path !== 'string' || typeof file.content !== 'string')) {
      throw new Error(`Recording task ${entry.taskId} contains malformed source evidence`);
    }
    byTask.set(entry.taskId, entry);
  }
  return byTask;
}

async function runEvaluation(opts, agent, replay = null) {
  const tasks = opts.taskFilter ?? TASK_IDS;
  const results = [];
  for (const taskId of tasks) {
    const taskContent = loadTask(taskId);
    if (!taskContent) throw new Error(`Task file not found: ${TASK_FILES[taskId]}`);
    console.log(`\n[${taskId}] ${TASK_NAMES[taskId]}`);

    let taskDir = null;
    let agentResult;
    let typecheckResult;
    let buildResult;
    let sourceFiles;
    let status = 'SCORED';

    if (opts.mode === 'recorded') {
      const entry = replay.get(taskId);
      if (!entry) throw new Error(`Task ${taskId} is not present in the recording`);
      ({ agentResult, typecheckResult, buildResult, sourceFiles } = entry);
      status = 'REPLAYED';
      console.log(`  replay: ${agentResult.events?.length ?? 0} recorded events`);
    } else {
      taskDir = setupTask(taskId);
      const taskPrompt = extractTaskPrompt(taskContent);
      if (opts.mode === 'sim') {
        const { runSimulation } = await import('./simulator.mjs');
        agentResult = await runSimulation(taskId, taskDir, taskPrompt);
        console.log(`  sim: ${agentResult.events.length} events`);
      } else {
        agentResult = await runLiveAgent(agent, taskDir, taskPrompt);
        if (agentResult.errorCode === 'ENOENT') {
          console.log(`  agent: BLOCKED (${agent} CLI is not installed)`);
          results.push({ taskId, mode: opts.mode, agent, status: 'BLOCKED', agentResult });
          continue;
        }
        console.log(`  agent: exit=${agentResult.exitCode}, events=${agentResult.events.length}`);
      }
      typecheckResult = await verifyTypecheck(taskDir, opts.skipTypecheck);
      buildResult = await verifyBuild(taskDir, opts.skipBuild);
      sourceFiles = captureSources(taskDir);
    }

    console.log(`  typecheck: ${verificationLabel(typecheckResult)}`);
    console.log(`  build: ${verificationLabel(buildResult)}`);
    const scoreResult = await scoreTask(taskId, sourceFiles, typecheckResult, buildResult);
    console.log(`  score: api=${scoreResult.api} ts=${scoreResult.typescript ?? 'skip'} build=${scoreResult.build ?? 'skip'} total=${scoreResult.total}/${scoreResult.maxScore}`);
    results.push({ taskId, mode: opts.mode, agent, status, scoreResult, sourceFiles, agentResult, typecheckResult, buildResult });
  }
  return { agent, results, summary: buildSummary(results) };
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
    scored: run.summary.scored,
    blocked: run.results.length - run.summary.scored,
    totalScore: run.summary.totalScore,
    maxScore: run.summary.maxScore,
    api: run.summary.totalApi,
    typescript: run.summary.totalTs,
    build: run.summary.totalBuild
  }));
}

async function main() {
  const opts = parseArgs();
  console.log(`\n=== StreetUI AI Evaluation Harness ===`);
  console.log(`Mode: ${opts.mode} | Agent: ${opts.compare ? opts.compare.join(',') : opts.agent}\n`);
  mkdirSync(resultsDir, { recursive: true });
  const replay = opts.mode === 'recorded' ? loadRecording(opts.replay) : null;
  const taskCount = (opts.taskFilter ?? TASK_IDS).length;
  const reportFile = opts.output ? resolve(opts.output) : join(resultsDir, `eval-${Date.now()}.json`);

  if (opts.compare) {
    const runs = [];
    for (const agent of opts.compare) {
      console.log(`\n=== Agent: ${agent} ===`);
      const run = await runEvaluation(opts, agent);
      runs.push(run);
      printSummary(run, taskCount, opts.mode);
      const recordingPath = join(resultsDir, `recording-${agent}.json`);
      writeJson(recordingPath, { schema: 'streetui-ai-eval-recording/v1', mode: opts.mode, agent, tasks: recordingEntries(run.results) });
    }
    const comparison = buildComparison(runs);
    console.log('\n=== Agent Comparison ===');
    for (const row of comparison) console.log(`  ${row.agent}: ${row.totalScore}/${row.maxScore}, scored=${row.scored}, blocked=${row.blocked}`);
    writeJson(reportFile, { timestamp: new Date().toISOString(), mode: opts.mode, agents: opts.compare, comparison, runs });
    console.log(`\nResults: ${reportFile}`);
    if (runs.every((run) => run.summary.scored === 0)) process.exitCode = 1;
    return;
  }

  const run = await runEvaluation(opts, opts.agent, replay);
  printSummary(run, taskCount, opts.mode);
  if (opts.mode !== 'recorded') {
    const recordingPath = opts.recording ? resolve(opts.recording) : join(resultsDir, 'recording.json');
    writeJson(recordingPath, { schema: 'streetui-ai-eval-recording/v1', mode: opts.mode, agent: opts.agent, tasks: recordingEntries(run.results) });
    console.log(`Recording: ${recordingPath}`);
  }
  writeJson(reportFile, { timestamp: new Date().toISOString(), mode: opts.mode, agent: opts.agent, results: run.results, summary: run.summary });
  console.log(`\nResults: ${reportFile}`);
  if (!run.summary.scored) process.exitCode = 1;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  });
}
