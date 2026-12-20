import assert from 'node:assert/strict';
import test from 'node:test';
import { checkChange, day, directory, iso, issue, monday, museum, validate } from './batches.mjs';

const file = directory + '2027-01-04.json';
const cases = new Set(['test-count']);
function batch(start = '2027-01-04') {
  return Array.from({ length: 8 }, (_, i) => ({
    id: 'check-' + start + '-' + i, case: 'test-count', date: iso(Date.parse(start) + i * 7 * day),
    title: 'Weekly challenge: Count tests',
    body: '[Reproduce the case](' + museum + 'test-count)\n**Try** Change a claim.\n' +
      '**Evidence** Show the counts.\n**In your project** Try another suite.\n**Contribute** Share a case.',
  }));
}
test('empty queue, ordinary changes and consecutive batches', () => {
  assert.deepEqual(validate([], cases), []);
  assert.deepEqual(checkChange(['README.md'], [], null, '2027-01-01'), []);
  const next = batch('2027-03-01');
  const queue = validate([[directory + '2027-03-01.json', next], [file, batch()]], cases);
  assert.equal(queue.length, 16);
  assert.equal(queue[0].date, '2027-01-04');
  assert.ok(issue(queue[0]).body.startsWith(batch()[0].body));
  assert.equal(monday('2027-01-10T23:59Z'), '2027-01-04');
});
test('reject malformed schedules, collisions, missing content and links', () => {
  for (const change of [
    b => b.pop(), b => b[2].date = '2027-01-19', b => b[2].date = '2027-04-05',
    b => b[1].id = b[0].id, b => b[0].case = 'missing', b => b[0].body = '',
    b => b[0].body += ' [other](invalid)', b => b[0].body = b[0].body.replace('Evidence', 'Notes'),
    b => b[0].body = b[0].body.replace('test-count', 'unknown'),
  ]) {
    const data = batch();
    change(data);
    assert.throws(() => validate([[file, data]], cases));
  }
  assert.throws(() => validate([[file, batch()], [directory + '2027-01-11.json', batch('2027-01-11')]], cases));
});
test('only a dedicated PR may add a batch or edit future content', () => {
  const queue = validate([[file, batch()]], cases);
  const check = paths => checkChange(paths, queue, batch(), '2027-01-04');
  assert.throws(() => check([file, 'community/preview.mjs']));
  assert.throws(() => checkChange([file], [], batch(), '2027-01-04'));
  assert.throws(() => checkChange([file], queue, null, '2027-01-04'));
  queue[1].title += ' revised';
  assert.equal(check([file]).length, 8);
  queue[0].title += ' changed';
  assert.throws(() => check([file]));
});
