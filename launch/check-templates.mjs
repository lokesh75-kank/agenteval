// Exercise the actual shell block from both templates on a clean sample project.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { parse } from 'yaml';

const template = name => parse(readFileSync('examples/github-actions/' + name + '.yml', 'utf8'));
const [step] = template('verify-step');
const workflow = template('verify');
assert.deepEqual(workflow.jobs.verify.steps.find(s => s.name === step.name), step);
assert.equal(workflow.permissions.contents, 'read');
const cwd = mkdtempSync(join(tmpdir(), 'template-'));
try {
  execFileSync('git', ['init', '-q'], { cwd });
  symlinkSync(resolve(process.argv[2]), join(cwd, 'node_modules'), 'dir');
  writeFileSync(join(cwd, '.gitignore'), 'node_modules\n');
  writeFileSync(join(cwd, 'agenteval.coding.yaml'),
    'checks: [{id: answer, kind: tap, command: node, args: [--test, --test-reporter=tap, answer.test.js]}]');
  for (const expected of [0, 1]) {
    const dir = mkdtempSync(join(tmpdir(), 'reports-'));
    try {
      const summary = join(dir, 'summary.md');
      writeFileSync(join(cwd, 'answer.test.js'),
        "require('node:test')('answer', () => require('node:assert').equal(0," + expected + "));");
      const run = spawnSync('bash', ['-c', step.run], { cwd, encoding: 'utf8',
        env: { ...process.env, CI: 'true', RUNNER_TEMP: dir, GITHUB_STEP_SUMMARY: summary } });
      assert.equal(run.status, expected, run.stderr + run.stdout);
      const text = readFileSync(summary, 'utf8');
      assert.ok(text.includes(expected ? '0 passed, 1 failed' : '1 passed, 0 failed'), text);
      assert.ok(readFileSync(join(dir, 'checks.html'), 'utf8').includes(expected ? 'FAILED' : 'PASSED'));
      assert.ok(!JSON.parse(readFileSync(join(dir, 'checks.json'), 'utf8')).attempts[0].claim);
      console.log(text.trim());
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
} finally { rmSync(cwd, { recursive: true, force: true }); }
