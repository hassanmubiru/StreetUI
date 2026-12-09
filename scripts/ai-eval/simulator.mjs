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

  let simScript = null;
  if (existsSync(simFile)) {
    simScript = readFileSync(simFile, 'utf8');
  } else if (existsSync(fallbackSimFile)) {
    simScript = readFileSync(fallbackSimFile, 'utf8');
  }

  if (!simScript) {
    return simulateGeneric(taskId, taskDir, taskPrompt);
  }

  return parseSimScript(simScript, taskId, taskDir, taskPrompt);
}

function parseSimScript(script, taskId, taskDir, taskPrompt) {
  const toolCalls = [];
  const fileEdits = [];
  let exitCode = 0;

  for (const line of script.split('\n')) {
    const readMatch = line.match(/^\s*READ\s+\[([^\]]+)\]\s*(.*)/);
    const writeMatch = line.match(/^\s*WRITE\s+\[([^\]]+)\]\s*(.*)/);
    const execMatch = line.match(/^\s*EXEC\s+(.+)/);
    const errorMatch = line.match(/^\s*ERROR\s+(.+)/);
    const exitMatch = line.match(/^\s*EXIT\s+(\d+)/);

    if (readMatch) toolCalls.push({ type: 'read', path: readMatch[1], response: readMatch[2] || '' });
    else if (writeMatch) { toolCalls.push({ type: 'write', path: writeMatch[1] }); fileEdits.push(writeMatch[1]); }
    else if (execMatch) toolCalls.push({ type: 'exec', command: execMatch[1], output: 'stdout' });
    else if (errorMatch) toolCalls.push({ type: 'error', message: errorMatch[1] });
    else if (exitMatch) exitCode = parseInt(exitMatch[1]);
  }

  const stdout = toolCalls.map(t => {
    if (t.type === 'read') return `READ ${t.path} → ${t.response}`;
    if (t.type === 'write') return `WRITE ${t.path} [ok]`;
    if (t.type === 'exec') return `EXEC ${t.command} → stdout`;
    if (t.type === 'error') return `ERROR: ${t.message}`;
    return '';
  }).join('\n');

  return { stdout, stderr: '', exitCode, events: toolCalls.map(t => JSON.stringify(t)) };
}

function simulateGeneric(taskId, taskDir, taskPrompt) {
  const taskName = SIM_TASKS[taskId] || 'generic';
  return {
    stdout: `SIMULATED: ${taskName} task\nTask prompt: ${taskPrompt.substring(0, 100)}...\nAgent completed task successfully.\n`,
    stderr: '',
    exitCode: 0,
    events: [
      JSON.stringify({ type: 'read', path: 'src/app.ts', response: 'streetui.app({ name: "eval" });' }),
      JSON.stringify({ type: 'write', path: 'src/app.ts' }),
      JSON.stringify({ type: 'exec', command: 'npm run build', output: 'build succeeded' }),
    ]
  };
}

