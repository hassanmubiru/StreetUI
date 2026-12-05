/**
 * v1.0 public API contract — @streetui/cli.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import * as API from './index.js';
import { CLI_VERSION, parseArgs } from './index.js';

// `import.meta.dirname` is `packages/cli/src` under vitest, so two levels up is
// `packages/cli` — three are required to reach the repository root.
const repoRoot = join(import.meta.dirname, '..', '..', '..');
const EXPECTED_VERSION = JSON.parse(readFileSync(join(repoRoot, 'packages', 'streetui', 'package.json'), 'utf8')).version;

const FROZEN_VALUE_EXPORTS = [
  'buildProject', 'CLI_VERSION', 'FRAMEWORK_VERSION', 'clientEnvDefine', 'CliError', 'createLogger',
  'createProject', 'defineConfig', 'findConfigFile', 'loadConfig', 'parseArgs',
  'PUBLIC_ENV_PREFIX', 'publicEnvNames', 'ReloadHub', 'resolveProject',
  'runCli', 'runDev', 'runStart', 'startServer',
] as const;

describe('@streetui/cli — public API contract (v1.0 frozen surface)', () => {
  it('exports every frozen public value', () => {
    for (const name of FROZEN_VALUE_EXPORTS) {
      expect(name in API, `missing public export: ${name}`).toBe(true);
      expect((API as Record<string, unknown>)[name]).toBeDefined();
    }
  });

  it('CLI_VERSION is aligned to the coordinated release version', () => {
    expect(CLI_VERSION).toBe(EXPECTED_VERSION);
  });

  it('parseArgs recognizes commands and flags', () => {
    expect(parseArgs(['build']).command).toBe('build');
    expect(parseArgs(['--version']).version).toBe(true);
    expect(parseArgs(['--help']).help).toBe(true);
  });
});
