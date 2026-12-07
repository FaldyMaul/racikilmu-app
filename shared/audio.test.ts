import test from 'node:test';
import assert from 'node:assert/strict';
import { audioProblems, loudnormFilter, parseLoudnorm, parseSilences, soundSegments } from './audio.ts';

const LOG = `[silencedetect @ 0x1] silence_start: 2.1
[silencedetect @ 0x1] silence_end: 2.6 | silence_duration: 0.5
[silencedetect @ 0x1] silence_start: 5
[silencedetect @ 0x1] silence_end: 7.2 | silence_duration: 2.2
[Parsed_loudnorm_1 @ 0x2]
{
	"input_i" : "-23.41",
	"input_tp" : "-3.20",
	"input_lra" : "5.10",
	"input_thresh" : "-33.80",
	"output_i" : "-16.00",
	"target_offset" : "0.12"
}`;

test('silences are read from the ffmpeg log', () => {
  assert.deepEqual(parseSilences(LOG), [{ from: 2.1, to: 2.6 }, { from: 5, to: 7.2 }]);
  assert.deepEqual(parseSilences('nothing here'), []);
});
test('an unfinished silence at the end runs to the end of the audio', () => {
  assert.deepEqual(parseSilences('silence_start: 8.5\n', 9.4), [{ from: 8.5, to: 9.4 }]);
});
test('loudness is read from the loudnorm report', () => {
  const m = parseLoudnorm(LOG)!;
  assert.equal(m.i, -23.41); assert.equal(m.tp, -3.2); assert.equal(m.offset, 0.12);
  assert.equal(parseLoudnorm('no json'), null);
});
test('the second loudnorm pass uses the measured values and aims at -16 LUFS', () => {
  const f = loudnormFilter(parseLoudnorm(LOG)!);
  assert.match(f, /I=-16/); assert.match(f, /measured_I=-23.41/); assert.match(f, /linear=true/); assert.match(f, /TP=-1.5/);
});
test('the sound between silences', () => {
  assert.deepEqual(soundSegments([{ from: 2.1, to: 2.6 }], 6), [{ from: 0, to: 2.1 }, { from: 2.6, to: 6 }]);
});
test('audio problems: a long pause inside speech, a lone burst and clipping are listed with the slide and time', () => {
  const clean = audioProblems([{ n: 1, dur: 6, silences: [{ from: 2.1, to: 2.5 }], tp: -3 }]);
  assert.deepEqual(clean, []);
  const gap = audioProblems([{ n: 2, dur: 10, silences: [{ from: 3, to: 5 }], tp: -3 }]);
  assert.ok(gap.some((p) => /Slide 2/.test(p) && /2\.0 s/.test(p)));
  const burst = audioProblems([{ n: 3, dur: 8, silences: [{ from: 1, to: 3 }, { from: 3.15, to: 5 }], tp: -3 }]);
  assert.ok(burst.some((p) => /Slide 3/.test(p) && /short sound/.test(p)));
  const clip = audioProblems([{ n: 4, dur: 5, silences: [], tp: -0.2 }]);
  assert.ok(clip.some((p) => /Slide 4/.test(p) && /peak/.test(p)));
  // silence at the start or the end of a clip is not "inside a sentence"
  assert.deepEqual(audioProblems([{ n: 5, dur: 6, silences: [{ from: 0, to: 0.4 }, { from: 5.2, to: 6 }], tp: -3 }]), []);
});
