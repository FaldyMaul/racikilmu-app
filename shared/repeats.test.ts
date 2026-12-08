// Text copied between the pages of a week (8 December 2026): the scorecard's "Text repeated between pages" was 5% in the
// new system (Modules 6-11: 0-4%), mostly a glossary that gave the reading's definitions word for word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COPY_RUN, glossaryCopies, glossaryMeanings, proseOf, sharedPhrases, weekRepeats } from './repeats.ts';
import { activityFit, fitAsk } from './activities.ts';

// the reading and glossary of week 1 of the QA test course (2026-12-07), shortened
const reading = `# Arus kas usaha rintisan

**Arus kas operasi** (*operating cash flow*) adalah uang dari kegiatan jual beli sehari-hari, seperti penerimaan pelanggan dan pembayaran pemasok. Angka ini menunjukkan apakah usaha bisa hidup dari penjualannya sendiri.

**Piutang usaha** (*accounts receivable*) adalah tagihan kepada pelanggan yang belum dibayar meskipun barang atau jasanya sudah diserahkan.

## Daftar pustaka

- Ikatan Akuntan Indonesia. (2016). *SAK EMKM*. Jakarta: IAI.
`;
const copied = `# Glosarium pekan 1

- **Arus kas operasi** (*operating cash flow*): uang dari kegiatan jual beli sehari-hari, seperti penerimaan pelanggan dan pembayaran pemasok. Contoh: kedai menerima Rp2 juta dari pembeli.
- **Piutang usaha** (*accounts receivable*): tagihan kepada pelanggan yang belum dibayar meskipun barang atau jasanya sudah diserahkan.
`;
const ownWords = `# Glosarium pekan 1

- **Arus kas operasi** (*operating cash flow*): kas masuk dan keluar dari usaha inti setiap hari. Contoh: bengkel menerima bayaran servis dan membeli oli.
- **Piutang usaha** (*accounts receivable*): penjualan yang uangnya belum Anda terima. Contoh: katering mengirim pesanan, kantor membayar bulan depan.
`;

test('shared phrases: runs of n words or more in a row, joined, in the first text’s order', () => {
  assert.deepEqual(sharedPhrases('satu dua tiga empat lima enam tujuh delapan sembilan x y', 'a satu dua tiga empat lima enam tujuh delapan sembilan b', COPY_RUN), ['satu dua tiga empat lima enam tujuh delapan sembilan']);
  assert.deepEqual(sharedPhrases('satu dua tiga empat lima enam tujuh', 'satu dua tiga empat lima enam tujuh', COPY_RUN), [], 'seven words are not a copy');
});

test('a glossary meaning that copies the reading is found; the term and its English term may repeat', () => {
  const c = glossaryCopies(reading, copied);
  assert.deepEqual(c.map((x) => x.term), ['Arus kas operasi', 'Piutang usaha']);
  assert.match(c[0].phrase, /^uang dari kegiatan jual beli sehari hari/);
  assert.deepEqual(glossaryCopies(reading, ownWords), [], 'the same meanings in the glossary’s own words pass');
  assert.equal(glossaryMeanings(copied)[0].meaning.startsWith('uang dari'), true, 'the "**term** (*English*):" head is left out');
});

test('the prose of a page leaves out headings and the reference list', () => {
  const p = proseOf(reading);
  assert.doesNotMatch(p, /Arus kas usaha rintisan|Daftar pustaka|Ikatan Akuntan/);
  assert.match(p, /penerimaan pelanggan/);
});

test('week repeats: the pairs of pages that share 8 words in a row, and the share of the week’s runs', () => {
  const pages = (g: string) => [{ key: '1.1', label: 'reading', text: proseOf(reading) }, { key: '1.1b', label: 'glossary', text: glossaryMeanings(g).map((x) => x.meaning).join('\n') }];
  const bad = weekRepeats(pages(copied));
  assert.equal(bad.pairs.length, 1);
  assert.ok(bad.share > 0.3, `share ${bad.share}`);
  const good = weekRepeats(pages(ownWords));
  assert.deepEqual([good.pairs.length, good.share], [0, 0]);
});

test('an app guide that explains a reading term again in its words is written once more, told what it copied', () => {
  const guide = `# Kalkulator arus kas\n\n**Tujuan:** latih membaca arus kas.\n\nIngat, arus kas operasi adalah uang dari kegiatan jual beli sehari-hari, seperti penerimaan pelanggan dan pembayaran pemasok.\n`;
  const fit = activityFit('embedded_interactive_app', guide, { lang: 'id', reading: proseOf(reading) });
  assert.equal(fit.copies?.length, 1);
  assert.ok(fit.problems.some((p) => /copied from the reading/.test(p)));
  const ask = fitAsk('embedded_interactive_app', fit);
  assert.match(ask, /copied from the reading: "adalah uang dari kegiatan jual beli/);
  assert.match(ask, /do not explain its terms again/);
  // a guided activity that only copies keeps its steps
  const ga = fitAsk('guided_activity', { problems: ['1 sentence copied from the reading'], score: 20, copies: ['x y'] });
  assert.match(ga, /Keep the steps/); assert.doesNotMatch(ga, /at most 6 steps/);
});
