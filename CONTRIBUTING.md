# Contributing to AgentEval

A first contribution can be a single failing test, a runnable example or a clearer error message. You can run the examples below without a model account or API key.

## Pick a task

Browse [good first issues](https://github.com/lokesh75-kank/agenteval/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) or [all help wanted](https://github.com/lokesh75-kank/agenteval/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22). Check the issue, comments and linked PRs for work in progress. A short comment describing what you plan to try helps others coordinate.

You can start even when the issue list is empty.

- [Report an agent failure](https://github.com/lokesh75-kank/agenteval/issues/new?template=failure_case.yml) with a fictional example. Choose **Needs a reproduction** if you have no code.
- [Reproduce a failure](docs/guide/failure-museum.md#contribute-a-failure-case) or pick a [report awaiting a reproduction](https://github.com/lokesh75-kank/agenteval/issues?q=is%3Aissue+is%3Aopen+%22Needs+a+reproduction%22+in%3Abody). Link your PR to the report so others can build on it.
- [Improve a check](#improve-a-check) or [share a project integration](#share-a-check-from-your-project).

## Improve a check

Add a test for a failure that escapes detection and a passing case for legitimate behavior. Keep the expected behavior fixed while you change the check. Link the report or explain the gap in your PR.

For a new public API or a larger change, share a small example in an issue first. If you're stuck, post the command, what you expected and the sanitized output. Follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Share a check from your project

Try the [Vitest example](examples/vitest/) in a separate checkout. Adapt one check to your project and verify that a deliberate mistake fails. If you want to [share a working integration](https://github.com/lokesh75-kank/agenteval/issues/new?template=integration.yml), link to a public revision with a command others can run. Mark experiments as experiments. Use synthetic data and leave out private traces and reports.

We count each independent repository once when its default branch contains a working check for that project. A maintainer should be able to reproduce a pass and an intentional failure at a specific revision. Dependency declarations, pending pull requests and standalone trials are tracked separately. We record automated CI use as a subset. A public listing is optional.

[Try the CI templates](docs/guide/github-actions.md) · [Share a synthetic failure](https://github.com/lokesh75-kank/agenteval/issues/new?template=failure_case.yml)

## Evidence for behavior changes

Describe the developer problem and the smallest way to reproduce it. Include the relevant versions, command, expected result and observed result. For a new evaluation check, show both outcomes under the same rule.

| Case | What to verify |
|---|---|
| Known failure | The expected assertion fails for the intended reason. A missing fixture or command error cannot establish this. |
| Corrected control | The same check passes after correcting the behavior. |
| Incomplete evidence | If a required result is missing or skipped, show how the report distinguishes that from a verified pass. |

For example, if a run completes one test, a claim of twelve passes should fail and a claim of one should pass. Keep the test suite fixed. Label scripted claims clearly and limit conclusions to the evidence collected.

## Run your first check

Use Git, Node.js 20 or newer and pnpm 10. Check with `node --version` and `pnpm --version`. The coding demo runs on macOS or Linux. [Fork the repository](https://github.com/lokesh75-kank/agenteval/fork), then replace YOUR-USERNAME with your GitHub username.

```sh
git clone https://github.com/YOUR-USERNAME/agenteval.git
cd agenteval
git remote add upstream https://github.com/lokesh75-kank/agenteval.git
git switch -c my-first-change
pnpm install --frozen-lockfile
pnpm build
node examples/verify-fix.mjs
```

Expect `FAILED`, `UNVERIFIED`, then `PASSED`. The script reproduces a broken function, a changed test and a real fix in temporary copies. The script itself exits 0 when all three match.

### Make one assertion fail

Run these commands separately from the repository root. They use the local build and saved recordings.

```sh
d=examples/evaluation/langgraph
node dist/cli/index.js eval "$d/check.yaml" --format langgraph --traces "$d/recordings.json"
node dist/cli/index.js eval "$d/check.yaml" --format langgraph --traces "$d/no-lookup.json"
```

The first command exits 0. The second exits 1 because the trace has the right answer but lacks `lookup_policy`. Compare the two recordings with [the scenario](examples/evaluation/langgraph/check.yaml). Rebuild with `pnpm build` after changing CLI source. If you see no matching trace, compare `input.user_message` with the recorded user message, including punctuation and spaces.

## Test your change

| Area | Focused check from the repository root |
|---|---|
| One TypeScript file | `pnpm exec vitest run src/metrics/metrics.test.ts` (substitute your test path) |
| Trace adapters | `pnpm exec vitest run src/ingest` |
| Packaged examples | `pnpm build && node launch/check-examples.mjs` |
| Documentation | `pnpm docs:dev` to preview, then `pnpm docs:build` |
| Python bridge | With Python 3.11 in a virtual environment, run `python -m pip install -e ./python pytest` and `python -m pytest python/tests -q` |

For behavior changes, add a regression test and check that it fails before your fix. Keep fixtures small and deterministic. Match the surrounding TypeScript style, avoid unnecessary `any` and inject dependencies where possible.

Run the full engine checks before submitting code.

```sh
pnpm build
pnpm typecheck
pnpm lint
pnpm test
node launch/check-examples.mjs
```

## Open a pull request

1. Review `git diff` and `git status --short`. Keep the change focused. Use synthetic data. Remove credentials, personal information, raw session logs and generated reports.
2. Stage the specific files you changed, commit them and run `git push -u origin HEAD`.
3. The default branch is protected. Open a PR from your fork into `lokesh75-kank/agenteval:main`. Use a draft if you want early feedback. Include the problem, the change and the commands you ran. Use `Closes #123` for a complete fix or `Refs #123` for part of a larger task.
4. Check the CI results. If a check fails, open its log and reproduce that command locally. Push follow-up commits to the same branch. A maintainer reviews and squash-merges accepted PRs. Releases happen separately.

## Find the relevant code

| Path | Responsibility |
|---|---|
| `src/core/`, `src/assertions/` | Trace types, scenario loading, validation and execution |
| `src/ingest/`, `src/adapters/` | Third-party recordings, replay and subprocesses |
| `src/coding/` | Hooks, managed trials and independent verification |
| `src/grounding/`, `src/metrics/` | Citation and retrieval checks |
| `src/judge/`, `src/llm/` | Optional model-based evaluation |
| `src/report/`, `src/cli/`, `src/mcp/` | Reports and entry points |
| `test/`, `examples/`, `bench/` | Integration tests, runnable examples and benchmarks |

## Add a trace adapter

1. Start from [the LangGraph transform](src/ingest/langgraph.ts). Document the source format and version. Implement a pure `<format>ToTrace(raw: unknown): AgentTrace` in `src/ingest/<format>.ts` using [the trace contract](src/core/trace.ts).
2. Preserve tool order and available evidence. Handle partial or malformed input without throwing or inventing missing results. Add a synthetic success case and a malformed case to [the ingest tests](src/ingest/ingest.test.ts).
3. Re-export the function from **both** [the ingest module](src/ingest/index.ts) and [the package entry point](src/index.ts). Document the mapping and its limits in the README.
4. If the issue includes CLI support, update the format help, loader and errors in `src/cli/index.ts`. Use [the LangGraph CLI test](test/cli-langgraph.test.ts) as a reference for replay coverage.

## Share a reproducible failure

For a runnable Museum entry, start from a synthetic example. Include the task, the smallest input that reproduces it, the check that catches it, and a corrected control. Mark scripted failures explicitly. Test both outcomes from a clean directory. A contributor should be able to check the result without access to your account.

Use the [issue chooser](https://github.com/lokesh75-kank/agenteval/issues/new/choose) for bug reports, proposed failure cases and [adapter requests](https://github.com/lokesh75-kank/agenteval/issues/new?template=new_adapter.yml). Report security issues [privately](SECURITY.md). Only run trusted project configurations and verification commands.

## Releasing (maintainers)

Both registries publish from CI via trusted publishing (OIDC); there are no
release tokens to manage. A release is:

1. Open a version-bump PR: bump `package.json` (engine) or
   `python/pyproject.toml` (Python bridge), update `CHANGELOG.md`, merge it.
2. Tag the merge commit and push the tag:
   - engine (npm `agenteval-core`): `git tag v<version> && git push origin v<version>`
   - Python bridge (PyPI `agenteval-python`): `git tag py-v<version> && git push origin py-v<version>`
3. `.github/workflows/release.yml` verifies the tag matches the manifest
   version, runs the tests, publishes to the registry, and creates a GitHub
   Release with generated notes.

Versioning follows [SemVer](https://semver.org/): patch for fixes, minor for
backward-compatible features, major for breaking changes (pre-1.0, minors may
still break). Release when `main` has something users should have; not every
merge needs a release. Tags matching `v*` and `py-v*` are restricted to
maintainers.

## License

By contributing you agree your contributions are licensed under the project's
[MIT License](./LICENSE).
