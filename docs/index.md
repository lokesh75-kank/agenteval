# AgentEval

Check a coding assistant’s work against your tests. You can also replay saved traces, test repeated runs and verify citations.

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

The second attempt edits the test. The third fixes the function and passes the original test. The demo exits 0 when it reproduces all three results.

Next, run `npx agenteval-core doctor` at your Git root. It inspects the project without running its scripts. [Review a proposed policy](./guide/guided-setup) before running tests.

[Source](https://github.com/lokesh75-kank/agenteval/blob/main/examples/verify-fix.mjs) · [Test and policy](https://github.com/lokesh75-kank/agenteval/tree/main/examples/coding-agent) · [CLI reference](./reference/config) · [Configuration](./guide/coding-agents#set-the-verification-policy)

## Examples

- [GitHub Actions verification templates](./guide/github-actions) — Run an independent check without provider credentials.
- [Guided setup for four runners](./guide/guided-setup) — Use the v0.6.0 CLI interactively or with JSON.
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
