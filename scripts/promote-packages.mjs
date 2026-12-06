#!/usr/bin/env node
/**
 * Promote an exactly reconciled coordinated release to an npm dist-tag.
 *
 * Every target must already exist in the registry and reconcile byte-for-byte
 * against the preserved candidate before any dist-tag is changed. Dry-run performs
 * the same read-only checks but never mutates registry metadata.
 *
 * Usage:
 *   node scripts/promote-packages.mjs --version 3.4.0 --candidate <dir> --dry-run
 *   node scripts/promote-packages.mjs --version 3.4.0 --candidate <dir> --tag latest
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PUBLISH_ORDER, packageName } from './lib/public-packages.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs() {
  const args = process.argv.slice(2);
  const options = { version: null, candidate: null, tag: 'latest', dryRun: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--version' && i + 1 < args.length) options.version = args[++i];
    else if (arg === '--candidate' && i + 1 < args.length) options.candidate = resolve(args[++i]);
    else if (arg === '--tag' && i + 1 < args.length) options.tag = args[++i];
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
  }
  if (options.version === null) throw new Error('--version <v> is required');
  if (options.candidate === null) throw new Error('--candidate <dir> is required');
  if (!/^[A-Za-z][A-Za-z0-9-_]*$/.test(options.tag)) throw new Error(`Invalid dist-tag: ${options.tag}`);
  return options;
}

function npm(args, options = {}) {
  return execFileSync('npm', args, {
    encoding: 'utf8',
    stdio: options.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    env: { ...process.env, NO_COLOR: '1' },
  });
}

function currentTag(name, tag) {
  try {
    const raw = npm(['view', name, `dist-tags.${tag}`, '--json'], { capture: true });
    const value = JSON.parse(raw);
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

const options = parseArgs();
const targets = PUBLISH_ORDER.map((dir) => packageName(dir));
const indexPath = join(options.candidate, 'tarballs.json');
if (!existsSync(indexPath)) throw new Error(`Candidate index missing: ${indexPath}`);
const entries = JSON.parse(readFileSync(indexPath, 'utf8'));
if (!Array.isArray(entries)) throw new Error(`Invalid candidate index: ${indexPath}`);
for (const name of targets) {
  const entry = entries.find((item) => item.name === name);
  if (entry === undefined) throw new Error(`Candidate is missing ${name}`);
  if (entry.version !== options.version) {
    throw new Error(`Candidate ${name} is ${entry.version}, expected ${options.version}`);
  }
  if (!existsSync(join(options.candidate, entry.tarball))) {
    throw new Error(`Candidate tarball missing for ${name}: ${entry.tarball}`);
  }
}
if (entries.length !== targets.length) {
  throw new Error(`Candidate contains ${entries.length} packages; expected ${targets.length}`);
}

npm(['whoami']);
const reportPath = join(options.candidate, `registry-reconcile-${options.tag}.json`);
execFileSync(
  process.execPath,
  [
    join(ROOT, 'scripts', 'reconcile-registry.mjs'),
    '--version', options.version,
    '--candidate', options.candidate,
    '--output', reportPath,
  ],
  { stdio: 'inherit', env: { ...process.env, NO_COLOR: '1' } },
);
const report = JSON.parse(readFileSync(reportPath, 'utf8'));
for (const name of targets) {
  if (report.packages?.[name]?.status !== 'MATCH') {
    throw new Error(`Refusing promotion: ${name} does not exactly match the candidate`);
  }
}
if (report.summary?.match !== targets.length) {
  throw new Error(`Refusing promotion: ${report.summary?.match ?? 0}/${targets.length} exact matches`);
}

console.log(`\n${options.dryRun ? '[dry-run] ' : ''}Promoting ${targets.length} packages to ${options.tag}:`);
const changed = [];
for (const name of targets) {
  const current = currentTag(name, options.tag);
  if (current === options.version) {
    console.log(`  = ${name} already ${options.tag}@${options.version}`);
    continue;
  }
  const spec = `${name}@${options.version}`;
  if (options.dryRun) {
    console.log(`  [dry-run] npm dist-tag add ${spec} ${options.tag}`);
    continue;
  }
  npm(['dist-tag', 'add', spec, options.tag]);
  changed.push(spec);
}

for (const name of targets) {
  const actual = currentTag(name, options.tag);
  if (actual !== options.version) {
    throw new Error(`Promotion verification failed for ${name}: ${options.tag}=${actual ?? 'missing'}`);
  }
}
console.log(`\n${options.dryRun ? 'DRY-RUN OK' : 'PROMOTION OK'} — ${targets.length} packages at ${options.tag}@${options.version}`);
if (!options.dryRun && changed.length > 0) console.log(`Changed ${changed.length} dist-tags: ${changed.join(', ')}`);
