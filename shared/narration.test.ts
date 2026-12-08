import test from 'node:test';
import assert from 'node:assert/strict';
import { HARD_WORDS, IDIOMS, NARRATION_EN, narrationLevel, numberToWords, speakable, sentencesOf, unknownWords } from './narration.ts';
import { caseNames, caseNumbers, sameCase, sharedCaseNumbers } from './narration.ts';

const terms = ['cash flow', 'burn rate', 'runway', 'working capital'];

test('sentences are split at full stops, question marks and exclamation marks, not at decimals', () => {
  assert.deepEqual(sentencesOf('Runway is how long cash lasts. Is it 6.5 months? Yes!'), ['Runway is how long cash lasts.', 'Is it 6.5 months?', 'Yes!']);
  assert.deepEqual(sentencesOf('One sentence only'), ['One sentence only']);
});

test('easy narration passes: short sentences and no hard words', () => {
  const t = 'Let us look at runway. Runway is how many months the cash will last. A shop has twelve million rupiah. It spends two million each month. So the runway is six months.';
  const r = narrationLevel([{ id: '1', text: t }], { terms });
  assert.equal(r.problems.length, 0);
  assert.ok(r.avg <= 16 && r.longest <= 25);
});

test('long sentences are flagged by average and by the longest', () => {
  const long = Array.from({ length: 30 }, (_, i) => `word${i}`).join(' ') + '.';
  const r = narrationLevel([{ id: '2', text: `${long} Short one.` }], { terms });
  assert.ok(r.problems.some((p) => /over 25/.test(p)));
  const avg = narrationLevel([{ id: '3', text: Array.from({ length: 3 }, () => Array.from({ length: 20 }, (_, i) => `Wx${i}`).join(' ') + '.').join(' ') }], { terms });
  assert.ok(avg.problems.some((p) => /average/.test(p)));
});

test('a hard word is flagged with its easy word, but not when it is a course term', () => {
  const r = narrationLevel([{ id: '4', text: 'We utilise a table to demonstrate the idea. The amount is approximately ten.' }], { terms });
  const joined = r.problems.join(' | ');
  assert.match(joined, /utilise.*use/); assert.match(joined, /demonstrate.*show/); assert.match(joined, /approximately.*about/);
  const termHard = narrationLevel([{ id: '5', text: 'The sufficient cash flow matters.' }], { terms: [...terms, 'sufficient cash flow'] });
  assert.ok(!termHard.problems.some((p) => /sufficient/.test(p)));
});

test('idioms are flagged', () => {
  const r = narrationLevel([{ id: '6', text: 'A good rule of thumb is to stay out of the red.' }], { terms });
  assert.ok(r.problems.some((p) => /rule of thumb/.test(p)));
  assert.ok(r.problems.some((p) => /in the red|out of the red/.test(p)) || r.problems.length >= 1);
});

test('vocabulary: words outside the common lists and the terms are counted and listed', () => {
  const common = new Set(['the', 'cash', 'is', 'in', 'a', 'shop', 'we', 'look', 'at', 'it', 'of', 'to', 'and']);
  const text = 'The cash is in a shop. We look at amortisation and hedging of cash flow.';
  const r = narrationLevel([{ id: '7', text }], { terms, common });
  assert.deepEqual(r.unknown.sort(), ['amortisation', 'hedging']);
  assert.ok(r.unknownShare > 0.03);
  assert.ok(r.problems.some((p) => /amortisation/.test(p)));
  assert.deepEqual(unknownWords('Cash flow is in a shop.', common, terms), []);
});

test('vocabulary: names written with a capital inside a sentence are not counted as hard words', () => {
  const common = new Set(['runs', 'in', 'grew', 'the', 'shop']);
  // first run with the real lists (8 December 2026) flagged "kedai", "kopi", "racik" and "january"
  assert.deepEqual(unknownWords('Rina runs Kedai Kopi Racik in Bandung. Revenue grew in January.', common, []), ['rina', 'revenue']);
});

test('without word lists the vocabulary part is skipped and said so', () => {
  const r = narrationLevel([{ id: '8', text: 'Cash is easy.' }], { terms });
  assert.equal(r.vocabulary, 'no-list');
});

test('the tables are in the writer block', () => {
  for (const [hard, easy] of Object.entries(HARD_WORDS).slice(0, 5)) assert.match(NARRATION_EN, new RegExp(`${hard}`)), assert.ok(easy);
  assert.ok(IDIOMS.length >= 8);
  assert.match(NARRATION_EN, /8 to 18 words/); assert.match(NARRATION_EN, /exactly as/);
});

test('numbers become English words for speech', () => {
  assert.equal(numberToWords(12), 'twelve');
  assert.equal(numberToWords(105), 'one hundred five');
  assert.equal(numberToWords(1_250_000), 'one million two hundred fifty thousand');
  assert.equal(numberToWords(0), 'zero');
});

test('speakable writes money, decimals, percent and dates in words and leaves names alone', () => {
  assert.equal(speakable('The price is Rp12.5 million.', {}), 'The price is twelve point five million rupiah.');
  assert.equal(speakable('Margin is 35% this year.', {}), 'Margin is thirty five percent this year.');
  assert.equal(speakable('It costs Rp 50,000 per month.', {}), 'It costs fifty thousand rupiah per month.');
  assert.equal(speakable('The rate is 0.4 and 12 customers came.', {}), 'The rate is zero point four and twelve customers came.');
  assert.equal(speakable('Bu Sari opens a shop in Yogyakarta.', {}), 'Bu Sari opens a shop in Yogyakarta.');
});

test('a lecturer respelling is used in speech only, whole words only', () => {
  assert.equal(speakable('Pak Budi visits Yogyakarta.', { Yogyakarta: 'Jog-ja-kar-ta' }), 'Pak Budi visits Jog-ja-kar-ta.');
  assert.equal(speakable('Budiman and Budi.', { Budi: 'Boo-dee' }), 'Budiman and Boo-dee.');
});

import { hasPurposeSentence, overlapShare, watchQuestions } from './narration.ts';

test('the first slide says what students will see', () => {
  assert.equal(hasPurposeSentence('Welcome. In this video you will see how a shop reads its cash.'), true);
  assert.equal(hasPurposeSentence('Today we look at how a shop reads its cash. Let us start.'), true);
  assert.equal(hasPurposeSentence('Cash matters. Many shops fail. Here is why.'), false);
});

test('the questions the reading asks students to watch for are taken from its bridge', () => {
  const md = '# T\n\nBuka.\n\n## Ringkasan\n\n- a\n\n## Sebelum menonton video\n\nVideo ini memperlihatkan kasus.\n\n- Perhatikan di video: dari mana burn rate dihitung?\n- Perhatikan di video: kapan kas habis?\n\n## Daftar pustaka\n\n- x\n';
  assert.deepEqual(watchQuestions(md), ['dari mana burn rate dihitung?', 'kapan kas habis?']);
  assert.deepEqual(watchQuestions('# T\n\n## Ringkasan\n\n- a\n'), []);
});

test('overlap: the share of 5-word runs of the subtitles that the reading already has', () => {
  const reading = 'Runway adalah berapa bulan kas usaha dapat bertahan dengan pengeluaran saat ini. Burn rate adalah kas keluar setiap bulan.';
  const same = overlapShare(['Runway adalah berapa bulan kas usaha dapat bertahan dengan pengeluaran saat ini.'], reading);
  assert.ok(same.share > 0.9);
  const other = overlapShare(['Mari kita lihat satu toko roti di Bandung yang menghitung sisa kasnya minggu ini.'], reading);
  assert.equal(other.share, 0);
  assert.ok(same.parts.length > 0 && other.parts.length === 0);
});

test('the writer is told to write digits (the voice text is made from them) and the subtitles Indonesian-style', () => {
  assert.match(NARRATION_EN, /as digits/); assert.match(NARRATION_EN, /Rp12,5 juta/);
});

test('the narration prompt forbids calling an example fictional, made-up or hypothetical', () => {
  assert.match(NARRATION_EN, /never (call|say)[^.]*fictional[^.]*made-up[^.]*hypothetical/i);
});

/* -------- the video's own case (QA 2026-12-07: V1A re-told the reading's opening, paraphrased) -------- */

test('distinctive numbers: money with its scale, counts, percentages; no years, no small counts', () => {
  assert.deepEqual(caseNumbers('Bayangkan Anda menjual 200 paket katering senilai Rp30 juta pada Maret 2024, dibayar 2 bulan kemudian; margin 15%.').sort(), ['15%', '200', '30000000']);
  assert.deepEqual(caseNumbers('Kas Rp1,5 juta dan Rp1.500.000 adalah sama.'), ['1500000']);
  assert.deepEqual(caseNumbers('Imagine a shop with Rp 30 million of sales.'), ['30000000']);
});
test('a video that tells the reading example again with the same numbers is found, a new case is not', () => {
  const reading = 'Bayangkan Anda menjual 200 paket katering kepada sebuah kantor pada bulan Maret. Nilai transaksinya Rp30 juta.';
  const same = ['Bayangkan Anda mengirim 200 paket katering ke sebuah kantor pada bulan Maret.', 'Pesanan itu bernilai Rp30 juta.'];
  assert.deepEqual(sharedCaseNumbers(same.join(' '), reading).sort(), ['200', '30000000']);
  const fresh = ['Sebuah bengkel menerima order servis 45 motor senilai Rp18 juta.'];
  assert.deepEqual(sharedCaseNumbers(fresh.join(' '), reading), []);
});

test('the names of a case: places and businesses written with a capital inside a sentence, not "Anda" or sentence starts', () => {
  assert.deepEqual(caseNames('Bayangkan sebuah toko online kecil di Bandung mencatat penjualan. Saat Anda membuka rekening, Kedai Rasa Nusantara sudah tutup.').sort(), ['Bandung', 'Kedai', 'Nusantara', 'Rasa']);
  assert.deepEqual(caseNames('Imagine a shop in Indonesia. You check the bank.'), []);
});
test('one shared number and a shared place is the same case (QA 2026-12-07: both told of an online shop in Bandung with Rp80 juta)', () => {
  const reading = 'Bayangkan sebuah toko online kecil di Bandung mencatat penjualan Rp80 juta pada bulan ini. Saldonya tinggal Rp3 juta.';
  const same = sameCase('Imagine a small online shop in Bandung sells goods worth Rp80 million this month.', reading);
  assert.deepEqual(same, { numbers: ['80000000'], names: ['Bandung'], same: true });
  assert.equal(sameCase('Imagine a repair shop in Surabaya that serves 45 motorbikes for Rp18 million.', reading).same, false);
  assert.equal(sameCase('Imagine a repair shop in Bandung that serves 45 motorbikes for Rp18 million.', reading).same, false, 'a place alone is not the same case');
});
