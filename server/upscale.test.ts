import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import { FRAMES } from './library.ts';
import { findUpscaler, sharpLoop } from './upscale.ts';

const ff = ffmpegStatic as unknown as string;
const size = (file: string) => String(spawnSync(ff, ['-hide_banner', '-i', file]).stderr).match(/Video:.*?(\d{3,4})x(\d{3,4})/)!.slice(1, 3).join('x');
/** Average grey of one framed picture made from a test pattern drawn at `w`×`h`: the pattern is a white box at fixed fractions of the frame. */
function bustGrey(w: number, h: number) {
  const out = execFileSync(ff, ['-v', 'error', '-f', 'lavfi', '-i', `color=c=black:s=${w}x${h},drawbox=x=iw*0.2:y=ih*0.1:w=iw*0.4:h=ih*0.4:color=white:t=fill`,
    '-vf', `${FRAMES.bust.filter},scale=8:8:flags=area,format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 20 });
  return [...out];
}

test('the close-up framing shows the same part of the presenter at 720p and at the upscaled size', () => {
  const low = bustGrey(720, 768); const high = bustGrey(1440, 1536);
  assert.equal(low.length, 64);
  low.forEach((v, i) => assert.ok(Math.abs(v - high[i]) <= 6, `cell ${i}: ${v} against ${high[i]}`));
});

test('without video2x the normal loop is used, and the reason is given', async () => {
  const r = await sharpLoop('C:/nowhere/arman_explain_one_v2_loop.mp4', null);
  assert.equal(r.file, 'C:/nowhere/arman_explain_one_v2_loop.mp4'); assert.equal(r.sharp, false); assert.match(r.why!, /video2x/i);
  assert.equal(findUpscaler({ RACIKILMU_UPSCALE: '0' }), null);
  assert.equal(findUpscaler({ RACIKILMU_VIDEO2X: 'C:/nowhere/video2x.exe' }), null);
});

const tool = findUpscaler({});
test('with video2x a loop is upscaled to twice the size once, and reused', { skip: !tool && 'video2x is not installed here', timeout: 120_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'up-'));
  try {
    const loop = join(dir, 'x_v2_loop.mp4');
    execFileSync(ff, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=720x768:r=25', '-frames:v', '5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', loop]);
    const r = await sharpLoop(loop, tool);
    assert.equal(r.sharp, true, r.why); assert.ok(existsSync(r.file) && r.file !== loop); assert.equal(size(r.file), '1440x1536');
    const again = await sharpLoop(loop, tool);
    assert.equal(again.file, r.file);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('empty settings mean the defaults', { skip: !findUpscaler({}) && 'video2x is not installed here' }, () => {
  const t = findUpscaler({ RACIKILMU_UPSCALE_SHADER: '', RACIKILMU_VIDEO2X: '' })!;
  assert.equal(t?.shader, 'anime4k-v4-a+a'); assert.match(t.exe, /video2x/);
});
