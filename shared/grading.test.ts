/** The grade split between weekly quizzes and the final assessment (8 December 2026, before Module 12).
 * Module 12 grades only its tasks and capstone; its quizzes are practice. Before this, a 0 for weekly quizzes became 70. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CourseDoc, Week } from './course.ts';
import { weeklyQuizShare } from './course.ts';
import { courseOverviewMarkdown } from './outline.ts';

test('weekly quizzes may be worth 0%; empty means the default 70%; anything outside 0–100 is refused', () => {
  assert.equal(weeklyQuizShare(0), 0);
  assert.equal(weeklyQuizShare('0'), 0);
  assert.equal(weeklyQuizShare('25'), 25);
  assert.equal(weeklyQuizShare(' 12.5 '), 12.5);
  assert.equal(weeklyQuizShare(100), 100);
  assert.equal(weeklyQuizShare(undefined), 70);
  assert.equal(weeklyQuizShare(''), 70);
  assert.equal(weeklyQuizShare(null), 70);
  assert.equal(weeklyQuizShare('abc'), null);
  assert.equal(weeklyQuizShare(-5), null);
  assert.equal(weeklyQuizShare(150), null);
});

const week = (n: number, finalWeek = false): Week => ({
  week: n, title: `Minggu ${n}`, finalWeek,
  items: finalWeek ? [] : [{ key: `${n}.1`, type: 'reading_material', title: 'Bacaan', minutes: 40, points: 0, bloom: 'Understand' }, { key: `${n}.6`, type: 'interactive_quiz', title: 'Kuis', minutes: 20, points: 0, bloom: 'Apply' }],
} as unknown as Week);

const docWith = (weeklyQuizPct: number, language: 'id-ID' | 'en-US') => ({
  title: 'Tech Marketing & AI for Business', language, weeksCount: 3,
  profile: { weeklyQuizPct, finalPct: 100 - weeklyQuizPct, voiceLanguage: 'en-US', subtitleLanguage: 'id-ID' },
  final: { branches: [{ kind: 'capstone_project', label: 'Capstone', selected: true, points: 100 - weeklyQuizPct }] },
  outline: { weeks: [week(1), week(2), week(3, true)] },
}) as unknown as Pick<CourseDoc, 'title' | 'language' | 'profile' | 'weeksCount' | 'final'> & { outline: { weeks: Week[] } };

test('the course start page says ungraded quizzes are practice, never "worth 0%"', () => {
  const id = courseOverviewMarkdown(docWith(0, 'id-ID'), 'Tujuan modul.');
  assert.match(id, /bernilai 100% dari nilai akhir/);
  assert.match(id, /Kuis mingguan adalah latihan[^\n]*tidak masuk nilai akhir/);
  assert.doesNotMatch(id, /bernilai 0%/);
  const en = courseOverviewMarkdown(docWith(0, 'en-US'), 'Purpose.');
  assert.match(en, /worth 100% of the final grade/);
  assert.match(en, /weekly quizzes are practice[^\n]*do not count toward the final grade/i);
  assert.doesNotMatch(en, /worth 0%/);
});

test('graded weekly quizzes keep their share on the start page, as before', () => {
  const id = courseOverviewMarkdown(docWith(70, 'id-ID'), 'Tujuan modul.');
  assert.match(id, /bernilai 30% dari nilai akhir\. Kuis mingguan bersama-sama bernilai 70%\./);
});
