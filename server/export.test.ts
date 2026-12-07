import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import type { CourseDoc } from '../shared/course.ts';
import { buildExports } from './export.ts';
import { filesDir } from './store.ts';
import { pollMarkdown } from '../shared/activities.ts';
import { isAllowed } from './allowlist.ts';
import { leftoverSymbols, visibleText } from '../shared/qc.ts';

const POLL = pollMarkdown({ kind: 'opinion', scenario: 'Sebuah toko kopi mencatat laba tetapi kasnya menipis menjelang gajian.', question: 'Apa langkah pertama yang Anda ambil?', reasonPrompt: 'Tulis satu alasan Anda.', afterVote: 'Sebagian besar usaha kecil yang kehabisan uang tetap mencatat laba di atas kertas.', lecturerNotes: 'Pandu diskusi dari saldo kas, bukan dari laba.', options: [{ text: 'Periksa saldo kas dan tagihan dua minggu ke depan', reveal: 'Benar karena saldo kas menentukan berapa bulan usaha masih bisa berjalan.', best: false }, { text: 'Tambah stok bahan baku', reveal: 'Ini justru menambah pengeluaran kas ketika uang tunai sedang menipis.' }, { text: 'Naikkan harga semua menu', reveal: 'Ini berisiko menurunkan jumlah pembeli sebelum Anda tahu kondisi kas.' }] }, 'Poll arus kas', 'id');
const BASE = { outcomes: ['Menjelaskan arus kas'], sources: ['S01'], bloom: 'Understand', mainCompetency: 'C1', alsoCompetencies: [] as string[] };
const mk = (readingMd: string): CourseDoc => ({
  id: 'scratch-export-test', title: 'Startup Finance', code: 'X', sks: 2, weeksCount: 1, language: 'id-ID', sources: [], gaps: [],
  profile: { videosPerWeek: 2, minMinutes: 8, maxMinutes: 12, voiceLanguage: 'en-US', subtitleLanguage: 'id-ID', presenter: true, weeklyQuizPct: 20, finalPct: 40, voiceId: 'v' },
  outline: { weeks: [{ week: 1, title: 'Arus kas', budget: 300, items: [
    { key: '1.1', type: 'reading_material', title: 'Membaca Arus Kas', minutes: 20, ...BASE },
    { key: '1.2', type: 'interactive_poll', title: 'Poll arus kas', minutes: 5, ...BASE },
  ] }] },
  content: { 1: { items: { '1.1': { markdown: readingMd, words: 40 }, '1.2': { markdown: POLL, words: 30 } } } },
  // a complete question as the app writes it: the gate checks quizzes with today's rules (QA 2026-12-07)
  videos: [], quizzes: { 1: { state: 'approved', questions: [{ id: 'q1', type: 'mc', text: 'Apa itu kas?', explanation: 'Kas adalah uang tunai dan saldo bank.', materialRef: 'Arus kas', materialWeek: 1, options: [
    { id: 'A', text: 'Uang tunai dan saldo bank', correct: true, why: 'Benar', feedback: 'Tepat. Kas adalah uang tunai dan saldo bank.' },
    { id: 'B', text: 'Tagihan kepada pelanggan', correct: false, why: 'Piutang belum menjadi kas.', feedback: 'Kurang tepat. Tagihan kepada pelanggan adalah piutang.' },
    { id: 'C', text: 'Laba bersih bulan ini', correct: false, why: 'Laba belum tentu kas.', feedback: 'Kurang tepat. Laba bisa ada tanpa kas.' },
    { id: 'D', text: 'Nilai stok di gudang', correct: false, why: 'Stok adalah persediaan.', feedback: 'Kurang tepat. Stok adalah persediaan.' }] }] } },
  final: { branches: [{ id: 'cap', label: 'Capstone', selected: true, points: 40, state: 'approved', markdown: '# Capstone\n\nTugas akhir tentang arus kas usaha.' }] }, decisions: [], jobs: [], assistant: [], usage: { llmCalls: 0, llmCostUsd: 0, images: 0, speechClips: 0 },
}) as unknown as CourseDoc;
const cleanup = (id: string) => { const d = join(filesDir(id), '..'); if (existsSync(d)) rmSync(d, { recursive: true, force: true }); };
const READ = '# Membaca Arus Kas\n\nArus kas adalah uang yang masuk dan keluar dari usaha.\n\n## Arus kas\n\n**Runway** adalah berapa bulan kas bertahan.\n\n## Daftar pustaka\n\n- Contoh Penulis, 2024.\n';

test('the three packages hold only what their role allows, with keys for lecturers only', () => {
  const doc = mk(READ);
  try {
    buildExports(doc);
    const dir = join(filesDir(doc.id), 'exports'); const zips = readdirSync(dir);
    const open = (role: string) => unzipSync(new Uint8Array(readFileSync(join(dir, zips.find((z) => z.includes(role))!))));
    const student = open('student'); const lecturer = open('lecturer'); const production = open('production');
    for (const f of Object.keys(student)) assert.ok(isAllowed('student', f), `student: ${f}`);
    for (const f of Object.keys(lecturer)) assert.ok(isAllowed('lecturer', f), `lecturer: ${f}`);
    for (const f of Object.keys(production)) assert.ok(isAllowed('production', f), `production: ${f}`);
    assert.ok('week-01/index.html' in student && 'README.md' in student);
    const page = new TextDecoder().decode(student['week-01/1_1-membaca-arus-kas.html']);
    assert.deepEqual(leftoverSymbols(visibleText(page)), []); assert.match(page, /<strong>Runway<\/strong>/);
    assert.ok(Object.keys(student).every((f) => !/answer-key|after-vote/.test(f)));
    assert.ok(Object.keys(lecturer).some((f) => /quiz-answer-key\.md$/.test(f)) && Object.keys(lecturer).some((f) => /poll-after-vote\.md$/.test(f)));
    assert.match(new TextDecoder().decode(lecturer['week-01/1_2-poll-after-vote.md']), /Benar karena saldo kas/);
    assert.ok('qc-report.md' in production && 'qc-report.json' in production);
    const all = Object.values(student).map((v) => new TextDecoder().decode(v)).join('\n');
    assert.ok(!/Tampilkan setelah peserta memilih|Benar karena saldo kas|✔/.test(all));
  } finally { cleanup(doc.id); }
});

test('a "Fix this" row stops the export and nothing is written', () => {
  const doc = mk(`${READ}\nRumus $$x^2$$ di sini.\n`);
  try {
    assert.throws(() => buildExports(doc), /Fix this/);
    assert.equal(existsSync(join(filesDir(doc.id), 'exports')), false);
  } finally { cleanup(doc.id); }
});

test('the student package opens at one index that links every week; an English course gets English titles', () => {
  const doc = mk(READ);
  try {
    buildExports(doc);
    const dir = join(filesDir(doc.id), 'exports'); const zips = readdirSync(dir);
    const student = unzipSync(new Uint8Array(readFileSync(join(dir, zips.find((z) => z.includes('student'))!))));
    const home = new TextDecoder().decode(student['index.html']);
    assert.match(home, /href="week-01\/index\.html"/);
    assert.match(new TextDecoder().decode(student['README.md']), /index\.html/);
    assert.match(new TextDecoder().decode(student['week-01/quiz.html']), /Kuis pekan 1/);
  } finally { cleanup(doc.id); }
  // an English course has an English quiz (the gate checks the language of quizzes too)
  const en = { ...mk(READ), id: 'scratch-export-test-en', language: 'en-US', quizzes: { 1: { state: 'approved', questions: [{ id: 'q1', type: 'mc', text: 'What is cash?', explanation: 'Cash is money in hand and in the bank.', materialRef: 'Arus kas', materialWeek: 1, options: [
    { id: 'A', text: 'Money in hand and in the bank', correct: true, why: 'Right', feedback: 'Correct. Cash is money in hand and in the bank.' },
    { id: 'B', text: 'Bills that customers still owe', correct: false, why: 'Receivables are not cash yet.', feedback: 'Not quite. Bills customers still owe are receivables.' },
    { id: 'C', text: 'The profit of this month', correct: false, why: 'Profit is not always cash.', feedback: 'Not quite. A business can show profit without cash.' },
    { id: 'D', text: 'The value of stock in store', correct: false, why: 'Stock is inventory.', feedback: 'Not quite. Stock in store is inventory.' }] }] } } } as unknown as CourseDoc;
  try {
    buildExports(en);
    const dir = join(filesDir(en.id), 'exports'); const zips = readdirSync(dir);
    const student = unzipSync(new Uint8Array(readFileSync(join(dir, zips.find((z) => z.includes('student'))!))));
    const quiz = new TextDecoder().decode(student['week-01/quiz.html']);
    assert.match(quiz, /Week 1 quiz/); assert.doesNotMatch(quiz, /Kuis pekan/);
    assert.match(quiz, /A\. Money in hand/);
  } finally { cleanup(en.id); }
});
