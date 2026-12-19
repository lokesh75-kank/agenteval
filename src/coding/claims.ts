import type { Policy, Result } from './checks.js';

export type Claim = {
  kind: 'tests-pass' | 'unknown';
  status: 'supported' | 'contradicted' | 'unverified';
  reason: string;
};

// Match a complete final answer only. Avoid quotes, conditionals, negation,
// partial suites and numbers we cannot reconcile with the policy.
export function claimsTestsPass(text: unknown): boolean {
  return typeof text === 'string' && /^(?:all )?tests (?:pass|passed|are passing)[.!]?$/i.test(text.trim());
}

export function assessClaim(matched: boolean, policy: Policy, results: Result[], stale: boolean): Claim {
  if (!matched) return { kind: 'unknown', status: 'unverified', reason: 'no-matching-claim' };
  const unknown = (reason: string): Claim => ({ kind: 'tests-pass', status: 'unverified', reason });
  if (stale) return unknown('incomplete-attempt');
  const suites = policy.checks.filter(c => c.kind !== 'command');
  const evidence = suites.map(s => results.find(r => r.id === s.id));
  if (evidence.some(r => (r?.failed ?? 0) > 0)) {
    return { kind: 'tests-pass', status: 'contradicted', reason: 'failing-tests' };
  }
  if (!suites.some(s => !s.advisory)) return unknown('no-required-test-suite');
  if (evidence.some(r => r?.outcome !== 'passed' || !r.passed || r.omitted)) {
    return unknown('incomplete-test-evidence');
  }
  return { kind: 'tests-pass', status: 'supported', reason: 'configured-tests-passed' };
}
