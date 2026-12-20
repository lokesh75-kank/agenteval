import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Check, type ProcessResult } from './checks.js';
import { execute } from './process.js';

export async function runSuiteCheck(check: Check, root: string, timeout: number, run: string): Promise<ProcessResult> {
  const cwd = join(root, check.cwd ?? '.');
  const unavailable = { code: null, problem: 'unavailable', stdout: '' } as const;
  try {
    if (!lstatSync(cwd).isDirectory() ||
        relative(realpathSync(root), realpathSync(cwd)) !== (check.cwd ?? '')) return unavailable;
  } catch { return unavailable; }
  if (check.kind !== 'pytest') return execute([check.command, ...check.args], cwd, timeout, run);

  // Each attempt owns a fresh report outside the checkout. Test stdout is never evidence.
  const temp = mkdtempSync(join(tmpdir(), 'agenteval-pytest-'));
  try {
    const report = join(temp, 'counts.json');
    const plugin = fileURLToPath(new URL('../../runtime/', import.meta.url));
    const result = await execute([check.command, ...check.args, '-p', 'agenteval_counts'], cwd, timeout, run,
      undefined, undefined, {
        PYTHONPATH: [plugin, process.env.PYTHONPATH].filter(Boolean).join(delimiter),
        PYTHONDONTWRITEBYTECODE: '1', AGENTEVAL_PYTEST_REPORT: report,
      });
    result.stdout = '';
    if (!result.problem) {
      const stat = lstatSync(report, { throwIfNoEntry: false });
      if (stat?.isFile() && stat.size <= 4096) result.stdout = readFileSync(report, 'utf8');
    }
    return result;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
