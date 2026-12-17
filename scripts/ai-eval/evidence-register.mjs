#!/usr/bin/env node
// M30 evidence register: consolidates recorded evaluations from M25–M29 into
// one authoritative register with per-run verdicts. Reads only machine
// artifacts (recordings, manifests, reports); prose reports are cited, never
// trusted for numbers.
import { readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const REGISTER_SCHEMA = 'streetui-m30-evidence-register/v1';

const TEMPLATE_APP_MARKER = "page.text('Task in progress...')";
const DENIAL_MARKERS = ['No files were modified', 'nothing has been written yet', 'Permission denied because no interactive user response'];
const templateDir = join(__dirname, 'templates/streetui-eval-template');

let templateCodeCache = null;
/** Template code sources by POSIX-relative path (app.ts, main.ts, server.ts). */
function templateCodeSources() {
  if (templateCodeCache) return templateCodeCache;
  const map = new Map();
  const srcDir = join(templateDir, 'src');
  if (existsSync(srcDir)) {
    for (const name of readdirSync(srcDir).sort()) {
      if (/\.(ts|tsx|js|jsx)$/.test(name)) map.set(name, readFileSync(join(srcDir, name), 'utf8'));
    }
  }
  templateCodeCache = map;
  return map;
}

export function sha256Content(content) {
  return createHash('sha256').update(content).digest('hex');
}

/**
 * True when EVERY captured code source is byte-identical to the template.
 * A task that leaves app.ts untouched but adds a test file (task 09) is not a
 * template baseline.
 */
export function detectTemplateBaseline(sourceFiles) {
  const code = (sourceFiles ?? []).filter((file) => /\.(ts|tsx|js|jsx)$/.test(file?.path ?? ''));
  if (!code.length) return { baseline: false, reason: 'no-code-sources' };
  const templates = templateCodeSources();
  const app = code.find((file) => /(^|\/)app\.tsx?$/.test(file.path));
  if (!app) return { baseline: false, reason: 'no-app-source' };
  for (const file of code) {
    const name = file.path.split('/').pop();
    const templateContent = templates.get(name);
    if (templateContent === undefined || templateContent !== file.content) {
      return { baseline: false, reason: `code-source-differs:${file.path}` };
    }
  }
  return { baseline: true, reason: 'all-code-sources-match-template' };
}

/** True when the agent transcript itself reports that nothing was written. */
export function detectDenial(agentResult) {
  const text = `${agentResult?.stdout ?? ''}${(agentResult?.events ?? []).map(String).join('\n')}`;
  const hit = DENIAL_MARKERS.find((marker) => text.includes(marker));
  return hit ? { denied: true, marker: hit } : { denied: false };
}

export function classifyTask(task) {
  const baseline = detectTemplateBaseline(task.sourceFiles);
  const denial = detectDenial(task.agentResult);
  const scored = task.status === 'SCORED' && task.scoreResult != null;
  const blocked = Boolean(task.agentResult?.blockedReason) || task.agentResult?.timedOut === true;
  const hasSources = (task.sourceFiles ?? []).some((file) => /\.(ts|tsx|js|jsx)$/.test(file?.path ?? ''));
  let verdict;
  if (blocked) verdict = 'blocked';
  else if (baseline.baseline || denial.denied) verdict = 'template-baseline';
  else if (hasSources) verdict = 'genuine'; // verdict is about evidence authenticity; scoring is reported separately
  else verdict = 'unscored';
  return {
    taskId: task.taskId,
    status: task.status ?? 'UNKNOWN',
    score: scored ? task.scoreResult.total : null,
    sourceModifiedClaim: task.sourceModified ?? null,
    verdict,
    proof: {
      ...(baseline.baseline ? { templateBaseline: baseline.reason } : {}),
      ...(denial.denied ? { denialMarker: denial.marker } : {}),
      ...(task.agentResult?.blockedReason ? { blockedReason: task.agentResult.blockedReason } : {}),
      ...(task.agentResult?.timedOut ? { timedOut: true } : {}),
      ...(verdict === 'genuine' && !scored ? { scoreNotStoredInRecording: true } : {})
    }
  };
}

export function classifyRecording(recording) {
  const tasks = (recording.runs ?? recording.results ?? recording.tasks ?? []).map((task) =>
    task.taskId ? task : null
  ).filter(Boolean);
  const taskVerdicts = tasks.map(classifyTask);
  const counts = {
    completed: taskVerdicts.filter((task) => task.verdict === 'genuine').length,
    templateBaseline: taskVerdicts.filter((task) => task.verdict === 'template-baseline').length,
    blocked: taskVerdicts.filter((task) => task.verdict === 'blocked').length,
    unscored: taskVerdicts.filter((task) => task.verdict === 'unscored').length
  };
  let verdict = 'genuine';
  if (counts.completed === 0 && (counts.templateBaseline > 0 || counts.blocked > 0)) {
    verdict = counts.templateBaseline > 0 ? 'template-baseline' : 'blocked';
  } else if (counts.completed === 0) {
    verdict = 'unscored';
  } else if (counts.templateBaseline > 0 || counts.blocked > 0) {
    verdict = 'mixed';
  }
  const agent = recording.agent ?? recording.runs?.[0]?.agent ?? null;
  return {
    agent: typeof agent === 'string' ? agent : agent?.id ?? null,
    cliVersion: typeof agent === 'object' ? agent?.cliVersion ?? null : null,
    model: typeof agent === 'object' ? agent?.model ?? null : null,
    condition: recording.provenance?.condition ?? recording.condition ?? null,
    provenance: recording.provenance ?? null,
    recordedAt: recording.timestamp ?? recording.generatedAt ?? null,
    tasks: taskVerdicts,
    counts,
    verdict
  };
}

/** Read an artifact from the filesystem or a git ref (`git:<branch>:<path>`). */
export function readArtifact(source) {
  if (source.startsWith('git:')) {
    const withoutPrefix = source.slice(4);
    const splitAt = withoutPrefix.indexOf(':');
    const ref = withoutPrefix.slice(0, splitAt);
    const path = withoutPrefix.slice(splitAt + 1);
    let content;
    try {
      content = execFileSync('git', ['-C', root, 'show', `${ref}:${path}`], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).toString();
    } catch (error) {
      return { content: null, location: `${ref}:${path}`, available: false, error: String(error?.message ?? error).slice(0, 200) };
    }
    return { content, location: `${ref}:${path}`, available: true };
  }
  const resolved = resolve(source);
  if (!existsSync(resolved)) return { content: null, location: relative(root, resolved) || source, available: false };
  if (statSync(resolved).isDirectory()) {
    // Directory evidence (e.g. runtime verification trees): hash the sorted
    // file set so the entry is still tamper-evident.
    const files = [];
    const walk = (dir) => {
      for (const name of readdirSync(dir).sort()) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else files.push({ path: relative(resolved, full), content: readFileSync(full) });
      }
    };
    walk(resolved);
    const hash = createHash('sha256');
    for (const file of files) hash.update(`${file.path}\0${file.content}\0`);
    return { content: `${files.length} files`, location: relative(root, resolved) || source, available: true, sha256: hash.digest('hex'), fileCount: files.length };
  }
  const content = readFileSync(resolved, 'utf8');
  return { content, location: relative(root, resolved) || source, available: true };
}

export function registerEntry({ milestone, branch, commitSha, label, artifactSource, kind, note = null, claimedScore = null }) {
  const artifact = readArtifact(artifactSource);
  const entry = {
    milestone,
    branch,
    commitSha,
    label,
    kind,
    artifact: {
      location: artifact.location,
      available: artifact.available,
      sha256: artifact.available ? (artifact.sha256 ?? sha256Content(artifact.content)) : null,
      ...(artifact.fileCount ? { fileCount: artifact.fileCount } : {}),
      ...(artifact.error ? { error: artifact.error } : {})
    },
    verdict: 'unavailable',
    note,
    ...(claimedScore !== null ? { claimedScore } : {})
  };
  if (!artifact.available) return entry;
  // Availability/runtime-evidence entries carry no runs to classify; their
  // artifact availability IS the verdict.
  if (kind !== 'recording' && kind !== 'report-with-runs') {
    entry.verdict = 'evidence-only';
    return entry;
  }
  if (kind === 'recording' || kind === 'report-with-runs') {
    let parsed;
    try {
      parsed = JSON.parse(artifact.content);
    } catch {
      entry.verdict = 'unreadable';
      return entry;
    }
    const runs = parsed.runs ?? (parsed.tasks ? [{ tasks: parsed.tasks, agent: parsed.agent, provenance: parsed.provenance, timestamp: parsed.generatedAt }] : []);
    entry.runs = runs.map((run) => ({ ...classifyRecording(run), rawTasks: undefined }));
    const verdicts = [...new Set(entry.runs.map((run) => run.verdict))];
    entry.verdict = verdicts.length === 1 ? verdicts[0] : 'mixed';
  }
  return entry;
}

export function buildRegister({ m25RecordingsDir = null, outDir = null } = {}) {
  const mainCheckout = resolve(root, '../../..');
  const recordingsDir = m25RecordingsDir ?? join(mainCheckout, 'scripts/ai-eval/results');
  const m25Branch = 'm25-live-agent-evaluation';
  const m25Head = (() => {
    try {
      return execFileSync('git', ['-C', root, 'rev-parse', m25Branch]).toString().trim();
    } catch {
      return null;
    }
  })();

  const entries = [];
  // ── M25 ──────────────────────────────────────────────────────────────────
  entries.push(registerEntry({
    milestone: 'M25', branch: m25Branch, commitSha: m25Head,
    label: 'M25 report (headline: all three agents VERIFIED 90/90)',
    artifactSource: `git:${m25Branch}:M25-LIVE-AGENT-EVALUATION-REPORT.md`,
    kind: 'report',
    note: 'ERRATUM: the 90/90 claims are retracted as non-evidence. Root cause: the M25-era validity guard compared structurally different hashes (absolute-path template fingerprint vs relative-path source hash), so sourceModified was always true and untouched template placeholders scored 9/9. Proof below; genuine proficiency evidence is Codex M26/M28 only.',
    claimedScore: 'all three agents 90/90'
  }));
  entries.push(registerEntry({
    milestone: 'M25', branch: m25Branch, commitSha: m25Head,
    label: 'Three-agent live compare (2026-12-14T04:18Z)',
    artifactSource: `git:${m25Branch}:benchmarks/results/m25-live-compare-20261213.json`,
    kind: 'report-with-runs',
    claimedScore: 'claude 90/90, codex 90/90, copilot 90/90'
  }));
  for (const agent of ['codex', 'claude', 'copilot']) {
    entries.push(registerEntry({
      milestone: 'M25', branch: m25Branch, commitSha: m25Head,
      label: `Recording: ${agent} (2026-12-14T04:05–04:18)`,
      artifactSource: join(recordingsDir, `recording-${agent}.json`),
      kind: 'recording',
      claimedScore: agent === 'claude' ? '45/45 on five completed tasks (report §6.3)' : '90/90'
    }));
  }
  entries.push(registerEntry({
    milestone: 'M25', branch: m25Branch, commitSha: m25Head,
    label: 'Claude re-run tasks 02,03,04,06,07 (2026-12-15T05:33Z)',
    artifactSource: `git:${m25Branch}:benchmarks/results/m25-claude-rerun-tasks-20261214.json`,
    kind: 'report-with-runs',
    claimedScore: 'claude 90/90 via re-run (report §6.4)'
  }));
  entries.push({
    milestone: 'M25', branch: m25Branch, commitSha: m25Head,
    label: 'Codex pilot (m25-codex-pilot) and full suite (m25-codex-live), 2026-12-11',
    kind: 'recording', artifact: { location: 'not preserved in repo', available: false, sha256: null },
    verdict: 'unverified-superseded',
    note: 'The 2026-12-11 Codex 90/90 has no surviving recording with source evidence. Superseded by the M26 recordings and the M28 paired benchmark, which contain genuine Codex work verified down to runtime behavior.',
    claimedScore: 'codex 90/90 (pilot 9/9 + suite 90/90)'
  });

  // ── M26 ──────────────────────────────────────────────────────────────────
  const m26Artifacts = [
    ['m26-codex-skills-r1-recording.json', 'codex skills r1'],
    ['m26-codex-skills-r2-recording.json', 'codex skills r2'],
    ['m26-codex-skills-r3-recording/recording.json', 'codex skills r3 (corrected)'],
    ['m26-codex-no-skills-r1-recording/recording.json', 'codex no-skills r1 (corrected)'],
    ['m26-codex-no-skills-r2-recording/recording.json', 'codex no-skills r2 (corrected)']
  ];
  for (const [file, label] of m26Artifacts) {
    entries.push(registerEntry({
      milestone: 'M26', branch: 'main', commitSha: null,
      label: `Codex paired evidence: ${label}`,
      artifactSource: join(root, 'benchmarks/results/ai-eval', file),
      kind: 'recording',
      note: 'Genuine Codex work: real edits verified in M27/M28 down to runtime behavior (mount-time defects reproduced cross-engine).'
    }));
  }

  // ── M27 / M28 / M29 ─────────────────────────────────────────────────────
  entries.push(registerEntry({
    milestone: 'M27', branch: 'm27-multi-agent-benchmark', commitSha: null,
    label: 'Agent availability + smoke (network unreachable; all three blocked)',
    artifactSource: join(root, 'benchmarks/results/ai-eval/m27/smoke.json'),
    kind: 'availability'
  }));
  const m28Manifest = join(root, 'benchmarks/results/ai-eval/m28/manifest.json');
  if (existsSync(m28Manifest)) {
    const manifest = JSON.parse(readFileSync(m28Manifest, 'utf8'));
    for (const unit of manifest.units ?? []) {
      const recordingPath = join(root, 'benchmarks/results/ai-eval/m28/recordings', `${unit.runId}.json`);
      entries.push(registerEntry({
        milestone: 'M28', branch: 'm28-benchmark-completion', commitSha: null,
        label: `Codex paired suite unit: ${unit.runId} (${unit.condition})`,
        artifactSource: recordingPath,
        kind: 'recording',
        note: unit.status === 'complete' ? 'Genuine Codex work; 5-sample paired condition.' : `unit status: ${unit.status}`
      }));
    }
  } else {
    entries.push({ milestone: 'M28', label: 'M28 manifest', kind: 'recording', artifact: { location: 'benchmarks/results/ai-eval/m28/manifest.json', available: false, sha256: null }, verdict: 'unavailable' });
  }
  entries.push(registerEntry({
    milestone: 'M28', branch: 'm28-benchmark-completion', commitSha: null,
    label: 'Claude/Copilot availability (quota / model-credits blocked)',
    artifactSource: join(root, 'benchmarks/results/ai-eval/m28/smoke.json'),
    kind: 'availability',
    note: 'Claude: quota-exhausted (all ten tasks attempted individually, ~6s each, zero timeouts). Copilot: model claude-opus-4.5 unavailable, AI Credits 0.'
  }));
  for (const dir of ['benchmarks/results/ai-eval/m29/runtime-check', 'benchmarks/results/ai-eval/m28/runtime']) {
    if (existsSync(dir)) {
      entries.push(registerEntry({
        milestone: 'M29', branch: 'm29-ai-development-quality', commitSha: null,
        label: `Runtime verification evidence: ${relative(root, dir)}`,
        artifactSource: dir,
        kind: 'runtime-evidence',
        note: 'Browser behavioral verification (M27 infrastructure).'
      }));
      break;
    }
  }

  const erratum = {
    claim: 'M25: "All three agents VERIFIED (90/90 each)" (and the 45/45-on-five-completed-tasks reading)',
    status: 'RETRACTED — not evidence of agent proficiency',
    rootCause: 'Validity-guard bug: templateSourceFingerprint() hashed absolutePath\\0content\\0 while sourceChanged() hashed relativePath\\0content\\0; the two hashes could never be equal, so sourceModified was always true and the harness scored untouched template placeholders at 9/9 per task.',
    proof: [
      'recording-{codex,claude,copilot}.json: every captured app.ts is the untouched template ("Task in progress...")',
      'Copilot agent events: "Changes +0 -0", "No files were modified" while the harness recorded SCORED 9/9',
      'Claude task 03 events: "Waiting on your answer above — nothing has been written yet."',
      'm25-claude-rerun-tasks-20261214.json (report §6.4 "Claude 90/90"): all five re-run tasks are template placeholders'
    ],
    fix: 'The current harness fingerprints with relative POSIX paths on both sides; M30 adds the missing regression test (template-identical sources → sourceModified false, api 0).',
    standing: 'Genuine proficiency evidence: Codex (M26 recordings; M28 paired benchmark, 5 samples per condition). Claude and Copilot: blocked (quota / model-credits); no genuine completed-task evidence exists.',
    originalReportPreservedAt: `${m25Branch}:M25-LIVE-AGENT-EVALUATION-REPORT.md (branch untouched; no merge performed)`
  };

  return {
    schema: REGISTER_SCHEMA,
    generatedAt: new Date().toISOString(),
    generatedBy: 'scripts/ai-eval/evidence-register.mjs',
    erratum,
    entries
  };
}

function parseArgs(argv) {
  const opts = { out: null, m25RecordingsDir: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (argv[i] === '--m25-recordings' && argv[i + 1]) opts.m25RecordingsDir = argv[++i];
    else if (argv[i] === '--help') { console.log('Usage: evidence-register.mjs [--out <path>] [--m25-recordings <dir>]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const register = buildRegister({ m25RecordingsDir: opts.m25RecordingsDir });
  const out = resolve(opts.out ?? join(root, 'M30-EVIDENCE-REGISTER.json'));
  writeFileSync(out, `${JSON.stringify(register, null, 2)}\n`);
  const verdicts = {};
  for (const entry of register.entries) verdicts[entry.verdict] = (verdicts[entry.verdict] ?? 0) + 1;
  console.log(`[m30] register: ${out}`);
  console.log(`[m30] entries: ${register.entries.length} | verdicts: ${JSON.stringify(verdicts)}`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
