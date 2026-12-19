// Produce a candidate from the reviewed package version. Do not publish it
// until the *published* package matches and a registry client has started it.
import { readFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const registry = {
  $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
  name: pkg.mcpName,
  title: 'AgentEval',
  description: 'Test LLM agent traces, check tool calls and citations, and render HTML evaluation reports.',
  websiteUrl: 'https://lokesh75-kank.github.io/agenteval/',
  repository: { url: pkg.homepage.split('#')[0], source: 'github' },
  version: pkg.version,
  packages: [{
    registryType: 'npm',
    identifier: pkg.name,
    version: pkg.version,
    transport: { type: 'stdio' },
    runtimeHint: 'npx',
    // Clients append identifier@version after runtime arguments. Consume
    // that as an npx package, then explicitly select the MCP executable.
    runtimeArguments: [
      { type: 'named', name: '--yes' },
      { type: 'named', name: '--package', value: '@modelcontextprotocol/sdk@1.32.3' },
      { type: 'named', name: '--package' },
    ],
    packageArguments: [{ type: 'positional', value: 'agenteval-mcp' }],
  }],
};
console.log(JSON.stringify(registry, null, 2));
