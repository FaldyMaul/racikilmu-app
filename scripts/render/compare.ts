/**
 * Compare a browser-made video with the server-made one, frame by frame (docs/LOCAL_RENDER_SPEC.md 6.5).
 * Both are turned into RGB first (the server's file is BT.601; the browser's colour matrix is tried both ways and the
 * better one kept, and reported). SSIM and PSNR per frame, then per slide (mean and lowest SSIM, from the plan), and
 * side-by-side stills at five fixed times per slide (server left, browser right).
 *
 *   node scripts/render/compare.ts --plan plan.json --server server.mp4 --browser browser.mp4 --out <dir> [--seconds 118.88]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

const ff = ffmpegStatic as unknown as string;
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
const plan = JSON.parse(readFileSync(arg('--plan'), 'utf8'));
const server = resolve(arg('--server')); const browser = resolve(arg('--browser')); const out = resolve(arg('--out'));
const seconds = Number(arg('--seconds') || plan.total);
mkdirSync(join(out, 'stills'), { recursive: true });

function frameStats(matrix: string) {
  const ssimF = join(out, `ssim_${matrix}.log`).replace(/\\/g, '/').replace(/^([A-Za-z]):/, '$1\\:');
  const psnrF = join(out, `psnr_${matrix}.log`).replace(/\\/g, '/').replace(/^([A-Za-z]):/, '$1\\:');
  execFileSync(ff, ['-v', 'error', '-t', String(seconds), '-i', server, '-t', String(seconds), '-i', browser, '-lavfi',
    `[0:v]scale=in_color_matrix=bt601:in_range=tv:flags=bicubic+accurate_rnd+full_chroma_int,format=gbrp,split[a0][a1];[1:v]scale=in_color_matrix=${matrix}:in_range=tv:flags=bicubic+accurate_rnd+full_chroma_int,format=gbrp,split[b0][b1];[a0][b0]ssim=stats_file='${ssimF}';[a1][b1]psnr=stats_file='${psnrF}'`,
    '-f', 'null', '-'], { maxBuffer: 1 << 26 });
  const ssim = readFileSync(join(out, `ssim_${matrix}.log`), 'utf8').trim().split('\n').map((l) => Number(l.match(/All:([\d.]+)/)?.[1]));
  const psnr = readFileSync(join(out, `psnr_${matrix}.log`), 'utf8').trim().split('\n').map((l) => { const m = l.match(/psnr_avg:([\d.]+|inf)/)?.[1]; return m === 'inf' ? 99 : Number(m); });
  return { ssim, psnr };
}
const runs = Object.fromEntries(['bt709', 'bt601'].map((m) => [m, frameStats(m)]));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const best = Object.entries(runs).sort((a, b) => mean(b[1].ssim) - mean(a[1].ssim))[0];
const [matrix, { ssim, psnr }] = best;

const slides = plan.slides.map((s: any) => {
  const a = Math.round(s.start * 25); const b = Math.min(ssim.length, a + s.frames);
  const xs = ssim.slice(a, b); const ps = psnr.slice(a, b);
  const low = xs.reduce((m, x, i) => (x < m.v ? { v: x, f: a + i } : m), { v: 2, f: -1 });
  return { n: s.n, kind: s.kind, continuous: s.continuous, frames: xs.length, ssimMean: +mean(xs).toFixed(4), ssimMin: +low.v.toFixed(4), ssimMinAt: +(low.f / 25).toFixed(2), psnrMean: +mean(ps).toFixed(2), framesBelow093: xs.filter((x) => x < 0.93).length };
});
// stills: five fixed times per slide (10 %, 30 %, 50 %, 70 %, 90 %) plus the lowest-SSIM frame
const stills: string[] = [];
for (const s of slides) {
  const p = plan.slides.find((x: any) => x.n === s.n);
  const ts = [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => p.start + k * p.dur).concat([s.ssimMinAt]);
  for (const [i, t] of ts.entries()) {
    const f = join(out, 'stills', `s${s.n}_${i === 5 ? 'worst' : i + 1}_${t.toFixed(2)}.png`);
    execFileSync(ff, ['-v', 'error', '-y', '-ss', t.toFixed(3), '-i', server, '-ss', t.toFixed(3), '-i', browser, '-filter_complex',
      `[0:v]scale=in_color_matrix=bt601:in_range=tv,format=rgb24[a];[1:v]scale=in_color_matrix=${matrix}:in_range=tv,format=rgb24[b];[a][b]hstack`, '-frames:v', '1', f]);
    stills.push(f);
  }
}
const res = {
  server, browser, matrixUsedForBrowser: matrix, meanSsimByMatrix: Object.fromEntries(Object.entries(runs).map(([k, v]) => [k, +mean(v.ssim).toFixed(4)])),
  frames: ssim.length, overall: { ssimMean: +mean(ssim).toFixed(4), ssimMin: +Math.min(...ssim).toFixed(4), psnrMean: +mean(psnr).toFixed(2), framesBelow093: ssim.filter((x) => x < 0.93).length },
  slides, stills: stills.length,
};
writeFileSync(join(out, 'compare.json'), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
