/**
 * Made-up examples in the system that builds the next module (lessons of the Module 6 training copy, 2026-12-07):
 * the outline never calls a case "fiktif", and a quiz question worded that way is rewritten right after writing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CourseDoc } from '../shared/course.ts';
import { outlineChecks } from './pipeline.ts';
import { madeUpFlag } from './quiz.ts';

const item = (key: string, title: string, description = '') => ({ key, type: 'reading_material', title, description, outcomes: ['Menjelaskan arus kas'], minutes: 60, bloom: 'Understand', sources: ['S01'], mainCompetency: 'C1.1', alsoCompetencies: [], cpmk: 'CPMK1' });
const doc = (weeks: unknown[]) => ({ outline: { weeks }, design: { competencies: [] }, final: { branches: [] }, sources: [], profile: { finalPct: 30 } }) as unknown as CourseDoc;

test('an outline that calls a case made up is a fix at the outline step; a plain outline passes', () => {
  const bad = doc([{ week: 1, title: 'Arus Kas', question: 'Mengapa kas habis?', budget: 600, items: [item('1.4', 'Membedah Laporan Keuangan Startup Fiktif'), item('1.1', 'Arus Kas', 'Studi kasus fiktif sebuah kedai kopi')] }]);
  const c = outlineChecks(bad).find((x) => x.id === 'invented_label')!;
  assert.equal(c.level, 'fix'); assert.deepEqual(c.itemKeys, ['1.4', '1.1']); assert.match(c.detail, /fiktif/);
  const good = doc([{ week: 1, title: 'Arus Kas', question: 'Mengapa kas habis?', budget: 600, items: [item('1.1', 'Studi Kasus: Arus Kas Sebuah Kedai Kopi')] }]);
  assert.equal(outlineChecks(good).find((x) => x.id === 'invented_label')!.level, 'ok');
  const week = doc([{ week: 2, title: 'Kasus Hipotetis', question: 'Apa yang terjadi?', budget: 600, items: [item('2.1', 'Arus Kas')] }]);
  assert.match(outlineChecks(week).find((x) => x.id === 'invented_label')!.detail, /week 2/);
});

test('a quiz question that calls its example made up is rewritten in the automatic pass', () => {
  const q = (text: string, feedback = '') => ({ text, explanation: '', options: [{ id: 'A', text: 'Rp10 juta', correct: true, feedback }, { id: 'B', text: 'Rp20 juta', correct: false }] });
  assert.match(madeUpFlag(q('Sebuah kedai kopi fiktif menjual 200 gelas. Berapa pendapatannya?'))[0], /sebut saja/);
  assert.equal(madeUpFlag(q('Bayangkan Anda menjual 200 gelas. Berapa pendapatannya?')).length, 1);
  assert.equal(madeUpFlag(q('Berapa pendapatannya?', 'Kurang tepat: ini contoh fiktif.')).length, 1, 'feedback counts too');
  assert.deepEqual(madeUpFlag(q('Sebuah kedai kopi, sebut saja Kopi Senja, menjual 200 gelas. Berapa pendapatannya?')), []);
});

test('made-up sentences left in a text are retold once; an answer that breaks a guard is not used', async () => {
  const { retellMadeUp, retellPrompt } = await import('./retell.ts');
  const d = { language: 'id-ID', sources: [] } as unknown as CourseDoc;
  const md = '# Studi kasus\n\n**Contoh fiktif.** Kopi Senja mencatat penjualan Rp50.000.000 secara kredit.\n\nBayangkan Anda adalah manajer keuangannya.\n\n## Catatan untuk dosen\n\nKasus ini fiktif.\n';
  let prompt = '';
  const r = await retellMadeUp(d, md, { type: 'case_study', refText: '', ask: async (p) => { prompt = p; return { sentences: [
    { n: 1, text: '**Contoh.** Sebuah kedai kopi, sebut saja Kopi Senja, mencatat penjualan Rp50.000.000 secara kredit.' },
    { n: 2, text: 'Bayangkan kamu adalah manajer keuangannya.' }, // breaks two guards: stays as it was
  ] }; } });
  assert.match(prompt, /sebut saja/); assert.match(prompt, /Rp50\.000\.000/);
  assert.equal(r.changed, 1); assert.equal(r.kept, 1);
  assert.match(r.markdown, /\*\*Contoh\.\*\* Sebuah kedai kopi, sebut saja Kopi Senja, mencatat penjualan Rp50\.000\.000/);
  assert.match(r.markdown, /Bayangkan Anda adalah manajer/);
  assert.match(r.markdown, /Kasus ini fiktif\./, 'the lecturer notes stay');
  // nothing to retell: no call at all
  let calls = 0;
  const clean = await retellMadeUp(d, '# Kasus\n\nSebuah kedai kopi, sebut saja Kopi Senja, menjual 200 gelas.\n', { type: 'case_study', refText: '', ask: async () => { calls++; return {}; } });
  assert.equal(calls, 0); assert.equal(clean.changed, 0);
  // a failed call leaves the text as it was
  assert.equal((await retellMadeUp(d, md, { type: 'case_study', refText: '', ask: async () => { throw new Error('down'); } })).markdown, md);
  assert.ok(retellPrompt(md, [{ sentence: 'x', why: 'y' }], 'en').includes("let's call it"));
});
