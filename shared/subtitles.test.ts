import test from 'node:test';
import assert from 'node:assert/strict';
import { breakLines, buildCues, cueProblems, mixedNumbers, normalizeNumbers, sentenceTimes, vttOf, srtOf } from './subtitles.ts';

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
  assert.ok(two!.every((l) => l.length <= 42));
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

test('a text that cannot fit two lines of 42 characters gives null', () => {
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

test('cues follow the sentence times, never overlap and keep to 1.2 to 7 seconds', () => {
  const pairs = [{ en: 'One.', id: 'Satu.' }, { en: 'Two sentences are here.', id: 'Dua kalimat ada di sini dan itu cukup panjang untuk diuji dengan baik sekali.' }, { en: 'Three.', id: 'Tiga.' }];
  const times = sentenceTimes(pairs.map((p) => p.en), 12, []).times;
  const cues = buildCues(pairs, times, 100);
  assert.ok(cues[0].a >= 100 && cues[0].a < 100.5);
  for (let i = 1; i < cues.length; i++) assert.ok(cues[i].a >= cues[i - 1].b - 1e-9, 'no overlap');
  assert.deepEqual(cueProblems(cues).filter((p) => p.id === 'sub_overlap'), []);
  for (const c of cues) assert.ok(c.b - c.a >= 1.2 - 1e-9 && c.b - c.a <= 7 + 1e-9, `${c.a} ${c.b}`);
});

test('an Indonesian line over 84 characters becomes two cues inside the same sentence', () => {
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
    { a: 4, b: 12, text: 'Tiga.', sentence: 2 },
    { a: 13, b: 14.5, text: 'x'.repeat(90), sentence: 3 },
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
