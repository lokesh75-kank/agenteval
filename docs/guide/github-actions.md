---
title: Verify coding assistant changes with GitHub Actions
description: Copy a tested CI step or a full workflow to run an independent test suite and inspect the evidence for a failing change.
---

# Verify changes in GitHub Actions

Add an independent check to an existing trusted Node project. These templates use the CLI installed from your lockfile. They need no model account, provider key or assistant session. Copy and review the YAML yourself. Guided setup leaves workflows untouched.

## Reproduce a failure first

Use a disposable Git repository. Install Node.js 20 or later and npm. Keep `node_modules/` in `.gitignore`. The example uses the published v0.5.0 engine.

```sh
npm init -y
npm install --save-dev --save-exact agenteval-core@0.5.0
```

Create `answer.test.cjs` with this check.

```js
const test = require('node:test');
const assert = require('node:assert/strict');
test('returns the answer', () => assert.equal(require('./answer.cjs')(), 42));
```

Create `agenteval.coding.yaml` at the root.

```yaml
protect: [agenteval.coding.yaml, answer.test.cjs]
checks:
  - id: answer
    kind: tap
    command: node
    args: [--test, --test-reporter=tap, answer.test.cjs]
```

Write the implementation and check it. Then introduce a regression. Run these commands separately so you can inspect the last exit code.

```sh
echo 'module.exports = () => 42' > answer.cjs
npx agenteval verify
echo 'module.exports = () => 1' > answer.cjs
npx agenteval verify
```

Expect one pass and exit 0, then one failure and exit 1. Restore 42 before committing. In your own project use a real regression test and review the policy. Verification checks the current files. It does not detect edits made before this run or prove an assistant made a specific claim.

## Add a step to an existing workflow

Put this after installing your project dependencies. The step writes a summary even on failure and preserves the CLI exit code.

<<< ../../examples/github-actions/verify-step.yml{yaml}

## Start with a complete workflow

Copy the following to `.github/workflows/verify.yml`. Commit the lockfile and policy. Replace the install step if your trusted project needs a different package manager or build step. For pytest in the v0.6.0 candidate, also install Python, pytest and the project’s Python dependencies before verification.

<<< ../../examples/github-actions/verify.yml{yaml}

Review the artifact contents before sharing. Use a permanent link to the checked revision when [sharing a working integration](https://github.com/lokesh75-kank/agenteval/issues/new?template=integration.yml). The example keeps artifacts for seven days. For untrusted changes use isolated runners without credentials and review edits to tests and policy separately.

[Verification policy](./coding-agents#set-the-verification-policy) · [Reported Vitest counts](./vitest#check-how-many-tests-passed-in-ci)
