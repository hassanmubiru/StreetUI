import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runProcess } from './process.mjs';

export const AGENT_IDS = ['claude', 'copilot', 'codex'];

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{10,}/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g
];
const SECRET_KEYS = /^(?:authorization|token|password|secret|api[-_]?key)$/i;

function redactString(text) {
  let redactions = 0;
  let value = text;
  for (const pattern of SECRET_PATTERNS) {
    value = value.replace(pattern, () => { redactions += 1; return '[REDACTED]'; });
  }
  return { value, redactions };
}

export function redact(value) {
  let redactions = 0;
  const walk = (node) => {
    if (typeof node === 'string') {
      const result = redactString(node);
      redactions += result.redactions;
      return result.value;
    }
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === 'object') {
      const out = {};
      for (const [key, child] of Object.entries(node)) {
        if (SECRET_KEYS.test(key) && typeof child === 'string' && child) {
          redactions += 1;
          out[key] = '[REDACTED]';
        } else {
          out[key] = walk(child);
        }
      }
      return out;
    }
    return node;
  };
  return { value: walk(value), redactions };
}

const HELP_MARKERS = {
  claude: ['-p, --print', '--print'],
  codex: ['Run Codex non-interactively'],
  copilot: ['-p']
};

function firstLine(text) {
  return text.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
}

function extractVersion(text) {
  const match = /(\d+\.\d+\.\d+[^\s)]*)/.exec(text);
  return match ? match[1] : null;
}

async function detectAuth(id) {
  if (id === 'codex') {
    const result = await runProcess('codex', ['login', 'status'], { timeoutMs: 15000 });
    const output = `${result.stdout}${result.stderr}`;
    if (/logged in/i.test(output) && !/not logged in/i.test(output)) return { authAvailable: true, authMethod: 'codex login status' };
    if (/not logged in/i.test(output)) return { authAvailable: false, authMethod: 'codex login status' };
    return { authAvailable: 'unknown', authMethod: 'codex login status' };
  }
  if (id === 'copilot') {
    const result = await runProcess('gh', ['auth', 'status'], { timeoutMs: 15000 });
    return { authAvailable: result.exitCode === 0, authMethod: 'gh auth status' };
  }
  return { authAvailable: 'unknown', authMethod: 'none documented (agent CLI not installed)' };
}

export async function detectAgent(id) {
  const adapter = id;
  if (id === 'copilot') {
    const ghVersion = await runProcess('gh', ['--version'], { timeoutMs: 15000 });
    if (ghVersion.errorCode === 'ENOENT') {
      return { id, adapter, available: false, reason: 'gh-cli-not-installed', cliVersion: null, contractVerified: false, authAvailable: false, authMethod: 'gh auth status', helpText: '' };
    }
    const copilotHelp = await runProcess('gh', ['copilot', '--', '--help'], { timeoutMs: 30000 });
    const helpText = `${copilotHelp.stdout}${copilotHelp.stderr}`.slice(0, 2000);
    if (/copilot cli not installed/i.test(helpText)) {
      return { id, adapter, available: false, reason: 'copilot-cli-not-installed', cliVersion: extractVersion(firstLine(ghVersion.stdout)), contractVerified: false, authAvailable: 'unknown', authMethod: 'gh auth status', helpText };
    }
    const ghAuth = await detectAuth('copilot');
    return { id, adapter, available: true, reason: null, cliVersion: extractVersion(firstLine(ghVersion.stdout)), contractVerified: HELP_MARKERS.copilot.some((marker) => helpText.includes(marker)), ...ghAuth, helpText };
  }

  const version = await runProcess(id, ['--version'], { timeoutMs: 15000 });
  if (version.errorCode === 'ENOENT') {
    return { id, adapter, available: false, reason: 'cli-not-installed', cliVersion: null, contractVerified: false, authAvailable: 'unknown', authMethod: 'none documented (agent CLI not installed)', helpText: '' };
  }
  const helpArgv = id === 'codex' ? ['exec', '--help'] : ['--help'];
  const help = await runProcess(id, helpArgv, { timeoutMs: 30000 });
  const helpText = `${help.stdout}${help.stderr}`.slice(0, 2000);
  const auth = await detectAuth(id);
  return {
    id,
    adapter,
    available: true,
    reason: null,
    cliVersion: extractVersion(firstLine(version.stdout) || firstLine(helpText)),
    contractVerified: HELP_MARKERS[id].some((marker) => helpText.includes(marker)),
    ...auth,
    helpText
  };
}

function agentArgv(id, prompt) {
  if (id === 'claude') return ['--model', 'claude-opus-5.5', '-p', prompt];
  if (id === 'codex') return ['exec', '--full-auto', '--ephemeral', '--skip-git-repo-check', '--color', 'never', prompt];
  if (id === 'copilot') return ['copilot', '--model', 'auto', '-p', prompt];
  throw new Error(`Unknown agent: ${id}`);
}

export async function runAgent(id, { cwd, prompt, timeoutMs = 600000, env }) {
  const argv = agentArgv(id, prompt);
  const cmd = id === 'copilot' ? 'gh' : id;
  const result = await runProcess(cmd, argv, { cwd, timeoutMs, env });
  const promptChars = prompt.length;
  const recordedArgv = [cmd, ...argv.slice(0, -1), `<prompt:${promptChars} chars>`];
  let blockedReason = null;
  if (result.errorCode === 'ENOENT') blockedReason = 'cli-not-installed';
  else if (result.timedOut) blockedReason = 'agent-timeout';
  else if (/copilot cli not installed/i.test(`${result.stdout}${result.stderr}`)) blockedReason = 'copilot-cli-not-installed';
  else if (/not logged in|unauthenticated|login required|401 unauthorized|missing bearer|api key/i.test(`${result.stdout}${result.stderr}`)) blockedReason = 'auth-unavailable';
  return { ...result, argv: recordedArgv, promptChars, blockedReason };
}

const SMOKE_PROMPT = 'Create a file named smoke.txt in the current directory containing exactly the text: ok. Do not do anything else.';

export async function smokeAgent(id, { cwd, timeoutMs = 180000, env } = {}) {
  const result = await runAgent(id, { cwd, prompt: SMOKE_PROMPT, timeoutMs, env });
  const smokePath = join(cwd, 'smoke.txt');
  const ok = !result.blockedReason && existsSync(smokePath) && readFileSync(smokePath, 'utf8').includes('ok');
  return { ok, result, smokeFile: existsSync(smokePath) ? readFileSync(smokePath, 'utf8').slice(0, 100) : null };
}
