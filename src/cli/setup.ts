import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stringify } from 'yaml';
import type { Command } from 'commander';
import type { Check } from '../coding/checks.js';

const filename = 'agenteval.coding.yaml';
const skip = new Set(['build', 'coverage', 'dist', 'node_modules', 'venv', 'vendor', '__pycache__']);
const safe = /^[a-zA-Z0-9_@-][\w.@-]*$/;
const jsTest = /(?:^|\/)(?:test(?:-.+)?|.+[.-](?:test|spec))\.[cm]?[jt]sx?$/;
const pyTest = /(?:^|\/)(?:test_.+|.+_test)\.py$/;
type Runner = 'vitest' | 'jest' | 'node' | 'pytest';
export interface Suite {
  runner: Runner;
  evidence: string;
  check: Omit<Check, 'advisory'>;
  files: string[];
}

function manifest(path: string) {
  try {
    const stat = lstatSync(path);
    if (stat.isFile() && stat.size <= 1024 * 1024) return JSON.parse(readFileSync(path, 'utf8'));
  } catch { /* invalid manifests are never imported */ }
}

// Limit work even in a tree with a large dependency cache. Don't follow links,
// load config modules or copy arbitrary package scripts into the policy.
export function discover(root: string) {
  const suites: Suite[] = [];
  const warnings = new Set<string>();
  const files: string[] = [];
  let remaining = 5000;
  function walk(dir: string, depth: number) {
    const entries = readdirSync(join(root, dir), { withFileTypes: true });
    for (const entry of entries) {
      if (--remaining < 0) { warnings.add('Discovery stopped at 5000 entries. Review scope manually.'); break; }
      if (!safe.test(entry.name) || skip.has(entry.name)) continue;
      const name = dir ? dir + '/' + entry.name : entry.name;
      if (entry.isDirectory()) {
        if (depth < 5) {
          try { walk(name, depth + 1); } catch { warnings.add('Some directories could not be inspected.'); }
        } else warnings.add('Discovery depth limited. Check nested projects separately.');
      } else if (entry.isFile()) files.push(name);
    }
  }
  walk('', 0);
  files.sort();
  const roots = new Set(['']);
  for (const file of files) {
    if (/(^|\/)(package\.json|pyproject\.toml|pytest\.(?:ini|toml)|setup\.cfg|requirements\.txt|(?:jest|vitest)\.config\.[cm]?[jt]s)$/.test(file)) {
      roots.add(file.slice(0, file.lastIndexOf('/') + 1));
    }
  }
  const groups = new Map<string, string[]>();
  for (const file of files) {
    let prefix = file.slice(0, file.lastIndexOf('/') + 1);
    while (!roots.has(prefix)) prefix = prefix.slice(0, prefix.lastIndexOf('/', prefix.length - 2) + 1);
    if (!groups.has(prefix)) groups.set(prefix, []);
    groups.get(prefix)!.push(file.slice(prefix.length));
  }
  for (const [prefix, names] of groups) {
    const cwd = prefix.slice(0, -1);
    const pkg = names.includes('package.json') ? manifest(join(root, cwd, 'package.json')) : null;
    if (names.includes('package.json') && (!pkg || typeof pkg !== 'object' || Array.isArray(pkg))) {
      warnings.add(prefix + 'package.json could not be read. Check runner selection manually.');
    }
    const test = typeof pkg?.scripts?.test === 'string' ? pkg.scripts.test : '';
    const js = names.filter(f => jsTest.test(f) || /(^|\/)__tests__\/.*\.[cm]?[jt]sx?$/.test(f));
    const py = names.filter(f => pyTest.test(f));
    function add(runner: Runner, evidence: string, command: string, args: string[], tests: string[]) {
      const base = (cwd ? cwd.replace(/[^\w-]/g, '-') + '-' + runner : runner).slice(0, 42);
      let id = base;
      for (let n = 2; suites.some(s => s.check.id === id); n++) id = base + '-' + n;
      if (!tests.length) warnings.add(id + ': no conventional test files found. Review protection before use.');
      suites.push({ runner, evidence, files: tests.map(f => prefix + f),
        check: { id, kind: runner === 'node' ? 'tap' : runner, ...(cwd ? { cwd } : {}), command, args } });
    }
    for (const runner of ['vitest', 'jest'] as const) {
      const config = names.find(f => f.startsWith(runner + '.config.'));
      const dependency = [pkg?.devDependencies, pkg?.dependencies].some(d => d && Object.hasOwn(d, runner));
      if (!dependency && !config && !test.startsWith(runner + ' ') && test !== runner) continue;
      const args = runner === 'vitest' ? ['node_modules/vitest/vitest.mjs', 'run', '--reporter=json']
        : ['node_modules/jest/bin/jest.js', '--ci', '--runInBand', '--watchman=false', '--json'];
      add(runner, config ?? 'package.json', 'node', args, js);
    }
    const nodeTests = names.filter(f => /(^|\/)(?:test\/.*|test(?:-.+)?|.+[.-]test)\.[cm]?js$/.test(f));
    if (/\bnode\s+--test(?:\s|$)/.test(test) ||
        (nodeTests.length && !suites.some(s => (s.check.cwd ?? '') === cwd))) {
      add('node', test.includes('--test') ? 'package.json' : 'Node test filenames (confirm runner)',
        'node', ['--test', '--test-reporter=tap'], nodeTests);
    }
    if (py.length || names.includes('pytest.ini') || names.includes('pytest.toml')) {
      add('pytest', py.length ? 'Python test filenames' : 'pytest configuration',
        'python3', ['-m', 'pytest', '-q', '-p', 'no:cacheprovider'], py);
    }
  }
  if (suites.length > 1) warnings.add('Review each command and directory. Default test discovery may overlap.');
  if (suites.length) warnings.add('Only listed files are protected. Check test discovery, dependencies and ignored files.');
  return { suites, warnings: [...warnings] };
}

export function preview(root: string, selection?: string) {
  const { suites, warnings } = discover(root);
  const ids = selection?.split(',').map(id => id.trim()) ?? suites.map(s => s.check.id);
  if (ids.some(id => !suites.some(s => s.check.id === id)) || new Set(ids).size !== ids.length)
    throw new Error('Choose distinct suite IDs from doctor.');
  const selected = suites.filter(s => ids.includes(s.check.id));
  const target = lstatSync(join(root, filename), { throwIfNoEntry: false });
  const git = lstatSync(join(root, '.git'), { throwIfNoEntry: false });
  const blocked = target ? 'Existing policy preserved. Review it manually.'
    : !git || !(git.isDirectory() || git.isFile()) ? 'Run setup at the Git project root.'
    : !selected.length ? 'No supported suites detected. See the coding policy guide.' : null;
  const yaml = blocked ? null : stringify({
    protect: [...new Set([filename, ...selected.flatMap(s => s.files)])],
    checks: selected.map(s => s.check),
  });
  const approval = yaml ? createHash('sha256').update(JSON.stringify([realpathSync(root), yaml, warnings])).digest('hex') : null;
  return { suites, warnings, selected: selected.map(s => s.check.id), target: filename, blocked, yaml, approval };
}

export function save(root: string, selection: string | undefined, approval: string) {
  const plan = preview(root, selection);
  if (!plan.yaml || approval !== plan.approval) throw new Error(plan.blocked ?? 'Preview changed. Review setup again.');
  writeFileSync(join(root, filename), plan.yaml, { flag: 'wx', mode: 0o600 });
  return { saved: filename, selected: plan.selected, next: 'npx agenteval-core verify' };
}

export function describeSuites(plan: ReturnType<typeof preview>) {
  return plan.suites.map(({ check, evidence }) =>
    check.id + ' · ' + (check.cwd ?? '.') + ' · ' + evidence + ' · ' + [check.command, ...check.args].join(' '));
}

export function registerSetup(program: Command) {
  program.command('setup').description('Review a coding policy. Only explicit approval creates a file.')
    .option('--suites <ids>', 'comma-separated suite IDs (default: all detected)')
    .option('--json', 'noninteractive preview or save receipt')
    .option('--approve <digest>', 'save only the exact reviewed preview')
    .action(async (opts: { suites?: string; json?: boolean; approve?: string }) => {
      const root = process.cwd();
      const finish = (selection: string | undefined, approval: string) => {
        const result = save(root, selection, approval);
        console.log(opts.json ? JSON.stringify(result) : 'Saved ' + result.saved + '. Next: ' + result.next);
      };
      if (opts.approve !== undefined) return finish(opts.suites, opts.approve);
      let choice = opts.suites;
      let plan = preview(root, choice);
      if (opts.json) return console.log(JSON.stringify(plan, null, 2));
      if (plan.blocked) return console.log([...plan.warnings, plan.blocked].join('\n'));
      console.log(describeSuites(plan).join('\n'));
      const rl = process.stdin.isTTY && process.stdout.isTTY && !process.env.CI
        ? createInterface({ input: process.stdin, output: process.stdout }) : undefined;
      try {
        if (rl && !choice && plan.suites.length > 1) {
          choice = (await rl.question('Suite IDs separated by commas [all]: ')).trim() || undefined;
          plan = preview(root, choice);
        }
        if (!plan.yaml || !plan.approval) throw new Error(plan.blocked ?? 'Review setup again.');
        console.log([...plan.warnings, '', filename, plan.yaml].join('\n'));
        if (!rl) return console.log('Preview only. Use setup --json to review an approval digest.');
        if (/^y(es)?$/i.test((await rl.question('Create this policy? [y/N] ')).trim())) finish(choice, plan.approval);
        else console.log('Canceled. No files written.');
      } finally { rl?.close(); }
    });
}
