import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { PUBLIC_DIRS, packageName } from './public-packages.mjs';
import { readExportedStringConstant, versionFindings } from './release-versions.mjs';

function validEvidence(version = '3.3.1') {
  return {
    rootVersion: version,
    frameworkManifestVersion: version,
    cliManifestVersion: version,
    packageVersions: Object.fromEntries(PUBLIC_DIRS.map((dir) => [packageName(dir), version])),
    source: { framework: version, cli: version, cliFramework: version },
    dist: {
      streetui: { esm: version, cjs: version, bin: version },
      cli: {
        esm: { CLI_VERSION: version, FRAMEWORK_VERSION: version },
        cjs: { CLI_VERSION: version, FRAMEWORK_VERSION: version },
        bin: version,
      },
    },
    readErrors: [],
  };
}

function codes(evidence) {
  return versionFindings(evidence).map((item) => item.code);
}

test('accepts aligned root, all 19 manifests, source, ESM, CJS, and bin versions', () => {
  assert.deepEqual(versionFindings(validEvidence()), []);
});

test('reproduces the 3.3.0 manifest versus 3.2.2 embedded framework defect', () => {
  const evidence = validEvidence('3.3.0');
  evidence.source.framework = '3.2.2';
  evidence.dist.streetui.esm = '3.2.2';
  const findings = versionFindings(evidence);
  assert.equal(findings.filter((item) => item.code === 'SOURCE_VERSION_MISMATCH').length, 1);
  assert.equal(findings.filter((item) => item.code === 'DIST_VERSION_MISMATCH').length, 1);
  assert.match(findings.map((item) => item.message).join('\n'), /3\.2\.2.*3\.3\.0/);
});

test('checks every public manifest including create-streetui and the root', () => {
  const evidence = validEvidence();
  evidence.rootVersion = '3.2.2';
  evidence.packageVersions['create-streetui'] = '3.3.0';
  evidence.packageVersions['@streetui/core'] = '3.3.0';
  assert.deepEqual(codes(evidence), [
    'ROOT_VERSION_MISMATCH',
    'PACKAGE_VERSION_MISMATCH',
    'PACKAGE_VERSION_MISMATCH',
  ]);
});

test('compares CLI and framework identities to their own manifests', () => {
  const evidence = validEvidence('3.3.1');
  evidence.cliManifestVersion = '3.3.2';
  evidence.packageVersions['@streetui/cli'] = '3.3.2';
  evidence.source.cli = '3.3.2';
  evidence.dist.cli.esm.CLI_VERSION = '3.3.2';
  evidence.dist.cli.cjs.CLI_VERSION = '3.3.2';
  evidence.dist.cli.bin = '3.3.2';
  assert.deepEqual(versionFindings(evidence), [
    {
      code: 'PACKAGE_VERSION_MISMATCH',
      message: '@streetui/cli manifest version is 3.3.2 but expected 3.3.1',
      level: 'error',
    },
  ]);
  assert.equal(evidence.source.cliFramework, '3.3.1');
  assert.equal(evidence.dist.cli.esm.FRAMEWORK_VERSION, '3.3.1');
});

test('detects stale CJS, CLI framework, and exact CLI bin output independently', () => {
  const evidence = validEvidence();
  evidence.dist.streetui.cjs = '3.3.0';
  evidence.dist.cli.cjs.FRAMEWORK_VERSION = '3.3.0';
  evidence.dist.cli.bin = 'streetui 3.3.1';
  assert.equal(codes(evidence).filter((code) => code === 'DIST_VERSION_MISMATCH').length, 3);
});

test('allow-missing-dist downgrades only missing generated evidence', () => {
  const evidence = validEvidence();
  delete evidence.dist;
  const findings = versionFindings(evidence, { allowMissingDist: true });
  assert.deepEqual(findings, [{
    code: 'DIST_VERSION_MISSING',
    message: 'generated ESM/CJS/bin versions were not verified',
    level: 'warn',
  }]);
});

test('missing dist is fatal by default', () => {
  const evidence = validEvidence();
  delete evidence.dist;
  assert.equal(versionFindings(evidence)[0].level, 'error');
});

test('allow-missing-dist tolerates an absent dist but not a wrong one', () => {
  const absent = validEvidence();
  delete absent.dist;
  const absentFindings = versionFindings(absent, { allowMissingDist: true });
  assert.equal(absentFindings.length, 1);
  assert.deepEqual(absentFindings.map((item) => [item.code, item.level]), [['DIST_VERSION_MISSING', 'warn']]);

  const wrong = validEvidence();
  wrong.dist.streetui.esm = '3.2.2';
  const wrongFindings = versionFindings(wrong, { allowMissingDist: true });
  assert.deepEqual(wrongFindings.map((item) => [item.code, item.level]), [['DIST_VERSION_MISMATCH', 'error']]);
  assert.throws(
    () => {
      const failures = wrongFindings.filter((item) => item.level === 'error');
      if (failures.length > 0) throw new Error('Release version invariants failed');
    },
    /Release version invariants failed/,
  );
});

test('source parser accepts one literal and rejects missing, duplicate, or computed constants', () => {
  const dir = mkdtempSync(join(tmpdir(), 'streetui-version-source-'));
  const file = join(dir, 'version.ts');
  try {
    writeFileSync(file, "export const VERSION = '3.3.1';\n");
    assert.equal(readExportedStringConstant(file, 'VERSION'), '3.3.1');
    writeFileSync(file, "export const VERSION = '3.3.1';\nexport const VERSION = '3.3.0';\n");
    assert.throws(() => readExportedStringConstant(file, 'VERSION'), /exactly one/);
    writeFileSync(file, "export const VERSION = process.env.VERSION;\n");
    assert.throws(() => readExportedStringConstant(file, 'VERSION'), /exactly one/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
