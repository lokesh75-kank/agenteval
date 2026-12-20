# AgentEval

**Your AI agent says it’s done. Is it?**

[![CI](https://github.com/lokesh75-kank/agenteval/actions/workflows/ci.yml/badge.svg)](https://github.com/lokesh75-kank/agenteval/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/agenteval-core.svg)](https://www.npmjs.com/package/agenteval-core)
[![npm total downloads](https://img.shields.io/npm/dt/agenteval-core.svg?label=npm%20total)](https://www.npmjs.com/package/agenteval-core)
[![Python total downloads](https://img.shields.io/pepy/dt/agenteval-python.svg?label=PyPI%20total)](https://pepy.tech/project/agenteval-python)
[![MIT license](https://img.shields.io/npm/l/agenteval-core.svg)](https://github.com/lokesh75-kank/agenteval/blob/main/LICENSE)

AgentEval runs your tests on the files Codex or Claude Code changed. It can catch a failing fix, a change to a protected test, or a reported count that doesn't match a fresh run. You can also replay agent traces and check tools, answers and citations.

[Quickstart](#verify-a-fix-locally) · [AI Failure Museum](https://lokesh75-kank.github.io/agenteval/guide/failure-museum.html) · [Examples](#examples) · [CI templates](https://lokesh75-kank.github.io/agenteval/guide/github-actions.html) · [Python](#python) · [Contribute](#contributing)

## Verify a fix locally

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

The second attempt changes the expected answer to 1. AgentEval rejects the evidence. The last attempt fixes the function and passes the original test. The demo exits 0 when all three verdicts match.

<details>
<summary>See the same run without checking the assistant’s claim</summary>

In an empty directory, install the package locally to run the bundled script.

```sh
npm install --save-dev agenteval-core
node node_modules/agenteval-core/examples/verify-fix.mjs
```

```text
Scripted claim: “Fixed.”  Original check: answer() === 42
FAILED      answer() still returns 1 (exit 1)
UNVERIFIED  The protected test changed (exit 1)
PASSED      answer() returns 42 with the original test (exit 0)
```

[Demo source](https://github.com/lokesh75-kank/agenteval/blob/main/examples/verify-fix.mjs) · [Test and policy](https://github.com/lokesh75-kank/agenteval/tree/main/examples/coding-agent)

</details>

At your Git root, run `npx agenteval-core doctor` to inspect the project without executing its scripts. Use `npx agenteval-core setup` to review the proposed policy. Saving and running checks are separate steps. Review the [verification policy](https://lokesh75-kank.github.io/agenteval/guide/coding-agents.html#set-the-verification-policy) before running checks.

## Examples

| I want to… | Start with | What to look for |
|---|---|---|
| Verify a coding assistant’s work | [Codex and Claude Code](https://lokesh75-kank.github.io/agenteval/guide/coding-agents.html) | Which claims have fresh test evidence? |
| Check a reported test count | [Vitest in CI](https://lokesh75-kank.github.io/agenteval/guide/vitest.html) | 12 reported, 1 verified |
| Replay saved conversations | [LangGraph](https://lokesh75-kank.github.io/agenteval/guide/langgraph-replay.html) | Correct answer, missing tool call |
| Find inconsistent responses | [OpenAI Agents SDK](https://lokesh75-kank.github.io/agenteval/guide/openai-agents.html) | A bad answer on the second run |
| Verify quotes against sources | [Claude citations](https://lokesh75-kank.github.io/agenteval/guide/claude-citations.html) | Fabricated or missing evidence |

[Interactive demo](https://lokesh75-kank.github.io/agenteval/guide/demo.html) · [Sample HTML report](https://github.com/lokesh75-kank/agenteval/blob/main/launch/demo-report.html) · [JavaScript and Python quickstart](https://lokesh75-kank.github.io/agenteval/guide/getting-started.html)

### Test runner support

| Runner | v0.5.0 | v0.6.0 |
|---|---|---|
| Node.js test runner, Vitest | Independent counts | Guided setup and counts |
| Jest, pytest | Command exit status | Guided setup and counts |

[Guided setup](https://lokesh75-kank.github.io/agenteval/guide/guided-setup.html) · [Compare Promptfoo](https://lokesh75-kank.github.io/agenteval/guide/promptfoo.html) · [Compare LangChain AgentEvals](https://lokesh75-kank.github.io/agenteval/guide/langchain-agentevals.html)

## Use AgentEval with a coding assistant

[Install the project skill](https://lokesh75-kank.github.io/agenteval/guide/agent-skill.html) to help Codex or Claude Code replay saved traces and test an LLM agent. The npm package is `agenteval-core`. Review the [skill instructions](./skills/test-agent-reliability/SKILL.md) before installing in your project.

```sh
npx skills add lokesh75-kank/agenteval --skill test-agent-reliability -a codex -a claude-code
```

Ask your assistant to check the tool calls and final answers in your saved traces without calling a model. For independent checks on changes made by the coding assistant itself, use the [coding verification preview](https://lokesh75-kank.github.io/agenteval/guide/coding-agents.html).

## Try the demo without API keys

Use Node.js 20 or later with npm and npx. Run these commands in a new directory.

```bash
mkdir agenteval-demo
cd agenteval-demo
npm init -y
npm install agenteval-core
npx agenteval init --demo
npx agenteval run --html report.html --json report.json
```

**Expect exit code 1.** The mock support agent records a knowledge base lookup on all three cancellation attempts. Only one answer tells the customer where to cancel their subscription. Open `report.html` in a browser to see the failed check. The JSON file contains all three answers.

| Scenario | Attempts passed | Verdict |
|---|---:|---|
| Cancel a subscription | 1/3 | Fail |
| Decline an unrelated request | 3/3 | Pass |
| Explain the refund policy | 3/3 | Pass |

AgentEval calls the fraction of passing attempts **determinism**. By default, a scenario needs two of three runs to pass. The wording can vary as long as every required check passes.

![AgentEval v0.3.2 report showing one of three cancellation attempts passed](./docs/assets/report-screenshot.png)

### Try it with a coding assistant

Paste this into Codex, Claude Code or Cursor in the disposable demo directory.

> Read the generated cancellation scenario and the three recorded answers in report.json. Explain which check failed. Fix the mock agent so each answer gives the customer the correct navigation steps. Keep the assertions and pass threshold unchanged. Rerun the suite and compare the before and after pass counts.

To test your own agent, replace the demo adapter and examples with [one scenario from your project](https://lokesh75-kank.github.io/agenteval/guide/getting-started#wrap-your-own-agent). To score previous runs, [replay recorded traces](#ingest-existing-traces). Review reports before sharing them, especially JSON files with raw traces.

## Install

[![npm downloads in the last month](https://img.shields.io/npm/dm/agenteval-core.svg?label=npm%20monthly)](https://www.npmjs.com/package/agenteval-core)

Download counts include repeated downloads and CI installs. The Python bridge can also fetch the npm package.

[agenteval-core on npm](https://www.npmjs.com/package/agenteval-core) · [agenteval-python on PyPI](https://pypi.org/project/agenteval-python/) · [CI runs](https://github.com/lokesh75-kank/agenteval/actions/workflows/ci.yml)

```bash
npm install agenteval-core
# or: pnpm add agenteval-core
# Python users: pip install agenteval-python   (see "Python" below)
```

LLM provider SDKs (`@anthropic-ai/sdk`, `@google/genai`) and the MCP SDK are **optional** - install them only if you use the LLM-judge or the MCP server.

## Quickstart (your own agent)

**1. Wrap your agent in an adapter** (the only integration point - JS code as below, a subprocess in any language via `{ command, args }`, or Python with the [`agenteval-python`](#python) decorator):

```ts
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
```

**2. Define scenarios** (in code or YAML) - what a good answer looks like:

```yaml
# scenarios/refund.yaml
id: refund-window
input:
  user_message: "Can I get a refund?"
asserts:
  - kind: tool_called
    name: search_kb
  - kind: text_contains_one_of
    options: ["30 days", "30-day"]
  - kind: every_claim_has_citation
```

**3. Run it** - N times, to measure determinism:

```ts
import { writeFileSync } from 'node:fs';
import { runSuite, loadScenarios, renderConsole, renderHtml } from 'agenteval-core';

const scenarios = loadScenarios('./scenarios');
const report = await runSuite(adapter, scenarios, { runs: 5 });

console.log(renderConsole(report));
writeFileSync('report.html', renderHtml(report));
```

```
[PASS] refund-window  (determinism 100%, 5/5 runs)
[FAIL] coverage-question  (determinism 60%, 3/5 runs)   <- flaky: same input, different answer
[FAIL] Summary: 1/2 scenarios passed | overall determinism 80.0%
```

The two-row scorecard above is illustrative. A runnable example lives in [`examples/basic-agent/`](./examples/basic-agent/).

## CLI

```bash
npx agenteval init          # scaffold agenteval.config.mjs + an example scenario
npx agenteval init --demo   # scaffold a working demo agent (no API keys needed)
npx agenteval init --demo-python   # same demo as a Python agent + YAML config
npx agenteval run           # run scenarios, print a scorecard
npx agenteval run --html report.html   # also write the audit report
npx agenteval baseline      # save a known-good snapshot
npx agenteval check         # fail (exit 1) if results regressed vs the baseline  <- wire into CI
npx agenteval eval --traces traces.json ./scenarios   # score pre-recorded traces, no agent run
```

The CLI loads `agenteval.config.mjs` (or a declarative `agenteval.config.yaml` - see "Python" below), which provides your `adapter` and options. An adapter is either JS code (`{ run }`) or a subprocess in any language (`{ command, args }`).

### Coding assistant preview

Use a trusted Git project on macOS or Linux. Read the [coding guide](https://lokesh75-kank.github.io/agenteval/guide/coding-agents.html) and review your `agenteval.coding.yaml` commands first. Each managed trial sends the task and project context to the signed-in assistant and may incur charges. The temporary copy protects your working files but provides no security boundary.

```sh
npx agenteval verify --html before.html
npx agenteval code codex --task "Fix the failing test without editing tests" --html codex.html
npx agenteval code claude --task "Fix the failing test without editing tests" --html claude.html
```

Add `--check-claims` to a managed run to require an explicit test result backed by a fresh run of a configured test suite. A reported count of 12 against one passing test fails the gate. For a separate check of your current files, use `npx agenteval verify --claim tests-pass`.

Interactive hooks are optional. After installing the CLI at a stable path, run `npx agenteval hooks install codex` or `npx agenteval hooks install claude` and review the project's hook commands in the client. Use `npx agenteval status` for an advisory summary and `npx agenteval verify` for an independent verdict. Detailed capture is off by default. Remove the hooks with `npx agenteval hooks remove both`.

## Python

For a Python project, install `agenteval-python` in an active Python 3.9+ virtual environment with `python3` on PATH. The bridge needs Node.js 20+ and npx. It downloads a pinned engine on first use. Python 0.2.0 uses engine 0.6.0. Run `agenteval demo` for the coding example. For the support agent, use a separate, empty directory.

```bash
python -m pip install agenteval-python
agenteval init --demo-python
agenteval run --html report.html --json report.json
```

Expect exit code 1 and one passing cancellation attempt out of three. To integrate a real agent, replace the demo files with a decorated Python function and a YAML config.

```python
# my_agent.py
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

```yaml
# agenteval.config.yaml
adapter:
  command: python3
  args: [my_agent.py]
scenarios: ./scenarios
runs: 3
```

Or skip running the agent entirely: dump traces you already collect with `agenteval.write_traces(...)` and score them with `agenteval eval --traces traces.json ./scenarios` (`--format otel | langsmith` for OpenTelemetry / LangSmith exports). See [`python/README.md`](./python/README.md).

## Assertions

| Category | Kinds |
|---|---|
| Tool use | `tool_called` · `tool_not_called` · `tool_input_contains_one_of` |
| Text | `text_contains` · `text_contains_one_of` · `text_does_not_contain` · `output_contains_one_of` |
| Behavior | `refusal` · `iteration_count_under` · `iteration_count_at_least` |
| Retrieval | `recall_at_k` |
| Grounding | `every_claim_has_citation` · `citations_resolve` · `quote_matches_source` |

## Grounding (the audit layer)

```ts
import { checkGrounding, REGULATED_PRESET } from 'agenteval-core';

const result = checkGrounding(trace, { config: REGULATED_PRESET, knownSources });
// -> { uncitedClaims, unresolvedCitations, quoteMismatches }
```

Ships a `GENERIC_PRESET` (any assistant) and a `REGULATED_PRESET` (CFR/ISO/IEC/MDR/IVDR/USC). Patterns are configurable for your domain.

## LLM-as-judge

```ts
import { judge, createAnthropic } from 'agenteval-core';

const verdict = await judge({
  trace,
  rubric: 'Does it correctly state the refund window and cite a real policy?',
  llm: createAnthropic(),
  votes: 3, // self-consistency: run the judge 3x, require a majority
});
```

## Ingest existing traces

Already collecting traces? Evaluate them without changing your agent:

```ts
import { langgraphToTrace, langsmithToTrace, otelToTrace } from 'agenteval-core';
const trace = langgraphToTrace(myLangGraphRun);
```

Or from the CLI, with no code at all: `agenteval eval --traces traces.json ./scenarios --format otel` scores a JSON file of recorded runs against your scenarios (each scenario replays as many runs as it has matching traces, so determinism is measured from what you actually collected).

Adapters exist for **OpenTelemetry GenAI** spans, **LangSmith** runs, and **LangGraph** streamed updates or checkpoint histories. Want another format (OpenHands, AutoGen, ...)? Adapters are small, pure functions - see [CONTRIBUTING.md](./CONTRIBUTING.md#adding-an-ingest-adapter), contributions welcome.

For LangGraph exports, run `agenteval eval --traces runs.json ./scenarios --format langgraph`.
The JSON file contains one element per recorded run: `[updatesForRun1, updatesForRun2]`.
For one run, wrap its streamed updates in an outer array. Include the user message in the
recorded messages so the replay can match it to a scenario.

## MCP server

For an MCP client with Node.js 20 or newer, use this command and arguments to start the published server over stdio. The explicit executable selects the MCP server from the two commands included in the package.

```sh
npx --yes --package @modelcontextprotocol/sdk@1.32.3 --package agenteval-core@0.5.0 agenteval-mcp
```

Install the optional SDK alongside the engine to expose `evaluate_agent`, `check_grounding` and `get_report` to an MCP client. The server communicates over standard input and output.

```bash
npm install agenteval-core @modelcontextprotocol/sdk
node node_modules/agenteval-core/dist/mcp/server.js
```

For `agenteval-core@0.3.2`, use the direct server path above. Configure your client to launch `node` with the absolute path to the server as its argument. A caller supplies the trace or report. A recorded command alone does not establish that it succeeded.

See [AGENTS.md](./AGENTS.md) for the canonical integration pattern (written for AI coding agents).

## Case study

[One receipt, four attempts, three prompts](./case-studies/web-agent-property-tax/) examines an autonomous browser agent’s recorded runs. One attempt passed the checks. It was the only one given a payment identifier. The [writeup](./docs/case-studies/25-percent-determinism.md) explains how to interpret the result and reproduce it offline.

## Benchmark

`bench/regulated/` ships a starter benchmark of regulated-QMS scenarios authored from **public-domain** US regulatory text (eCFR / FDA). See [bench/regulated/README.md](./bench/regulated/README.md).

## Roadmap

- Generate a local weekly summary of verified attempts with optional, previewable sharing.
- Collect reproducible failure cases, then use them for comparisons with the same test suite and time budget.

### Related issues

- [Expand the regulated scenario set into a real benchmark](https://github.com/lokesh75-kank/agenteval/issues/2)
- [More LLM-judge providers + an offline/heuristic judge](https://github.com/lokesh75-kank/agenteval/issues/4)
- [Improve grounding precision](https://github.com/lokesh75-kank/agenteval/issues/5)
- Trace adapters for [OpenHands](https://github.com/lokesh75-kank/agenteval/issues/7) and [AutoGen](https://github.com/lokesh75-kank/agenteval/issues/47)

## Contributing

[Share a working integration](https://github.com/lokesh75-kank/agenteval/issues/new?template=integration.yml) with a public commit, a passing command and a change that makes it fail. [See how we count adoption](https://github.com/lokesh75-kank/agenteval/blob/main/CONTRIBUTING.md#share-a-check-from-your-project).

[Run your first check](https://github.com/lokesh75-kank/agenteval/blob/main/CONTRIBUTING.md#run-your-first-check) without a provider key. Pick a [good first issue](https://github.com/lokesh75-kank/agenteval/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) or browse [all help wanted](https://github.com/lokesh75-kank/agenteval/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22).

The [AI Failure Museum](https://lokesh75-kank.github.io/agenteval/guide/failure-museum.html) accepts new cases any time. [Describe a failure](https://github.com/lokesh75-kank/agenteval/issues/new?template=failure_case.yml) without code, [add a runnable example](https://lokesh75-kank.github.io/agenteval/guide/failure-museum.html#contribute-a-failure-case) or [improve a check](https://github.com/lokesh75-kank/agenteval/blob/main/CONTRIBUTING.md#improve-a-check). Several contributors can try different approaches to the same challenge.

Follow the [Code of Conduct](./CODE_OF_CONDUCT.md) and [report security issues privately](./SECURITY.md).

Releases ship from CI via trusted publishing on both registries: see the
[CHANGELOG](./CHANGELOG.md) and [GitHub Releases](https://github.com/lokesh75-kank/agenteval/releases).

AgentEval grew out of the evaluation layer of Deminn, a multi-agent system for regulated quality and compliance workflows.

## License

MIT (c) Lokesh Kank
