import { expect, it } from 'vitest';
import { type Check, scoreCheck } from './checks.js';

import { detectClaim } from './claims.js';

it('does not infer a working directory from a bare command', () => {
  const check: Check = { id: 'api', kind: 'tap', command: 'node', args: ['--test'], advisory: false };
  const claim = '`node --test` passed';
  expect(detectClaim(claim, [check])).toEqual({ checkId: 'api' });
  expect(detectClaim(claim, [{ ...check, cwd: 'api' }])).toBeUndefined();
});

const counts = { numTotalTests: 1, numPassedTests: 1, numFailedTests: 0, success: true };
const score = (kind: Check['kind'], fields: object, code = 0) =>
  scoreCheck({ kind, id: 'unit', command: 'unused', args: [], advisory: false },
    { code, stdout: JSON.stringify({ ...counts, ...fields }) });

it('requires complete pytest reports and a successful runner', () => {
  expect(score('pytest', {}).outcome).toBe('unverified');
  expect(score('pytest', { complete: false }).outcome).toBe('unverified');
  expect(score('pytest', { complete: true }, 2).outcome).toBe('unverified');
  expect(score('pytest', { complete: true }, 1).outcome).toBe('failed');
  expect(score('pytest', { complete: true }).passed).toBe(1);
});

it('rejects interrupted, inconsistent or malformed Jest reports', () => {
  for (const data of [{ wasInterrupted: true }, { snapshot: { failure: true } }, { numFailedTestSuites: 1 },
    { numTodoTests: 1 }, { numPassedTests: '1' }, { numFailedTests: -1 }, { numTotalTests: 1.5 }]) {
    expect(score('jest', data).outcome).toBe('unverified');
  }
  expect(score('jest', { numTotalTests: 3, numTodoTests: 1, numPendingTests: 1 }).omitted).toBe(2);
  expect(score('jest', { success: false, numFailedTestSuites: 1, numFailedTests: 1, numPassedTests: 0 }, 1))
    .toMatchObject({ outcome: 'failed', failed: 1 });
});
