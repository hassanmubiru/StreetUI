import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Build an augmented environment that includes NVM bin directories on PATH.
 * Used when the caller does not supply an explicit env, so bare command names
 * like `claude` can be found even when the parent process was not started
 * through an NVM-aware shell.
 */
function buildEnvWithNvmPath() {
  const home = process.env.HOME ?? '/home/error51';
  const nvmVersionsDir = join(home, '.nvm', 'versions', 'node');
  const nvmBinDirs = [];
  try {
    const versions = readdirSync(nvmVersionsDir).sort(); // sorted: highest version last
    for (const version of versions) {
      const binDir = join(nvmVersionsDir, version, 'bin');
      try {
        if (statSync(binDir).isDirectory()) nvmBinDirs.push(binDir);
      } catch { /* skip unreadable entries */ }
    }
  } catch { /* NVM not installed; proceed without extra paths */ }

  const existingPath = process.env.PATH ?? '';
  const pathParts = nvmBinDirs.filter((d) => !existingPath.split(':').includes(d));
  const augmentedPath = pathParts.length > 0
    ? [...pathParts, existingPath].join(':')
    : existingPath;

  return { ...process.env, PATH: augmentedPath };
}

export function runProcess(cmd, args, { cwd, input = '', timeoutMs = 120000, env } = {}) {
  return new Promise((resolveResult) => {
    const result = { stdout: '', stderr: '', exitCode: null, errorCode: null, events: [], timedOut: false };

    // When no explicit env is supplied, augment the inherited environment with
    // NVM bin directories so bare commands like `claude` resolve correctly from
    // agent contexts that were not launched through an NVM-aware shell.
    const spawnEnv = env !== undefined ? env : buildEnvWithNvmPath();

    let child;
    try {
      child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], env: spawnEnv });
    } catch (error) {
      resolveResult({ ...result, exitCode: -1, errorCode: error.code ?? null, stderr: error.message });
      return;
    }

    let settled = false;
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      finish({ ...result, timedOut: true, exitCode: -2, stderr: `${result.stderr}\nTimed out after ${timeoutMs}ms`.trim() });
    }, timeoutMs);

    function finish(value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveResult(value);
    }

    child.stdout.on('data', (data) => {
      result.stdout += data.toString();
      result.events.push(data.toString());
    });
    child.stderr.on('data', (data) => { result.stderr += data.toString(); });
    child.stdin.on('error', (error) => { result.stderr += `${error.message}\n`; });
    child.on('error', (error) => {
      finish({ ...result, exitCode: -1, errorCode: error.code ?? null, stderr: `${result.stderr}${error.message}` });
    });
    child.on('close', (code) => { finish({ ...result, exitCode: code }); });
    if (input) child.stdin.write(input);
    child.stdin.end();
  });
}
