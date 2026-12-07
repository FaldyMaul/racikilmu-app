import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FinalBranch, Question } from './course.ts';
import { finalChecks, lengthHint, quizChecks } from './quiz.ts';

const q = (id: string, text: string, explanation = 'Ini benar karena kas masuk setelah pelanggan membayar.'): Question => ({
  id, type: 'mc', difficulty: 'medium', bloom: 'Apply', competency: 'C1', text, explanation,
  options: [{ id: 'A', text: 'Kas naik', correct: true }, { id: 'B', text: 'Kas turun', correct: false }, { id: 'C', text: 'Laba turun', correct: false }, { id: 'D', text: 'Laba tetap', correct: false }],
});
const style = { lang: 'id' as const, terms: [] };

test('quiz questions get the language checks only when the course style is given', () => {
  const qs = [q('Q1.1', 'Toko menerima pembayaran piutang. Apa yang terjadi pada kas?'), q('Q1.2', 'Coba kamu hitung kas akhir bulan.')];
  const withStyle = quizChecks(qs, undefined, style);
  const address = withStyle.find((c) => c.id === 'address_form');
  assert.equal(address?.level, 'fix');
  assert.deepEqual(address?.itemKeys, ['Q1.2']);
  assert.equal(quizChecks(qs).some((c) => c.id === 'address_form'), false);
});

test('a question that starts with "Berikut" is not a chat leftover', () => {
  const cs = quizChecks([q('Q1.3', 'Berikut data kas toko pada bulan Maret. Berapa kas akhirnya?')], undefined, style);
  assert.equal(cs.find((c) => c.id === 'chat_residue')?.level, 'ok');
});

test('the final student brief gets the language checks', () => {
  const b = { kind: 'case_study', label: 'Studi kasus', points: 30, selected: true, markdown: '# Studi kasus\n\nBaca kasus berikut dan jawab dua pertanyaan.\n\nSemoga bermanfaat.', guide: 'Panduan.', rubric: [{ criterion: 'Analisis', weight: 100, levels: ['a', 'b', 'c', 'd'] }] } as unknown as FinalBranch;
  const cs = finalChecks(b, style);
  assert.equal(cs.find((c) => c.id === 'chat_residue')?.level, 'fix');
  assert.equal(finalChecks(b).some((c) => c.id === 'chat_residue'), false);
});

/* ===================== brief 04: key sequences, feedback, stem rules ===================== */
import { balanceKeys, keySequence, matchRef, materialRefs, otherSequences, sequenceOf, placeKey, bestLetter } from './quiz.ts';
import type { CourseDoc } from './course.ts';

/** A one-answer question whose correct option sits at `at` (0-3); every option has feedback. */
function mq(id: string, at: number, o: Partial<Question> & { opts?: string[]; text?: string } = {}): Question {
  const texts = o.opts ?? ['Kas masuk lebih besar', 'Kas masuk lebih kecil', 'Laba bersih naik', 'Piutang turun'];
  return {
    id, type: 'mc', difficulty: 'medium', bloom: 'Apply', competency: 'C1', text: o.text ?? `Toko ${id} menerima pembayaran. Apa dampaknya?`, explanation: 'Karena kas masuk setelah pelanggan membayar.',
    options: texts.map((t, k) => ({ id: String.fromCharCode(65 + k), text: t, correct: k === at, why: 'alasan', feedback: k === at ? 'Tepat. Kas bertambah.' : 'Kurang tepat. Yang benar memperhitungkan kas.' })),
    materialRef: o.materialRef ?? 'Arus kas', ...(o.edited ? { edited: true } : {}),
  };
}
const letters = (qs: Question[]) => sequenceOf(qs);
const runOf3 = (s: string) => /(.)\1\1/.test(s);

test('keySequence: balanced within one, no run of three, same seed gives the same sequence', () => {
  for (const n of [4, 5, 6, 7, 8, 9, 10, 12]) for (const seed of ['a|w1|v1', 'a|w2|v1', 'b|w3|v2']) {
    const seq = keySequence(n, seed); assert.equal(seq.length, n);
    const counts = [0, 1, 2, 3].map((k) => seq.filter((x) => x === k).length);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `${n} ${seed} ${counts}`);
    assert.equal(runOf3(seq.map((k) => 'ABCD'[k]).join('')), false, `${n} ${seed} ${seq}`);
    assert.deepEqual(seq, keySequence(n, seed));
  }
});

test('keySequence: three weeks of one course get three different sequences', () => {
  const s = ['c1|w1|v1', 'c1|w2|v1', 'c1|w3|v1'].map((x) => keySequence(6, x).join(''));
  assert.equal(new Set(s).size, 3, s.join(' '));
});

test('balanceKeys moves each correct answer to the sequence and avoids a sequence another quiz uses', () => {
  const make = () => Array.from({ length: 8 }, (_, i) => mq(`Q1.${i + 1}`, 1));
  const a = make(); balanceKeys(a, 'c1|w1|v1');
  assert.equal(letters(a), keySequence(8, 'c1|w1|v1').map((k) => 'ABCD'[k]).join(''));
  assert.ok(a.every((q) => q.options.every((o, k) => o.id === 'ABCD'[k])), 'ids follow the new order');
  assert.ok(a.every((q) => q.options.filter((o) => o.correct).length === 1));
  const b = make(); balanceKeys(b, 'c1|w1|v1', [letters(a).slice(0, 6)]);
  assert.notEqual(letters(b).slice(0, 6), letters(a).slice(0, 6));
  assert.equal(runOf3(letters(b)), false);
});

test('balanceKeys leaves a question the lecturer edited where it is', () => {
  const qs = Array.from({ length: 8 }, (_, i) => mq(`Q1.${i + 1}`, 1, i === 2 ? { edited: true } : {}));
  balanceKeys(qs, 'c1|w4|v1');
  assert.equal(qs[2].options.findIndex((o) => o.correct), 1);
});

test('placeKey keeps the old position; bestLetter picks the least used letter without making a run of three', () => {
  const q = mq('Q1.1', 0); placeKey(q, 3);
  assert.equal(q.options.findIndex((o) => o.correct), 3); assert.equal(q.options[3].id, 'D');
  const have = [mq('a', 0), mq('b', 0), mq('c', 1), mq('d', 2)];
  assert.equal(bestLetter(have), 3);
  assert.notEqual(bestLetter([mq('a', 2), mq('b', 2), mq('c', 3)]), 2);
});

test('pattern_repeat: a run of three, or the same first six letters as another quiz, must change (fix)', () => {
  const run = [0, 0, 0, 1, 2, 3].map((k, i) => mq(`Q1.${i + 1}`, k));
  const c1 = quizChecks(run).find((c) => c.id === 'pattern_repeat');
  assert.equal(c1?.level, 'fix');
  const ok = [0, 1, 3, 2, 2, 0].map((k, i) => mq(`Q1.${i + 1}`, k));
  assert.equal(quizChecks(ok).find((c) => c.id === 'pattern_repeat')?.level, 'ok');
  const same = quizChecks(ok, undefined, undefined, { others: [{ label: 'week 2', seq: 'ABDCCA' }] }).find((c) => c.id === 'pattern_repeat');
  assert.equal(same?.level, 'fix'); assert.match(same!.detail, /week 2/);
  assert.equal(quizChecks(ok, undefined, undefined, { others: [{ label: 'week 2', seq: 'BADACB' }] }).find((c) => c.id === 'pattern_repeat')?.level, 'ok');
  assert.deepEqual(otherSequences([{ label: 'w', qs: ok }]), [{ label: 'w', seq: 'ABDCCA' }]);
});

test('refs: a stem that points at a video, reading, app or author is a fix', () => {
  const bad = ['Berdasarkan video 1, apa yang terjadi pada kas?', 'Menurut bacaan minggu ini, apa itu kas?', 'Seperti di aplikasi Lab Uji, mana yang benar?', 'Kohavi dkk. menyebut apa?', 'Dalam video tadi, apa dampaknya?', 'Pada modul ini, mana yang tepat?'];
  for (const t of bad) assert.equal(quizChecks([mq('Q1.1', 0, { text: t })]).find((c) => c.id === 'refs')?.level, 'fix', t);
  const good = ['Toko roti menerima pembayaran dari pelanggan. Apa dampaknya pada kas?', 'Menurut undang-undang, siapa yang menanggung kerugian PT?'];
  for (const t of good) assert.equal(quizChecks([mq('Q1.1', 0, { text: t })]).find((c) => c.id === 'refs')?.level, 'ok', t);
});

test('longest: more than 40% of one-answer questions with the longest right answer is flagged', () => {
  const longRight = (id: string) => mq(id, 0, { opts: ['Kas masuk lebih besar daripada kas keluar pada bulan itu', 'Kas turun', 'Laba naik', 'Piutang turun'] });
  const bad = [longRight('a'), longRight('b'), longRight('c'), mq('d', 1), mq('e', 2)];
  assert.equal(quizChecks(bad).find((c) => c.id === 'longest')?.level, 'check');
  const fine = [longRight('a'), mq('b', 1), mq('c', 2), mq('d', 3), mq('e', 1)];
  assert.equal(quizChecks(fine).find((c) => c.id === 'longest')?.level, 'ok');
});

test('nuance: the right answer is the only one with hedge words in more than 30% of questions', () => {
  const hedged = (id: string) => mq(id, 1, { opts: ['Kas selalu naik', 'Tergantung kondisi, sebaiknya pertimbangkan kas', 'Kas pasti turun', 'Laba otomatis naik'] });
  const bad = [hedged('a'), hedged('b'), mq('c', 0), mq('d', 2)];
  assert.equal(quizChecks(bad).find((c) => c.id === 'nuance')?.level, 'check');
  const both = [hedged('a'), mq('b', 0), mq('c', 2), mq('d', 3)];
  assert.equal(quizChecks(both).find((c) => c.id === 'nuance')?.level, 'ok');
});

test('stem_length: 45 words for an easy question, 90 for a scenario', () => {
  const w = (n: number) => Array.from({ length: n }, () => 'kata').join(' ') + '?';
  assert.equal(quizChecks([mq('a', 0, { text: w(50) })].map((q) => ({ ...q, difficulty: 'easy' as const }))).find((c) => c.id === 'stem_length')?.level, 'check');
  assert.equal(quizChecks([mq('a', 0, { text: w(50) })]).find((c) => c.id === 'stem_length')?.level, 'ok');
  assert.equal(quizChecks([mq('a', 0, { text: w(95) })]).find((c) => c.id === 'stem_length')?.level, 'check');
});

test('feedback: every option needs student feedback and every question a heading that exists (fix)', () => {
  const refs = [{ week: 1, heading: 'Arus kas', kind: 'reading' as const, itemKey: '1.1' }];
  assert.equal(quizChecks([mq('a', 0)], undefined, undefined, { refs }).find((c) => c.id === 'feedback')?.level, 'ok');
  const noFb = mq('a', 0); noFb.options[2].feedback = '';
  assert.equal(quizChecks([noFb], undefined, undefined, { refs }).find((c) => c.id === 'feedback')?.level, 'fix');
  assert.equal(quizChecks([mq('a', 0, { materialRef: '' })], undefined, undefined, { refs }).find((c) => c.id === 'feedback')?.level, 'fix');
  assert.equal(quizChecks([mq('a', 0, { materialRef: 'Bab lain' })], undefined, undefined, { refs }).find((c) => c.id === 'feedback')?.level, 'fix');
});

test('matchRef snaps a near-exact heading to the real one and refuses an invented one', () => {
  const refs = [{ week: 2, heading: 'Laba dan arus kas tidak sama', kind: 'reading' as const, itemKey: '2.1' }, { week: 2, heading: 'piutang', kind: 'glossary' as const, itemKey: '2.2' }];
  assert.equal(matchRef('laba dan arus kas tidak sama.', refs)?.heading, 'Laba dan arus kas tidak sama');
  assert.equal(matchRef('## Laba dan arus kas tidak sama', refs)?.heading, 'Laba dan arus kas tidak sama');
  assert.equal(matchRef('Piutang', refs)?.kind, 'glossary');
  assert.equal(matchRef('Tentang pajak penghasilan', refs), undefined);
});

test('materialRefs reads the ## headings of the reading and the terms of the glossary, not the notes for the lecturer', () => {
  const doc = {
    language: 'id-ID', outline: { weeks: [{ week: 1, items: [{ key: '1.1', type: 'reading_material' }, { key: '1.2', type: 'glossary' }] }] },
    content: { 1: { items: {
      '1.1': { markdown: '# Judul\n\n## Arus kas\n\nIsi.\n\n## Laba bersih\n\nIsi.\n\n## Referensi\n\n- x\n\n## Catatan untuk dosen\n\nrahasia' },
      '1.2': { markdown: '- **piutang** (*receivable*): uang yang belum dibayar pelanggan.\n- **kas** (*cash*): uang tunai yang dimiliki usaha.' },
    } } },
  } as unknown as CourseDoc;
  const refs = materialRefs(doc, 1);
  assert.deepEqual(refs.map((r) => r.heading), ['Arus kas', 'Laba bersih', 'piutang', 'kas']);
  assert.equal(refs[2].kind, 'glossary');
});

import { quizKeyMd } from './quiz.ts';
test('the lecturer answer key shows the key, the feedback of every option and the heading to read again; the student never sees it', () => {
  const qs = [mq('Q1.1', 2, { materialRef: 'Arus kas' })]; qs[0].materialWeek = 1;
  const md = quizKeyMd(qs, 'Kuis pekan 1 — kunci jawaban', 'id-ID');
  assert.match(md, /Kunci: \*\*C\*\*/);
  for (const o of qs[0].options) assert.ok(md.includes(`**${o.id}.** ${o.text}`));
  assert.equal((md.match(/Umpan balik: /g) ?? []).length, 4);
  assert.match(md, /Kurang tepat\. Yang benar memperhitungkan kas\./);
  assert.match(md, /\*\*Baca lagi:\*\* Arus kas \(pekan 1\)/);
  assert.match(md, /✔ \*\*C\.\*\*/);
  assert.match(quizKeyMd(qs, 'Week 1', 'en-US'), /Read again:\*\* Arus kas \(week 1\)/);
});

/* ---- QA 2026-12-07: the rewrite pass got only the general rule and left 5 of 6 right answers the longest ---- */
test('a length hint gives the rewrite pass the real lengths and a target', () => {
  const q = { id: 'Q1.1', type: 'mc', options: [
    { text: 'Laba dicatat saat penjualan terjadi, sedangkan kas baru masuk saat pelanggan benar-benar membayar tagihannya', correct: true },
    { text: 'Laba selalu sama dengan kas', correct: false },
    { text: 'Kas dicatat sebelum laba', correct: false },
    { text: 'Laba tidak memengaruhi kas sama sekali', correct: false },
  ] } as any;
  const h = lengthHint(q)!;
  const lens = q.options.map((o: any) => o.text.length);
  assert.ok(h.includes(`right option has ${lens[0]} characters`), h);
  assert.ok(h.includes(`wrong options have ${lens.slice(1).join(', ')}`), h);
  const [, lo, hi] = h.match(/between (\d+) and (\d+) characters/)!.map(Number);
  const mean = lens.reduce((a: number, b: number) => a + b, 0) / 4;
  assert.ok(hi <= lo * 1.4 && lo <= mean && mean <= hi, h);
  const even = { ...q, options: q.options.map((o: any, i: number) => ({ ...o, text: ['Laba dicatat saat penjualan terjadi', 'Kas dicatat saat uang benar-benar masuk', 'Laba sama dengan kas pada bulan itu', 'Kas selalu lebih besar daripada laba'][i] })) };
  assert.equal(lengthHint(even), undefined);
});
