#!/usr/bin/env node
// Benchmark evidence audit: recompute counts from machine-readable output so a
// prose report can never silently drift from the evidence.
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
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

/**
 * Replay cross-check (M30.6): re-derive each recording's implementation totals
 * in recorded mode and compare against the bench summary's per-run groups.
 * Mismatches mean an aggregated report drifted from source evidence.
 * Local-only: recordings are gitignored.
 */
export function crossCheckReplay(bench, replayTotals) {
  const mismatches = [];
  const groups = (bench?.summaries ?? []).map((summary) => ({
    agent: summary.agent,
    condition: summary.condition,
    totalScore: summary.totalScore,
    maxScore: summary.maxScore
  }));
  for (const group of groups) {
    const key = `${group.agent}:${group.condition}`;
    const replayed = replayTotals[key];
    if (replayed === undefined) {
      mismatches.push(`${key}: no replayed evidence`);
      continue;
    }
    if (replayed.totalScore !== group.totalScore || replayed.maxScore !== group.maxScore) {
      mismatches.push(`${key}: summary ${group.totalScore}/${group.maxScore} vs replayed ${replayed.totalScore}/${replayed.maxScore}`);
    }
  }
  return { groups, mismatches };
}

function parseArgs(argv) {
  const opts = { calibration: null, bench: null, expectCriteriaTotal: null, recordings: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--calibration' && argv[i + 1]) opts.calibration = argv[++i];
    else if (argv[i] === '--bench' && argv[i + 1]) opts.bench = argv[++i];
    else if (argv[i] === '--expect-criteria-total' && argv[i + 1]) opts.expectCriteriaTotal = Number.parseInt(argv[++i], 10);
    else if (argv[i] === '--recordings' && argv[i + 1]) opts.recordings = argv[++i];
    else if (argv[i] === '--help') { console.log('Usage: benchmark-audit.mjs [--calibration <calibration.json>] [--bench <benchmark-summary.json>] [--expect-criteria-total N] [--recordings <glob>]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.calibration && !opts.bench) throw new Error('provide --calibration and/or --bench');
  const output = {};
  if (opts.calibration) output.calibration = auditCalibration(JSON.parse(readFileSync(resolve(opts.calibration), 'utf8')));
  if (opts.bench) output.benchmark = auditBenchmark(JSON.parse(readFileSync(resolve(opts.bench), 'utf8')));
  if (opts.bench && opts.recordings) {
    // Replay cross-check: re-derive implementation scores from the raw
    // recordings with the same m22-1 rules bench uses, then compare to the
    // summary. M28-era live recordings store raw evidence, not scoreResult.
    const benchData = JSON.parse(readFileSync(resolve(opts.bench), 'utf8'));
    const { readdirSync } = await import('node:fs');
    const { loadRecordingFile, summarizeRecordings } = await import('./bench.mjs');
    const dir = resolve(opts.recordings);
    const recordings = readdirSync(dir).filter((f) => f.endsWith('.json')).map((name) => loadRecordingFile(join(dir, name)));
    const replayed = summarizeRecordings(recordings);
    const replayTotals = {};
    for (const summary of replayed.summaries) {
      replayTotals[`${summary.agent}:${summary.condition}`] = { totalScore: summary.totalScore, maxScore: summary.maxScore };
    }
    const check = crossCheckReplay(benchData, replayTotals);
    output.replayCrossCheck = check;
  }
  console.log(JSON.stringify(output, null, 2));
  if (opts.expectCriteriaTotal !== null) {
    const actual = output.calibration?.criteria.total;
    if (actual === undefined) {
      console.error('MISMATCH: --expect-criteria-total requires --calibration');
      process.exitCode = 1;
    } else if (actual !== opts.expectCriteriaTotal) {
      console.error(`MISMATCH: expected criteria total ${opts.expectCriteriaTotal}, machine output has ${actual}`);
      process.exitCode = 1;
    }
  }
  if (output.replayCrossCheck?.mismatches.length) {
    for (const mismatch of output.replayCrossCheck.mismatches) console.error(`REPLAY MISMATCH: ${mismatch}`);
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => { console.error(`ERROR: ${error.message}`); process.exit(1); });
}
