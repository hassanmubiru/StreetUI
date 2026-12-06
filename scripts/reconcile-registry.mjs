#!/usr/bin/env node
/**
 * M15.13 — Registry reconciliation.
 *
 * Compares the LIVE npm registry state against a local candidate directory.
 * Produces a detailed per-package classification:
 *   MATCH                    — tarball content matches baseline
 *   VERSION_MISMATCH         — registry version differs from baseline
 *   INTEGRITY_MISMATCH       — same version but different tarball hash
 *   PACKAGE_CONTENT_MISMATCH — version matches but files differ
 *   MISSING_EXPORT           — exported subpath absent in registry tarball
 *   MISSING_DECLARATION      — .d.ts entry absent for a subpath
 *   MISSING_FILE             — file listed in baseline not in registry tarball
 *   REGISTRY_UNAVAILABLE     — could not fetch registry metadata
 *
 * Usage:
 *   node scripts/reconcile-registry.mjs --version <v> --candidate <dir> [--output <path>]
 *   node scripts/reconcile-registry.mjs --version 3.3.0 --candidate /tmp/kilo/m15-13-baseline-3.3.0
 *
 * The --candidate directory should contain the baseline tarballs (as produced by
 * pack-tarballs.mjs). The --version selects which version to query from the registry.
 */

import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, mkdirSync, cpSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PUBLIC_DIRS, packageName } from './lib/public-packages.mjs';
import { integrityDigest, sha512Base64, tarballIntegrity } from './lib/tarball-integrity.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REGISTRY = 'https://registry.npmjs.org/';

const PKG_NAMES = PUBLIC_DIRS.map(packageName);

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { version: null, candidate: null, output: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--version' && i + 1 < args.length) opts.version = args[++i];
    else if (args[i] === '--candidate' && i + 1 < args.length) opts.candidate = resolve(args[++i]);
    else if (args[i] === '--output' && i + 1 < args.length) opts.output = args[++i];
  }
  if (!opts.version) throw new Error('--version <v> is required');
  if (!opts.candidate) throw new Error('--candidate <dir> is required');
  return opts;
}

const { version: targetVersion, candidate: baselineDir, output: outputPath } = parseArgs();

/**
 * Map package name -> tarball filename for a candidate/baseline directory.
 *
 * Scoped packages pack to `streetui-core-3.3.1.tgz`, so substring matching on the
 * package name (`@streetui/core`) never matches. `tarballs.json` is the
 * authoritative index; the derived filename is only a fallback for older dirs.
 */
function readTarballIndex(dir) {
  const indexPath = join(dir, 'tarballs.json');
  if (!existsSync(indexPath)) return {};
  try {
    const entries = JSON.parse(readFileSync(indexPath, 'utf8'));
    if (!Array.isArray(entries)) return {};
    return Object.fromEntries(entries.map((entry) => [entry.name, entry.tarball]));
  } catch {
    return {};
  }
}

function fallbackTarballName(pkgName, version) {
  const base = pkgName.startsWith('@streetui/') ? `streetui-${pkgName.slice('@streetui/'.length)}` : pkgName;
  return `${base}-${version}.tgz`;
}


async function fetchJson(url) {
  try {
    const res = await fetch(url);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function fetchTarball(tarballUrl, destPath) {
  try {
    const res = await fetch(tarballUrl);
    if (!res.ok) return false;
    const buffer = await res.arrayBuffer();
    writeFileSync(destPath, Buffer.from(buffer));
    return true;
  } catch {
    return false;
  }
}

function extractTarball(tgzPath, destDir) {
  return new Promise((resolve, reject) => {
    const child = spawn('tar', ['xzf', tgzPath, '-C', destDir, '--strip-components=1'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let err = '';
    child.stderr.on('data', (c) => { err += c; });
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`tar extraction failed: ${err || code}`));
    });
    child.on('error', reject);
  });
}

function getFileManifest(dir, prefix = '') {
  const files = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules') continue;
    const full = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...getFileManifest(join(dir, entry.name), full));
    } else {
      files.push(full);
    }
  }
  return files.sort();
}

function getExportsField(pkgDir) {
  const pkgPath = join(pkgDir, 'package.json');
  if (!existsSync(pkgPath)) return {};
  return JSON.parse(readFileSync(pkgPath, 'utf8')).exports ?? {};
}

function compareManifests(baselineFiles, registryFiles) {
  const missing = baselineFiles.filter((f) => !registryFiles.includes(f));
  const extra = registryFiles.filter((f) => !baselineFiles.includes(f));
  return { missing, extra };
}

const report = {
  schema: 'streetui-registry-reconcile/v1',
  created: new Date().toISOString(),
  targetVersion,
  baselineDir,
  evidenceTarget: 'npm-registry',
  packages: {},
  summary: { total: 0, match: 0, mismatch: 0, unavailable: 0 },
};

const tempDir = mkdtempSync(join(tmpdir(), 'streetui-registry-reconcile-'));

async function reconcilePackage(pkgName) {
  const result = {
    package: pkgName,
    baselineVersion: null,
    registryVersion: null,
    status: 'UNKNOWN',
    problems: [],
    baselineFiles: null,
    registryFiles: null,
    baselineIntegrity: null,
    registryIntegrity: null,
  };

  const baselineIndex = readTarballIndex(baselineDir);
  const indexedTarball = baselineIndex[pkgName];
  const candidates = [
    ...(indexedTarball === undefined ? [] : [indexedTarball]),
    fallbackTarballName(pkgName, targetVersion),
  ];
  const baselineTgzName = candidates.find((name) => existsSync(join(baselineDir, name)));
  if (baselineTgzName === undefined) {
    result.status = 'BASELINE_MISSING';
    result.problems.push(`no baseline tarball found for ${pkgName} in ${baselineDir}`);
    report.summary.mismatch++;
    return result;
  }

  const baselineTgz = join(baselineDir, baselineTgzName);
  const baselineVersionMatch = baselineTgzName.match(/-(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.tgz$/);
  result.baselineVersion = baselineVersionMatch?.[1] ?? null;

  const meta = await fetchJson(`${REGISTRY}${encodeURIComponent(pkgName)}`);
  if (!meta) {
    result.status = 'REGISTRY_UNAVAILABLE';
    result.problems.push('could not fetch registry metadata');
    report.summary.unavailable++;
    return result;
  }

  // Packuments expose every published version under `versions`; the top-level
  // `version`/`dist` describe `latest`, which is not necessarily the version
  // under reconciliation.
  const versionEntry = meta.versions?.[targetVersion];
  if (!versionEntry) {
    result.status = 'REGISTRY_VERSION_MISSING';
    result.problems.push(`${pkgName}@${targetVersion} is not published (latest=${meta['dist-tags']?.latest ?? 'unknown'})`);
    report.summary.mismatch++;
    return result;
  }

  const distEntry = versionEntry.dist?.tarball;
  result.registryIntegrity = versionEntry.dist?.integrity ?? null;

  if (!distEntry) {
    result.status = 'REGISTRY_NO_DIST';
    result.problems.push('no dist.tarball in registry metadata');
    report.summary.mismatch++;
    return result;
  }

  const registryVersion = versionEntry.version ?? targetVersion;
  result.registryVersion = registryVersion;

  if (registryVersion !== targetVersion) {
    result.status = 'VERSION_MISMATCH';
    result.problems.push(`registry has ${registryVersion} but baseline is ${targetVersion}`);
    report.summary.mismatch++;
    return result;
  }

  if (result.baselineVersion !== targetVersion) {
    result.status = 'BASELINE_VERSION_MISMATCH';
    result.problems.push(`baseline tarball is ${result.baselineVersion} but expected ${targetVersion}`);
    report.summary.mismatch++;
    return result;
  }

  const slug = pkgName.replace(/^@/, '').replace(/\//g, '-');
  const registryTgz = join(tempDir, `${slug}.tgz`);

  const downloaded = await fetchTarball(distEntry, registryTgz);
  if (!downloaded) {
    result.status = 'REGISTRY_UNAVAILABLE';
    result.problems.push('could not download tarball');
    report.summary.unavailable++;
    return result;
  }

  const registryBuf = readFileSync(registryTgz);
  const registryFileSha = sha512Base64(registryBuf);

  const baselinePkgDir = join(tempDir, 'baseline', slug);
  const registryPkgDir = join(tempDir, 'registry', slug);
  mkdirSync(baselinePkgDir, { recursive: true });
  mkdirSync(registryPkgDir, { recursive: true });

  await extractTarball(baselineTgz, baselinePkgDir);
  await extractTarball(registryTgz, registryPkgDir);

  result.baselineFiles = getFileManifest(baselinePkgDir);
  result.registryFiles = getFileManifest(registryPkgDir);

  const { missing, extra } = compareManifests(result.baselineFiles, result.registryFiles);

  const baselineBuf = readFileSync(baselineTgz);
  const baselineFileSha = sha512Base64(baselineBuf);
  result.baselineIntegrity = tarballIntegrity(baselineBuf);

  // First prove the downloaded registry artifact is internally intact.
  if (result.registryIntegrity && integrityDigest(result.registryIntegrity) !== registryFileSha) {
    result.status = 'INTEGRITY_MISMATCH';
    result.problems.push(`integrity hash differs: registry=${result.registryIntegrity} computed=sha512-${registryFileSha}`);
    report.summary.mismatch++;
    return result;
  }

  // MATCH must mean the registry published the *candidate*, not merely a tarball
  // with the same file names. This is what makes same-version resume and dist-tag
  // promotion safe: same-version/different-content can never be skipped.
  if (result.registryIntegrity) {
    if (integrityDigest(result.registryIntegrity) !== baselineFileSha) {
      result.status = 'INTEGRITY_MISMATCH';
      result.problems.push(`registry tarball differs from candidate: candidate=${result.baselineIntegrity} registry=${result.registryIntegrity}`);
      report.summary.mismatch++;
      return result;
    }
  } else if (!registryBuf.equals(baselineBuf)) {
    result.status = 'PACKAGE_CONTENT_MISMATCH';
    result.problems.push(`registry tarball bytes differ from candidate: candidate=${result.baselineIntegrity} registry=sha512-${registryFileSha}`);
    report.summary.mismatch++;
    return result;
  }

  if (missing.length > 0) {
    result.status = 'PACKAGE_CONTENT_MISMATCH';
    result.problems.push(`files in baseline but missing from registry: ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? ` (+${missing.length - 10} more)` : ''}`);
    report.summary.mismatch++;
    return result;
  }

  if (extra.length > 0) {
    result.status = 'PACKAGE_CONTENT_MISMATCH';
    result.problems.push(`files in registry not in baseline: ${extra.slice(0, 10).join(', ')}${extra.length > 10 ? ` (+${extra.length - 10} more)` : ''}`);
    report.summary.mismatch++;
    return result;
  }

  const baselineExports = getExportsField(baselinePkgDir);
  const registryExports = getExportsField(registryPkgDir);
  const baselineSubpaths = Object.keys(baselineExports).filter((k) => k.startsWith('./'));
  const registrySubpaths = Object.keys(registryExports).filter((k) => k.startsWith('./'));

  for (const sub of baselineSubpaths) {
    if (!registrySubpaths.includes(sub)) {
      result.status = 'MISSING_EXPORT';
      result.problems.push(`export subpath ${sub} in baseline but absent from registry`);
      report.summary.mismatch++;
      return result;
    }
  }

  for (const sub of registrySubpaths) {
    if (!baselineSubpaths.includes(sub)) {
      result.status = 'MISSING_EXPORT';
      result.problems.push(`export subpath ${sub} in registry but absent from baseline`);
      report.summary.mismatch++;
      return result;
    }
  }

  const baselineTypes = existsSync(join(baselinePkgDir, 'index.d.ts')) || existsSync(join(baselinePkgDir, 'types'));
  const registryTypes = existsSync(join(registryPkgDir, 'index.d.ts')) || existsSync(join(registryPkgDir, 'types'));

  if (baselineTypes !== registryTypes) {
    result.status = 'MISSING_DECLARATION';
    result.problems.push(`type declarations present in baseline=${baselineTypes} registry=${registryTypes}`);
    report.summary.mismatch++;
    return result;
  }

  result.status = 'MATCH';
  report.summary.match++;
  return result;
}

(async () => {
  console.log(`Reconciling npm registry ${targetVersion} against baseline at ${baselineDir}`);

  for (const pkg of PKG_NAMES) {
    process.stdout.write(`  ${pkg}... `);
    report.packages[pkg] = await reconcilePackage(pkg);
    console.log(report.packages[pkg].status);
  }

  report.summary.total = PKG_NAMES.length;

  if (outputPath) {
    writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`\nreport written to ${outputPath}`);
  }

  rmSync(tempDir, { recursive: true, force: true });

  console.log(`\nSummary: ${report.summary.match}/${report.summary.total} matched, ${report.summary.mismatch} mismatched, ${report.summary.unavailable} unavailable`);

  const exitCode = report.summary.unavailable > 0 ? 1 : report.summary.mismatch > 0 ? 1 : 0;
  process.exitCode = exitCode;
})();
