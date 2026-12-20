# Replay LangGraph traces in CI

The answer says “30 days.” Did the agent look up the refund policy, or did it guess? Check both the answer and the tool arguments from a saved run. Replay makes no model calls.

## Run the fixture

Use an empty directory and Node.js 20 or later. Both commands use the same scenario. The second recording omits the lookup.

```sh
npm install --save-dev agenteval-core
d=node_modules/agenteval-core/examples/evaluation/langgraph
npx agenteval eval "$d/check.yaml" --config "$d/ci.yaml" --format langgraph --traces "$d/recordings.json" --json replay.json --html replay.html
npx agenteval eval "$d/check.yaml" --config "$d/ci.yaml" --format langgraph --traces "$d/no-lookup.json" --html missing.html
```

The first run exits 0. The second exits 1 with `tool_called: lookup_policy` even though the final answer is identical. Open `missing.html` to inspect the failure.

[Test a public checkpoint history](./langchain-agentevals#replay-a-public-langgraph-checkpoint-history) or [run the refund check in Vitest](./vitest).

## Record your graph

Save one entry per invocation. Include the original user message. A stream of updates that begins after the user input can omit it. For a graph with a `messages` state, a minimal recording looks like this.

```json
[
  {
    "messages": [
      { "role": "user", "content": "Can I get a refund?" },
      { "role": "assistant", "content": "", "tool_calls": [
        { "name": "lookup_policy", "args": { "topic": "refund" }, "id": "call_1" }
      ] },
      { "role": "tool", "tool_call_id": "call_1", "name": "lookup_policy", "content": "30 days" },
      { "role": "assistant", "content": "You have 30 days." }
    ]
  }
]
```

The adapter also reads [LangGraph node updates](https://docs.langchain.com/oss/javascript/langgraph/streaming) and checkpoint histories. Group each invocation separately. AgentEval matches `input.user_message` exactly and scores every matching recording. Missing recordings fail.

```yaml
id: refund
input:
  user_message: Can I get a refund?
asserts:
  - kind: tool_called
    name: lookup_policy
    args_match: { topic: refund }
  - kind: text_contains
    pattern: '\b30 days\b'
```

The example sets `passThreshold: 1` in `ci.yaml` so every recorded attempt must pass. In CI run the first command with your own trace path. Keep reports private when they contain customer data. A recorded tool call proves the invocation was requested. To check its result, inspect the tool output too.

[Fixture and policy](https://github.com/lokesh75-kank/agenteval/tree/main/examples/evaluation/langgraph) · [CLI options](../reference/config)
