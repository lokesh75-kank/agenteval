# Test OpenAI Agents SDK responses across repeated runs

A cancellation answer must include `Settings > Billing` every time. The offline example returns the right answer twice and sends the user to their profile once. Set `passThreshold: 1` to catch that one miss.

## Run three attempts without an API key

In an empty directory with Node.js 20 or later, run the flaky example and then the corrected version. The first command that runs a scenario intentionally exits 1.

```sh
npm install --save-dev agenteval-core
d=node_modules/agenteval-core/examples/evaluation/openai
npx agenteval run "$d/check.yaml" --config "$d/sample.mjs" --json attempts.json --html attempts.html
npx agenteval run "$d/check.yaml" --config "$d/fixed.mjs" --html fixed.html
```

```text
[FAIL] cancel  (determinism 67%, 2/3 runs)
       Run 2
       x text_contains: /Settings > Billing/ - expected final text to match /Settings > Billing/i
```

The fixed adapter passes 3/3 and exits 0. Open `attempts.html` for the failed assertion. In JSON, `scenarios[0].perRun` holds all attempts, including each trace. The score measures how often the check passed. Two different phrasings can both pass.

## Connect your agent

For a text agent, copy [adapter.mjs](https://github.com/lokesh75-kank/agenteval/blob/main/examples/evaluation/openai/adapter.mjs) into your project. It maps [RunResult.finalOutput](https://openai.github.io/openai-agents-js/guides/results/) to `finalText`. Structured outputs need an explicit mapping. This example checks answers only and leaves `toolCalls` empty.

```js
// agenteval.config.mjs
import { run } from '@openai/agents';
import { agent } from './agent.mjs';
import { answerAdapter } from './adapter.mjs';

export default {
  adapter: answerAdapter(run, agent),
  scenarios: './check.yaml',
  runs: 3,
  passThreshold: 1,
};
```

Copy [check.yaml](https://github.com/lokesh75-kank/agenteval/blob/main/examples/evaluation/openai/check.yaml) alongside the config and edit its prompt and assertion. With the SDK installed, credentials set and your own `agent` export, `npx agenteval run --html attempts.html` starts three live runs. These can cost money and invoke tools. Use test accounts and reset state between attempts.

[Fixture files](https://github.com/lokesh75-kank/agenteval/tree/main/examples/evaluation/openai) · [Assertion reference](../reference/assertions)
