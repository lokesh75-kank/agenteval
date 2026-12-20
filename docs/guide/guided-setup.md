---
title: Guided setup for Vitest, Node.js, Jest and pytest
description: Review test commands and protected files before verifying coding assistant changes in a mixed JavaScript and Python repository.
---

# Verify changes across test suites

Use Node.js 20+, npm and Git on macOS or Linux. The examples use `agenteval-core` 0.6.0.

## Try the demo

```sh
npx agenteval-core demo
```

A scripted assistant reports passing tests. The demo runs real checks in temporary Git projects and cleans up afterward. Expect a contradicted claim, an unverified claim after a test edit and a supported claim after a fix. The outer command succeeds when those three results match. Use `demo --json` for the individual outcomes. The older `init --demo` scaffolds files for testing a support agent.

## Review your project

For a Node project, install `npm install --save-dev agenteval-core` at the Git root. For Python, install `python -m pip install agenteval-python pytest` in an active virtual environment and replace `npx agenteval` with `agenteval` below.

From the Git root with dependencies installed, run each step in order.

```sh
npx agenteval doctor
npx agenteval setup
```

The first command inspects files without executing project scripts. The second lets you select suite IDs and review the proposed `agenteval.coding.yaml`. Decline to leave the project unchanged. Approving creates that one file. Existing policies are preserved. If you already have one, [review it manually](./coding-agents#set-the-verification-policy).

| Runner | Detection hints | What the generated check runs |
|---|---|---|
| Vitest | Dependency, config or test script | Local Vitest with its JSON reporter |
| Node.js | `node --test` or conventional JS test names | Node’s built-in runner with TAP |
| Jest | Dependency, config or test script | Local Jest with JSON, one worker and Watchman disabled |
| pytest | Python test filenames or pytest configuration | `python3 -m pytest` with a temporary count report |

Activate the Python environment containing pytest before verification. The bundled plugin combines setup, call and teardown reports. A failed test followed by a teardown error counts once. Skips and non-strict unexpected passes do not count as verified passes.

**Review the scope.** Detection uses conventional filenames, package manifests and directories up to five levels deep. It skips symlinks, hidden paths, nonstandard names, build outputs and dependency directories, and caps traversal at 5,000 entries. Check custom test patterns, hoisted dependencies and workspaces yourself. Each suite runs from its listed directory using the runner’s default discovery rules. The protected files list controls edit detection, not test selection. Adjust the trusted policy if those defaults differ from your usual commands.

## Check the result

Run checks only in a trusted checkout. Verification runs the selected commands with your permissions. A managed assistant trial needs a separate [preparation step](./coding-agents#set-the-verification-policy) if it requires ignored dependencies.

```sh
npx agenteval verify
npx agenteval verify --claim tests-pass --passed 12 --suite web-vitest
```

Replace `web-vitest` and `12` with the suite ID and reported count. The second command verifies a claim you supply. It never reads a previous conversation. For a managed Codex or Claude Code task, use [`--check-claims`](./coding-agents#check-a-completion-claim) to capture the final claim.

A command quoted in a final answer cannot identify a nested working directory on its own. Use an explicit `--suite` to check that count. If one test passes, a claim of twelve is contradicted. If suites overlap, a combined count remains unverified. A required failure in another selected suite still blocks the run. A missing or incomplete report cannot support a count. `verify --json -` emits just the summary on stdout. Check the exit status as well. Use `--json file.json` or `--html file.html` to keep a local report.

## Approve in Codex or Claude Code

The same CLI works without a project skill. A developer can ask either assistant to inspect a repository and show the proposed changes before saving anything.

1. Run `npx agenteval doctor --json`. Read `setup.suites`, `warnings`, `blocked` and `yaml`. If blocked, explain why and stop.
2. Use `npx agenteval setup --json --suites web-vitest,api-pytest` with IDs from the actual inspection. Omit `--suites` to preview all. Show the developer the commands, working directories, protected files and warnings. Never send the local preview to a public issue.
3. Wait for approval of that specific preview. If declined, stop. The `approval` digest identifies the preview. Possession of it does not grant permission.
4. After approval, repeat the same setup command with `--approve <digest>` using the exact returned value. A changed proposal or existing file blocks saving. Review again if it changes.
5. Run verification separately when authorized. Compare the human and JSON results for each suite. Never interpret a timeout, missing report or observed command as a pass.

[Use GitHub Actions templates](./github-actions) · [CLI reference](../reference/config)
