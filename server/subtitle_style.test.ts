import test from 'node:test';
import assert from 'node:assert/strict';
import { assFile, subtitlePrompt } from './video.ts';
import type { CourseDoc } from '../shared/course.ts';

const cue = [{ a: 1, b: 4, text: 'Kas belum masuk pada bulan Januari.', cx: 900 }];
const dialogues = (ass: string) => ass.split('\n').filter((l) => l.startsWith('Dialogue:'));
const styleOf = (ass: string) => ass.split('\n').find((l) => l.startsWith('Style: Sub'))!.slice('Style: '.length).split(',');

test('a boxed subtitle is one line of text in a box drawn around the words, 42 px at the large size', () => {
  for (const box of ['dark', 'light'] as const) {
    const ass = assFile(cue, { burnIn: true, y: 930, size: 'l', box });
    assert.equal(dialogues(ass).length, 1, 'no separately drawn rectangle');
    assert.ok(dialogues(ass)[0].includes('{\\an5\\pos(900,930)}'), dialogues(ass)[0]);
    const s = styleOf(ass);
    assert.equal(s[2], '42');
    assert.equal(s[15], '4', 'BorderStyle 4: libass boxes the whole subtitle');
  }
});

test('a long subtitle is written as two lines', () => {
  const two = assFile([{ a: 1, b: 5, text: 'Sebelum masuk ke kasusnya, mari kita ulas sebentar gagasan utama tadi.' }], { burnIn: true, y: 930, size: 'l', box: 'dark' });
  assert.match(dialogues(two)[0], /\S\\N\S/);
});

test('the outline style has no box', () => {
  assert.equal(styleOf(assFile(cue, { burnIn: true, y: 930, size: 'l', box: 'none' }))[15], '1');
});

test('the translator is told how Indonesian subtitles write numbers', () => {
  const doc = { language: 'id-ID', terms: [], profile: {} } as unknown as CourseDoc;
  assert.match(subtitlePrompt(doc, 1, ['Sales rose sixty percent.']), /above ten as digits/);
});

test('the translator is asked for a short subtitle that still keeps every fact', () => {
  const doc = { language: 'id-ID', terms: [], profile: {} } as unknown as CourseDoc;
  const p = subtitlePrompt(doc, 1, ['First, it can negotiate shorter payment terms with clients.']);
  assert.match(p, /Keep every number, name, term and step/);
  assert.match(p, /about as long as the English sentence/);
  assert.match(p, /under 100 characters/);
});
