import type { Check } from './checks.js';
import { detectClaim, type TestClaim } from './claims.js';

// Reduce one CLI invocation to observations. Never retain payloads or infer a
// successful test suite from a tool invocation or an assistant's answer.
export type Provider = 'codex' | 'claude';
type Obj = Record<string, unknown>;
type Kind = 'edit' | 'test' | 'other';
type Call = { kind: Kind; failed?: boolean };

function object(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function name(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

// Recognize direct commands and the single shell wrapper used by Codex. Avoid
// treating mentions in prose, echo, shell conditionals or pipelines as tests.
export function isTestCommand(command: string): boolean {
  const line = command.trim();
  const shell = /^(?:\/(?:[\w.-]+\/)*)?(?:bash|zsh|sh)\s+-(?:lc|c)\s+(['"])(.*)\1$/.exec(line);
  const body = (shell?.[2] ?? line).trim();
  if (/[;&|`$<>\r\n]/.test(body)) return false;
  if (/(?:^|\s)(?:-h|--help|--version|--listTests|--collect-only)(?:\s|$)/.test(body)) return false;
  const [program, ...args] = body.split(/\s+/);
  const bin = program?.split('/').pop();
  if (bin === 'npm' || bin === 'pnpm' || bin === 'yarn' || bin === 'bun') {
    if (args[0] === 'exec') return ['vitest', 'jest', 'mocha', 'pytest'].includes(args[1] ?? '');
    if (args[0] === 'run') args.shift();
    return /^(?:test(?::[\w-]+)*|vitest|jest|mocha|pytest)$/.test(args[0] ?? '');
  }
  if (bin === 'npx') return ['jest', 'vitest', 'mocha'].includes(args[0] ?? '');
  if (bin === 'node') return args[0] === '--test';
  if (/^python(?:3(?:\.\d+)?)?$/.test(bin ?? '')) {
    return args[0] === '-m' && (args[1] === 'pytest' || args[1] === 'unittest');
  }
  if (['go', 'cargo', 'dotnet', 'deno', 'mvn', 'gradle', 'gradlew'].includes(bin ?? '')) {
    return args[0] === 'test';
  }
  return ['pytest', 'jest', 'vitest', 'mocha'].includes(bin ?? '');
}

const codexTools = new Set([
  'command_execution', 'file_change', 'mcp_tool_call', 'collab_tool_call', 'tool_call', 'web_search',
]);
const claudeEdits = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

export class EventCollector {
  private readonly calls = new Map<string, Call>();
  private terminal = false;
  private claim?: TestClaim;
  private invalid = false;
  private interrupted = false;

  constructor(private readonly provider: Provider, private readonly checks?: Check[]) {}

  finalClaim() {
    return this.summary().completed ? this.claim : undefined;
  }

  accept(event: unknown): void {
    if (!object(event) || !name(event.type)) {
      this.invalid = true;
      return;
    }
    if (['interrupt', 'interrupted', 'turn.interrupted', 'turn.cancelled'].includes(event.type)
      || event.is_interrupt === true || event.interrupted === true) {
      this.interrupted = true;
    }
    if (this.terminal || event.type === 'error' || event.error ||
      (event.is_error !== undefined && event.is_error !== false)) {
      this.invalid = true;
      return;
    }
    if (this.provider === 'codex') this.codex(event);
    else this.claude(event);
  }

  summary() {
    let edits = 0, testCommands = 0, toolFailures = 0;
    let completed = this.terminal && !this.invalid && !this.interrupted;
    for (const call of this.calls.values()) {
      if (call.failed === undefined) completed = false;
      else if (call.failed) toolFailures++;
      else if (call.kind === 'edit') edits++;
      if (call.kind === 'test' && call.failed !== undefined) testCommands++;
    }
    return { completed, tools: this.calls.size, edits, testCommands, toolFailures, interrupted: this.interrupted };
  }

  // A duplicate notification is harmless. Conflicting results for the same
  // invocation are ambiguous, even if a later event reports success.
  private record(id: string, kind: Kind, failed?: boolean): void {
    const prior = this.calls.get(id);
    if (prior) {
      if (prior.kind !== kind || (failed !== undefined && prior.failed !== undefined && prior.failed !== failed)) {
        this.invalid = true;
      }
      if (prior.failed !== undefined) return;
    }
    this.calls.set(id, { kind, failed });
  }

  private codex(event: Obj): void {
    switch (event.type) {
      case 'thread.started': case 'turn.started': return;
      case 'turn.completed': this.terminal = true; return;
      case 'item.started': case 'item.updated': case 'item.completed': break;
      default: this.invalid = true; return;
    }
    const item = event.item;
    if (!object(item) || !name(item.type) || !name(item.id)) {
      this.invalid = true;
      return;
    }
    if (item.type === 'error' && item.severity !== 'warning') this.invalid = true;
    // Later activity supersedes an earlier progress message.
    this.claim = this.checks && event.type === 'item.completed' && item.type === 'agent_message'
      ? detectClaim(item.text, this.checks) : undefined;
    if (!codexTools.has(item.type)) return;

    const done = event.type === 'item.completed';
    if (item.status === 'interrupted') this.interrupted = true;
    const needsStatus = item.type !== 'tool_call' && item.type !== 'web_search';
    if (done && (needsStatus || item.status !== undefined)
      && item.status !== 'completed' && item.status !== 'failed' && item.status !== 'interrupted') {
      this.invalid = true;
      return;
    }
    let failed = item.status === 'failed' || item.status === 'interrupted' || !!item.error;
    let kind: Kind = 'other';
    if (item.type === 'command_execution') {
      if (!name(item.command) || (done && !failed && !Number.isInteger(item.exit_code))) {
        this.invalid = true;
        return;
      }
      if (isTestCommand(item.command)) kind = 'test';
      if (done && item.exit_code !== 0) failed = true;
    } else if (item.type === 'file_change') {
      if (!Array.isArray(item.changes) || !item.changes.length
        || !item.changes.every(change => object(change) && name(change.path))) {
        this.invalid = true;
        return;
      }
      kind = 'edit';
    }
    this.record(item.id, kind, done ? failed : undefined);
  }

  private claude(event: Obj): void {
    if (event.type === 'result') {
      this.claim = this.checks && detectClaim(event.result, this.checks);
      this.terminal = event.subtype === 'success' && event.is_error === false
        && event.stop_reason !== 'max_tokens' && event.stop_reason !== 'refusal'
        && (event.errors === undefined || (Array.isArray(event.errors) && event.errors.length === 0));
      if (!this.terminal) this.invalid = true;
      return;
    }
    // System, progress and rate limit notifications carry no tool evidence.
    if (event.type !== 'assistant' && event.type !== 'user') {
      if (event.type === 'turn.failed' || event.type === 'turn.completed' || event.subtype === 'error') {
        this.invalid = true;
      }
      return;
    }
    const content = object(event.message) ? event.message.content : undefined;
    if (typeof content === 'string') return;
    if (!Array.isArray(content)) {
      this.invalid = true;
      return;
    }
    for (const block of content) {
      if (!object(block) || !name(block.type)) {
        this.invalid = true;
        continue;
      }
      if (block.type === 'tool_use') {
        if (event.type !== 'assistant' || !name(block.id) || !name(block.name) || !object(block.input)) {
          this.invalid = true;
          continue;
        }
        let kind: Kind = claudeEdits.has(block.name) ? 'edit' : 'other';
        if (block.name === 'Bash' || block.name === 'PowerShell') {
          if (!name(block.input.command)) this.invalid = true;
          else if (isTestCommand(block.input.command)) kind = 'test';
        }
        this.record(block.id, kind);
      } else if (block.type === 'tool_result') {
        const id = block.tool_use_id;
        const call = name(id) ? this.calls.get(id) : undefined;
        if (event.type !== 'user' || !name(id) || !call
          || (block.is_error !== undefined && typeof block.is_error !== 'boolean')) {
          this.invalid = true;
          continue;
        }
        const interrupted = object(event.tool_use_result) && event.tool_use_result.interrupted === true;
        if (interrupted) this.interrupted = true;
        this.record(id, call.kind, interrupted || block.is_error === true);
      }
    }
  }
}
