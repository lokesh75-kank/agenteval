# AgentEval - guide for AI coding agents

## Working on AgentEval

When changing this repository, start with the behavior a developer should be able to verify. Check whether the existing CLI, API or documentation already covers the case. Keep the change focused and preserve unrelated work.

- Reproduce a bug before fixing it. For evaluation changes, run a failing example and a corrected control against the same check. Confirm the intended assertion or verdict explains the difference.
- Preserve test coverage, thresholds and baselines. If the requested behavior changes a rule, explain the change and test both outcomes under the new rule.
- Distinguish scripted examples, saved traces and fresh agent runs. Report the suite, counts, skipped or missing evidence and limits of the result. A successful demo can include an intentionally failed check.
- Review commands and configuration before execution. Use synthetic inputs for public examples. Keep credentials, raw traces and private reports out of commits.
- Follow the [contribution guide](https://github.com/lokesh75-kank/agenteval/blob/main/CONTRIBUTING.md) for relevant checks. Report what ran, what passed and what remains unverified.

## Using AgentEval in another project

Choose a path based on the project language and the evidence available.

## Verify coding changes

Check the installed version first. Use `agenteval doctor --json` for read-only inspection. For v0.6.0, [preview the selected suites](https://lokesh75-kank.github.io/agenteval/guide/guided-setup.html) with `agenteval setup --json`. Show the policy and warnings to the user. A preview digest identifies a proposal and never substitutes for user approval. Only save an explicitly approved selection. Run trusted checks separately with `agenteval verify --json -`. On v0.5.0 use `verify --json <file>` with an existing reviewed policy. Report missing evidence, omitted tests and counts per suite. Keep project files and session data local.

## What this library does

AgentEval checks tool calls, answers and citations. Repeat a scenario or replay recorded attempts to see which checks failed. Use the JSON output for per-run data and HTML for review.

## Choose the integration path

- **User's agent is JS/TS:** follow "Canonical integration" below.
- **User's agent is Python:** `pip install agenteval-python` (needs Node >= 20 on PATH), wrap the agent with the `@agenteval.adapter` decorator, and use a declarative `agenteval.config.yaml` - see "Python integration" below. Do NOT write JavaScript for a Python project.
- **User's agent is another language, or you only have recorded traces:** use the subprocess adapter (`adapter: { command, args }` in YAML config; AgentInput JSON on stdin -> AgentTrace JSON on stdout), or score traces directly with `agenteval eval --traces <file> ./scenarios` (`--format traces|otel|langsmith|langgraph`).

## Runnable examples

- [Verify a coding fix offline](https://lokesh75-kank.github.io/agenteval/guide/verify-fix.html) — Run a failing test, detect a changed test and verify the fix.
- [Replay LangGraph traces in CI](https://lokesh75-kank.github.io/agenteval/guide/langgraph-replay.html) — Check the tool arguments and final answer without calling a model.
- [Test OpenAI Agents SDK responses](https://lokesh75-kank.github.io/agenteval/guide/openai-agents.html) — Run one scenario three times and find the failed attempt.
- [Check Claude citations](https://lokesh75-kank.github.io/agenteval/guide/claude-citations.html) — Compare cited text with the original documents and reject missing evidence.

Each example under `node_modules/agenteval-core/examples/evaluation/` has a matching scenario. Use the full `input` in the returned trace. For quotes, supply both `citations[].quote` and `citations[].source` (original text). Require complete pairs in your adapter when a quote is mandatory. The assertion alone permits no quoted citations.

## Canonical integration (do this)

1. **Install:** `npm install agenteval-core`

2. **Create `agenteval.config.mjs`** that default-exports an `adapter` wrapping the user's agent. The adapter's `run(input)` must return an `AgentTrace`:

```js
import { defineAdapter } from 'agenteval-core';

const adapter = defineAdapter({
  async run(input) {
    // Call the user's real agent with input.user_message.
    const result = await theUsersAgent(input.user_message);
    return {
      input,
      finalText: result.text,            // required: the agent's final answer
      toolCalls: result.toolCalls ?? [], // required: [{ name, input }]
      citations: result.citations,       // optional: [{ ref, source, quote }] - enables grounding checks
    };
  },
});

export default { adapter, scenarios: './scenarios', runs: 3 };
```

3. **Write scenarios** as YAML in `./scenarios/` (one Scenario per file). Minimal shape:

```yaml
id: unique-id
input:
  user_message: "the test input"
asserts:
  - kind: text_contains_one_of
    options: ["expected phrase"]
```

4. **Run:** `npx agenteval run` (scorecard), `npx agenteval run --html report.html` (audit report), `npx agenteval check` (CI gate vs a saved baseline).

## Python integration (agenteval-python)

1. **Install:** `pip install agenteval-python` (the CLI shells out to the pinned npm engine via npx; Node >= 20 required).
2. **Wrap the agent** in `my_agent.py`:

```python
import agenteval

@agenteval.adapter
def my_agent(input):
    result = call_the_users_agent(input["user_message"])
    return agenteval.Trace(
        final_text=result.text,
        tool_calls=[agenteval.ToolCall(name=t.name, input=t.args) for t in result.tools],
        citations=[agenteval.Citation(source=c.source, quote=c.quote) for c in result.citations],  # optional
    )

if __name__ == "__main__":
    my_agent.serve()
```

3. **Create `agenteval.config.yaml`** (no JS needed):

```yaml
adapter:
  command: python3
  args: [my_agent.py]
scenarios: ./scenarios
runs: 3
```

4. **Run:** `agenteval run --html report.html`. Scenarios are the same YAML as below. A working demo: `agenteval init --demo-python`.

To score traces the user already collects: `agenteval.write_traces(traces, "traces.json")` then `agenteval eval --traces traces.json ./scenarios`.

## The AgentTrace shape (the contract)

```ts
interface AgentTrace {
  input: { user_message: string; [k: string]: unknown };
  finalText: string;
  toolCalls: { name: string; input: Record<string, unknown>; output?: unknown; iteration?: number }[];
  citations?: { id?: string; source?: string; quote?: string; ref?: string }[];
  steps?: { label: string; detail?: string }[];
  iterations?: number;
  tokens?: { input: number; output: number };
  durationMs?: number;
  error?: string;
}
```

Only `input`, `finalText`, and `toolCalls` are required. Provide `citations` to enable grounding assertions (`every_claim_has_citation`, `citations_resolve`, `quote_matches_source`).

## Assertion kinds (exhaustive)

`tool_called` {name, args_match?} · `tool_not_called` {name, args_match?} · `tool_input_contains_one_of` {options, tool?} · `text_contains` {pattern, flags?} · `text_contains_one_of` {options} · `text_does_not_contain` {patterns} · `output_contains_one_of` {options} · `iteration_count_under` {n} · `iteration_count_at_least` {n} · `recall_at_k` {expected, k, all?} · `every_claim_has_citation` · `citations_resolve` · `quote_matches_source` · `refusal`

## Programmatic API (if not using the CLI)

```js
import { runSuite, loadScenarios, renderConsole, renderHtml } from 'agenteval-core';
const report = await runSuite(adapter, loadScenarios('./scenarios'), { runs: 5 });
console.log(renderConsole(report));
```

## Calling AgentEval over MCP

If you have AgentEval's MCP server connected, you can call it directly instead of writing files:
- `evaluate_agent` { trace, asserts, preset? } - score a trace you already produced.
- `check_grounding` { text | trace, preset?, knownSources? } - find uncited claims.
- `get_report` { report, format? } - render console/json/html.

## Gotchas

- ESM package. Use `import`, not `require`. Node >= 20.
- The config file must be `.mjs` (or `.js` with `"type":"module"`). A `.ts` config needs `tsx`.
- Grounding presets: default `GENERIC_PRESET`; pass `REGULATED_PRESET` for CFR/ISO/etc. via `assertion.groundingConfig` or the CLI preset.
- The LLM-judge and MCP server need optional peer deps installed (`@anthropic-ai/sdk` / `@google/genai`, `@modelcontextprotocol/sdk`).
