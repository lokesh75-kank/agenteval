# AgentEval

Test an agent’s tool calls, answers and citations. Replay saved traces or run the same scenario several times. For coding assistants, run independent checks on the files they changed.

## Verify a fix locally

Start in an empty directory with Node.js 20+ and Git on macOS or Linux. This example uses a scripted assistant and a real Node test. It runs offline after installation.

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

The middle attempt edits the test to expect 1. AgentEval catches the edit before running it. The script exits 0 when all three outcomes match.

[Source](https://github.com/lokesh75-kank/agenteval/blob/main/examples/verify-fix.mjs) · [Test and policy](https://github.com/lokesh75-kank/agenteval/tree/main/examples/coding-agent) · [CLI reference](./reference/config) · [Configuration](./guide/coding-agents#set-the-verification-policy)

## Examples

- [GitHub Actions verification templates](./guide/github-actions) — Run an independent check without provider credentials.
- [Guided setup for four runners](./guide/guided-setup) — Preview the v0.6.0 candidate with terminal and JSON examples.
- [Check agent traces and test counts in Vitest](./guide/vitest) — Replay three answers in one test and catch an inflated pass count.
- [Verify a coding fix offline](./guide/verify-fix) — Run a failing test, detect a changed test and verify the fix.
- [Replay LangGraph traces in CI](./guide/langgraph-replay) — Check the tool arguments and final answer without calling a model.
- [Test OpenAI Agents SDK responses](./guide/openai-agents) — Run one scenario three times and find the failed attempt.
- [Check Claude citations](./guide/claude-citations) — Compare cited text with the original documents and reject missing evidence.

## Compare tools

- [Promptfoo vs AgentEval](./guide/promptfoo) — Compare repeated runs, saved outputs and trace assertions.
- [LangChain AgentEvals vs AgentEval](./guide/langchain-agentevals) — Choose between trajectory matching and individual tool checks.

[Interactive demo](./guide/demo) · [Sample report](https://github.com/lokesh75-kank/agenteval/blob/main/launch/demo-report.html)

## Use your own project

- [Wrap a JavaScript or Python agent](./guide/getting-started)
- [Run checks on Codex or Claude Code changes](./guide/coding-agents)
- [Choose assertions](./reference/assertions)
- [Replay four browser attempts](./case-studies/25-percent-determinism)
