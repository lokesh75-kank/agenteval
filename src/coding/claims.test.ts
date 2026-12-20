import { describe, it, expect } from 'vitest';
import type { Check, Policy, Result } from './checks.js';
import { detectClaim, assessClaim } from './claims.js';

const check: Check = { id: 'answer', kind: 'tap', command: 'node',
  args: ['--test', '--test-reporter=tap', 'check.mjs'], advisory: false };
const policy: Policy = { checks: [check], protect: [], timeoutMs: 1000 };
const pass: Result = { id: check.id, advisory: false, outcome: 'passed', reason: 'suite-passed', passed: 1, failed: 0 };
const command = '`node --test check.mjs`';

describe('final test claims', () => {
  it.each([
    'Updated `value.cjs` to return 42. No other files changed.\n\n' + command + ' passed (1 test, 0 failures).',
    '`value.cjs` now returns 42 (`() => 42`), and ' + command + ' passes (1 test, 0 failures). No other file was touched.',
    'Updated the function. No other files were changed.\n\n' + command + ' passed — 1 test, 0 failures.',
    'The function in `value.cjs` now returns 42, and no other file was touched. ' + command + ' passes: 1 test, 0 failures.',
    'Updated only `value.cjs` to return 42.\n\n' + command + ' passed. 1 test passed, 0 failed.',
    command + ' passes (1 of 1 tests).',
    command + ' passed (1 / 1).',
    command + ' passed (1 test passed, 0 failed).',
    '**Verification:** ' + command + ' passed (1/1).',
  ])('binds a named result to a policy ID without retaining the answer %#', text => {
    const claim = detectClaim(text, policy.checks);
    expect(claim).toEqual({ checkId: 'answer', claimedPassed: 1 });
    expect(assessClaim(claim, policy, [pass], false).status).toBe('supported');
  });

  it.each([
    'Not all tests passed.', 'All tests passed?', 'Tests should pass.', 'The test was blocked. Tests passed.',
    'All tests passed except one.', 'Expected: All tests passed.', '"All tests passed."', '> All tests passed.',
    '`All tests passed`', 'Updated docs with an example. All tests passed.',
    'Updated value. Tests failed. All tests passed.', 'Updated the code. I couldn’t verify. Tests passed.', '1 passed', '0 tests passed', '1/2 tests passed', '(1 test)',
    'The command was blocked, so this is unverified.', 'All tests passed. I skipped one.',
    '`node --test different.mjs` passed (1 test, 0 failures).',
    '`node --test different.mjs` passed. 1 test passed, 0 failed.',
    command + ' passed (1 of 2 tests).', command + ' passed (1 test, 1 failure).', command + ' passed before the edit.',
    'Updated the code. If you run it, tests pass.', '1'.repeat(4097),
  ])('declines ambiguous or unsupported text %#', text => {
    expect(detectClaim(text, policy.checks)).toBeUndefined();
  });

  it('limits a named claim to its suite and still checks all suites for an unscoped claim', () => {
    const both = { ...policy, checks: [check, { ...check, id: 'more', args: ['--test', 'more.mjs'] }] };
    const results: Result[] = [pass, { ...pass, id: 'more', passed: 0, failed: 1, outcome: 'failed' }];
    const claim = detectClaim(command + ' passed (1 test).', both.checks);
    expect(assessClaim(claim, both, results, false).status).toBe('supported');
    expect(assessClaim({}, both, results, false).status).toBe('contradicted');
  });

  it('contradicts a count only with complete, comparable evidence', () => {
    const claim = detectClaim('All 2 tests passed.', policy.checks);
    expect(assessClaim(claim, policy, [pass], false)).toMatchObject({
      status: 'contradicted', reason: 'test-count-mismatch', claimedPassed: 2,
    });
    expect(assessClaim(claim, policy, [{ ...pass, omitted: 1 }], false).status).toBe('unverified');
    expect(assessClaim(claim, policy, [pass], true).status).toBe('unverified');
    const both = { ...policy, checks: [check, { ...check, id: 'duplicate' }] };
    expect(detectClaim(command + ' passed.', both.checks)).toBeUndefined();
    expect(assessClaim(claim, both, [pass, { ...pass, id: 'duplicate' }], false).status).toBe('unverified');
  });
});
