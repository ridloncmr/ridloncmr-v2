import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseEntry } from './content.mjs';

const job = (body, labels = 'name: Big Co\ntitle: Boss\ndates: Nov 2022 ~ Present') =>
  parseEntry('jobs', 'big-co', `---\n${labels}\n---\n${body}`);

test('puts plain bullets in a file named after the job', () => {
  assert.deepEqual(job('- One\n- Two\n  goes on').sections, [
    { file: 'Big-Co.txt', items: ['One', 'Two goes on'] },
  ]);
});

test('splits bullets by file name', () => {
  assert.deepEqual(job('## A.txt\n- One\n\n## B.txt\n- Two').sections, [
    { file: 'A.txt', items: ['One'] },
    { file: 'B.txt', items: ['Two'] },
  ]);
});

test('accepts months, years, single dates and no year at all', () => {
  const started = (dates) => job('- One', `name: A\ntitle: B\ndates: ${dates}`).started;
  assert.ok(started('Nov 2026') > started('2019 ~ 2022'));
  assert.ok(started('2019 ~ 2022') > started('June 2016 ~ Nov 2019'));
  assert.equal(started('Four summers'), -Infinity);
});

test('says what is wrong with a bad file', () => {
  assert.throws(() => job('Just talking'), /should list bullets/);
  assert.throws(() => job(''), /has no bullets/);
  assert.throws(() => job('- One', 'name: Big Co\ntitle: Boss'), /missing "dates"/);
  assert.throws(() => job('- One', 'name: A\ntitle: B\ndates: Nvo 2022'), /needs dates like/);
  assert.throws(
    () => job('- One', 'name: A\ntitle: B\ndates: Nov 2022 ~ Present\ntag: [x]'),
    /unknown label "tag"/,
  );
  assert.throws(() => parseEntry('stories', 'x', 'No labels'), /needs its labels/);
  assert.throws(
    () => parseEntry('contact', 'x', '---\nname: X\nurl: x.com\n---'),
    /needs a url that starts with/,
  );
});
