/**
 * Spike (docs/LOCAL_RENDER_SPEC.md phase 2, option A1): make a lecture video in the browser from the server's render plan.
 *
 * Each output frame is composited on one 1920x1080 canvas, in the server's order:
 *   slide picture  → presenter (keyed clip, VP9 with transparency) → logos → burned-in subtitles
 * A designed slide is turned into a picture with the SVG foreignObject technique: the live page (same-origin iframe)
 * is set to time t, cloned, its fonts inlined as data URLs, its 3D canvas copied in as a background picture, and the
 * clone drawn as an SVG image. A new picture is made only when the plan says the page moves (frameTimes).
 * Video: WebCodecs VideoEncoder (H.264) → Mediabunny MP4. Audio: OfflineAudioContext → AAC.
 *
 * Throw-away: not linked from the app, no upload. Query: ?course=<id>&video=<id>[&qp=22][&hw=no-preference][&auto=1]
 */
import { FPS, frameTimes, framePictures, subtitleLayout, SUB_COLOURS, type FileRef, type PlanSlide, type RenderPlan } from '../../shared/render.ts';
import { ALL_FORMATS, AudioBufferSource, BufferTarget, CanvasSink, EncodedPacket, EncodedVideoPacketSource, Input, Mp4OutputFormat, Output, UrlSource } from './vendor/mediabunny.min.mjs';

const qs = new URLSearchParams(location.search);
const COURSE = qs.get('course') ?? '4c1cde5967';
const VIDEO = qs.get('video') ?? 'VX';
const QP = Number(qs.get('qp') ?? 22);
const HW = (qs.get('hw') ?? 'no-preference') as HardwareAcceleration;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const $ = (id: string) => document.getElementById(id)!;
const logEl = $('log');
const log = (s: string) => { logEl.textContent += `${(performance.now() / 1000).toFixed(1).padStart(6)} s  ${s}\n`; logEl.scrollTop = 1e9; console.log('[spike]', s); };
const bar = $('bar').firstElementChild as HTMLElement;

const R: Record<string, any> = { ok: false, ua: navigator.userAgent, course: COURSE, video: VIDEO, qp: QP, hw: HW, ms: {}, counts: {}, perSlide: [] as unknown[], heapMaxMb: 0 };
(window as any).__spike = R;
const ms = (k: string, t0: number) => { R.ms[k] = (R.ms[k] ?? 0) + (performance.now() - t0); };
const heap = () => { const m = (performance as any).memory; if (m) R.heapMaxMb = Math.max(R.heapMaxMb, Math.round(m.usedJSHeapSize / 1048576)); };

/* ------------------------------ support checks ------------------------------ */

async function support() {
  const base = { codec: 'avc1.640028', width: 1920, height: 1080, framerate: FPS, latencyMode: 'quality' as const, avc: { format: 'avc' as const } };
  const tries: [string, VideoEncoderConfig][] = [
    ['quantizer', { ...base, bitrateMode: 'quantizer' as any, hardwareAcceleration: HW }],
    ['quantizer-sw', { ...base, bitrateMode: 'quantizer' as any, hardwareAcceleration: 'prefer-software' }],
    ['vbr', { ...base, bitrate: 2_500_000, bitrateMode: 'variable', hardwareAcceleration: HW }],
  ];
  const out: Record<string, boolean> = {};
  for (const [k, c] of tries) out[`video ${k}`] = !!(await VideoEncoder.isConfigSupported(c).catch(() => ({ supported: false }))).supported;
  out['audio aac'] = !!(await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 160_000 }).catch(() => ({ supported: false }))).supported;
  out['audio opus'] = !!(await AudioEncoder.isConfigSupported({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 160_000 }).catch(() => ({ supported: false }))).supported;
  out['vp9 alpha decode'] = !!(await VideoDecoder.isConfigSupported({ codec: 'vp09.00.10.08' }).catch(() => ({ supported: false }))).supported;
  // option A4 (HTML-in-canvas proposal): only usable if present without browser flags
  out['html-in-canvas (A4)'] = 'drawElementImage' in CanvasRenderingContext2D.prototype || 'drawElement' in CanvasRenderingContext2D.prototype || 'layoutSubtree' in HTMLCanvasElement.prototype;
  R.support = out;
  const pick = tries.find(([k]) => out[`video ${k}`]);
  if (!pick) throw new Error('This browser cannot encode H.264 video at 1920x1080.');
  R.encoder = pick[0];
  return pick[1];
}

/* ------------------------------ files ------------------------------ */

const dataUrls = new Map<string, Promise<string>>();
const dataUrl = (url: string) => {
  if (!dataUrls.has(url)) dataUrls.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.blob(); })
    .then((b) => new Promise<string>((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsDataURL(b); })));
  return dataUrls.get(url)!;
};

/* ------------------------------ designed pages → pictures ------------------------------ */

const stage = $('stage') as HTMLIFrameElement;
interface Page { w: any; d: Document; css: string[] }

async function loadPage(ref: FileRef): Promise<Page> {
  const t0 = performance.now();
  await new Promise<void>((ok) => { stage.onload = () => ok(); stage.src = ref.url; });
  const w = stage.contentWindow as any; const d = stage.contentDocument!;
  for (let i = 0; i < 300; i++) { if (typeof w.setTime === 'function' && d.fonts.status === 'loaded' && w.__ready === true) break; await sleep(25); }
  if (w.__ready !== true) throw new Error(`Slide page did not get ready: ${ref.name}`);
  // the page's styles with every url(...) (fonts) turned into data URLs: an SVG picture cannot load files
  const css: string[] = [];
  for (const st of d.querySelectorAll('style')) {
    let text = st.textContent ?? '';
    for (const m of [...text.matchAll(/url\('([^']+)'\)/g)]) {
      if (m[1].startsWith('data:') || m[1].startsWith('#')) continue;
      text = text.split(m[0]).join(`url('${await dataUrl(new URL(m[1], stage.src).href)}')`);
    }
    css.push(text);
  }
  for (const img of d.querySelectorAll('img')) if (img.src && !img.src.startsWith('data:')) img.setAttribute('data-inline', await dataUrl(img.src));
  ms('pageLoad', t0);
  return { w, d, css };
}

let svgCount = 0;
async function snapshot(p: Page, t: number): Promise<HTMLImageElement> {
  let t0 = performance.now();
  p.w.setTime(t);
  ms('setTime', t0); t0 = performance.now();
  const clone = p.d.documentElement.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('script').forEach((s) => s.remove());
  clone.querySelectorAll('style').forEach((s, i) => { s.textContent = p.css[i] ?? ''; });
  clone.querySelectorAll('img[data-inline]').forEach((im) => im.setAttribute('src', im.getAttribute('data-inline')!));
  // a 3D (WebGL) canvas: its current picture goes in as the canvas's background, so layout and CSS stay as they are
  const live = p.d.querySelectorAll('canvas'); const cl = clone.querySelectorAll('canvas');
  if (live.length) {
    const t1 = performance.now();
    live.forEach((c, i) => { (cl[i] as HTMLElement).style.backgroundImage = `url(${c.toDataURL('image/png')})`; (cl[i] as HTMLElement).style.backgroundSize = '100% 100%'; });
    ms('canvasCopy', t1);
  }
  const xhtml = new XMLSerializer().serializeToString(clone);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><foreignObject x="0" y="0" width="1920" height="1080">${xhtml}</foreignObject></svg>`;
  ms('serialize', t0); t0 = performance.now();
  // a data: URL, not a blob: URL: Chrome 158 taints the canvas for a blob: SVG that contains HTML
  const img = new Image(); img.decoding = 'sync'; img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  ms('svgDecode', t0);
  svgCount++;
  return img;
}

/* ------------------------------ presenter clips ------------------------------ */

class Loop {
  sink!: any; frames = 0; iter: AsyncGenerator<any> | null = null; cur = -2; last: CanvasImageSource | null = null;
  url: string;
  constructor(url: string) { this.url = url; }
  async open() {
    const input = new Input({ source: new UrlSource(this.url), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    this.sink = new CanvasSink(track, { alpha: true });
    this.frames = Math.round((await track.computeDuration()) * FPS);
    R.counts[`loopFrames ${this.url.split('/').pop()}`] = this.frames;
  }
  /** Frame i of the loop (sequential reads are cheap; a jump restarts decoding at that frame). */
  async frame(i: number): Promise<CanvasImageSource> {
    const t0 = performance.now();
    if (!this.iter || i !== this.cur + 1) { await this.iter?.return(undefined); this.iter = this.sink.canvases(Math.max(0, (i - 0.5) / FPS)); }
    for (;;) {
      const r = await this.iter!.next();
      if (r.done) { this.iter = this.sink.canvases(0); continue; }
      const k = Math.round(r.value.timestamp * FPS);
      if (k >= i) { this.cur = i; this.last = r.value.canvas; break; }
    }
    ms('presenterDecode', t0);
    return this.last!;
  }
}

/* ------------------------------ timing helpers (as ffmpeg and libass read them) ------------------------------ */

const between = (t: number, a: number, b: number) => t >= Number(a.toFixed(3)) && t <= Number(b.toFixed(3));
const assMs = (t: number) => { const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); const s = t % 60; return h * 3600000 + m * 60000 + Math.round(Number(s.toFixed(2)) * 1000); };
/** Segoe UI: ASS font size = ascent + descent (usWinAscent 2210 + usWinDescent 514, 2048 units per em). */
const SEGOE = { asc: 2210, desc: 514, upm: 2048 };

/* ------------------------------ main ------------------------------ */

async function run() {
  const T0 = performance.now();
  const cfg = await support();
  log(`support: ${JSON.stringify(R.support)} → encoder "${R.encoder}"`);
  if (!R.support['audio aac']) throw new Error('This browser cannot encode AAC audio (the spike has no fallback).');

  let t0 = performance.now();
  const plan: RenderPlan = await fetch(`/api/courses/${COURSE}/videos/${VIDEO}/render-plan`).then(async (r) => { if (!r.ok) throw new Error((await r.json()).error ?? r.status); return r.json(); });
  ms('plan', t0);
  R.planHash = plan.planHash; R.total = plan.total; R.frames = Math.round(plan.total * FPS);
  log(`plan ${plan.planHash.slice(0, 12)}: ${plan.slides.length} slides, ${plan.total.toFixed(2)} s, presenter ${plan.presenter ? plan.presenter.groups.length + ' group(s)' : 'none'}, ${plan.overlays.length} logo(s), subtitles ${plan.subtitles.burnIn ? 'burned in' : 'off'}`);

  // logos, presenter clips, subtitle font
  t0 = performance.now();
  const logos = await Promise.all(plan.overlays.map(async (o) => {
    const bmp = await createImageBitmap(await (await fetch(o.file.url)).blob());
    return { o, bmp, h: 2 * Math.round((o.w * bmp.height) / (bmp.width * 2)) };
  }));
  const loops = new Map<string, Loop>();
  for (const g of plan.presenter?.groups ?? []) {
    if (!g.alpha) throw new Error(`No keyed presenter clip for pose ${g.pose} (needs ${g.loop.name.replace('_loop.mp4', '_alpha.webm')}).`);
    const l = new Loop(g.alpha.url); await l.open(); loops.set(g.alpha.name, l);
  }
  await document.fonts.load('bold 24px "Segoe UI"');
  ms('prepare', t0);

  // audio: every slide's voice at its place, padded or cut to the slide, 48 kHz stereo
  t0 = performance.now();
  const actx = new OfflineAudioContext(2, Math.round(plan.total * 48000), 48000);
  for (const [i, a] of plan.audio.entries()) {
    const buf = await actx.decodeAudioData(await (await fetch(a.file.url)).arrayBuffer());
    const src = actx.createBufferSource(); src.buffer = buf; src.connect(actx.destination);
    src.start(plan.slides[i].start, 0, a.dur);
  }
  const narration = await actx.startRendering();
  ms('audioMix', t0);

  // output: H.264 from our own VideoEncoder (so we can ask for a constant quantizer), AAC from Mediabunny
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const vsrc = new EncodedVideoPacketSource('avc');
  output.addVideoTrack(vsrc, { frameRate: FPS });
  const asrc = new AudioBufferSource({ codec: 'aac', bitrate: 160_000 });
  output.addAudioTrack(asrc);
  await output.start();
  let chain: Promise<unknown> = Promise.resolve(); let encErr: unknown = null; let packets = 0;
  const enc = new VideoEncoder({ output: (chunk, meta) => { packets++; const p = EncodedPacket.fromEncodedChunk(chunk); chain = chain.then(() => vsrc.add(p, meta)); }, error: (e) => { encErr = e; } });
  enc.configure(cfg);
  const quant = R.encoder.startsWith('quantizer');
  t0 = performance.now(); await asrc.add(narration); ms('audioEncode', t0);

  const cv = $('preview') as HTMLCanvasElement;
  const ctx = cv.getContext('2d', { alpha: false })!;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const totalFrames = R.frames; let done = 0;

  for (const s of plan.slides) {
    const st0 = performance.now(); const svg0 = svgCount;
    let page: Page | null = null; let times: number[] = []; let pics: number[] = []; let picture: CanvasImageSource | null = null; let shown = -1;
    if (s.kind === 'html') { page = await loadPage(s.page!); times = frameTimes(s.reveals, s.continuous, s.dur); pics = framePictures(times, s.dur, s.frames); }
    else picture = await createImageBitmap(await (await fetch(s.image!.url)).blob());
    const g0 = Math.round(s.start * FPS);
    for (let k = 0; k < s.frames; k++) {
      if (encErr) throw encErr;
      const gf = g0 + k; const t = gf / FPS;
      // 1. the slide
      let t1 = performance.now();
      if (page) { if (pics[k] !== shown) { picture = await snapshot(page, times[pics[k]]); shown = pics[k]; } ctx.drawImage(picture!, 0, 0, 1920, 1080); }
      else { ctx.fillStyle = `#${s.bg}`; ctx.fillRect(0, 0, 1920, 1080); ctx.drawImage(picture!, s.box!.x, s.box!.y, s.box!.w, s.box!.h); }
      ms('drawSlide', t1);
      // 2. presenter (frame index = output frame mod loop length, like ffmpeg's -stream_loop)
      for (const g of plan.presenter?.groups ?? []) for (const sp of g.spans) {
        if (!between(t, sp.start, sp.start + sp.dur - 0.001)) continue;
        const l = loops.get(g.alpha!.name)!; const img = await l.frame(gf % l.frames);
        if (g.frame === 'bust') ctx.drawImage(img, 90, 30, 540, 540, sp.x, sp.y, g.w, g.h); else ctx.drawImage(img, sp.x, sp.y, g.w, g.h);
      }
      // 3. logos
      for (const { o, bmp, h } of logos) {
        if (o.hide.some(([a, b]) => between(t, a, b))) continue;
        ctx.globalAlpha = Math.max(0, Math.min(1, Number(o.opacity.toFixed(2)))); ctx.drawImage(bmp, Math.round(o.x), Math.round(o.y), o.w, h); ctx.globalAlpha = 1;
      }
      // 4. subtitles (libass: shown while start <= t < end, centiseconds)
      if (plan.subtitles.burnIn) {
        const tm = gf * 40;
        const c = plan.cues.find((x) => assMs(x.a) <= tm && tm < assMs(x.b));
        if (c) drawSub(ctx, c.text, plan);
      }
      // encode
      t1 = performance.now();
      const vf = new VideoFrame(cv, { timestamp: gf * 40_000, duration: 40_000 });
      enc.encode(vf, { keyFrame: gf % 50 === 0, ...(quant ? { avc: { quantizer: QP } } : {}) } as VideoEncoderEncodeOptions);
      vf.close();
      while (enc.encodeQueueSize > 6) await new Promise((r) => enc.addEventListener('dequeue', r, { once: true }));
      ms('encode', t1);
      done++;
      if (done % 25 === 0) { bar.style.width = `${(100 * done) / totalFrames}%`; heap(); await sleep(0); }
    }
    const sec = (performance.now() - st0) / 1000;
    R.perSlide.push({ n: s.n, kind: s.kind, continuous: s.continuous, frames: s.frames, dur: s.dur, pictures: svgCount - svg0, sec: Math.round(sec * 10) / 10, secPerSec: Math.round((sec / s.dur) * 100) / 100 });
    log(`slide ${s.n} (${s.kind}${s.continuous ? ', moves all the time' : ''}): ${s.frames} frames, ${svgCount - svg0} pictures, ${sec.toFixed(1)} s (${(sec / s.dur).toFixed(2)} s per video second)`);
  }
  t0 = performance.now();
  await enc.flush(); await chain; enc.close();
  await output.finalize();
  ms('finalize', t0);
  const buf = target.buffer!;
  R.bytes = buf.byteLength; R.packets = packets; R.counts.svgPictures = svgCount;
  R.sec = Math.round((performance.now() - T0) / 100) / 10;
  R.secPerVideoSec = Math.round((R.sec / plan.total) * 100) / 100;
  for (const k of Object.keys(R.ms)) R.ms[k] = Math.round(R.ms[k]);
  heap();
  const blob = new Blob([buf], { type: 'video/mp4' });
  const a = $('dl') as HTMLAnchorElement;
  const brand = /Edg\//.test(navigator.userAgent) ? 'edge' : 'chrome';
  a.href = URL.createObjectURL(blob); a.download = `${VIDEO}_browser_${brand}_qp${QP}.mp4`; a.hidden = false;
  R.file = a.download; R.ok = true;
  log(`done in ${R.sec} s (${R.secPerVideoSec} s per video second), ${(R.bytes / 1048576).toFixed(1)} MB, JS heap max ${R.heapMaxMb} MB`);
  log(`time by part (ms): ${JSON.stringify(R.ms)}`);
  if (qs.get('auto')) a.click();
}

function drawSub(ctx: CanvasRenderingContext2D, text: string, plan: RenderPlan) {
  const st = plan.subtitles; const L = subtitleLayout(text, st); const S = L.size;
  if (L.panel) { ctx.fillStyle = SUB_COLOURS.panel[st.box as 'dark' | 'light']; ctx.fillRect(L.panel.x, L.panel.y, L.panel.w, L.panel.h); }
  const em = (S * SEGOE.upm) / (SEGOE.asc + SEGOE.desc);
  ctx.font = `bold ${em}px "Segoe UI"`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const top = L.y - (L.lines.length * S) / 2;
  L.lines.forEach((line, i) => {
    const y = top + i * S + (S * SEGOE.asc) / (SEGOE.asc + SEGOE.desc);
    if (st.box === 'none') { ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.strokeText(line, 961, y + 1); ctx.strokeStyle = '#000'; ctx.strokeText(line, 960, y); }
    ctx.fillStyle = SUB_COLOURS.text[st.box]; ctx.fillText(line, 960, y);
  });
}

$('go').addEventListener('click', () => {
  ($('go') as HTMLButtonElement).disabled = true;
  run().catch((e) => { R.error = String((e as Error)?.stack ?? e); log(`FAILED: ${R.error}`); }).finally(() => { (window as any).__spikeDone = true; });
});
if (qs.get('auto')) $('go').click();
export type { PlanSlide };
