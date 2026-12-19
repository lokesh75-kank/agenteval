# Property tax receipt replay

One of four recorded attempts met the receipt checks. The browser agent had the same goal each time, but the [traces](./traces.json) contain **three different prompts**. Only the passing attempt included a payment identifier (challan).

| Attempt | Prompt variant | Result |
|---|---|---|
| 1 | Retrieve by assessment number | Homepage only |
| 2 | Identical to attempt 1 | Page stopped responding |
| 3 | Download PDF with a payment identifier | Receipt details reported |
| 4 | Download PDF without the payment identifier | Page stopped responding |

## Replay the recordings

From the repository root, with dependencies installed, run the following commands.

```bash
pnpm build
pnpm exec tsx case-studies/web-agent-property-tax/evaluate.ts
```

The [script](./evaluate.ts) reads the redacted recordings in order and writes [report.html](./report.html). No portal access or model credentials are required.

```text
[FAIL] property-tax-receipt  (determinism 25%, 1/4 runs)
[FAIL] Summary: 0/1 scenarios passed | overall determinism 25.0%
```

The script pools attempts by goal and requires at least 50% to pass. The report’s 25% measures the fraction of these four recordings that passed. Only the first two prompts were identical. The standard CLI replay groups attempts by exact user message instead.

The checks look for receipt terms in the final text or tool arguments and reject failure phrases in the final text. They do not inspect a PDF. See the [case study](../../docs/case-studies/25-percent-determinism.md) for limitations and stronger follow-up tests.
