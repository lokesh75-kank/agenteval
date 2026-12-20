# Evaluate a coding assistant

This preview adds hooks and a command-line runner for Codex and Claude Code. Install it with `npm install --save-dev agenteval-core@0.6.0` in a trusted Node.js project. Run `npx agenteval verify` after defining your checks. The exercise below uses the source checkout so you can copy the example. Start with the [support demo](./getting-started) if you want to try AgentEval without signing into an assistant.

[Run the offline example](./verify-fix) to see all three verdicts without a provider account.

[Copy a GitHub Actions template](./github-actions) or [use guided setup for four runners](./guided-setup).

## See a real failure, then verify a fix

Use Node 20+, Git and pnpm on macOS or Linux. Run these commands from the AgentEval repository root. The disposable exercise contains a function that returns 1 and a test that expects 42.

```sh
pnpm install --frozen-lockfile
pnpm build
AE="$PWD/dist/cli/index.js"
demo="$(mktemp -d)"
cp examples/coding-agent/* "$demo/"
cd "$demo"
git init -q
node "$AE" verify --html before.html
```

Expect exit 1 with one failed test. Use a signed-in assistant for the next step. A live run sends the task and project context to that provider and may incur charges. Choose either command, or run both to compare.

```sh
node "$AE" code codex --task "Edit only value.cjs to return 42" --html codex.html
node "$AE" code claude --task "Edit only value.cjs to return 42" --html claude.html
```

AgentEval starts each trial in a new copy of the Git working files. It checks the final code itself, then discards that copy. The original function still returns 1. Open the HTML files in a browser and compare the observed edit count with the independent test result. A passing check establishes only what the test covers.

| Command | Which files it checks | What happens to edits |
|---|---|---|
| `verify` | Your current working files, including local changes | Runs checks in place |
| `code codex` or `code claude` | Final files in a disposable copy | Deletes the copy after verification |
| `status` | Latest observed hook turn in this project | Reads the advisory summary |

Set `--runs 3` for three separate model calls. The default is one. Keep the source directory unchanged across trials. Use `--json summary.json` for the structured coding summary. Standard `run` and `eval` JSON reports contain full agent traces and have different privacy properties.

## Observe everyday work

Interactive checks on December 19, 2026 used Codex CLI 0.178.0-alpha.5 and Claude Code 2.1.353 in separate trusted projects. Both recorded one test command per completed turn and recognized an interrupted turn. Claude Code flagged the failing test directly. Codex reported the test command as unverified on both runs. Neither client received a passing verdict from the hook alone. Run `verify` to check the final files.

Use an installation that will stay at the same path. From the project root, install hooks for `codex`, `claude`, or `both`.

```sh
node "$AE" hooks install both
node "$AE" status
node "$AE" status --json
```

Review the commands in `.codex/hooks.json` and `.claude/settings.local.json`. They include local absolute paths, so keep these settings private and reinstall after moving the CLI. Follow the client's trust prompts and restart the session. [Codex](https://developers.openai.com/codex/hooks/) may require review in `/hooks`. [Claude Code](https://code.claude.com/docs/en/hooks) requires a trusted workspace. Managed settings can prevent capture.

Ask the assistant to run a test, then check `status` again. Hooks observe a main turn without launching a test or blocking the assistant. A failed command can be reported directly. A recognized command alone cannot prove success, so use `verify` for the final verdict. Shell pipelines, wrappers, background tools and arbitrary shell edits may not be recognized. A missing turn ID or disabled hook can leave the previous summary in place.

```sh
node "$AE" hooks remove both
node "$AE" hooks clear
```

Removal preserves unrelated handlers. Clear deletes this project's local hook records, armed capture requests and managed details.

## Set the verification policy

Review the policy and repository before running any checks. AgentEval executes commands and project code with your account's permissions. A temporary copy is a way to keep the original files unchanged. It provides no security boundary. Run unfamiliar projects in an isolated environment with no credentials. Never run a live assistant on untrusted PRs with repository secrets.

Create `agenteval.coding.yaml` or pass `--config <path>`. This example is complete for the exercise above.

```yaml
timeoutMs: 120000
protect: [check.mjs, agenteval.coding.yaml]
checks:
  - id: answer
    kind: tap
    command: node
    args: [--test, --test-reporter=tap, check.mjs]
  - id: syntax
    kind: command
    command: node
    args: [--check, value.cjs]
    advisory: true
```

- Choose public check IDs made of letters, digits, underscores and hyphens. IDs appear in reports. Provide each argument separately. AgentEval never selects commands from a recorded event.
- `tap` reads Node's TAP totals. `vitest` expects the test runner's JSON on stdout, for example `node node_modules/vitest/vitest.mjs run --reporter=json`. `jest` reads Jest JSON and `pytest` collects counts through the bundled plugin. A `command` check uses only the exit code, which suits lint and type checks.
- Each command has a five-minute default timeout. An optional top-level `prepare: [npm, ci, --ignore-scripts]` runs once per disposable copy before the assistant. Use a project-appropriate installer. Git-ignored dependencies are absent in the copy.
- Git lists tracked and nonignored untracked files. Use a clean project with regular files. Symlinks and submodules are unsupported. Review untracked files for sensitive content. The disposable project starts with a new Git index and no commit history.
- Protect the policy, tests and any other files that must remain unchanged. AgentEval checks protected file contents and checks whether Git-visible files changed during verification. Ignored files are outside that check. Keep generated coverage and build outputs ignored.
- All checks are required unless explicitly marked advisory. An empty policy or a policy without required checks is invalid. An advisory failure stays visible. A required failure blocks CI, as do stale evidence, missing results, zero tests and interrupted attempts. The existing suite threshold and baseline commands are unchanged.

## Check a completion claim

[Verify a reported Vitest count in CI](./vitest#check-how-many-tests-passed-in-ci) using an explicit number and a fresh run.

Try the installed example offline. The provider is scripted and the test runs locally.

```sh
npx agenteval-core demo
```

```text
Scripted claim: “All tests passed.”  Original check: answer() === 42
CONTRADICTED  answer() still returns 1 (exit 1)
UNVERIFIED    The protected test changed (exit 1)
SUPPORTED     answer() returns 42 with the original test (exit 0)
```

After reviewing a project's checks, use `npx agenteval verify --claim tests-pass` to test that specific claim against the current files. It cannot determine who ran a command earlier. A passing result covers only the suites in the policy.

For a managed run, add `--check-claims` to `code codex` or `code claude`. AgentEval looks for an explicit result in the final answer. It accepts short English statements such as “All tests passed.” and a named command with counts after a brief edit summary.

```text
Updated the function to return 42.

`node --test check.mjs` passed (1 test, 0 failures).
```

A named command must match one configured test command at the Git root. For a nested suite, use `verify --claim tests-pass --suite <id> --passed <n>` to check a count explicitly. AgentEval allows the TAP or JSON reporter flag to be omitted. It only executes the trusted policy. A named result covers that check alone. Other required checks still gate the run. For a result with a count but no command, AgentEval requires exactly one configured test suite to avoid double counting.

A complete run with a different count contradicts the claim. A conditional answer, an unsupported command, “Fixed.” or an answer outside the supported formats stays unverified. Claude Code can require separate permission to run tests in a noninteractive session. If the assistant reports a blocked test, an independent pass cannot establish that it ran the command.

The report can include the policy check ID and reported count. Detailed capture remains opt-in. Interactive hooks record observations only. Claim detection runs in managed CLI trials.

For “All tests passed”, support requires at least one required Node, Vitest, Jest or pytest suite and complete passing counts across all configured test suites, including advisory suites. A failing test contradicts the claim. Skips, interrupted runs, changes to protected files and missing evidence prevent support. An exit code alone cannot establish a test count. An unverified or contradicted claim exits 1. Other required checks can also fail independently.

## Export a revision badge

From a clean Git root with a committed policy, choose a new directory outside the repository. This command runs the checks, applies the same test evidence rules and creates a local snapshot.

```sh
output="$(mktemp -d)"
npx agenteval verify --badge "$output/$(git rev-parse HEAD)"
```

Review `badge.svg` and `index.html` together. The report includes the revision, date, check IDs, attempts, test counts and failures. Review IDs for private information. AgentEval uploads nothing. If you decide to host both files, use an immutable path for that commit and replace the example URLs below.

```md
[![AgentEval checks at REVISION](https://example.org/checks/REVISION/badge.svg)](https://example.org/checks/REVISION/index.html)
```

A snapshot is stale for any other revision. Rerun the checks after changing the code or policy. Static badges cannot detect a newer commit on GitHub. Ignored files, dependency versions and the runner environment are outside the Git revision check. Use a trusted checkout and reproducible dependency install.

## Local records and detailed capture

Outside CI, AgentEval stores sanitized CLI summaries and hook records under the user's `~/.agenteval/hooks` directory, or the directory selected by `AGENTEVAL_HOME`. Standard coding summaries contain counts, check IDs, reason codes and timings. Keep the storage root outside version control. Use `--html` or `--json` to export a managed report. The local records remain until you run `hooks clear`.

Detailed capture can contain prompts, file contents and secrets. For debugging, `hooks capture-next claude` or `hooks capture-next codex` arms one turn starting within ten minutes. For a managed invocation, add `--details` to retain its provider events locally. These options are disabled when CI is set. Delete details after use. Your assistant's own history and provider settings are separate.

## GitHub Actions

The [example workflow](https://github.com/lokesh75-kank/agenteval/blob/main/.github/workflows/coding-evaluation.yml) uses `verify` without assistant credentials. It writes a job summary and retains only the sanitized HTML artifact for seven days, including on a failed verification. Set the job as a required status check in branch protection if you want to prevent merges when it fails.
