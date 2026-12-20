import test from 'node:test';
import assert from 'node:assert/strict';
import { publish } from './publish.mjs';
import { bot, maintainer, repository } from './github.mjs';

const head = 'b'.repeat(40);
const sha = 'a'.repeat(40);
const file = 'community/challenges/2027-01-04.json';
const entry = { id: 'claim', file, date: '2027-01-04', title: 'Weekly challenge: Test', body: 'test' };

function fixture() {
  const buffer = Buffer.from(JSON.stringify([entry]));
  const pr = { number: 1, merged: true, base: { ref: 'main', repo: { full_name: repository } },
    merged_by: { login: maintainer }, merge_commit_sha: sha, changed_files: 1 };
  const routes = {
    ['commits?sha=' + head + '&per_page=1&path=' + file]: [{ sha }],
    ['commits/' + sha + '/pulls']: [pr],
    'pulls/1': pr,
    'pulls/1/files': [{ filename: file, status: 'added', sha: 'blob' }],
    ['contents/' + file + '?ref=' + sha]: {
      sha: 'blob', content: buffer.toString('base64'), encoding: 'base64', type: 'file',
    },
    'commits/main': { sha: head },
    'issues?state=all&per_page=100': [],
  };
  const posts = routes['issues?state=all&per_page=100'];
  const api = {
    get: path => routes[path], list: path => routes[path],
    create(post) {
      const item = { ...post, user: { login: bot }, number: 7, state: 'open', created_at: entry.date };
      posts.push(item);
      return item;
    },
  };
  return { api, posts, routes, pr, run: options => publish({
    time: entry.date, queue: [entry], api, head, read: () => buffer, write: true, ...options,
  }) };
}

test('preview, delayed publication, repeat and closed issue', () => {
  const { run, posts } = fixture();
  assert.match(run({ write: false }), /Preview only/);
  assert.equal(posts.length, 0);
  assert.match(run({ time: '2027-01-10' }), /Published #7/);
  assert.match(run(), /Already published/);
  posts[0].state = 'closed';
  assert.match(run(), /Already published/);
  assert.equal(posts.length, 1);
});

test('timeout after a successful write is safe on retry', () => {
  const { api, posts, run } = fixture();
  const create = api.create;
  api.create = post => { create(post); throw new Error('timeout'); };
  assert.throws(() => run(), /timeout/);
  assert.match(run(), /Already published/);
  assert.equal(posts.length, 1);
});

test('skip before start, report gaps after expiry, warn on empty queue', () => {
  const { run, posts } = fixture();
  assert.match(run({ time: '2027-01-03' }), /remaining: 1/);
  assert.match(run({ time: '2027-01-11' }), /Missed weeks/);
  assert.match(run({ queue: [] }), /remaining: 0/);
  assert.equal(posts.length, 0);
});

test('ambiguous approval, changed content and incomplete API responses block publication', () => {
  for (const change of [
    f => f.pr.merged_by.login = 'other', f => f.pr.base.ref = 'draft', f => f.pr.merged = false,
    f => f.pr.changed_files = 2, f => f.routes['pulls/1/files'][0].filename = 'other',
    f => f.routes['commits/main'].sha = sha, f => f.routes['commits/' + sha + '/pulls'] = [],
    f => f.routes['contents/' + file + '?ref=' + sha].content = '',
    f => f.api.list = () => [{}], f => f.api.list = () => { throw new Error('API unavailable'); },
  ]) {
    const f = fixture();
    change(f);
    assert.throws(() => f.run());
    assert.equal(f.posts.length, 0);
  }
  const f = fixture();
  assert.throws(() => f.run({ queue: [entry, entry] }), /Conflicting/);
  assert.equal(f.posts.length, 0);
});
