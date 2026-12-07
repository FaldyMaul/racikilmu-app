import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Item, ItemType, Week } from './course.ts';
import {
  boldOnlyGlossary, backfillParts, keepVideos, liveVideoKeys, practiseEveryConcept, boldTerms, courseMapLines, partIdOf, demoteUnpractised, forumWeeksCheck, keepGlossaryInReading, limitBoldTerms, glossaryShort, glossarySync, jobOf, orderCheck, rolesCheck, sortWeekItems, weekOverviewMarkdown, weekWords, weekWordsCheck,
} from './outline.ts';

const item = (key: string, type: ItemType, extra: Partial<Item> = {}): Item => ({
  key, type, title: `Item ${key}`, minutes: 30, points: 0, bloom: 'Apply', cpmk: 'CPMK-1', mainCompetency: 'C1.1', alsoCompetencies: [], outcomes: ['Menghitung arus kas'], description: '', sources: [], ...extra,
});
const concepts = [{ id: 'K1', name: 'arus kas', en: 'cash flow', oneLine: 'Uang yang masuk dan keluar.' }, { id: 'K2', name: 'laba bersih', en: 'net income', oneLine: 'Sisa pendapatan setelah beban.' }];
const week = (n: number, items: Item[], extra: Partial<Week> = {}): Week => ({ week: n, phase: 'P1', title: `Minggu ${n}`, question: 'Mengapa usaha yang untung bisa kehabisan uang?', competencies: ['C1.1'], budget: 1020, finalWeek: false, items, coreConcepts: concepts, prerequisites: ['Pendapatan dan beban.'], ...extra });
const good = () => week(1, [
  item('1.0', 'week_overview'), item('1.1', 'reading_material'), item('1.1b', 'glossary'),
  item('1.2A', 'video_lecture', { job: 'visual_explainer', concepts: ['K1'] }), item('1.2B', 'video_lecture', { job: 'worked_case', concepts: ['K2'] }),
  item('1.4', 'guided_activity', { concepts: ['K2'] }), item('1.5', 'interactive_poll', { job: 'misconception_check', concepts: ['K1'], position: 'after' }), item('1.3', 'interactive_quiz'),
]);

test('every item gets a job from its type list; old items get the default (videos by their letter)', () => {
  assert.equal(jobOf(item('1.1', 'reading_material')), 'prepare');
  assert.equal(jobOf(item('1.2A', 'video_lecture')), 'visual_explainer');
  assert.equal(jobOf(item('1.2B', 'video_lecture')), 'worked_case');
  assert.equal(jobOf(item('1.2B', 'video_lecture', { job: 'summary' as never })), 'worked_case'); // a summary is never a video job
  assert.equal(jobOf(item('1.5', 'interactive_poll', { job: 'misconception_check' })), 'misconception_check');
});

test('items are sorted in the fixed order: overview, poll before, reading, glossary, videos, app, activity, forum, poll after, quiz', () => {
  const xs = [item('1.3', 'interactive_quiz'), item('1.5', 'interactive_poll', { position: 'before' }), item('1.6', 'discussion_forum'), item('1.2B', 'video_lecture'), item('1.1', 'reading_material'),
    item('1.7', 'embedded_interactive_app'), item('1.2A', 'video_lecture'), item('1.1b', 'glossary'), item('1.0', 'week_overview'), item('1.4', 'guided_activity')];
  assert.deepEqual(sortWeekItems(xs).map((i) => i.key), ['1.0', '1.5', '1.1', '1.1b', '1.2B', '1.2A', '1.7', '1.4', '1.6', '1.3']);
  assert.deepEqual(sortWeekItems([item('1.5', 'interactive_poll'), item('1.3', 'interactive_quiz'), item('1.1', 'reading_material')]).map((i) => i.key), ['1.1', '1.5', '1.3']);
});

test('order: passes in the fixed order, flags a week the lecturer reordered (check only)', () => {
  assert.equal(orderCheck([good()]).level, 'ok');
  const w = good(); w.items = [w.items[1], w.items[0], ...w.items.slice(2)];
  const c = orderCheck([w]);
  assert.equal(c.level, 'check');
  assert.deepEqual(c.itemKeys, ['1.1']); // the item that came too early (a quiz dragged to the top flags only the quiz)
  const q = good(); q.items = [q.items.at(-1)!, ...q.items.slice(0, -1)];
  assert.deepEqual(orderCheck([q]).itemKeys, ['1.3']);
});

test('roles: a well planned week passes', () => {
  const c = rolesCheck([good()]);
  assert.equal(c.level, 'ok', c.detail);
});

test('roles: two items with the same job on one concept, a concept nobody practises, an activity that copies the app (fix)', () => {
  const twins = good(); twins.items[4] = item('1.2B', 'video_lecture', { job: 'visual_explainer', concepts: ['K1'] });
  const c1 = rolesCheck([twins]);
  assert.equal(c1.level, 'fix'); assert.match(c1.detail, /same job/); assert.deepEqual(c1.itemKeys?.sort(), ['1.2A', '1.2B']);
  const unpractised = good(); unpractised.items = unpractised.items.filter((i) => i.type !== 'guided_activity');
  const c2 = rolesCheck([unpractised]);
  assert.equal(c2.level, 'fix'); assert.match(c2.detail, /laba bersih/);
  const copy = good(); copy.items.splice(5, 0, item('1.7', 'embedded_interactive_app', { concepts: ['K2'] }));
  const c3 = rolesCheck([copy]);
  assert.equal(c3.level, 'fix'); assert.match(c3.detail, /app already practises/); assert.deepEqual(c3.itemKeys, ['1.4']);
});

test('roles: a poll and a forum on one concept need the forum to build on the poll', () => {
  const w = good(); w.items.splice(6, 0, item('1.6', 'discussion_forum', { job: 'argue', concepts: ['K1'] }));
  assert.equal(rolesCheck([w]).level, 'fix');
  w.items[6].followsPoll = true;
  assert.equal(rolesCheck([w]).level, 'ok');
});

test('roles: an outline planned before core concepts existed only gets a yellow note, and only for a week with no practice item', () => {
  const old = week(2, [item('2.1', 'reading_material'), item('2.2A', 'video_lecture'), item('2.3', 'interactive_quiz')], { coreConcepts: undefined, prerequisites: undefined });
  const c = rolesCheck([old]);
  assert.equal(c.level, 'check'); assert.match(c.detail, /no practice item/);
  old.items.push(item('2.4', 'guided_activity'));
  assert.equal(rolesCheck([old]).level, 'ok');
});

test('forums: 2 to 3 of 7 teaching weeks (check)', () => {
  const ws = Array.from({ length: 7 }, (_, i) => week(i + 1, [item(`${i + 1}.1`, 'reading_material'), ...(i < 2 ? [item(`${i + 1}.6`, 'discussion_forum')] : [])]));
  assert.equal(forumWeeksCheck([...ws, { ...week(8, []), finalWeek: true }]).level, 'ok');
  for (const w of ws) w.items.push(item(`${w.week}.6`, 'discussion_forum'));
  const c = forumWeeksCheck(ws);
  assert.equal(c.level, 'check'); assert.match(c.detail, /7 weeks/);
});

const GLOSS = `# Glosarium Minggu 1

- **arus kas** (*cash flow*): uang yang masuk dan keluar dari usaha dalam satu periode. Contoh: toko menerima Rp5.000.000 dan membayar Rp2.000.000.
- **laba bersih** (*net income*): sisa pendapatan setelah semua beban dikurangi. Contoh: pendapatan Rp100 juta, beban Rp80 juta.
- **pendapatan** (*revenue*): uang dari penjualan barang atau jasa. Contoh: penjualan kopi bulan Maret.
- **beban** (*expense*): biaya yang dipakai untuk menjalankan usaha. Contoh: gaji dan sewa.
- **piutang** (*accounts receivable*): uang yang belum dibayar pelanggan. Contoh: penjualan dengan tempo 30 hari.
- **runway**: berapa bulan uang kas cukup untuk membayar beban. Contoh: kas Rp60 juta, beban Rp10 juta sebulan, runway 6 bulan.`;

test('glossary_short: 6 to 10 terms and at most 300 words', () => {
  assert.deepEqual(glossaryShort(GLOSS, 1), { terms: 6, words: glossaryShort(GLOSS, 1).words, ok: true });
  assert.ok(glossaryShort(GLOSS, 1).words <= 300);
  const few = GLOSS.split('\n').slice(0, 5).join('\n');
  assert.equal(glossaryShort(few, 1).ok, false);
  const long = `${GLOSS}\n\n${'Kata tambahan untuk menguji batas panjang. '.repeat(40)}`;
  assert.equal(glossaryShort(long, 1).ok, false);
});

test('glossary_sync: every glossary term is in the reading; every bold term of the reading is in a glossary', () => {
  const reading = '# Arus kas\n\n**Arus kas** (*cash flow*) adalah uang yang masuk dan keluar. **Laba bersih** (*net income*) adalah sisa pendapatan setelah beban. Pendapatan datang dari penjualan; beban dipakai untuk usaha. Piutang belum dibayar pelanggan. Runway menunjukkan berapa bulan kas cukup.';
  assert.deepEqual(glossarySync(reading, GLOSS, [], 1), { missingInReading: [], notInGlossary: [] });
  const r2 = reading.replace('Piutang belum dibayar pelanggan. ', '').replace('adalah uang', 'adalah uang. **Modal kerja** juga');
  const s = glossarySync(r2, GLOSS, [], 1);
  assert.deepEqual(s.missingInReading, ['piutang']);
  assert.deepEqual(s.notInGlossary, ['Modal kerja']);
  // a term from an earlier week's glossary may be bold again; a bold label ending in a colon is not a term
  assert.deepEqual(glossarySync(`${reading} **Modal kerja** tetap penting. **Langkah 1:** hitung.`, GLOSS, [{ term: 'modal kerja', definition: 'x', firstWeek: 1 }], 2).notInGlossary, []);
  // bold amounts, labels with a dash and the fictional-case marker are not terms (false alarms on Module 6)
  const marks = `${reading} **Rp10.000** per unit. **Total aset: Rp700.000.000**. **Opsi 1 — Pinjaman bank** dan **contoh fiktif**.`;
  assert.deepEqual(glossarySync(marks, GLOSS, [], 1).notInGlossary, []);
  // "long form (short form)" is known when either form is in a glossary
  assert.deepEqual(glossarySync(`${reading} **Days Sales Outstanding (DSO)** naik.`, GLOSS, [{ term: 'DSO', definition: 'x', firstWeek: 1 }], 2).notInGlossary, []);
});

test('week_words: counts student words without the Pendalaman part and lecturer notes; flags a week over the limit', () => {
  const md = `# Bacaan\n\n${'kata '.repeat(100)}\n\n## Pendalaman\n\n${'tambahan '.repeat(500)}\n\n## Catatan untuk dosen\n\n${'dosen '.repeat(300)}`;
  const w = weekWords([{ key: '1.1', type: 'reading_material', md }]);
  assert.equal(w.total, 102);
  assert.equal(weekWordsCheck(w, 2800, 1).level, 'ok');
  const big = weekWords([{ key: '1.1', type: 'reading_material', md: `# Bacaan\n\n${'kata '.repeat(2500)}` }, { key: '1.4', type: 'guided_activity', md: `# Aktivitas\n\n${'kata '.repeat(600)}` }]);
  const c = weekWordsCheck(big, 2800, 1);
  assert.equal(c.level, 'check');
  assert.match(c.detail, /3\.104|3,104/);
  assert.deepEqual(c.itemKeys, ['1.1', '1.4']); // both over their share (reading 1,000, guided activity 450)
});

test('the week overview is built from the outline: question, concepts, what to know first, items with minutes, total, under 200 words', () => {
  const md = weekOverviewMarkdown(good(), 'id');
  assert.match(md, /^# Pengantar Minggu 1: Minggu 1/);
  assert.match(md, /Mengapa usaha yang untung bisa kehabisan uang\?/);
  assert.match(md, /arus kas \(\*cash flow\*\)/);
  assert.match(md, /Yang perlu Anda tahu sebelumnya/);
  assert.match(md, /Bacaan: Item 1\.1 \(30 menit\)/);
  assert.match(md, /Total waktu: sekitar 240 menit/);
  assert.doesNotMatch(md, /Item 1\.0/); // the overview does not list itself
  assert.ok(md.split(/\s+/).length <= 200, `${md.split(/\s+/).length} words`);
  assert.doesNotMatch(md, /[—–]/);
  assert.match(weekOverviewMarkdown(good(), 'en'), /^# Week 1 overview: Minggu 1/);
  // a title that already names its kind is not prefixed again ("Kuis mingguan: Kuis Mingguan ...")
  const w = good(); const q = w.items.find((i) => i.type === 'interactive_quiz')!; q.title = 'Kuis Mingguan: Arus Kas';
  const md2 = weekOverviewMarkdown(w, 'id');
  assert.match(md2, /\d\. Kuis Mingguan: Arus Kas \(/);
  assert.doesNotMatch(md2, /Kuis mingguan: Kuis Mingguan/);
});

test('the course map lists every teaching week with its core concepts, then the final week', () => {
  const ws = [good(), week(2, [item('2.1', 'reading_material')], { title: 'Unit economics', coreConcepts: [{ id: 'K1', name: 'margin kontribusi', oneLine: 'x' }] }), { ...week(3, []), title: 'Asesmen akhir', finalWeek: true }];
  const lines = courseMapLines(ws, 'id');
  assert.deepEqual(lines, ['- Minggu 1: Minggu 1 (arus kas, laba bersih)', '- Minggu 2: Unit economics (margin kontribusi)', '- Minggu 3: asesmen akhir, tanpa materi baru']);
});

test('the reading keeps bold on at most 10 terms, core concepts first; only asterisks go', () => {
  const names = ['satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas', 'duabelas'];
  const md = `# Bacaan\n\n${names.map((n) => `Istilah **${n}** dipakai di sini.`).join(' ')} Lalu **arus kas** (*cash flow*) dan **Langkah 1:** hitung.`;
  assert.equal(boldTerms(md).length, 13); // the label "Langkah 1:" is not a term
  const r = limitBoldTerms(md, [{ name: 'arus kas', en: 'cash flow' }]);
  assert.equal(boldTerms(r.markdown).length, 10);
  assert.ok(boldTerms(r.markdown).includes('arus kas')); // the core concept keeps its bold although it comes last
  assert.deepEqual(r.unbolded, ['sepuluh', 'sebelas', 'duabelas']);
  assert.equal(r.markdown.replace(/\*\*/g, ''), md.replace(/\*\*/g, '')); // no word changed
  assert.ok(r.markdown.includes('**Langkah 1:**'));
  assert.equal(limitBoldTerms('# R\n\n**arus kas** saja.', []).unbolded.length, 0);
});

test('the glossary leaves out an entry the reading never uses, but keeps at least 6 entries', () => {
  const reading = '# Arus kas\n\n**Arus kas** (*cash flow*) adalah uang masuk dan keluar. Laba bersih, pendapatan, beban, piutang dan runway dibahas juga. Modal kerja juga.';
  const extra = `${GLOSS}\n- **utang** (*debt*): uang yang dipinjam.\n  Contoh: pinjaman bank.\n- **modal kerja** (*working capital*): aset lancar dikurangi utang lancar.`;
  const r = keepGlossaryInReading(extra, reading, 1);
  assert.deepEqual(r.dropped, ['utang']);
  assert.doesNotMatch(r.markdown, /\*\*utang\*\*|pinjaman bank/); // the entry and its indented line are gone
  assert.match(r.markdown, /modal kerja/);
  assert.match(r.markdown, /\*\*runway\*\*/);
  // with only 6 entries, nothing is taken out (the check marks it instead)
  assert.deepEqual(keepGlossaryInReading(GLOSS, '# R\n\narus kas, laba bersih, pendapatan, beban, piutang.', 1).dropped, []);
});

test('a long week overview drops the one-line meanings of the concepts to stay at 200 words', () => {
  const w = good();
  w.coreConcepts = w.coreConcepts!.map((c) => ({ ...c, oneLine: 'kalimat penjelasan yang cukup panjang untuk konsep ini agar pengantar menjadi lebih panjang dari batasnya '.repeat(3).trim() }));
  const md = weekOverviewMarkdown(w, 'id');
  assert.ok(md.split(/\s+/).length <= 200, `${md.split(/\s+/).length} words`);
  assert.match(md, /- arus kas \(\*cash flow\*\)\n/); // the concept and its English term stay
  assert.match(weekOverviewMarkdown(good(), 'id'), /- arus kas \(\*cash flow\*\): /); // a short week keeps the meanings
});

test('a core concept no practice item works on moves to the Pendalaman of the reading; at least 2 stay core', () => {
  const w = good();
  w.coreConcepts = [...w.coreConcepts!, { id: 'K3', name: 'titik impas', en: 'break-even point', oneLine: 'x' }];
  w.items = w.items.map((i) => (i.key === '1.2B' ? { ...i, concepts: ['K2', 'K3'] } : i));
  assert.equal(rolesCheck([w]).level, 'fix');
  const d = demoteUnpractised(w, 'id');
  assert.deepEqual(d.coreConcepts!.map((c) => c.id), ['K1', 'K2']);
  assert.deepEqual(d.items.find((i) => i.key === '1.2B')!.concepts, ['K2']);
  assert.match(d.items.find((i) => i.key === '1.1')!.description, /titik impas.*Pendalaman/);
  assert.match(d.mixWhy ?? '', /titik impas tidak menjadi konsep inti/);
  assert.equal(rolesCheck([d]).level, 'ok');
  const g = good();
  assert.equal(demoteUnpractised(g, 'id'), g); // every concept practised: the week is returned as it is
  const two = good(); two.items = two.items.filter((i) => i.key !== '1.4'); // K2 unpractised, but only 2 concepts
  assert.equal(demoteUnpractised(two, 'id'), two); // never fewer than 2 core concepts; `roles` marks it instead
});

test('a glossary over 10 entries keeps the bold terms of the reading and drops the last other entries', () => {
  const names = ['laba rugi', 'pendapatan', 'biaya langsung', 'laba kotor', 'laba bersih', 'neraca', 'aset', 'kewajiban', 'ekuitas', 'margin', 'titik impas'];
  const gloss = ['# Glosarium', '', ...names.map((n) => `- **${n}** (*term*): arti ${n}.`)].join('\n');
  const reading = `# R\n\n**Laba rugi** dan **neraca**, ${names.join(', ')}, lalu **margin** dan **titik impas**.`;
  const r = keepGlossaryInReading(gloss, reading, 2);
  assert.deepEqual(r.dropped, ['ekuitas']); // the last entry that is not bold in the reading
  assert.equal((r.markdown.match(/^- \*\*/gm) ?? []).length, 10);
  assert.match(r.markdown, /\*\*titik impas\*\*/); // a bold term of the reading stays even at the end
});

test('a week overview over 200 words drops the job sentences before the last point of what to know first', () => {
  const w = good();
  w.items = w.items.map((i) => ({ ...i, title: `${i.title} dengan judul yang sangat panjang sekali untuk menguji batas kata pengantar minggu ini` }));
  const md = weekOverviewMarkdown(w, 'id');
  assert.ok(md.trim().split(/\s+/).length <= 200, `${md.trim().split(/\s+/).length} words`);
});

/* ------------------------- competency part tags (QA 2026-12-07) ------------------------- */

const PARTS = [{ id: 'C2.1', title: 'Klasifikasi Arus Kas' }, { id: 'C2.2', title: 'Burn & Runway' }, { id: 'C2.3', title: 'Modal Kerja' }];
test('a part id written with its name, a colon or in other case is still the same part', () => {
  const ids = PARTS.map((p) => p.id);
  assert.equal(partIdOf('C2.2', ids, PARTS), 'C2.2');
  assert.equal(partIdOf('C2.2 Burn & Runway', ids, PARTS), 'C2.2');
  assert.equal(partIdOf('c2.3: Modal Kerja', ids, PARTS), 'C2.3');
  assert.equal(partIdOf('Burn & Runway', ids, PARTS), 'C2.2');
  assert.equal(partIdOf('C2.21', ids, PARTS), undefined);
  assert.equal(partIdOf('C9.9', ids, PARTS), undefined);
  assert.equal(partIdOf(undefined, ids, PARTS), undefined);
});
test('a week part no item names goes to the item that teaches it, else to the reading', () => {
  const items = [
    item('3.1', 'reading_material', { mainCompetency: 'C2.1', title: 'Membaca arus kas, burn rate, runway dan modal kerja' }),
    item('3.2B', 'video_lecture', { mainCompetency: 'C2.1', title: 'Menghitung burn dan runway', description: 'Net burn dan runway sebuah toko.' }),
    item('3.3', 'interactive_quiz', { mainCompetency: 'C2.1', title: 'Kuis burn, runway, modal kerja' }),
  ];
  const placed = backfillParts(items, PARTS.map((p) => ({ ...p })));
  assert.deepEqual(placed.sort(), ['C2.2', 'C2.3']);
  assert.ok(items[1].alsoCompetencies.includes('C2.2'), 'the burn video gets Burn & Runway');
  assert.ok(items[0].alsoCompetencies.includes('C2.3'), 'modal kerja goes to the reading, which names it');
  assert.ok(!items[2].alsoCompetencies.length, 'the quiz is not used to cover a part');
  // nothing to place when every part is named
  assert.deepEqual(backfillParts(items, PARTS.map((p) => ({ ...p }))), []);
});
test('concepts nobody practises get the default poll (D8): one new poll, or the poll of the week takes them on', () => {
  const k3 = { id: 'K3', name: 'titik impas', en: 'break-even point', oneLine: 'Penjualan saat laba nol.' };
  const w = week(4, [item('4.1', 'reading_material'), item('4.6', 'discussion_forum', { concepts: ['K3'] }), item('4.3', 'interactive_quiz')], { coreConcepts: [...concepts, k3] });
  const out = practiseEveryConcept(w, 'id');
  const poll = out.items.find((i) => i.type === 'interactive_poll');
  assert.ok(poll, 'a poll was added');
  assert.deepEqual(poll!.concepts, ['K1', 'K2']);
  assert.equal(poll!.minutes, 15);
  assert.match(poll!.title, /arus kas/);
  assert.equal(rolesCheck([out]).detail.includes('no practice item'), false);
  assert.ok(out.mixWhy?.includes('poll') || out.mixWhy?.includes('Poll'));
  // the week's own poll takes the concepts on instead of a second poll
  const w2 = week(4, [item('4.1', 'reading_material'), item('4.5', 'interactive_poll', { concepts: ['K3'], description: 'Pilih harga.' }), item('4.3', 'interactive_quiz')], { coreConcepts: [...concepts, k3] });
  const out2 = practiseEveryConcept(w2, 'id');
  assert.equal(out2.items.filter((i) => i.type === 'interactive_poll').length, 1);
  assert.deepEqual(out2.items.find((i) => i.type === 'interactive_poll')!.concepts, ['K3', 'K1', 'K2']);
  // a week where every concept is practised is returned as it is
  const fine = week(1, [item('1.1', 'reading_material'), item('1.5', 'interactive_poll', { concepts: ['K1', 'K2'] })]);
  assert.equal(practiseEveryConcept(fine, 'id'), fine);
});

test('after a new outline, empty video records it no longer plans go; records with work stay', () => {
  const weeks = [week(1, [item('1.1', 'reading_material'), item('1.2A', 'video_lecture')])];
  const vids = [{ id: 'V1A', itemKey: '1.2A', slides: [] }, { id: 'V1B', itemKey: '1.2B', slides: [] }, { id: 'V2B', itemKey: '2.2B', slides: [{}] }, { id: 'V3B', itemKey: '3.2B', slides: [], videoUrl: '/files/x/v.mp4' }];
  assert.deepEqual(keepVideos(vids, weeks).map((v) => v.id), ['V1A', 'V2B', 'V3B']);
  assert.deepEqual([...liveVideoKeys(weeks)], ['1.2A']);
});

test('an English week overview names each core concept by its English term only', () => {
  const md = weekOverviewMarkdown(good(), 'en');
  assert.match(md, /^- cash flow/m);
  assert.doesNotMatch(md, /arus kas/);
});

test('after the glossary is written, the reading keeps bold only on terms a glossary explains; no word changes', () => {
  const reading = '# R\n\n**Arus kas** (*cash flow*) adalah uang masuk dan keluar. **Burn rate** dan **Runway** dipakai startup. **Laba** sudah dibahas.\n';
  const gloss = '# Glosarium\n\n- **Arus kas** (*cash flow*): uang yang masuk dan keluar.\n';
  const known = [{ term: 'Laba', en: 'profit', definition: 'x', firstWeek: 1 }];
  const r = boldOnlyGlossary(reading, gloss, known, 2);
  assert.deepEqual(r.unbolded.sort(), ['Burn rate', 'Runway']);
  assert.match(r.markdown, /\*\*Arus kas\*\*/); assert.match(r.markdown, /\*\*Laba\*\*/);
  assert.match(r.markdown, / Burn rate dan Runway dipakai/);
  assert.deepEqual(glossarySync(r.markdown, gloss, known, 2).notInGlossary, []);
  assert.equal(boldOnlyGlossary(reading, '', known, 2).markdown, reading, 'no glossary yet: nothing changes');
});
