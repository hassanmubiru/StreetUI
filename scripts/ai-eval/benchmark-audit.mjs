#!/usr/bin/env node
// Benchmark evidence audit: recompute counts from machine-readable output so a
// prose report can never silently drift from the evidence.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function auditCalibration(calibration) {
  const criteria = { total: 0, PASS: 0, FAIL: 0, UNVERIFIABLE: 0, BLOCKED: 0 };
  const runtime = {};
  let taskRows = 0;
  for (const run of calibration?.recordings ?? []) {
    for (const row of run.taskRows ?? []) {
      taskRows += 1;
      const summary = row.criteriaSummary ?? {};
      criteria.total += summary.total ?? 0;
      for (const status of ['PASS', 'FAIL', 'UNVERIFIABLE', 'BLOCKED']) criteria[status] += summary[status] ?? 0;
      for (const engineRun of row.runtime ?? []) {
        runtime[engineRun.status] = (runtime[engineRun.status] ?? 0) + 1;
      }
    }
  }
  return {
    recordings: (calibration?.recordings ?? []).length,
    taskRows,
    criteria,
    runtime
  };
}

export function auditBenchmark(bench) {
  const groups = (bench?.summaries ?? []).map((summary) => ({
    agent: summary.agent,
    condition: summary.condition,
    repeats: summary.repeats,
    tasksScored: summary.tasksScored,
    blockedTasks: summary.blockedTasks,
    totalScore: summary.totalScore,
    maxScore: summary.maxScore
  }));
  const delta = (bench?.skillsDelta ?? []).map((entry) => ({ agent: entry.agent, delta: entry.delta, apiDelta: entry.apiDelta }));
  return { groups, delta };
}

function parseArgs(argv) {
  const opts = { calibration: null, bench: null, expectCriteriaTotal: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--calibration' && argv[i + 1]) opts.calibration = argv[++i];
    else if (argv[i] === '--bench' && argv[i + 1]) opts.bench = argv[++i];
    else if (argv[i] === '--expect-criteria-total' && argv[i + 1]) opts.expectCriteriaTotal = Number.parseInt(argv[++i], 10);
    else if (argv[i] === '--help') { console.log('Usage: benchmark-audit.mjs [--calibration <calibration.json>] [--bench <benchmark-summary.json>] [--expect-criteria-total N]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.calibration && !opts.bench) throw new Error('provide --calibration and/or --bench');
  const output = {};
  if (opts.calibration) output.calibration = auditCalibration(JSON.parse(readFileSync(resolve(opts.calibration), 'utf8')));
  if (opts.bench) output.benchmark = auditBenchmark(JSON.parse(readFileSync(resolve(opts.bench), 'utf8')));
  console.log(JSON.stringify(output, null, 2));
  if (opts.expectCriteriaTotal !== null) {
    const actual = output.calibration?.criteria.total;
    if (actual !== opts.expectCriteriaTotal) {
      console.error(`MISMATCH: expected criteria total ${opts.expectCriteriaTotal}, machine output has ${actual}`);
      process.exitCode = 1;
    }
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
