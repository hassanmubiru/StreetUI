// M28 failure-phase diagnostics. This is a read-only classifier: it never
// changes scores, never converts a blocked run into a failure, and only labels
// why an agent invocation did not produce usable evidence.
export const FAILURE_PHASES = Object.freeze([
  'quota',
  'auth',
  'model-unavailable',
  'backend-latency',
  'tool-execution',
  'cli-process',
  'evaluation-timeout-config',
  'unknown'
]);

const QUOTA = /credit balance is too low|insufficient (credit|quota)|quota (exceeded|exhausted)|ai credits?\s*0\b/i;
const AUTH = /not logged in|unauthenticated|login required|401 unauthorized|missing bearer|invalid api key|api key/i;
const MODEL_UNAVAILABLE = /model ["'][^"']+["'] is not available|not entitled to (the )?model/i;
const BACKEND_TIMEOUT = /request timed out|timed out waiting|timeout waiting for|ETIMEDOUT|ECONNRESET|socket hang up|gateway timeout|504/i;
const TOOL_FAILURE = /(tool|command|exec|shell)[^\n]{0,40}(failed|error|denied|not permitted|not allowed)|permission denied|operation not permitted/i;
const CLI_FAILURE = /command not found|spawn [^\n]*ENOENT|failed to spawn|EPIPE|ENOENT/;

const BLOCKED_REASON_PHASE = Object.freeze({
  'quota-exhausted': 'quota',
  'auth-unavailable': 'auth',
  'model-unavailable': 'model-unavailable',
  'copilot-cli-not-installed': 'cli-process',
  'cli-not-installed': 'cli-process'
});

function output(result) {
  return `${result?.stdout ?? ''}${result?.stderr ?? ''}`;
}

function excerpt(text, pattern) {
  const match = pattern.exec(text);
  return match ? match[0].slice(0, 120) : null;
}

/**
 * Classify why an agent invocation produced no usable evidence.
 *
 * @param {object|null} result  { exitCode, stdout, stderr, timedOut, signal, errorCode, blockedReason }
 * @param {{timeoutMs?: number, durationMs?: number}} [options]
 */
export function classifyAgentFailure(result, { timeoutMs = 600000, durationMs = null } = {}) {
  const text = output(result);
  const base = {
    phase: 'unknown',
    timedOut: Boolean(result?.timedOut),
    exitCode: result?.exitCode ?? null,
    durationMs,
    timeoutMs,
    signal: result?.signal ?? null,
    evidence: null
  };
  if (!result) return { ...base, evidence: 'no result recorded' };

  // Explicit outcome strings win: they are unambiguous root causes. A model
  // that is not available is checked before quota, because providers often
  // report zero credits as the consequence of an unavailable model.
  if (MODEL_UNAVAILABLE.test(text) || result.blockedReason === 'model-unavailable') {
    return { ...base, phase: 'model-unavailable', evidence: excerpt(text, MODEL_UNAVAILABLE) ?? 'blockedReason model-unavailable' };
  }
  if (QUOTA.test(text) || result.blockedReason === 'quota-exhausted') {
    return { ...base, phase: 'quota', evidence: excerpt(text, QUOTA) ?? 'blockedReason quota-exhausted' };
  }
  if (AUTH.test(text) || result.blockedReason === 'auth-unavailable') {
    return { ...base, phase: 'auth', evidence: excerpt(text, AUTH) ?? 'blockedReason auth-unavailable' };
  }
  if (BLOCKED_REASON_PHASE[result.blockedReason] === 'cli-process') {
    return { ...base, phase: 'cli-process', evidence: `blockedReason ${result.blockedReason}` };
  }
  if (result.errorCode === 'ENOENT' || CLI_FAILURE.test(text)) {
    return { ...base, phase: 'cli-process', evidence: excerpt(text, CLI_FAILURE) ?? 'process did not start' };
  }

  const timedOut = Boolean(result.timedOut) || result.exitCode === -2 ||
    (typeof result.signal === 'string' && /^SIG(TERM|KILL)$/.test(result.signal));

  if (timedOut) {
    // A timeout with an explicit network/API timeout marker points at the
    // backend, not at our own limit.
    if (BACKEND_TIMEOUT.test(text)) return { ...base, phase: 'backend-latency', evidence: excerpt(text, BACKEND_TIMEOUT) };
    // Real tool activity followed by a tool error means the agent was running
    // and the tool layer failed.
    if (TOOL_FAILURE.test(text) && text.length > 0) return { ...base, phase: 'tool-execution', evidence: excerpt(text, TOOL_FAILURE) };
    // Hitting (or nearly hitting) our configured limit with no other signal is
    // the evaluation's own timeout configuration.
    if (durationMs !== null && timeoutMs > 0 && durationMs >= timeoutMs * 0.9) {
      return { ...base, phase: 'evaluation-timeout-config', evidence: `duration ${durationMs}ms reached configured limit ${timeoutMs}ms with no backend or tool signal` };
    }
    return { ...base, phase: 'unknown', evidence: 'timed out without a distinguishing signal' };
  }

  if (TOOL_FAILURE.test(text)) return { ...base, phase: 'tool-execution', evidence: excerpt(text, TOOL_FAILURE) };
  return { ...base, phase: 'unknown', evidence: text.trim() ? text.trim().slice(0, 160) : null };
}

/** A run is blocked when it has no usable score and an explicit blocker. */
export function isBlockedResult(result) {
  return Boolean(result?.blockedReason) || result?.exitCode === -2 || result?.timedOut === true;
}
