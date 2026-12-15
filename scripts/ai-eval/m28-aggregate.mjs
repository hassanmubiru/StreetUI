#!/usr/bin/env node
// M28 aggregation helper. Merges executed runtime evidence (runtime-verify.mjs
// output) into the calibration JSON produced by `calibrate.mjs` so bench.mjs can
// report the behavioural dimension without re-running browsers inside calibrate.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');

export function loadRuntimeEvidence(runtimeDir) {
  const byLabel = new Map();
  if (!existsSync(runtimeDir)) return byLabel;
  for (const label of readdirSync(runtimeDir)) {
    const labelDir = join(runtimeDir, label);
    const engines = new Map();
    for (const engine of readdirSync(labelDir)) {
      const engineDir = join(labelDir, engine);
      const files = readdirSync(engineDir).filter((name) => /^runtime-task-\d+\.json$/.test(name));
      for (const name of files) {
        const evidence = JSON.parse(readFileSync(join(engineDir, name), 'utf8'));
        if (!engines.has(engine)) engines.set(engine, new Map());
        engines.get(engine).set(evidence.taskId, evidence);
      }
    }
    byLabel.set(label, engines);
  }
  return byLabel;
}

export function mergeRuntimeIntoCalibration(calibration, runtimeByLabel) {
  const merged = JSON.parse(JSON.stringify(calibration));
  for (const run of merged.recordings ?? []) {
    const engines = runtimeByLabel.get(run.label);
    if (!engines) continue;
    for (const row of run.taskRows ?? []) {
      const runtime = [];
      for (const [engine, tasks] of engines) {
        const evidence = tasks.get(row.taskId);
        if (!evidence) continue;
        runtime.push({
          engine,
          status: evidence.status,
          reason: evidence.reason ?? null,
          browserVersion: evidence.browserVersion ?? null,
          checks: (evidence.checks ?? []).map((check) => ({ id: check.id, status: check.status, confidence: check.confidence }))
        });
      }
      if (runtime.length) row.runtime = runtime;
    }
  }
  return merged;
}

function parseArgs(argv) {
  const opts = { out: null, calibration: null, requireRuntime: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (argv[i] === '--calibration' && argv[i + 1]) opts.calibration = argv[++i];
    else if (argv[i] === '--require-runtime') opts.requireRuntime = true;
    else if (argv[i] === '--help') { console.log('Usage: m28-aggregate.mjs --out <m28 dir> [--calibration <base.json>] [--require-runtime]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
  }
  opts.out = resolve(opts.out ?? join(root, 'benchmarks/results/ai-eval/m28'));
  opts.calibration = resolve(opts.calibration ?? join(opts.out, 'calibration-base.json'));
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const calibration = JSON.parse(readFileSync(opts.calibration, 'utf8'));
  const runtimeByLabel = loadRuntimeEvidence(join(opts.out, 'runtime'));
  const merged = mergeRuntimeIntoCalibration(calibration, runtimeByLabel);
  const withRuntime = merged.recordings.filter((run) => (run.taskRows ?? []).some((row) => row.runtime?.length));
  mkdirSync(opts.out, { recursive: true });
  const outPath = join(opts.out, 'calibration-merged.json');
  writeFileSync(outPath, `${JSON.stringify(merged, null, 2)}\n`);
  console.log(`[m28] merged runtime for ${withRuntime.length}/${merged.recordings.length} recordings -> ${outPath}`);
  if (opts.requireRuntime && withRuntime.length !== merged.recordings.length) process.exitCode = 1;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
