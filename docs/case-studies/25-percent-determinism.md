# One receipt, four attempts, three prompts

A browser agent tried to retrieve a property tax receipt from a municipal portal four times. **One attempt passed the checks.** It was also the only attempt where the prompt included a payment identifier, known as a challan.

That difference matters. If the agent starts with a payment identifier, it may be able to look up a receipt directly. A customer who only knows their assessment number could face a different path through the site.

## What the recordings show

We reviewed [four redacted traces](https://github.com/lokesh75-kank/agenteval/blob/main/case-studies/web-agent-property-tax/traces.json) from a private autonomous browser agent. The task had a common goal, but the user supplied three different prompts.

| Attempt | Request | Tool calls | Recorded outcome |
|---|---|---:|---|
| 1 | Retrieve a receipt by assessment number | 14 | The agent reported seeing only the homepage. |
| 2 | Repeat the first request verbatim | 15 | The agent reported that the page stopped responding. |
| 3 | Download a PDF with the assessment and payment identifiers | 4 | The agent reported finding receipt details. |
| 4 | Download a PDF with the assessment number alone | 6 | The agent reported that the page stopped responding. |

Only attempts 1 and 2 repeat an identical prompt. Both failed, for different reported reasons. Attempts 3 and 4 raise a useful follow-up question. How often can the agent find a receipt when the user omits the payment identifier?

## How the replay works

The [evaluation script](https://github.com/lokesh75-kank/agenteval/blob/main/case-studies/web-agent-property-tax/evaluate.ts) feeds each recording to the same two assertions in order. The first looks for a receipt-related term in the final text or a tool input. The second rejects failure language in the final text.

```yaml
asserts:
  - kind: output_contains_one_of
    options: [receipt details, challan, receipt_details]
  - kind: text_does_not_contain
    patterns: [stopped responding, "No Dues", goal not met]
```

These checks can catch a reported failure. They cannot independently prove that the agent downloaded a PDF, verified the assessment or delivered the right receipt. A tool input alone could contain the required term. For a stronger test, inspect the downloaded file and compare its identifiers with the requested account.

## Reproduce the result offline

After installing dependencies in the [repository](https://github.com/lokesh75-kank/agenteval), run the following commands. The script reads the saved recordings and makes no live portal requests.

```bash
pnpm build
pnpm exec tsx case-studies/web-agent-property-tax/evaluate.ts
```

```text
[FAIL] property-tax-receipt  (determinism 25%, 1/4 runs)
[FAIL] Summary: 0/1 scenarios passed | overall determinism 25.0%
```

The script groups the four recordings by goal. Its threshold is 50%, so the scenario fails. The report uses the standard label `determinism`. Here **25% is the observed pass rate across the mixed prompts**. Four attempts with different inputs cannot establish a general success rate or repeatability for a single input.

The normal `agenteval eval --traces` command groups by exact `input.user_message`. To measure prompt-specific repeatability, create one scenario for each of the three messages and collect more attempts for each. Keep the agent version and starting conditions fixed, and record when an external service fails.

## Try a controlled example

The [support agent demo](../guide/getting-started) repeats the same cancellation question three times without any API keys. Its deliberately varied answers show how one attempt can pass while the other two miss a required instruction.
