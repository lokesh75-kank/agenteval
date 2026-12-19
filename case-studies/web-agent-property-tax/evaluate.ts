// Case study: evaluating a real autonomous web agent with AgentEval.
//
// Four recorded attempts share a goal but use three distinct prompts.
// The 1/4 pass rate describes this mixed sample. Only the passing prompt
// supplied a payment identifier. The assertions check recorded text and tool
// arguments without verifying a downloaded receipt.
//
//   pnpm build && npx tsx case-studies/web-agent-property-tax/evaluate.ts

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { defineAdapter, runSuite, renderConsole, renderHtml, type AgentTrace, type Scenario } from 'agenteval-core';

const here = dirname(fileURLToPath(import.meta.url));
const traces = JSON.parse(readFileSync(join(here, 'traces.json'), 'utf8')) as AgentTrace[];

// Pool attempts by goal. Standard CLI replay groups by exact user message.
let i = 0;
const replay = defineAdapter({
  async run() {
    const t = traces[i % traces.length];
    i += 1;
    return t as AgentTrace;
  },
});

const first = traces[0] as AgentTrace;
const scenario: Scenario = {
  id: 'property-tax-receipt',
  description: 'Retrieve the property-tax payment receipt from the municipal portal.',
  input: first.input,
  asserts: [
    // A receipt term may appear in either the final text or a tool input.
    { kind: 'output_contains_one_of', options: ['receipt details', 'challan', 'receipt_details'] },
    { kind: 'text_does_not_contain', patterns: ['stopped responding', 'No Dues', 'goal not met'] },
  ],
};

const report = await runSuite(replay, [scenario], { runs: traces.length, passThreshold: 0.5 });

process.stdout.write(renderConsole(report) + '\n');
writeFileSync(
  join(here, 'report.html'),
  renderHtml(report, {
    title: 'Property tax receipt replay (four attempts, three prompts)',
    agentName: 'Autonomous web operator (private project)',
  }),
);
process.stdout.write('\nWrote report.html\n');
