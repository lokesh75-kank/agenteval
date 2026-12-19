import { mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { inspectProject } from './doctor.js';

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'ae-doctor-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('gives an empty project a read-only next step', () => {
  expect(inspectProject(root).steps.join(' ')).toContain('agenteval init --help');
  expect(readdirSync(root)).toEqual([]);
});

it('suggests scenarios from known dependencies without loading modules or running commands', () => {
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { '@langchain/langgraph': 'private' } }));
  writeFileSync(join(root, 'agenteval.config.mjs'), "throw new Error('private')");
  writeFileSync(join(root, 'agenteval.coding.yaml'), 'checks: [{id: lint, kind: command, command: private}]');
  const before = readdirSync(root);
  const info = inspectProject(root);
  expect(info.dependencies).toEqual(['@langchain/langgraph']);
  expect(info.steps.join(' ')).toMatch(/Replay.*required tap.*baseline/);
  expect(JSON.stringify(info)).not.toContain('private');
  expect(readdirSync(root)).toEqual(before);
});

it('skips linked files and malformed policies without echoing their contents', () => {
  writeFileSync(join(root, 'external'), '{"dependencies":{"@openai/agents":"private"}}');
  symlinkSync('external', join(root, 'package.json'));
  writeFileSync(join(root, 'agenteval.coding.yaml'), '[private');
  const info = inspectProject(root);
  expect(info).toMatchObject({ manifest: 'unchecked', policy: 'unchecked', dependencies: [] });
  expect(JSON.stringify(info)).not.toContain('private');
});
