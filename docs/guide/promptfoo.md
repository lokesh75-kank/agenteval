---
title: Promptfoo vs AgentEval for repeated agent tests and saved traces
description: Choose a CI check for repeated prompts, recorded tool calls or citation quotes. Run an offline AgentEval example and inspect its HTML report.
---

# Promptfoo vs AgentEval

Suppose an assistant gives the correct cancellation steps twice and sends the user to the wrong menu once. Start with the part of the system you control.

| What you have | Where to start |
| --- | --- |
| A Promptfoo config comparing prompts or providers | Use [`promptfoo eval --repeat 3`](https://www.promptfoo.dev/docs/usage/command-line/) and inspect each result. |
| Saved text outputs in a Promptfoo test matrix | The [echo provider](https://www.promptfoo.dev/docs/providers/echo/) returns each input as the output for assertions without an API call. |
| Instrumented spans and a budget for tool latency | Use [Promptfoo trace assertions](https://www.promptfoo.dev/docs/guides/trace-based-agent-evals/) for span counts and duration. |
| A Node adapter returning a final answer and tool calls | Run an AgentEval scenario three times and set `passThreshold: 1`. |
| A set of recorded LangGraph runs | [Replay the recordings](./langgraph-replay) once each and inspect the failed arguments and answers. |

## Find a single bad answer in three attempts

Use Node.js 20+ in an empty directory. This fixture rotates through three scripted outputs. It needs no model account.

```sh
npm install --save-dev agenteval-core@0.5.0
d=node_modules/agenteval-core/examples/evaluation/openai
npx agenteval run "$d/check.yaml" --config "$d/sample.mjs" --html attempts.html
```

Expect exit 1. Open `attempts.html` and inspect run 2. It fails `text_contains` because the answer omits `Settings > Billing`. Replace `sample.mjs` with `fixed.mjs` for a passing run. The score measures how often the checks passed. Different answers can all satisfy the same check.

If the question is whether a quote actually occurs in a source, save the original text with the quoted span. The [citation example](./claude-citations) rejects missing evidence and produces separate HTML reports for real and fabricated quotes. A matching quote alone cannot establish that the conclusion is correct.

[Run the same checks in Vitest](./vitest) · [Wrap a live adapter](./openai-agents) · [Compare trajectory checks](./langchain-agentevals)
