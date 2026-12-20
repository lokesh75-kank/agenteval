// Run against a build or a clean installation: node launch/check-examples.mjs [package-dir]
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(process.argv[2] ?? '.');
const examples = join(root, 'examples');
const cli = join(root, 'dist/cli/index.js');
const cwd = mkdtempSync(join(tmpdir(), 'check-examples-'));

function run(args, status, env = {}) {
  const proc = spawnSync(process.execPath, args, {
    cwd, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60000,
  });
  if (proc.error) throw proc.error;
  assert.equal(proc.status, status, proc.stderr || proc.stdout);
  return proc.stdout;
}

function check(topic, sample, passing, count, detail) {
  const dir = join(examples, 'evaluation', topic);
  const scenario = join(dir, 'check.yaml');
  const args = topic === 'langgraph'
    ? ['eval', scenario, '--config', join(dir, 'ci.yaml'), '--format', topic,
      '--traces', join(dir, sample + '.json')]
    : ['run', scenario, '--config', join(dir, topic === 'claude' ? 'sample.mjs' : sample + '.mjs')];
  const output = join(cwd, topic + '-' + sample);
  const text = run([cli, ...args, '--json', output + '.json', '--html', output + '.html'],
    passing === count ? 0 : 1, { CITATION_CASE: sample });
  const page = readFileSync(output + '.html', 'utf8');
  const { scenarios } = JSON.parse(readFileSync(output + '.json', 'utf8'));
  assert.equal(scenarios.length, 1);
  assert.equal(scenarios[0].passingRuns, passing);
  assert.equal(scenarios[0].totalRuns, count);
  for (const rendering of [page, text]) {
    assert.ok(rendering.includes(detail), topic + ': missing ' + detail);
  }
  if (sample === 'missing') assert.ok(!page.includes('Grounding pass rate'));
  console.log(topic, sample, passing + '/' + count);
}

try {
  const demo = run([join(examples, 'verify-fix.mjs')], 0);
  assert.ok(readFileSync(join(root, 'README.md'), 'utf8').includes(demo.trim()));
  const claims = run([join(examples, 'verify-fix.mjs'), '--claims'], 0);
  assert.ok(readFileSync(join(root, 'README.md'), 'utf8').includes(claims.trim()));
  check('langgraph', 'recordings', 1, 1, 'refund');
  check('langgraph', 'no-lookup', 0, 1, 'lookup_policy');
  check('openai', 'sample', 2, 3, 'Run 2');
  check('openai', 'fixed', 3, 3, 'cancel');
  check('claude', 'valid', 1, 1, 'delivery');
  check('claude', 'fabricated', 0, 1, 'quote_matches_source');
  check('claude', 'missing', 0, 1, 'No document citations');

  const { citationAdapter } = await import(pathToFileURL(join(examples, 'evaluation/claude/adapter.mjs')).href);
  const response = async () => ({
    content: [{ type: 'text', text: 'Hi', citations: [{ document_index: 1, cited_text: 'Hi' }] }],
  });
  const input = { user_message: 'Greeting?' };
  for (const sources of [['Hi'], ['Hi', '  ']]) {
    await assert.rejects(citationAdapter(response, sources).run(input), /Missing quote or source/);
  }
  const trace = await citationAdapter(response, ['Hello', 'Hi there']).run(input);
  assert.equal(trace.citations[0].source, 'Hi there');
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
