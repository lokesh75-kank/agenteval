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
