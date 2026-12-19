---
title: Test an AI support agent in your browser
description: Three replies, three knowledge base lookups, one useful answer. Fix two scripted replies and see the AgentEval checks change. No API key or installation required.
head:
  - [meta, { property: og:title, content: "Three lookups. One useful answer." }]
  - [meta, { property: og:image, content: "https://lokesh75-kank.github.io/agenteval/assets/report-screenshot.png" }]
  - [meta, { property: og:description, content: "Can you fix the two failing replies without changing the checks? Try the AgentEval support demo." }]
---

<script setup>
import Demo from './Demo.vue'
</script>

# Three lookups. One useful answer.

A customer asks **“How do I cancel my subscription?”** The agent searched the knowledge base on all three attempts. Which replies tell the customer where to click?

<Demo />

## What the checks miss

The demo expects a `search_kb` call and the phrase `Settings > Billing`. A helpful paraphrase such as “Open Billing under Settings” would fail the phrase check. A reply with the right phrase and an invented fee could pass. Choose checks that match the mistakes your users experience.

This page simulates those two checks in your browser with the scripted JavaScript demo answers. It sends no replies to a model. The CLI runs the full suite and generates an HTML report with all nine attempts.

**[Run the same demo locally with JavaScript or Python →](./getting-started#try-the-demo-without-api-keys)**

[See the source on GitHub](https://github.com/lokesh75-kank/agenteval) · [Suggest a check for your own use case](https://github.com/lokesh75-kank/agenteval/issues/new?template=feature_request.yml)
