// Interactive hooks observe one turn at a time. Unlike managed CLI checks, they
// never invoke a project command or infer a passing suite from a tool call.
import { createHash, randomUUID } from 'node:crypto';
import {
  existsSync, linkSync, mkdirSync, readFileSync, readdirSync, realpathSync,
  renameSync, rmSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import { isTestCommand, type Provider } from './events.js';

export type Client = Provider;
type Payload = Record<string, unknown>;

export function object(value: unknown): value is Payload {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function digest(...parts: string[]): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

export function stateDir(project: string): string {
  return resolve(process.env.AGENTEVAL_HOME || join(homedir(), '.agenteval'),
    'hooks', digest(realpathSync(project)));
}

function writePrivate(path: string, data: unknown, once = false): boolean {
  // Publish complete records atomically. Multiple tool hooks can run at once.
  const tmp = path + '.' + randomUUID();
  writeFileSync(tmp, JSON.stringify(data), { mode: 0o600, flag: 'wx' });
  if (!once) {
    renameSync(tmp, path);
    return true;
  }
  try {
    linkSync(tmp, path);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw err;
  } finally {
    unlinkSync(tmp);
  }
}

export function captureNext(project: string, client: Client): void {
  if (process.env.CI) throw new Error('Detailed capture is unavailable in CI.');
  const dir = stateDir(project);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writePrivate(join(dir, client + '.armed'), {});
}

export function clearHooks(project: string): void {
  rmSync(stateDir(project), { recursive: true, force: true });
}

type Kind = 'start' | 'edit' | 'test' | 'testFailed' | 'tool' | 'stop' | 'interrupt';
type Observation = { at: number; kind: Kind };

// Detect only simple, recognizable test invocations. Compound shell commands
// don't give independent evidence for the test's result.
function classify(payload: Payload): Kind {
  switch (payload.hook_event_name) {
    case 'UserPromptSubmit': return 'start';
    case 'Stop': return 'stop';
    case 'Interrupt': case 'StopFailure': return 'interrupt';
  }
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'apply_patch'].includes(String(payload.tool_name))) {
    return 'edit';
  }
  const input = payload.tool_input;
  if ((payload.tool_name !== 'Bash' && payload.tool_name !== 'PowerShell') || !object(input) || typeof input.command !== 'string') return 'tool';
  if (!isTestCommand(input.command)) return 'tool';
  const result = object(payload.tool_response) ? payload.tool_response : {};
  const exit = result.exit_code ?? result.exitCode;
  if (result.interrupted === true || payload.is_interrupt === true) return 'interrupt';
  return payload.hook_event_name === 'PostToolUseFailure' ||
    (typeof exit === 'number' && exit !== 0) ? 'testFailed' : 'test';
}

function summarize(client: Client, dir: string) {
  const events: Observation[] = readdirSync(dir)
    .filter(name => name.endsWith('.event'))
    .map(name => JSON.parse(readFileSync(join(dir, name), 'utf8')));
  events.sort((a, b) => a.at - b.at);
  const tests = events.filter(e => e.kind === 'test' || e.kind === 'testFailed');
  const lastTest = tests.at(-1);
  const edits = events.filter(e => e.kind === 'edit');
  const interrupted = events.some(e => e.kind === 'interrupt');
  const complete = events.some(e => e.kind === 'stop');
  const stale = lastTest && edits.some(e => e.at >= lastTest.at);
  let reason = 'No recognized test command observed';
  if (interrupted) reason = 'Turn or command interrupted';
  else if (!complete) reason = 'Turn incomplete';
  else if (stale) reason = 'Edit observed after the test command';
  else if (lastTest?.kind === 'testFailed') reason = 'Observed test command failed';
  else if (lastTest) reason = 'Test command observed, final files not independently checked';
  return {
    client, mode: 'hook', advisory: true,
    verdict: !interrupted && complete && !stale && lastTest?.kind === 'testFailed' ? 'FAILED' : 'UNVERIFIED',
    reason, testCommands: tests.length, editCalls: edits.length,
    durationMs: events.length ? Math.max(0, events.at(-1)!.at - events[0]!.at) : 0,
    detailed: existsSync(join(dir, 'details')),
  };
}

export function latestHook(project: string) {
  const root = stateDir(project);
  const marker = join(root, 'latest');
  if (!existsSync(marker)) return;
  const latest = JSON.parse(readFileSync(marker, 'utf8'));
  if (!object(latest) || (latest.client !== 'codex' && latest.client !== 'claude') ||
    typeof latest.turn !== 'string' || !/^[a-f0-9]{64}$/.test(latest.turn)) return;
  return summarize(latest.client, join(root, latest.turn));
}

export function observe(project: string, client: Client, event: unknown) {
  if (process.env.AGENTEVAL_RUN_ID || !object(event) || event.agent_id) return;
  const session = event.session_id;
  const turnId = client === 'codex' ? event.turn_id : event.prompt_id;
  if (typeof session !== 'string' || !session || typeof turnId !== 'string' || !turnId) return;
  const name = event.hook_event_name;
  if (typeof name !== 'string' ||
    !['UserPromptSubmit', 'PostToolUse', 'PostToolUseFailure', 'Stop', 'Interrupt', 'StopFailure'].includes(name)) return;

  const root = stateDir(project);
  const turn = digest(client, session, turnId);
  const dir = join(root, turn);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const kind = classify(event);
  if (name.startsWith('PostToolUse') && (typeof event.tool_use_id !== 'string' || !event.tool_use_id)) return;
  const id = digest(name, typeof event.tool_use_id === 'string' ? event.tool_use_id : '');
  if (!writePrivate(join(dir, id + '.event'), { kind, at: Date.now() }, true)) return;

  // Only a new main prompt can claim the short-lived, single-turn opt-in.
  const details = join(dir, 'details');
  const marker = join(root, client + '.armed');
  if (kind === 'start' && !process.env.CI && existsSync(marker)) {
    const token = join(dir, 'token');
    try {
      renameSync(marker, token);
      if (Date.now() - statSync(token).mtimeMs < 600_000) mkdirSync(details, { mode: 0o700 });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
  if (!process.env.CI && existsSync(details)) {
    const { prompt, tool_name, tool_input, tool_response, last_assistant_message } = event;
    writePrivate(join(details, id + '.json'), { name, prompt, tool_name, tool_input, tool_response, last_assistant_message });
  }
  writePrivate(join(root, 'latest'), { client, turn });
  if (kind === 'stop') return summarize(client, dir);
}
