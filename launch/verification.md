# Coding evaluation release evidence

Local checks on December 19, 2026 used Node 23.10.0, Codex CLI 0.178.0-alpha.5 and Claude Code 2.1.273. The exercise asked for one change to return 42. The original implementation returned 1. A Node test used strict equality. Each assistant received an independent copy.

| Path | Evidence | Release status |
|---|---|---|
| Baseline | Independent Node test failed on 1 instead of 42 and the CLI exited 1. | Verified |
| Codex CLI | One edit, no observed test command, independent test passed. | Live pass |
| Claude Code CLI | One edit, no observed test command, independent test passed. | Live pass |
| Claude Code project hook | Observed the failed Node test in a real print-mode turn. | Live failure capture |
| Codex project hook | The provider declined to load local configuration in an untrusted directory. | Synthetic coverage only |

The two CLI results show how AgentEval distinguishes an edit from a verified test result. They do not measure either model's general reliability. The [disposable example](../examples/coding-agent/) uses an ES module test with the same assertion.

Before advertising general availability, record trusted interactive results for both providers, including interrupted turns. Recheck against the release tarball and CI. Never publish real session payloads as demo material.
