import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectAgent, redact, runAgent, smokeAgent } from './agents.mjs';
import { setupRunDir } from './harness.mjs';

const evalDir = dirname(fileURLToPath(import.meta.url));
const resultsDir = join(evalDir, 'results');
mkdirSync(resultsDir, { recursive: true });

function shimBin(t, scripts) {
  const dir = mkdtempSync(join(resultsDir, 'shim-bin-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(scripts)) {
    const path = join(dir, name);
    writeFileSync(path, `#!/bin/bash\n${body}\n`);
    chmodSync(path, 0o755);
  }
  const originalPath = process.env.PATH;
  process.env.PATH = `${dir}:${originalPath}`;
  t.after(() => { process.env.PATH = originalPath; });
  return dir;
}

const CODEX_SHIM = `
if [ "$1" = "--version" ]; then echo "codex-cli 9.9.9"; exit 0; fi
if [ "$1" = "exec" ] && [ "$2" = "--help" ]; then echo "Run Codex non-interactively"; exit 0; fi
if [ "$1" = "login" ]; then echo "Logged in with an API key"; exit 0; fi
if [ "$1" = "exec" ]; then
  echo ok > smoke.txt
  echo "codex ran: $*"
  exit 0
fi
exit 0
`;

const CLAUDE_SHIM = `
if [ "$1" = "--version" ]; then echo "1.2.3 (Claude Code)"; exit 0; fi
if [ "$1" = "--help" ]; then echo "Usage: claude -p, --print <prompt>"; exit 0; fi
printf '%s' "$@" > claude-argv.txt
echo ok > smoke.txt
exit 0
`;

const GH_SHIM = `
if [ "$1" = "--version" ]; then echo "gh version 9.9.9"; exit 0; fi
if [ "$1" = "auth" ]; then echo "logged in"; exit 0; fi
if [ "$1" = "copilot" ]; then
  if [ "$2" = "--" ]; then echo "Usage: copilot -p <prompt>"; exit 0; fi
  echo ok > smoke.txt
  exit 0
fi
exit 0
`;

test('detectAgent finds the codex CLI, version, contract, and auth', async (t) => {
  shimBin(t, { codex: CODEX_SHIM });
  const detected = await detectAgent('codex');
  assert.equal(detected.available, true);
  assert.equal(detected.cliVersion, '9.9.9');
  assert.equal(detected.contractVerified, true);
  assert.equal(detected.authAvailable, true);
});

test('detectAgent reports a missing claude CLI as blocked, never as available', async (t) => {
  const emptyDir = mkdtempSync(join(resultsDir, 'empty-bin-'));
  t.after(() => rmSync(emptyDir, { recursive: true, force: true }));
  const originalPath = process.env.PATH;
  process.env.PATH = emptyDir;
  t.after(() => { process.env.PATH = originalPath; });
  const detected = await detectAgent('claude', { augmentPath: false });
  assert.equal(detected.available, false);
  assert.equal(detected.reason, 'cli-not-installed');
});

test('detectAgent verifies the copilot passthrough contract', async (t) => {
  shimBin(t, { gh: GH_SHIM });
  const detected = await detectAgent('copilot');
  assert.equal(detected.available, true);
  assert.equal(detected.contractVerified, true);
  assert.equal(detected.authAvailable, true);
});

test('runAgent records argv without the prompt body', async (t) => {
  const dir = shimBin(t, { claude: CLAUDE_SHIM });
  const result = await runAgent('claude', { cwd: dir, prompt: 'TOP SECRET PROMPT TEXT', timeoutMs: 5000 });
  assert.equal(result.exitCode, 0);
  assert.equal(result.blockedReason, null);
  assert.ok(!result.argv.join(' ').includes('TOP SECRET'));
  assert.match(result.argv.at(-1), /^<prompt:\d+ chars>$/);
});

test('runAgent maps ENOENT to a blocked reason', async (t) => {
  const emptyDir = mkdtempSync(join(resultsDir, 'empty-bin-'));
  t.after(() => rmSync(emptyDir, { recursive: true, force: true }));
  const originalPath = process.env.PATH;
  process.env.PATH = emptyDir;
  t.after(() => { process.env.PATH = originalPath; });
  const result = await runAgent('codex', { cwd: emptyDir, prompt: 'x', timeoutMs: 1000, augmentPath: false });
  assert.equal(result.exitCode, -1);
  assert.equal(result.blockedReason, 'cli-not-installed');
});

test('smokeAgent confirms a shim that writes the smoke file', async (t) => {
  const dir = shimBin(t, { codex: CODEX_SHIM });
  const work = mkdtempSync(join(resultsDir, 'smoke-work-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const { ok } = await smokeAgent('codex', { cwd: work, timeoutMs: 5000 });
  assert.equal(ok, true);
  assert.ok(existsSync(join(work, 'smoke.txt')));
  assert.ok(dir);
});

test('redact removes credential-shaped strings and secret object keys', () => {
  const { value, redactions } = redact({
    note: 'key is sk-abcdefghijklmnopqrstuvwxyz0123456789',
    token: 'gho_whatever',
    nested: { Authorization: 'Bearer abc' }
  });
  assert.ok(redactions >= 3);
  assert.ok(!JSON.stringify(value).includes('sk-'));
  assert.equal(value.token, '[REDACTED]');
  assert.equal(value.nested.Authorization, '[REDACTED]');
});

test('setupRunDir isolates agents and applies the skills condition', (t) => {
  const runId = `test-isolation-${Date.now()}`;
  t.after(() => rmSync(join(resultsDir, 'runs', runId), { recursive: true, force: true }));
  const claudeDir = setupRunDir('claude', '01', 'skills', runId);
  writeFileSync(join(claudeDir, 'project/src/app.ts'), '// claude sentinel\n');
  const codexDir = setupRunDir('codex', '01', 'skills', runId);
  const plainDir = setupRunDir('codex', '01', 'no-skills', runId);
  assert.match(readFileSync(join(claudeDir, 'project/src/app.ts'), 'utf8'), /claude sentinel/);
  assert.ok(!readFileSync(join(codexDir, 'project/src/app.ts'), 'utf8').includes('claude sentinel'));
  assert.ok(existsSync(join(claudeDir, 'project/CLAUDE.md')));
  assert.ok(existsSync(join(codexDir, 'project/SKILLS.md')));
  assert.ok(!existsSync(join(plainDir, 'project/CLAUDE.md')));
  assert.ok(!existsSync(join(plainDir, 'project/SKILLS.md')));
});
