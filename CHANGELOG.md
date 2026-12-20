# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/), and the project aims to follow
[Semantic Versioning](https://semver.org/).

## [0.6.0] — release candidate

- Run a local coding verification demo in a temporary Git project. Keep the existing `init --demo` agent scaffold.
- Inspect suites with `doctor` and preview an optional coding policy with `setup`. A human or coding assistant can apply a reviewed selection without modifying CI.
- Verify Jest and pytest results alongside Vitest and Node TAP. Report exact counts per suite. Check an explicit count with `verify --claim tests-pass --passed N` and select a suite with `--suite ID`.
- Use `verify --json -` for structured stdout. File output and older policy formats remain supported.

## Python [0.2.0] — release candidate

- Pin the Python CLI to agenteval-core 0.6.0. Keep the existing Python adapter API and Node.js 20 minimum. Publish only after the npm package is available and tested.

## [0.5.0]

- Inspect local evaluation setup with `doctor` and `doctor --json`.
- Check explicit test claims against independent TAP or Vitest counts in `verify` and managed Codex or Claude Code runs. Match named test commands to the policy and flag conflicting test counts.
- Export an optional local SVG badge and HTML report for a clean Git revision.

## [0.4.1]

- Include offline examples for a protected test change, LangGraph replay, repeated OpenAI Agents SDK responses and Claude document citations in the npm package.
- Show failed attempts after the first run in terminal and HTML reports. Compute grounding across runs and exclude errored runs and empty citation checks. Scenario thresholds and JSON output are unchanged.
- Explain how to recover when a protected file changes during a coding trial.
- Link the examples from the README, documentation index and assistant integration instructions.

## [0.4.0]

### Added

- Replay LangGraph node updates and checkpoint histories through `langgraphToTrace` or `agenteval eval --format langgraph`. Thanks to [@kkkhs](https://github.com/kkkhs) for the original adapter.

- Preview local project hooks and isolated CLI trials for Codex and Claude Code.
- Add independent verification with required or advisory checks, sanitized HTML and JSON reports and a GitHub Actions example.

### Changed

- Reject invalid assertion shapes and regular expressions before invoking the agent. CLI evaluations now require unique IDs and at least one scenario.
- Fail baseline checks on missing scenarios and invalid tolerances. Validate discovered replay configurations and preserve thresholds and sample counts in reports.
- A missing trace now fails even at a zero pass threshold.
- Fix MCP startup through npm executable links and reject errored traces when evaluating assertions.
- Refresh the quickstart and clarify that the four browser attempts used three distinct prompts.

## [0.3.2] - 2026-08-31

### Changed
- Refreshed the agent-facing docs shipped in the package: `llms.txt` and
  `AGENTS.md` now cover the Python bridge (`agenteval-python`), the subprocess
  command adapter, YAML config, and `eval --traces`, with an integration-path
  chooser for AI coding assistants.
- README: current status/badges, subprocess and Python adapter paths,
  contributing section, and a link to the new case-study writeup
  (`docs/case-studies/25-percent-determinism.md`).

## [0.3.1] - 2026-08-31

### Changed
- Cleaned `bin` paths in package.json (npm publish warning).
- Releases now publish from CI via trusted publishing (OIDC + provenance)
  for both npm and PyPI; every release gets a GitHub Release. First npm
  release through the automated pipeline.

## [0.3.0] - 2026-08-31

The Python-bridge release: the engine becomes language-agnostic and the
`agenteval-python` package ships to PyPI (its own versions start at 0.1.0).

### Added
- **Command adapter**: run any agent, in any language, as a subprocess.
  `adapter: { command, args }` in the config; the engine writes `AgentInput`
  JSON to stdin and reads an `AgentTrace` back from stdout. Failures (bad
  JSON, non-zero exit, spawn error, timeout) become errored runs, not crashes.
- **Declarative YAML config**: `agenteval.config.yaml` as an alternative to
  `agenteval.config.mjs` for command-adapter setups; no JS required.
- **`agenteval eval --traces <file>`**: score pre-recorded traces with no
  agent run (`--format traces | otel | langsmith`). Each scenario replays as
  many runs as it has matching traces, so determinism is measured from what
  was actually collected. A config without an adapter is valid here.
- **Replay adapter** (`replayAdapter`, `replayRunCount`) exported for doing
  the same from code.
- **`agenteval init --demo-python`**: scaffolds a working Python demo agent
  (round-robin flaky, like the JS demo) plus a YAML config.
- **Python package** (`python/`, published as `agenteval-python`): the
  `agenteval` CLI as a passthrough to the pinned npm engine via npx, an
  `@agenteval.adapter` decorator speaking the subprocess protocol, `Trace` /
  `ToolCall` / `Citation` dataclasses, and `write_traces()`.
- CI: `python-bridge` job running the Python demo end to end.

## [0.2.0] - 2026-08-08

### Added
- **Test configuration section in the HTML report**: runs per scenario, scenario
  pass threshold, LLM-judge usage, and generator version are now recorded in the
  report itself, so a reviewer can audit what was tested without access to the
  invocation. `SuiteReport` gains an optional `config` field (recorded by
  `runSuite`); reports without it (e.g. hand-built) render unchanged.

### Changed
- **Determinism-first default**: `runs` now defaults to 3 (was 1), matching the
  scaffolded configs and the 2-of-3 default pass threshold. Pass `runs: 1`
  explicitly for a single-shot check.
- **Judge ties fail closed**: without an explicit `passThreshold`, the
  LLM-judge now requires a strict majority of votes - an even split fails.
  An explicit `passThreshold` keeps inclusive (`>=`) semantics, so `1.0`
  still means "unanimous".

## [0.1.1] - 2026-06-21

### Added
- `case-studies/web-agent-property-tax/` - real-agent validation: four recorded runs
  of an autonomous web agent on the same task scored at 25% determinism (1/4).
- `CHANGELOG.md` and `CONTRIBUTING.md`.

### Changed
- Trimmed the published package (source maps excluded): ~328KB -> ~113KB.
- Reframed reporting language as "audit-ready" (no implication of certified compliance).
- Scrubbed internal implementation references from public source comments.

## [0.1.0] - 2026-06-20

Initial public release.

### Added
- **Core**: `AgentAdapter` + `AgentTrace` contracts (wrap any agent), N-of-M
  determinism/flakiness runner (`runScenario`, `runSuite`), YAML scenario loader.
- **Assertions**: 14 kinds (tool-call, text, recall, grounding, refusal).
- **Grounding**: uncited-claim detection, citation parsing/resolution, quote
  matching, cross-section coherence; `GENERIC_PRESET` and `REGULATED_PRESET`.
- **Judge**: optional LLM-as-judge with self-consistency voting; fails closed.
- **LLM clients**: provider-agnostic Anthropic and Google clients (optional peer
  deps, lazy-loaded) plus cost estimation.
- **Ingest**: map OpenTelemetry and LangSmith traces into `AgentTrace`.
- **Reports**: console scorecard, JSON, and a self-contained audit-ready HTML report.
- **CLI**: `agenteval run | baseline | check | init`.
- **MCP server**: `evaluate_agent`, `check_grounding`, `get_report` tools.
- **Benchmark**: starter regulated scenario set from public-domain US regulatory text (eCFR/FDA).

[0.3.2]: https://github.com/lokesh75-kank/agenteval/releases/tag/v0.3.2
[0.3.1]: https://github.com/lokesh75-kank/agenteval/releases/tag/v0.3.1
[0.3.0]: https://github.com/lokesh75-kank/agenteval/compare/v0.1.1...v0.3.1
[0.2.0]: https://github.com/lokesh75-kank/agenteval/compare/v0.1.1...v0.3.1
[0.1.1]: https://github.com/lokesh75-kank/agenteval/releases/tag/v0.1.1
