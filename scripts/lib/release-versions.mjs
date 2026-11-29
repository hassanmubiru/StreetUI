import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { PUBLIC_DIRS, packageName } from './public-packages.mjs';

const require = createRequire(import.meta.url);

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function finding(code, message, level = 'error') {
  return { code, message, level };
}

/** Read one exported string constant and reject ambiguous or non-literal forms. */
export function readExportedStringConstant(file, name) {
  const source = readFileSync(file, 'utf8');
  const pattern = new RegExp(`export\\s+const\\s+${name}\\s*=\\s*(['"])([0-9]+\\.[0-9]+\\.[0-9]+(?:-[0-9A-Za-z.-]+)?)\\1\\s*;`, 'g');
  const matches = [...source.matchAll(pattern)];
  if (matches.length !== 1) {
    throw new Error(`${file} must contain exactly one literal export const ${name}; found ${matches.length}`);
  }
  return matches[0][2];
}

export function readSourceVersions(root) {
  return {
    framework: readExportedStringConstant(join(root, 'packages', 'streetui', 'src', 'version.ts'), 'VERSION'),
    cli: readExportedStringConstant(join(root, 'packages', 'cli', 'src', 'index.ts'), 'CLI_VERSION'),
    cliFramework: readExportedStringConstant(join(root, 'packages', 'cli', 'src', 'index.ts'), 'FRAMEWORK_VERSION'),
  };
}

async function importEsm(file) {
  const url = `${pathToFileURL(file).href}?release-version=${Date.now()}-${Math.random()}`;
  return import(url);
}

function importCjs(file) {
  delete require.cache[file];
  return require(file);
}

async function readBuiltModule(file, names) {
  const esm = await importEsm(file);
  const cjs = importCjs(file.replace(/\.js$/, '.cjs'));
  return {
    esm: Object.fromEntries(names.map((name) => [name, esm[name]])),
    cjs: Object.fromEntries(names.map((name) => [name, cjs[name]])),
  };
}

function readBinVersion(file) {
  return execFileSync(process.execPath, [file, '--version'], {
    encoding: 'utf8',
    timeout: 30000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/** Collect manifest, source, and actual generated-artifact version evidence. */
export async function collectVersionEvidence(root, { includeDist = true } = {}) {
  const evidence = {
    rootVersion: readJson(join(root, 'package.json')).version,
    packageVersions: {},
    frameworkManifestVersion: undefined,
    cliManifestVersion: undefined,
    source: undefined,
    dist: undefined,
    readErrors: [],
  };

  for (const dir of PUBLIC_DIRS) {
    const pkg = readJson(join(root, 'packages', dir, 'package.json'));
    evidence.packageVersions[pkg.name] = pkg.version;
    if (dir === 'streetui') evidence.frameworkManifestVersion = pkg.version;
    if (dir === 'cli') evidence.cliManifestVersion = pkg.version;
  }

  try {
    evidence.source = readSourceVersions(root);
  } catch (error) {
    evidence.readErrors.push(finding('SOURCE_VERSION_INVALID', error instanceof Error ? error.message : String(error)));
  }

  if (includeDist) {
    evidence.dist = {
      streetui: { esm: undefined, cjs: undefined, bin: undefined },
      cli: { esm: undefined, cjs: undefined, bin: undefined },
    };
    const streetuiIndex = join(root, 'packages', 'streetui', 'dist', 'index.js');
    const cliIndex = join(root, 'packages', 'cli', 'dist', 'index.js');
    const streetuiBin = join(root, 'packages', 'streetui', 'dist', 'bin.js');
    const cliBin = join(root, 'packages', 'cli', 'dist', 'bin.js');

    if (!existsSync(streetuiIndex) || !existsSync(streetuiIndex.replace(/\.js$/, '.cjs'))) {
      evidence.readErrors.push(finding('DIST_VERSION_MISSING', 'streetui dist/index.js and dist/index.cjs are required'));
    } else {
      try {
        const built = await readBuiltModule(streetuiIndex, ['VERSION']);
        evidence.dist.streetui.esm = built.esm.VERSION;
        evidence.dist.streetui.cjs = built.cjs.VERSION;
      } catch (error) {
        evidence.readErrors.push(finding('DIST_VERSION_UNREADABLE', `streetui built exports: ${error instanceof Error ? error.message : String(error)}`));
      }
    }

    if (!existsSync(cliIndex) || !existsSync(cliIndex.replace(/\.js$/, '.cjs'))) {
      evidence.readErrors.push(finding('DIST_VERSION_MISSING', '@streetui/cli dist/index.js and dist/index.cjs are required'));
    } else {
      try {
        const built = await readBuiltModule(cliIndex, ['CLI_VERSION', 'FRAMEWORK_VERSION']);
        evidence.dist.cli.esm = built.esm;
        evidence.dist.cli.cjs = built.cjs;
      } catch (error) {
        evidence.readErrors.push(finding('DIST_VERSION_UNREADABLE', `@streetui/cli built exports: ${error instanceof Error ? error.message : String(error)}`));
      }
    }

    for (const [key, file] of [['streetui', streetuiBin], ['cli', cliBin]]) {
      if (!existsSync(file)) {
        evidence.readErrors.push(finding('DIST_VERSION_MISSING', `${key} CLI bin is missing: ${file}`));
        continue;
      }
      try {
        evidence.dist[key].bin = readBinVersion(file);
      } catch (error) {
        evidence.readErrors.push(finding('DIST_VERSION_UNREADABLE', `${key} --version failed: ${error instanceof Error ? error.message : String(error)}`));
      }
    }
  }

  return evidence;
}

function compare(actual, expected, code, label, findings) {
  if (actual !== expected) {
    findings.push(finding(code, `${label} is ${String(actual)} but expected ${String(expected)}`));
  }
}

/** Pure comparison used by release gates and regression tests. */
export function versionFindings(evidence, { allowMissingDist = false } = {}) {
  const findings = [...(evidence.readErrors ?? [])];
  const framework = evidence.frameworkManifestVersion;
  const cli = evidence.cliManifestVersion;

  compare(evidence.rootVersion, framework, 'ROOT_VERSION_MISMATCH', 'root package.json version', findings);
  for (const dir of PUBLIC_DIRS) {
    const name = packageName(dir);
    compare(evidence.packageVersions?.[name], framework, 'PACKAGE_VERSION_MISMATCH', `${name} manifest version`, findings);
  }

  if (evidence.source === undefined) {
    if (!(evidence.readErrors ?? []).some((item) => item.code === 'SOURCE_VERSION_INVALID')) {
      findings.push(finding('SOURCE_VERSION_INVALID', 'framework and CLI source versions were not read'));
    }
  } else {
    compare(evidence.source.framework, framework, 'SOURCE_VERSION_MISMATCH', 'streetui source VERSION', findings);
    compare(evidence.source.cliFramework, framework, 'SOURCE_VERSION_MISMATCH', '@streetui/cli source FRAMEWORK_VERSION', findings);
    compare(evidence.source.cli, cli, 'SOURCE_VERSION_MISMATCH', '@streetui/cli source CLI_VERSION', findings);
  }

  if (evidence.dist === undefined) {
    const level = allowMissingDist ? 'warn' : 'error';
    findings.push(finding('DIST_VERSION_MISSING', 'generated ESM/CJS/bin versions were not verified', level));
    return findings;
  }

  compare(evidence.dist.streetui?.esm, framework, 'DIST_VERSION_MISMATCH', 'streetui ESM VERSION', findings);
  compare(evidence.dist.streetui?.cjs, framework, 'DIST_VERSION_MISMATCH', 'streetui CJS VERSION', findings);
  compare(evidence.dist.streetui?.bin, framework, 'DIST_VERSION_MISMATCH', 'streetui bin --version', findings);
  compare(evidence.dist.cli?.esm?.CLI_VERSION, cli, 'DIST_VERSION_MISMATCH', '@streetui/cli ESM CLI_VERSION', findings);
  compare(evidence.dist.cli?.cjs?.CLI_VERSION, cli, 'DIST_VERSION_MISMATCH', '@streetui/cli CJS CLI_VERSION', findings);
  compare(evidence.dist.cli?.esm?.FRAMEWORK_VERSION, framework, 'DIST_VERSION_MISMATCH', '@streetui/cli ESM FRAMEWORK_VERSION', findings);
  compare(evidence.dist.cli?.cjs?.FRAMEWORK_VERSION, framework, 'DIST_VERSION_MISMATCH', '@streetui/cli CJS FRAMEWORK_VERSION', findings);
  compare(evidence.dist.cli?.bin, cli, 'DIST_VERSION_MISMATCH', '@streetui/cli bin --version', findings);

  if (allowMissingDist) {
    return findings.map((item) => item.code === 'DIST_VERSION_MISSING' ? { ...item, level: 'warn' } : item);
  }
  return findings;
}

export async function assertReleaseVersions(root, { includeDist = true, allowMissingDist = false } = {}) {
  const evidence = await collectVersionEvidence(root, { includeDist });
  const failures = versionFindings(evidence, { allowMissingDist }).filter((item) => item.level === 'error');
  if (failures.length > 0) {
    throw new Error(`Release version invariants failed:\n${failures.map((item) => `  [${item.code}] ${item.message}`).join('\n')}`);
  }
  return evidence;
}
