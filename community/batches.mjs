import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

export const directory = 'community/challenges/';
export const museum = 'https://lokesh75-kank.github.io/agenteval/guide/failure-museum.html#';
export const day = 86400000;
export const iso = time => new Date(time).toISOString().slice(0, 10);
export function monday(time) {
  return iso(+new Date(time) - ((new Date(time).getUTCDay() + 6) % 7) * day);
}

export function issue(entry) {
  const marker = '<!-- agenteval-challenge ' + entry.id + ' ' + entry.date + ' -->';
  return { title: entry.title, body: entry.body + '\n\n' + marker };
}

export function validate(batches, cases) {
  const ids = new Set();
  const dates = new Set();
  const queue = [];
  for (const [file, entries] of batches) {
    assert.ok(Array.isArray(entries) && entries.length === 8, file + ' needs eight challenges');
    assert.equal(file, directory + entries[0].date + '.json');
    for (const [i, entry] of entries.entries()) {
      assert.deepEqual(Object.keys(entry).sort(), ['body', 'case', 'date', 'id', 'title']);
      const { id, date, title, body } = entry;
      assert.match(id, /^[a-z][a-z0-9-]{2,63}$/);
      assert.match(date, /^\d{4}-\d\d-\d\d$/);
      assert.equal(date, monday(date), 'Expected a UTC Monday');
      assert.equal(date, iso(Date.parse(entries[0].date) + i * 7 * day), 'Nonconsecutive dates');
      assert.ok(!ids.has(id) && !dates.has(date), 'Duplicate challenge or date ' + id);
      ids.add(id);
      dates.add(date);
      assert.ok(cases.has(entry.case), 'Missing Museum case ' + entry.case);
      assert.match(title, /^Weekly challenge: [^\r\n]{5,160}$/);
      assert.match(body, /^[\s\S]{100,5000}$/);
      // Exactly one canonical destination. Keep all contribution links on the case page.
      const link = '[Reproduce the case](' + museum + entry.case + ')';
      assert.ok(body.includes(link), 'Missing or invalid case link');
      const plain = body.replace(link, '');
      assert.ok(!/[\[\]<>@\r]|:\/\/|www\.|[\u0000-\u0009\u000b-\u001f]/i.test(title + plain),
        'Unexpected link, markup, mention or control character');
      for (const label of ['Try', 'Evidence', 'In your project', 'Contribute']) {
        assert.ok(body.split('\n').some(line => line.startsWith('**' + label + '** ') &&
          line.slice(label.length + 5).trim().length > 5), 'Missing ' + label);
      }
      queue.push({ file, ...entry });
    }
  }
  return queue.sort((a,b) => a.date.localeCompare(b.date));
}

export function readQueue() {
  const page = readFileSync('docs/guide/failure-museum.md', 'utf8');
  const cases = new Set([...page.matchAll(/^### .+ \{#([a-z0-9-]+)\}$/gm)].map(m => m[1]));
  const files = existsSync(directory) ? readdirSync(directory, { withFileTypes: true }) : [];
  return validate(files.map(file => {
    assert.ok(file.isFile() && /^\d{4}-\d\d-\d\d\.json$/.test(file.name), 'Unexpected batch file');
    const path = directory + file.name;
    return [path, JSON.parse(readFileSync(path, 'utf8'))];
  }), cases);
}

export function checkChange(paths, queue, previous, today) {
  const file = paths.find(p => p.startsWith(directory));
  if (!file) return [];
  assert.equal(paths.length, 1, 'Use a dedicated batch PR');
  const batch = queue.filter(e => e.file === file);
  assert.equal(batch.length, 8, 'Cannot remove a batch');
  for (const [index, entry] of batch.entries()) {
    if (entry.date <= today) {
      const { file: _file, ...data } = entry;
      assert.deepEqual(data, previous?.[index], 'Only future challenges may change');
    }
  }
  return batch;
}
