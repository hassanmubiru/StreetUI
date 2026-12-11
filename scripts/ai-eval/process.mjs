import { spawn } from 'node:child_process';

export function runProcess(cmd, args, { cwd, input = '', timeoutMs = 120000, env } = {}) {
  return new Promise((resolveResult) => {
    const result = { stdout: '', stderr: '', exitCode: null, errorCode: null, events: [], timedOut: false };
    let child;
    try {
      child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], env });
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
