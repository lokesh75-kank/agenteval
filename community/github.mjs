import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

export const repository = 'lokesh75-kank/agenteval';
export const maintainer = 'lokesh75-kank';
export const bot = 'github-actions[bot]';

function request(args, input) {
  const text = execFileSync('gh', ['api', '--hostname', 'github.com', ...args], {
    encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024, input,
  });
  return JSON.parse(text);
}

export const github = {
  get: path => request(['repos/' + repository + '/' + path]),
  list(path) {
    const pages = request(['--paginate', '--slurp', 'repos/' + repository + '/' + path]);
    assert.ok(Array.isArray(pages) && pages.length && pages.every(Array.isArray), 'Missing GitHub data');
    return pages.flat();
  },
  create(post) {
    return request(['repos/' + repository + '/issues', '--method', 'POST', '--input', '-'],
      JSON.stringify(post));
  },
};

export function issues(api) {
  const items = api.list('issues?state=all&per_page=100');
  for (const item of items) {
    assert.ok(item.user?.login && item.number && item.title && item.created_at &&
      ['open', 'closed'].includes(item.state), 'Incomplete issue response');
  }
  return items;
}

export function published(items) {
  const posts = [];
  for (const item of items) {
    if (item.pull_request || item.user.login !== bot) continue;
    const match = item.body?.match(/<!-- agenteval-challenge ([a-z0-9-]+) (\d{4}-\d\d-\d\d) -->$/);
    if (match) posts.push({ id: match[1], date: match[2], item });
    else if (item.title.startsWith('Weekly challenge:') || item.body?.includes('<!-- agenteval-challenge')) {
      throw new Error('Check missing or damaged marker on issue #' + item.number);
    }
  }
  return posts;
}

export function summary(text) {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
}
