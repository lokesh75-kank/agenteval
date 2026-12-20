import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { checkChange, directory, iso, issue, readQueue } from './batches.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const base = process.argv[2];
const queue = readQueue();
let entries = queue;
if (base) {
  if (!/^[0-9a-f]{40}$/.test(base)) throw new Error('Expected base commit SHA');
  const paths = git('diff', '--name-only', '-z', '--no-renames', base, 'HEAD').split('\0').filter(Boolean);
  const file = paths.find(p => p.startsWith(directory));
  const previous = file && git('ls-tree', '--name-only', base, '--', file)
    ? JSON.parse(git('show', base + ':' + file)) : null;
  entries = checkChange(paths, queue, previous, iso(Date.now()));
}

const preview = entries.map(e => {
  const post = issue(e);
  return '## ' + e.date + ' UTC · ' + post.title + '\n\n' + post.body;
}).join('\n\n---\n\n');
console.log('Validated %d challenges.', queue.length);
if (preview) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, preview + '\n');
  else console.log(preview);
}
