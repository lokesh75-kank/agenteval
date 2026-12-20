import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { issue, monday, readQueue } from './batches.mjs';
import { github, issues, maintainer, published, repository, summary } from './github.mjs';

function verifyBatch(api, file, expected, head) {
  assert.match(head, /^[a-f0-9]{40}$/);
  const [change] = api.get('commits?sha=' + head + '&per_page=1&path=' + file);
  assert.match(change.sha, /^[a-f0-9]{40}$/);
  const pulls = api.list('commits/' + change.sha + '/pulls');
  const matches = pulls.filter(pr => pr.merge_commit_sha === change.sha && pr.base?.ref === 'main');
  assert.equal(matches.length, 1, 'Expected one squash merge on main');
  const path = 'pulls/' + matches[0].number;
  const pr = api.get(path);
  assert.ok(pr.merged && pr.base?.ref === 'main' && pr.base.repo.full_name === repository &&
    pr.merge_commit_sha === change.sha && pr.merged_by?.login === maintainer,
  'A designated maintainer must merge the batch into main');
  const files = api.list(path + '/files');
  assert.ok(pr.changed_files === 1 && files.length === 1 && files[0].filename === file &&
    ['added', 'modified'].includes(files[0].status), 'Expected a dedicated batch PR');
  const approved = api.get('contents/' + file + '?ref=' + change.sha);
  assert.ok(approved.type === 'file' && approved.encoding === 'base64' &&
    approved.sha === files[0].sha && Buffer.from(approved.content, 'base64').equals(expected),
  'Batch differs from the approved revision');
  assert.equal(api.get('commits/main').sha, head, 'Stale run. Retry from the latest main.');
}

export function publish({ api, queue, time, head, write = false, read = readFileSync }) {
  const week = monday(time);
  const posts = published(issues(api));
  const remaining = queue.filter(e => e.date >= week && !posts.some(p => p.id === e.id));
  const missed = queue.filter(e => e.date < week && !posts.some(p => p.id === e.id));
  const notes = [];
  if (missed.length) notes.push('Missed weeks (no backfill): ' + missed.map(e => e.date).join(', '));
  const due = queue.filter(e => e.date === week);
  assert.ok(due.length <= 1, 'Conflicting schedule');
  const entry = due[0];
  if (!entry) notes.push('No challenge scheduled for ' + week + '.');
  else if (posts.some(p => p.id === entry.id || p.date === week)) {
    notes.push('Already published. Skipping ' + week + '.');
  } else {
    const post = issue(entry);
    verifyBatch(api, entry.file, read(entry.file), head);
    if (write) {
      // Never retry POST on a timeout. The next serialized run rechecks all markers.
      const result = api.create(post);
      assert.ok(result.number && result.body === post.body, 'Confirm issue creation before retrying');
      notes.push('Published #' + result.number);
      remaining.shift();
    } else notes.push('Preview only. Next issue: ' + post.title);
  }
  if (remaining.length <= 2) notes.push('Queue low. Approved challenges remaining: ' + remaining.length);
  return notes.join('\n\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const write = process.argv.includes('--publish');
  if (write) {
    assert.equal(process.env.GITHUB_REPOSITORY, repository);
    assert.equal(process.env.GITHUB_REF, 'refs/heads/main');
    assert.ok(['schedule', 'workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME));
  }
  const result = publish({ api: github, queue: readQueue(), time: Date.now(),
    head: process.env.GITHUB_SHA ?? github.get('commits/main').sha, write });
  summary(result);
  if (result.includes('Queue low.')) console.log('::warning::Review the upcoming challenge batch.');
}
