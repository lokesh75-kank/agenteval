---
title: Test LLM agent traces with Vitest and verify coding assistant test counts in CI
description: Replay saved tool calls and answers in Vitest. Compare a reported test count from Codex or Claude Code with a fresh run using agenteval-core.
---

# Test an LLM agent with Vitest and AgentEval

A support agent gets the refund window right twice and says “90 days” once. How do you catch the one bad answer?

Use Vitest's own assertions for a single return value. Use `agenteval-core` inside a Vitest test when you want to apply the same tool and answer checks to every saved run. The example below also checks a separate question about coding assistants. If an assistant reports 12 passing tests, how many did Vitest actually run?

## Run the example

Use Node.js 22.12+, Git and npm on macOS or Linux. Start in a scratch directory. Review the [example files](https://github.com/lokesh75-kank/agenteval/tree/main/examples/vitest) before running the checks. No provider account is needed.

```sh
git clone --depth 1 https://github.com/lokesh75-kank/agenteval.git
cd agenteval/examples/vitest
project="$(mktemp -d)"
cp refund.test.mjs check-count.mjs agenteval.coding.yaml "$project/"
cd "$project"
git init -q
echo node_modules/ > .gitignore
npm init -y
npm install --ignore-scripts --legacy-peer-deps --save-dev --save-exact agenteval-core@0.5.0 vitest@4.1.12
npx vitest run refund.test.mjs
```

The temporary project uses `--legacy-peer-deps` because npm 10.9.3 can fail with `edgesOut` while resolving optional Vitest peers. Keep the flag local to this demo. In an existing Vitest project, install only `agenteval-core` using your usual dependency settings.

## Replay saved tool calls and final answers

<<< ../../examples/vitest/refund.test.mjs{js}

Vitest counts **one test**. AgentEval scores **three traces**. The adapter matches an exact user message and cycles when asked for more runs than it has. Counting the matches first prevents a missing sample from passing as a repeat. A threshold of 1 requires every attempt to pass. Soft assertions show each failing trace in one run.

Change the second answer to “The refund window is 90 days.” Run `npx vitest run refund.test.mjs`. Expect `Trace 2 failed text_contains`. Restore the answer before checking counts. The pattern tests the presence of a phrase. A contradictory answer containing that phrase can still pass.

## Check how many tests passed in CI

The policy selects a single suite. Vitest sends its [JSON report](https://vitest.dev/guide/reporters.html#json) to stdout. AgentEval runs it on the current Git working files and checks for changes during verification.

<<< ../../examples/vitest/agenteval.coding.yaml{yaml}

Run each command separately. The second intentionally fails.

```sh
node check-count.mjs 1
node check-count.mjs 12
```

| Reported | Fresh Vitest result | Last line | Exit |
| --- | --- | --- | --- |
| 1 | 1 passed | `MATCH  reported 1, verified 1` | 0 |
| 12 | 1 passed | `MISMATCH  reported 12, verified 1` | 1 |

[check-count.mjs](https://github.com/lokesh75-kank/agenteval/blob/main/examples/vitest/check-count.mjs) runs `agenteval verify --json` and compares the passing count itself. It rejects skipped tests and incomplete runs. Invalid input exits 2. A green suite alone cannot confirm a reported number.

In a trusted GitHub Actions checkout with these files at the root and dependencies installed, pass a count from your workflow as data. Use a string input called `reported_passed`. Never interpolate an assistant's answer into a shell command.

```yaml
- name: Verify reported Vitest count
  env:
    REPORTED_PASSED: ${{ inputs.reported_passed }}
  run: node check-count.mjs "$REPORTED_PASSED"
```

For **Codex CLI or Claude Code**, use [managed claim checks](./coding-agents#check-a-completion-claim) to read the assistant's final claim automatically. A managed run needs a trusted policy with a dependency setup step for the disposable copy. It can incur provider charges. The standalone `verify --claim tests-pass` checks for passing tests without reading a session or an expected number.

[Replay LangGraph history](./langgraph-replay) · [Check quoted sources](./claude-citations) · [Compare Promptfoo](./promptfoo) · [Compare LangChain AgentEvals](./langchain-agentevals)
