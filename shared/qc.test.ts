import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleProvenance, languageShares, longestSharedRun, markingLeaks, wrongLanguage, quizStudentText, sameFileWarnings, selfCitations, chartProblems, imageProblems, inventedLabels, leftoverSymbols, otherModuleHits, regulationRefs, sharedShare, staleStats, titleFits, visibleText } from './qc.ts';

test('visible text drops tags and decodes entities', () => {
  assert.equal(visibleText('<h2>Arus &amp; kas</h2><p>Uang <em>masuk</em></p><script>x</script>'), 'Arus & kas Uang masuk');
});

test('a clean page has no leftover symbols', () => {
  assert.deepEqual(leftoverSymbols('Arus kas Rp12 juta, margin 35% dan x < y untuk UMKM. Baca selengkapnya.'), []);
});
test('leftover Markdown, LaTeX, backticks, braces, tags, link syntax and emoji are found', () => {
  const hits = leftoverSymbols('**tebal** ## Judul | --- | $$x^2$$ \\frac{a}{b} `kode` {{nama}} <div> [teks](http://a.b) 🚀');
  for (const k of ['bold', 'heading', 'table', 'latex', 'backtick', 'braces', 'tag', 'link', 'emoji']) assert.ok(hits.includes(k), k);
});

test('invented-example words are found in student text', () => {
  assert.deepEqual(inventedLabels('Kasus fiktif ini dan skenario hipotetis, a fictional shop, a hypothetical case.'), ['fiktif', 'hipotetis', 'fictional', 'hypothetical']);
  assert.deepEqual(inventedLabels('Bayangkan sebuah toko kopi di Bandung.'), []);
});

test('the title fits when a content word of it is in the first 300 words', () => {
  assert.equal(titleFits('Membaca Arus Kas dan Runway', 'Bayangkan toko kopi. Runway adalah berapa bulan kas bertahan.'), true);
  assert.equal(titleFits('Membaca Arus Kas dan Runway', 'Hukum perjanjian mengatur hak dan kewajiban para pihak dalam kontrak.'), false);
  assert.equal(titleFits('Dan', 'apa saja'), true); // no content word to test
});

test('a bar chart must start at zero, parts of a whole add to 100, labels and values match and the unit shows', () => {
  const bars = (series: { label: string; value: number }[], unit?: string) => ({ type: 'bar' as const, unit, series });
  assert.deepEqual(chartProblems(bars([{ label: 'A', value: 10 }, { label: 'B', value: 20 }], 'Rp juta')), []);
  assert.ok(chartProblems(bars([{ label: 'A', value: 10 }, { label: 'B', value: -5 }], 'Rp')).some((p) => /zero|negative/i.test(p)));
  assert.ok(chartProblems(bars([{ label: 'A', value: 10 }, { label: '', value: 20 }], 'Rp')).some((p) => /label/i.test(p)));
  assert.ok(chartProblems(bars([{ label: 'A', value: 10 }, { label: 'B', value: 20 }])).some((p) => /unit/i.test(p)));
  const donut = (vals: number[]) => ({ type: 'donut' as const, unit: '%', series: vals.map((value, i) => ({ label: `P${i}`, value })) });
  assert.deepEqual(chartProblems(donut([60, 30, 10])), []);
  assert.ok(chartProblems(donut([60, 30, 20])).some((p) => /100/.test(p)));
});

test('a chart axis that starts above zero is reported', () => {
  const c = { type: 'bar' as const, unit: 'Rp', axisMin: 50, series: [{ label: 'A', value: 60 }, { label: 'B', value: 70 }] };
  assert.ok(chartProblems(c).some((p) => /zero/i.test(p)));
});

test('pictures need to exist inside the package, alt text and at most 300 KB', () => {
  const files = new Map([['figures/a.svg', 1200], ['figures/big.png', 400_000]]);
  assert.deepEqual(imageProblems('![Peta konsep](figures/a.svg)', files), []);
  const bad = imageProblems('![](figures/a.svg) ![Besar](figures/big.png) ![Hilang](figures/none.svg) ![Luar](https://x.y/z.png)', files);
  assert.ok(bad.some((p) => /alt/i.test(p)));
  assert.ok(bad.some((p) => /300/.test(p)));
  assert.ok(bad.some((p) => /none\.svg/.test(p)));
  assert.ok(bad.some((p) => /outside|not in the package/i.test(p)));
});

test('text that names another module or course is found', () => {
  const own = { title: 'Startup Finance', moduleNo: 6 };
  const others = [{ title: 'Product and Innovation', moduleNo: 11 }, { title: 'Legal Aspects of Business', moduleNo: 7 }];
  assert.deepEqual(otherModuleHits('Seperti di Modul 6 kita belajar kas.', own, others), []);
  const hits = otherModuleHits('Ingat Modul 11 tentang Product and Innovation dan modul 7.', own, others);
  assert.ok(hits.some((h) => /Modul 11/.test(h)) && hits.some((h) => /Product and Innovation/.test(h)) && hits.some((h) => /Modul 7|modul 7/i.test(h)));
});

test('shared 8-word runs between two texts are counted as a share of the first', () => {
  const a = 'laporan laba rugi menunjukkan apakah usaha menghasilkan laba pada satu periode tertentu saja';
  assert.ok(sharedShare(a, `awal ${a} akhir`) > 0.9);
  assert.equal(sharedShare(a, 'tidak ada kesamaan sama sekali di sini ya'), 0);
});

test('regulations and their years are listed for the lecturer to confirm', () => {
  const r = regulationRefs('Menurut UU No. 6 Tahun 2023 dan KBLI 2015, juga POJK 22/2023 dan SNI ISO 9001:2015.');
  const names = r.map((x) => x.ref);
  assert.ok(names.some((n) => /UU No\. 6 Tahun 2023/.test(n)));
  assert.ok(names.some((n) => /KBLI 2015/.test(n)));
  assert.ok(names.some((n) => /POJK 22\/2023/.test(n)));
  assert.ok(names.some((n) => /ISO 9001:2015/.test(n)));
  assert.equal(r.find((x) => /KBLI/.test(x.ref))?.year, 2015);
  assert.deepEqual(regulationRefs('Tidak ada aturan di sini.'), []);
});

test('statistics older than five years are flagged', () => {
  const found = staleStats('Pada 2016 pangsa pasar 35%. Tahun 2024 naik 12% dan di 2019 sebesar 8 juta.', 2026);
  assert.deepEqual(found.map((x) => x.year), [2016, 2019]);
  assert.deepEqual(staleStats('Pada 2024 naik 12%.', 2026), []);
});

test('where examples come from: imagined openings and cited sources are found', () => {
  const md = 'Bayangkan Anda membuka kedai kopi di Malang dengan modal Rp50 juta. Kas habis dalam tiga bulan.\n\nMenurut BPS, usaha mikro tumbuh pada 2024 (Sumber: BPS 2024).\n\nImagine a shop that sells online.';
  const p = exampleProvenance(md);
  assert.equal(p.imagined.length, 2);
  assert.match(p.imagined[0], /^Bayangkan Anda membuka kedai kopi/);
  assert.ok(p.cited >= 2);
  assert.deepEqual(exampleProvenance('Arus kas adalah uang yang masuk dan keluar.'), { imagined: [], cited: 0 });
});
test('the student text of a quiz question holds the stem, options, feedback and explanation', () => {
  const t = quizStudentText({ text: 'Stem', explanation: 'Why', options: [{ text: 'A1', feedback: 'F1' }, { text: 'B1' }] });
  for (const w of ['Stem', 'Why', 'A1', 'F1', 'B1']) assert.ok(t.includes(w));
});

test('admission says when an answer key and a practice file are the same bytes', () => {
  const w = sameFileWarnings([
    { title: 'Modul 6 - Build Your Own P&L (Kunci)', sha256: 'e3d6' },
    { title: 'Modul 6 - Build Your Own P&L (Latihan)', sha256: 'e3d6' },
    { title: 'about', sha256: 'aaaa' },
  ]);
  assert.equal(w.length, 1); assert.equal(w[0].keyAndPractice, true); assert.match(w[0].detail, /students would get the answers/);
  const plain = sameFileWarnings([{ title: 'Bab 1', sha256: 'x' }, { title: 'Bab 1 (copy)', sha256: 'x' }]);
  assert.equal(plain.length, 1); assert.equal(plain[0].keyAndPractice, false);
  assert.deepEqual(sameFileWarnings([{ title: 'A', sha256: '1' }, { title: 'B', sha256: '2' }, { title: 'C' }]), []);
});

test('naming the course plan to students is counted; other sources and "modul ini" are not', () => {
  const plan = ['Modul 6 - Startup Finance Intelligence'];
  assert.equal(selfCitations('Modul 6 - Startup Finance Intelligence memberi contoh. Modul 6 juga menyebut SAK EMKM.', plan, 6), 2);
  assert.equal(selfCitations('Menurut BPS (2024), usaha mikro tumbuh. Modul ini membahas kas. Modul 7 membahas hukum.', plan, 6), 0);
  assert.equal(selfCitations('Startup Finance Intelligence adalah nama mata kuliah ini.', plan, undefined), 0);
});

test('a copied sentence is found by its length even when it is a small share of a long page', () => {
  const copied = 'laporan laba rugi menunjukkan apakah usaha menghasilkan laba pada satu periode tertentu saja dan neraca menunjukkan posisi pada satu tanggal tertentu';
  const page = `${Array.from({ length: 300 }, (_, i) => `kata${i}`).join(' ')} ${copied}.`;
  assert.ok(sharedShare(page, copied) < 0.05);
  assert.equal(longestSharedRun(page, copied), copied.split(' ').length);
  assert.equal(longestSharedRun('arus kas adalah uang yang masuk dan keluar dari usaha', 'modal kerja adalah selisih aset lancar dan utang lancar'), 0);
});

test('an admitted file’s real name is not counted as the course naming its plan', () => {
  const guide = 'Unduh berkas `Modul 6 - Build Your Own P&L (Latihan).xlsx`, lalu buka. Kerjakan di Modul 6 - Build Your Own P&L (Latihan).xlsx juga.';
  assert.equal(selfCitations(guide, ['Modul 6 - Startup Finance Intelligence'], 6), 0);
  assert.equal(selfCitations('Seperti dijelaskan dalam Modul 6, laba bukan kas.', ['Modul 6 - Startup Finance Intelligence'], 6), 1);
});

/* ---- QA 2026-12-07: an English course wrote its week 1 in Indonesian, and no check said so ---- */
const ID_TEXT = 'Bayangkan Anda punya kedai kopi kecil. Bulan ini Anda mengirim 200 bungkus kopi ke sebuah kantor. Kantornya akan membayar bulan depan. Anda mencatat penjualan itu di pembukuan bulan ini, jadi laba terlihat bagus. Tetapi uang di rekening tidak bertambah. Anda masih harus membayar gaji barista dan sewa tempat minggu ini. Bagaimana bisa laba naik, tetapi kas justru menipis? Ini adalah kunci untuk membaca keuangan usaha dengan benar.';
const EN_TEXT = 'Imagine you run a small coffee shop. This month you send 200 packs of coffee to an office. The office will pay next month. You record the sale in this month, so your profit looks good. But the money in the bank does not grow. You still have to pay the barista and the rent this week. How can profit go up while cash goes down? This is the key to reading the numbers of a business in the right way.';
test('a page in the other language is found; course terms in English inside Indonesian text are fine', () => {
  assert.match(wrongLanguage(ID_TEXT, 'en')!, /Indonesian/);
  assert.equal(wrongLanguage(EN_TEXT, 'en'), undefined);
  assert.equal(wrongLanguage(ID_TEXT, 'id'), undefined);
  assert.match(wrongLanguage(EN_TEXT, 'id')!, /English/);
  const mixed = ID_TEXT.replace('Bayangkan', 'Bayangkan (*cash flow*, *burn rate*, *accrual accounting*)');
  assert.equal(wrongLanguage(mixed, 'id'), undefined);
  assert.equal(wrongLanguage('Kas naik. Laba turun.', 'en'), undefined, 'too short to judge');
  const sh = languageShares(ID_TEXT); assert.ok(sh.id > 0.1 && sh.en < 0.03, JSON.stringify(sh));
});

/* ---- QA 2026-12-07: the export stopped on 9 pages because a reading used the course terms the marking guide accepts ---- */
const GRADING = [{ grading: [{
  concepts: [{ id: 'c1', meaning: 'laba dicatat saat hak tagih muncul', accepted: ['accrual profit', 'arus kas operasi negatif', 'accounts receivable'], points: 2, required: true }],
  notCredit: ['menyebut istilah tanpa alasan'],
  examples: [
    { answer: 'PT Lorem mencatat laba Rp120 juta tetapi arus kas operasinya negatif karena piutang naik Rp65 juta dan pelanggan membayar setelah 45 hari, jadi kas tertahan di tagihan.', score: 10, why: 'Jawaban lengkap: menyebut piutang, waktu bayar dan dampaknya pada kas dengan angka dari kasus.' },
  ],
}] }] as any;
test('course terms the marking guide accepts are not a leak; a copied sample answer or the guide heading is', () => {
  const reading = 'Arus kas operasi negatif bisa muncul walau ada accrual profit. Accounts receivable adalah tagihan yang belum dibayar pelanggan.';
  assert.deepEqual(markingLeaks(reading, GRADING), []);
  const copied = `Contoh: PT Lorem mencatat laba Rp120 juta tetapi arus kas operasinya negatif karena piutang naik Rp65 juta dan pelanggan membayar setelah 45 hari.`;
  assert.match(markingLeaks(copied, GRADING)[0], /sample answer/);
  assert.match(markingLeaks('## Panduan penilaian\n\nSkor 10.', GRADING)[0], /marking guide/);
  assert.match(markingLeaks('Jawaban lengkap: menyebut piutang, waktu bayar dan dampaknya pada kas dengan angka dari kasus.', GRADING)[0], /lecturer/);
});

/* ---- made-up examples, lessons of the Module 6 training copy (2026-12-07) ---- */
import { storyOpeners, unlabelTitle, unbackedCompanies, unlabelHeadings } from './qc.ts';

test('more label words are found: fiktifnya, rekaan, fictitious, made-up', () => {
  assert.deepEqual(inventedLabels('Nama fiktifnya Kopi Senja, angka rekaan, a fictitious firm, a made-up shop.'), ['fiktifnya', 'rekaan', 'fictitious', 'made-up']);
  assert.deepEqual(inventedLabels('Hipotesis riset dan aplikasi simulasi arus kas.'), [], 'hipotesis and simulasi are ordinary words');
});

test('a title, heading or table head loses its made-up label and keeps the rest', () => {
  assert.equal(unlabelTitle('Membedah Laporan Keuangan Startup Fiktif'), 'Membedah Laporan Keuangan Startup');
  assert.equal(unlabelTitle('Skenario (contoh fiktif)'), 'Skenario');
  assert.equal(unlabelTitle('Contoh Fiktif: Laba Positif, Kas Nol'), 'Contoh: Laba Positif, Kas Nol');
  assert.equal(unlabelTitle('Fictional Example: Racik Rasa Coffee Shop'), 'Example: Racik Rasa Coffee Shop');
  assert.equal(unlabelTitle('PT Inovasi Cerah (fictional)'), 'PT Inovasi Cerah');
  assert.equal(unlabelTitle('Arus Kas dan Runway'), 'Arus Kas dan Runway');
  assert.equal(unlabelTitle('Hipotesis (H1) penelitian'), 'Hipotesis (H1) penelitian');
});

test('headings and table rows of the student part lose labels; prose and the lecturer notes stay as written', () => {
  const md = '# Studi Kasus Fiktif\n\n## Skenario (contoh fiktif)\n\nIni kasus fiktif.\n\n| Pos | PT Kopi Senja (fiktif) |\n|---|---|\n| Kas | Rp10 juta |\n\n## Catatan untuk dosen\n\n### Kasus fiktif\n';
  assert.equal(unlabelHeadings(md), '# Studi Kasus\n\n## Skenario\n\nIni kasus fiktif.\n\n| Pos | PT Kopi Senja |\n|---|---|\n| Kas | Rp10 juta |\n\n## Catatan untuk dosen\n\n### Kasus fiktif\n');
});

test('story openers are found at the start of a sentence, not inside one', () => {
  assert.deepEqual(storyOpeners('Bayangkan Anda punya kedai. **Bayangkan** juga harga naik. Imagine a shop.'), ['Bayangkan', 'Bayangkan', 'Imagine']);
  assert.deepEqual(storyOpeners('Sulit dibayangkan bahwa kas habis. Coba bayangkan lagi.'), []);
  assert.deepEqual(storyOpeners('Misalkan harga naik 10%, maka margin turun. Suppose the price rises.'), [], 'worked reasoning is not a story');
});

test('a stand-in story counts as an imagined example in the hidden record', () => {
  const p = exampleProvenance('Sebuah kedai kopi, sebut saja Kopi Senja, menjual 200 gelas sehari. A bakery, let\'s call it Roti Pagi, sells bread.');
  assert.equal(p.imagined.length, 2);
  assert.match(p.imagined[0], /sebut saja Kopi Senja/);
});

test('company names no reference gives and no stand-in introduces are found', () => {
  const refs = 'laporan pt garuda indonesia (persero) tbk tahun 2020 mencatat ekuitas negatif.';
  // a real company the references name is fine; a made-up "PT" name told as if registered is not
  assert.deepEqual(unbackedCompanies('PT Garuda Indonesia mencatat rugi. PT Kopi Nusantara menjual kopi kemasan.', refs), ['PT Kopi Nusantara']);
  // introduced as a stand-in: fine, also when the name comes back later in the text
  assert.deepEqual(unbackedCompanies('Sebuah startup, sebut saja **PT Inovasi Cerah**, menjual perangkat lunak. PT Inovasi Cerah lalu merugi.', refs), []);
  // "Tbk" says listed on the stock exchange: never for a made-up business, stand-in or not
  assert.deepEqual(unbackedCompanies('Sebuah pabrik, sebut saja PT Maju Jaya Tbk, berdiri 2010.', refs), ['PT Maju Jaya Tbk']);
  assert.deepEqual(unbackedCompanies('PT wajib melapor. CV kecil sering lupa.', refs), [], '"PT" and "CV" as plain words');
  assert.deepEqual(unbackedCompanies('Klien kami PT Logistik Cepat Nusantara\n\nPerusahaan ini tumbuh.', refs), ['PT Logistik Cepat Nusantara'], 'a name ends at the line break');
});

test('a label alone on its line loses the label word', () => {
  assert.equal(unlabelHeadings('**Contoh fiktif:**\n\nKopi Senja menjual 200 gelas.'), '**Contoh:**\n\nKopi Senja menjual 200 gelas.');
  assert.equal(unlabelHeadings('*Kasus fiktif*\n\nKopi Senja.'), '*Kasus*\n\nKopi Senja.');
  assert.equal(unlabelHeadings('**Penting:**\n\nTeks.'), '**Penting:**\n\nTeks.');
});
