import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { stateDir } from './hook-record.js';
import type { Command } from 'commander';
import { readPolicy } from './checks.js';
import { registerHooks } from './hooks.js';
import { html, summarize, terminal } from './report.js';
import { runAttempt, type Attempt, type Task } from './runner.js';

interface Options {
  config: string;
  runs?: string;
  json?: string;
  html?: string;
}

async function run(opts: Options, task?: Task) {
  const expected = Number(opts.runs ?? 1);
  if (!Number.isSafeInteger(expected) || expected < 1) throw new Error('Expected a positive integer for --runs.');
  if (task?.details && process.env.CI) throw new Error('Detailed capture is unavailable in CI.');
  const policy = readPolicy(opts.config);
  const attempts: Attempt[] = [];
  for (let i = 0; i < expected; i++) {
    const attempt = await runAttempt(process.cwd(), policy, task);
    attempts.push(attempt);
    if (attempt.checks.some(c => c.reason === 'interrupted')) break;
  }
  const report = summarize(attempts, expected);
  console.log(terminal(report));
  if (report.verdict !== 'passed') process.exitCode = 1;
  const summary = JSON.stringify(report, null, 2) + '\n';
  if (opts.json) writeFileSync(opts.json, summary);
  if (!process.env.CI) {
    const directory = join(stateDir(process.cwd()), 'reports');
    try {
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      writeFileSync(join(directory, Date.now() + '-' + randomUUID() + '.json'), summary,
        { mode: 0o600, flag: 'wx' });
    } catch {
      console.error('Could not save local history. Check AGENTEVAL_HOME permissions.');
    }
  }
  if (opts.html) writeFileSync(opts.html, html(report));
}

export function registerCoding(program: Command) {
  registerHooks(program);
  const common = (cmd: Command) => cmd
    .option('-c, --config <path>', 'trusted coding verification YAML', 'agenteval.coding.yaml')
    .option('--json <path>', 'save sanitized coding summary')
    .option('--html <path>', 'save self-contained report');
  common(program.command('verify').description('Run configured checks on the current Git working files'))
    .action((opts: Options) => run(opts));
  common(program.command('code <provider>').description('Run codex or claude in a disposable Git copy and verify changes'))
    .requiredOption('--task <text>', 'coding task for the assistant')
    .option('--details', 'retain private provider events locally for debugging')
    .option('-r, --runs <n>', 'independent attempts (default 1)')
    .action((provider: string, options: Options & { task: string; details?: boolean }) => {
      if (provider !== 'codex' && provider !== 'claude') throw new Error('Expected codex or claude.');
      if (!options.task.trim()) throw new Error('A task is required.');
      return run(options, { provider, prompt: options.task, details: options.details });
    });
}
