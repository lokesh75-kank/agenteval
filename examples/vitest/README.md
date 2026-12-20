# Replay three saved answers in one Vitest test

The refund agent must call `lookup_policy` with the refund topic and mention 30 days in every answer. The fixtures are synthetic. No API keys, model calls or assistant hooks are needed.

## Try it in a clean project

From this directory in a source checkout, use Git, npm and Node.js 22.12+ on macOS or Linux.

```sh
project="$(mktemp -d)"
cp refund.test.mjs check-count.mjs agenteval.coding.yaml "$project/"
cd "$project"
git init -q
echo node_modules/ > .gitignore
npm init -y
npm install --ignore-scripts --legacy-peer-deps --save-dev --save-exact agenteval-core@0.5.0 vitest@4.1.12
npx vitest run refund.test.mjs
node check-count.mjs 1
```

The temporary project uses `--legacy-peer-deps` because npm 10.9.3 can fail with `edgesOut` while resolving optional Vitest peers. Keep the flag local to this demo. In an existing Vitest project, install only `agenteval-core` using your usual dependency settings.

Expect `MATCH  reported 1, verified 1` and exit 0. Try a wrong count separately.

```sh
node check-count.mjs 12
```

Vitest still passes. The count check prints `MISMATCH  reported 12, verified 1` and exits 1. To see an assertion fail, change the second answer to “The refund window is 90 days.” Run `npx vitest run refund.test.mjs` again and look for `Trace 2 failed text_contains`.

## Use it in a project

Copy just `refund.test.mjs` into your Vitest suite and install `agenteval-core` as a dev dependency. Replace the examples with sanitized traces for a single user message. Update the expected tool arguments and answer pattern. Keep one bad trace around locally to check that CI goes red.

For a separate count check, review the YAML and script before copying them to the Git root. Adjust the test path and protected files. The script expects one required suite named `refund`. It compares a supplied positive integer with a fresh run on disk. It never reads a session or invokes an assistant. Only use it in a trusted checkout.

[Verification policy](https://lokesh75-kank.github.io/agenteval/guide/coding-agents.html#set-the-verification-policy) · [Share a public reproduction](https://github.com/lokesh75-kank/agenteval/issues/new?template=integration.yml)
