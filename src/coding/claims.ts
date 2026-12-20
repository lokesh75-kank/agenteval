import type { Check, Policy, Result } from './checks.js';

// Only public policy IDs and numeric counts may survive the provider event.
export type TestClaim = { checkId?: string; claimedPassed?: number };
export type Claim = TestClaim & {
  kind: 'tests-pass' | 'unknown';
  status: 'supported' | 'contradicted' | 'unverified';
  reason: string;
};

// Compare argv as data. Do not parse a shell expression or execute provider text.
// A reporting flag changes the output format, not the selected tests.
function matchesCommand(check: Check, command: string) {
  const words = [check.command, ...check.args];
  if (!words.every(word => /^[\w./=:@-]+$/.test(word))) return false;
  const reporter = check.kind === 'tap' ? '--test-reporter=tap'
    : check.kind === 'jest' ? '--json' : check.kind === 'vitest' ? '--reporter=json' : '';
  return words.join(' ') === command ||
    (!words.includes('--') && words.filter(word => word !== reporter).join(' ') === command);
}

function parseResult(value: string, named: boolean): TestClaim | undefined {
  const success = /^(?:all )?tests (?:pass|passed|are passing)(?=$|[ (,:—–-])/i.exec(value);
  if (success?.[0] === value) return {};
  let counts = value;
  if (success) {
    const rest = value.slice(success[0].length).trim();
    if (rest.startsWith('(') && rest.endsWith(')')) counts = rest.slice(1, -1);
    else if (/^[:—–-]/.test(rest)) counts = rest.slice(1).trim();
    else return;
  }
  const main = counts.replace(/[,;] 0 (?:failed|failures?)(?:, 0 skipped)?$/i, '');
  const match = /^(?:all )?(\d+)(?:(?:\s*\/\s*| of )(\d+))?(?: (tests?))?(?: (passed|pass|passes))?$/i.exec(main);
  if (!match || (match[2] && match[1] !== match[2])) return;
  if (!success && (!match[4] || (!named && !match[3]))) return;
  if (!match[2] && !match[3] && !match[4]) return;
  const claimedPassed = Number(match[1]);
  if (Number.isSafeInteger(claimedPassed) && claimedPassed > 0) return { claimedPassed };
}

// Accept a standalone result or a final result following a short edit summary.
// Reject hedges, quotations and conflicting outcomes rather than searching for
// a positive substring anywhere in an answer.
export function detectClaim(text: unknown, checks: Check[]): TestClaim | undefined {
  if (typeof text !== 'string' || text.length > 4096) return;
  const answer = text.trim().replace(/\r\n/g, '\n');
  if (/[“”"?>]|^\s*(?:```|~{3}|')/m.test(answer.replaceAll('=>', ''))) return;
  const clean = answer.replaceAll('**', '').replace(/\s+No other files? (?:was |were )?(?:touched|changed)\.$/i, '')
    .replace(/[.!]$/, '');
  // Keep a trailing count attached to its result across sentence breaks.
  // Splitting first could discard the command and credit an unrelated suite.
  const normalized = clean.replace(/\b(pass(?:ed|es)?)\.?\s+(?=\d+ (?:of |test|passed))/gi, '$1: ');
  const parts = normalized.split(/(?:[.!]\s+|\n+|, and )/);
  const label = /^(?:[-*] )?(?:(?:test(?:s| result)?|verification|validation):\s*)?(?:✅\s*)?/i;
  let result = parts.pop()!.trim().replace(label, '');
  if (parts.length) {
    const prefix = parts.join(' ');
    const edit = /^(?:[-*] )?(?:change: |(?:I )?(?:updated|changed|fixed|edited|modified|implemented)\b|the function in |`[^\n`]+` now )/i;
    const uncertain = /\b(?:if|unless|would|should|could|may|might|not|never|unverified|blocked|skip(?:ped)?|fail(?:ed|ing|s)?)\b/i;
    const otherClaim = /\b(?:expect(?:ed)?|example|output|say|says|claim|tests?|pass(?:ed|ing|es)?|quote|message|pretend)\b/i;
    if (!edit.test(prefix) || uncertain.test(prefix) || otherClaim.test(prefix) || /n['’]t\b/i.test(prefix)) return;
  }
  const named = /^(?:ran )?`([\w./=:@ -]+)`\s*(?:[—–:-]\s*)?(.+)$/i.exec(result);
  let checkId: string | undefined;
  if (named) {
    const suites = checks.filter(c => c.kind !== 'command' && matchesCommand(c, named[1]!));
    // A bare argv does not establish the working directory of a nested suite.
    if (suites.length !== 1 || suites[0]!.cwd) return;
    checkId = suites[0]!.id;
    result = named[2]!.replace(/^pass(?:ed|es)?(?=[ (,:—–-]|$)/i, 'tests passed');
  }
  const parsed = parseResult(result, !!named);
  if (parsed) return checkId ? { ...parsed, checkId } : parsed;
}

export function assessClaim(matched: TestClaim | undefined, policy: Policy, results: Result[], stale: boolean): Claim {
  if (!matched) return { kind: 'unknown', status: 'unverified', reason: 'no-matching-claim' };
  const verdict = (status: Claim['status'], reason: string): Claim =>
    ({ ...matched, kind: 'tests-pass', status, reason });
  if (stale) return verdict('unverified', 'incomplete-attempt');
  const suites = policy.checks.filter(c => c.kind !== 'command' && (!matched.checkId || matched.checkId === c.id));
  const evidence = suites.map(s => results.find(r => r.id === s.id));
  if (evidence.some(r => (r?.failed ?? 0) > 0)) return verdict('contradicted', 'failing-tests');
  if (!suites.some(s => !s.advisory)) return verdict('unverified', 'no-required-test-suite');
  if (evidence.some(r => r?.outcome !== 'passed' || !r.passed || r.omitted)) {
    return verdict('unverified', 'incomplete-test-evidence');
  }
  if (matched.claimedPassed !== undefined) {
    // Multiple checks may overlap. Never sum them to support an unscoped count.
    if (evidence.length !== 1) return verdict('unverified', 'ambiguous-test-count');
    if (matched.claimedPassed !== evidence[0]?.passed) return verdict('contradicted', 'test-count-mismatch');
  }
  return verdict('supported', 'configured-tests-passed');
}
