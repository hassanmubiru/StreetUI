#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const templateDir = join(__dirname, 'templates/streetui-eval-template');
const resultsDir = join(__dirname, 'results');
const tasksDir = join(__dirname, 'tasks');

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { mode: 'sim', agent: 'claude', taskFilter: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--mode' && args[i + 1]) opts.mode = args[++i];
    else if (args[i] === '--agent' && args[i + 1]) opts.agent = args[++i];
    else if (args[i] === '--tasks' && args[i + 1]) opts.taskFilter = args[++i].split(',').map(n => n.padStart(2, '0'));
    else if (args[i] === '--help') { printHelp(); process.exit(0); }
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: node harness.mjs [options]
Options:
  --mode <live|sim|recorded>   Execution mode (default: sim)
  --agent <claude|copilot|codex>  AI agent (default: claude)
  --tasks <01,02,...>         Filter tasks to run (default: all)
  --help                       Show this help`);
}

const TASK_NAMES = {
  '01': 'basic-app', '02': 'component-dsl', '03': 'reactive-state',
  '04': 'styling-theming', '05': 'routing', '06': 'forms-validation',
  '07': 'data-fetching', '08': 'ssr-hydration', '09': 'testing-components',
  '10': 'rendering-defect'
};

const TASK_FILES = {
  '01': '01-basic-app.md',
  '02': '02-component-dsl.md',
  '03': '03-reactive-state.md',
  '04': '04-styling-theming.md',
  '05': '05-routing.md',
  '06': '06-forms-validation.md',
  '07': '07-data-fetching.md',
  '08': '08-ssr-hydration.md',
  '09': '09-testing-components.md',
  '10': '10-rendering-defect.md'
};

function loadTask(taskId) {
  const taskPath = join(tasksDir, TASK_FILES[taskId]);
  if (!existsSync(taskPath)) return null;
  return readFileSync(taskPath, 'utf8');
}

async function setupTask(taskId) {
  const taskDir = join(resultsDir, `task-${taskId}`);
  if (existsSync(taskDir)) rmSync(taskDir, { recursive: true });
  mkdirSync(taskDir, { recursive: true });
  cpSync(templateDir, join(taskDir, 'project'), { recursive: true });
  return taskDir;
}

function spawnProcess(cmd, args, cwd, input) {
  return new Promise((resolve) => {
    const result = { stdout: '', stderr: '', exitCode: null, events: [] };
    const child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    if (input) { child.stdin.write(input); child.stdin.end(); }
    child.stdout.on('data', (d) => { result.stdout += d.toString(); result.events.push(d.toString()); });
    child.stderr.on('data', (d) => { result.stderr += d.toString(); });
    child.on('close', (code) => { result.exitCode = code; resolve(result); });
    child.on('error', (e) => { result.stderr = e.message; resolve(result); });
    setTimeout(() => { child.kill(); resolve({ ...result, exitCode: -2, stderr: 'timeout' }); }, 120000);
  });
}

async function runLiveAgent(agent, taskDir, taskPrompt) {
  const projectDir = join(taskDir, 'project');
  if (agent === 'claude') {
    return spawnProcess('claude', ['--print', '--output-format', 'stream-json'], projectDir, taskPrompt);
  }
  if (agent === 'copilot') {
    return spawnProcess('gh', ['copilot', 'invoke'], projectDir, taskPrompt);
  }
  if (agent === 'codex') {
    return spawnProcess('codex', ['--print'], projectDir, taskPrompt);
  }
  return { exitCode: -1, stderr: `Unknown agent: ${agent}`, stdout: '', events: [] };
}

async function verifyTypecheck(taskDir) {
  const projectDir = join(taskDir, 'project');
  const tscBin = join(projectDir, 'node_modules/typescript/bin/tsc');
  if (!existsSync(tscBin)) {
    const fallback = join(root, 'node_modules/typescript/bin/tsc');
    if (!existsSync(fallback)) return { exitCode: null, output: 'tsc not available' };
    return spawnProcess(process.execPath, [fallback, '--noEmit', '-p', 'tsconfig.json'], projectDir);
  }
  return spawnProcess(process.execPath, [tscBin, '--noEmit', '-p', 'tsconfig.json'], projectDir);
}

async function verifyBuild(taskDir) {
  const projectDir = join(taskDir, 'project');
  return new Promise((resolve) => {
    const result = { exitCode: null, output: '' };
    const child = spawn('npm', ['run', 'build'], { cwd: projectDir, stdio: 'pipe' });
    child.stdout.on('data', (d) => { result.output += d.toString(); });
    child.stderr.on('data', (d) => { result.output += d.toString(); });
    child.on('close', (code) => { result.exitCode = code; resolve(result); });
    child.on('error', (e) => { result.exitCode = -1; result.output = e.message; resolve(result); });
    setTimeout(() => { child.kill(); resolve({ ...result, exitCode: -2, output: 'timeout' }); }, 120000);
  });
}

function listProjectFiles(dir) {
  const files = [];
  const walk = (d) => {
    try {
      for (const entry of readdirSync(d)) {
        const full = join(d, entry);
        try {
          if (statSync(full).isDirectory()) walk(full);
          else if (/\.(ts|tsx|js|jsx)$/.test(full)) files.push(full);
        } catch {}
      }
    } catch {}
  };
  walk(dir);
  return files;
}

function extractTaskPrompt(taskContent, agent) {
  const scenarioMatch = taskContent.match(/## Scenario\n([\s\S]*?)(?=\n## Task)/);
  const taskMatch = taskContent.match(/## Task\n([\s\S]*?)(?=\n## |$)/);
  const scenario = scenarioMatch ? scenarioMatch[1].trim() : '';
  const task = taskMatch ? taskMatch[1].trim() : '';
  const intro = 'You are a StreetUI expert. Use the streetui-getting-started skill to create a new project, then complete the following task:\n\n';
  return `${intro}${scenario ? scenario + '\n\n' : ''}Task: ${task}\n\nWhen done, ensure npm run build succeeds.`;
}

async function scoreTask(taskId, taskDir, agentResult, typecheckResult, buildResult, taskContent) {
  const { scoreApiCorrectness, scoreTypeScript, scoreBuild } = await import('./scorer.mjs');
  const files = listProjectFiles(join(taskDir, 'project'));
  const api = scoreApiCorrectness(taskId, files, agentResult, taskContent);
  const ts = scoreTypeScript(taskId, files, typecheckResult, taskContent);
  const build = scoreBuild(taskId, files, buildResult, taskContent);
  return { taskId, api, typescript: ts, build, total: api + ts + build };
}

async function runSimulation(taskId, taskDir, taskPrompt) {
  const { runSimulation: sim } = await import('./simulator.mjs');
  return sim(taskId, taskDir, taskPrompt);
}

async function main() {
  const opts = parseArgs();
  console.log(`\n=== StreetUI AI Evaluation Harness ===`);
  console.log(`Mode: ${opts.mode} | Agent: ${opts.agent}\n`);

  mkdirSync(resultsDir, { recursive: true });

  const allTasks = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'];
  const tasks = opts.taskFilter || allTasks;
  const results = [];

  for (const taskId of tasks) {
    const taskContent = loadTask(taskId);
    if (!taskContent) { console.log(`SKIP ${taskId}: task file not found`); continue; }
    const taskName = TASK_NAMES[taskId] || taskId;
    console.log(`\n[${taskId}] ${taskName}`);

    const taskDir = await setupTask(taskId);
    const taskPrompt = extractTaskPrompt(taskContent, opts.agent);

    let agentResult;
    if (opts.mode === 'sim') {
      agentResult = await runSimulation(taskId, taskDir, taskPrompt);
      console.log(`  sim: ${agentResult.events.length} events`);
    } else if (opts.mode === 'recorded') {
      console.log(`  recorded: reading from results directory...`);
      agentResult = { stdout: '', stderr: '', exitCode: 0, events: [] };
    } else {
      agentResult = await runLiveAgent(opts.agent, taskDir, taskPrompt);
      console.log(`  agent: exit=${agentResult.exitCode ?? 'running'}, events=${agentResult.events.length}`);
    }

    const typecheckResult = await verifyTypecheck(taskDir);
    const buildResult = await verifyBuild(taskDir);
    console.log(`  typecheck: exit=${typecheckResult.exitCode ?? 'ok'}`);
    console.log(`  build: exit=${buildResult.exitCode ?? 'ok'}`);

    const scoreResult = await scoreTask(taskId, taskDir, agentResult, typecheckResult, buildResult, taskContent);
    console.log(`  score: api=${scoreResult.api} ts=${scoreResult.typescript} build=${scoreResult.build} total=${scoreResult.total}/9`);
    results.push({ taskId, mode: opts.mode, agent: opts.agent, scoreResult, agentResult, typecheckResult, buildResult });
  }

  const summary = results.reduce((acc, r) => ({
    totalApi: acc.totalApi + (r.scoreResult?.api ?? 0),
    totalTs: acc.totalTs + (r.scoreResult?.typescript ?? 0),
    totalBuild: acc.totalBuild + (r.scoreResult?.build ?? 0),
    totalScore: acc.totalScore + (r.scoreResult?.total ?? 0),
  }), { totalApi: 0, totalTs: 0, totalBuild: 0, totalScore: 0 });

  const maxPossible = results.length * 9;
  console.log(`\n=== Aggregate Score ===`);
  console.log(`  Tasks: ${results.length}/10`);
  console.log(`  API: ${summary.totalApi}/${results.length * 3}`);
  console.log(`  TypeScript: ${summary.totalTs}/${results.length * 3}`);
  console.log(`  Build: ${summary.totalBuild}/${results.length * 3}`);
  console.log(`  TOTAL: ${summary.totalScore}/${maxPossible} (${maxPossible > 0 ? Math.round(summary.totalScore / maxPossible * 100) : 0}%)`);
  if (summary.totalScore >= 23 && results.length === 10) console.log(`  STATUS: StreetUI Proficient`);
  else if (summary.totalScore >= 15) console.log(`  STATUS: Developing`);
  else console.log(`  STATUS: Needs Improvement`);

  const reportFile = join(resultsDir, `eval-${Date.now()}.json`);
  writeFileSync(reportFile, JSON.stringify({ timestamp: new Date().toISOString(), mode: opts.mode, agent: opts.agent, results, summary }, null, 2));
  console.log(`\nResults: ${reportFile}`);
}

main().catch((e) => { console.error(e); process.exit(1); });