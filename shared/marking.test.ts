import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CourseDoc, FinalBranch, GradingPart } from './course.ts';
import { bandOk, cleanGrading, cleanGradingEdit, keywordList, partialIdeas, finalSetChecks, gradingChecks, minutesAllowed, numberProblems, parseFields, partProblems, renderGuide, renderMarkingGuide, specHash } from './marking.ts';
import { finalChecks } from './quiz.ts';

const BRIEF = `# Studi kasus: Kedai Kopi Racik

## Petunjuk
Waktu 60 menit. Pekerjaan perorangan. Anda boleh membuka buku dan catatan Anda. Tulis jawaban Anda langsung di kolom jawaban.

## Cara menjawab
Nyatakan penilaian Anda, dukung dengan bukti dari kasus, lalu tutup dengan keputusan.

## Kasus
Kedai Kopi Racik menjual 1.200 cangkir per bulan dengan harga Rp25.000. Biaya tetap Rp12.000.000 per bulan dan biaya variabel Rp9.000 per cangkir.

| Komponen | Nilai |
|---|---|
| Harga | Rp25.000 |
| Biaya variabel | Rp9.000 |

## Pertanyaan
### Pertanyaan 1: Titik impas (20 poin)
Konteks kasus: pemilik ingin tahu kapan kedai tidak rugi.

(a) Hitung titik impas dalam cangkir per bulan.

**Jawaban 1a** (10 poin · ≈ 60–90 kata): tulis perhitungan dan hasilnya di sini.

(b) Apakah volume penjualan saat ini sudah aman? Jelaskan.

**Jawaban 1b** (10 poin · ≈ 80–120 kata): tulis penilaian Anda di sini.

## Rekap nilai
| Pertanyaan | Poin |
|---|---|
| 1 | 20 |
`;

const good = (ref: string, points = 10): GradingPart => ({
  ref, points, minutes: 10, question: 'Hitung titik impas.',
  concepts: [
    { id: 'K1', meaning: 'Margin kontribusi per cangkir adalah harga dikurangi biaya variabel.', accepted: ['harga dikurangi biaya variabel', 'selisih harga dan biaya per cangkir', 'laba kotor per unit', 'contribution margin'], points: 4, required: true, week: 3 },
    { id: 'K2', meaning: 'Titik impas adalah biaya tetap dibagi margin kontribusi.', accepted: ['biaya tetap dibagi margin', 'impas = fixed cost / margin', 'volume saat laba nol', 'balik modal operasional'], points: 6, required: true },
  ],
  numbers: [{ label: 'Titik impas', value: 750, tolerance: 5, unit: 'cangkir', acceptedForms: ['750', '750 cangkir', 'tujuh ratus lima puluh', '± 750 cangkir per bulan'] }],
  partialCredit: 'Beri setengah poin bila rumus benar tetapi hitungannya meleset satu langkah.',
  notCredit: ['Daftar istilah tanpa penjelasan', 'Menyalin angka dari kasus tanpa menghitung'],
  examples: [{ answer: 'Margin 16.000; 12.000.000 dibagi 16.000 = 750 cangkir.', score: 10, why: 'Lengkap' }, { answer: 'Rumusnya biaya tetap dibagi margin, tapi hasilnya 800.', score: 5, why: 'Rumus benar, hitungan salah' }, { answer: 'Impas, margin, biaya tetap.', score: 1, why: 'Hanya kata kunci' }],
  feedback: [{ conceptId: 'K1', ifMissing: 'Hitung dulu selisih harga dan biaya variabel per cangkir.' }, { conceptId: 'K2', ifMissing: 'Bagi biaya tetap dengan margin per cangkir.' }],
});
const branch = (over: Partial<FinalBranch> = {}): FinalBranch => ({ kind: 'case_study', label: 'Studi kasus', selected: true, points: 20, state: 'IN_REVIEW', markdown: BRIEF, guide: 'x', grading: [good('1a'), good('1b')], timeAllowed: 60, ...over });
const byId = (cs: ReturnType<typeof gradingChecks>, id: string) => cs.find((c) => c.id === id);

test('parseFields reads the label, the points, the length and the question of each answer field', () => {
  const f = parseFields(BRIEF);
  assert.deepEqual(f.map((x) => x.ref), ['1a', '1b']);
  assert.equal(f[0].points, 10); assert.deepEqual(f[1].words, [80, 120]); assert.equal(f[0].kind, 'answer');
  assert.match(f[1].question, /Apakah volume penjualan saat ini sudah aman/);
  assert.equal(parseFields('**Berkas 2** (5 poin): satu file').at(0)?.kind, 'file');
});

test('answer_fields: a field per sub-question and a marking part per field', () => {
  assert.equal(byId(gradingChecks(branch(), { quiz: false }), 'answer_fields')?.level, 'ok');
  const noFields = branch({ markdown: BRIEF.replace(/^\*\*Jawaban.*$/gm, '') });
  assert.equal(byId(gradingChecks(noFields, { quiz: false }), 'answer_fields')?.level, 'fix');
  const extra = branch({ grading: [good('1a'), good('1b'), good('2a')] });
  assert.match(byId(gradingChecks(extra, { quiz: false }), 'answer_fields')!.detail, /2a/);
  const lonely = branch({ markdown: BRIEF.replace(/^\*\*Jawaban 1b.*$/m, '') });
  assert.equal(byId(gradingChecks(lonely, { quiz: false }), 'answer_fields')?.level, 'fix');
});

test('one_place: no Word or PDF hand-in unless the lecturer chose files, and then one file per milestone', () => {
  const word = branch({ markdown: BRIEF.replace('Tulis jawaban Anda langsung di kolom jawaban.', 'Kerjakan di Microsoft Word dan unggah PDF.') });
  assert.equal(byId(gradingChecks(word, { quiz: false }), 'one_place')?.level, 'fix');
  assert.equal(byId(gradingChecks(branch(), { quiz: false }), 'one_place')?.level, 'ok');
  const files = branch({ fileHandIn: true, markdown: '**Berkas 1** (5 poin): unggah satu file PowerPoint dan satu file Excel\n**Berkas 2** (5 poin): satu file PDF' });
  assert.match(byId(gradingChecks(files, { quiz: false }), 'one_place')!.detail, /more than one file/);
  const one = branch({ fileHandIn: true, markdown: '**Berkas 1** (5 poin): unggah satu file PowerPoint\n**Berkas 2** (5 poin): satu file Excel' });
  assert.equal(byId(gradingChecks(one, { quiz: false }), 'one_place')?.level, 'ok');
});

test('case_size: a case of 250 words or fewer, three questions, two sub-questions each, open book', () => {
  assert.equal(byId(gradingChecks(branch(), { quiz: false }), 'case_size')?.level, 'ok');
  const long = branch({ markdown: BRIEF.replace('## Kasus\n', `## Kasus\n${Array.from({ length: 260 }, () => 'kata').join(' ')}\n`) });
  assert.match(byId(gradingChecks(long, { quiz: false }), 'case_size')!.detail, /260|2\d\d words/);
  const closed = branch({ markdown: BRIEF.replace('Anda boleh membuka buku dan catatan Anda. ', '') });
  assert.match(byId(gradingChecks(closed, { quiz: false }), 'case_size')!.detail, /open book/);
  const three = branch({ markdown: BRIEF.replace('## Rekap nilai', '(c) Apa keputusan Anda?\n\n**Jawaban 1c** (5 poin): tulis keputusan Anda.\n\n## Rekap nilai') });
  assert.match(byId(gradingChecks(three, { quiz: false }), 'case_size')!.detail, /Question 1 has more than 2 sub-questions/);
  const four = branch({ markdown: BRIEF.replace('## Rekap nilai', '### Pertanyaan 2: a (5 poin)\n### Pertanyaan 3: b (5 poin)\n### Pertanyaan 4: c (5 poin)\n## Rekap nilai') });
  assert.match(byId(gradingChecks(four, { quiz: false }), 'case_size')!.detail, /4 questions \(most 3\)/);
});

test('time_fits: the minutes of the sub-questions stay within the time the instructions allow', () => {
  assert.equal(minutesAllowed(BRIEF), 60);
  assert.equal(minutesAllowed('## Petunjuk\nWaktu 2 jam.'), 120);
  assert.equal(byId(gradingChecks(branch(), { quiz: false }), 'time_fits')?.level, 'ok');
  const slow = branch({ grading: [{ ...good('1a'), minutes: 40 }, { ...good('1b'), minutes: 40 }] });
  assert.match(byId(gradingChecks(slow, { quiz: false }), 'time_fits')!.detail, /80 minutes but 60/);
});

test('grading_spec: two ideas with four wordings each, numbers with three forms and a tolerance, samples, feedback', () => {
  assert.deepEqual(partProblems(good('1a')), []);
  assert.ok(partProblems({ ...good('1a'), concepts: [good('1a').concepts[0]] }).some((x) => /2 or more ideas/.test(x)));
  const fewWays = good('1a'); fewWays.concepts[1].accepted = ['a', 'b'];
  assert.ok(partProblems(fewWays).some((x) => /K2 needs 4/.test(x)));
  const noMid = { ...good('1a'), examples: [good('1a').examples[0]] };
  assert.ok(partProblems(noMid).some((x) => /full, a partial and a weak/.test(x)));
  const noFb = { ...good('1a'), feedback: [] };
  assert.ok(partProblems(noFb).some((x) => /no feedback sentence/.test(x)));
  const off = { ...good('1a') }; off.concepts = [{ ...off.concepts[0], points: 1 }, off.concepts[1]];
  assert.ok(partProblems(off).some((x) => /add up to 7/.test(x)));
  assert.equal(byId(gradingChecks(branch(), { quiz: false }), 'grading_spec')?.level, 'ok');
  assert.equal(byId(gradingChecks(branch({ grading: undefined }), { quiz: false }), 'grading_spec')?.level, 'fix');
});

test('numberProblems: three forms, a tolerance, and every written form reads as the same value', () => {
  const n = { label: 'Dana', value: 12_500_000, tolerance: 100_000, unit: 'rupiah', acceptedForms: ['Rp12,5 juta', '12.500.000', '12,5 juta', 'dua belas setengah juta'] };
  assert.deepEqual(numberProblems(n), []);
  assert.ok(numberProblems({ ...n, acceptedForms: ['Rp12,5 juta', '12.500.000'] }).some((x) => /3 or more/.test(x)));
  assert.ok(numberProblems({ ...n, acceptedForms: ['Rp12,5 juta', '12.500.000', '125 juta'] }).some((x) => /“125 juta” reads as 125000000/.test(x)));
  assert.ok(numberProblems({ ...n, tolerance: NaN }).some((x) => /tolerance/.test(x)));
  assert.deepEqual(numberProblems({ label: 'KPI', value: 5, tolerance: 1, acceptedForms: ['4–6', '4 sampai 6', 'empat hingga enam'] }), []);
});

test('marking_test: missing, out of date or failing tests block approval; a good test passes', () => {
  const g = [good('1a'), good('1b')]; const row = (ref: string, kind: any, score: number, ok = true) => ({ ref, kind, answer: 'x', score, max: 10, reason: 'r', ok });
  const rows = [row('1a', 'paraphrase', 9), row('1b', 'paraphrase', 10)];
  assert.match(byId(gradingChecks(branch(), { quiz: false }), 'marking_test')!.detail, /Not tested yet/);
  assert.equal(byId(gradingChecks(branch({ markingTest: { at: 'now', hash: specHash(g), rows, ok: true } }), { quiz: false }), 'marking_test')?.level, 'ok');
  assert.match(byId(gradingChecks(branch({ markingTest: { at: 'now', hash: 'old', rows, ok: true } }), { quiz: false }), 'marking_test')!.detail, /changed after the last test/);
  const bad = [row('1a', 'stuffed', 8, false)];
  const c = byId(gradingChecks(branch({ markingTest: { at: 'now', hash: specHash(g), rows: bad, ok: false } }), { quiz: false }), 'marking_test')!;
  assert.equal(c.level, 'fix'); assert.match(c.detail, /list of key words scored 8 of 10/);
});

test('bandOk: correct variants 80% or more, key words 30% or less, off-topic 0, partly correct between', () => {
  for (const k of ['paraphrase', 'synonyms', 'order'] as const) { assert.equal(bandOk(k, 8, 10), true); assert.equal(bandOk(k, 7.9, 10), false); }
  assert.equal(bandOk('stuffed', 3, 10), true); assert.equal(bandOk('stuffed', 3.1, 10), false);
  assert.equal(bandOk('offtopic', 0, 10), true); assert.equal(bandOk('offtopic', 0.5, 10), false);
  assert.equal(bandOk('partial', 5, 10), true); assert.equal(bandOk('partial', 0, 10), false); assert.equal(bandOk('partial', 9, 10), false);
});

test('the lecturer guide and the marking guide are rendered from the spec and agree with it', () => {
  const b = branch({ guideNotes: '## Yang membuat jawaban sangat baik\n\nMenghubungkan hasil dengan keputusan harga.' });
  const guide = renderGuide(b, 'id-ID'); const marking = renderMarkingGuide(b, 'id-ID');
  for (const p of b.grading!) for (const c of p.concepts) { assert.ok(guide.includes(c.meaning), `guide: ${c.id}`); assert.ok(marking.includes(c.meaning), `marking: ${c.id}`); for (const a of c.accepted) assert.ok(marking.includes(a), `marking: ${a}`); }
  for (const f of good('1a').numbers![0].acceptedForms) assert.ok(marking.includes(f));
  assert.match(guide, /diajarkan di pekan 3/); assert.match(guide, /Menghubungkan hasil dengan keputusan harga/);
  assert.match(marking, /Nilai berdasarkan makna, bukan kata/); assert.match(marking, /Daftar kata kunci tanpa penjelasan tidak diberi nilai/);
  assert.match(renderMarkingGuide(b, 'en-US'), /Mark by meaning, not by words/);
  // the week a concept was taught stays out of the student brief and out of what the student reads
  assert.ok(!BRIEF.includes('diajarkan di pekan'));
});

test('specHash changes when an accepted wording changes, not when only the feedback does', () => {
  const a = [good('1a')]; const b = [good('1a')]; b[0].concepts[0].accepted = [...b[0].concepts[0].accepted, 'margin per cangkir'];
  assert.notEqual(specHash(a), specHash(b));
  const c = [good('1a')]; c[0].feedback = [{ conceptId: 'K1', ifMissing: 'lain' }];
  assert.equal(specHash(a), specHash(c));
});

test('cleanGrading: one part per field, ids K1..., points add up to the part, bad ideas dropped', () => {
  const fields = parseFields(BRIEF);
  const raw = { parts: [{ ref: 'Jawaban 1a', minutes: 12, concepts: [{ meaning: 'Margin kontribusi', accepted: ['a', 'a', 'b'], points: 3, required: true }, { meaning: 'Titik impas', accepted: ['c'], points: 3 }, { meaning: '', accepted: ['x'], points: 4 }], numbers: [{ label: 'Impas', value: 750, tolerance: 5, acceptedForms: ['750'] }, { label: 'Tanpa nilai', value: 'abc' }], partialCredit: 'setengah', notCredit: ['kata kunci'], examples: [{ answer: 'x', score: 99, why: 'y' }], feedback: [{ conceptId: 'K9', ifMissing: 'tidak ada' }, { conceptId: 'K1', ifMissing: 'hitung margin' }] }] };
  const g = cleanGrading(raw, fields, 20);
  assert.equal(g.length, 2); assert.equal(g[0].ref, '1a'); assert.equal(g[0].points, 10);
  assert.deepEqual(g[0].concepts.map((c) => c.id), ['K1', 'K2']); assert.deepEqual(g[0].concepts[0].accepted, ['a', 'b']);
  assert.equal(g[0].concepts.reduce((a, c) => a + c.points, 0), 10);
  assert.equal(g[0].numbers?.length, 1); assert.equal(g[0].examples[0].score, 10); assert.deepEqual(g[0].feedback.map((f) => f.conceptId), ['K1']);
  assert.equal(g[0].minutes, 12); assert.equal(g[1].concepts.length, 0);
});

test('final_points: no part chosen, or parts that do not add up to the final weight, is a fix; one part carries all the points', () => {
  const doc = (sel: [boolean, number][]) => ({ profile: { finalPct: 30 }, final: { branches: sel.map(([s, p], i) => ({ kind: (['capstone_project', 'spoken_interview', 'case_study', 'enrichment_assessment'] as const)[i], label: String(i), selected: s, points: p, state: 'NOT_STARTED' as const })) } }) as unknown as CourseDoc;
  const lvl = (d: CourseDoc, id: string) => finalSetChecks(d).find((c) => c.id === id)?.level;
  assert.equal(lvl(doc([[false, 0], [false, 0], [false, 0], [false, 0]]), 'final_points'), 'fix');
  assert.equal(lvl(doc([[false, 0], [false, 0], [true, 30], [false, 0]]), 'final_points'), 'ok');
  assert.equal(lvl(doc([[true, 15], [false, 0], [true, 10], [false, 0]]), 'final_points'), 'fix');
  assert.equal(lvl(doc([[true, 10], [true, 10], [true, 10], [false, 0]]), 'final_count'), 'check');
  assert.equal(lvl(doc([[true, 15], [false, 0], [true, 15], [false, 0]]), 'final_count'), 'ok');
});

test('finalChecks adds the marking checks to a written part and none to a quiz or an interview', () => {
  const ids = (b: FinalBranch) => finalChecks(b).map((c) => c.id);
  assert.ok(ids(branch()).includes('grading_spec'));
  assert.ok(!ids({ ...branch(), kind: 'spoken_interview' }).includes('grading_spec'));
  assert.ok(!ids({ ...branch(), kind: 'enrichment_assessment', format: 'Auto-marked online quiz', questions: [] }).includes('grading_spec'));
});

test('cleanGradingEdit keeps the stored parts and refs, cleans what the lecturer typed, and ignores a bad body', () => {
  const cur = [good('1a'), good('1b')];
  assert.equal(cleanGradingEdit('x', cur), undefined); assert.equal(cleanGradingEdit([], []), undefined);
  const edited = JSON.parse(JSON.stringify(cur[0])); edited.concepts[0].accepted = ['  margin  ', 'margin', 'laba per unit', ''];
  const out = cleanGradingEdit([edited, { ref: 'zzz' }], cur)!;
  assert.deepEqual(out.map((p) => p.ref), ['1a', '1b']);
  assert.deepEqual(out[0].concepts[0].accepted, ['margin', 'laba per unit']);
  assert.deepEqual(out[1], cur[1]);                        // a part not in the body stays as it was
  assert.notEqual(specHash(out), specHash(cur));           // the edit makes the old marking test out of date
});

test('one_place: a sentence that says there is nothing to upload is not a file hand-in', () => {
  const says = branch({ markdown: BRIEF.replace('Tulis jawaban Anda langsung di kolom jawaban.', 'Tidak ada berkas yang perlu diunggah dan tanpa Word atau PDF. Nothing to upload.') });
  assert.equal(byId(gradingChecks(says, { quiz: false }), 'one_place')?.level, 'ok');
});

test('numberProblems: a negative number written with a word (negatif, minus) is the same value', () => {
  const n = { label: 'Arus kas', value: -45_000_000, tolerance: 0, unit: 'rupiah', acceptedForms: ['-Rp45.000.000', 'negatif 45 juta', 'minus 45.000.000', 'Rp45.000.000 negatif'] };
  assert.deepEqual(numberProblems(n), []);
  assert.ok(numberProblems({ ...n, acceptedForms: [...n.acceptedForms, 'negatif 450 juta'] }).some((x) => /450 juta/.test(x)));
});

test('time_fits applies to timed parts (case study, enrichment), not to a capstone project worked on over weeks', () => {
  const slow = { grading: [{ ...good('1a'), minutes: 40 }, { ...good('1b'), minutes: 40 }], timeAllowed: 60 };
  assert.ok(byId(gradingChecks(branch({ ...slow, kind: 'case_study' }), { quiz: false }), 'time_fits'));
  assert.equal(byId(gradingChecks(branch({ ...slow, kind: 'capstone_project' }), { quiz: false }), 'time_fits'), undefined);
});

test('keywordList is a list of terms from the spec with no sentence and no digits; partialIdeas keeps at most 60% of the points', () => {
  const p = good('1a'); const list = keywordList(p);
  assert.ok(list.includes(',') && !/[.]|\d/.test(list), list);
  assert.ok(list.split(', ').every((w) => !/\s/.test(w)), 'single words only');
  assert.match(list, /harga/);
  const { keep, drop } = partialIdeas(p);          // K1 is 4 of 10 points, K2 would make 10 of 10
  assert.deepEqual(keep.map((c) => c.id), ['K1']); assert.deepEqual(drop.map((c) => c.id), ['K2']);
  const big = { ...p, concepts: [{ ...p.concepts[0], points: 8 }, { ...p.concepts[1], points: 2 }] };
  assert.deepEqual(partialIdeas(big).keep.map((c) => c.id), ['K2']);   // the first idea alone is already too much: the one that fits
});

test('keywordList leaves out numbers taken from the accepted wordings; a percentage may be written as a fraction', () => {
  const p = good('1a'); p.concepts[0].accepted = ['margin kontribusi 160 juta', 'laba kotor Rp 300.000.000 per unit', 'contribution margin', 'selisih harga'];
  const list = keywordList(p);
  assert.ok(!/\d|Rp/.test(list), list); assert.match(list, /selisih/);
  const pct = { label: 'Margin', value: 12, tolerance: 0.5, unit: '%', acceptedForms: ['12%', '12 persen', '0,12', 'dua belas persen'] };
  assert.deepEqual(numberProblems(pct), []);
  assert.ok(numberProblems({ ...pct, acceptedForms: ['12%', '12 persen', '0,0012'] }).some((x) => /0,0012/.test(x)));
  assert.ok(numberProblems({ ...pct, unit: 'rupiah', acceptedForms: ['12', '0,12', '12 rupiah'] }).some((x) => /0,12/.test(x)));
});
