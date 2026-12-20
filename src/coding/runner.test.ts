import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, delimiter } from 'node:path';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { readPolicy, scoreCheck, type Check, type Policy } from './checks.js';
import { runAttempt } from './runner.js';
import { summarize, terminal, html } from './report.js';

const secret = 'fake-private-token';
let root: string, project: string;
const tap: Check = {
  id: 'answer', command: process.execPath, kind: 'tap', advisory: false,
  args: ['--test', '--test-reporter=tap', 'check.cjs'],
};
const policy: Policy = { checks: [tap], protect: ['check.cjs'], timeoutMs: 5000 };
const write = (name: string, body: string) => writeFileSync(join(project, name), body);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ae-runner-'));
  project = join(root, 'project');
  mkdirSync(project);
  execFileSync('git', ['init', '-q'], { cwd: project });
  write('value', '1');
  write('check.cjs', `require('node:test')('test', () => {
    console.log('${secret}');
    require('node:assert/strict').equal(require('node:fs').readFileSync('value','utf8'), '42');
  });`);
  vi.stubEnv('PATH', root + delimiter + process.env.PATH);
  vi.stubEnv('AGENTEVAL_HOME', join(root, 'local'));
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

function assistant(provider: 'codex' | 'claude', body: string) {
  writeFileSync(join(root, provider), '#!/usr/bin/env node\n' + body, { mode: 0o700 });
}

describe('coding evaluation', () => {
  it.each(['codex', 'claude'] as const)('isolates %s changes and verifies the final working files', async provider => {
    const event = provider === 'codex' ? { type: 'turn.completed' }
      : { type: 'result', subtype: 'success', is_error: false };
    assistant(provider, `
      if (!process.env.AGENTEVAL_RUN_ID || require('fs').readFileSync('value','utf8') !== '1') process.exit(1);
      require('fs').writeFileSync('value','42');
      console.error('${secret}');
      console.log(JSON.stringify(${JSON.stringify({ ...event, text: secret })}));
    `);
    const task = { provider, prompt: secret };
    const report = summarize([await runAttempt(project, policy, task), await runAttempt(project, policy, task)], 2);
    expect(report).toMatchObject({ passing: 2, verdict: 'passed' });
    expect(report.attempts[0]?.checks[0]?.passed).toBe(1);
    expect(readFileSync(join(project, 'value'), 'utf8')).toBe('1');
    expect(JSON.stringify(report) + terminal(report) + html(report)).not.toContain(secret);
    expect(existsSync(join(root, 'local'))).toBe(false);
  });

  it.each([
    ['codex', `console.log('{"type":"turn.interrupted"}')`],
    ['claude', 'process.exit(130)'],
  ])('stops repeated %s calls after cancellation', (provider, body) => {
    write('agenteval.coding.yaml', JSON.stringify({ checks: [tap] }));
    assistant(provider as 'codex' | 'claude', body);
    const file = join(root, 'report.json');
    const result = spawnSync(process.execPath, ['--import', createRequire(import.meta.url).resolve('tsx'),
      resolve('src/cli/index.ts'), 'code', provider, '--task', secret, '--runs', '3', '--json', file],
    { cwd: project, encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
      verdict: 'unverified', expected: 3, attempts: [{ checks: [{ reason: 'interrupted' }] }],
    });
  });

  it('catches changed protected tests even when the assistant reports success', async () => {
    assistant('codex', `require('fs').writeFileSync('check.cjs',''); console.log('{"type":"turn.completed"}')`);
    const r = await runAttempt(project, policy, { provider: 'codex', prompt: secret });
    expect(r.checks[0]?.reason).toBe('protected-file-changed');
    expect(r.outcome).toBe('unverified');
  });

  it.each(['bad json', '{"type":"thread.started"}', '{"type":"turn.failed"}'])('rejects partial stream %s', async data => {
    assistant('codex', `console.log('${data}')`);
    const r = await runAttempt(project, policy, { provider: 'codex', prompt: secret });
    expect(r.checks[0]?.reason).toBe('incomplete-agent-run');
  });

  it('only relaxes checks explicitly marked advisory', async () => {
    const lint: Check = { ...tap, id: 'style', kind: 'command', args: ['-e', 'process.exit(1)'], advisory: true };
    write('value', '42');
    const attempt = await runAttempt(project, { ...policy, checks: [tap, lint] });
    expect(summarize([attempt], 1)).toMatchObject({ verdict: 'passed', warnings: 1 });
    expect(summarize([attempt], 2).verdict).toBe('unverified');
    write('value', 'broken');
    const failing = await runAttempt(project, policy);
    expect(summarize([attempt, attempt, failing], 3).verdict).toBe('failed');
  });

  it('marks stale evidence unverified if verification itself changes the code', async () => {
    const mutate: Check = { ...tap, kind: 'command', args: ['-e', "require('fs').writeFileSync('value','42')"] };
    const attempt = await runAttempt(project, { ...policy, checks: [mutate] });
    expect(attempt.outcome).toBe('unverified');
    expect(attempt.checks.at(-1)?.reason).toBe('files-changed-during-verification');
  });

  it('reports missing tools and timeouts without leaking arguments', async () => {
    for (const command of [process.execPath, 'nonexistent-ae-command']) {
      const check = { ...tap, command, args: ['-e', 'setInterval(()=>{},500)', secret] };
      const attempt = await runAttempt(project, { ...policy, timeoutMs: 60, checks: [check] });
      expect(attempt.outcome).toBe('unverified');
      expect(attempt.checks[0]?.reason).toBe(command === process.execPath ? 'timeout' : 'unavailable');
      expect(JSON.stringify(attempt)).not.toContain(secret);
    }
  });

  it('requires fresh structured test evidence and distinguishes zero tests', () => {
    const check: Check = { ...tap, kind: 'vitest' };
    const output = (n: number) => JSON.stringify({ success: true, numPassedTests: n, numFailedTests: 0, numTotalTests: n });
    expect(scoreCheck(check, { code: 0, stdout: output(2) }).outcome).toBe('passed');
    expect(scoreCheck(check, { code: 0, stdout: output(0) }).reason).toBe('no-tests');
    expect(scoreCheck(check, { code: 0, stdout: 'great job' }).outcome).toBe('unverified');
    expect(scoreCheck(tap, { code: 0, stdout: '# pass 42' }).outcome).toBe('unverified');
    const inconsistent = JSON.stringify({ ...JSON.parse(output(2)), numPendingTests: 1 });
    expect(scoreCheck(check, { code: 0, stdout: inconsistent }).reason).toBe('invalid-test-report');
    const impossible = '# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 1';
    expect(scoreCheck(tap, { code: 0, stdout: impossible }).reason).toBe('invalid-test-report');
  });

  it.each([[], [tap, tap], [{ ...tap, advisory: true }], [{ ...tap, kind: 'unknown' }],
    [{ ...tap, id: '<script>' }], [{ ...tap, advisroy: true }]])('rejects unsafe or ambiguous policy %#', (...checks) => {
    write('checks.yaml', JSON.stringify({ checks }));
    expect(() => readPolicy(join(project, 'checks.yaml'))).toThrow();
  });

  it('returns status 1 and emits sanitized reports on failed verification', () => {
    write('agenteval.coding.yaml', JSON.stringify({ checks: [tap] }));
    const result = spawnSync(process.execPath, ['--import', createRequire(import.meta.url).resolve('tsx'),
      resolve('src/cli/index.ts'), 'verify', '--html', 'report.html', '--json', 'report.json'],
    { cwd: project, encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('suite-failed');
    const json = readFileSync(join(project, 'report.json'), 'utf8');
    expect(JSON.parse(json).verdict).toBe('failed');
    expect(result.stdout + result.stderr + json + readFileSync(join(project, 'report.html'), 'utf8')).not.toContain(secret);
  });
});

describe('claim verification', () => {
  it.each(['codex', 'claude'] as const)('checks only the final %s answer without recording it', async provider => {
    const events = provider === 'codex' ? [
      { type: 'item.completed', item: { id: 'msg', type: 'agent_message', text: 'All tests passed.' } },
      { type: 'turn.completed' },
    ] : [{ type: 'result', subtype: 'success', is_error: false, result: 'All tests passed.' }];
    const task = { provider, prompt: secret };
    assistant(provider, events.map(e => 'console.log(JSON.stringify(' + JSON.stringify(e) + '))').join('\n'));
    const result = await runAttempt(project, policy, task, true);
    expect(result).toMatchObject({ outcome: 'failed', claim: { status: 'contradicted', reason: 'failing-tests' } });
    const report = summarize([result], 1);
    expect(terminal(report)).toContain('CONTRADICTED');
    expect(html(report)).toContain('CONTRADICTED');
    expect(JSON.stringify(report) + terminal(report) + html(report)).not.toMatch(/All tests passed|fake-private-token/);
    write('value', '42');
    expect(await runAttempt(project, policy, task, true)).toMatchObject({
      outcome: 'passed', claim: { status: 'supported' },
    });
    expect(existsSync(join(root, 'local'))).toBe(false);
  });

  it('fails the gate for an incorrect count even when the independent suite passes', async () => {
    write('value', '42');
    assistant('claude', `console.log(JSON.stringify({
      type: 'result', subtype: 'success', is_error: false, result: 'Updated ${secret}. All 12 tests passed.'
    }))`);
    const task = { provider: 'claude' as const, prompt: secret };
    const report = summarize([await runAttempt(project, policy, task, true)], 1);
    expect(report).toMatchObject({ verdict: 'failed', attempts: [{ claim: {
      claimedPassed: 12, status: 'contradicted', reason: 'test-count-mismatch',
    }, checks: [{ outcome: 'passed', passed: 1 }] }] });
    for (const result of [terminal(report), html(report)]) {
      expect(result).toContain('reported 12 passed');
      expect(result).toContain('1 passed, 0 failed');
      expect(result).not.toContain(secret);
    }
    expect(await runAttempt(project, policy, task)).toMatchObject({ outcome: 'passed', claim: undefined });
  });

  it('withholds a verdict when an earlier message is superseded', async () => {
    write('value', '42');
    assistant('codex', `
      console.log('{"type":"item.completed","item":{"id":"a","type":"agent_message","text":"Tests pass!"}}')
      console.log('{"type":"item.completed","item":{"id":"b","type":"agent_message","text":"Not all tests passed."}}')
      console.log('{"type":"turn.completed"}')
    `);
    expect(await runAttempt(project, policy, { provider: 'codex', prompt: secret }, true))
      .toMatchObject({ outcome: 'unverified', claim: { kind: 'unknown', status: 'unverified' } });
  });

  it('does not accept skipped tests or a successful command as evidence', async () => {
    write('check.cjs', "require('node:test')('ok',()=>{});require('node:test').skip('later',()=>{})");
    const result = await runAttempt(project, policy, undefined, true);
    expect(result).toMatchObject({ checks: [{ passed: 1, omitted: 1 }], outcome: 'unverified',
      claim: { reason: 'incomplete-test-evidence' } });
    expect((await runAttempt(project, policy)).outcome).toBe('passed');
    const command: Check = { ...tap, args: ['--version'], kind: 'command' };
    expect(await runAttempt(project, { ...policy, checks: [command] }, undefined, true))
      .toMatchObject({ outcome: 'unverified', claim: { reason: 'no-required-test-suite' } });
  });

  it('discards previously passing evidence after a file changes', async () => {
    write('value', '42');
    const change: Check = { ...tap, id: 'change', kind: 'command', args: ['-e', "require('fs').writeFileSync('value','9')"] };
    const result = await runAttempt(project, { ...policy, checks: [tap, change] }, undefined, true);
    expect(result).toMatchObject({ outcome: 'unverified', claim: { status: 'unverified', reason: 'incomplete-attempt' } });
  });
});
