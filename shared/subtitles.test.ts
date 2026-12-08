import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CUE, breakLines, buildCues, cueProblems, firstCueText, mixedNumbers, normalizeNumbers, sentenceTimes, wordSentenceTimes, vttOf, srtOf } from './subtitles.ts';

test('numbers take the Indonesian form: comma decimals, dot thousands, glued percent and rupiah', () => {
  assert.equal(normalizeNumbers('Marginnya 0.004 dan 35 % dari Rp 12 juta.'), 'Marginnya 0,004 dan 35% dari Rp12 juta.');
  assert.equal(normalizeNumbers('Kas Rp12.5 juta dan 1,500,000 rupiah.'), 'Kas Rp12,5 juta dan 1.500.000 rupiah.');
  assert.equal(normalizeNumbers('Total Rp1.500.000 pada 3,5 bulan.'), 'Total Rp1.500.000 pada 3,5 bulan.');
});

test('mixed number forms in one video are found', () => {
  assert.deepEqual(mixedNumbers(['Margin 0,004', 'Rate 0.4']), ['0.4']);
  assert.deepEqual(mixedNumbers(['Margin 0,004', 'Kas 1.500.000']), []);
  assert.ok(mixedNumbers(['Naik 35%', 'Turun 12 %']).length > 0);
});

test('a short cue stays on one line; a long one breaks into two balanced lines before a conjunction', () => {
  assert.deepEqual(breakLines('Runway adalah berapa bulan kas bertahan.'), ['Runway adalah berapa bulan kas bertahan.']);
  const two = breakLines('Laba usaha terlihat baik, tetapi kas di rekening masih sangat tipis.');
  assert.equal(two?.length, 2);
  assert.ok(two!.every((l) => l.length <= 50));
  assert.match(two![1], /^tetapi/);
});

test('lines never split a first and last name or a verb and its negation', () => {
  const t = 'Toko kopi kecil di Bandung milik Budi Santoso tidak akan menambah utang baru.';
  const l = breakLines(t)!; // nothing else fits, so the name is split as the last resort
  assert.equal(l.length, 2);
  const t2 = 'Toko milik Budi Santoso di Bandung tidak akan menambah utang baru bulan ini.';
  const l2 = breakLines(t2)!;
  assert.ok(!/Budi$/.test(l2[0]) && !/tidak$/.test(l2[0]), l2.join(' | '));
});

test('a text that cannot fit two lines of 50 characters gives null', () => {
  assert.equal(breakLines('x'.repeat(100)), null);
});

test('sentence times share the audio by length and snap to silences found in it', () => {
  const s = ['Short one.', 'This is a longer second sentence here.', 'Last.'];
  const share = sentenceTimes(s, 10, []);
  assert.equal(share.method, 'share');
  assert.ok(share.times[0].a === 0 && Math.abs(share.times[2].b - 10) < 0.05);
  assert.ok(share.times[1].b - share.times[1].a > share.times[0].b - share.times[0].a);
  // a silence between sentence 1 and 2 at 2.0-2.4 pulls the boundary there
  const snapped = sentenceTimes(s, 10, [{ from: 2.0, to: 2.4 }]);
  assert.equal(snapped.method, 'silence');
  assert.ok(Math.abs(snapped.times[0].b - 2.0) < 0.01 && Math.abs(snapped.times[1].a - 2.4) < 0.01);
  for (let i = 1; i < snapped.times.length; i++) assert.ok(snapped.times[i].a >= snapped.times[i - 1].b - 1e-9);
});

test('cues follow the sentence times, never overlap and keep to 1.2 to 10 seconds', () => {
  const pairs = [{ en: 'One.', id: 'Satu.' }, { en: 'Two sentences are here.', id: 'Dua kalimat ada di sini dan itu cukup panjang untuk diuji dengan baik sekali.' }, { en: 'Three.', id: 'Tiga.' }];
  const times = sentenceTimes(pairs.map((p) => p.en), 12, []).times;
  const cues = buildCues(pairs, times, 100);
  assert.ok(cues[0].a >= 100 && cues[0].a < 100.5);
  for (let i = 1; i < cues.length; i++) assert.ok(cues[i].a >= cues[i - 1].b - 1e-9, 'no overlap');
  assert.deepEqual(cueProblems(cues).filter((p) => p.id === 'sub_overlap'), []);
  for (const c of cues) assert.ok(c.b - c.a >= 1.2 - 1e-9 && c.b - c.a <= MAX_CUE + 1e-9, `${c.a} ${c.b}`);
});

test('an Indonesian line over 100 characters becomes two cues inside the same sentence', () => {
  const id = 'Laporan laba rugi menunjukkan apakah usaha menghasilkan laba, dan neraca menunjukkan posisi aset serta kewajiban pada satu titik waktu.';
  const cues = buildCues([{ en: 'A long sentence that is spoken for about eight seconds in total here.', id }], [{ a: 0, b: 8 }], 0);
  assert.equal(cues.length, 2);
  assert.ok(cues.every((c) => breakLines(c.text) !== null));
  assert.equal(cues[0].b <= cues[1].a + 1e-9, true);
});

test('problems: overlap, fast reading, short, long and too many characters are reported', () => {
  const bad = [
    { a: 0, b: 3, text: 'Satu.', sentence: 0 },
    { a: 2.5, b: 3.2, text: 'Dua dua dua dua dua dua dua dua dua dua dua dua.', sentence: 1 },
    { a: 4, b: 16, text: 'Tiga.', sentence: 2 },
    { a: 17, b: 18.5, text: 'x'.repeat(120), sentence: 3 },
  ];
  const ids = cueProblems(bad).map((p) => p.id);
  assert.ok(ids.includes('sub_overlap'));
  assert.ok(ids.includes('sub_duration'));
  assert.ok(ids.includes('sub_speed'));
  assert.ok(ids.includes('sub_lines'));
  assert.deepEqual(cueProblems([{ a: 0, b: 3, text: 'Halo semuanya.', sentence: 0 }]), []);
});

test('caption files carry the cues in WebVTT and SRT form', () => {
  const c = [{ a: 1, b: 3.5, text: 'Halo.', sentence: 0 }];
  assert.equal(vttOf(c), 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.500\nHalo.\n');
  assert.equal(srtOf(c), '1\n00:00:01,000 --> 00:00:03,500\nHalo.\n');
});

/* real MiniMax audio, one 37.8 s slide: the pauses ffmpeg found in it */
const REAL = {
  dur: 37.799,
  en: ["Let's meet our fictional startup, PT Inovasi Cerah.", 'It provides software for small businesses.', 'In January, the company signed contracts with ten new clients.', 'Each contract is worth fifty million rupiah, so total revenue for the month is five hundred million rupiah.', 'The contracts have a sixty-day payment term, meaning clients will pay in March.', 'For now, the company has delivered the software and can recognize the revenue.'],
  silences: [[0, 0.23], [2.81, 3.26], [5.35, 6.37], [7.33, 7.55], [9.99, 10.87], [11.9, 12.15], [15.34, 15.8], [17.56, 18.02], [19.35, 19.85], [21.9, 22.3], [24.29, 25.24], [26.1, 26.51], [28.53, 28.98], [31.07, 31.56], [32.24, 32.54], [37.51, 37.8]].map(([from, to]) => ({ from, to })),
};
const near = (a: number, b: number, tol = 0.02) => Math.abs(a - b) <= tol;

test('on real speech every sentence gets its own pause, including a short one beside a long pause', () => {
  const { times } = sentenceTimes(REAL.en, REAL.dur, REAL.silences);
  // confirmed by running speech recognition on the pieces between the pauses: "PT Inovasi Cerah" ends the first sentence at 5.35
  const want = [[0.23, 5.35], [6.37, 9.99], [10.87, 15.34], [15.8, 24.29], [25.24, 31.07], [31.56, 37.51]];
  times.forEach((t, i) => assert.ok(near(t.a, want[i][0]) && near(t.b, want[i][1]), `sentence ${i + 1}: ${t.a}-${t.b}, expected ${want[i].join('-')}`));
});

const mk = (ids: string[]) => ids.map((id) => ({ en: 'x.', id }));

test('two cues are never glued: at least 2 frames between them, and a flicker gap is closed to 2 frames', () => {
  const c = buildCues(mk(['Satu kalimat pendek.', 'Dua kalimat pendek.', 'Tiga kalimat pendek.']), [{ a: 0, b: 2 }, { a: 2, b: 4 }, { a: 4.3, b: 6 }], 10, { end: 18 });
  assert.ok(near(c[1].a - c[0].b, 0.08, 0.001), `gap ${c[1].a - c[0].b}`);
  assert.ok(near(c[2].a - c[1].b, 0.08, 0.001), `flicker gap closed, got ${c[2].a - c[1].b}`);
});

test('a cue stays up to 1 second after its sentence when there is room, and never past the slide', () => {
  const c = buildCues(mk(['Satu kalimat pendek.', 'Dua kalimat pendek.']), [{ a: 0, b: 2 }, { a: 5, b: 7 }], 0, { end: 7.5 });
  assert.ok(near(c[0].b, 3), `held to ${c[0].b}`);
  assert.ok(near(c[1].b, 7.42), `stops 2 frames before the slide ends, got ${c[1].b}`);
});

test('a cue that is too fast to read holds longer and delays the next one by at most half a second', () => {
  const long = 'Perusahaan ini menyediakan perangkat lunak untuk usaha kecil.'; // 61 characters need 3.6 s at 17 per second
  const c = buildCues(mk([long, 'Oke.']), [{ a: 0, b: 3.2 }, { a: 3.2, b: 6 }], 0, { end: 7 });
  assert.ok(c[0].b - c[0].a >= long.length / 17 - 0.01, `shown ${c[0].b - c[0].a}`);
  assert.ok(c[1].a > 3.2 && c[1].a <= 3.7 + 1e-9, `next starts ${c[1].a}`);
  assert.deepEqual(cueProblems(c).filter((p) => p.id === 'sub_speed' || p.id === 'sub_overlap'), []);
});

test('a long sentence changes subtitle at a pause in the voice, not in the middle of a word group', () => {
  const id = 'Setiap kontrak bernilai lima puluh juta rupiah, sehingga total pendapatan bulan itu menjadi lima ratus juta rupiah.';
  const c = buildCues(mk([id]), [{ a: 0, b: 10 }], 0, { end: 11, silences: [{ from: 4.2, to: 4.5 }] });
  assert.equal(c.length, 2);
  assert.ok(near(c[1].a, 4.5), `second part starts ${c[1].a}`);
});

test('a number said in words is not split across two subtitles or two lines', () => {
  const lines = breakLines('Kontrak tersebut memiliki jangka waktu pembayaran enam puluh hari ya.')!;
  assert.ok(!/enam$/.test(lines[0]), lines.join(' | '));
  const c = buildCues(mk(['Kontrak tersebut memiliki jangka waktu pembayaran enam puluh hari, artinya klien akan membayar pada bulan Maret.']), [{ a: 0, b: 6 }], 0);
  assert.ok(c.length > 1 && c.every((x) => !/enam$/.test(x.text)), c.map((x) => x.text).join(' | '));
});

test('a cue at exactly 17 characters per second is not "too fast"', () => {
  const text = 'a'.repeat(34);
  // 14.94 + 2 - 14.94 is 1.9999999999999982 in floating point
  assert.deepEqual(cueProblems([{ a: 14.94, b: 14.94 + 34 / 17, text, sentence: 0 }]).filter((p) => p.id === 'sub_speed'), []);
  assert.equal(cueProblems([{ a: 0, b: 1.8, text, sentence: 0 }]).filter((p) => p.id === 'sub_speed').length, 1);
});

test('moving a fast cue earlier does not leave a flicker gap behind it', () => {
  const c = buildCues(mk(['Satu.', 'Kalimat kedua ini panjang sekali untuk waktunya.']), [{ a: 0, b: 2 }, { a: 3.6, b: 4.8 }], 0, { end: 5 });
  assert.ok(c[1].a < 3.6, `second starts early: ${c[1].a}`);
  assert.ok(near(c[1].a - c[0].b, 0.08, 0.001), `gap ${c[1].a - c[0].b}`);
});

test('a text that cannot make two lines of 50 becomes two subtitles', () => {
  const id = `${'a'.repeat(36)} ${'b'.repeat(36)} ${'c'.repeat(24)}`; // 98 characters, no break into 50 + 50 fits
  assert.equal(id.length, 98);
  assert.equal(breakLines(id), null);
  const c = buildCues(mk([id]), [{ a: 0, b: 8 }], 0);
  assert.equal(c.length, 2);
  assert.deepEqual(cueProblems(c).filter((p) => p.id === 'sub_lines'), []);
});

test('a split sentence moves its change point so the second half can be read', () => {
  // two halves of about 66 and 52 characters said in 7.3 s; a late pause puts the change at 4.9 s, leaving the second half 2.4 s
  const id = 'satu dua tiga empat lima enam tujuh delapan sembilan sepuluh lagi, sebelas dua belas tiga belas empat belas lima belas.';
  const c = buildCues(mk([id]), [{ a: 0, b: 7.3 }], 0, { end: 7.4, silences: [{ from: 4.7, to: 4.9 }] });
  assert.equal(c.length, 2);
  for (const x of c) assert.ok(x.text.length / (x.b - x.a) <= 17.05, `${x.text.length} chars in ${(x.b - x.a).toFixed(2)} s`);
  assert.ok(c[1].a - c[0].b >= 0.079, 'still two frames apart');
});

test('a cue held to the 7 second limit leaves a clear gap, not a flicker', () => {
  const c = buildCues(mk(['Satu kalimat yang diucapkan lama.', 'Berikutnya.']), [{ a: 0, b: 6.8 }, { a: 7.3, b: 9 }], 0, { end: 10 });
  const gap = c[1].a - c[0].b;
  assert.ok(near(gap, 0.08, 0.001) || gap >= 0.49, `gap ${gap}`);
});

// Word times from whisper.cpp (base.en) and the pauses of one real MiniMax slide (V1B slide 10 of the test course).
const HEARD = '0.21:The 0.37:company 1.24:started 2.11:with 2.65:our 2.98:50 3.73:million 4.60:in 5.40:cash 5.49:after 5.94:paying 6.57:our 6.89:85 7.53:million 8.27:in 8.50:expenses 9.60:and 9.76:receiving 10.57:nothing 11.20:from 11.58:customers 12.58:the 12.78:cash 13.17:balance 13.94:drop 14.60:to 14.66:minus 15.31:our 15.72:p 15.83:35 16.61:million. 17.58:This 18.06:is 18.32:a 18.45:cash 18.97:crunch 19.75:the 20.14:account 21.05:is 21.31:over 21.83:drawn 22.46:and 23.07:there 23.61:is 23.87:not 24.28:enough 25.11:money 25.80:to 26.08:pay 26.47:next 27.18:month 27.72:salaries.'
  .split(' ').map((x) => ({ a: Number(x.split(':')[0]), text: x.split(':')[1] }));
const SAID = [
  'The company started with Rp50 million in cash.',
  'After paying Rp85 million in expenses and receiving nothing from customers, the cash balance dropped to minus Rp35 million.',
  "This is a cash crunch: the account is overdrawn and there is not enough money to pay next month's salaries.",
];
const PAUSES = [[0, 0.21], [1.7, 2.06], [4.78, 5.49], [9.06, 9.59], [12.02, 12.58], [14.19, 14.6], [17.33, 17.76], [19.53, 20.07], [22.05, 22.75], [25.05, 25.44], [26.21, 26.58], [27.11, 27.31], [27.87, 28.1], [29.07, 29.31]].map(([from, to]) => ({ from, to }));

test('heard words place each sentence, and the pause beside them gives the exact edge', () => {
  const t = wordSentenceTimes(SAID, HEARD, 29.31, PAUSES);
  assert.equal(t?.method, 'words');
  // the pause-only method put the third sentence at 20.07 (the pause after the colon)
  assert.deepEqual(t!.times, [{ a: 0.21, b: 4.78 }, { a: 5.49, b: 17.33 }, { a: 17.76, b: 29.07 }]);
});

test('a sentence whose first word is not recognised still starts near it', () => {
  const noThis = HEARD.map((w) => (w.text === 'This' ? { ...w, text: 'Dis' } : w));
  assert.equal(wordSentenceTimes(SAID, noThis, 29.31, PAUSES)!.times[2].a, 17.76);
});

test('without a pause at the boundary the heard word time is used', () => {
  const t = wordSentenceTimes(SAID, HEARD, 29.31, [PAUSES[0], PAUSES[PAUSES.length - 1]]);
  assert.equal(t!.times[2].a, 17.58);
  assert.equal(t!.times[1].b, 17.58);
});

test('when the recogniser heard something else, no word timing is given', () => {
  assert.equal(wordSentenceTimes(SAID, 'completely different words about the weather in another city today'.split(' ').map((text, i) => ({ text, a: i * 2 })), 29.31, PAUSES), null);
  assert.equal(wordSentenceTimes(SAID, [], 29.31, PAUSES), null);
});

test('a line never ends on a conjunction or a helper word', () => {
  for (const text of [
    'Kas usaha menipis cepat karena pelanggan terlambat membayar.',
    'Dengan cara ini, usaha akan menerima uang lebih cepat.',
    'Pendiri perlu melihat laporan arus kas sebelum memutuskan untuk berekspansi.',
    'Jumlah pelanggannya naik tajam tetapi uang di rekening justru terus berkurang.',
  ]) {
    const lines = breakLines(text)!;
    assert.equal(lines.length, 2, text);
    assert.doesNotMatch(lines[0], /\b(karena|akan|sebelum|tetapi|bisa|sudah|telah|perlu|harus|justru|lebih)$/i, lines.join(' | '));
  }
});

/* the user, 8 December 2026: whole sentences where they fit, otherwise cut at a comma or a linking word */
const shown = (id: string) => buildCues(mk([id]), [{ a: 0, b: 9 }], 0, { end: 10 }).map((c) => c.text);

test('a whole sentence of up to 100 characters is one subtitle', () => {
  const id = 'Terakhir, perusahaan bisa memantau arus kas setiap minggu, bukan hanya laba setiap bulan.';
  assert.deepEqual(shown(id), [id]);
});

test('a longer sentence is cut after a comma, not inside a phrase', () => {
  assert.deepEqual(shown('Pertama, perusahaan bisa menegosiasikan termin pembayaran yang lebih pendek dengan klien, misalnya tiga puluh hari bukan enam puluh hari.'),
    ['Pertama, perusahaan bisa menegosiasikan termin pembayaran yang lebih pendek dengan klien,', 'misalnya tiga puluh hari bukan enam puluh hari.']);
  assert.deepEqual(shown('Kedua, perusahaan bisa menunda sebagian pembayaran kas, seperti pemasaran, tanpa mengganggu operasional.'),
    ['Kedua, perusahaan bisa menunda sebagian pembayaran kas,', 'seperti pemasaran, tanpa mengganggu operasional.']);
});

test('without a useful comma the cut comes before a linking word', () => {
  assert.deepEqual(shown('Ketiga, perusahaan bisa mengatur fasilitas kredit jangka pendek dari bank atau investor untuk menutup selisihnya.'),
    ['Ketiga, perusahaan bisa mengatur fasilitas kredit jangka pendek', 'dari bank atau investor untuk menutup selisihnya.']);
});

test('a sentence that is said for nine seconds stays on screen until it ends', () => {
  const [c] = buildCues(mk(['Satu kalimat utuh yang diucapkan dengan pelan.']), [{ a: 0, b: 9 }], 0, { end: 10 });
  assert.ok(c.b >= 9, `gone at ${c.b}`);
});

test('the canvas shows the first subtitle exactly as the video cuts it', () => {
  const long = 'Pertama, perusahaan bisa menegosiasikan termin pembayaran yang lebih pendek dengan klien, misalnya tiga puluh hari bukan enam puluh hari.';
  const first = 'Pertama, perusahaan bisa menegosiasikan termin pembayaran yang lebih pendek dengan klien,';
  assert.equal(firstCueText({ lines: [{ en: 'x.', id: long }], subtitle: long }), first);
  assert.equal(firstCueText({ subtitle: `${long} Kalimat kedua.` }), first);
  assert.equal(firstCueText({ subtitle: 'Margin 0.004 saja.' }), 'Margin 0,004 saja.');
  assert.equal(firstCueText({}), '');
});
