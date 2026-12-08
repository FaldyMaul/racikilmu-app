import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Slide, VideoStyle } from './course.ts';
import { LIPSYNC_TAIL, asLipSyncEngine, lipSyncOn, lipSyncOverlay, lipSyncPose, lipSyncTodo, plannedUnits, recommendedStyle, videoUnits } from './video.ts';

const style = (p: Partial<VideoStyle> = {}): VideoStyle => ({ ...recommendedStyle(), ...p });
const slide = (n: number, p: Partial<Slide> = {}): Slide => ({
  n, kind: 'concept', title: `Slide ${n}`, bullets: [], narration: 'word '.repeat(50).trim(), teachingJob: '',
  avatar: { side: 'right', frame: 'waist', pose: 'explain_one', recommended: true }, audioUrl: `/files/voice_${n}.mp3?t=1`, audioSec: 20, voiceId: recommendedStyle().voice.id, ...p,
});

test('the engine is LatentSync only when .env says so', () => {
  assert.equal(asLipSyncEngine('latentsync'), 'latentsync');
  assert.equal(asLipSyncEngine(' LatentSync '), 'latentsync');
  assert.equal(asLipSyncEngine('wav2lip'), 'none');
  assert.equal(asLipSyncEngine(undefined), 'latentsync');
});

test('lip-sync is on with an engine and a presenter, unless the lecturer switched it off', () => {
  assert.equal(lipSyncOn(style(), 'latentsync'), true);
  assert.equal(lipSyncOn(style({ lipSync: true }), 'latentsync'), true);
  assert.equal(lipSyncOn(style({ lipSync: false }), 'latentsync'), false);
  assert.equal(lipSyncOn(style({ presenter: 'none' }), 'latentsync'), false);
  assert.equal(lipSyncOn(style(), 'none'), false);
});

test('only slides that show the presenter need a clip, and a kept clip is not made again', () => {
  const st = style();
  const title = slide(1, { kind: 'title', avatar: { side: 'none', frame: 'waist', pose: 'explain_one', recommended: true } });
  const fresh = slide(2);
  const kept = slide(3, { lipSync: { key: 'k', pose: lipSyncPose(st, slide(3)), audio: '/files/voice_3.mp3?t=1', mode: 'latentsync', at: '' } });
  assert.deepEqual(lipSyncTodo([title, fresh, kept], st, 'latentsync').map((s) => s.n), [2]);
});

test('a clip is made again after a new recording, a new gesture or a test-mode stand-in', () => {
  const st = style();
  const base = { key: 'k', pose: 'arman/explain_one', audio: '/files/voice_4.mp3?t=1', at: '' };
  const newAudio = slide(4, { audioUrl: '/files/voice_4.mp3?t=2', lipSync: { ...base, mode: 'latentsync' } });
  const newPose = slide(5, { avatar: { side: 'left', frame: 'waist', pose: 'thinking', recommended: true }, lipSync: { ...base, audio: '/files/voice_5.mp3?t=1', mode: 'latentsync' } });
  const stand = slide(6, { lipSync: { ...base, audio: '/files/voice_6.mp3?t=1', mode: 'test' } });
  assert.deepEqual(lipSyncTodo([newAudio, newPose, stand], st, 'latentsync').map((s) => s.n), [4, 5, 6]);
});

test('nothing is lip-synced when it is off', () => {
  assert.equal(lipSyncTodo([slide(2)], style({ lipSync: false }), 'latentsync').length, 0);
  assert.equal(lipSyncTodo([slide(2)], style(), 'none').length, 0);
});

test('the cost units count the paid clips and their seconds (speech plus the silence at the end)', () => {
  const u = videoUnits({ slides: [slide(1, { avatar: { side: 'none', frame: 'waist', pose: 'explain_one', recommended: true } }), slide(2), slide(3)] }, style(), 'latentsync');
  assert.equal(u.lipSyncClips, 2);
  // the clip's audio starts with the slide's lead-in silence, so the lips stay in step with the voice
  assert.equal(u.lipSyncSec, Math.round(2 * (LEAD + 20 + LIPSYNC_TAIL)));
  assert.equal(videoUnits({ slides: [slide(2)] }, style(), 'none').lipSyncClips, 0);
  assert.equal(plannedUnits(5, style(), false, 'latentsync').lipSyncClips, 6);
  assert.equal(plannedUnits(5, style({ presenter: 'none' }), false, 'latentsync').lipSyncClips, 0);
});

test('the clip is shifted to its slide and shown only during the slide', () => {
  const o = lipSyncOverlay({ idx: 3, prev: '0:v', key: 'chromakey=0x00ff00:0.11:0.05', frame: 'scale=750:800', pos: { x: 1260, y: 280 }, start: 12.5, dur: 20.6, tag: 'ls4' });
  assert.equal(o.prev, 'ls4o');
  assert.match(o.lines[0], /^\[3:v\]chromakey=.*,scale=750:800,format=yuva420p,setpts=PTS-STARTPTS\+12\.500\/TB\[ls4\]$/);
  assert.match(o.lines[1], /^\[0:v\]\[ls4\]overlay=x=1260:y=280:eof_action=pass:enable='between\(t,12\.500,33\.099\)'\[ls4o\]$/);
  assert.doesNotMatch(o.lines[1], /shortest=1/); // a finite clip must not end the whole video
});

import { cueTimes, cueTimesBySentence } from './video.ts';
test('a part appears when the sentence that names it starts', () => {
  const lines = [{ en: 'Look at the three costs.' }, { en: 'Rent stays the same every month.' }, { en: 'Wages change with the hours worked.' }, { en: 'Together they make the total.' }];
  const times = [{ a: 0, b: 2 }, { a: 2.4, b: 5 }, { a: 5.4, b: 8 }, { a: 8.4, b: 10 }];
  const t = cueTimesBySentence(['Rent', 'Wages', 'Total'], lines, times, 11);
  // the voice starts 0.5 s after the slide appears, so a part shows 0.5 + 0.2 s after its sentence's time in the audio
  assert.ok(Math.abs(t[0] - 3.1) < 0.01 && Math.abs(t[1] - 6.1) < 0.01 && Math.abs(t[2] - 9.1) < 0.01, t.join(','));
});
test('parts that no sentence names are spread between their neighbours, and no sentence times means the old method', () => {
  const lines = [{ en: 'Rent is fixed.' }, { en: 'Something else here.' }, { en: 'Total is the sum.' }];
  const times = [{ a: 0, b: 2 }, { a: 2.4, b: 5 }, { a: 5.4, b: 8 }];
  const t = cueTimesBySentence(['Rent', 'Mystery', 'Total'], lines, times, 9);
  assert.ok(t[0] < t[1] && t[1] < t[2]);
  assert.deepEqual(cueTimesBySentence(['Rent', 'Total'], undefined, undefined, 9, 'Rent is fixed. Total is the sum.'), cueTimes(['Rent', 'Total'], 'Rent is fixed. Total is the sum.', 9));
});

import { calmPoses, presenterGaps } from './video.ts';
test('gestures are calm: the one-hand loop by default, another pose only when none of the last two presenter slides had one', () => {
  const wanted = ['explain_both', 'explain_both', 'point_up', 'thinking', 'explain_one', 'point_up'];
  assert.deepEqual(calmPoses(wanted, 'explain_one'), ['explain_both', 'explain_one', 'explain_one', 'thinking', 'explain_one', 'explain_one']);
  assert.deepEqual(calmPoses([], 'explain_one'), []);
});
test('a slide that should show the presenter but has no known pose or place is a gap', () => {
  const poses = ['explain_one', 'point_up'];
  const slides = [
    { n: 1, avatar: { side: 'none', pose: 'explain_one' } },
    { n: 2, avatar: { side: 'left', pose: 'explain_one' } },
    { n: 3, avatar: { side: 'right', pose: 'dance' } },
    { n: 4, avatar: undefined },
  ] as unknown as Slide[];
  const g = presenterGaps(slides, poses, 'arman');
  assert.deepEqual(g.map((x) => x.n), [3, 4]);
  assert.deepEqual(presenterGaps(slides, poses, 'none'), []);
});

import { LEAD, PAD, slideDur } from './video.ts';
test('a slide appears before the voice starts and stays after it ends', () => {
  assert.equal(LEAD, 0.5);
  assert.ok(PAD >= 0.9, 'time to read the last subtitle');
  assert.equal(slideDur({ audioSec: 10, narration: 'x' } as Slide), 10 + LEAD + PAD);
});

import { subtitleCentre } from './video.ts';
test('a bottom subtitle moves away from the presenter, so the box does not cover them', () => {
  assert.equal(subtitleCentre('none', 930), 960);
  // the widest box is 42 characters of 40 px: 900 px; the presenter's body starts about 1370 px (right) or ends about 550 px (left)
  assert.ok(subtitleCentre('right', 930) + 450 <= 1370, `right edge ${subtitleCentre('right', 930) + 450}`);
  assert.ok(subtitleCentre('left', 930) - 450 >= 550, `left edge ${subtitleCentre('left', 930) - 450}`);
  // at the top of the frame there is nothing to avoid
  assert.equal(subtitleCentre('right', 85), 960);
});

import { contentBox, SUB_SIZE } from './video.ts';
test('slide content stays clear of a two-line subtitle at the large size', () => {
  const size = SUB_SIZE.l;
  // the box as drawn by libass (measured on a render: 120 px at 46): two lines of the font size plus 0.36 × size each side,
  // centred 0.62 × size towards the middle of the frame
  const half = size + 0.36 * size;
  const bottom = contentBox('none', { burnIn: true, y: 930, size: 'l', box: 'dark' });
  assert.ok(bottom.y + bottom.h <= 930 - 0.62 * size - half, `content ends at ${bottom.y + bottom.h}, subtitle starts at ${930 - 0.62 * size - half}`);
  const top = contentBox('none', { burnIn: true, y: 85, size: 'l', box: 'dark' });
  assert.ok(top.y >= 85 + 0.62 * size + half, `content starts at ${top.y}`);
});
