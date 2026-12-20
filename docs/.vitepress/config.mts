import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'AgentEval',
  description:
    'Replay agent traces, test tool calls and citations, and verify coding changes in CI.',
  base: '/agenteval/',
  lastUpdated: true,
  sitemap: { hostname: 'https://lokesh75-kank.github.io/agenteval/' },
  head: [['link', { rel: 'alternate', type: 'text/plain', href: '/agenteval/llms.txt', title: 'AgentEval documentation index' }]],
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'Reference', link: '/reference/assertions' },
      { text: 'Case study', link: '/case-studies/25-percent-determinism' },
    ],
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Interactive demo', link: '/guide/demo' },
          { text: 'Getting started', link: '/guide/getting-started' },
          { text: 'Skill for coding assistants', link: '/guide/agent-skill' },
          { text: 'Coding agents (preview)', link: '/guide/coding-agents' },
          { text: 'Guided setup', link: '/guide/guided-setup' },
          { text: 'GitHub Actions templates', link: '/guide/github-actions' },
          { text: 'Core concepts', link: '/guide/concepts' },
        ],
      },
      {
        text: 'Examples',
        items: [
          { text: 'AgentEval with Vitest', link: '/guide/vitest' },
          { text: 'Promptfoo vs AgentEval', link: '/guide/promptfoo' },
          { text: 'LangChain AgentEvals vs AgentEval', link: '/guide/langchain-agentevals' },
          { text: 'Verify a coding fix offline', link: '/guide/verify-fix' },
          { text: 'Replay LangGraph traces in CI', link: '/guide/langgraph-replay' },
          { text: 'Test OpenAI Agents SDK responses', link: '/guide/openai-agents' },
          { text: 'Check Claude citations', link: '/guide/claude-citations' },
          { text: 'AI Failure Museum', link: '/guide/failure-museum' },
        ],
      },
      {
        text: 'Reference',
        items: [
          { text: 'Assertions', link: '/reference/assertions' },
          { text: 'Configuration and CLI', link: '/reference/config' },
        ],
      },
      {
        text: 'Case studies',
        items: [
          {
            text: 'Four web agent attempts',
            link: '/case-studies/25-percent-determinism',
          },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/lokesh75-kank/agenteval' }],
    editLink: {
      pattern: 'https://github.com/lokesh75-kank/agenteval/edit/main/docs/:path',
      text: 'Edit this page on GitHub',
    },
    footer: {
      message: 'Released under the MIT License.',
    },
    search: { provider: 'local' },
  },
});
