import test from 'node:test';
import assert from 'node:assert/strict';
import type { CourseDoc } from '../shared/course.ts';
import { ackKey, newRows, openFixes, type QcCtx } from './qc_rules.ts';

const READING = '# Membaca Arus Kas\n\nArus kas adalah uang yang masuk dan keluar dari usaha dalam satu periode tertentu.\n\n## Arus kas\n\nRunway adalah berapa bulan kas bertahan.\n';
const mk = (md: string, extra: Record<string, unknown> = {}) => ({
  title: 'Startup Finance', sources: [{ id: 'S01', title: 'Modul 6 - Startup Finance', relPath: 'Modul 6/a.pdf' }],
  outline: { weeks: [{ week: 1, title: 'Arus kas', items: [{ key: '1.1', type: 'reading_material', title: 'Membaca Arus Kas', minutes: 20 }] }] },
  content: { 1: { items: { '1.1': { markdown: md, words: 40, ...extra } } } }, videos: [], ...{},
}) as unknown as CourseDoc;
const ctx = (over: Partial<QcCtx> = {}): QcCtx => ({ files: new Map([['figures/a.svg', 2000]]), others: [], now: 2026, ownModule: 6, ...over });
const ids = (doc: CourseDoc, c = ctx()) => newRows(doc, c).map((r) => r.check);

test('a clean reading has no new QC rows', () => {
  assert.deepEqual(newRows(mk(READING), ctx()), []);
});
test('a $$ formula is caught by rendered_clean and clears when removed', () => {
  assert.ok(ids(mk(`${READING}\nRumus $$x^2$$ di sini.\n`)).includes('rendered_clean'));
  assert.ok(!ids(mk(READING)).includes('rendered_clean'));
});
test('a missing image is caught by images_load', () => {
  assert.ok(ids(mk(`${READING}\n![Peta konsep](figures/none.svg)\n\n*Gambar 1. Peta*\n`)).includes('images_load'));
  assert.ok(!ids(mk(`${READING}\n![Peta konsep](figures/a.svg)\n\n*Gambar 1. Peta*\n`)).includes('images_load'));
});
test('a wrong title is caught by title_match', () => {
  const doc = mk('# Hukum kontrak\n\nPerjanjian mengatur hak dan kewajiban para pihak.\n');
  assert.ok(ids(doc).includes('title_match'));
});
test('a sentence copied from another module is caught by other_module', () => {
  const copied = 'laporan laba rugi menunjukkan apakah usaha menghasilkan laba pada satu periode tertentu saja dan neraca menunjukkan posisi pada satu tanggal tertentu';
  const doc = mk(`${READING}\n${copied}.\n`);
  const rows = newRows(doc, ctx({ others: [{ title: 'Other Course', moduleNo: 7, texts: [copied] }] }));
  assert.ok(rows.some((r) => r.check === 'other_module' && r.level === 'fix'));
  assert.ok(newRows(mk(`${READING}\nModul 11 membahas inovasi.\n`), ctx()).some((r) => r.check === 'other_module'));
});
test('a KBLI 2015 mention goes on the lecturer’s confirmation list', () => {
  const rows = newRows(mk(`${READING}\nUsaha dikelompokkan menurut KBLI 2015.\n`), ctx());
  const r = rows.find((x) => x.check === 'regulation_year')!;
  assert.equal(r.level, 'check'); assert.match(r.detail, /KBLI 2015/);
});
test('a bar chart that does not start at zero is caught by chart_sanity', () => {
  const doc = mk(READING, { visuals: [{ after: 'Arus kas', kind: 'bars', title: 'Kas', alt: 'Kas per bulan', series: [{ label: 'A', value: -5 }, { label: 'B', value: 10 }], unit: 'Rp' }] });
  assert.ok(ids(doc).includes('chart_sanity'));
});
test('"fiktif" in student text is caught by invented_label, but not in the lecturer notes', () => {
  assert.ok(ids(mk(`${READING}\nIni kasus fiktif.\n`)).includes('invented_label'));
  assert.ok(!ids(mk(`${READING}\n## Catatan untuk dosen\n\nCatatan: contoh fiktif.\n`)).includes('invented_label'));
});
test('a source that names another module is flagged at admission', () => {
  const doc = mk(READING); (doc.sources as unknown as { id: string; title: string; relPath: string }[]).push({ id: 'S02', title: 'Modul 11 - Product', relPath: 'Modul 11/b.pdf' });
  assert.ok(newRows(doc, ctx()).some((r) => r.check === 'source_module' && /S02|Modul 11/.test(r.detail)));
});
test('an acknowledged check row no longer blocks, a fix row always does', () => {
  const doc = mk(`${READING}\nKBLI 2015 dan rumus $$x$$.\n`);
  const rows = newRows(doc, ctx());
  assert.ok(openFixes(rows, {}).length >= 1);
  const ack = Object.fromEntries(rows.filter((r) => r.level === 'check').map((r) => [ackKey(r), { at: 'now', by: 'Dosen' }]));
  assert.ok(openFixes(rows, ack).every((r) => r.level === 'fix'));
  const only = newRows(mk(`${READING}\nKBLI 2015.\n`), ctx());
  assert.equal(openFixes(only, {}).length, 0);
});

import { fromChecks } from './qc_rules.ts';
test('one check that names many items gives one row, not one row per item', () => {
  const rows = fromChecks([{ id: 'bloom', name: 'Level fits', what: '', ok: false, level: 'check', detail: '10 item(s) have an outcome far above or below their level', itemKeys: ['1.1', '1.2', '2.1'] }], null, (k) => `Item ${k}`);
  assert.equal(rows.length, 1); assert.match(rows[0].label, /3 items/);
  const two = fromChecks([{ id: 'x', name: 'X', what: '', ok: false, level: 'fix', detail: 'one', itemKeys: ['1.1'] }, { id: 'x', name: 'X', what: '', ok: false, level: 'fix', detail: 'two', itemKeys: ['1.2'] }], 1, (k) => `Item ${k}`);
  assert.equal(two.length, 2);
});

/* ------------- QA 2026-12-07: quizzes, final briefs and the place to fix ------------- */

const Q = (text: string, feedback = 'Kurang tepat: kas belum diterima.') => ({ id: 'q1', type: 'mc', difficulty: 'easy', bloom: 'Understand', competency: 'C1.1', text, explanation: 'Kas diterima saat uang masuk.', options: [{ id: 'a', text: 'Saat uang masuk', correct: true }, { id: 'b', text: 'Saat faktur terbit', correct: false, feedback }] });
const withQuiz = (q: unknown) => ({ ...mk(READING), quizzes: { 1: { state: 'DRAFT', questions: [q] } } }) as unknown as CourseDoc;
test('a quiz question is checked like a page: symbols in the stem, a made-up label in the feedback, another module', () => {
  const rows = newRows(withQuiz(Q('Hitung $$\\frac{a}{b}$$ untuk kas.')), ctx());
  const r = rows.find((x) => x.check === 'rendered_clean');
  assert.ok(r && r.level === 'fix' && r.itemKey === 'quiz-1' && r.place === 'assessment?week=1');
  assert.ok(newRows(withQuiz(Q('Kapan kas diterima?', 'Kurang tepat: ini contoh fiktif.')), ctx()).some((x) => x.check === 'invented_label'));
  assert.ok(newRows(withQuiz(Q('Apa yang dibahas di Modul 11?')), ctx()).some((x) => x.check === 'other_module'));
  assert.deepEqual(newRows(withQuiz(Q('Kapan kas diterima?')), ctx()), []);
});
test('the final brief students read is checked; a part that is not picked is not', () => {
  const brief = (picked: boolean, md: string) => ({ ...mk(READING), weeksCount: 8, final: { branches: [{ kind: 'case_study', label: 'Studi kasus', selected: picked, markdown: md }] } }) as unknown as CourseDoc;
  const r = newRows(brief(true, '# Studi kasus\n\nBaca kasus fictional ini.\n'), ctx()).find((x) => x.check === 'invented_label');
  assert.ok(r && r.place === 'assessment?tab=final' && r.week === 8);
  assert.ok(!newRows(brief(false, '# Studi kasus\n\nBaca kasus fictional ini.\n'), ctx()).length);
  assert.ok(!newRows(brief(true, '# Studi kasus\n\nBaca kasus ini.\n\n## Catatan untuk dosen\n\nKasus fiktif.\n'), ctx()).length);
});
test('every row of an item says where to fix it', () => {
  const rows = newRows(mk(`${READING}\nIni kasus fiktif.\n`), ctx());
  assert.ok(rows.length && rows.every((r) => r.place === 'content?week=1&item=1.1'));
  const placed = fromChecks([{ id: 'x', name: 'X', what: '', ok: false, level: 'fix', detail: 'd', itemKeys: ['1.2'] }], 1, (k) => k, (k) => `content?week=1&item=${k}`);
  assert.equal(placed[0].place, 'content?week=1&item=1.2');
});

test('a reading that gives away a sample answer is a Fix-this row; one that only uses the accepted terms is not', () => {
  const answer = 'PT Lorem mencatat laba Rp120 juta tetapi arus kas operasinya negatif karena piutang naik Rp65 juta dan pelanggan membayar setelah 45 hari.';
  const grading = [{ grading: [{ examples: [{ answer, why: 'Lengkap.' }] }] }];
  assert.ok(!ids(mk(`${READING}\nArus kas operasi negatif dan accounts receivable dijelaskan di sini.\n`), ctx({ grading })).includes('marking_leak'));
  const r = newRows(mk(`${READING}\nContoh jawaban: ${answer}\n`), ctx({ grading })).find((x) => x.check === 'marking_leak')!;
  assert.equal(r.level, 'fix'); assert.match(r.detail, /sample answer/);
});
test('a page written in the other language is a Fix-this row', () => {
  const id = 'Bayangkan Anda punya kedai kopi kecil. Bulan ini Anda mengirim 200 bungkus kopi ke sebuah kantor yang akan membayar bulan depan. Anda mencatat penjualan itu di pembukuan bulan ini, jadi laba terlihat bagus. Tetapi uang di rekening tidak bertambah, dan Anda masih harus membayar gaji dan sewa tempat minggu ini. Ini adalah kunci untuk membaca keuangan usaha dengan benar dan tidak salah langkah.';
  assert.ok(ids(mk(`# Membaca Arus Kas\n\n${id}\n`), ctx({ lang: 'en' })).includes('course_language'));
  assert.ok(!ids(mk(`# Membaca Arus Kas\n\n${id}\n`), ctx({ lang: 'id' })).includes('course_language'));
});
test('a week overview built from the app’s fixed phrases is not compared word for word with other courses', () => {
  const ov = '# Week 1 overview: Cash\n\n## This week\n\n1. Reading: Cash (180 minutes). Introduces the concepts and terms before the video.\n2. Glossary: Terms (20 minutes). The terms you will hear in the video.\n3. Weekly quiz: Check (25 minutes). Check your understanding (graded).\n';
  const doc = mk(ov); (doc.outline!.weeks[0].items[0] as any).type = 'week_overview'; (doc.outline!.weeks[0].items[0] as any).title = 'Week 1 overview: Cash';
  assert.ok(!newRows(doc, ctx({ others: [{ title: 'Other Course', moduleNo: 7, texts: [ov] }] })).some((r) => r.check === 'other_module'));
});

/* ---- made-up examples (Module 6 training copy lesson, 2026-12-07) ---- */
test('a company name no reference gives is a stand_in row; one the references name, or one introduced as "sebut saja", is not', () => {
  const page = (s: string) => mk(`${READING}\n${s}\n`);
  const refs = 'laporan tahunan pt garuda indonesia (persero) tbk 2020';
  const r = newRows(page('PT Kopi Nusantara menjual kopi kemasan ke kantor di Jakarta.'), ctx({ refText: refs })).find((x) => x.check === 'stand_in');
  assert.equal(r?.level, 'check'); assert.match(r!.detail, /PT Kopi Nusantara/); assert.match(r!.detail, /sebut saja/);
  assert.ok(!ids(page('PT Garuda Indonesia mencatat ekuitas negatif.'), ctx({ refText: refs })).includes('stand_in'));
  assert.ok(!ids(page('Sebuah kedai kopi, sebut saja PT Kopi Nusantara, menjual kopi kemasan.'), ctx({ refText: refs })).includes('stand_in'));
  assert.ok(!ids(page('PT Kopi Nusantara menjual kopi kemasan.')).includes('stand_in'), 'without the references the check does not run');
});
test('a story opened with "Bayangkan" is a story_opener row to look at', () => {
  const r = newRows(mk(`${READING}\nBayangkan Anda membuka kedai kopi di Malang.\n`), ctx()).find((x) => x.check === 'story_opener');
  assert.equal(r?.level, 'check');
  assert.ok(!ids(mk(`${READING}\nMisalkan harga naik 10%, maka margin turun.\n`)).includes('story_opener'));
});
