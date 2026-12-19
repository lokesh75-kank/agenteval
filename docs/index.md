---
layout: home

hero:
  name: AgentEval
  text: Will your agent pass again?
  tagline: Run a task several times. Check the answers, tool calls and citations. See which attempts passed and why.
  actions:
    - theme: brand
      text: Try it in your browser
      link: /guide/demo
    - theme: alt
      text: Install locally
      link: /guide/getting-started
    - theme: alt
      text: Coding agents (preview)
      link: /guide/coding-agents
    - theme: alt
      text: GitHub
      link: https://github.com/lokesh75-kank/agenteval

features:
  - title: Measure repeatability
    details: Run the same scenario three times. AgentEval reports the fraction of attempts that met your checks.
  - title: Use existing traces
    details: Replay recorded attempts from OpenTelemetry or LangSmith without calling a model again.
  - title: Check the evidence
    details: Test whether the agent called the right tools and whether its citations match the sources you provide.
  - title: Review a change
    details: Open a self-contained HTML report or compare a fresh run with a saved baseline in CI.
---

## One cancellation question, three answers

Each demo trace records a policy lookup. Only one answer tells the customer to go to **Settings > Billing**. The other two miss a required step.

![The demo report shows a 1/3 cancellation pass rate and two passing scenarios](./assets/report-screenshot.png)

[Try it with JavaScript or Python](./guide/getting-started) without API keys, or [replay four real browser agent attempts](./case-studies/25-percent-determinism).
