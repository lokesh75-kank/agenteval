import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

let root: string, project: string, output: string;
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Example', '-c',
  'user.email=test@example.org', '-c', 'commit.gpgSign=false', ...args], { cwd: project, env, encoding: 'utf8' });
const write = (name: string, value: string) => writeFileSync(join(project, name), value);
const verify = (...args: string[]) => spawnSync(process.execPath, ['--import', createRequire(import.meta.url).resolve('tsx'),
  resolve('src/cli/index.ts'), 'verify', '--badge', output, ...args], {
  cwd: project, encoding: 'utf8', env: { ...env, CI: 'true' },
});
const commit = () => { git('add', '.'); git('commit', '-qm', 'fixture'); };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ae-badge-'));
  project = join(root, 'project');
  output = join(root, 'snapshot');
  mkdirSync(project);
  git('init', '-q');
  write('check.cjs', "require('node:test')('private',()=>{})");
  write('agenteval.coding.yaml', 'checks: [{id: unit, kind: tap, command: node, args: [--test, --test-reporter=tap, check.cjs]}]');
  commit();
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('exports a revision-specific report with counts and never overwrites it', () => {
  const revision = git('rev-parse', 'HEAD').trim();
  const result = verify();
  expect(result.status, result.stderr).toBe(0);
  const svg = readFileSync(join(output, 'badge.svg'), 'utf8');
  const html = readFileSync(join(output, 'index.html'), 'utf8');
  expect(svg).toContain('passed · ' + revision.slice(0, 8));
  expect(html).toContain(revision);
  expect(html).toContain('1 passed, 0 failed');
  expect(html).toContain('unit');
  expect(html).toMatch(/\d{4}-\d\d-\d\dT/);
  expect(html + svg).not.toMatch(/private|check\.cjs/);
  expect(verify().status).toBe(1);
  expect(readFileSync(join(output, 'badge.svg'), 'utf8')).toBe(svg);
});

it('rejects uncommitted inputs and policies outside the tested project', () => {
  const other = join(root, 'other.yaml');
  writeFileSync(other, 'checks: []');
  expect(verify('--config', other).stderr).toContain('committed policy');
  write('untracked', 'change');
  expect(verify().stderr).toContain('clean Git root');
  expect(existsSync(output)).toBe(false);
});

it('withholds a passing badge for command-only evidence', () => {
  write('agenteval.coding.yaml', 'checks: [{id: lint, kind: command, command: node, args: [--version]}]');
  commit();
  expect(verify().status).toBe(1);
  expect(readFileSync(join(output, 'badge.svg'), 'utf8')).toContain('unverified');
});

it('refuses a stale snapshot when a check changes the revision without changing the files', () => {
  write('agenteval.coding.yaml', JSON.stringify({ checks: [{
    id: 'change', kind: 'command', command: 'git', args: ['-c', 'user.name=Example',
      '-c', 'user.email=test@example.org', '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-qm', 'new'],
  }] }));
  commit();
  expect(verify().stderr).toContain('Revision changed');
  expect(existsSync(output)).toBe(false);
});
