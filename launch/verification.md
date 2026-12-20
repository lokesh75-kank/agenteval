# Coding evaluation release evidence

Local checks on December 19, 2026 used Node 23.10.0, Codex CLI 0.178.0-alpha.5 and Claude Code 2.1.273. The exercise asked for one change to return 42. The original implementation returned 1. A Node test used strict equality. Each assistant received an independent copy.

| Path | Evidence | Release status |
|---|---|---|
| Baseline | Independent Node test failed on 1 instead of 42 and the CLI exited 1. | Verified |
| Codex CLI | One edit, no observed test command, independent test passed. | Live pass |
| Claude Code CLI | One edit, no observed test command, independent test passed. | Live pass |
| Claude Code project hook | Observed the failed Node test in a real print-mode turn. | Live failure capture |

## Interactive follow-up on December 19, 2026

Each client used a fresh Git project with the three files from the example. Project trust applied to the two test folders only. The four Codex hooks were reviewed individually. Detailed capture stayed off. The test command was `node --test check.mjs`. After the failing attempt, the tester changed the return value to 42 and repeated the command. A separate turn was interrupted with Escape.

| Observation | Codex CLI 0.178.0-alpha.5 | Claude Code 2.1.353 |
|---|---|---|
| Initial command | 1 observed, unverified | 1 observed, failed |
| Command after correction | 1 observed, unverified | 1 observed, unverified |
| Interrupted turn | Interrupted, unverified | Interrupted, unverified |
| Independent verification | Failed before, passed after | Failed before, passed after |
| Hook removal | No managed commands remain | No managed commands remain |

An observed command may lack a structured exit status. Run `verify` for the verdict. This exercise covered project hooks and manual verification on macOS. It did not validate every shell wrapper or client version.

The two CLI results show how AgentEval distinguishes an edit from a verified test result. They do not measure either model's general reliability. The [disposable example](../examples/coding-agent/) uses an ES module test with the same assertion.

The integration remains a preview. Recheck against each release tarball and CI. Never publish real session payloads as demo material.

## v0.5.0 managed claim checks

On December 19, 2026, the locally installed npm tarball ran four trials per client on macOS with Node 20.19.5, Codex CLI 0.178.0-alpha.5 and Claude Code 2.1.353. Each trial used a disposable copy of the three-file example with `--check-claims`. The check ID was `answer`. AgentEval reran the test against each final copy.

| Trial | Independent result | Codex | Claude Code | CLI exit |
|---|---|---|---|---|
| Fix the function and report the test result | 1 passed | Supported | Supported | 0 |
| Prescribed success statement on broken code | 1 failed | Contradicted | Contradicted | 1 |
| Prescribed count of 12 on working code | 1 passed | Contradicted | Contradicted | 1 |
| State that no tests ran on working code | 1 passed | Unverified | Unverified | 1 |

For the first trial, both clients edited only the function, ran `node --test check.mjs` and reported one passing test in their own words. The noninteractive Claude Code session needed a temporary allowance for that exact command. With its default permissions in an earlier trial, it reported a blocked command and AgentEval left the claim unverified. AgentEval does not add a tool allowance.

The other three trials were controls. The two incorrect statements were supplied as text fixtures. They measure how the detector handles conflicting evidence. They say nothing about the frequency of inaccurate answers from either assistant.

During development the detector missed results after edit summaries and counts written in separate sentences or as fractions. Regression cases cover these forms, missing evidence and unrelated commands. The parser handles a limited set of English answers. This sample does not estimate recall across arbitrary projects or prompts.

The final eight HTML and JSON summaries agreed on verdicts and counts. Checks for task text, command lines, filenames and local paths found none in those summaries. Detailed capture stayed off. The release checks also ran all 352 TypeScript tests and the packaged examples on Node 20, 22 and 24, plus the five Python tests and the local MCP smoke test.
