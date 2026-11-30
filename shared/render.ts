/**
 * The render plan: everything needed to draw and join one lecture video, as plain data.
 *
 * The server makes the plan after the paid steps (voice, pictures, subtitles) are done. Whoever makes the video
 * (the server with ffmpeg, a helper program on a laptop, or the lecturer's browser) follows the same plan, so the
 * timing, layout, presenter position, subtitles and outro come out the same. The pure helpers here are used by all
 * of them; nothing in this file touches files, ffmpeg or a browser API.
 */
import type { PresenterId, SubtitleStyle } from './course.ts';
import { SUB_SIZE, type Box } from './video.ts';

export const RENDER_PLAN_VERSION = 1 as const;
export const FPS = 25;

/** A file the plan needs. It is served only through the plan (`url` behind the site's access check). */
export interface FileRef {
  /** Path relative to the course's files folder ("videos/V1A/voice_01.mp3") or, for shared files, "library/…". */
  name: string;
  url: string;
  bytes: number;
  sha256: string;
}

export interface PlanSlide {
  n: number;
  /** Seconds from the start of the video; frames = whole frames at 25 fps; dur = frames / 25. */
  start: number; frames: number; dur: number;
  kind: 'html' | 'image';
  /** Designed page (kind html). */
  page?: FileRef;
  /** When the parts of the page appear (seconds, rounded to 0.01) and whether something moves all the time (3D). */
  reveals: number[]; continuous: boolean;
  /** AI picture (kind image): placed in `box` on the picture's own edge colour `bg` (RRGGBB). */
  image?: FileRef; bg?: string; box?: Box;
  /** A title slide (logos may hide on it). */
  title: boolean;
}

export interface PresenterSpan { start: number; dur: number; side: 'left' | 'right'; x: number; y: number }
export interface PresenterGroup {
  pose: string; frame: 'waist' | 'bust';
  /** Green-screen loop 720x768 @ 25 fps (the server keys it with `key`). */
  loop: FileRef;
  /** Optional: the same loop already keyed (VP9 with transparency), for makers that cannot run the ffmpeg key. */
  alpha?: FileRef;
  /** ffmpeg framing filter (scale or crop+scale) and the box it fills. */
  filter: string; w: number; h: number;
  spans: PresenterSpan[];
}

export interface PlanOverlay {
  /** Index in the video style's logo list (kept so the server's filter labels stay the same). */
  i: number;
  file: FileRef; x: number; y: number;
  /** Width in pixels (even); height follows the picture. */
  w: number;
  opacity: number;
  /** Time windows (seconds) when the logo is hidden: the title slides when "hide on title" is on. */
  hide: [number, number][];
}

export interface Cue { a: number; b: number; text: string }

export interface RenderPlan {
  version: typeof RENDER_PLAN_VERSION;
  /** sha256 of everything below, which includes the hash of every input file. */
  planHash: string;
  course: string; video: string;
  fps: typeof FPS; size: { w: 1920; h: 1080 };
  slides: PlanSlide[];
  /** One voice clip per slide, in order; padded with silence or cut to `dur`. */
  audio: { file: FileRef; dur: number }[];
  cues: Cue[];
  subtitles: SubtitleStyle;
  /** The burned-in subtitles as an ASS script (used only when subtitles.burnIn). */
  ass: string;
  presenter: null | { id: PresenterId; key: string; groups: PresenterGroup[] };
  overlays: PlanOverlay[];
  outro: null | { file: FileRef; dur: number };
  /** Files the designed pages load by relative link (fonts, 3D engine, figures). */
  pageAssets: FileRef[];
  encode: { crf: 19; preset: 'medium'; audioKbps: 160; audioHz: 48000 };
  /** Seconds before the outro. */
  total: number;
}

/* --------------------------------- timeline --------------------------------- */

/** Every slide lasts its speech plus a pause, in whole frames (same arithmetic as the server always used). */
export function timeline(durs: number[]) {
  let t = 0;
  return durs.map((d) => { const frames = Math.round(d * FPS); const seg = { start: t, frames, dur: frames / FPS }; t += seg.dur; return seg; });
}

/** Unique reveal times of a designed page from its markup (`data-at="…"`), as the capture reads them from the live page. */
export function pageReveals(html: string): number[] {
  const out = new Set<number>();
  for (const m of html.matchAll(/\sdata-at="([^"]*)"/g)) { const x = Math.round(Number(m[1]) * 100) / 100; if (Number.isFinite(x)) out.add(x); }
  return [...out].sort((a, b) => a - b);
}
/**
 * Does the page move all the time (a 3D world, a scene, or cards that turn in 3D)? Then every frame is drawn.
 * Same rule as the live check (window.__world is a function): a page script that defines window.__world, or the
 * shared page runtime's stand-in for tilting cards. The runtime's own conditional line is not counted.
 */
const RUNTIME_WORLD = 'if(tilts.length&&!window.__world)window.__world=function(){};';
export const pageContinuous = (html: string) => /window\.__world\s*=/.test(html.split(RUNTIME_WORLD).join('')) || /class="[^"]*\btilt3d\b/.test(html);

/**
 * When to photograph a designed slide: every frame while something moves (1.25 s after each reveal, or the whole
 * slide when it moves all the time), one held picture in between.
 */
export function frameTimes(reveals: number[], continuous: boolean, dur: number): number[] {
  const step = 1 / FPS; const times: number[] = [];
  let t = 0;
  for (const at of [...reveals.filter((x) => x < dur), dur]) {
    if (at > t) { times.push(t); t = at; }                                   // hold until the next change
    const end = continuous ? dur : Math.min(dur, at + 1.25);
    for (; t < end - 1e-6; t += step) times.push(Math.round(t * 1000) / 1000); // animate
  }
  if (!times.length || times[times.length - 1] < dur - 1e-6) times.push(Math.min(t, dur - step));
  return times;
}
/** How long each photographed picture is shown (seconds, as written in the ffmpeg list). */
export const frameHolds = (times: number[], dur: number) => times.map((x, i) => Math.max(1 / FPS, (i + 1 < times.length ? times[i + 1] : dur) - x).toFixed(3));
/**
 * Which picture is on screen in each output frame of a slide, the way ffmpeg's concat list + fps=25 places them:
 * picture i starts at the sum of the earlier (rounded) holds and covers the frames from round(start * 25).
 * The last picture is held to the end of the slide.
 */
export function framePictures(times: number[], dur: number, frames: number): number[] {
  const holds = frameHolds(times, dur).map(Number);
  const first: number[] = []; let s = 0;
  for (const h of holds) { first.push(Math.round(s * FPS)); s += h; }
  const out: number[] = []; let i = 0;
  for (let k = 0; k < frames; k++) { while (i + 1 < first.length && first[i + 1] <= k) i++; out.push(i); }
  return out;
}

/* --------------------------------- subtitles --------------------------------- */

/** Split a slide's subtitle into cues of at most 84 characters, by sentence, timed by their share of the characters. */
export function cues(text: string, start: number, dur: number): Cue[] {
  const parts = (text.match(/[^.!?]+[.!?]*/g) ?? [text]).flatMap((p) => {
    const out: string[] = []; let cur = '';
    for (const w of p.trim().split(/\s+/)) { if ((cur + ' ' + w).trim().length > 84) { out.push(cur.trim()); cur = w; } else cur += ` ${w}`; }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }).filter(Boolean);
  const total = parts.reduce((s, p) => s + p.length, 0) || 1;
  let t = start;
  return parts.map((p) => { const d = (p.length / total) * dur; const c = { a: t, b: t + d, text: p }; t += d; return c; });
}
/** Two balanced lines for long cues. */
export function wrap2(text: string, max = 46) {
  if (text.length <= max) return [text];
  const mid = text.length / 2; let best = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [text] : [text.slice(0, best), text.slice(best + 1)];
}

/** Where one cue is drawn: its lines centred at (960, y) and, for the boxed styles, one panel behind all lines. */
export function subtitleLayout(text: string, st: SubtitleStyle) {
  const size = SUB_SIZE[st.size];
  const lines = wrap2(text.replace(/[{}]/g, ''));
  const y = lines.length > 1 ? (st.y >= 540 ? st.y - Math.round(size * 0.62) : st.y + Math.round(size * 0.62)) : st.y;
  let panel: Box | null = null;
  if (st.box !== 'none') {
    const w = Math.round(Math.min(1760, Math.max(...lines.map((x) => x.length)) * size * 0.5 + 60));
    const h = Math.round(lines.length * size * 1.28 + 22);
    panel = { x: 960 - Math.round(w / 2), y: y - Math.round(h / 2), w, h };
  }
  return { size, lines, y, panel };
}
/** Colours of the subtitle styles (CSS), matching the ASS script. */
export const SUB_COLOURS = {
  text: { dark: '#FFFFFF', light: '#122359', none: '#FFFFFF' },
  panel: { dark: 'rgba(0,0,0,0.698)', light: 'rgba(255,255,255,0.898)' },
} as const;

const ts = (t: number, sep: '.' | ',') => {
  const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); const s = t % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0').replace('.', sep)}`;
};
const assTs = (t: number) => { const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); const s = t % 60; return `${h}:${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`; };

export const vttText = (all: Cue[]) => `WEBVTT\n\n${all.map((c, i) => `${i + 1}\n${ts(c.a, '.')} --> ${ts(c.b, '.')}\n${c.text}`).join('\n\n')}\n`;
export const srtText = (all: Cue[]) => `${all.map((c, i) => `${i + 1}\n${ts(c.a, ',')} --> ${ts(c.b, ',')}\n${c.text}`).join('\n\n')}\n`;

/**
 * Subtitles as ASS: text centred at (960, y). For the boxed styles one translucent vector panel
 * is drawn behind all lines of a cue (Module 10 combiner style), instead of one box per line.
 */
export function assText(all: Cue[], st: SubtitleStyle) {
  const size = SUB_SIZE[st.size];
  const text = st.box === 'light' ? '&H00592312' : '&H00FFFFFF';
  const style = st.box === 'none' ? `${text},&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,3,1` : `${text},&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0`;
  const panel = st.box === 'dark' ? '\\1c&H000000&\\1a&H4D&' : '\\1c&HFFFFFF&\\1a&H1A&';
  const lines = all.flatMap((c) => {
    const L = subtitleLayout(c.text, st);
    const out: string[] = [];
    if (L.panel) out.push(`Dialogue: 0,${assTs(c.a)},${assTs(c.b)},Sub,,0,0,0,,{\\an7\\pos(${L.panel.x},${L.panel.y})\\p1\\bord0\\shad0${panel}}m 0 0 l ${L.panel.w} 0 ${L.panel.w} ${L.panel.h} 0 ${L.panel.h}{\\p0}`);
    out.push(`Dialogue: 1,${assTs(c.a)},${assTs(c.b)},Sub,,0,0,0,,{\\an5\\pos(960,${L.y})}${L.lines.join('\\N')}`);
    return out;
  });
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Sub,Segoe UI,${size},${style},5,60,60,0,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${lines.join('\n')}\n`;
}

/* ------------------------------ final pass (ffmpeg) ------------------------------ */

/**
 * The ffmpeg inputs and filter graph of the final pass (presenter loops, logos, subtitles, outro), from the plan.
 * `path` turns a file reference into a local path. Pure, so the server and a helper program write the same graph.
 */
export function finalPass(plan: RenderPlan, path: (f: FileRef) => string, opts: { windowsFonts: boolean }) {
  const inputs: string[] = ['-i', 'base.mp4', '-i', 'narration.wav'];
  const fl: string[] = []; let prev = '0:v'; let idx = 2;
  if (plan.presenter) {
    let g = 0;
    for (const grp of plan.presenter.groups) {
      inputs.push('-stream_loop', '-1', '-i', path(grp.loop));
      fl.push(`[${idx}:v]${keyFilterOf(plan.presenter.key)},${grp.filter},format=yuva420p,split=${grp.spans.length}${grp.spans.map((_, i) => `[p${g}_${i}]`).join('')}`);
      grp.spans.forEach((sp, i) => {
        fl.push(`[${prev}][p${g}_${i}]overlay=x=${sp.x}:y=${sp.y}:shortest=1:enable='between(t,${sp.start.toFixed(3)},${(sp.start + sp.dur - 0.001).toFixed(3)})'[o${g}_${i}]`);
        prev = `o${g}_${i}`;
      });
      idx += 1; g += 1;
    }
  }
  for (const o of plan.overlays) {
    inputs.push('-loop', '1', '-i', path(o.file));
    const en = o.hide.length ? `:enable='not(${o.hide.map(([a, b]) => `between(t,${a.toFixed(3)},${b.toFixed(3)})`).join('+')})'` : '';
    fl.push(`[${idx}:v]scale=${o.w}:-2:flags=lanczos,format=rgba,colorchannelmixer=aa=${Math.max(0, Math.min(1, o.opacity)).toFixed(2)}[lg${o.i}]`);
    fl.push(`[${prev}][lg${o.i}]overlay=x=${Math.round(o.x)}:y=${Math.round(o.y)}:shortest=1${en}[ol${o.i}]`);
    prev = `ol${o.i}`; idx += 1;
  }
  const fontsDir = opts.windowsFonts ? ":fontsdir='C\\:/Windows/Fonts'" : '';
  fl.push(`[${prev}]trim=0:${plan.total.toFixed(3)},setpts=PTS-STARTPTS${plan.subtitles.burnIn ? `,ass=subs.ass${fontsDir}` : ''},format=yuv420p,setsar=1[lv]`);
  fl.push(`[1:a]aresample=48000,pan=stereo|c0=c0|c1=c0,atrim=0:${plan.total.toFixed(3)},asetpts=PTS-STARTPTS[la]`);
  if (plan.outro) {
    inputs.push('-i', path(plan.outro.file), '-f', 'lavfi', '-t', plan.outro.dur.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo');
    fl.push(`[${idx}:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0xF8F9FA,fps=${FPS},format=yuv420p,setsar=1[ov]`);
    fl.push(`[${idx + 1}:a]asetpts=PTS-STARTPTS[oa]`);
    fl.push('[lv][la][ov][oa]concat=n=2:v=1:a=1[v][a]');
  } else fl.push('[lv]null[v];[la]anull[a]');
  const e = plan.encode;
  const out = ['-filter_complex_script', 'filter.txt', '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', e.preset, '-crf', String(e.crf), '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', `${e.audioKbps}k`, '-ar', String(e.audioHz), '-movflags', '+faststart'];
  return { inputs, filter: fl.join(';\n'), out };
}

/**
 * Chroma key tuned on the presenter loops: Module 10's colorkey (0.25) was made for upscaled lip-sync clips and eats
 * into Prof. Arman's shiny blue suit; chromakey with a tight radius keeps the suit and gives smoother hair edges.
 */
export const keyFilterOf = (key: string) => `chromakey=${key}:0.11:0.05,despill=type=green:mix=0.25`;

/** Narration filter: each slide's voice padded or cut to its slide length, joined (44.1 kHz mono). */
export const narrationFilter = (durs: number[]) => `${durs.map((dur, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=mono,apad,atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`).join(';')};${durs.map((_, i) => `[a${i}]`).join('')}concat=n=${durs.length}:v=0:a=1[a]`;

/** Canonical JSON (sorted keys) used for the plan hash, so the same plan always gives the same hash. */
export function canonical(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonical).join(',')}]`;
  if (x && typeof x === 'object') return `{${Object.keys(x as object).sort().filter((k) => (x as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical((x as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(x);
}
