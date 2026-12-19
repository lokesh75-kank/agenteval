import { describe, expect, it } from 'vitest';
import { EventCollector, isTestCommand, type Provider } from './events.js';

function collect(provider: Provider, ...events: unknown[]) {
  const collector = new EventCollector(provider);
  for (const event of events) collector.accept(event);
  return collector.summary();
}

const codexDone = { type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 4 } };
const claudeDone = { type: 'result', subtype: 'success', is_error: false, result: 'private answer' };
const command = { type: 'command_execution', id: 'c', command: "/bin/zsh -lc 'pnpm test'" };
const commandDone = { type: 'item.completed', item: { ...command, status: 'completed', exit_code: 0 } };
const request = {
  type: 'assistant',
  message: { content: [{ type: 'tool_use', id: 'test', name: 'Bash', input: { command: 'npm test' } }] },
};
const result = {
  type: 'user',
  message: { content: [{ type: 'tool_result', tool_use_id: 'test', content: 'private output' }] },
};

describe('isTestCommand', () => {
  it.each([
    'npm run test', 'pnpm test --run', 'npx vitest run', 'python3 -m pytest -q',
    'go test ./...', 'cargo test', 'node --test', '/bin/bash -lc "yarn test"',
    "zsh -c 'pytest tests/'", './node_modules/.bin/jest --ci',
  ])('recognizes %s', line => expect(isTestCommand(line)).toBe(true));

  it.each([
    'echo npm test', 'pnpm testing', 'cat test.ts', 'test -f a', 'pytest --help',
    'ls && npm test', 'npm test || true', 'vitest | cat', 'npm test\nexit 0',
    'bash -lc "echo cargo test"', 'npm test > log',
  ])('ignores %s', line => expect(isTestCommand(line)).toBe(false));
});

describe('Codex CLI events', () => {
  it('distinguishes wrapper calls, shell executions and patches, without double counting updates', () => {
    const wrapper = { type: 'tool_call', id: 'wrapper', tool: 'local_tool' };
    const patch = { type: 'file_change', id: 'patch', changes: [{ path: 'private', kind: 'add' }] };
    const summary = collect('codex',
      { type: 'thread.started', thread_id: 'private' }, { type: 'turn.started' },
      { type: 'item.started', item: wrapper },
      { type: 'item.started', item: { ...patch, status: 'in_progress' } },
      { type: 'item.completed', item: { ...patch, status: 'completed' } },
      { type: 'item.started', item: { ...command, status: 'in_progress', exit_code: null } },
      commandDone, commandDone,
      { type: 'item.completed', item: { ...commandDone.item, id: 'retry', exit_code: 1, status: 'failed' } },
      { type: 'item.completed', item: wrapper },
      { type: 'item.completed', item: { type: 'agent_message', id: 'msg', text: 'private answer' } },
      codexDone,
    );
    expect(summary).toEqual({
      completed: true, tools: 4, edits: 1, testCommands: 2, toolFailures: 1, interrupted: false,
    });
  });

  it('does not credit a failed edit or a command mentioned only in output', () => {
    expect(collect('codex',
      { type: 'item.completed', item: { type: 'file_change', id: 'p', changes: [{ path: 'file' }], status: 'failed' } },
      { type: 'item.completed', item: { ...commandDone.item, command: 'echo pytest', aggregated_output: 'npm test' } },
      codexDone,
    )).toMatchObject({ completed: true, edits: 0, toolFailures: 1, testCommands: 0 });
  });

  it('rejects missing, malformed and conflicting completions', () => {
    for (const bad of [
      null, {}, [], { type: 'item.completed' }, { type: 'error' }, { type: 'turn.failed' },
      { type: 'item.started', item: command },
      { type: 'item.completed', item: { ...command, status: 'completed', exit_code: null } },
      { type: 'item.completed', item: { ...commandDone.item, id: '' } },
      { type: 'item.completed', item: { type: 'file_change', id: 'p', changes: [null], status: 'completed' } },
    ]) {
      expect(collect('codex', bad, codexDone).completed).toBe(false);
    }
    const conflict = { type: 'item.completed', item: { ...commandDone.item, exit_code: 1 } };
    expect(collect('codex', commandDone, conflict, codexDone).completed).toBe(false);
    expect(collect('codex', commandDone).completed).toBe(false);
    expect(collect('codex', codexDone, { type: 'turn.failed' }).completed).toBe(false);
    expect(collect('codex', { type: 'turn.interrupted' }, codexDone)).toMatchObject({
      interrupted: true, completed: false,
    });
  });
});

describe('Claude Code stream-json', () => {
  it('correlates parallel tools by ID and keeps partial failures separate from turn status', () => {
    const edit = { type: 'tool_use', id: 'edit', name: 'Write', input: { content: 'private code' } };
    const summary = collect('claude',
      { type: 'system', subtype: 'init', cwd: 'private' },
      { type: 'assistant', message: { content: [edit, ...request.message.content] } },
      request,
      { type: 'user', message: { content: [
        { ...result.message.content[0], is_error: true },
        { type: 'tool_result', tool_use_id: 'edit', content: 'private path' },
      ] } },
      { type: 'assistant', message: { content: [{ type: 'text', text: 'private answer' }] } },
      claudeDone,
    );
    expect(summary).toEqual({
      completed: true, tools: 2, edits: 1, testCommands: 1, toolFailures: 1, interrupted: false,
    });
  });

  it('does not double count duplicate tools or traverse their output', () => {
    expect(collect('claude', request, result, request, result, claudeDone)).toMatchObject({
      completed: true, tools: 1, testCommands: 1,
    });
  });

  it('requires a valid terminal result and matched tool pairs', () => {
    for (const events of [
      [request, result], [request, claudeDone], [result, claudeDone], [{ type: 'assistant' }, claudeDone],
      [{ type: 'result' }], [{ ...claudeDone, is_error: true }],
      [{ ...claudeDone, stop_reason: 'max_tokens' }], [{ ...claudeDone, errors: ['private failure'] }],
      [{ ...claudeDone, subtype: 'error_max_turns' }], [{ type: 'error' }, claudeDone],
    ]) {
      expect(collect('claude', ...events).completed).toBe(false);
    }
  });

  it('keeps interrupted tool results incomplete', () => {
    const interrupted = { ...result, tool_use_result: { interrupted: true } };
    expect(collect('claude', request, interrupted, claudeDone)).toMatchObject({
      completed: false, interrupted: true, toolFailures: 1,
    });
  });
});
