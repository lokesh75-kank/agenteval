# Test an LLM agent with Codex or Claude Code

Give your coding assistant a repeatable way to test an agent’s behavior. The **test-agent-reliability** skill shows it how to replay recorded answers, check tool calls and measure inconsistent responses with AgentEval. The skill is a set of instructions. You can use the CLI independently.

You can also use the CLI directly. [Replay a saved LangGraph trace](./langgraph-replay), [check repeated answers](./openai-agents) or [verify cited text](./claude-citations).

## Add the project skill

Review [SKILL.md](https://github.com/lokesh75-kank/agenteval/blob/main/skills/test-agent-reliability/SKILL.md) and the [skills CLI](https://github.com/vercel-labs/skills) before installation. Run from the project where you want to use it. The command below targets both assistants in the current project. Omit the flag for a client you do not use.

```sh
npx skills add lokesh75-kank/agenteval --skill test-agent-reliability -a codex -a claude-code
```

Alternatively, copy the reviewed skill directory from the repository into `.agents/skills/test-agent-reliability/` for [Codex](https://developers.openai.com/codex/skills/) or `.claude/skills/test-agent-reliability/` for [Claude Code](https://code.claude.com/docs/en/skills). Check for an existing skill before copying. Start a fresh session.

## Try a task

> Replay the saved support agent traces. Check each cancellation reply for both a knowledge base lookup and the required navigation steps. Tell me how many attempts passed and show the missing step. Keep the traces local and avoid live model calls.

Use `$test-agent-reliability` in Codex or `/test-agent-reliability` in Claude Code to select the skill explicitly. If there are no traces yet, [generate the local demo](./getting-started#try-the-demo-without-api-keys) and follow the trace extraction step. Expect one passing cancellation reply in three.

The npm package is **agenteval-core**. The Python bridge is **agenteval-python**. Both need Node.js 20 or later. AgentEval is free and open source under MIT. Third-party assistants and models have their own pricing and limits.

To evaluate changes made by a coding assistant itself, use the separate [coding verification preview](./coding-agents).
