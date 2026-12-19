import { execFileSync } from 'node:child_process';
import { realpathSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Command } from 'commander';
import { captureNext, clearHooks, latestHook, observe, stateDir, type Client } from './hook-record.js';
import { configureHooks, registerHooks } from './hooks.js';

let root: string;
let project: string;
let codex: string;
let claude: string;

beforeEach(() => {
  root = mkdtempSync(join(realpathSync(tmpdir()), 'agenteval-hooks-'));
  project = join(root, "agent's folder");
  codex = join(project, '.codex', 'hooks.json');
  claude = join(project, '.claude', 'settings.local.json');
  mkdirSync(project);
  vi.stubEnv('AGENTEVAL_HOME', join(root, 'state'));
  vi.stubEnv('AGENTEVAL_RUN_ID', undefined);
  vi.stubEnv('CI', undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

const load = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const secret = 'not-for-logs';
const start = { hook_event_name: 'UserPromptSubmit', prompt: secret };
const stop = { hook_event_name: 'Stop', last_assistant_message: secret };
const tool = {
  hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'pnpm test' },
  tool_response: { stdout: secret }, tool_use_id: 'test-1',
};
const emit = (client: Client, event: object) => observe(project, client, {
  session_id: secret, ...(client === 'claude' ? { prompt_id: 'prompt-1' } : { turn_id: 'turn-1' }), ...event,
});

describe('project hooks', () => {
  it('installs both exactly once, preserves user hooks and removes only owned handlers', () => {
    const original = { permissions: { allow: [] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say hello' }] }] } };
    mkdirSync(join(project, '.claude'));
    writeFileSync(claude, JSON.stringify(original));
    const cli = join(project, 'stub.js');
    writeFileSync(cli, "console.log(JSON.stringify(process.argv.slice(2)))");
    configureHooks(project, 'both', true, cli);
    configureHooks(project, 'both', true, cli);
    expect(load(claude).hooks.Stop).toHaveLength(2);
    expect(load(claude).hooks.PostToolUseFailure).toHaveLength(1);
    expect(load(codex).hooks.PostToolUseFailure).toBeUndefined();
    expect(load(codex).hooks.Stop).toHaveLength(1);
    const cmd = load(codex).hooks.Stop[0].hooks[0].command;
    expect(JSON.parse(execFileSync('/bin/sh', ['-c', cmd], { encoding: 'utf8' }))).toEqual(
      ['hook', 'codex', '--project', project, '--agenteval-managed-codex']);
    configureHooks(project, 'both', false, cli);
    expect(load(claude)).toEqual(original);
    expect(load(codex).hooks).toEqual({});
  });

  it('checks both documents before writing and refuses symlinks', () => {
    mkdirSync(join(project, '.claude'));
    writeFileSync(claude, '{"hooks":"bad"}');
    expect(() => configureHooks(project, 'both', true, 'cli')).toThrow();
    expect(existsSync(codex)).toBe(false);
    writeFileSync(claude, secret);
    expect(() => configureHooks(project, 'claude', true, 'cli')).toThrow('Check file access and JSON syntax');
    expect(readFileSync(claude, 'utf8')).toBe(secret);
    symlinkSync(root, join(project, '.codex'));
    expect(() => configureHooks(project, 'codex', true, 'cli')).toThrow(/linked/);
  });

  it('exposes a local status CLI and explicit clear', async () => {
    const program = new Command();
    registerHooks(program);
    vi.spyOn(process, 'cwd').mockReturnValue(project);
    const out = vi.spyOn(console, 'log').mockImplementation(() => {});
    emit('codex', start);
    emit('codex', stop);
    await program.parseAsync(['status', '--json'], { from: 'user' });
    expect(JSON.parse(out.mock.calls[0]![0])).toMatchObject({ client: 'codex', verdict: 'UNVERIFIED' });
    await program.parseAsync(['hooks', 'clear'], { from: 'user' });
    expect(latestHook(project)).toBeUndefined();
  });
});

describe.each(['codex', 'claude'] as const)('%s observations', client => {
  it('deduplicates by id, preserves reruns and writes only private metadata', () => {
    emit(client, start);
    emit(client, tool);
    emit(client, tool);
    emit(client, { ...tool, tool_use_id: 'test-2' });
    emit(client, { ...tool, tool_use_id: 'test-3', agent_id: 'child' });
    expect(emit(client, stop)).toMatchObject({ testCommands: 2, verdict: 'UNVERIFIED', detailed: false });
    expect(emit(client, stop)).toBeUndefined();
    const dir = stateDir(project);
    for (const name of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
      const file = join(dir, name);
      const stat = statSync(file);
      expect(stat.mode & 0o077).toBe(0);
      if (stat.isFile()) expect(readFileSync(file, 'utf8')).not.toContain(secret);
    }
    emit(client, { ...start, prompt_id: 'new', turn_id: 'new' });
    expect(latestHook(project)).toMatchObject({ testCommands: 0, reason: 'Turn incomplete' });
  });

  it('reports changed files after tests, then treats interrupts as unverified', () => {
    emit(client, start);
    emit(client, tool);
    emit(client, { ...tool, tool_use_id: 'edit', tool_name: client === 'codex' ? 'apply_patch' : 'Edit' });
    expect(emit(client, stop)?.reason).toContain('Edit observed');
    emit(client, { hook_event_name: 'Interrupt' });
    expect(latestHook(project)?.reason).toContain('interrupted');
  });

  it('recognizes an explicitly failed test command', () => {
    emit(client, start);
    emit(client, client === 'codex' ? { ...tool, tool_response: { exit_code: 1 } }
      : { ...tool, hook_event_name: 'PostToolUseFailure', error: secret });
    expect(emit(client, stop)?.verdict).toBe('FAILED');
  });

  it('ignores managed invocations and malformed inputs', () => {
    observe(project, client, { ...tool, session_id: 'session' });
    vi.stubEnv('AGENTEVAL_RUN_ID', 'owned');
    emit(client, start);
    expect(latestHook(project)).toBeUndefined();
  });

  it('expires an unused capture request and ignores it in CI', () => {
    captureNext(project, client);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 601_000);
    emit(client, start);
    expect(emit(client, stop)?.detailed).toBe(false);
    captureNext(project, client);
    vi.restoreAllMocks();
    vi.stubEnv('CI', 'true');
    emit(client, { ...start, prompt_id: 'another', turn_id: 'another' });
    expect(latestHook(project)?.detailed).toBe(false);
  });

  it('allows details for one turn only, with CI disabled and deletion', () => {
    captureNext(project, client);
    emit(client, start);
    expect(emit(client, stop)?.detailed).toBe(true);
    emit(client, { ...start, prompt_id: 'next', turn_id: 'next' });
    expect(latestHook(project)?.detailed).toBe(false);
    vi.stubEnv('CI', 'true');
    expect(() => captureNext(project, client)).toThrow();
    clearHooks(project);
    expect(existsSync(stateDir(project))).toBe(false);
  });
});
