#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, rmSync, cpSync, symlinkSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { runProcess } from './process.mjs';
import { scoreApiSources, scoreTypeScript, scoreBuild, SCORER_VERSION } from './scorer.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const resultsDir = join(__dirname, 'results');
const tasksDir = join(__dirname, 'tasks');
const TASK_NAMES = { '01': 'basic-app', '02': 'component-dsl', '03': 'reactive-state', '04': 'styling-theming', '05': 'routing', '06': 'forms-validation', '07': 'data-fetching', '08': 'ssr-hydration', '09': 'testing-components', '10': 'rendering-defect' };

// These reasons are the confirmed false positives: the harness matched agent
// chatter ("unauthenticated", "copilot cli") on an exit-0 successful run.
const FALSE_POSITIVE_REASONS = new Set(['auth-unavailable', 'copilot-cli-not-installed']);

function hashFiles(files) {
  const hash = createHash('sha256');
  for (const file of files) { hash.update(file); hash.update('\0'); hash.update(readFileSync(file)); hash.update('\0'); }
  return hash.digest('base64url');
}
function walkFiles(dir) { if (!existsSync(dir)) return []; const out = []; const walk = (c) => { for (const e of readdirSync(c)) { const f = join(c, e); if (statSync(f).isDirectory()) walk(f); else out.push(f); } }; walk(dir); return out; }

const templateDir = join(__dirname, 'templates/streetui-eval-template');
function templateSourceFingerprint() { return hashFiles(walkFiles(join(templateDir, 'src')).filter((f) => /\.(ts|tsx|js|jsx)$/.test(f))); }
function sourceChanged(sourceFiles) {
  const hash = createHash('sha256');
  for (const f of [...sourceFiles].sort((a, b) => a.path.localeCompare(b.path))) hash.update(`${f.path}\0${f.content}\0`);
  return hash.digest('base64url') !== templateSourceFingerprint();
}

function captureSources(projectDir) {
  const srcDir = join(projectDir, 'src');
  const files = []; if (!existsSync(srcDir)) return files;
  const walk = (c) => { for (const e of readdirSync(c)) { if (['node_modules', 'dist', '.git'].includes(e)) continue; const f = join(c, e); if (statSync(f).isDirectory()) walk(f); else if (/\.(ts|tsx|js|jsx)$/.test(f)) files.push(f); } };
  walk(srcDir);
  return files.map((p) => ({ path: relative(srcDir, p), content: readFileSync(p, 'utf8') }));
}

async function scoreFromDir(taskId, projectDir) {
  const sourceFiles = captureSources(projectDir);
  if (!sourceChanged(sourceFiles)) return { api: 0, typescript: null, build: null, total: 0, maxScore: 3, sourceFiles, sourceModified: false };
  const localTsc = join(projectDir, 'node_modules/typescript/bin/tsc');
  const rootTsc = join(root, 'node_modules/typescript/bin/tsc');
  const tscBin = existsSync(localTsc) ? localTsc : rootTsc;
  const typecheckResult = existsSync(tscBin) ? await runProcess(process.execPath, [tscBin, '--noEmit', '-p', 'tsconfig.json'], { cwd: projectDir, timeoutMs: 60000 }) : { exitCode: null, stdout: '', stderr: '', errorCode: null, events: [], timedOut: false };
  const buildResult = await runProcess('npm', ['run', 'build'], { cwd: projectDir, timeoutMs: 120000 });
  const typecheck = { ...typecheckResult, output: `${typecheckResult.stdout ?? ''}${typecheckResult.stderr ?? ''}` };
  const build = { ...buildResult, output: `${buildResult.stdout ?? ''}${buildResult.stderr ?? ''}` };
  const api = scoreApiSources(taskId, sourceFiles.map((f) => f.content));
  const typescript = scoreTypeScript(typecheck);
  const buildScore = scoreBuild(build);
  const total = api + (typescript ?? 0) + (buildScore ?? 0);
  const maxScore = 3 + (typescript === null ? 0 : 3) + (buildScore === null ? 0 : 3);
  return { api, typescript, build: buildScore, total, maxScore, sourceFiles, typecheckResult: typecheck, buildResult: build, sourceModified: true };
}

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { reportPath: null, outputDir: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--report' && args[i + 1]) opts.reportPath = args[++i];
    else if (args[i] === '--out' && args[i + 1]) opts.outputDir = args[++i];
    else if (args[i] === '--help') { console.log('Usage: rescore-blocked.mjs --report <report.json> --out <dir>'); process.exit(0); }
    else throw new Error(`Unknown arg ${args[i]}`);
  }
  if (!opts.reportPath || !opts.outputDir) throw new Error('--report and --out are required');
  return opts;
}

const revisionHasher = createHash('sha256');
for (const file of walkFiles(join(root, '.kilo/skills')).filter((f) => f.endsWith('.md'))) { revisionHasher.update(file); revisionHasher.update('\0'); revisionHasher.update(readFileSync(file)); revisionHasher.update('\0'); }
const skillRevision = revisionHasher.digest('base64url');
const taskSetHash = hashFiles(Object.keys(TASK_NAMES).map((id) => join(tasksDir, `${id}-${TASK_NAMES[id]}.md`)).filter((f) => existsSync(f)));

async function main() {
  const opts = parseArgs();
  const report = JSON.parse(readFileSync(resolve(opts.reportPath), 'utf8'));
  const outDir = resolve(opts.outputDir);
  mkdirSync(outDir, { recursive: true });
  const agentId = report.agent?.id ?? report.runs?.[0]?.agent ?? 'codex';
  const condition = report.results?.[0]?.condition ?? report.runs?.[0]?.condition ?? 'skills';
  const runId = report.runs?.[0]?.runId ?? report.results?.[0]?.runId ?? 'unknown';
  const tasks = [];
  let rescored = 0;

  for (const result of report.results ?? []) {
    if (result.status === 'BLOCKED' && FALSE_POSITIVE_REASONS.has(result.agentResult?.blockedReason) && result.agentResult?.exitCode === 0) {
      const projectDir = join(resultsDir, 'runs', runId, agentId, condition, `task-${result.taskId}`, 'project');
      if (!existsSync(join(projectDir, 'src'))) {
        console.log(`  SKIP rescore ${result.taskId} (project not found: ${projectDir})`);
        tasks.push({ taskId: result.taskId, agentResult: result.agentResult, status: 'still-blocked', note: 'false-positive fixed in code; original evidence preserved' });
        continue;
      }
      const score = await scoreFromDir(result.taskId, projectDir);
      rescored += 1;
      console.log(`  RESCORED task ${result.taskId}: api=${score.api} ts=${score.typescript} build=${score.build} total=${score.total}/${score.maxScore}`);
      tasks.push({ taskId: result.taskId, agentResult: result.agentResult, typecheckResult: score.typecheckResult, buildResult: score.buildResult, sourceFiles: score.sourceFiles, sourceModified: score.sourceModified, scoreResult: { taskId: result.taskId, api: score.api, typescript: score.typescript, build: score.build, total: score.total, maxScore: score.maxScore, sourceModified: score.sourceModified }, rescored: true });
      continue;
    }
    if (result.scoreResult) {
      const r = report.results.find((x) => x === result);
      tasks.push({ taskId: result.taskId, agentResult: r.agentResult, typecheckResult: r.typecheckResult, buildResult: r.buildResult, sourceFiles: result.sourceFiles ?? [], sourceModified: result.scoreResult.sourceModified ?? null });
    } else if (result.status === 'BLOCKED') {
      tasks.push({ taskId: result.taskId, agentResult: result.agentResult, status: 'still-blocked', note: result.agentResult.blockedReason });
    }
  }

  const recordingPath = join(outDir, 'recording.json');
  writeFileSync(recordingPath, `${JSON.stringify({
    schema: 'streetui-ai-eval-recording/v2',
    generatedAt: new Date().toISOString(),
    mode: 'live',
    agent: { id: agentId, cliVersion: report?.runs?.[0]?.detection?.cliVersion ?? null, adapter: agentId, authAvailable: report?.runs?.[0]?.detection?.authAvailable ?? 'unknown', model: report.results?.find((t) => t.agentResult?.model)?.agentResult.model ?? null },
    provenance: { taskSetHash, promptRevision: 'm25-1', skillRevision: condition === 'skills' ? skillRevision : 'none', condition, scorerVersion: SCORER_VERSION },
    rescoredFalsePositives: rescored,
    tasks
  }, null, 2)}\n`);
  console.log(`Wrote ${recordingPath} (${rescored} tasks rescored offline, recorded source + verification re-derived)`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((e) => { console.error(e); process.exit(1); });
