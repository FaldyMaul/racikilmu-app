/**
 * Making the video file, in two parts:
 *   planRender()       what to make: the render plan (shared/render.ts), pure data plus the local path of every file.
 *                      It reads files (hashes, the outro's length, a picture's edge colour) but writes nothing.
 *   renderWithFfmpeg() makes it: draws the designed slides in a headless browser and joins everything with ffmpeg.
 * The server uses both; a helper program on a laptop can run the second from a downloaded plan, and the lecturer's
 * browser can follow the same plan with its own drawing code.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';
import type { CourseDoc, Slide, VideoDoc, VideoStyle } from '../shared/course.ts';
import { estSec, pictureBox, slideDur } from '../shared/video.ts';
import {
  FPS, RENDER_PLAN_VERSION, assText, canonical, cues, finalPass, narrationFilter, pageContinuous, pageReveals, timeline,
  type FileRef, type PlanOverlay, type PlanSlide, type PresenterGroup, type RenderPlan,
} from '../shared/render.ts';
import { FRAMES, LIB_DIR, OUTRO_SRC, builtInAssets, ensurePose, libUrl } from './library.ts';
import { Capture, captureSlide, needsWebgl, treeRssMb } from './slides_html.ts';
import { filesDir, fileUrl } from './store.ts';
import { ENV } from './util.ts';

const ffmpegPath = ffmpegStatic as unknown as string | null;
const run = promisify(execFile);
const nn = (n: number) => String(n).padStart(2, '0');
export const ffmpegAvailable = () => !!ffmpegPath;

/* ------------------------------- ffmpeg helpers ------------------------------- */

/**
 * Small hosts (Render free: 512 MB for everything) ran out of memory in the final pass: measured peak 578 MB for
 * ffmpeg alone at "medium" with default threads. Low-memory mode (RACIKILMU_LOW_MEMORY=1, or a thread count) uses one
 * decoding thread per input, one encoding thread, filter threads 1, a short look-ahead and one reference frame,
 * and "veryfast" instead of "medium" (similar file size): measured 238 MB for the same pass.
 */
const LOW_MEM = ENV.RACIKILMU_LOW_MEMORY === '1';
const FF_N = ENV.RACIKILMU_FFMPEG_THREADS ? String(Number(ENV.RACIKILMU_FFMPEG_THREADS) || 1) : LOW_MEM ? '1' : '';
const FF_BENCH = ENV.RACIKILMU_FF_BENCH === '1'; // log each step's peak memory (diagnostics)
export function ffArgs(args: string[]) {
  if (!FF_N) return args;
  const out: string[] = [];
  const last = args.length - 1;
  for (let i = 0; i < last; i++) { if (args[i] === '-i') out.push('-threads', FF_N); out.push(args[i]); }
  if (LOW_MEM && out.includes('libx264')) {
    const p = out.indexOf('-preset'); if (p >= 0 && out[p + 1] === 'medium') out[p + 1] = 'veryfast';
    if (!out.includes('-x264-params')) out.push('-x264-params', 'rc-lookahead=10:ref=1:sync-lookahead=0');
  }
  // filter threads are global options (first); the encoder's -threads is an output option (just before the output file)
  return ['-filter_threads', FF_N, '-filter_complex_threads', FF_N, ...out, '-threads', FF_N, args[last]];
}
const ff = async (args: string[], cwd: string) => {
  const r = await run(ffmpegPath!, ['-y', ...(FF_BENCH ? ['-v', 'info', '-nostats', '-benchmark'] : ['-v', 'error']), ...ffArgs(args)], { cwd, maxBuffer: 1 << 26 });
  if (FF_BENCH) console.log(`[ffmpeg] peak ${Math.round(Number(String(r.stderr).match(/maxrss=(\d+)kB/)?.[1] ?? 0) / 1024)} MB · ${String(args[args.length - 1]).split(/[\\/]/).pop()}`);
  return r;
};
export async function probeDuration(file: string) {
  const r = await run(ffmpegPath!, ['-hide_banner', '-i', file]).catch((e) => e);
  const m = (String(r.stderr ?? '') + String(r.stdout ?? '')).match(/Duration: (\d+):(\d+):([\d.]+)/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
}
/** Average colour of the picture's outer edge (hex RRGGBB), used as the slide background. */
async function edgeColour(file: string): Promise<string> {
  try {
    const { stdout } = await run(ffmpegPath!, ['-v', 'error', '-i', file, '-vf', 'crop=iw:12:0:0,scale=1:1:flags=area', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer', maxBuffer: 1 << 20 } as never) as unknown as { stdout: Buffer };
    const b = Buffer.from(stdout);
    return b.length >= 3 ? [b[0], b[1], b[2]].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase() : 'F8F9FA';
  } catch { return 'F8F9FA'; }
}

/* ---------------------------------- hashes ---------------------------------- */

const hashCache = new Map<string, string>();
/** sha256 of a file, streamed (never the whole file in memory); remembered while the file is unchanged. */
export async function hashFile(abs: string): Promise<{ bytes: number; sha256: string }> {
  const st = statSync(abs); const k = `${abs}|${st.size}|${st.mtimeMs}`;
  let h = hashCache.get(k);
  if (!h) {
    const hash = createHash('sha256');
    await new Promise<void>((ok, fail) => createReadStream(abs).on('data', (c) => hash.update(c)).on('end', () => ok()).on('error', fail));
    h = hash.digest('hex'); hashCache.set(k, h);
  }
  return { bytes: st.size, sha256: h };
}

/* ---------------------------------- the plan ---------------------------------- */

const htmlSlideOf = (style: VideoStyle) => (x: Slide) => style.mode === 'html' || x.block === 'case';
const sideOf = (s: Slide, style: VideoStyle): 'left' | 'right' | 'none' => (style.presenter === 'none' ? 'none' : s.avatar?.side ?? 'none');

/** Refuse early, with a plain message, when the paid parts are not all there. */
export function checkRenderInputs(doc: CourseDoc, v: VideoDoc, style: VideoStyle) {
  const dir = join(filesDir(doc.id), 'videos', v.id);
  const noVoice = v.slides.filter((s) => !existsSync(join(dir, `voice_${nn(s.n)}.mp3`)));
  if (noVoice.length) throw new Error(`Slides ${noVoice.map((s) => s.n).join(', ')} have no voice yet. Make the video again.`);
  if (style.mode === 'image') {
    const noImg = v.slides.filter((s) => s.block !== 'case' && !existsSync(join(dir, `slide_${nn(s.n)}.png`)));
    if (noImg.length) throw new Error(`Slides ${noImg.map((s) => s.n).join(', ')} have no picture yet. Make the video again.`);
  }
}

/**
 * What to make, as data. The designed pages must already be written (writeHtml). Returns the plan and, for this
 * server, where each listed file is on disk (`local`, by FileRef name). Nothing is written.
 */
export async function planRender(doc: CourseDoc, v: VideoDoc, style: VideoStyle): Promise<{ plan: RenderPlan; local: Map<string, string> }> {
  checkRenderInputs(doc, v, style);
  const base = resolve(filesDir(doc.id)); const lib = resolve(LIB_DIR);
  const dir = join(filesDir(doc.id), 'videos', v.id);
  const local = new Map<string, string>();
  const ref = async (abs: string): Promise<FileRef> => {
    const a = resolve(abs);
    let name: string; let url: string;
    if (a.startsWith(base + sep)) { const rel = relative(base, a).split(sep).join('/'); name = rel; url = fileUrl(doc.id, rel); }
    else if (a.startsWith(lib + sep)) { const rel = relative(lib, a).split(sep).join('/'); name = `library/${rel}`; url = libUrl(rel); }
    else throw new Error(`A file of this video is outside the course and the library: ${a}`);
    local.set(name, abs);
    return { name, url, ...(await hashFile(a)) };
  };
  const htmlSlide = htmlSlideOf(style);
  const tl = timeline(v.slides.map(slideDur)).map((seg, i) => ({ s: v.slides[i], ...seg }));
  const total = tl.length ? tl[tl.length - 1].start + tl[tl.length - 1].dur : 0;

  // 1. slides: a designed page (with when its parts appear) or a picture on its own edge colour
  const slides: PlanSlide[] = []; const pageAssets = new Map<string, FileRef>();
  for (const { s, start, frames, dur } of tl) {
    const one: PlanSlide = { n: s.n, start, frames, dur, kind: htmlSlide(s) ? 'html' : 'image', reveals: [], continuous: false, title: s.kind === 'title' };
    if (one.kind === 'html') {
      const abs = join(dir, 'html', `slide_${nn(s.n)}.html`); const html = readFileSync(abs, 'utf8');
      one.page = await ref(abs); one.reveals = pageReveals(html); one.continuous = pageContinuous(html);
      // fonts, the 3D engine and figures the page loads by relative link
      for (const m of html.matchAll(/(?:\ssrc="|url\(')(\.\.?\/[^"')?#]+)/g)) {
        const a = resolve(dirname(abs), m[1]);
        if (a.startsWith(base + sep) && existsSync(a) && !pageAssets.has(a)) pageAssets.set(a, await ref(a));
      }
    } else {
      const png = join(dir, `slide_${nn(s.n)}.png`);
      one.image = await ref(png); one.box = pictureBox(sideOf(s, style), style.subtitles); one.bg = await edgeColour(png);
    }
    slides.push(one);
  }

  // 2. voice, one clip per slide; 3. subtitles
  const audio = [];
  for (const { s, dur } of tl) audio.push({ file: await ref(join(dir, `voice_${nn(s.n)}.mp3`)), dur });
  const all = tl.flatMap(({ s, start }) => cues(s.subtitle ?? s.narration, start + 0.1, Math.max(0.5, (s.audioSec || estSec(s)) - 0.1)));

  // 4. presenter loops grouped by pose and framing, each shown only during its slides
  let presenter: RenderPlan['presenter'] = null;
  if (style.presenter !== 'none') {
    const groups = new Map<string, typeof tl>();
    for (const seg of tl) { const a = seg.s.avatar; if (!a || a.side === 'none') continue; const k = `${a.pose}|${a.frame}`; groups.set(k, [...(groups.get(k) ?? []), seg]); }
    const out: PresenterGroup[] = []; let key = '';
    for (const [k, segs] of groups) {
      const [pose, frame] = k.split('|') as [string, 'waist' | 'bust'];
      const p = await ensurePose(style.presenter, pose);
      key = p.presenter.key;
      const fr = FRAMES[frame];
      const alpha = p.loop.replace(/_loop\.mp4$/, '_alpha.webm');
      out.push({
        pose: p.pose.id, frame, loop: await ref(p.loop), ...(existsSync(alpha) ? { alpha: await ref(alpha) } : {}), filter: fr.filter, w: fr.w, h: fr.h,
        spans: segs.map((seg) => { const side = seg.s.avatar!.side as 'left' | 'right'; return { start: seg.start, dur: seg.dur, side, x: fr[side].x, y: fr[side].y }; }),
      });
    }
    if (out.length) presenter = { id: style.presenter, key, groups: out };
  }

  // 5. logos (hidden on title slides when chosen) and the closing clip
  const assets = [...(await builtInAssets()), ...(doc.assets ?? [])];
  const titles = tl.filter((x) => x.s.kind === 'title');
  const overlays: PlanOverlay[] = [];
  for (const [i, o] of style.overlays.entries()) {
    const a = assets.find((x) => x.id === o.assetId); if (!a) continue;
    const file = a.builtIn ? join(LIB_DIR, 'assets', `${a.id}.png`) : join(filesDir(doc.id), 'assets', a.url.split('/').pop()!.split('?')[0]);
    if (!existsSync(file)) continue;
    overlays.push({ i, file: await ref(file), x: o.x, y: o.y, w: Math.round(o.w / 2) * 2, opacity: o.opacity, hide: o.hideOnTitle && titles.length ? titles.map((x) => [x.start, x.start + x.dur] as [number, number]) : [] });
  }
  let outro: RenderPlan['outro'] = null;
  if (style.outro && existsSync(OUTRO_SRC())) {
    // the original clip on this computer; served to others as the library copy of it
    const name = 'library/assets/outro.mp4'; local.set(name, OUTRO_SRC());
    outro = { file: { name, url: libUrl('assets/outro.mp4'), ...(await hashFile(OUTRO_SRC())) }, dur: await probeDuration(OUTRO_SRC()) };
  }

  const body: Omit<RenderPlan, 'planHash'> = {
    version: RENDER_PLAN_VERSION, course: doc.id, video: v.id, fps: FPS, size: { w: 1920, h: 1080 },
    slides, audio, cues: all, subtitles: { ...style.subtitles }, ass: assText(all, style.subtitles), presenter, overlays, outro,
    pageAssets: [...pageAssets.values()], encode: { crf: 19, preset: 'medium', audioKbps: 160, audioHz: 48000 }, total,
  };
  const planHash = createHash('sha256').update(canonical(body)).digest('hex');
  return { plan: { ...body, planHash }, local };
}

/* ---------------------------------- making it ---------------------------------- */

export interface RenderIO {
  /** Local path of a file listed in the plan. */
  path: (f: FileRef) => string;
  /** Working folder (frames, segments, narration, filter graph). */
  work: string;
  /** The finished MP4. */
  out: string;
}

/** Draw and join the video from the plan with a headless browser and ffmpeg. */
export async function renderWithFfmpeg(plan: RenderPlan, io: RenderIO, ctl: { note: (label: string) => void }) {
  if (!ffmpegPath) throw new Error('ffmpeg is not available');
  const tmp = io.work; mkdirSync(tmp, { recursive: true });

  // 1. one silent picture segment per slide
  const segList: string[] = [];
  let cap: Capture | null = null;
  try {
    for (const s of plan.slides) {
      const seg = join(tmp, `seg_${nn(s.n)}.mp4`);
      if (s.kind === 'html') {
        ctl.note(`Drawing slide ${s.n} of ${plan.slides.length}`);
        const page = io.path(s.page!);
        // in low-memory mode the browser starts per slide, with the 3D engine only for slides that draw 3D
        if (!cap) { cap = new Capture({ webgl: LOW_MEM ? needsWebgl(page) : true }); await cap.open(); }
        const list = await captureSlide(cap, page, join(tmp, `frames_${nn(s.n)}`), s.dur, { reveals: s.reveals, continuous: s.continuous });
        if (FF_BENCH) console.log(`[capture] slide ${s.n}: browser ${treeRssMb(cap.pid) || '?'} MB after drawing${LOW_MEM ? (needsWebgl(page) ? ' (3D)' : ' (no 3D engine)') : ''}`);
        // small hosts (512 MB): the browser and the encoder together ran out of memory, so the browser closes
        // before each slide is encoded and opens again for the next one (a few seconds slower per slide)
        if (LOW_MEM) { await cap.shut(); cap = null; }
        await ff(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=${FPS},scale=1920:1080,tpad=stop_mode=clone:stop_duration=2,format=yuv420p`, '-frames:v', String(s.frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-an', seg], tmp);
        rmSync(join(tmp, `frames_${nn(s.n)}`), { recursive: true, force: true });
      } else {
        ctl.note(`Placing slide ${s.n} of ${plan.slides.length}`);
        const { x, y, w, h } = s.box!;
        // fill the frame with the picture's own edge colour so the picture has no visible border
        await ff(['-f', 'lavfi', '-i', `color=c=0x${s.bg}:s=1920x1080:r=${FPS}`, '-loop', '1', '-framerate', String(FPS), '-i', io.path(s.image!),
          '-filter_complex', `[1:v]scale=${w}:${h}:flags=lanczos[img];[0:v][img]overlay=${x}:${y}:shortest=1,format=yuv420p`,
          '-frames:v', String(s.frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-tune', 'stillimage', '-an', seg], tmp);
      }
      segList.push(`file '${seg.replace(/\\/g, '/')}'`);
    }
  } finally { await cap?.shut(); }
  writeFileSync(join(tmp, 'segments.txt'), segList.join('\n'));
  await ff(['-f', 'concat', '-safe', '0', '-i', 'segments.txt', '-c', 'copy', 'base.mp4'], tmp);

  // 2. narration: each slide's voice padded to its slide length
  ctl.note('Joining the voice');
  const aIn = plan.audio.flatMap((a) => ['-i', io.path(a.file)]);
  await ff([...aIn, '-filter_complex', narrationFilter(plan.audio.map((a) => a.dur)), '-map', '[a]', '-c:a', 'pcm_s16le', 'narration.wav'], tmp);

  // 3. master pass: presenter loops, logos, subtitles, outro
  writeFileSync(join(tmp, 'subs.ass'), plan.ass);
  ctl.note('Adding the presenter, logos and subtitles');
  const fp = finalPass(plan, io.path, { windowsFonts: process.platform === 'win32' });
  writeFileSync(join(tmp, 'filter.txt'), fp.filter);
  await ff([...fp.inputs, ...fp.out, io.out], tmp);

  for (const s of plan.slides) rmSync(join(tmp, `seg_${nn(s.n)}.mp4`), { force: true });
}
