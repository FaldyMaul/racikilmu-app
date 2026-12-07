import test from 'node:test';
import assert from 'node:assert/strict';
import { ACT_HEADS, activityChecks, appGrounded, appProblems, cleanPoll, forumProblems, gaProblems, parsePoll, pollMarkdown, pollProblems, sharedRun } from './activities.ts';
import type { PollDoc } from './course.ts';

const words = (n: number) => Array.from({ length: n }, (_, i) => `kata${i}`).join(' ');

/* ----------------------------- guided activity ----------------------------- */

const GA = `# Menyusun model kas 13 minggu

**Tujuan:** Anda dapat menyusun perkiraan kas mingguan untuk satu usaha.

**Dinilai?** Ya · **Kerjakan di:** lembar kerja terlampir · **Waktu:** ± 60 menit

## Langkah

1. Salin templat ke lembar kerja Anda (5 menit).
2. Isi saldo kas awal (5 menit).
3. Isi kas masuk dan keluar tiap minggu (20 menit).

## Yang Anda hasilkan

Satu tabel 13 minggu. **Contoh:** untuk kedai kopi, minggu 1 kas awal Rp5 juta, masuk Rp2 juta, keluar Rp3 juta.

## Templat

| Minggu | Kas awal | Masuk | Keluar | Kas akhir |
|---|---|---|---|---|
| 1 | isi | isi | isi | hitung |

## Kriteria

- Setiap minggu punya kas akhir.
- Kas awal minggu berikutnya sama dengan kas akhir minggu sebelumnya.

## Catatan untuk dosen

Periksa tanda minus pada kas keluar.
`;

test('a guided activity with all four parts in order passes', () => {
  const r = gaProblems(GA);
  assert.deepEqual(r.parts, []);
  assert.ok(r.words < 450 && r.steps === 3);
});
test('a guided activity without a template or an example fails', () => {
  const r = gaProblems(GA.replace(/## Templat[\s\S]*?## Kriteria/, '## Kriteria').replace('**Contoh:**', 'Misalnya'));
  assert.ok(r.parts.some((x) => /Templat/.test(x)));
  assert.ok(r.parts.some((x) => /Contoh/.test(x)));
});
test('parts out of order are reported', () => {
  const swapped = GA.replace('## Langkah', '## KriteriaX').replace('## Kriteria\n', '## Langkah\n');
  assert.ok(gaProblems(swapped).parts.length > 0);
});
test('a long activity and eight steps are flagged, the lecturer part is not counted', () => {
  const long = GA.replace('## Kriteria', `Tambahan ${words(460)}\n\n## Kriteria`);
  assert.ok(gaProblems(long).words > 450);
  const lec = GA.replace('Periksa tanda minus', words(600));
  assert.ok(gaProblems(lec).words < 450);
  const eight = GA.replace('3. Isi kas masuk', Array.from({ length: 6 }, (_, i) => `${i + 3}. Langkah tambahan`).join('\n') + '\n9. Isi kas masuk');
  assert.ok(gaProblems(eight).steps > 7);
});

/* ---------------------------------- poll ---------------------------------- */

const POLL: PollDoc = {
  kind: 'opinion',
  scenario: 'Sebuah toko online di Surabaya memiliki kas Rp40 juta dan biaya tetap Rp10 juta per bulan. Pemilik ingin menambah iklan.',
  question: 'Apa yang sebaiknya dilakukan pemilik lebih dulu?',
  options: [
    { text: 'Menaikkan anggaran iklan dua kali lipat', reveal: 'Pilihan ini bisa menambah penjualan cepat, tetapi kas habis lebih cepat bila hasilnya tertunda.' },
    { text: 'Menguji iklan kecil selama dua minggu', reveal: 'Risiko kecil dan datanya jelas, tetapi pertumbuhan terasa lebih lambat bagi pemilik.', best: true },
    { text: 'Menunda iklan sampai kas bertambah', reveal: 'Kas aman, namun toko bisa kehilangan pelanggan yang belum mengenal merek.' },
  ],
  reasonPrompt: 'Pilih satu opsi, lalu tulis alasan singkat (1 sampai 2 kalimat).',
  afterVote: 'Jawaban biasanya terbagi karena setiap pilihan menukar kecepatan dengan keamanan kas.',
  lecturerNotes: 'Minta dua peserta dengan pilihan berbeda saling menjawab.',
};

test('a poll renders with options and reason for students and reveals for the lecturer only', () => {
  const md = pollMarkdown(POLL, 'Iklan atau kas', 'id');
  const [student, lecturer] = md.split(/\n## Catatan untuk dosen\n/);
  assert.match(student, /- A\. Menaikkan anggaran/);
  assert.match(student, /tulis alasan singkat/);
  assert.doesNotMatch(student, /Risiko kecil dan datanya jelas/);
  assert.match(lecturer, /### Tampilkan setelah peserta memilih/);
  assert.match(lecturer, /\*\*B\.\*\*[^\n]*Risiko kecil/);
  assert.match(lecturer, /Minta dua peserta/);
});
test('a rendered poll parses back to the same parts', () => {
  const p = parsePoll(pollMarkdown(POLL, 'Iklan atau kas', 'id'));
  assert.equal(p.options.length, 3);
  assert.equal(p.reveals.length, 3);
  assert.equal(p.question, POLL.question);
  assert.equal(p.reveals[1].best, true);
  assert.match(p.afterVote, /terbagi/);
});
test('a good poll has no problems', () => {
  assert.deepEqual(pollProblems(pollMarkdown(POLL, 'Iklan atau kas', 'id')).map((x) => x.id), []);
});
test('a poll without a reveal fails poll_reveal', () => {
  const md = pollMarkdown({ ...POLL, options: POLL.options.map((o, i) => (i === 2 ? { ...o, reveal: '' } : o)) }, 'T', 'id');
  assert.ok(pollProblems(md).some((x) => x.id === 'poll_reveal'));
});
test('a poll saved without its after-vote text or notes never prints "undefined", and is still flagged', () => {
  const md = pollMarkdown({ ...POLL, afterVote: undefined, lecturerNotes: undefined } as unknown as PollDoc, 'T', 'id');
  assert.doesNotMatch(md, /undefined/);
  assert.match(md, /### Tampilkan setelah peserta memilih/);
  assert.equal(parsePoll(md).afterVote, '');
  const fine = pollMarkdown(POLL, 'T', 'id');
  assert.match(fine, /\*\*Setelah memilih:\*\*|Jawaban biasanya terbagi/);
});
test('a long scenario fails poll_short', () => {
  const md = pollMarkdown({ ...POLL, scenario: words(95) }, 'T', 'id');
  assert.ok(pollProblems(md).some((x) => x.id === 'poll_short'));
});
test('options that say the same thing are flagged', () => {
  const same = { ...POLL, options: [0, 1, 2].map((i) => ({ text: `Menaikkan anggaran iklan dua kali lipat sekarang ${i === 2 ? 'juga' : ''}`.trim(), reveal: POLL.options[i].reveal })) };
  assert.ok(pollProblems(pollMarkdown(same, 'T', 'id')).some((x) => x.id === 'poll_options'));
});
test('cleanPoll needs 3 or 4 options with reveals and trims the rest', () => {
  assert.equal(cleanPoll({ ...POLL, options: POLL.options.slice(0, 2) }), null);
  const ok = cleanPoll({ ...POLL, kind: 'weird', options: [...POLL.options, { text: 'D', reveal: 'x' }, { text: 'E', reveal: 'y' }] })!;
  assert.equal(ok.options.length, 4);
  assert.equal(ok.kind, 'opinion');
});
test('a poll that repeats the forum case or the reading example is flagged', () => {
  const md = pollMarkdown(POLL, 'T', 'id');
  const r = activityChecks([{ key: '1.5', type: 'interactive_poll', md, label: 'Poll' }], { lang: 'id', others: [{ label: 'the reading', text: `Contoh: ${POLL.scenario} Lalu dibahas.` }], apps: {} });
  assert.equal(r.find((c) => c.id === 'poll_overlap')?.level, 'check');
  const ok = activityChecks([{ key: '1.5', type: 'interactive_poll', md, label: 'Poll' }], { lang: 'id', others: [{ label: 'the reading', text: 'Warung kopi di Bandung menghitung burn rate.' }], apps: {} });
  assert.equal(ok.find((c) => c.id === 'poll_overlap')?.level, 'ok');
  assert.ok(sharedRun('a b c d e f g h', 'x a b c d e f y', 6) && !sharedRun('a b c d e f g h', 'x a b c d y', 6));
});

/* ---------------------------------- forum ---------------------------------- */

const FORUM = `# Siapa yang menanggung risiko kas?

## Kasus

Sebuah restoran di Medan menunda pembayaran pemasok selama dua bulan agar kasnya aman.

## Pertanyaan

Pilih salah satu peran: pemilik, pemasok, atau bank. Dari peran itu, apakah penundaan ini wajar?

## Tulis jawaban Anda

Tulis 80 sampai 150 kata: posisi, alasan, lalu bukti dari materi. **Contoh:** "Sebagai pemasok, saya menolak karena ...".

## Balas teman

Balas sedikitnya 1 teman dalam 40 sampai 80 kata. Mulailah dengan "Saya setuju karena ...", "Saya berbeda karena ..." atau "Bagaimana jika ...?".

## Kriteria

- Ada posisi yang jelas.
- Ada alasan dari materi.

## Di kolom balasan

Balas sedikitnya 1 teman: setuju atau tidak, dengan satu alasan.

## Catatan untuk dosen

Nilai kualitas alasan.
`;

test('a forum with all parts, a reply task with a number and a personal choice passes', () => {
  assert.deepEqual(forumProblems(FORUM).map((x) => x.id), []);
});
test('a forum without a reply task fails forum_reply', () => {
  const md = FORUM.replace(/## Balas teman[\s\S]*?## Kriteria/, '## Balas teman\n\nBerikan komentar Anda.\n\n## Kriteria');
  assert.ok(forumProblems(md).some((x) => x.id === 'forum_reply'));
});
test('a forum with a missing part fails forum_parts and a long case fails forum_short', () => {
  assert.ok(forumProblems(FORUM.replace('## Kriteria', '## Lain')).some((x) => x.id === 'forum_parts'));
  assert.ok(forumProblems(FORUM.replace('Sebuah restoran', words(130))).some((x) => x.id === 'forum_short'));
});
test('a forum question that asks for nothing personal is flagged', () => {
  assert.ok(forumProblems(FORUM.replace(/Pilih salah satu peran[^\n]*/, 'Jelaskan definisi arus kas.')).some((x) => x.id === 'forum_varied'));
});

/* ---------------------------------- app guide ---------------------------------- */

const APP = `# Build Your Own P&L

**Tujuan:** Anda melihat bagaimana pendapatan dan biaya membentuk laba. **Kerjakan di:** aplikasi pada halaman ini · **Dikumpulkan?** Tidak · **Waktu:** ± 30 menit

## Sebelum mulai

Gunakan laptop. Jika layar terpotong, perkecil tampilan browser dengan Ctrl dan tanda minus. Selesai? Kembali ke halaman minggu ini lewat menu kursus.

## Langkah

1. Tekan “Start Building”.
2. Pilih kartu “Revenue” lalu seret ke kolom kiri.
3. Tekan “Check P&L”.

## Pertanyaan setelah mencoba

- Apa yang berubah pada laba saat biaya naik?
`;
const APP_TEXT = 'Start Building\nRevenue\nCheck P&L\nReset';

test('an app guide with its parts, a way back and a zoom tip passes', () => {
  assert.deepEqual(appProblems(APP), []);
});
test('an app guide missing the way back and the zoom tip fails app_parts', () => {
  const md = APP.replace(/Gunakan laptop\.[^\n]*/, 'Buka aplikasi.');
  assert.ok(appProblems(md).length > 0);
});
test('every quoted button name must be in the app files', () => {
  assert.deepEqual(appGrounded(APP, APP_TEXT).unknown, []);
  assert.deepEqual(appGrounded(APP.replace('“Check P&L”', '“Hitung Laba”'), APP_TEXT).unknown, ['Hitung Laba']);
});
test('a teacher placeholder is reported', () => {
  assert.equal(appGrounded(`${APP}\n[diisi dosen: hasil yang diharapkan]`, APP_TEXT).placeholders, 1);
});

test('the writer headings are the ones the checks read', () => {
  const h = ACT_HEADS.en;
  const en = `# T\n\n**Purpose:** x\n\n## ${h.steps}\n\n1. a\n\n## ${h.output}\n\n**Example:** a\n\n## ${h.template}\n\nx\n\n## ${h.criteria}\n\n- a\n`;
  assert.deepEqual(gaProblems(en).parts, []);
});

import { currentReplyPrompt, pollDocFromMarkdown, replyPromptOf, withReplyBox } from './activities.ts';
test('poll data follows an edit of the markdown', () => {
  const md = pollMarkdown(POLL, 'T', 'id');
  const back = pollDocFromMarkdown(md, POLL)!;
  assert.equal(back.question, POLL.question);
  assert.equal(back.options[1].best, true);
  assert.equal(back.lecturerNotes, POLL.lecturerNotes);
  const edited = pollDocFromMarkdown(md.replace('Menguji iklan kecil selama dua minggu', 'Menguji iklan kecil sebulan'), POLL)!;
  assert.equal(edited.options[1].text, 'Menguji iklan kecil sebulan');
  assert.equal(pollDocFromMarkdown('# kosong', POLL), undefined);
});
test('the forum reply box part is added once, before the lecturer notes, and read back', () => {
  const base = FORUM.replace(/## Di kolom balasan[\s\S]*?## Catatan/, '## Catatan');
  assert.ok(!/Di kolom balasan/.test(base));
  const withBox = withReplyBox(base, 'id');
  assert.ok(withBox.indexOf('## Di kolom balasan') < withBox.indexOf('## Catatan untuk dosen'));
  assert.equal(withReplyBox(withBox, 'id'), withBox);
  assert.match(replyPromptOf(base), /Balas sedikitnya 1 teman/);
  assert.equal(currentReplyPrompt(withBox), replyPromptOf(base));
});
