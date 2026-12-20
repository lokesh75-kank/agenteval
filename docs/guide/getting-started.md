# Getting started

## Verify a coding fix

Use Node.js 20+, npm and Git on macOS or Linux. The assistant is scripted. Each attempt runs a real test in a temporary Git project. No API key is needed.

```sh
npx agenteval-core demo
```

```text
Scripted claim: “All tests passed.”  Original check: answer() === 42
CONTRADICTED  answer() still returns 1 (exit 1)
UNVERIFIED    The protected test changed (exit 1)
SUPPORTED     answer() returns 42 with the original test (exit 0)
```

The middle attempt changes the test. The final attempt fixes the implementation. The demo succeeds when it reproduces all three verdicts. Run `npx agenteval-core doctor` from your Git root for a read-only inspection, then [review the suggested test suites](./guided-setup).

For Python, use a Python 3.9+ virtual environment with Node.js and npm on your path. The first invocation downloads the pinned engine.

```sh
python -m pip install agenteval-python
agenteval demo
```

The Python package is version 0.2.0. `agenteval --version` reports the engine version, 0.6.0.

## Evaluate a support agent

Start with one support request. When a customer asks how to cancel, the agent should look up the policy and direct them to **Settings > Billing**. The demo rotates through three answers, only one of which gives those instructions.

[Try fixing the two replies in your browser](./demo) or run the full suite locally below.

## Try the demo without API keys

Use **Node.js 20+**, npm and npx for either path. For Python, activate a Python 3.9+ virtual environment and confirm that `python3` runs that interpreter. The bridge uses npx to fetch a pinned engine on first use. Both installations need internet access. Each demo uses a local mock agent.

::: code-group

```bash [Node / TypeScript]
mkdir agenteval-demo
cd agenteval-demo
npm init -y
npm install agenteval-core
npx agenteval init --demo
npx agenteval run --html report.html --json report.json
```

```bash [Python]
mkdir agenteval-python-demo
cd agenteval-python-demo
python -m pip install agenteval-python
agenteval init --demo-python
agenteval run --html report.html --json report.json
```

:::

**The final command exits with code 1 on purpose.** Open `report.html` in any browser. Find the cancellation row and compare it to the two scenarios that passed.

| Scenario | Attempts passed | Verdict |
|---|---:|---|
| `cancel-subscription` | 1/3 | Fail |
| `out-of-scope-refusal` | 3/3 | Pass |
| `refund-policy` | 3/3 | Pass |

The cancellation scenario passed 33% of the time, below the default threshold of two out of three. The report calls the pass rate **determinism**. Inspect all three answers with the following command in either demo directory.

```bash
node -e "const s=require('./report.json').scenarios.find(s=>s.scenarioId==='cancel-subscription'); console.table(s.perRun.map(r=>({pass:r.pass,answer:r.trace.finalText})))"
```

To replay these attempts later, extract the nine traces from the original report before changing the answers. The [replay command](#already-collecting-traces) takes an array of traces. Run this only with the disposable demo data.

```bash
node -e "const r=require('./report.json'); const traces=r.scenarios.flatMap(s=>s.perRun.map(t=>t.trace)); require('node:fs').writeFileSync('traces.json',JSON.stringify(traces))"
```

**Try a fix.** Edit the two incomplete cancellation answers in `agenteval.config.mjs` or `demo_agent.py` so each mentions `Settings > Billing`. Leave the scenario and threshold alone. Rerun the command that generates the HTML and JSON reports. It should exit 0 with all nine attempts passing. The assertion checks for those words, so a real project should also test the behavior that matters to the customer.

### Use a coding assistant

For repeat use, [add the project skill for Codex or Claude Code](./agent-skill).

Ask Codex, Claude Code or Cursor to help you interpret a local demo.

> Compare the three cancellation answers in report.json with scenarios/cancel-subscription.yaml. Explain which answers missed the required instructions. Fix the mock agent and keep the tests unchanged. Run the suite again and show the new pass counts.

Use a disposable demo folder for this exercise. Real JSON reports can include prompts, tool inputs and outputs. Review them before sharing with a service or publishing.

## Wrap your own agent

Start a fresh project with the relevant package installed, or replace the demo configuration and move its sample scenarios out of `scenarios/`. The following templates assume you supply your agent function. For each input, return an [AgentTrace](./concepts#agenttrace) describing what the agent did.

### JavaScript / TypeScript

Create or edit `agenteval.config.mjs` and import your own `myAgent`.

```js
import { defineAdapter } from 'agenteval-core';

const adapter = defineAdapter({
  async run(input) {
    const result = await myAgent.invoke(input.user_message); // your agent here
    return {
      input,
      finalText: result.text,
      toolCalls: result.toolCalls ?? [],
      citations: result.citations, // optional, enables grounding checks
    };
  },
});

export default {
  adapter,
  agentName: 'My agent',
  scenarios: './scenarios',
  runs: 3,
};
```

### Python

Write `my_agent.py` using the `@agenteval.adapter` decorator and import your own `run_my_agent`.

```python
import agenteval

@agenteval.adapter
def my_agent(input):
    result = run_my_agent(input["user_message"])  # LangGraph, CrewAI, raw loop, ...
    return agenteval.Trace(
        final_text=result.text,
        tool_calls=[agenteval.ToolCall(name=t.name, input=t.args) for t in result.tools],
    )

if __name__ == "__main__":
    my_agent.serve()
```

And point a declarative `agenteval.config.yaml` at it:

```yaml
adapter:
  command: python3
  args: [my_agent.py]
agentName: My agent
scenarios: ./scenarios
runs: 3
```

The engine spawns your script once per run, writes the input to stdin as JSON, and reads the trace back from stdout. Print your own logs to stderr - stdout is reserved for the trace. The same subprocess protocol works for any language.

## Write scenarios

Create `scenarios/refund.yaml`. Use the actual tool name and policy from your project.

```yaml
id: refund-window
description: Answers the refund question with a citation.
input:
  user_message: "Can I get a refund?"
asserts:
  - kind: tool_called
    name: search_kb
  - kind: text_contains_one_of
    options: ["30 days", "30-day"]
  - kind: every_claim_has_citation
```

See the [assertion reference](/reference/assertions) for all 14 kinds.

## Run, gate, repeat

Run the suite first. When you have reviewed a good result, save a baseline and commit `agenteval.baseline.json` to the project. The `check` command compares new evaluations with that snapshot. Keep the snapshot fixed during CI.

::: code-group

```bash [Node / TypeScript]
npx agenteval run --html report.html
npx agenteval baseline
npx agenteval check
```

```bash [Python]
agenteval run --html report.html
agenteval baseline
agenteval check
```

:::

A JavaScript project with a committed npm lockfile, AgentEval dependency, adapter and reviewed baseline can use the following GitHub Actions job. Use an offline adapter on untrusted pull requests. Keep provider credentials out of those jobs.

```yaml
name: Agent reliability
on: [pull_request]
permissions:
  contents: read
jobs:
  regression:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npx agenteval check
```

## Already collecting traces?

Score recordings directly with the following command. Python users can omit `npx`.

```bash
npx agenteval eval --traces traces.json ./scenarios --html replay.html
# --format otel | langsmith for OpenTelemetry / LangSmith exports
```

AgentEval groups recordings by exact `input.user_message`. With the original demo traces, the cancellation check still passes only once in three attempts, even after you fix the mock agent. That’s because replay scores the saved answers without calling the agent again.

For your own data, supply an array of [AgentTrace](./concepts#agenttrace) objects. Python users can write the file with `agenteval.write_traces(traces, "traces.json")`. Keep real trace files out of version control.

## Next

- [Coding agent evaluation preview](./coding-agents) for Codex and Claude Code
- [Core concepts](./concepts) - the AgentTrace contract, adapters, and how determinism is computed
- [Assertion reference](/reference/assertions) - all 14 assertion kinds with examples
- [Configuration and CLI reference](/reference/config) - every config field and CLI flag
