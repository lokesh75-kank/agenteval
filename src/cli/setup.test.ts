import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { preview, save } from './setup.js';
import { readPolicy } from '../coding/checks.js';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ae-setup-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  writeFileSync(join(root, 'test_answer.py'), 'def test_answer(): pass');
  mkdirSync(join(root, 'web'));
  writeFileSync(join(root, 'web/package.json'), JSON.stringify({
    devDependencies: { vitest: 'private' }, scripts: { test: 'vitest && echo private' },
  }));
  writeFileSync(join(root, 'web/value.test.ts'), 'throw Error("never imported")');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('inspects mixed suites without loading scripts or including private values', () => {
  const plan = preview(root);
  expect(plan.selected).toEqual(['pytest', 'web-vitest']);
  expect(plan.yaml).toContain('web/value.test.ts');
  expect(JSON.stringify(plan)).not.toContain('private');
  expect(existsSync(join(root, plan.target))).toBe(false);
  expect(preview(root).approval).toBe(plan.approval);
});

it('saves exactly the approved subset once and preserves existing policies', () => {
  const py = preview(root, 'pytest');
  expect(() => save(root, undefined, py.approval!)).toThrow(/changed/);
  save(root, 'pytest', py.approval!);
  expect(() => save(root, 'pytest', py.approval!)).toThrow(/preserved/);
  const path = join(root, py.target);
  expect(readFileSync(path, 'utf8')).toBe(py.yaml);
  expect(readPolicy(path).protect).toEqual([py.target, 'test_answer.py']);
  expect(preview(root).approval).toBeNull();
});

it('rejects changed scope, duplicate IDs and unknown IDs', () => {
  const plan = preview(root);
  writeFileSync(join(root, 'test_more.py'), '');
  expect(() => save(root, undefined, plan.approval!)).toThrow(/changed/);
  for (const ids of ['pytest,pytest', '', 'none']) expect(() => preview(root, ids)).toThrow(/distinct/);
  expect(existsSync(join(root, plan.target))).toBe(false);
});

it('blocks an empty repository and warns about invalid manifests', () => {
  const empty = join(root, 'empty');
  mkdirSync(empty);
  execFileSync('git', ['init', '-q'], { cwd: empty });
  writeFileSync(join(empty, 'package.json'), '{');
  expect(preview(empty)).toMatchObject({ approval: null, yaml: null,
    blocked: expect.stringContaining('No supported'), warnings: [expect.stringContaining('package.json')] });
});

it('ignores linked inputs and never writes through a dangling policy symlink', () => {
  symlinkSync(root, join(root, 'mirror'));
  const plan = preview(root);
  expect(plan.selected.length).toBe(2);
  symlinkSync('missing', join(root, plan.target));
  expect(() => save(root, undefined, plan.approval!)).toThrow(/preserved/);
  expect(existsSync(join(root, 'missing'))).toBe(false);
});

it.each(['../other', '/tmp', 'web/../other', 'web//other', 'web\\other'])('rejects invalid suite cwd %s', cwd => {
  const file = join(root, 'policy.yaml');
  writeFileSync(file, JSON.stringify({ checks: [{ cwd, id: 'x', kind: 'command', command: 'node' }] }));
  expect(() => readPolicy(file)).toThrow(/Invalid/);
});
