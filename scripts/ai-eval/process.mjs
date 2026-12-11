import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

function nvmPathPrefix() {
  const nvmDir = process.env.NVM_DIR ?? `${process.env.HOME}/.nvm`;
  const versionsDir = `${nvmDir}/versions/node`;
  const prefixes = [];
  try {
    for (const version of existsSync(versionsDir) ? readdirSync(versionsDir) : []) {
      const bin = `${versionsDir}/${version}/bin`;
      if (existsSync(bin)) prefixes.push(bin);
    }
  } catch {
    // NVM layouts vary; absence is fine.
  }
  return prefixes;
}

export function runProcess(cmd, args, { cwd, input = '', timeoutMs = 120000, env, augmentPath = true } = {}) {
  return new Promise((resolveResult) => {
    const result = { stdout: '', stderr: '', exitCode: null, errorCode: null, events: [], timedOut: false };
    const spawnEnv = env ? { ...env } : { ...process.env };
    if (augmentPath) {
      const nvmBins = nvmPathPrefix();
      if (nvmBins.length && !spawnEnv.PATH?.includes(nvmBins[0])) {
        // Append NVM bins so a bare `claude`/`codex` resolves in agent contexts
        // that were not launched through an NVM-aware shell, while an explicit
        // PATH (shims, user-installed CLIs) always takes precedence.
        spawnEnv.PATH = `${spawnEnv.PATH ?? ''}:${nvmBins.join(':')}`;
      }
    }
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
