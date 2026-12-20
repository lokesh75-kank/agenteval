import { pathToFileURL } from 'node:url';
import { day, iso, monday, readQueue } from './batches.mjs';
import { github, issues, maintainer, published, repository, summary } from './github.mjs';

const has = (item, name) => item.labels?.some(label => label.name === name);
const link = item => '[#' + item.number + '](https://github.com/' + repository + '/issues/' + item.number + ')';
const external = item => item.user.type === 'User' && item.user.login !== maintainer &&
  !has(item, 'duplicate') && !has(item, 'invalid');

function adoption(records, within) {
  const projects = new Map();
  let incomplete = 0;
  for (const record of records) {
    if (!has(record, 'project-verified')) continue;
    const match = record.body?.match(/https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:blob|tree|commit)\/([a-f0-9]{40})\b/i);
    if (!match || match[1].toLowerCase() === repository) {
      if (within(record)) incomplete++;
      continue;
    }
    const project = match[1].toLowerCase();
    const revision = match[2].toLowerCase();
    if (!projects.has(project)) projects.set(project, { first: revision, evidence: record });
    const projectData = projects.get(project);
    if (!within(record)) continue;
    projectData.active = true;
    if (has(record, 'project-no-change')) projectData.unchanged = true;
    if (revision !== projectData.first && has(record, 'project-changed')) {
      projectData.changed = true;
      if (has(record, 'project-rerun')) projectData.repeat = record;
      if (has(record, 'project-no-rerun')) projectData.stopped = true;
    }
  }
  const all = [...projects.values()].filter(p => p.active);
  const repeated = all.filter(p => p.repeat);
  const changed = all.filter(p => p.changed);
  const pending = all.filter(p => !p.changed && !p.unchanged);
  const unchanged = all.length - pending.length - changed.length;
  const stopped = changed.filter(p => !p.repeat && p.stopped).length;
  const evidence = all.map(p => link(p.evidence) + (p.repeat ? ' → ' + link(p.repeat) : '')).join(', ');
  return [
    '- Verified projects: ' + all.length + '. Confirmed reruns: ' + repeated.length +
      ' of ' + changed.length + ' with a later relevant change.',
    '- No subsequent change: ' + unchanged + '. Change status unknown: ' + pending.length +
      '. Confirmed no rerun: ' + stopped + '. Rerun unknown: ' + (changed.length - repeated.length - stopped) + '.',
    '- Evidence: ' + (evidence || 'none shared') + '. Incomplete records: ' + incomplete + '.',
  ];
}

function windowReport(items, posts, start, end, name) {
  const within = i => Date.parse(i.created_at) >= start && Date.parse(i.created_at) < end;
  const history = items.filter(i => external(i) && Date.parse(i.created_at) < end &&
    (name === 'Last seven days' || within(i)));
  const records = history.filter(within);
  const contributions = records.filter(i => has(i, 'community-verified'));
  const weeks = new Map();
  const active = new Set(contributions.map(i => i.user.login));
  for (const item of history.filter(i => active.has(i.user.login) && has(i, 'community-verified'))) {
    const author = item.user.login;
    if (!weeks.has(author)) weeks.set(author, new Set());
    weeks.get(author).add(monday(item.created_at));
  }
  const eligible = [...weeks.values()].filter(w => [...w][0] < monday(end - 1)).length;
  const returned = [...weeks.values()].filter(w => w.size > 1).length;
  const challenges = posts.filter(p => within(p.item)).map(p => link(p.item));
  return [
    '## ' + name + ' · ' + iso(start) + ' through ' + iso(end - 1) + ' UTC',
    '- Published: ' + (challenges.join(', ') || 'none') + '. External submissions before review: ' + records.length + '.',
    '- Verified contributions: ' + contributions.length + '. Returning contributors: ' +
      returned + ' of ' + weeks.size + ' active (' + eligible + ' had a later calendar week).',
    ...adoption(history, within),
  ];
}

export function report(items, queue, now) {
  const ordered = [...items].sort((a,b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const posts = published(ordered);
  const pending = ordered.filter(i => external(i) && i.state === 'open' &&
    !has(i, 'community-verified') && !has(i, 'project-verified'));
  const remaining = queue.filter(e => e.date >= monday(now) &&
    !posts.some(p => p.id === e.id || p.date === e.date));
  const latest = now + 1;
  const start = posts.length ? Date.parse(iso(posts[0].item.created_at)) : null;
  const lines = [
    '# AgentEval weekly review',
    'As of ' + new Date(now).toISOString() + '. Only confirmed public evidence is counted. Missing evidence is unknown.',
    '', 'Approved weeks remaining: ' + remaining.length +
      (remaining.length <= 2 ? '. Review the next batch.' : '. Next scheduled date: ' + remaining[0].date + '.'),
    '', ...windowReport(ordered, posts, Date.parse(iso(now)) - 6 * day, latest, 'Last seven days'),
  ];
  if (start !== null) {
    const end = Math.min(start + 30 * day, latest);
    lines.push('', ...windowReport(ordered, posts, start, end,
      end < start + 30 * day ? 'Baseline in progress' : 'First 30 days'));
  } else lines.push('', 'Baseline starts when the first challenge is published.');
  lines.push('', '## Awaiting triage (' + pending.length + '), oldest first');
  for (const item of pending.slice(0, 25)) {
    lines.push('- ' + link(item) + (item.pull_request ? ' PR' : ' Issue') +
      ' · ' + Math.floor((now - Date.parse(item.created_at)) / day) + ' days open');
  }
  if (pending.length > 25) lines.push('Showing the first 25 records.');
  lines.push('', 'Review within 60 minutes. Record the time spent and any backlog in your maintainer notes.');
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  summary(report(issues(github), readQueue(), Date.now()));
}
