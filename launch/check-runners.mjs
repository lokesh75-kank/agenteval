// Requires a directory with Jest + Vitest installed, and python3 with pytest.
// node launch/check-runners.mjs /path/to/runners/node_modules [installed-package-dir]
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const modules = resolve(process.argv[2]);
const cli = resolve(process.argv[3] ?? '.', 'dist/cli/index.js');
const tmp = mkdtempSync(join(tmpdir(), 'verify-runners-'));
const cwd = join(tmp, 'project');
const write = (name, text) => writeFileSync(join(cwd, name), text);
function invoke(args, expected = 0) {
  const r = spawnSync(process.execPath, [cli, ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, CI: 'true' }, timeout: 60000,
  });
  if (r.error) throw r.error;
  assert.equal(r.status, expected, r.stderr || r.stdout);
  return r.stdout;
}

const py = 'def test_refund():\n    assert 42 == 42\n';
const tests = {
  vitest: ['refund.test.mjs', "import { test, expect } from 'vitest'; test('refund', () => expect(42).toBe(42));"],
  jest: ['refund.test.js', "test('refund', () => expect(42).toBe(42));"],
  node: ['refund.test.js', "require('node:test')('refund', () => require('node:assert').equal(42, 42));"],
  pytest: ['test_refund.py', py],
};

try {
  mkdirSync(cwd);
  execFileSync('git', ['init', '-q'], { cwd });
  write('.gitignore', 'node_modules\n');
  const demo = JSON.parse(invoke(['demo', '--json']));
  assert.deepEqual(demo.results.map(r => r.verdict), ['contradicted', 'unverified', 'supported']);
  for (const [runner, [name, code]] of Object.entries(tests)) {
    const dir = join(cwd, runner);
    mkdirSync(dir);
    if (runner === 'pytest') write('pytest/pytest.ini', '[pytest]\n');
    else {
      write(runner + '/package.json', JSON.stringify({ scripts: { test: runner === 'node' ? 'node --test' : runner } }));
      if (runner !== 'node') symlinkSync(modules, join(dir, 'node_modules'), 'dir');
    }
    write(runner + '/' + name, code);
  }
  const plan = JSON.parse(invoke(['doctor', '--json'])).setup;
  assert.equal(plan.selected.length, 4);
  assert.equal(JSON.parse(invoke(['setup', '--json'])).approval, plan.approval);
  invoke(['setup', '--approve', plan.approval, '--json']);
  invoke(['setup', '--approve', plan.approval], 1);
  const verify = (exit, ...args) => JSON.parse(invoke(['verify', '--json', '-', '--claim', 'tests-pass', ...args], exit)).attempts[0];
  const good = verify(0, '--html', join(tmp, 'report.html'));
  assert.equal(good.claim.status, 'supported');
  assert.ok(readFileSync(join(tmp, 'report.html'), 'utf8').includes('SUPPORTED'));
  assert.equal(good.checks.length, 4);
  for (const check of good.checks) assert.equal(check.passed, 1, check.id);
  assert.equal(verify(1, '--passed', '4').claim.reason, 'ambiguous-test-count');
  assert.equal(verify(1, '--passed', '12', '--suite', 'jest-jest').claim.reason, 'test-count-mismatch');
  console.log('Four passing runners, scoped mismatch and ambiguous total verified.');

  // A single broken backend must block the run even with a supported frontend claim.
  write('pytest/test_refund.py', py.replace('42', '0'));
  const mixed = verify(1, '--passed', '1', '--suite', 'vitest-vitest');
  assert.equal(mixed.claim.status, 'supported');
  assert.deepEqual(mixed.checks.filter(c => c.failed).map(c => c.id), ['pytest-pytest']);
  write('pytest/test_refund.py', py);
  assert.equal(verify(0, '--passed', '1', '--suite', 'pytest-pytest').claim.status, 'supported');

  // No project changes during each check. Failure fixtures are swapped between invocations.
  for (const [runner, [name, code]] of Object.entries(tests)) {
    write(runner + '/' + name, code.replace('42', '0'));
  }
  const bad = verify(1);
  assert.equal(bad.claim.status, 'contradicted');
  for (const check of bad.checks) assert.equal(check.failed, 1, JSON.stringify(check));
  console.log('All four failures counted independently.');

  // Real omissions must not be credited as passes.
  for (const [runner, [name, code]] of Object.entries(tests)) {
    const suite = plan.suites.find(s => s.runner === runner).check;
    write('agenteval.coding.yaml', JSON.stringify({ checks: [suite] }));
    const skip = runner === 'pytest' ? 'import pytest\n@pytest.mark.skip\ndef test_later(): pass'
      : runner === 'node' ? "require('node:test').skip('later', () => {});"
      : "test.skip('later', () => {});";
    write(runner + '/' + name, code + '\n' + skip + '\n');
    const partial = verify(1, '--passed', '1');
    assert.equal(partial.checks[0].omitted, 1, runner);
    assert.equal(partial.claim.status, 'unverified', runner);
    write(runner + '/' + name, code);
    assert.equal(verify(0, '--passed', '1').claim.status, 'supported', runner);
    const human = invoke(['verify', '--claim', 'tests-pass', '--passed', '12'], 1);
    assert.ok(human.includes('test-count-mismatch') && human.includes('1 passed, 0 failed'), human);
  }
  console.log('All four runners reject incomplete evidence and incorrect counts.');

  // Check teardown errors, XPASS and empty collection in isolation.
  write('agenteval.coding.yaml', JSON.stringify({ checks: [plan.suites.find(s => s.runner === 'pytest').check] }));
  write('pytest/test_refund.py', 'import pytest\n@pytest.fixture(autouse=True)\ndef cleanup():\n    yield\n    assert False\n' + py.replace('42', '0'));
  assert.equal(verify(1).checks[0].failed, 1);
  write('pytest/test_refund.py', 'import pytest\n@pytest.mark.xfail\n' + py);
  assert.equal(verify(1).checks[0].omitted, 1);
  write('pytest/test_refund.py', '');
  assert.equal(verify(1).checks[0].reason, 'no-tests');
  write('pytest/test_refund.py', py);
  assert.equal(verify(0, '--passed', '1').claim.status, 'supported');
  console.log('pytest teardown, XPASS, empty and corrected suite verified.');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
