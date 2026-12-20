import assert from 'node:assert/strict';
import test from 'node:test';
import { report } from './report.mjs';
import { bot, maintainer } from './github.mjs';

const now = Date.parse('2027-02-01T12:00:00Z');
const item = (number, created_at, labels = [], login = 'alex') => ({
  number, created_at, labels: labels.map(name => ({ name })), user: { login, type: 'User' }, state: 'open',
});
const first = { ...item(1, '2027-01-04', [], bot), state: 'closed',
  body: '<!-- agenteval-challenge first 2027-01-04 -->' };
const verified = ['community-verified'];

test('quiet week, prelaunch, pending work sorted by age and omitted bots', () => {
  const output = report([item(1, '2027-01-31'), item(2, '2027-01-30'),
    item(3, '2027-01-29', [], maintainer), { ...item(4, '2027-01-28'), user: { type: 'Bot' } }], [], now);
  assert.match(output, /Baseline starts/);
  assert.match(output, /Awaiting triage \(2\)[\s\S]*#2[\s\S]*#1/);
  assert.match(report([], [], now), /External submissions before review: 0/);
});

test('closed challenge starts baseline, count people once, exclude edits and duplicates, cap at 30 days', () => {
  const records = [first, item(2, '2027-01-04', verified), item(3, '2027-01-05', verified),
    item(4, '2027-01-11', verified), item(5, '2027-01-12', [...verified, 'duplicate']),
    item(6, '2027-02-03', verified, 'later')];
  assert.match(report(records, [], now), /Baseline in progress · 2027-01-04 through 2027-02-01/);
  const output = report(records, [], Date.parse('2027-02-07'));
  assert.match(output, /First 30 days · 2027-01-04 through 2027-02-02/);
  assert.match(output, /Verified contributions: 3. Returning contributors: 1 of 1 active/);
});

test('two PRs for one project, unchanged recording, missing evidence and confirmed new run', () => {
  const project = (number, sha, labels = []) => ({
    ...item(number, '2027-01-' + (10 + number), ['project-verified', ...labels]),
    pull_request: {}, body: 'https://github.com/team/project/blob/' + sha.repeat(40) + '/test.js',
  });
  const rerun = ['project-changed', 'project-rerun'];
  const records = [first, project(2, 'a'), project(3, 'a', rerun), item(4, '2027-01-14', ['project-verified'])];
  assert.match(report(records, [], now), /Verified projects: 1. Confirmed reruns: 0 of 0/);
  records.push(project(5, 'b', ['project-changed']));
  assert.match(report(records, [], now), /Rerun unknown: 1/);
  records.push(project(6, 'c', rerun));
  const output = report(records, [], now);
  assert.match(output, /Confirmed reruns: 1 of 1/);
  assert.match(output, /Incomplete records: 1/);
});

test('the weekly report recognizes earlier participation and adoption', () => {
  const project = (date, id, extra) => ({
    ...item(id, date, [...verified, 'project-verified', ...extra]),
    body: 'https://github.com/team/tool/commit/' + String(id).repeat(40),
  });
  const weekly = report([project('2027-01-04', 1, []),
    project('2027-01-31', 2, ['project-changed', 'project-rerun'])], [], now);
  assert.match(weekly, /Returning contributors: 1 of 1 active/);
  assert.match(weekly, /Confirmed reruns: 1 of 1/);
});
