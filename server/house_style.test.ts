// The app's default video setup: Module 11 (projects/module-11/storyboard_guides) with the user's changes of 7 December 2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lipSyncInput, speechInput } from './fal.ts';
import { voiceSpec } from './library.ts';
import { findUpscaler, sharpLoop } from './upscale.ts';
import { prepareVideoDocs, styleOf, unlabelCaseSlides } from './video.ts';
import { scenePage } from './case_scene.ts';
import { MAX_LINE } from '../shared/subtitles.ts';
import type { CourseDoc } from '../shared/course.ts';
import { AVATAR_BOX, H, PRESET_VOICES, SUB_PRESETS, SUB_SIZE, W, asLipSyncEngine, contentBox, lipSyncUsd, mirrorPresenter, recommendedStyle, subtitleCentre, subtitlePreview, lipSyncWait, lipSyncWaitMin, lipSyncWarning, presenterNote } from '../shared/video.ts';

test('Prof. Arman speaks with the Module 11 voice, calmer than normal speed', () => {
  const v = voiceSpec(PRESET_VOICES.arman);
  assert.equal(v.id, 'Voiceb2cbdef81790612411');
  assert.equal(v.speed, 0.92);
});

test('the speech request carries the Module 11 voice, sound and level settings', () => {
  const input = speechInput('Sales rose in March.', { id: 'Voiceb2cbdef81790612411', speed: 1 });
  assert.deepEqual(input.voice_setting, { voice_id: 'Voiceb2cbdef81790612411', speed: 1, vol: 1, pitch: 0 });
  assert.deepEqual(input.audio_setting, { format: 'mp3', sample_rate: 44100, bitrate: 256000, channel: 1 });
  assert.deepEqual(input.normalization_setting, { enabled: true, target_loudness: -18, target_range: 8, target_peak: -0.5 });
});

test('breath tags, a leading pause mark and a leading filler never reach the voice', () => {
  assert.equal(speechInput('<#0.5#> Um, sales (breath) rose.', { id: 'v' }).prompt, 'sales rose.');
  // words that only begin like a filler, and pause marks inside the text, stay
  assert.equal(speechInput('Umbrella sales rose <#0.3#> in March.', { id: 'v' }).prompt, 'Umbrella sales rose <#0.3#> in March.');
});

test('lip-sync is asked for as Module 11 did', () => {
  const input = lipSyncInput('v.mp4', 'a.wav');
  assert.equal(input.guidance_scale, 1.5);
  assert.equal(input.loop_mode, 'pingpong');
});

test('the partner logos sit flush bottom right and the video ends with the closing logo', () => {
  const style = recommendedStyle();
  const logo = style.overlays[0];
  assert.deepEqual([logo.assetId, logo.x, logo.y, logo.w], ['brand_strip', 1442, 1007, 478]);
  assert.equal(style.outro, true);
});

test('the presenter is upscaled with the Module 11 shader', () => {
  const tool = findUpscaler({ RACIKILMU_VIDEO2X: process.execPath });
  assert.equal(tool?.shader, 'anime4k-v4-a+a');
});

test('a clip made again is upscaled again, not shown from the old copy', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rk-sharp-test-'));
  try {
    const clip = join(dir, 'lipsync_01.mp4'); const copy = join(dir, 'lipsync_01_2x_s.mp4');
    writeFileSync(copy, 'old'); writeFileSync(clip, 'new');
    const tool = { exe: join(dir, 'no-video2x.exe'), shader: 's' };
    utimesSync(copy, new Date(), new Date(Date.now() + 60_000));
    assert.deepEqual(await sharpLoop(clip, tool), { file: copy, sharp: true }, 'a newer copy is reused');
    utimesSync(copy, new Date(), new Date(Date.now() - 60_000));
    const again = await sharpLoop(clip, tool);
    assert.equal(again.file, clip, 'the stale copy is not used (and the tool is missing here)');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the large subtitle, which new videos use, is 42 px', () => {
  assert.equal(recommendedStyle().subtitles.size, 'l');
  assert.equal(SUB_SIZE.l, 42);
});

test('the subtitle box ends close to the bottom edge, lower than Module 10 had it, with one line or two', () => {
  const { y, size } = recommendedStyle().subtitles;
  const px = SUB_SIZE[size]; const pad = Math.round(px * 0.36); // the box libass draws around the words
  const oneLine = y + px / 2 + pad;
  const twoLines = y - Math.round(px * 0.62) + px + pad;
  for (const bottom of [oneLine, twoLines]) assert.ok(bottom >= 1045 && bottom <= 1060, `box ends at ${bottom}`);
});

test('a course that saved the old default subtitle place is read at the new place; a place the lecturer chose stays', () => {
  const at = (y: number) => ({ ...recommendedStyle(), subtitles: { burnIn: true, y, size: 'l' as const, box: 'dark' as const } });
  const doc = { id: 'test', profile: {}, videoStyle: at(930), videos: [995, 85, 700, 990].map((y, i) => ({ id: `V${i}`, slides: [], style: at(y) })) } as unknown as CourseDoc;
  const stored = JSON.stringify(doc);
  prepareVideoDocs(doc);
  assert.equal(JSON.stringify(doc), stored, 'opening a course changes nothing that is saved');
  assert.equal(styleOf(doc).subtitles.y, SUB_PRESETS.bottom);
  assert.deepEqual(doc.videos.map((v) => styleOf(doc, v as never).subtitles.y), [SUB_PRESETS.bottom, 85, 700, SUB_PRESETS.bottom]);
});

test('the close-up is small enough to stay sharp, fully inside the frame and off the slide content', () => {
  const b = AVATAR_BOX.bust;
  // 540 px of the loop shown at most 660 px wide (it was 780)
  assert.ok(b.w <= 660 && b.h === b.w);
  const subs = recommendedStyle().subtitles;
  for (const side of ['left', 'right'] as const) {
    const at = b[side];
    assert.ok(at.x >= 0 && at.x + b.w <= W && at.y + b.h === H, `${side} close-up is inside the frame, standing on its bottom edge`);
    const content = contentBox(side, subs);
    assert.ok(side === 'right' ? at.x >= content.x + content.w : at.x + b.w <= content.x, `${side} close-up does not cover the content`);
  }
});

test('a one-hand gesture is mirrored when it would point out of the screen', () => {
  // "point up" raises the finger on the viewer's left; "explaining" reaches to the viewer's right
  assert.equal(mirrorPresenter('arman', 'point_up', 'left'), true);
  assert.equal(mirrorPresenter('arman', 'point_up', 'right'), false);
  assert.equal(mirrorPresenter('arman', 'explain_one', 'right'), true);
  assert.equal(mirrorPresenter('arman', 'explain_one', 'left'), false);
  for (const pose of ['explain_both', 'thinking']) for (const side of ['left', 'right'] as const) assert.equal(mirrorPresenter('arman', pose, side), false);
  assert.equal(mirrorPresenter('hermawan', 'explain_one', 'right'), false);
});

test('lip-sync is on unless it is switched off in the settings', () => {
  assert.equal(asLipSyncEngine(undefined), 'latentsync');
  assert.equal(asLipSyncEngine(''), 'latentsync');
  assert.equal(asLipSyncEngine('none'), 'none');
  assert.equal(asLipSyncEngine('off'), 'none');
});

test('the lip-sync price: 0.20 dollars a clip up to 40 seconds, then 0.005 a second', () => {
  assert.equal(lipSyncUsd(10, 350), 2);
  assert.equal(lipSyncUsd(2, 120), 0.6);
  assert.equal(lipSyncUsd(0, 0), 0);
});

test('a long bottom subtitle moves left enough to miss the logos; a short one stays where it was', () => {
  const { y, size } = recommendedStyle().subtitles; const px = SUB_SIZE[size]; const logoX = recommendedStyle().overlays[0].x;
  for (const side of ['left', 'right', 'none'] as const) {
    const cx = subtitleCentre(side, y, MAX_LINE, px);
    assert.ok(cx + (MAX_LINE * px * 0.431) / 2 + px * 0.36 <= logoX, `${side}: centre ${cx}`);
    assert.equal(subtitleCentre(side, y, 20, px), subtitleCentre(side, y));
  }
});

test('a worked-example frame ends above two lines of subtitles', () => {
  const subs = recommendedStyle().subtitles; const px = SUB_SIZE[subs.size];
  const html = scenePage({ s: { n: 1, title: 'Kas', narration: '', bullets: [], layout: 'scene' }, dur: 5, subs, fontsRel: '', vendorRel: '' } as never);
  const m = html.match(/\.frame\{position:absolute;left:\d+px;top:(\d+)px;width:\d+px;height:(\d+)px/)!;
  const twoLineTop = subs.y - Math.round(px * 0.62) - px - Math.round(px * 0.36);
  assert.ok(Number(m[1]) + Number(m[2]) <= twoLineTop, `frame ends at ${Number(m[1]) + Number(m[2])}, subtitle starts at ${twoLineTop}`);
});

test('the studio canvas draws the subtitle at the size the video does', () => {
  // libass sizes a font by its line height: Segoe UI at "42" has an em of about 31.6 px, in a box padded by 15 px
  const css = subtitlePreview(SUB_SIZE.l);
  assert.ok(Math.abs(css.fontSize - 31.6) < 0.2, `font ${css.fontSize}`);
  assert.equal(css.lineHeight, '42px');
  assert.equal(css.padding, 15);
});

test('a course still on the first default (medium, y 995) also takes the current size; a chosen size stays', () => {
  const at = (y: number, size: 'm' | 's') => ({ ...recommendedStyle(), subtitles: { burnIn: true, y, size, box: 'dark' as const } });
  const doc = { id: 'test', profile: {}, videos: [at(995, 'm'), at(930, 'm'), at(995, 's'), at(700, 'm')].map((style, i) => ({ id: `V${i}`, slides: [], style })) } as unknown as CourseDoc;
  prepareVideoDocs(doc);
  assert.deepEqual(doc.videos.map((v) => { const st = styleOf(doc, v as never).subtitles; return `${st.y} ${st.size}`; }), [`${SUB_PRESETS.bottom} l`, `${SUB_PRESETS.bottom} m`, `${SUB_PRESETS.bottom} s`, '700 m']);
  assert.equal(doc.videos[0].style!.subtitles.y, 995, 'the stored style is not rewritten');
});

test('an old "fictional teaching case" label comes off when the video is made again, not when the course is opened', () => {
  const slide = { n: 3, kind: 'case', block: 'case', title: 'Cash', bullets: [], narration: 'A shop sells coffee.', teachingJob: 'Worked example', caseTitle: 'Kedai Kopi · fictional teaching case', eyebrow: 'Worked example · fictional teaching case', avatar: { side: 'none', frame: 'waist', pose: 'explain_one' } };
  const doc = { id: 'test', profile: {}, videoStyle: { ...recommendedStyle(), mode: 'image' }, videos: [{ id: 'V1B', slides: [slide] }] } as unknown as CourseDoc;
  prepareVideoDocs(doc);
  assert.match(doc.videos[0].slides[0].caseTitle!, /fictional teaching case/, 'opening leaves it');
  assert.equal(unlabelCaseSlides(doc, doc.videos[0]), true);
  assert.equal(doc.videos[0].slides[0].caseTitle, 'Kedai Kopi');
  assert.doesNotMatch(doc.videos[0].slides[0].eyebrow!, /fictional/);
  assert.equal(unlabelCaseSlides(doc, doc.videos[0]), false, 'nothing left the second time');
});

test('what the studio says about the presenter and the time follows the lip-sync setting', () => {
  assert.match(presenterNote(true), /lips follow the voice/);
  assert.match(presenterNote(true), /paid/);
  assert.match(presenterNote(false), /mouth does not move/);
  // one real clip of 32 seconds took fal 7 minutes; the app sends two at a time, so the wait is a range
  assert.deepEqual(lipSyncWait(6), { min: 18, max: 36 });
  assert.equal(lipSyncWaitMin(6), 36);
  assert.equal(lipSyncWaitMin(0), 0);
});

test('paid lip-sync stays on, with a warning that says the price, the wait and where to switch it off', () => {
  const w = lipSyncWarning(6, 6 * 38)!;
  assert.match(w, /Paid lip-sync is on/);
  assert.match(w, /6 presenter clips/);
  assert.match(w, /\$1\.20/);
  assert.match(w, /18–36 minutes/);
  assert.match(w, /Look → Presenter/);
  assert.match(lipSyncWarning(1, 30, { switchHere: true })!, /about 6 minutes.*here\./);
  assert.equal(lipSyncWarning(0, 0), null, 'no clip, no warning');
  assert.equal(lipSyncWarning(6, 200, { test: true }), null, 'test mode is free');
  assert.equal(asLipSyncEngine(undefined), 'latentsync', 'on unless switched off');
  assert.equal(asLipSyncEngine('none'), 'none');
});
