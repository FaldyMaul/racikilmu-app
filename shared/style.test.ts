import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CourseTerm } from './course.ts';
import {
  acceptPolish, addressHits, aiPhraseHits, boldLabelCount, calqueHits, chatResidueHits, cleanTerms, contrastCount, dashCount,
  emphasisHits, englishTermHits, fixDashes, languageChecks, lostFacts, mergeTerms, parseGlossaryTerms, sentenceStats,
  splitForPolish, styleBlock, styleSummary, subtitleTerms, termVariants, termsPrompt, termsUpTo,
} from './style.ts';

const TERMS: CourseTerm[] = [
  { term: 'arus kas', en: 'cash flow', definition: 'Uang yang benar-benar masuk dan keluar.', firstWeek: 1 },
  { term: 'kas', en: 'cash', definition: 'Uang tunai dan saldo bank.', firstWeek: 1 },
  { term: 'startup', en: 'startup', definition: 'Usaha baru yang mencari model bisnis.', firstWeek: 1, keepEnglish: true },
  { term: 'tingkat pembakaran kas', en: 'burn rate', definition: 'Kecepatan kas habis setiap bulan.', firstWeek: 2 },
];

test('the writing rules follow the language of the text, not of the course', () => {
  assert.match(styleBlock('id'), /"Anda"/);
  assert.match(styleBlock('id'), /no bold label/);
  assert.match(styleBlock('en'), /IELTS 6-7/);
  assert.doesNotMatch(styleBlock('en'), /"Anda"/);
});

test('sentence length counts running prose only, not headings, lists or tables', () => {
  const long = Array.from({ length: 32 }, (_, i) => `kata${i}`).join(' ') + '.';
  const md = `# Judul yang sangat panjang sekali\n\n${long} Ini kalimat pendek saja.\n\n- ${long}\n\n| a | b |\n|---|---|\n| ${long} | x |`;
  const s = sentenceStats(md);
  assert.equal(s.n, 2);
  assert.equal(s.over30pct, 50);
});

test('the reference list and the lecturer notes are not measured or polished', () => {
  const md = '# Bacaan\n\nArus kas penting.\n\n## Daftar pustaka\n\n- Smith — 2020 — Buku.\n\n## Catatan untuk dosen\n\nPakai kamu di sini.';
  const { body, tail } = splitForPolish(md);
  assert.match(tail, /^## Daftar pustaka/);
  assert.doesNotMatch(body, /Smith/);
  assert.equal(dashCount(md), 0);
  assert.deepEqual(addressHits(md), []);
});

test('stock AI phrases are found in Indonesian and in English, but not inside quotes', () => {
  assert.deepEqual(aiPhraseHits('Tidak dapat dipungkiri bahwa kas penting. Kas memainkan peran yang sangat penting.', 'id').length, 2);
  assert.equal(aiPhraseHits('Menurut pemilik, “tidak dapat dipungkiri kami kehabisan kas”.', 'id').length, 0);
  assert.equal(aiPhraseHits("Let's delve into cash flow. It plays a crucial role.", 'en').length, 2);
  assert.equal(aiPhraseHits('Pada akhirnya, usaha itu tutup.', 'id').length, 1);
});

test('only "Anda" is used for the student; ilmu, bertemu and quotes are not counted', () => {
  assert.deepEqual(addressHits('Kamu perlu mencatat kas. Hitung labamu.'), ['Kamu', 'labamu']);
  assert.deepEqual(addressHits('Anda bertemu ilmu baru. Laba semu bukan kas.'), []);
  assert.deepEqual(addressHits('Pemilik berkata, “Kalian harus hemat.” Anda mencatatnya.'), []);
  assert.deepEqual(addressHits('Saudara diminta menghitung.'), ['Saudara']);
});

test('long dashes are counted and fixed, number ranges stay', () => {
  const md = '## Laba — dan kas\n\nLaba dan kas—dua konsep yang sering tertukar—menentukan pendanaan pada 2019–2023.\n\n## Daftar pustaka\n\nA — B (2020).';
  assert.equal(dashCount(md), 3);
  const fixed = fixDashes(md);
  assert.match(fixed, /^## Laba: dan kas/);
  assert.match(fixed, /Laba dan kas, dua konsep yang sering tertukar, menentukan pendanaan pada 2019–2023\./);
  assert.match(fixed, /A — B \(2020\)\./); // the reference list is left as it is
  assert.equal(dashCount(fixed), 0);
});

test('contrast sentences, bold labels and chat leftovers are counted', () => {
  assert.equal(contrastCount('Ini bukan sekadar rumus, melainkan pernyataan. Kas tidak hanya angka, tetapi juga disiplin.').n, 2);
  assert.equal(contrastCount('Anda boleh setuju atau tidak setuju, tetapi jelaskan alasannya. Laba tidak naik, namun kas naik.').n, 0);
  assert.equal(contrastCount('Cash is not profit, but money in the bank.').n, 1);
  assert.equal(boldLabelCount('- **Arus kas:** uang masuk.\n- **Laba**: selisih.\n- Biasa saja.'), 2);
  assert.deepEqual(chatResidueHits('Berikut adalah materi minggu ini.\n\nKas penting.\n\nSemoga bermanfaat.').length, 2);
  assert.deepEqual(chatResidueHits('Kas penting.\n\nBerikut adalah tiga langkah menghitung kas.\n\nSelesai.'), []);
});

test('calques are always found; weak connectors only when they repeat', () => {
  assert.deepEqual(calqueHits('Dalam rangka melakukan pemantauan, kas dicatat.'), ['dalam rangka', 'melakukan pemantauan']);
  assert.deepEqual(calqueHits('Di mana kas disimpan? Kas disimpan di bank.'), []);
  assert.deepEqual(calqueHits('Usaha ada di Bandung di mana banyak mahasiswa.'), ['di mana']);
  assert.deepEqual(calqueHits('Urutan ini membantu pembaca melihat di mana laba terbentuk.'), []);
  assert.deepEqual(calqueHits('Hal ini benar. Hal ini juga benar.'), []);
  assert.equal(calqueHits('Hal ini benar. Hal ini juga. Hal tersebut pula.').length, 1);
});

test('emphasis: exclamation marks and ordinary words in capitals, not acronyms or images', () => {
  const e = emphasisHits('PENTING: catat kas! UMKM dan EBITDA itu singkatan. ![grafik](a.png)');
  assert.equal(e.marks, 1);
  assert.deepEqual(e.loud, ['PENTING']);
});

test('English terms: course terms and glossary brackets are not counted', () => {
  const h = englishTermHits('Arus kas (*cash flow*) dan *runway* serta *burn*.', TERMS);
  assert.deepEqual(h.spans, ['runway', 'burn']);
  const g = englishTermHits('**Laba bersih** (*net profit*)\nLaba setelah semua biaya.', [], 'glossary');
  assert.deepEqual(g.spans, []);
});

test('one term per concept: the English word in running text is a variant, the first-use bracket is not', () => {
  const v = termVariants('Arus kas (*cash flow*) adalah uang masuk. Cash flow yang positif membantu. Kas startup habis. Burn rate naik.', TERMS);
  assert.equal(v.length, 2);
  assert.ok(v.some((x) => x.term === 'arus kas' && x.n === 1));
  assert.ok(v.some((x) => x.term === 'tingkat pembakaran kas'));
  assert.ok(!v.some((x) => x.term === 'kas')); // "cash" was never written; "kas" inside "arus kas" is not a variant
});

test('English words in brackets or inside a longer italic term are glosses, not variants', () => {
  const md = 'Laporan laba rugi (*income statement* atau *profit and loss statement*) memuat pendapatan (revenue). Prinsip *matching cost and revenue* berlaku, juga **matching cost and revenue**.\n\n## Prinsip Matching Cost and Revenue\n\nSelesai. Pengakuan yang terlalu dini (*premature revenue recognition*) berbahaya.';
  const terms: CourseTerm[] = [{ term: 'laporan laba rugi', en: 'income statement', definition: '', firstWeek: 1 }, { term: 'pendapatan', en: 'revenue', definition: '', firstWeek: 1 }, { term: 'pengakuan pendapatan', en: 'revenue recognition', definition: '', firstWeek: 1 }];
  assert.deepEqual(termVariants(md, terms), []);
  assert.deepEqual(termVariants('Lalu *revenue* naik dan revenue turun.', terms).map((x) => x.n), [2]);
});

test('a term kept in English is a variant when it is translated', () => {
  const v = termVariants('Perusahaan rintisan itu tumbuh.', [{ term: 'perusahaan rintisan', en: 'startup', definition: '', firstWeek: 1, keepEnglish: true }]);
  assert.deepEqual(v.map((x) => x.used), ['perusahaan rintisan']);
});

test('the language checks: address form and chat leftovers block, the rest only warn', () => {
  const items = [{ key: 'reading', type: 'reading_material' as const, label: 'Bacaan', md: 'Kamu harus mencatat kas. Semoga bermanfaat.' }];
  const cs = languageChecks(items, { lang: 'id', terms: TERMS });
  const by = Object.fromEntries(cs.map((c) => [c.id, c]));
  assert.equal(by.address_form.level, 'fix');
  assert.equal(by.chat_residue.level, 'fix');
  assert.deepEqual(by.address_form.itemKeys, ['reading']);
  assert.equal(by.dashes.level, 'ok');
  assert.ok(cs.every((c) => c.level !== 'fix' || ['address_form', 'chat_residue'].includes(c.id)));
  const en = languageChecks([{ key: 'v', type: 'reading_material', label: 'Narration', md: 'You will learn cash flow.' }], { lang: 'en', terms: [] });
  assert.ok(!en.some((c) => ['address_form', 'calques', 'english_terms'].includes(c.id)));
});

test('glossary entries written without bold are read too; a plain list item without an English term is not an entry', () => {
  const md = '# Istilah\n\n- Kecerdasan finansial (*financial intelligence*) adalah kemampuan membaca angka keuangan. Contoh: menunda pembelian.\n- Kas likuid (*liquid cash*): uang yang bisa dipakai hari ini.\n- Baca bacaan dulu sebelum menonton video.';
  const t = parseGlossaryTerms(md, 1);
  assert.deepEqual(t.map((x) => x.term), ['kecerdasan finansial', 'kas likuid']);
  assert.equal(t[0].en, 'financial intelligence');
  assert.equal(t[0].definition, 'kemampuan membaca angka keuangan.');
  // the English term next to each entry is not an "English term in the text"
  assert.deepEqual(englishTermHits(md, [], 'glossary').spans, []);
});

test('glossary terms are read from the Module 6 format and merged without losing lecturer edits', () => {
  const md = '# Glosarium\n\n**Laba bersih** (*net profit*)\nLaba setelah semua biaya dikurangi. Contohnya laba toko.\n\n- **Arus kas** (*cash flow*): uang masuk dan keluar dalam satu periode.\n\n**Contoh:** ini bukan istilah.\n\n**Startup**\nUsaha baru yang mencari model bisnis yang bisa tumbuh.';
  const t = parseGlossaryTerms(md, 2);
  assert.deepEqual(t.map((x) => x.term), ['laba bersih', 'arus kas', 'startup']);
  assert.equal(t[0].en, 'net profit');
  assert.equal(t[0].definition, 'Laba setelah semua biaya dikurangi.');
  assert.equal(t[1].definition, 'uang masuk dan keluar dalam satu periode.');
  assert.equal(t[2].en, undefined);
  const merged = mergeTerms([{ term: 'arus kas', en: 'cash flow', definition: 'Definisi dosen.', firstWeek: 3 }], t);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].definition, 'Definisi dosen.');
  assert.equal(merged[0].firstWeek, 2);
});

test('term lists from the browser are cleaned, and the prompt shows the right words', () => {
  const c = cleanTerms([{ term: ' kas ', definition: 'x', firstWeek: 99 }, { term: 'Kas' }, { term: '' }, { term: 'startup', en: 'startup', keepEnglish: 1 }], 8);
  assert.deepEqual(c.map((x) => [x.term, x.firstWeek]), [['kas', 8], ['startup', 1]]);
  assert.equal(c[1].keepEnglish, true);
  assert.equal(termsUpTo(TERMS, 1).length, 3);
  assert.match(termsPrompt(TERMS, 'id'), /startup \(keep in English, never translate\)/);
  assert.match(termsPrompt(TERMS, 'subtitles'), /burn rate -> tingkat pembakaran kas/);
  assert.match(termsPrompt(TERMS, 'en'), /- cash flow: /);
  assert.equal(termsPrompt([], 'id'), '');
});

test('the writers of the week pages get the terms without their stored meanings (they copied them, 8 December 2026)', () => {
  const t = [{ term: 'arus kas operasi', en: 'operating cash flow', definition: 'uang dari kegiatan jual beli sehari-hari, seperti penerimaan pelanggan dan pembayaran pemasok.', firstWeek: 1 }];
  const pages = termsPrompt(t, 'id', { definitions: false });
  assert.match(pages, /- arus kas operasi \(operating cash flow\) \[week 1\]/);
  assert.doesNotMatch(pages, /penerimaan pelanggan/);
  assert.match(pages, /earlier week was explained there/);
  // quizzes, the final assessment and marking keep the meaning, so their keys follow what was taught
  assert.match(termsPrompt(t, 'id'), /penerimaan pelanggan/);
});

test('subtitles get only the listed terms the narration says, in its English form', () => {
  const block = subtitleTerms(TERMS, ['Cash flow tracks money. The burn rate shows how fast it goes.']);
  assert.match(block, /cash flow -> arus kas/);
  assert.match(block, /burn rate -> tingkat pembakaran kas/);
  assert.doesNotMatch(block, /startup|cash ->/);
  assert.equal(subtitleTerms(TERMS, ['Nothing listed here.']), '');
});

test('the polish is kept only when every number, citation, name, quote, picture and heading survived', () => {
  const draft = '## Arus kas\n\nToko Sari di Bandung mencatat kas Rp12.500.000 (Ross, 2019). Pemilik berkata, “kas kami habis bulan Maret”.\n\n![grafik](/files/a.png)';
  const good = '## Arus kas\n\nToko Sari di Bandung mencatat kas sebesar Rp12.500.000 (Ross, 2019). Pemilik berkata, “kas kami habis bulan Maret”.\n\n![grafik](/files/a.png)';
  assert.deepEqual(lostFacts(draft, good), []);
  assert.equal(acceptPolish(draft, good).ok, true);
  const bad = '## Kas\n\nToko di Bandung mencatat kas Rp12 juta (Ross, 2020). Pemilik bilang kasnya habis.';
  const lost = lostFacts(draft, bad);
  for (const x of ['12.500.000', '(Ross, 2019)', 'Sari', 'picture a.png', 'heading “arus kas”']) assert.ok(lost.includes(x), `missing ${x} in ${lost.join(' | ')}`);
  assert.ok(lost.some((x) => x.startsWith('“kas kami')));
  assert.equal(acceptPolish(draft, '').ok, false);
  assert.match(acceptPolish(draft, 'Kas.').why ?? '', /shorter/);
});

test('every language check passes on a clean text and fails on a text with that problem', () => {
  const clean = '# Arus kas\n\nArus kas (*cash flow*) adalah uang yang masuk dan keluar dalam satu bulan. Contohnya, toko menerima Rp5.000.000 dan membayar sewa Rp2.000.000. Anda mencatat keduanya setiap hari.';
  const ok = languageChecks([{ key: 'a', type: 'reading_material', md: clean, label: 'A' }], { lang: 'id', terms: TERMS });
  assert.deepEqual(ok.filter((c) => c.level !== 'ok').map((c) => c.id), []);
  const long = Array.from({ length: 34 }, (_, i) => `kata${i}`).join(' ');
  const dirty = `Tidak dapat dipungkiri, kas penting! Ini bukan sekadar rumus, melainkan disiplin. Laba—dan kas—berbeda. Dalam rangka hemat, kamu mencatat. Cash flow naik. Pakai *runway*, *burn*, *pivot* dan *traction*. ${long}.\n\n- **Kas:** uang tunai.\n\nSemoga bermanfaat.`;
  const bad = languageChecks([{ key: 'b', type: 'reading_material', md: dirty, label: 'B' }], { lang: 'id', terms: TERMS });
  const level = Object.fromEntries(bad.map((c) => [c.id, c.level]));
  assert.deepEqual(Object.keys(level).sort(), ['address_form', 'ai_phrases', 'bold_labels', 'calques', 'chat_residue', 'contrast_pattern', 'dashes', 'emphasis', 'english_terms', 'sentences', 'terms_consistent']);
  for (const [id, l] of Object.entries(level)) assert.equal(l, ['address_form', 'chat_residue'].includes(id) ? 'fix' : 'check', id);
});

test('English narration: the English term is right, the Indonesian word is the variant; "Here is" may open a line', () => {
  assert.deepEqual(termVariants('Cash flow is the money that moves in and out.', TERMS, 'en'), []);
  assert.deepEqual(termVariants('Your arus kas is low.', TERMS, 'en').map((x) => x.used), ['arus kas']);
  const cs = languageChecks([{ key: '2', type: 'video_lecture', md: 'Here is the income statement for January.', label: 'Slide 2' }], { lang: 'en', terms: TERMS, short: true });
  assert.equal(cs.find((c) => c.id === 'chat_residue')?.level, 'ok');
  assert.equal(chatResidueHits('Here is the income statement for January.').length, 1); // in a whole document it is a leftover
});

test('several checks fold into one row with the worst level', () => {
  const cs = languageChecks([{ key: '3', type: 'video_lecture', md: 'Kamu bisa — mungkin.', label: 'Slide 3' }], { lang: 'id', terms: [], short: true });
  const row = styleSummary('subtitle_style', 'Subtitles follow the course style', '', cs);
  assert.equal(row.level, 'fix');
  assert.match(row.detail, /“Anda”.*kamu|kamu/i);
  assert.deepEqual(row.itemKeys, ['3']);
  assert.equal(styleSummary('x', 'X', '', languageChecks([{ key: '1', type: 'video_lecture', md: 'Cash flow is money.', label: '1' }], { lang: 'en', terms: [], short: true })).level, 'ok');
});

test('an acronym and its full name are not two words for one idea', () => {
  const terms = [{ term: 'CAC', en: 'Customer Acquisition Cost', definition: 'biaya', firstWeek: 1 }, { term: 'ARPU', en: 'Average Revenue per User', definition: 'pendapatan', firstWeek: 1 }, { term: 'arus kas', en: 'cash flow', definition: 'uang', firstWeek: 1 }];
  assert.deepEqual(termVariants('Customer Acquisition Cost (CAC) naik, ARPU dan Average Revenue per User tetap.', terms), []);
  assert.deepEqual(termVariants('Cash flow toko naik.', terms).map((x) => x.used), ['cash flow']);
});

test('a glossary entry "**term**: meaning" is the glossary format, not a bold label; a list in a reading still is', () => {
  const gloss = '- **laporan laba rugi** (*income statement*): laporan pendapatan dan biaya.\n- **matching cost and revenue**: biaya dicatat pada periode yang sama dengan pendapatannya.\n';
  const lc = (type: any, md: string) => languageChecks([{ key: 'k', type, md, label: 'X' }], { lang: 'id', terms: [] }).find((c) => c.id === 'bold_labels')!;
  assert.equal(lc('glossary', gloss).level, 'ok');
  assert.equal(lc('reading_material', '- **Langkah satu**: hitung kas.\n- **Langkah dua**: hitung laba.\n').level, 'check');
});

/* ---- made-up examples go back to the editor (Module 6 training copy lesson, 2026-12-07) ---- */
test('a labelled example, a story opener and an unbacked company name go back to the editor, with how to retell them', async () => {
  const { styleLeftovers } = await import('./style.ts');
  const md = '# Arus Kas\n\nContoh fiktif ini menunjukkan arus kas sebuah kedai kopi kecil di Bandung.\n\nBayangkan Anda membuka kedai kopi di Malang dengan modal Rp50 juta.\n\nPT Kopi Nusantara menjual kopi kemasan ke kantor di Jakarta.\n\n## Catatan untuk dosen\n\nKasus ini fiktif.\n';
  const left = styleLeftovers(md, { lang: 'id', terms: [], type: 'reading_material', refText: '' });
  const by = (c: string) => left.find((x) => x.check === c);
  assert.match(by('invented_label')!.sentence, /^Contoh fiktif ini/);
  assert.match(by('invented_label')!.why, /sebut saja/);
  assert.match(by('story_opener')!.sentence, /^Bayangkan Anda membuka/);
  assert.match(by('stand_in')!.sentence, /^PT Kopi Nusantara menjual/);
  assert.ok(!left.some((x) => /Kasus ini fiktif/.test(x.sentence)), 'the lecturer notes may say it is made up');
  // without the references the company check does not run; a clean text costs no extra call
  assert.ok(!styleLeftovers(md, { lang: 'id', terms: [], type: 'reading_material' }).some((x) => x.check === 'stand_in'));
  assert.deepEqual(styleLeftovers('# Arus Kas\n\nSebuah kedai kopi, sebut saja Kopi Senja, menjual 200 gelas sehari.\n', { lang: 'id', terms: [], type: 'reading_material', refText: '' }), []);
});

test('a retold made-up sentence is kept only when it keeps the numbers and the Markdown and drops the label', async () => {
  const { retellProblem } = await import('./style.ts');
  const before = '**Contoh fiktif.** PT Kopi Senja mencatat penjualan Rp50.000.000 secara kredit.';
  assert.equal(retellProblem(before, '**Contoh.** Sebuah kedai kopi, sebut saja Kopi Senja, mencatat penjualan Rp50.000.000 secara kredit.', 'id'), null);
  assert.match(retellProblem(before, '**Contoh.** Sebuah kedai kopi, sebut saja Kopi Senja, mencatat penjualan Rp5.000.000 secara kredit.', 'id')!, /number/);
  assert.match(retellProblem(before, '**Contoh fiktif.** Kopi Senja mencatat penjualan Rp50.000.000 secara kredit.', 'id')!, /label/);
  assert.match(retellProblem(before, 'Contoh. Kopi Senja mencatat penjualan Rp50.000.000 secara kredit.', 'id')!, /Markdown/);
  assert.match(retellProblem(before, '**Contoh.** Sebuah kedai, sebut saja begitu, mencatat penjualan Rp50.000.000.', 'id')!, /name/);
  assert.match(retellProblem('Bayangkan Anda punya kedai.', 'Bayangkan kamu punya kedai.', 'id')!, /opener|address/);
  assert.match(retellProblem(before, before, 'id')!, /unchanged/);
  // live test 2026-12-08: the AI swapped the business's name for the prompt's example and added a sector
  const nus = 'PT Kopi Nusantara adalah perusahaan fiktif yang menjual kopi kemasan secara daring.';
  assert.match(retellProblem(nus, 'Sebuah kedai kopi, sebut saja Kopi Senja, menjual kopi kemasan secara daring.', 'id')!, /names/);
  assert.equal(retellProblem(nus, 'Sebuah perusahaan, sebut saja Kopi Nusantara, menjual kopi kemasan secara daring.', 'id'), null);
  const inov = 'Anda adalah analis keuangan di sebuah startup fiktif bernama **PT Inovasi Cerah** (contoh fiktif).';
  assert.match(retellProblem(inov, 'Anda adalah analis keuangan di sebuah startup, sebut saja **Inovasi Cerah**, yang bergerak di bidang SaaS.', 'id')!, /SaaS/);
  assert.equal(retellProblem(inov, 'Anda adalah analis keuangan di sebuah startup, sebut saja **Inovasi Cerah**.', 'id'), null);
});
