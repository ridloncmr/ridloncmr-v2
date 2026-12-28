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

test('says what is wrong with a bad file', () => {
  assert.throws(() => job('Just talking'), /should list bullets/);
  assert.throws(() => job(''), /has no bullets/);
  assert.throws(() => job('- One', 'name: Big Co\ntitle: Boss'), /missing "dates"/);
  assert.throws(() => job('- One', 'name: A\ntitle: B\ndates: a while'), /needs dates like/);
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
