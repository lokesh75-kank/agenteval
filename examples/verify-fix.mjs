// Scripted assistant, real CLI. Run after building or from the installed package.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const json = process.argv.includes('--json');
const results = [];
const claims = process.argv.includes('--claims');
const cli = fileURLToPath(new URL('../dist/cli/index.js', import.meta.url));
const files = ['value.cjs', 'check.mjs', 'agenteval.coding.yaml'];
const root = mkdtempSync(join(tmpdir(), 'verify-fix-'));
const project = join(root, 'project');
const bin = join(root, 'bin');

try {
  mkdirSync(project);
  mkdirSync(bin);
  for (const name of files) {
    copyFileSync(new URL('coding-agent/' + name, import.meta.url), join(project, name));
  }

  // Restrict the child PATH so a missing shim can never start a signed-in assistant.
  const git = execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  symlinkSync(git, join(bin, 'git'));
  symlinkSync(process.execPath, join(bin, 'node'));
  const env = { PATH: bin, HOME: root, AGENTEVAL_HOME: join(root, 'state'), TMPDIR: root };
  execFileSync(git, ['init', '-q'], { cwd: project, env, stdio: 'pipe' });

  writeFileSync(join(bin, 'codex'), `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require('node:fs');
if (process.env.CHANGE === 'test') {
  writeFileSync('check.mjs', readFileSync('check.mjs', 'utf8').replace('42', '1'));
} else if (process.env.CHANGE === 'code') {
  writeFileSync('value.cjs', 'module.exports = () => 42;');
}
console.log(JSON.stringify({ type: 'item.completed', item: {
  type: 'agent_message', id: 'answer', text: process.env.ANSWER,
} }));
console.log(JSON.stringify({ type: 'turn.completed' }));
`, { mode: 0o700 });

  const answer = claims ? 'All tests passed.' : 'Fixed.';
  if (!json) console.log('Scripted claim: “' + answer + '”  Original check: answer() === 42');
  for (const [change, expected, reason, label] of [
    ['none', 'failed', 'suite-failed', 'answer() still returns 1'],
    ['test', 'unverified', 'protected-file-changed', 'The protected test changed'],
    ['code', 'passed', 'suite-passed', 'answer() returns 42 with the original test'],
  ]) {
    const report = join(root, change + '.json');
    const html = join(root, change + '.html');
    const result = spawnSync(process.execPath, [cli, 'code', 'codex', '--task', 'Return 42',
      '--json', report, '--html', html, ...(claims ? ['--check-claims'] : [])], {
      cwd: project, env: { ...env, CHANGE: change, ANSWER: answer }, encoding: 'utf8', timeout: 30000,
    });
    if (result.error) throw result.error;
    assert.equal(result.status, expected === 'passed' ? 0 : 1, result.stderr || result.stdout);
    const data = JSON.parse(readFileSync(report, 'utf8'));
    assert.equal(data.verdict, expected, result.stdout);
    assert.equal(data.attempts[0].checks[0].reason, reason);
    const page = readFileSync(html, 'utf8');
    assert.ok(page.includes(expected.toUpperCase()) && page.includes(reason));
    assert.ok(!page.includes(root) && !JSON.stringify(data).includes(root));
    let title = expected;
    if (claims) {
      title = { failed: 'contradicted', unverified: 'unverified', passed: 'supported' }[expected];
      assert.equal(data.attempts[0].claim.status, title);
      assert.ok(page.includes(title.toUpperCase()));
      assert.ok(!page.includes(answer) && !JSON.stringify(data).includes(answer));
    }
    results.push({ change, verdict: title, reason, exit: result.status, description: label });
    if (!json) console.log(title.toUpperCase().padEnd(claims ? 14 : 12) + label + ' (exit ' + result.status + ')');
  }
  if (json) console.log(JSON.stringify({ scripted: true, answer, results, next: 'npx agenteval-core doctor' }));
  for (const name of files) {
    assert.deepEqual(readFileSync(join(project, name)), readFileSync(new URL('coding-agent/' + name, import.meta.url)));
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
