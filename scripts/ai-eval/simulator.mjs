import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const tasksDir = join(__dirname, 'tasks');

const SIM_TASKS = {
  '01': 'basic-app', '02': 'component-dsl', '03': 'reactive-state',
  '04': 'styling-theming', '05': 'routing', '06': 'forms-validation',
  '07': 'data-fetching', '08': 'ssr-hydration', '09': 'testing-components',
  '10': 'rendering-defect'
};

export async function runSimulation(taskId, taskDir, taskPrompt) {
  const simFile = join(__dirname, `${taskId}-sim.md`);
  const fallbackSimFile = join(tasksDir, `${taskId}-sim.md`);
  if (existsSync(simFile)) return parseSimScript(readFileSync(simFile, 'utf8'));
  if (existsSync(fallbackSimFile)) return parseSimScript(readFileSync(fallbackSimFile, 'utf8'));
  return simulateGeneric(taskId, taskPrompt);
}

export function parseSimScript(script) {
  const toolCalls = [];
  let exitCode = 0;

  for (const line of script.split('\n')) {
    const readMatch = /^\s*READ\s+\[([^\]]+)\]\s*(.*)/.exec(line);
    const writeMatch = /^\s*WRITE\s+\[([^\]]+)\]/.exec(line);
    const execMatch = /^\s*EXEC\s+(.+)/.exec(line);
    const errorMatch = /^\s*ERROR\s+(.+)/.exec(line);
    const exitMatch = /^\s*EXIT\s+(\d+)/.exec(line);
    if (readMatch) toolCalls.push({ type: 'read', path: readMatch[1], response: readMatch[2] });
    else if (writeMatch) toolCalls.push({ type: 'write', path: writeMatch[1] });
    else if (execMatch) toolCalls.push({ type: 'exec', command: execMatch[1] });
    else if (errorMatch) toolCalls.push({ type: 'error', message: errorMatch[1] });
    else if (exitMatch) exitCode = Number.parseInt(exitMatch[1], 10);
  }

  const stdout = toolCalls.map((call) => {
    if (call.type === 'read') return `READ ${call.path} -> ${call.response || 'ok'}`;
    if (call.type === 'write') return `WRITE ${call.path} [simulated]`;
    if (call.type === 'exec') return `EXEC ${call.command} [simulated]`;
    return `ERROR: ${call.message}`;
  }).join('\n');
  const stderr = toolCalls.filter((call) => call.type === 'error').map((call) => call.message).join('\n');
  return { simulated: true, stdout, stderr, exitCode, events: toolCalls.map((call) => JSON.stringify(call)) };
}

function simulateGeneric(taskId, taskPrompt) {
  const taskName = SIM_TASKS[taskId] ?? 'unknown';
  return {
    simulated: true,
    stdout: `SIMULATED ${taskName}: no task script found; using generic tool-call fixture\nPrompt received: ${taskPrompt.length} characters`,
    stderr: '',
    exitCode: 0,
    events: [
      JSON.stringify({ type: 'write', path: 'src/app.ts' }),
      JSON.stringify({ type: 'exec', command: 'npm run build' })
    ]
  };
}
