import { replayAdapter, replayRunCount, runScenario } from 'agenteval-core';
import { expect, test } from 'vitest';

const input = { user_message: 'Can I get a refund?' };
const traces = [
  'Request a refund within 30 days.',
  'The refund window is 30 days.',
  'You have 30 days to request a refund.',
].map(finalText => ({
  input,
  finalText,
  toolCalls: [{ name: 'lookup_policy', input: { topic: 'refund' } }],
}));

test('every refund answer uses the policy and gives the right window', async () => {
  expect(traces.length).toBeGreaterThan(0);
  expect(replayRunCount(traces, input.user_message)).toBe(traces.length);
  const result = await runScenario(replayAdapter(traces), {
    id: 'refund',
    input,
    asserts: [
      { kind: 'tool_called', name: 'lookup_policy', args_match: { topic: 'refund' } },
      { kind: 'text_contains', pattern: '\\b30 days\\b' },
    ],
  }, { runs: traces.length, passThreshold: 1 });

  for (const [index, run] of result.perRun.entries()) {
    const failures = run.assertions.filter(check => !check.pass).map(check => check.assertion.kind);
    expect.soft(run.pass, 'Trace ' + (index + 1) + ' failed ' + failures.join(', ')).toBe(true);
  }
});
