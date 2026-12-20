import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const dirs: string[] = [];
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'agenteval-cli-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'scenarios'));
  writeFileSync(
    join(dir, 'scenarios/one.yaml'),
    'id: one\ninput: {user_message: hi}\nasserts: [{kind: text_contains, pattern: yes}]',
  );
  writeFileSync(
    join(dir, 'traces.json'),
    JSON.stringify([{ input: { user_message: 'hi' }, finalText: 'yes', toolCalls: [] }]),
  );
  return dir;
}
function cli(dir: string, args: string[]) {
  return spawnSync(
    process.execPath,
    ['--import', createRequire(import.meta.url).resolve('tsx'), resolve('src/cli/index.ts'), ...args],
    { cwd: dir, encoding: 'utf8' },
  );
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('CLI trace loading', () => {
  it('reports malformed trace JSON without printing its contents', () => {
    const dir = fixture();
    const sentinel = 'SENTINEL_TRACE_BODY_MUST_NOT_LEAK';
    writeFileSync(join(dir, 'traces.json'), `[{"input": "${sentinel}",]`);
    const result = cli(dir, ['eval', 'scenarios', '--traces', 'traces.json', '--json', 'report.json']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('traces.json');
    expect(result.stderr).toMatch(/JSON syntax/i);
    expect(result.stdout).not.toContain(sentinel);
    expect(result.stderr).not.toContain(sentinel);
    expect(result.stderr).not.toMatch(/SyntaxError|Unexpected token|\n\s+at /);
    expect(existsSync(join(dir, 'report.json'))).toBe(false);
  });

  it('keeps the existing error for valid JSON with the wrong structure', () => {
    const dir = fixture();
    writeFileSync(join(dir, 'traces.json'), JSON.stringify({ runs: [] }));
    const result = cli(dir, ['eval', 'scenarios', '--traces', 'traces.json']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Traces file must be a JSON array');
  });

  it('still replays valid traces', () => {
    const dir = fixture();
    const result = cli(dir, ['eval', 'scenarios', '--traces', 'traces.json', '--json', 'report.json']);
    expect(result.status).toBe(0);
    expect(existsSync(join(dir, 'report.json'))).toBe(true);
  });
});
