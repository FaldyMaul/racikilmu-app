/**
 * QA follow-up 2026-12-07 (briefs 01 and 06): the open "look" rows of the test runs. Counting errors are fixed in
 * the checks; the rest is enforced after writing (formatting only) or by one more pass with what to change.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { calqueHits, contrastCount, countWords, languageChecks, sentenceStats, styleLeftovers, unboldListLabels } from './style.ts';
import { activityFit, caseRepeats, fitAsk, gaProblems } from './activities.ts';
import { boldDensity, oneBoldPerParagraph } from './reading.ts';

const words = (n: number, w = 'kata') => Array.from({ length: n }, (_, i) => `${w}${i}`).join(' ');

/* ------------------------------- brief 01: counting ------------------------------- */

test('formula lines and label lines are not joined into one long sentence', () => {
  // the week 3 guided activity of the QA course: three formulas without a full stop read as one 47-word "sentence"
  const md = `# Model kas

**Tujuan:** Anda dapat menyusun tabel arus kas 13 pekan dan menghitung runway.

Rumus saldo akhir pekan:

Saldo akhir = saldo awal + arus kas operasi + arus kas investasi + arus kas pendanaan

Rumus burn rate bulanan:

Burn rate = total kas terpakai selama 13 pekan ÷ 13

Rumus runway:

Runway = saldo kas pekan terakhir ÷ burn rate
`;
  const s = sentenceStats(md);
  assert.equal(s.over30pct, 0);
  assert.ok(s.n >= 1);
});

test('a list between two paragraphs ends the sentence before it', () => {
  const md = `Arti setiap bagian:

- Saldo kas: uang di rekening.

Langkah perhitungan dengan angka:

1. Bagi saldo kas dengan burn rate.

Angka 4 bulan berarti kas Anda cukup untuk empat bulan ke depan.`;
  assert.equal(sentenceStats(md).over30pct, 0);
});

test('a real sentence over 30 words still counts, also across a soft line break', () => {
  const md = `Kalimat ini ${words(16)}
${words(16, 'lagi')} sehingga panjangnya lebih dari tiga puluh kata.`;
  const s = sentenceStats(md);
  assert.equal(s.n, 1);
  assert.equal(s.over30pct, 100);
});

test('"yang mana" as a question word is fine; as a connector it is a calque', () => {
  assert.deepEqual(calqueHits('Pembelian itu termasuk kelompok arus kas yang mana?'), []);
  assert.deepEqual(calqueHits('Kas habis, yang mana membuat usaha berhenti.'), ['yang mana']);
});

test('contrast in the feedback of a wrong option is allowed (the student believed it); elsewhere it counts', () => {
  const stem = 'Saldo kas Rp45 juta dan burn rate Rp9 juta. Berapa bulan kas bertahan?';
  const wrong = 'Kurang tepat. Pembaginya bukan kas keluar, melainkan burn rate.';
  const rows = languageChecks([{ key: 'Q1', type: 'interactive_quiz', md: `${stem}\n\n${wrong}`, contrastMd: stem, label: 'Q1' }], { lang: 'id', terms: [], short: true });
  assert.equal(rows.find((r) => r.id === 'contrast_pattern')!.level, 'ok');
  assert.equal(contrastCount(wrong).n, 1);
});

/* --------------------------- brief 01: after writing --------------------------- */

test('bold labels at the start of list items lose their asterisks, nothing else changes', () => {
  const md = `## Pertanyaan

- **Option A:** Record it now.
- **Option B**: Wait until it is delivered.
1. **Position:** State your choice.
- Ordinary item with **bold** inside.

**Tujuan:** stays, it is not a list item.`;
  const out = unboldListLabels(md);
  assert.match(out, /^- Option A: Record it now\.$/m);
  assert.match(out, /^- Option B: Wait until it is delivered\.$/m);
  assert.match(out, /^1\. Position: State your choice\.$/m);
  assert.match(out, /^- Ordinary item with \*\*bold\*\* inside\.$/m);
  assert.match(out, /^\*\*Tujuan:\*\* stays/m);
});

test('what the language checks still flag in one item, sentence by sentence', () => {
  const long = `Anda menghitung ${words(33)} sekarang.`;
  const md = `# Panduan\n\n${long} Laba bukan kas, melainkan angka di laporan. Kas habis, yang mana membuat usaha berhenti. Kalimat biasa yang pendek.`;
  const left = styleLeftovers(md, { lang: 'id', terms: [], type: 'embedded_interactive_app' });
  assert.ok(left.some((x) => x.check === 'sentences' && x.sentence.startsWith('Anda menghitung')));
  assert.ok(left.some((x) => x.check === 'contrast_pattern' && x.sentence.includes('melainkan')));
  assert.ok(left.some((x) => x.check === 'calques' && x.sentence.includes('yang mana')));
  assert.ok(!left.some((x) => x.sentence.startsWith('Kalimat biasa')));
  assert.deepEqual(styleLeftovers('# Rapi\n\nKalimat pendek. Kalimat lain yang juga pendek.', { lang: 'id', terms: [], type: 'guided_activity' }), []);
});

test('a reading sentence with two bold terms goes back to the editor (one term per sentence); other items are not asked', () => {
  const md = '# Bacaan\n\nAnda akan belajar **burn rate**, yaitu kecepatan kas terpakai, dan **runway**, yaitu sisa bulan kas. Kalimat lain.';
  const left = styleLeftovers(md, { lang: 'id', terms: [], type: 'reading_material' });
  assert.equal(left.length, 1);
  assert.equal(left[0].check, 'bold_density');
  assert.deepEqual(styleLeftovers(md, { lang: 'id', terms: [], type: 'guided_activity' }), []);
});

test('one bold phrase per paragraph: a new bold term in a later sentence starts its own paragraph', () => {
  const md = `# Bacaan

Kas bisa macet. **Modal kerja** (*working capital*) adalah selisih aset lancar dan kewajiban lancar. **Piutang usaha** adalah tagihan yang belum dibayar. **Utang usaha** adalah tagihan pemasok.

- **Daftar** tetap seperti ini, **juga** ini.`;
  assert.equal(boldDensity(md), 1);
  const out = oneBoldPerParagraph(md);
  assert.equal(boldDensity(out), 0);
  assert.equal(out.replace(/\s+/g, ' '), md.replace(/\s+/g, ' '));
  assert.match(out, /^Kas bisa macet\. \*\*Modal kerja\*\*/m);
  assert.match(out, /^\*\*Piutang usaha\*\* adalah/m);
});

test('two bold phrases in one sentence stay together (no sentence is broken)', () => {
  const md = 'Anda akan belajar **burn rate** dan **runway** nanti. Kalimat lain.';
  assert.equal(oneBoldPerParagraph(md), md);
});

/* ------------------------------ brief 06: the shape ------------------------------ */

test('a word count counts words, not Markdown symbols (table pipes, bullets, formula signs)', () => {
  assert.equal(countWords('| Baris | Nilai |\n|---|---|\n- Hitung = a ÷ b\n## Templat · **Waktu:** 40 menit'), 9);
  // the week 2 activity of the QA course: 476 tokens, 419 words
  const md = `## Templat\n\n| Baris | Nilai |\n|---|---|\n| Harga jual per unit | |\n| Biaya variabel per unit | |`;
  assert.equal(gaProblems(md).words, countWords(md));
});

test('a poll repeats the reading’s case when the shared words carry its details (a number) or run 10 words', () => {
  const reading = 'A small software team in Bandung delivers work. The income statement shows a profit of Rp40 million on 25 March, and payroll of Rp35 million is due.';
  assert.deepEqual(caseRepeats('Imagine a bakery in Yogyakarta. The income statement shows a profit of Rp25 million.', reading), []);
  assert.ok(caseRepeats('The income statement shows a profit of Rp40 million on 25 March.', reading).length);
  assert.ok(caseRepeats('Think of how a small software team in Bandung delivers work every month.', reading).length === 0);
  assert.ok(caseRepeats('As you read, a small software team in Bandung delivers work. The income statement shows a profit.', reading).length);
});

const GA = (steps: number, extra = 0) => `# Latihan

**Tujuan:** Anda dapat menghitung titik impas.

**Dinilai?** Tidak · **Kerjakan di:** halaman ini · **Waktu:** sekitar 40 menit.

## Langkah

${Array.from({ length: steps }, (_, i) => `${i + 1}. Hitung bagian ${i + 1}. (5 menit)`).join('\n')}

## Yang Anda hasilkan

Satu lembar kerja. ${words(extra)}

**Contoh:** Bayangkan usaha tas kain dengan harga Rp100.000.

## Templat

| Baris | Nilai |
|---|---|

## Kriteria

- Hasil yang baik: rumus benar.

## Catatan untuk dosen

${words(300, 'dosen')}
`;

test('a guided activity within its limits needs no second pass', () => {
  const f = activityFit('guided_activity', GA(6), { lang: 'id' });
  assert.deepEqual(f.problems, []);
  assert.equal(f.score, 0);
});

test('a guided activity with 8 steps and over 450 student words is asked again, with numbers in the request', () => {
  const f = activityFit('guided_activity', GA(8, 420), { lang: 'id' });
  assert.equal(f.problems.length, 2);
  assert.ok(f.score > 0);
  const ask = fitAsk('guided_activity', f);
  assert.match(ask, /8 steps/);
  assert.match(ask, /at most 6 steps/);
  assert.match(ask, /at most 400 words/);
  // the lecturer's notes do not count
  assert.ok(activityFit('guided_activity', GA(6, 300), { lang: 'id' }).problems.length === 0);
});

test('a shorter version scores lower than a longer one', () => {
  const a = activityFit('guided_activity', GA(8, 420), { lang: 'id' }).score;
  const b = activityFit('guided_activity', GA(7, 380), { lang: 'id' }).score;
  assert.ok(b < a);
});

const POLL = (scenario: string) => `# Polling

${scenario}

**Pertanyaan:** Apa yang Anda lakukan?

- A. Menunda gaji pendiri
- B. Mengurangi iklan
- C. Menegosiasi sewa

Pilih satu dan tulis alasan singkat.

## Catatan untuk dosen

### Tampilkan setelah peserta memilih

**A.** Pilihan ini menjaga kas tetapi menurunkan semangat tim pendiri.

**B.** Pilihan ini cepat tetapi penjualan bisa turun bulan depan.

**C.** Pilihan ini perlu waktu tetapi menghemat biaya tetap setiap bulan.
`;

test('a poll that retells the reading’s case is asked again with the shared words', () => {
  const reading = 'Sebuah tim perangkat lunak di Bandung mengirim tagihan Rp120 juta dan laporan laba rugi menunjukkan laba Rp40 juta.';
  const f = activityFit('interactive_poll', POLL('Bayangkan tim perangkat lunak di Bandung mengirim tagihan Rp120 juta bulan ini.'), { lang: 'id', reading });
  assert.equal(f.problems.length, 1);
  assert.match(fitAsk('interactive_poll', f), /another case/);
  assert.deepEqual(activityFit('interactive_poll', POLL('Bayangkan kedai kopi di Medan dengan kas untuk dua bulan.'), { lang: 'id', reading }).problems, []);
});
