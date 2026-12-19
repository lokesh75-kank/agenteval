// Project-local hooks for Codex and Claude Code. Setup never changes trust.
import { randomUUID } from 'node:crypto';
import {
  lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import type { Command } from 'commander';
import { captureNext, clearHooks, latestHook, object, observe, stateDir, type Client } from './hook-record.js';

function clientName(name: string): Client {
  if (name === 'codex' || name === 'claude') return name;
  throw new Error('Expected codex or claude.');
}

function quote(value: string) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

function prepareConfig(project: string, client: Client, install: boolean, cli: string) {
  const path = join(project, client === 'codex' ? '.codex/hooks.json' : '.claude/settings.local.json');
  const dir = dirname(path);
  const file = lstatSync(path, { throwIfNoEntry: false });
  if ((file && !file.isFile()) || lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error('Refusing to update a linked or non-file hook configuration.');
  }
  let config: unknown;
  try {
    config = file ? JSON.parse(readFileSync(path, 'utf8')) : {};
  } catch {
    // JSON.parse may include secrets from the settings file in its exception.
    throw new Error('Cannot read project hook settings. Check file access and JSON syntax.');
  }
  if (!object(config) || (config.hooks !== undefined && !object(config.hooks))) {
    throw new Error('Invalid project hook configuration.');
  }
  const hooks = config.hooks ?? {};
  const events = ['UserPromptSubmit', 'PostToolUse', 'Stop', 'Interrupt'];
  if (client === 'claude') events.push('PostToolUseFailure', 'StopFailure');
  const marker = ' --agenteval-managed-' + client;
  const command = [quote(process.execPath), quote(cli), 'hook', client, '--project', quote(project)].join(' ') + marker;
  const original = JSON.stringify(config);
  for (const event of events) {
    const existing = hooks[event] === undefined ? [] : hooks[event];
    if (!Array.isArray(existing)) throw new Error('Expected a list of hook groups for ' + event);
    const keep = existing.flatMap(group => {
      if (!object(group) || !Array.isArray(group.hooks)) throw new Error('Invalid ' + event + ' hook group.');
      const handlers = group.hooks.filter(h => !(object(h) && h.type === 'command' &&
        typeof h.command === 'string' && h.command.includes(' hook ' + client + ' --project ') &&
        h.command.endsWith(marker)));
      if (handlers.length === group.hooks.length) return [group];
      return handlers.length ? [{ ...group, hooks: handlers }] : [];
    });
    if (install) keep.push({ hooks: [{ type: 'command', command, timeout: 3 }] });
    if (keep.length) hooks[event] = keep;
    else if (existing.length) delete hooks[event];
  }
  if (install) config.hooks = hooks;
  if (JSON.stringify(config) === original) return () => {};
  return () => {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = path + '.' + randomUUID();
    writeFileSync(tmp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: file?.mode ?? 0o600 });
    renameSync(tmp, path);
  };
}

export function configureHooks(project: string, target: string, install: boolean, cli: string) {
  const clients: Client[] = target === 'both' ? ['codex', 'claude'] : [clientName(target)];
  // Validate both configs before writing either.
  const apply = clients.map(client => prepareConfig(realpathSync(project), client, install, cli));
  for (const write of apply) write();
}

async function receive(name: string, project: string) {
  // Malformed, oversized or unwritable hook data must not veto an assistant action.
  try {
    let body = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) {
      body += chunk;
      if (body.length > 8_388_608) {
        console.log('{}');
        return;
      }
    }
    const summary = observe(project, clientName(name), JSON.parse(body));
    if (summary && (summary.testCommands || summary.editCalls)) {
      console.log(JSON.stringify({ systemMessage: 'AgentEval ' + summary.verdict + ': ' + summary.reason }));
      return;
    }
  } catch {
    // Do not echo provider payloads or exception details.
  }
  console.log('{}');
}

export function registerHooks(program: Command) {
  const hooks = program.command('hooks').description('Manage project-local coding assistant hooks');
  for (const action of ['install', 'remove']) {
    hooks.command(action + ' <client>')
      .description(action + ' project hooks for codex, claude or both')
      .action((client: string) => {
        configureHooks(process.cwd(), client, action === 'install', realpathSync(process.argv[1]!));
        console.log(action === 'install'
          ? 'Hooks installed. Review trust in Codex /hooks or Claude Code workspace settings, then restart.'
          : 'AgentEval hooks removed. Restart the assistant to reload settings.');
      });
  }
  hooks.command('capture-next <client>')
    .description('Save detailed input and output for one local turn beginning within ten minutes')
    .action((client: string) => {
      captureNext(process.cwd(), clientName(client));
      console.log('Next turn may contain sensitive content. Private capture directory: ' + stateDir(process.cwd()));
    });
  hooks.command('clear').description('Delete project summaries, hook and CLI details, and capture requests')
    .action(() => clearHooks(process.cwd()));

  program.command('hook <client>', { hidden: true })
    .option('--project <path>', 'installed project root', process.cwd())
    .option('--agenteval-managed-codex').option('--agenteval-managed-claude')
    .action((client: string, opts: { project: string }) => receive(client, opts.project));

  program.command('status').description('Show the latest interactive turn in this project')
    .option('--json', 'print the local summary as JSON')
    .action((opts: { json?: boolean }) => {
      const latest = latestHook(process.cwd());
      if (opts.json) console.log(JSON.stringify(latest ?? null));
      else if (!latest) console.log('No hook data. Check project hook installation and trust.');
      else console.log([
        'AgentEval · ' + latest.client + ' · ' + latest.verdict + ' (advisory)',
        latest.reason,
        'Test commands: ' + latest.testCommands + ' · Edit calls: ' + latest.editCalls,
        'Verify the final files independently.',
      ].join('\n'));
    });
}
