// For an explicit count supplied to CI. Never run a command from an assistant's answer.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const count = process.argv[2];
if (process.argv.length !== 3 || !/^[1-9]\d*$/.test(count) || !Number.isSafeInteger(Number(count))) {
  console.error('Usage: node check-count.mjs <positive passed count>');
  process.exit(2);
}

const dir = mkdtempSync(join(tmpdir(), 'vitest-count-'));
try {
  const file = join(dir, 'result.json');
  const run = spawnSync('node_modules/.bin/agenteval', ['verify', '--json', file],
    { stdio: 'inherit' });
  if (run.error) throw run.error;
  if (run.status !== 0) {
    process.exitCode = 1;
  } else {
    const report = JSON.parse(readFileSync(file, 'utf8'));
    const [attempt] = report.attempts;
    const [suite] = attempt.checks;
    if (report.attempts.length !== 1 || attempt.checks.length !== 1 || suite.id !== 'refund' ||
        suite.outcome !== 'passed' || suite.advisory || !suite.passed || suite.omitted) {
      throw new Error('Expected one complete refund suite.');
    }
    const match = suite.passed === Number(count);
    console.log((match ? 'MATCH' : 'MISMATCH') + '  reported ' + count + ', verified ' + suite.passed);
    if (!match) process.exitCode = 1;
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
