# AgentEval (Python)

**Reliability and audit-ready testing for LLM agents.** Run each scenario N times and get a determinism (flakiness) score, grounding checks, and a self-contained audit-ready HTML report.

This package is the Python bridge to the AgentEval engine ([`agenteval-core` on npm](https://www.npmjs.com/package/agenteval-core)) — one engine, no duplicated logic. It requires **Node.js ≥ 20** on your PATH (the CLI tells you if it's missing).

## Verify a coding change

Use Git, Node.js 20+, npm and a Python 3.9+ virtual environment on macOS or Linux. The first run downloads the pinned engine through npx.

```sh
python -m pip install agenteval-python pytest
agenteval --version
agenteval demo
```

Python package 0.2.0 runs engine 0.6.0. The version command prints the engine version. The demo checks a scripted claim against real tests without provider credentials.

- At a trusted Git root, run `agenteval doctor` and review `agenteval setup --suites pytest`. Use the actual suite IDs from the preview if the tests live in a subdirectory.
- Review the proposed commands and protected files before saving. Run `agenteval verify` separately. For structured output use `agenteval verify --json -`.

[Guided setup](https://lokesh75-kank.github.io/agenteval/guide/guided-setup.html) · [CI templates](https://lokesh75-kank.github.io/agenteval/guide/github-actions.html)

## 60-second demo (no API keys)

```bash
pip install agenteval-python   # installs the `agenteval` CLI and `import agenteval`
mkdir demo && cd demo
agenteval init --demo-python   # scaffolds a mock Python agent — one scenario deliberately flaky
agenteval run --html report.html
open report.html               # the audit report, with the flaky scenario caught
```

## Wrap your real agent (~10 lines)

`my_agent.py`:

```python
import agenteval

@agenteval.adapter
def my_agent(input):
    result = run_my_agent(input["user_message"])  # LangGraph, CrewAI, raw loop, ...
    return agenteval.Trace(
        final_text=result.text,
        tool_calls=[agenteval.ToolCall(name=t.name, input=t.args) for t in result.tools],
        citations=[agenteval.Citation(source=c.source, quote=c.quote) for c in result.citations],
    )

if __name__ == "__main__":
    my_agent.serve()
```

`agenteval.config.yaml`:

```yaml
adapter:
  command: python3
  args: [my_agent.py]
agentName: My agent
scenarios: ./scenarios
runs: 3
```

Then `agenteval run --html report.html`. Scenarios are plain YAML (see the [main README](https://github.com/lokesh75-kank/agenteval#readme) for the assertion vocabulary: tool calls, text content, citation grounding, refusals, LLM-judge rubrics).

## Already have traces?

Score traces you already collect (OpenTelemetry GenAI spans, LangSmith runs, or AgentEval's own trace shape) without re-running your agent:

```python
import agenteval
agenteval.write_traces(traces, "traces.json")
```

```bash
agenteval eval --traces traces.json ./scenarios --html report.html
# or: --format otel | langsmith
```

### Replay a synthetic trace without a model

With Python 3.9+ and Node.js 20+ (including npm and npx) on your PATH,
create a fresh environment in an empty directory:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install agenteval-python
```

Save this as `record.py`:

```python
import sys

import agenteval

trace = agenteval.Trace(
    input={"user_message": "What is the exchange policy?"},
    final_text="Exchanges are available within 14 days.",
    tool_calls=[
        agenteval.ToolCall(name="lookup_policy", input={"topic": sys.argv[1]})
    ],
)
agenteval.write_traces([trace], "traces.json")
```

Save this as `check.yaml`:

```yaml
id: exchange-policy
input:
  user_message: What is the exchange policy?
asserts:
  - kind: tool_called
    name: lookup_policy
    args_match: { topic: exchange }
```

Run both recordings:

```bash
python record.py exchange
agenteval eval --traces traces.json check.yaml
# Expected exit code: 0

python record.py shipping
agenteval eval --traces traces.json check.yaml
# Expected exit code: 1
```

The second recording changes only the tool argument, so the assertion fails
even though the answer stays the same. If a recording does not match the
scenario, check that `input.user_message` in the generated JSON exactly matches
the YAML, including punctuation.

## License

MIT
