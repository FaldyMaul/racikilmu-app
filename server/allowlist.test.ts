import test from 'node:test';
import assert from 'node:assert/strict';
import { disallowed, isAllowed, leakHeadings } from './allowlist.ts';

test('students get pages, pictures and the MP4 only', () => {
  for (const p of ['README.md', '00-mulai-di-sini.html', 'week-01/index.html', 'week-01/1_1-bacaan.html', 'week-01/1_1-bacaan.md', 'week-01/quiz.html', 'week-01/figures/1_1-1.svg', 'week-01/video/V1A.mp4']) assert.equal(isAllowed('student', p), true, p);
  for (const p of ['week-01/quiz-answer-key.md', 'week-01/poll-after-vote.md', 'week-08/tugas-marking-guide.md', 'week-08/tugas-lecturer-guide.md', 'week-01/video/V1A.vtt', 'week-01/video/V1A.srt', 'course.json', 'qc-report.md', 'week-01/video/V1A-storyboard.json', 'notes.txt']) assert.equal(isAllowed('student', p), false, p);
});
test('lecturers get everything students get, plus keys, after-vote texts and guides', () => {
  for (const p of ['week-01/quiz-answer-key.md', 'week-01/poll-after-vote.md', 'week-08/tugas-marking-guide.md', 'week-08/tugas-lecturer-guide.md', 'week-01/1_1-bacaan.md', 'week-01/figures/a.png', 'README.md']) assert.equal(isAllowed('lecturer', p), true, p);
  assert.equal(isAllowed('lecturer', 'course.json'), false);
  assert.equal(isAllowed('lecturer', 'week-01/video/V1A.srt'), false);
});
test('production gets storyboards, captions, the course file and the QC report', () => {
  for (const p of ['course.json', 'qc-report.md', 'qc-report.json', 'week-01/video/V1A.vtt', 'week-01/video/V1A.srt', 'week-01/video/V1A-storyboard.json', 'README.md']) assert.equal(isAllowed('production', p), true, p);
  assert.equal(isAllowed('production', 'week-01/quiz-answer-key.md'), false);
  assert.equal(isAllowed('production', 'week-01/video/V1A.mp4'), false);
});
test('disallowed lists every file that breaks the rule of its package', () => {
  assert.deepEqual(disallowed('student', ['README.md', 'week-01/quiz-answer-key.md', 'course.json']), ['week-01/quiz-answer-key.md', 'course.json']);
});
test('the lecturer-only headings a student file must never contain', () => {
  assert.ok(leakHeadings('Tampilkan setelah peserta memilih').length > 0);
  assert.ok(leakHeadings('## Baca lagi').length > 0);
  assert.ok(leakHeadings('## Panduan penilaian').length > 0);
  assert.deepEqual(leakHeadings('Bacaan biasa tentang arus kas.'), []);
});
