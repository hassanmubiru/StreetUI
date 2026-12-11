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

async function detectAuth(id, { augmentPath = true } = {}) {
  if (id === 'codex') {
    const result = await runProcess('codex', ['login', 'status'], { timeoutMs: 15000, augmentPath });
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

export async function detectAgent(id, { augmentPath = true } = {}) {
  const adapter = id;
  if (id === 'copilot') {
    const ghVersion = await runProcess('gh', ['--version'], { timeoutMs: 15000, augmentPath });
    if (ghVersion.errorCode === 'ENOENT') {
      return { id, adapter, available: false, reason: 'gh-cli-not-installed', cliVersion: null, contractVerified: false, authAvailable: false, authMethod: 'gh auth status', helpText: '' };
    }
    const copilotHelp = await runProcess('gh', ['copilot', '--', '--help'], { timeoutMs: 30000, augmentPath });
    const helpText = `${copilotHelp.stdout}${copilotHelp.stderr}`.slice(0, 2000);
    if (/copilot cli not installed/i.test(helpText)) {
      return { id, adapter, available: false, reason: 'copilot-cli-not-installed', cliVersion: extractVersion(firstLine(ghVersion.stdout)), contractVerified: false, authAvailable: 'unknown', authMethod: 'gh auth status', helpText };
    }
    const ghAuth = await detectAuth('copilot', { augmentPath });
    return { id, adapter, available: true, reason: null, cliVersion: extractVersion(firstLine(ghVersion.stdout)), contractVerified: HELP_MARKERS.copilot.some((marker) => helpText.includes(marker)), ...ghAuth, helpText };
  }

  const version = await runProcess(id, ['--version'], { timeoutMs: 15000, augmentPath });
  if (version.errorCode === 'ENOENT') {
    return { id, adapter, available: false, reason: 'cli-not-installed', cliVersion: null, contractVerified: false, authAvailable: 'unknown', authMethod: 'none documented (agent CLI not installed)', helpText: '' };
  }
  const helpArgv = id === 'codex' ? ['exec', '--help'] : ['--help'];
  const help = await runProcess(id, helpArgv, { timeoutMs: 30000, augmentPath });
  const helpText = `${help.stdout}${help.stderr}`.slice(0, 2000);
  const auth = await detectAuth(id, { augmentPath });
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

let codexApprovalCache = null;
async function codexApprovalFlags(env, augmentPath) {
  if (codexApprovalCache) return codexApprovalCache;
  const help = await runProcess('codex', ['exec', '--help'], { timeoutMs: 30000, env, augmentPath });
  const text = `${help.stdout}${help.stderr}`;
  if (text.includes('--approve-for-me')) codexApprovalCache = ['--approve-for-me'];
  else if (text.includes('--full-auto')) codexApprovalCache = ['--full-auto'];
  else codexApprovalCache = [];
  return codexApprovalCache;
}

async function agentArgv(id, prompt, env, augmentPath) {
  if (id === 'claude') return ['-p', prompt];
  if (id === 'codex') {
    const approval = await codexApprovalFlags(env, augmentPath);
    return ['exec', ...approval, '--ephemeral', '--skip-git-repo-check', '--color', 'never', prompt];
  }
  if (id === 'copilot') return ['copilot', '-p', prompt];
  throw new Error(`Unknown agent: ${id}`);
}

export async function runAgent(id, { cwd, prompt, timeoutMs = 600000, env, augmentPath = true }) {
  const argv = await agentArgv(id, prompt, env, augmentPath);
  const cmd = id === 'copilot' ? 'gh' : id;
  const result = await runProcess(cmd, argv, { cwd, timeoutMs, env, augmentPath });
  const promptChars = prompt.length;
  const recordedArgv = [cmd, ...argv.slice(0, -1), `<prompt:${promptChars} chars>`];
  let blockedReason = null;
  if (result.errorCode === 'ENOENT') blockedReason = 'cli-not-installed';
  else if (result.timedOut) blockedReason = 'agent-timeout';
  // Output-text classifications only apply when the agent actually failed.
  // Matching them on a successful run mislabels ordinary agent chatter
  // (e.g. the word "unauthenticated" in source excerpts) as infrastructure
  // failures and discards real scores.
  else if (result.exitCode !== 0 && /copilot cli not installed/i.test(`${result.stdout}${result.stderr}`)) blockedReason = 'copilot-cli-not-installed';
  else if (result.exitCode !== 0 && /credit balance is too low|insufficient (credit|quota)|quota (exceeded|exhausted)|ai credits 0\b/i.test(`${result.stdout}${result.stderr}`)) blockedReason = 'quota-exhausted';
  else if (result.exitCode !== 0 && /model ["'][^"']+["'] is not available|not entitled to (the )?model/i.test(`${result.stdout}${result.stderr}`)) blockedReason = 'model-unavailable';
  else if (result.exitCode !== 0 && /not logged in|unauthenticated|login required|401 unauthorized|missing bearer|api key/i.test(`${result.stdout}${result.stderr}`)) blockedReason = 'auth-unavailable';
  const modelMatch = /(?:^|\n)model:\s*([^\s]+)/.exec(result.stderr) || /(?:^|\n)model:\s*([^\s]+)/.exec(result.stdout);
  const model = modelMatch ? modelMatch[1] : null;
  return { ...result, argv: recordedArgv, promptChars, blockedReason, model };
}

const SMOKE_PROMPT = 'Create a file named smoke.txt in the current directory containing exactly the text: ok. Do not do anything else.';

export async function smokeAgent(id, { cwd, timeoutMs = 180000, env } = {}) {
  const result = await runAgent(id, { cwd, prompt: SMOKE_PROMPT, timeoutMs, env });
  const smokePath = join(cwd, 'smoke.txt');
  const ok = !result.blockedReason && existsSync(smokePath) && readFileSync(smokePath, 'utf8').includes('ok');
  return { ok, result, smokeFile: existsSync(smokePath) ? readFileSync(smokePath, 'utf8').slice(0, 100) : null };
}
