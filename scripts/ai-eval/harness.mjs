#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const templateDir = join(__dirname, 'templates/streetui-eval-template');
const resultsDir = join(__dirname, 'results');
const tasksDir = join(__dirname, 'tasks');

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
  --mode <sim|live>             Execution mode (default: sim)
  --agent <claude|copilot|codex>  AI agent for live mode (default: claude)
  --tasks <01,02,...>          Filter tasks to run (default: all)
  --skip-build                 Do not run production builds
  --skip-typecheck             Do not run TypeScript checks
  --skip-verify                Skip both build and TypeScript checks
  --output <path>              JSON report path (default: results/eval-<timestamp>.json)
  --help                       Show this help

Recorded mode and live-agent scores are not available until their integrations are implemented.`);
}

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { mode: 'sim', agent: 'claude', taskFilter: null, skipBuild: false, skipTypecheck: false, output: null };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--mode' && args[i + 1]) opts.mode = args[++i];
    else if (arg === '--agent' && args[i + 1]) opts.agent = args[++i];
    else if (arg === '--tasks' && args[i + 1]) opts.taskFilter = args[++i].split(',').map((n) => n.padStart(2, '0'));
    else if (arg === '--skip-build') opts.skipBuild = true;
    else if (arg === '--skip-typecheck') opts.skipTypecheck = true;
    else if (arg === '--skip-verify') opts.skipBuild = opts.skipTypecheck = true;
    else if (arg === '--output' && args[i + 1]) opts.output = args[++i];
    else if (arg === '--help') { printHelp(); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
  }
  if (opts.mode === 'recorded') throw new Error('Recorded mode is not implemented; no result was produced');
  if (!['sim', 'live'].includes(opts.mode)) throw new Error(`Invalid mode: ${opts.mode}`);
  if (!['claude', 'copilot', 'codex'].includes(opts.agent)) throw new Error(`Invalid agent: ${opts.agent}`);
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

function listProjectFiles(dir) {
  const files = [];
  if (!existsSync(dir)) return files;
  const walk = (current) => {
    for (const entry of readdirSync(current)) {
      if (['node_modules', 'dist', '.git'].includes(entry)) continue;
      const full = join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|jsx)$/.test(full)) files.push(full);
    }
  };
  walk(dir);
  return files;
}

function extractTaskPrompt(taskContent) {
  const scenario = taskContent.match(/## Scenario\n([\s\S]*?)(?=\n## Task)/)?.[1].trim() ?? '';
  const task = taskContent.match(/## Task\n([\s\S]*?)(?=\n## |$)/)?.[1].trim() ?? '';
  return `You are a StreetUI expert. Complete the following task using the public StreetUI API:\n\n${scenario}\n\nTask: ${task}\n\nWhen done, ensure npm run build succeeds.`;
}

async function scoreTask(taskId, taskDir, agentResult, typecheckResult, buildResult) {
  const { scoreApiCorrectness, scoreTypeScript, scoreBuild } = await import('./scorer.mjs');
  const files = listProjectFiles(join(taskDir, 'project', 'src'));
  const api = scoreApiCorrectness(taskId, files);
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

async function main() {
  const opts = parseArgs();
  console.log(`\n=== StreetUI AI Evaluation Harness ===`);
  console.log(`Mode: ${opts.mode} | Agent: ${opts.agent}\n`);
  mkdirSync(resultsDir, { recursive: true });

  const tasks = opts.taskFilter ?? ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'];
  const results = [];
  for (const taskId of tasks) {
    const taskContent = loadTask(taskId);
    if (!taskContent) throw new Error(`Task file not found: ${TASK_FILES[taskId]}`);
    console.log(`\n[${taskId}] ${TASK_NAMES[taskId]}`);
    const taskDir = setupTask(taskId);
    const taskPrompt = extractTaskPrompt(taskContent);

    let agentResult;
    if (opts.mode === 'sim') {
      const { runSimulation } = await import('./simulator.mjs');
      agentResult = await runSimulation(taskId, taskDir, taskPrompt);
      console.log(`  sim: ${agentResult.events.length} events`);
    } else {
      agentResult = await runLiveAgent(opts.agent, taskDir, taskPrompt);
      if (agentResult.errorCode === 'ENOENT') {
        console.log(`  agent: BLOCKED (${opts.agent} CLI is not installed)`);
        results.push({ taskId, mode: opts.mode, agent: opts.agent, status: 'BLOCKED', agentResult });
        continue;
      }
      console.log(`  agent: exit=${agentResult.exitCode}, events=${agentResult.events.length}`);
    }

    const typecheckResult = await verifyTypecheck(taskDir, opts.skipTypecheck);
    const buildResult = await verifyBuild(taskDir, opts.skipBuild);
    console.log(`  typecheck: ${verificationLabel(typecheckResult)}`);
    console.log(`  build: ${verificationLabel(buildResult)}`);
    const scoreResult = await scoreTask(taskId, taskDir, agentResult, typecheckResult, buildResult);
    const tsLabel = scoreResult.typescript ?? 'skip';
    const buildLabel = scoreResult.build ?? 'skip';
    console.log(`  score: api=${scoreResult.api} ts=${tsLabel} build=${buildLabel} total=${scoreResult.total}/${scoreResult.maxScore}`);
    results.push({ taskId, mode: opts.mode, agent: opts.agent, status: 'SCORED', scoreResult, agentResult, typecheckResult, buildResult });
  }

  const scored = results.filter((result) => result.scoreResult);
  const summary = scored.reduce((acc, result) => {
    const score = result.scoreResult;
    acc.totalApi += score.api;
    acc.totalTs += score.typescript ?? 0;
    acc.totalBuild += score.build ?? 0;
    acc.totalScore += score.total;
    acc.maxApi += 3;
    acc.maxTs += score.typescript === null ? 0 : 3;
    acc.maxBuild += score.build === null ? 0 : 3;
    acc.maxScore += score.maxScore;
    return acc;
  }, { totalApi: 0, totalTs: 0, totalBuild: 0, totalScore: 0, maxApi: 0, maxTs: 0, maxBuild: 0, maxScore: 0 });

  console.log(`\n=== Aggregate ===`);
  console.log(`  Tasks scored: ${scored.length}/${tasks.length}; blocked: ${results.length - scored.length}`);
  console.log(`  API: ${summary.totalApi}/${summary.maxApi}`);
  console.log(`  TypeScript: ${summary.totalTs}/${summary.maxTs}`);
  console.log(`  Build: ${summary.totalBuild}/${summary.maxBuild}`);
  console.log(`  TOTAL: ${summary.totalScore}/${summary.maxScore}`);
  if (opts.mode === 'sim') {
    console.log('  STATUS: SIMULATION COMPLETE — infrastructure smoke test only, not agent proficiency evidence');
  } else if (scored.length === 10 && summary.totalScore >= 23) {
    console.log('  STATUS: StreetUI Proficient');
  } else if (scored.length) {
    console.log('  STATUS: Evaluation complete; proficiency requires all 10 tasks and at least 23/27');
  }

  const reportFile = opts.output ? resolve(opts.output) : join(resultsDir, `eval-${Date.now()}.json`);
  mkdirSync(dirname(reportFile), { recursive: true });
  writeFileSync(reportFile, `${JSON.stringify({ timestamp: new Date().toISOString(), mode: opts.mode, agent: opts.agent, results, summary }, null, 2)}\n`);
  console.log(`\nResults: ${reportFile}`);
  if (!scored.length) process.exitCode = 1;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  });
}
