---
title: LangChain AgentEvals vs AgentEval for replaying tool calls in CI
description: Compare a reference trajectory with a tool assertion. Replay a public LangGraph checkpoint history with agenteval-core and no model calls.
---

# LangChain AgentEvals vs AgentEval

A refund agent looked up the policy, called a second tool and returned the correct window. Should the extra call fail CI?

- **Exactly these calls, in this order.** [LangChain AgentEvals](https://github.com/langchain-ai/agentevals) (`agentevals` on npm) offers `createTrajectoryMatchEvaluator` with a strict reference trajectory. It also supports unordered, subset and superset matching.
- **Require a lookup, forbid issuing a refund and check the answer.** AgentEval (`agenteval-core` on npm) supports `tool_called` with `args_match`, `tool_not_called` and `text_contains` on the same trace. An extra unrelated tool can pass these checks. Use a trajectory matcher if order matters.

## Replay a public LangGraph checkpoint history

The [LangGraph SDK test fixture](https://github.com/langchain-ai/langgraphjs/blob/622fbe029085de5617c190ab4741455b6886131d/libs/sdk/src/tests/fixtures/lean-history/py-both-full.json) has five snapshots of one invocation. It records a search and two delegated tasks. Check that one task went to the researcher. Only the JSON data is needed.

In an empty directory with Node.js 20+ and curl, run the following.

```sh
npm install --save-dev agenteval-core@0.5.0
curl -fsSL https://raw.githubusercontent.com/langchain-ai/langgraphjs/622fbe029085de5617c190ab4741455b6886131d/libs/sdk/src/tests/fixtures/lean-history/py-both-full.json -o history.json
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateAssertions, langgraphToTrace } from 'agenteval-core';

const checkpoints = JSON.parse(readFileSync('history.json', 'utf8'));
const trace = langgraphToTrace({ checkpoints });
assert.ifError(trace.error);
const [check] = evaluateAssertions(trace, [
  { kind: 'tool_called', name: 'task', args_match: { subagent_type: 'researcher' } },
]);
console.log(trace.toolCalls.map(call => call.name));
assert.ok(check.pass, check.detail);
JS
```

Expect `[ 'search', 'task', 'task' ]` and exit 0. Change `researcher` to `reviewer` and the assertion fails. The history records requests to tools. This check says nothing about whether a delegated task finished. This is a compatibility example using public data. No upstream integration is implied.

For an answer check with a failure report, [replay a saved refund conversation](./langgraph-replay). For a project with a test runner, [use AgentEval in Vitest](./vitest).
