import { describeSuites, preview, registerSetup } from './setup.js';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Command } from 'commander';
import { readPolicy } from '../coding/checks.js';
import { DEFAULT_BASELINE, DEFAULT_CONFIG_CANDIDATES } from './defaults.js';

const suggestions = {
  '@langchain/langgraph': 'Replay a saved trace and assert that the expected tool was called.',
  '@openai/agents': 'Repeat one task three times and check the tool arguments on every run.',
  '@anthropic-ai/sdk': 'Test a response with a fabricated quote against its source document.',
};

function file(root: string, name: string) {
  try {
    const entry = lstatSync(join(root, name), { throwIfNoEntry: false });
    if (!entry) return 'missing';
    return entry.isFile() && entry.size <= 1024 * 1024 ? 'present' : 'unchecked';
  } catch { return 'unchecked'; }
}

// Only known dependencies and reviewed suite metadata enter the preview. Never load
// project modules, resolve package scripts or execute verification commands.
export function inspectProject(root: string) {
  const steps: string[] = [];
  const dependencies: string[] = [];
  let manifest = file(root, 'package.json');
  if (manifest === 'present') {
    try {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) throw new Error();
      for (const [name, scenario] of Object.entries(suggestions)) {
        if ([pkg.dependencies, pkg.devDependencies].some(group => group && Object.hasOwn(group, name))) {
          dependencies.push(name);
          steps.push(scenario);
        }
      }
    } catch { manifest = 'unchecked'; }
  }
  if (manifest === 'unchecked') steps.push('Check package.json locally. Dependency detection was skipped.');

  const config = DEFAULT_CONFIG_CANDIDATES.find(name => file(root, name) !== 'missing');
  const baseline = file(root, DEFAULT_BASELINE);
  const name = 'agenteval.coding.yaml';
  let policy = file(root, name);
  let requiredSuites = 0;
  if (policy === 'present') {
    try {
      const { checks, protect } = readPolicy(join(root, name));
      requiredSuites = checks.filter(c => !c.advisory && c.kind !== 'command').length;
      if (!requiredSuites) steps.push('Add a required tap, vitest, jest or pytest check to collect test counts.');
      if (!protect.length) steps.push('List the tests and policy under protect to catch edits during a trial.');
      if (requiredSuites && protect.length) steps.push('Review the policy commands before running agenteval verify.');
    } catch { policy = 'unchecked'; }
  }
  if (policy === 'unchecked') steps.push('Review agenteval.coding.yaml. AgentEval could not validate this policy.');
  const setup = preview(root);
  if (!config && policy === 'missing' && !setup.suites.length) {
    steps.push('No default evaluation config found. Preview the available templates with agenteval init --help.');
  }
  if (config) {
    if (file(root, config) !== 'present') steps.push('Review the default config. AgentEval could not inspect this file.');
    else if (baseline === 'missing') steps.push('No default baseline found. Review the adapter and scenarios before running agenteval baseline.');
    else steps.push('Review the scenarios and baseline before running agenteval check.');
  }
  if (policy === 'missing' && setup.suites.length) {
    steps.push(setup.blocked ?? 'Review the proposed checks with npx agenteval-core setup.');
  }
  return { manifest, dependencies, config: config ?? null, baseline, policy, requiredSuites, steps, setup };
}

export function registerDoctor(program: Command) {
  registerSetup(program);
  program.command('doctor').description('Inspect local evaluation setup without executing project code')
    .option('--json', 'print machine-readable findings')
    .action(({ json }) => {
      const info = inspectProject(process.cwd());
      console.log(json ? JSON.stringify(info, null, 2) : [
        'AgentEval · read-only inspection',
        ...info.dependencies.map(name => 'Dependency · ' + name),
        'Config · ' + (info.config ?? 'no default file'),
        'Coding policy · ' + info.policy + ' · required test suites ' + info.requiredSuites,
        ...describeSuites(info.setup),
        ...info.setup.warnings,
        ...info.steps.map(step => '  ' + step),
      ].join('\n'));
    });
}
