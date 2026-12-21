// Exercise the copyable project with the just-built CLI and the repo's pinned Vitest.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const project = mkdtempSync(join(tmpdir(), 'vitest-project-'));
const spec = join(project, 'refund.test.mjs');

function check(count, status, expected) {
  const run = spawnSync(process.execPath, ['check-count.mjs', count], {
    cwd: project, encoding: 'utf8', timeout: 30000, env: { ...process.env, CI: 'true' },
  });
  if (run.error) throw run.error;
  const output = run.stdout + run.stderr;
  assert.equal(run.status, status, output);
  assert.match(output, expected);
}

try {
  execFileSync('git', ['init', '-q'], { cwd: project });
  for (const file of ['refund.test.mjs', 'agenteval.coding.yaml', 'check-count.mjs']) {
    copyFileSync(join(root, 'examples/vitest', file), join(project, file));
  }
  writeFileSync(join(project, '.gitignore'), 'node_modules/\n');
  mkdirSync(join(project, 'node_modules/.bin'), { recursive: true });
  symlinkSync(root, join(project, 'node_modules/agenteval-core'));
  symlinkSync(join(root, 'node_modules/vitest'), join(project, 'node_modules/vitest'));
  symlinkSync(join(root, 'dist/cli/index.js'), join(project, 'node_modules/.bin/agenteval'));

  check('1', 0, /^MATCH  reported 1, verified 1$/m);
  check('12', 1, /^MISMATCH  reported 12, verified 1$/m);
  check('1 test passed', 2, /Usage/);

  const original = readFileSync(spec, 'utf8');
  for (const changed of [
    original.replace('window is 30', 'window is 90'),
    original.replace("topic: 'refund'", "topic: 'delivery'"),
  ]) {
    writeFileSync(spec, changed);
    check('1', 1, /suite-failed/);
  }
  writeFileSync(spec, original.replace("test('every", "test.skip('every"));
  check('1', 1, /UNVERIFIED[\s\S]*no-tests/);
  writeFileSync(spec, original);
  check('1', 0, /^MATCH  reported 1, verified 1$/m);
  console.log('Vitest replay, tool arguments, final answer, skipped test and count checks passed.');
} finally {
  rmSync(project, { recursive: true, force: true });
}
