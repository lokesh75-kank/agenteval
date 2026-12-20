# Verify a coding fix offline

Run `npx agenteval-core demo` to check a scripted “All tests passed” claim. For the same edits without claim detection, follow the offline example below.

The scripted assistant says “Fixed.” The function still returns 1. The test expects 42.

Install `agenteval-core` in an empty directory with Node.js 20 or later and Git on macOS or Linux. After installation the reproduction uses no network, account or model.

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

Each attempt starts from the same files. The example runs the real CLI with a local script in place of the provider. The first attempt leaves the bug in place. The second changes the expected answer to 1. The last changes only the function.

The managed runner records the protected files **before** the edit. Changing the test invalidates the evidence, even if that edited test would pass. A standalone `agenteval verify` run after an edit has no earlier copy to compare against.

The example checks each exit code and both report formats, then deletes the temporary project. The example itself exits 0 if all three outcomes match. A pass only covers the configured checks.

[Reproduction script](https://github.com/lokesh75-kank/agenteval/blob/main/examples/verify-fix.mjs) · [Test and policy](https://github.com/lokesh75-kank/agenteval/tree/main/examples/coding-agent) · [Use a signed-in assistant](./coding-agents)
