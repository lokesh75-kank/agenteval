import { runSuiteCheck } from './suite.js';
import { assessClaim, type Claim, type TestClaim } from './claims.js';
import { appendFileSync, mkdirSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { type Policy, type Result, type Outcome, scoreCheck } from './checks.js';
import { EventCollector, type Provider } from './events.js';
import { stateDir } from './hook-record.js';
import { execute } from './process.js';
import { fingerprint, protectedDigest, scratch } from './workspace.js';

export type Attempt = {
  provider: Provider | 'verify';
  durationMs: number;
  observations?: ReturnType<EventCollector['summary']>;
  checks: Result[];
  outcome: Outcome;
  claim?: Claim;
};

export interface Task {
  provider: Provider;
  prompt: string;
  details?: boolean;
}

function verdict(checks: Result[]): Outcome {
  const required = checks.filter(c => !c.advisory);
  if (required.some(c => c.outcome === 'failed')) return 'failed';
  if (!required.length || required.some(c => c.outcome !== 'passed')) return 'unverified';
  return 'passed';
}

export async function runAttempt(root: string, policy: Policy, task?: Task, checkClaim = false, explicitClaim?: TestClaim): Promise<Attempt> {
  const started = Date.now();
  const run = randomUUID();
  const checks: Result[] = [];
  let matched: TestClaim | undefined = task ? undefined : explicitClaim ?? {}; // verify receives the explicit tests-pass claim from the caller.
  let observations: Attempt['observations'];
  const finish = (problem?: string): Attempt => {
    if (problem) checks.push({ id: 'attempt', advisory: false, outcome: 'unverified', reason: problem });
    const claim = checkClaim ? assessClaim(matched, policy, checks, !!problem) : undefined;
    let outcome = verdict(checks);
    if (claim?.status === 'contradicted') outcome = 'failed';
    if (outcome === 'passed' && claim?.status === 'unverified') outcome = 'unverified';
    return { provider: task?.provider ?? 'verify', durationMs: Date.now() - started,
      observations, checks, outcome, claim };
  };
  let dir: string | undefined;
  try {
    dir = task ? scratch(root) : root;
    const protectedFiles = protectedDigest(dir, policy.protect);
    if (task) {
      if (policy.prepare) {
        const prepared = await execute(policy.prepare, dir, policy.timeoutMs, run);
        if (prepared.problem === 'interrupted') return finish('interrupted');
        if (prepared.problem || prepared.code !== 0) return finish('preparation-failed');
      }
      const collector = new EventCollector(task.provider, checkClaim ? policy.checks : undefined);
      const argv = task.provider === 'codex'
        ? ['codex', 'exec', '--ephemeral', '--json', '--sandbox', 'workspace-write', '-']
        : ['claude', '-p', '--output-format', 'stream-json', '--verbose', '--no-session-persistence',
          '--permission-mode', 'acceptEdits'];
      let invalid = false;
      const details = task.details && !process.env.CI ? join(stateDir(root), 'managed-details') : undefined;
      if (details) mkdirSync(details, { recursive: true, mode: 0o700 });
      const result = await execute(argv, dir, policy.timeoutMs, run, line => {
        try {
          collector.accept(JSON.parse(line));
          if (details) appendFileSync(join(details, run + '.jsonl'), line + '\n', { mode: 0o600 });
        } catch { invalid = true; }
      }, task.prompt);
      observations = collector.summary();
      matched = collector.finalClaim();
      if (observations.interrupted) return finish('interrupted');
      if (result.problem) return finish(result.problem);
      if (result.code !== 0 || invalid || !observations.completed)
        return finish('incomplete-agent-run');
    }
    if (protectedDigest(dir, policy.protect) !== protectedFiles) return finish('protected-file-changed');
    const finalFiles = fingerprint(dir);
    for (const check of policy.checks) {
      const result = await runSuiteCheck(check, dir, policy.timeoutMs, run);
      checks.push(scoreCheck(check, result));
      if (result.problem === 'interrupted') return finish('interrupted');
      if (fingerprint(dir) !== finalFiles || protectedDigest(dir, policy.protect) !== protectedFiles)
        return finish('files-changed-during-verification');
    }
    return finish();
  } catch {
    return finish('workspace-or-capture-error');
  } finally {
    if (task && dir) rmSync(dir, { recursive: true, force: true });
  }
}
