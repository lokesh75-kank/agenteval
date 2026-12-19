# Check Claude citations against source text

Compare each quoted passage with the document you sent to Claude. A URL or document title alone is insufficient. The example adapter rejects missing evidence before AgentEval scores the quote.

## Run the three cases

Use an empty directory, Node.js 20 or later and a POSIX shell. The fixtures use the shape of Claude Messages text blocks with document citations. No API key is needed.

```sh
npm install --save-dev agenteval-core
d=node_modules/agenteval-core/examples/evaluation/claude
CITATION_CASE=valid npx agenteval run "$d/check.yaml" --config "$d/sample.mjs" --html valid.html
CITATION_CASE=fabricated npx agenteval run "$d/check.yaml" --config "$d/sample.mjs" --html fabricated.html
CITATION_CASE=missing npx agenteval run "$d/check.yaml" --config "$d/sample.mjs" --html missing.html
```

| Report | Expected result | Exit |
|---|---|---|
| `valid.html` | “Orders ship within two business days.” occurs in the policy. | 0 |
| `fabricated.html` | “Delivery is guaranteed by noon.” fails `quote_matches_source`. | 1 |
| `missing.html` | The adapter reports `No document citations`. | 1 |

## Map a Messages response

Copy [adapter.mjs](https://github.com/lokesh75-kank/agenteval/blob/main/examples/evaluation/claude/adapter.mjs) and [check.yaml](https://github.com/lokesh75-kank/agenteval/blob/main/examples/evaluation/claude/check.yaml) to your project. Supply a function that sends the prompt and returns the complete Messages response. Enable [document citations](https://platform.claude.com/docs/en/build-with-claude/citations) on the plain-text documents in that request.

```js
// agenteval.config.mjs
import { citationAdapter } from './adapter.mjs';
import { send, documents } from './support-agent.mjs';

export default { adapter: citationAdapter(send, documents), scenarios: './check.yaml', runs: 1 };
```

`documents` is the array of original source strings in request order. The adapter pairs `ref.cited_text` with `documents[ref.document_index]`. The resulting trace includes entries like this one.

```json
{ "quote": "Orders ship within two business days.", "source": "Orders ship within two business days." }
```

The assertion checks verbatim or near-verbatim overlap. It cannot tell whether the answer follows from the source. It also allows zero checkable pairs, so the adapter rejects missing citations, blank quotes and missing source bodies. Review reports locally before sharing them.

[Fixture files](https://github.com/lokesh75-kank/agenteval/tree/main/examples/evaluation/claude) · [Grounding assertions](../reference/assertions)
