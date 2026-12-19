// Smoke-test the public packages from outside the development checkout.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const entry = JSON.parse(readFileSync(process.argv[2] ?? 'server.json', 'utf8'));
const [pkg] = entry.packages;
assert.equal(entry.name, 'io.github.lokesh75-kank/agenteval');
assert.equal(pkg.identifier, 'agenteval-core');
assert.equal(pkg.version, entry.version);
assert.equal(pkg.transport.type, 'stdio');
assert.equal(pkg.runtimeHint, 'npx');
const flags = pkg.runtimeArguments.flatMap(arg => arg.value ? [arg.name, arg.value] : [arg.name]);
const args = [...flags, pkg.identifier + '@' + pkg.version, ...pkg.packageArguments.map(arg => arg.value)];
assert.deepEqual(args, ['--yes', '--package', '@modelcontextprotocol/sdk@1.32.3',
  '--package', 'agenteval-core@' + entry.version, 'agenteval-mcp']);

const cwd = mkdtempSync(join(tmpdir(), 'mcp-check-'));
const client = new Client({ name: 'registry-smoke', version: '1.0.0' });
const transport = new StdioClientTransport({
  command: pkg.runtimeHint, args, cwd,
  env: { PATH: process.env.PATH, HOME: cwd, npm_config_cache: join(cwd, 'cache'), npm_config_ignore_scripts: 'true' },
});
try {
  await client.connect(transport);
  const names = (await client.listTools()).tools.map(tool => tool.name).sort();
  assert.deepEqual(names, ['check_grounding', 'evaluate_agent', 'get_report']);
  for (const answer of ['30 days', 'unknown']) {
    const result = await client.callTool({ name: 'evaluate_agent', arguments: {
      trace: { input: { user_message: 'Refund window?' }, finalText: answer, toolCalls: [] },
      asserts: [{ kind: 'text_contains', pattern: '30 days' }],
    } });
    assert.equal(JSON.parse(result.content[0].text).pass, answer === '30 days');
  }
  console.log('Public MCP smoke passed', entry.version, names);
} finally {
  await client.close();
  rmSync(cwd, { recursive: true, force: true });
}
