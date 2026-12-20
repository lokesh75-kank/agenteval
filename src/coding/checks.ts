// Only the project owner's explicit coding policy can select verification commands.
// Provider events are evidence, never instructions to execute.
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export type Check = {
  id: string;
  command: string;
  args: string[];
  cwd?: string;
  kind: 'vitest' | 'tap' | 'jest' | 'pytest' | 'command';
  advisory: boolean;
};

export type Policy = {
  checks: Check[];
  timeoutMs: number;
  protect: string[];
  prepare?: string[];
};

export type Outcome = 'passed' | 'failed' | 'unverified';
export interface Result {
  id: string;
  advisory: boolean;
  outcome: Outcome;
  reason: string;
  passed?: number;
  failed?: number;
  omitted?: number;
}

function strings(v: unknown): v is string[] {
  return Array.isArray(v) && v.every(s => typeof s === 'string' && !s.includes('\0'));
}

export function readPolicy(file: string): Policy {
  let data: Record<string, unknown>;
  try {
    data = parse(readFileSync(file, 'utf8'), { logLevel: 'error' });
  } catch {
    throw new Error('Cannot read coding policy. Check the --config path and YAML syntax.');
  }
  if (!data || !Array.isArray(data.checks) || !data.checks.length ||
      Object.keys(data).some(k => !['checks', 'timeoutMs', 'prepare', 'protect'].includes(k))) {
    throw new Error('Expected a coding policy with a nonempty checks list.');
  }
  const ids = new Set<string>();
  const checks = data.checks.map((entry, i): Check => {
    if (!entry || typeof entry !== 'object' ||
        Object.keys(entry).some(k => !['id', 'command', 'args', 'cwd', 'advisory', 'kind'].includes(k)) ||
        typeof entry.id !== 'string' || !/^[a-zA-Z0-9_-]{1,48}$/.test(entry.id) || ids.has(entry.id) ||
        typeof entry.command !== 'string' || !entry.command.trim() || entry.command.includes('\0') ||
        (entry.args !== undefined && !strings(entry.args)) ||
        (entry.advisory !== undefined && typeof entry.advisory !== 'boolean') ||
        (entry.cwd !== undefined && (typeof entry.cwd !== 'string' ||
          entry.cwd.split('/').some((p: string) => !/^[a-zA-Z0-9_@-][\w.@-]*$/.test(p)))) ||
        !['tap', 'vitest', 'jest', 'pytest', 'command'].includes(entry.kind)) {
      throw new Error(`Invalid or duplicate coding check at position ${i + 1}.`);
    }
    ids.add(entry.id);
    return { id: entry.id, advisory: entry.advisory ?? false, kind: entry.kind,
      command: entry.command, cwd: entry.cwd, args: entry.args ?? [] };
  });
  if (checks.every(c => c.advisory)) throw new Error('Configure at least one required check.');
  const { timeoutMs = 300000, protect = [], prepare } = data;
  if (typeof timeoutMs !== 'number' || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647)
    throw new Error('Invalid timeoutMs.');
  if (!strings(protect) || protect.some(p => !p || p.startsWith('/') || p.includes('\\') ||
    p.includes(':') || p.split('/').some(s => !s || s === '.' || s === '..'))) {
    throw new Error('protect must contain relative file names.');
  }
  if (prepare !== undefined && (!strings(prepare) || !prepare[0]?.trim())) throw new Error('Invalid prepare command.');
  return { checks, timeoutMs, protect, prepare };
}

export interface ProcessResult {
  code: number | null;
  stdout: string;
  problem?: 'timeout' | 'unavailable' | 'interrupted' | 'output-limit';
}

function counts(kind: Check['kind'], output: string) {
  if (kind === 'vitest' || kind === 'jest' || kind === 'pytest') {
    try {
      const r = JSON.parse(output);
      if (kind === 'pytest' && r.complete !== true) return;
      const pending = [r.numPendingTests, r.numTodoTests].filter(n => n !== undefined);
      const numbers = [r.numTotalTests, r.numPassedTests, r.numFailedTests, ...pending];
      if (typeof r.success !== 'boolean' || numbers.some(n => !Number.isSafeInteger(n) || n < 0)) return;
      // Vitest can include todo in pending. Jest reports them separately.
      const skipped = kind === 'jest' ? pending.reduce((sum, n) => sum + n, 0) : Math.max(0, ...pending);
      if (r.numPassedTests + r.numFailedTests + skipped > r.numTotalTests) return;
      if (kind === 'jest' && (r.wasInterrupted || (r.success && (r.numFailedTestSuites || r.snapshot?.failure)))) return;
      return { total: r.numTotalTests, passed: r.numPassedTests, failed: r.numFailedTests, ok: r.success };
    } catch { return; }
  }
  // Node's TAP totals exclude skipped/todo tests from the pass count.
  const number = (key: string, optional = false) => {
    const hits = [...output.matchAll(new RegExp('^# ' + key + ' (\\d+)\\r?$', 'gm'))];
    if (optional && !hits.length) return 0;
    return hits.length === 1 ? Number(hits[0]![1]) : NaN;
  };
  const passed = number('pass'), failed = number('fail'), total = number('tests');
  const cancelled = number('cancelled');
  const omitted = cancelled + number('skipped', true) + number('todo', true);
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(omitted) || passed + failed + omitted > total) return;
  return { total, passed, failed, ok: cancelled === 0 };
}

export function scoreCheck(check: Check, result: ProcessResult): Result {
  const base = { id: check.id, advisory: check.advisory };
  const { code, problem, stdout } = result;
  if (problem || code === null) return { ...base, outcome: 'unverified', reason: problem ?? 'interrupted' };
  if (check.kind === 'command') {
    return code === 0 ? { ...base, outcome: 'passed', reason: 'command-succeeded' }
      : { ...base, outcome: 'failed', reason: 'command-failed' };
  }
  const metrics = counts(check.kind, stdout);
  if (!metrics || ![metrics.passed, metrics.failed].every(n => Number.isSafeInteger(n) && n >= 0))
    return { ...base, outcome: 'unverified', reason: 'invalid-test-report' };
  const { passed, failed } = metrics;
  const omitted = metrics.total - passed - failed;
  const totals = { ...base, passed, failed, ...(omitted ? { omitted } : {}) };
  if (check.kind === 'pytest' && (code === 2 || code === 3 || code === 4))
    return { ...totals, outcome: 'unverified', reason: 'incomplete-test-run' };
  if (!passed && !failed) return { ...totals, outcome: 'unverified', reason: 'no-tests' };
  if (failed || code !== 0 || !metrics.ok)
    return { ...totals, outcome: 'failed', reason: 'suite-failed' };
  return { ...totals, outcome: 'passed', reason: 'suite-passed' };
}
