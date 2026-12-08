import test from 'node:test';
import assert from 'node:assert/strict';
import { boldDensity, bridgeProblems, evalFormula, formattingHits, formulaExplained, numberSet, readingCoreWords, readingSections, shapeProblems, visualCount, visualNumbersMissing } from './reading.ts';

const GOOD = `# Arus kas dan runway

Bayangkan sebuah kedai kopi di Bandung yang ramai tetapi kasnya menipis.

## Yang akan Anda pelajari

- Arus kas (cash flow)
- Runway

## Arus kas

**Arus kas** (*cash flow*) adalah uang yang masuk dan keluar.

## Runway

**Runway** (*runway*) adalah berapa bulan kas bertahan.

## Ringkasan

- Arus kas dicatat per periode.
- Runway dihitung dari kas dan burn rate.

## Sebelum menonton video

Video menunjukkan satu kasus lengkap.

- Perhatikan di video: dari mana burn rate dihitung?
- Perhatikan di video: kapan kas habis?

## Pendalaman (opsional)

Tambahan yang boleh dilewati.

## Daftar pustaka

- Brealey (2020)
`;

test('sections are found and classified', () => {
  const kinds = readingSections(GOOD).map((s) => s.kind);
  assert.deepEqual(kinds, ['learn', 'concept', 'concept', 'summary', 'bridge', 'deepening', 'refs']);
});

test('shape passes for a reading with a video', () => {
  assert.deepEqual(shapeProblems(GOOD, { hasVideo: true }), []);
});

test('shape fails when the summary and the bridge are missing', () => {
  const bad = GOOD.replace(/## Ringkasan[\s\S]*?## Pendalaman/, '## Pendalaman');
  const p = shapeProblems(bad, { hasVideo: true });
  assert.ok(p.some((x) => /Ringkasan/.test(x)));
  assert.ok(p.some((x) => /Sebelum menonton video/.test(x)));
});

test('shape wants a check and a step-by-step example when there is no video', () => {
  const p = shapeProblems(GOOD, { hasVideo: false });
  assert.ok(p.some((x) => /Cek pemahaman/.test(x)));
  assert.ok(p.some((x) => /Contoh langkah demi langkah/.test(x)));
});

test('shape counts too many concept sections', () => {
  const bad = GOOD.replace('## Ringkasan', '## Satu\n\nx\n\n## Dua\n\nx\n\n## Ringkasan');
  assert.ok(shapeProblems(bad, { hasVideo: true }).some((x) => /2 or 3 concept/.test(x)));
});

test('core words stop at Pendalaman and leave out the reference list', () => {
  const n = readingCoreWords(GOOD);
  const all = readingCoreWords(GOOD.replace('## Pendalaman (opsional)', '## Lain'));
  assert.ok(n > 30 && n < all, `${n} ${all}`);
});

test('formatting finds backticks, latex, emoji, html and loud words', () => {
  const h = formattingHits('Nilai `12` dan $$x^2$$ serta \\frac{a}{b} 🚀 <b>tebal</b> PENTING sekali.');
  assert.equal(h.backticks, 2);
  assert.ok(h.latex >= 2);
  assert.equal(h.emoji, 1);
  assert.equal(h.html, 2);
  assert.deepEqual(h.caps, ['PENTING']);
  const clean = formattingHits('Rp12 juta, margin 35%, x < y dan UMKM.');
  assert.deepEqual([clean.backticks, clean.latex, clean.emoji, clean.html, clean.caps.length], [0, 0, 0, 0, 0]);
});

test('bold density counts paragraphs with more than one bold phrase', () => {
  assert.equal(boldDensity('**a** dan b.\n\n**c** serta **d** di sini.\n\n- **e** daftar **f**'), 1);
  assert.equal(boldDensity('**a** dan b.\n\nc.'), 0);
});

test('images need alt text and a caption', () => {
  const ok = '![Peta konsep arus kas](figures/a.svg)\n\n*Gambar 1. Peta konsep*\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n*Tabel 1. Contoh*';
  assert.deepEqual(visualCount(ok), { n: 2, noAlt: 0, noCaption: 0 });
  const bad = '![](figures/a.svg)\n\nteks biasa\n';
  assert.deepEqual(visualCount(bad), { n: 1, noAlt: 1, noCaption: 1 });
});

const F = { name: 'Runway', question: 'Berapa bulan lagi kas habis?', expression: 'Runway = Saldo kas ÷ Burn rate bulanan', variables: [{ symbol: 'Saldo kas', meaning: 'kas di bank' }, { symbol: 'Burn rate bulanan', meaning: 'kas keluar per bulan' }], example: { inputs: { 'Saldo kas': 120_000_000, 'Burn rate bulanan': 20_000_000 }, steps: ['120 juta ÷ 20 juta'], result: 6 } };

test('a worked calculation that adds up passes', () => {
  assert.equal(evalFormula(F).ok, true);
});
test('a worked calculation that does not add up fails', () => {
  const r = evalFormula({ ...F, example: { ...F.example, result: 7 } });
  assert.equal(r.ok, false);
  assert.equal(r.expected, 6);
});
test('brackets, percent factors and unicode operators are understood', () => {
  const g = { ...F, expression: 'ROI (%) = (Laba bersih − Biaya) ÷ Investasi × 100', variables: [], example: { inputs: { 'Laba bersih': 50, Biaya: 10, Investasi: 200 }, steps: [], result: 20 } };
  assert.equal(evalFormula(g).ok, true);
});
test('an expression with an unknown name cannot be checked and is reported', () => {
  const r = evalFormula({ ...F, expression: 'Runway = Kas ÷ Pengeluaran' });
  assert.equal(r.ok, false);
  assert.match(r.why ?? '', /cannot|tidak|read/i);
});

test('a formula needs its meaning list and a numbered calculation', () => {
  const good = 'Berapa bulan lagi kas habis?\n\nRunway (bulan) = Saldo kas ÷ Burn rate bulanan\n\nArti setiap bagian:\n- Saldo kas: uang di bank\n- Burn rate bulanan: kas keluar\n\n1. Saldo kas 120 juta\n2. Runway = 6 bulan\n';
  assert.deepEqual(formulaExplained(good), { formulas: 1, unexplained: 0 });
  const bad = 'Runway (bulan) = Saldo kas ÷ Burn rate bulanan\n\nLalu lanjut membahas hal lain.\n';
  assert.deepEqual(formulaExplained(bad), { formulas: 1, unexplained: 1 });
  assert.deepEqual(formulaExplained('Tidak ada rumus di sini.'), { formulas: 0, unexplained: 0 });
});

test('the reading bridge: English terms and a case that differs from the video', () => {
  const concepts = [{ name: 'arus kas', en: 'cash flow' }, { name: 'runway', en: 'runway' }];
  const md = 'Contoh Kedai Kopi Senja dengan kas Rp120 juta. **Arus kas** (*cash flow*) dan runway.';
  assert.deepEqual(bridgeProblems(md, { concepts, englishVideo: true, caseNames: [], caseNumbers: [] }), []);
  const p = bridgeProblems(md.replace('(*cash flow*)', ''), { concepts, englishVideo: true, caseNames: ['Kedai Kopi Senja'], caseNumbers: ['120000000'] });
  assert.ok(p.some((x) => /cash flow/.test(x)));
  assert.ok(p.some((x) => /Kedai Kopi Senja/.test(x)));
});

test('numbers in visuals must be in the text', () => {
  const corpus = numberSet('Kas Rp120 juta dan burn rate 20 juta per bulan, margin 35%.');
  const v = { after: 'x', kind: 'bars' as const, title: 't', alt: 'a', series: [{ label: 'Kas', value: 120_000_000 }, { label: 'Margin', value: 35 }, { label: 'Lain', value: 999 }] };
  assert.deepEqual(visualNumbersMissing([v], corpus), ['999']);
});

import { READING_HEADS, readingFormat } from './reading.ts';
test('the writer format and the checks use the same headings', () => {
  for (const lang of ['id', 'en'] as const) {
    const h = READING_HEADS[lang];
    const md = `# T\n\nBuka.\n\n## ${h.learn}\n\n- a\n\n## Satu\n\nx\n\n## Dua\n\nx\n\n## ${h.summary}\n\n- a\n\n## ${h.bridge}\n\n- ${h.watch}: a?\n- ${h.watch}: b?\n\n## ${h.deepening}\n\nx\n\n## ${h.refs}\n\n- x\n`;
    assert.deepEqual(shapeProblems(md, { hasVideo: true }), [], lang);
    const noVideo = `# T\n\n## Satu\n\nx\n\n## Dua\n\nx\n\n## ${h.example}\n\n1. a\n\n## ${h.summary}\n\n- a\n\n## ${h.check}\n\n- a?\n\n## ${h.refs}\n\n- x\n`;
    assert.deepEqual(shapeProblems(noVideo, { hasVideo: false }), [], lang);
  }
  const f = readingFormat('id', { videos: [{ title: 'Runway dalam praktik', job: 'worked_case' }], concepts: 3 });
  assert.match(f, /Sebelum menonton video/); assert.match(f, /Runway dalam praktik/); assert.match(f, /Arti setiap bagian/);
  assert.doesNotMatch(readingFormat('id', { videos: [], concepts: 2 }), /Sebelum menonton video/);
});

test('long English concept labels from the outline are not demanded as terms', () => {
  const concepts = [{ name: 'Struktur laporan laba rugi', en: 'Income Statement Structure' }, { name: 'arus kas', en: 'cash flow' }];
  const md = 'Laporan laba rugi (*income statement*) dan **arus kas** (*cash flow*).';
  assert.deepEqual(bridgeProblems(md, { concepts, englishVideo: true, caseNames: [], caseNumbers: [] }), []);
  assert.equal(bridgeProblems(md.replace('(*cash flow*)', ''), { concepts, englishVideo: true, caseNames: [], caseNumbers: [] }).length, 1);
});

import { machineFormatChecks } from './reading.ts';
test('file names and cell references in backticks are allowed in an app guide or an activity, not in a reading', () => {
  const md = 'Isi sel `=SUM(B6:B8)` di file `Latihan.xlsx`.';
  const f = (code: boolean) => machineFormatChecks([{ key: 'a', md, label: 'x', code }]).find((c) => c.id === 'formatting')!;
  assert.equal(f(true).level, 'ok');
  assert.equal(f(false).level, 'fix');
  const loud = machineFormatChecks([{ key: 'a', md: 'Gunakan 🚀 sekarang', label: 'x', code: true }]).find((c) => c.id === 'formatting')!;
  assert.equal(loud.level, 'fix');
  // 8 December 2026: an app guide showed a cell value in code font
  const amount = machineFormatChecks([{ key: 'a', md: 'Sel biru berisi `Rp120,000,000`.', label: 'App', code: true }]).find((c) => c.id === 'formatting')!;
  assert.equal(amount.level, 'fix'); assert.match(amount.detail, /1 number in code font/);
});

import { numberSpans, uncodeNumbers } from './reading.ts';
test('numbers are text, not code: amounts lose the backticks and take Indonesian separators; formulas and names stay code', () => {
  const md = 'Sel biru berisi `Rp120,000,000`, margin `35%`, sekitar `1,5 juta`. Tulis `=SUM(B6:B8)` di sel `B9` pada lembar `Latihan` file `Latihan 2.xlsx`.\n\n```\nx = `12`\n```';
  assert.deepEqual(numberSpans(md), ['Rp120,000,000', '35%', '1,5 juta', '12']);
  const r = uncodeNumbers(md, 'id');
  assert.match(r.markdown, /berisi Rp120\.000\.000, margin 35%, sekitar 1,5 juta\./);
  assert.match(r.markdown, /`=SUM\(B6:B8\)` di sel `B9` pada lembar `Latihan` file `Latihan 2\.xlsx`/);
  assert.match(r.markdown, /```\nx = `12`\n```/, 'fenced code is left as it is');
  assert.deepEqual(r.changed, ['Rp120,000,000', '35%', '1,5 juta']);
  assert.match(uncodeNumbers('Cell shows `$1,200`? No: `1,200 units`.', 'en').markdown, /`\$1,200`\? No: `1,200 units`\./, 'not an amount this rule knows: left alone');
  assert.equal(uncodeNumbers('Revenue `120,000`.', 'en').markdown, 'Revenue 120,000.', 'an English course keeps its commas');
});

/* ---- QA 2026-12-07: readings cited the lecturer's own plan, inline and in the reference list ---- */
import { planRefsOut } from './reading.ts';
const PLAN = ['Modul 6 - Startup Finance Intelligence'];
const RD = `## Laba dan kas

Hindari manipulasi pengakuan pendapatan yang menyesatkan mitra (Modul 6 - Startup Finance Intelligence). Bagi pemilik usaha, aturan ini penting.

## Ringkasan

Laba bukan kas.

## Daftar pustaka

Al-Muzaki, L. (2026). *Modul 6 - Startup Finance Intelligence* (Kurikulum 2026, v7.18).

## Catatan untuk dosen

Sumber: Modul 6 - Startup Finance Intelligence, bagian 2.`;

test('the plan is taken out of student text: the inline citation and its reference line', () => {
  const out = planRefsOut(RD, { plan: PLAN, further: [], lang: 'id' });
  assert.match(out, /menyesatkan mitra\. Bagi pemilik usaha/);
  assert.doesNotMatch(out.split('## Catatan untuk dosen')[0], /Startup Finance Intelligence|Al-Muzaki/);
  assert.match(out, /## Daftar pustaka\n\nTidak ada rujukan khusus untuk bacaan ini\./);
  assert.match(out, /## Catatan untuk dosen\n\nSumber: Modul 6 - Startup Finance Intelligence, bagian 2\./, 'the lecturer part keeps it');
});
test('an emptied reference list shows the lecturer’s chosen books as further reading; other references stay', () => {
  const out = planRefsOut(RD, { plan: PLAN, further: ['Financial Intelligence', 'Venture Deals'], lang: 'id' });
  assert.match(out, /## Daftar pustaka\n\nBacaan lanjutan pilihan dosen:\n\n- \*Financial Intelligence\*\n- \*Venture Deals\*/);
  const kept = planRefsOut(RD.replace('(Kurikulum 2026, v7.18).', '(Kurikulum 2026, v7.18).\n\nBank Indonesia. (2024). *Laporan Stabilitas Keuangan*.'), { plan: PLAN, further: ['Financial Intelligence'], lang: 'id' });
  assert.match(kept, /## Daftar pustaka\n\nBank Indonesia\. \(2024\)\. \*Laporan Stabilitas Keuangan\*\./);
  assert.doesNotMatch(kept, /Bacaan lanjutan/);
  assert.equal(planRefsOut('## A\n\nTeks biasa.', { plan: PLAN, further: [], lang: 'en' }), '## A\n\nTeks biasa.');
});
test('a reference heading the writer left empty is filled; a full list without the plan is left as it is', () => {
  const empty = '## Ringkasan\n\nLaba bukan kas.\n\n## Daftar pustaka\n\n## Catatan untuk dosen\n\nCatatan.';
  assert.match(planRefsOut(empty, { plan: PLAN, further: ['Venture Deals'], lang: 'id' }), /## Daftar pustaka\n\nBacaan lanjutan pilihan dosen:\n\n- \*Venture Deals\*\n\n## Catatan untuk dosen/);
  const full = '## Ringkasan\n\nTeks.\n\n## References\n\nBank Indonesia. (2024). *Report*.\n';
  assert.equal(planRefsOut(full, { plan: PLAN, further: ['Venture Deals'], lang: 'en' }), full);
});
