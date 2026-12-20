import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { stateDir } from './hook-record.js';
import type { Command } from 'commander';
import { cleanRevision } from './workspace.js';
import { badgeDirectory, exportBadge } from './badge.js';
import { readPolicy } from './checks.js';
import { registerHooks } from './hooks.js';
import { html, summarize, terminal } from './report.js';
import { runAttempt, type Attempt, type Task } from './runner.js';

interface Options {
  config: string;
  runs?: string;
  json?: string;
  html?: string;
  claim?: string;
  passed?: string;
  suite?: string;
  checkClaims?: boolean;
  badge?: string;
}

async function run(opts: Options, task?: Task) {
  const expected = Number(opts.runs ?? 1);
  if (!Number.isSafeInteger(expected) || expected < 1) throw new Error('Expected a positive integer for --runs.');
  if (task?.details && process.env.CI) throw new Error('Detailed capture is unavailable in CI.');
  if (opts.claim !== undefined && opts.claim !== 'tests-pass') throw new Error('Expected --claim tests-pass.');
  if (opts.badge !== undefined && (!opts.badge || opts.html || opts.json)) {
    throw new Error('Use --badge with a new directory. It includes its own report.');
  }
  const snapshot = opts.badge ? {
    directory: badgeDirectory(process.cwd(), opts.badge),
    revision: cleanRevision(process.cwd(), opts.config),
  } : undefined;
  const policy = readPolicy(opts.config);
  if ((opts.passed !== undefined || opts.suite !== undefined) && !opts.claim)
    throw new Error('Use --claim tests-pass with --passed or --suite.');
  if (opts.passed !== undefined && (!/^[1-9]\d*$/.test(opts.passed) || !Number.isSafeInteger(Number(opts.passed))))
    throw new Error('Expected a positive integer for --passed.');
  if (opts.suite !== undefined && !policy.checks.some(c => c.id === opts.suite && c.kind !== 'command' && !c.advisory))
    throw new Error('Expected a required test suite ID for --suite.');
  const explicitClaim = { checkId: opts.suite, claimedPassed: opts.passed ? Number(opts.passed) : undefined };
  const checkClaim = opts.claim === 'tests-pass' || !!snapshot || opts.checkClaims;
  const attempts: Attempt[] = [];
  for (let i = 0; i < expected; i++) {
    const attempt = await runAttempt(process.cwd(), policy, task, checkClaim, explicitClaim);
    attempts.push(attempt);
    if (attempt.checks.some(c => c.reason === 'interrupted')) break;
  }
  const report = summarize(attempts, expected);
  if (snapshot) {
    if (cleanRevision(process.cwd(), opts.config) !== snapshot.revision) {
      throw new Error('Revision changed during verification. Discard stale results and rerun.');
    }
    exportBadge(snapshot.directory, report, snapshot.revision);
  }
  if (opts.json !== '-') console.log(terminal(report));
  if (snapshot) console.log('Review badge.svg and index.html before sharing. Tested revision ' + snapshot.revision);
  if (report.verdict !== 'passed') process.exitCode = 1;
  const summary = JSON.stringify(report, null, 2) + '\n';
  if (opts.json === '-') process.stdout.write(summary);
  else if (opts.json) writeFileSync(opts.json, summary);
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
    .option('--json <path>', 'save sanitized coding summary, or use - for stdout')
    .option('--html <path>', 'save self-contained report');
  common(program.command('verify').description('Run configured checks on the current Git working files'))
    .option('--badge <directory>', 'export a revision badge and HTML report, requiring tests-pass evidence')
    .option('--claim <kind>', 'require evidence for tests-pass')
    .option('--passed <number>', 'compare an explicit passed count with fresh results')
    .option('--suite <id>', 'scope an explicit claim to one required suite')
    .action((opts: Options) => run(opts));
  common(program.command('code <provider>').description('Run codex or claude in a disposable Git copy and verify changes'))
    .requiredOption('--task <text>', 'coding task for the assistant')
    .option('--check-claims', 'require a final tests-pass claim and independent test evidence')
    .option('--details', 'retain private provider events locally for debugging')
    .option('-r, --runs <n>', 'independent attempts (default 1)')
    .action((provider: string, options: Options & { task: string; details?: boolean }) => {
      if (provider !== 'codex' && provider !== 'claude') throw new Error('Expected codex or claude.');
      if (!options.task.trim()) throw new Error('A task is required.');
      return run(options, { provider, prompt: options.task, details: options.details });
    });
}
