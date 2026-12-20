import type { Attempt } from './runner.js';
import type { Result } from './checks.js';

// Deliberately separate from SuiteReport: no provider payloads or policy arguments.
export function summarize(attempts: Attempt[], expected: number) {
  const passing = attempts.filter(a => a.outcome === 'passed').length;
  const verdict: Result['outcome'] = attempts.some(a => a.outcome === 'failed') ? 'failed'
    : expected > 0 && attempts.length === expected && passing === expected ? 'passed' : 'unverified';
  const warnings = attempts.flatMap(a => a.checks).filter(c => c.advisory && c.outcome !== 'passed').length;
  return { generatedAt: new Date().toISOString(), verdict, expected, passing, warnings, attempts };
}
export type Report = ReturnType<typeof summarize>;

function checkText(c: Result) {
  const counts = c.passed === undefined ? '' : ' · ' + c.passed + ' passed, ' + c.failed + ' failed'
    + (c.omitted ? ', ' + c.omitted + ' omitted' : '');
  const detail = c.reason === 'protected-file-changed'
    ? ' · A protected file changed. Review the diff and retry with the original checks.'
    : '';
  return c.id + ' · ' + (c.advisory ? 'advisory' : 'required') + ' · ' + c.reason + counts + detail;
}

function count(n: number, label: string) {
  return n + ' ' + label + (n === 1 ? '' : 's');
}

function observed(a: Attempt) {
  const o = a.observations;
  return o ? 'Observed ' + [count(o.testCommands, 'test command'), count(o.edits, 'edit call'),
    count(o.toolFailures, 'failed tool call')].join(', ') : 'Independent verification';
}

function claimText(claim: NonNullable<Attempt['claim']>) {
  const scope = claim.checkId ? ' · ' + claim.checkId : '';
  const total = claim.claimedPassed ? ' · reported ' + claim.claimedPassed + ' passed' : '';
  return 'Claim · ' + claim.kind + scope + total + ' · ' + claim.status.toUpperCase() + ' · ' + claim.reason;
}

const next = {
  passed: 'All required checks passed.',
  failed: 'Fix failed checks and verify the final files again.',
  unverified: 'Check the missing evidence and rerun verification.',
};

function guidance(report: Report) {
  if (report.attempts.length === 1 && report.expected === 1) {
    const attempt = report.attempts[0]!;
    if (attempt.checks.every(c => c.advisory || c.outcome === 'passed')) {
      if (attempt.claim?.reason === 'test-count-mismatch')
        return 'The reported count differs from the independent run. Compare the selected tests.';
      if (attempt.claim?.reason === 'no-matching-claim')
        return 'No explicit matching test result in the final answer. Review the independent checks.';
    }
  }
  return next[report.verdict];
}

export function terminal(report: Report) {
  return [
    'AgentEval · ' + report.verdict.toUpperCase() + ' · ' + report.passing + '/' +
      count(report.expected, 'attempt') + ' passed · ' + count(report.warnings, 'warning'),
    ...report.attempts.flatMap((a, i) => [
      '#' + (i + 1) + ' ' + a.provider + ' · ' + a.durationMs + ' ms · ' + observed(a),
      ...(a.claim ? ['  ' + claimText(a.claim)] : []),
      ...a.checks.map(c => '  ' + c.outcome.toUpperCase() + ' · ' + checkText(c)),
    ]),
    guidance(report),
  ].join('\n');
}

export function html(report: Report, revision?: string) {
  const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const badge = (value: Result['outcome']) => '<strong class="' + value + '">' + value.toUpperCase() + '</strong>';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>AgentEval · Coding verification</title><style>
body{font:16px/1.6 system-ui;color:#152a38;margin:0;background:#f3f6f8}
main{max-width:840px;margin:auto;padding:4vw} header{color:#486071;letter-spacing:.06em;font-size:14px}
h1{font-size:clamp(24px,4vw,40px);letter-spacing:-.03em;line-height:1.15;margin:.5em 0}
section{background:white;border:1px solid #d8e1e6;border-radius:12px;padding:20px;margin:18px 0}
h2{font-size:19px;margin:0} .row{border-top:1px solid #e9eef0;padding:.65em 0;overflow-wrap:anywhere}
strong{font:700 13px ui-monospace,monospace;padding:4px 7px;border-radius:4px;margin-right:6px;display:inline-block}
.passed{color:#075d4c;background:#dbf7ed}.failed{color:#902634;background:#ffe5e9}
.unverified{color:#714709;background:#fff0cb} small{color:#506574}
</style></head><body><main><header>AGENTEVAL / CODING VERIFICATION</header>
${revision ? '<p>Tested revision <code>' + escape(revision) + '</code> · This snapshot is stale for any other revision.</p>' : ''}
<h1>${report.passing} of ${count(report.expected, 'attempt')} passed</h1>
${badge(report.verdict)} ${guidance(report)}<p><small>${report.generatedAt} · ${count(report.warnings, 'advisory warning')}</small></p>
${report.attempts.map((a,i) => `<section><h2>#${i+1} · ${escape(a.provider)} · ${a.durationMs} ms ${badge(a.outcome)}</h2>
<p>${escape(observed(a))}</p>
${a.claim ? '<p>' + escape(claimText(a.claim)) + '</p>' : ''}
${a.checks.map(c => '<div class="row">' + badge(c.outcome) + escape(checkText(c)) + '</div>').join('')}</section>`).join('')}
<small>Tool observations describe the assistant’s actions. Verification covers the configured checks on the final files.</small>
</main></body></html>\n`;
}
