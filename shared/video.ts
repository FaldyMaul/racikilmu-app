/**
 * Video geometry shared by the editor preview and the final render, so what the lecturer
 * sees on the canvas is what ffmpeg draws (frame: 1920x1080).
 * Benchmark: Module 10/11 master combiner (avatar 750x800 at x=1260 / -60, y=280). Its 780 px close-up was too soft,
 * so the close-up here is 640 px, standing on the bottom edge and fully inside the frame.
 */
import type { Slide, SlideItem, SlideLayout, SubtitleStyle, VideoStyle } from './course.ts';

export const W = 1920;
export const H = 1080;
export const WPM = 101;               // length estimate only: measured on a clip of Prof. Arman's voice at speed 0.92 (8 December 2026, one slide of 60 words: 35.5 s). The same slide at the older setting spoke 119; Modules 10/11 spoke 115-117 at speed 1.0
export const LEAD = 0.5;              // the slide is on screen this long before the voice starts (seconds)
export const PAD = 0.9;               // and stays this long after it ends, so the last subtitle can be read

export const AVATAR_BOX = {
  waist: { w: 750, h: 800, right: { x: 1260, y: 280 }, left: { x: -60, y: 280 } },
  bust: { w: 640, h: 640, right: { x: 1280, y: 440 }, left: { x: 0, y: 440 } },
} as const;
/** Bust framing = this square of the 720x768 waist-up loop, scaled to the close-up box. */
export const BUST_CROP = { x: 90, y: 30, size: 540, src: { w: 720, h: 768 } } as const;

/** Where a one-hand gesture reaches in the filmed loop, as the viewer sees it. */
const HAND_SIDE: Record<string, 'left' | 'right'> = { 'arman/point_up': 'left', 'arman/explain_one': 'right' };
/** Mirror the presenter when the hand would reach to the edge of the screen instead of to the slide. */
export const mirrorPresenter = (presenter: string, pose: string, side: 'left' | 'right' | 'none') => side !== 'none' && HAND_SIDE[`${presenter}/${pose}`] === side;

export const SUB_SIZE = { s: 28, m: 34, l: 42 } as const;
/**
 * Bottom: the box ends about 25 px above the edge, lower than Modules 10 and 11 had it (y 1025), on the user's request of
 * 8 December 2026. It was 930 so that a video player's control bar would not cover it (brief 03 §3.2); while the bar is
 * showing, it now can.
 */
export const SUB_PRESETS = { bottom: 1020, top: 85 } as const;
/** Bottom places of earlier versions: a course that saved one of them follows the current bottom place. */
export const OLD_SUB_BOTTOMS: readonly number[] = [930, 990, 995];
/**
 * A style as it is used: a subtitle place left at an earlier default reads as today's bottom place, and the first default
 * (medium at y 995) also as today's size. Read this way, not written back, so opening a course never changes it
 * (recommendation of 8 December 2026). A place or size the lecturer chose stays.
 */
export function currentStyle(st: VideoStyle): VideoStyle {
  const sub = st.subtitles;
  if (!sub || !OLD_SUB_BOTTOMS.includes(sub.y)) return st;
  return { ...st, subtitles: { ...sub, y: SUB_PRESETS.bottom, size: sub.y === 995 && sub.size === 'm' ? 'l' : sub.size } };
}

export interface Box { x: number; y: number; w: number; h: number }
/** Where slide content may go: away from the presenter and the subtitle band. */
export function contentBox(side: 'left' | 'right' | 'none', subs: SubtitleStyle): Box {
  const x = side === 'right' ? 70 : side === 'left' ? 700 : 130;
  const w = side === 'none' ? 1660 : 1150;
  let top = 60; let bottom = 1030;
  const room = Math.max(70, SUB_SIZE[subs.size] * 2); // half of a two-line subtitle box
  if (subs.burnIn) { if (subs.y >= 540) bottom = Math.min(bottom, subs.y - room); else top = Math.max(top, subs.y + room); }
  return { x, y: top, w, h: bottom - top };
}
/** Where an AI picture sits inside the content box (16:9, centred). */
export function pictureBox(side: 'left' | 'right' | 'none', subs: SubtitleStyle): Box {
  const box = contentBox(side, subs);
  const k = Math.min(box.w / W, box.h / H, 1);
  const w = Math.round((W * k) / 2) * 2; const h = Math.round((H * k) / 2) * 2;
  return { x: Math.round(box.x + (box.w - w) / 2), y: Math.round(box.y + (box.h - h) / 2), w, h };
}

const wordsOf = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
export const estSec = (s: Slide) => Math.max(3, wordsOf(s.narration) / (WPM / 60));
/** Seconds a slide is on screen: a short lead-in, its recorded speech (or an estimate), then a pause. */
export const slideDur = (s: Slide) => Math.max(3, LEAD + (s.audioSec || estSec(s)) + PAD);

/** The partner logos' left edge (bottom right), with a little air. */
const LOGO_EDGE = 1434;
/** What the studio says about the presenter, by whether lip-sync will run. */
export const presenterNote = (lipSync: boolean) => (lipSync
  ? 'The presenter is a short repeating clip. When the video is put together, the lips follow the voice (paid lip-sync, one clip for each slide with the presenter).'
  : 'The presenter is a short repeating clip; the mouth does not move with the voice.');
/**
 * Minutes to wait for the lip-sync clips. One real clip of 32 seconds took 7 (8 December 2026). The app sends two at a
 * time (server/video.ts makeLipSync); whether fal runs the two together was not measured, so the wait is a range from
 * "two at once" to "one after another".
 */
export const lipSyncWait = (clips: number) => ({ min: Math.ceil(clips / 2) * 6, max: clips * 6 });
/** The longest of that wait (what the time estimate adds). */
export const lipSyncWaitMin = (clips: number) => lipSyncWait(clips).max;
/** "18–36 minutes", or "about 6 minutes" for a single clip. */
export const lipSyncWaitText = (clips: number) => { const w = lipSyncWait(clips); return w.min === w.max ? `about ${w.max} minutes` : `${w.min}–${w.max} minutes`; };
/**
 * The warning shown before a video with paid lip-sync is made (the user, 8 December 2026: lip-sync stays on, with a
 * warning). Null when no paid clip will be made.
 */
export function lipSyncWarning(clips: number, seconds: number, o: { test?: boolean; switchHere?: boolean } = {}): string | null {
  if (!clips || o.test) return null;
  return `Paid lip-sync is on. Making this video sends ${clips} presenter clip${clips > 1 ? 's' : ''} to fal so the lips follow the voice: about $${lipSyncUsd(clips, seconds).toFixed(2)} at fal's list price, and ${lipSyncWaitText(clips)} of waiting. If this video does not need moving lips, switch off “Lips follow the voice” ${o.switchHere ? 'here' : 'under Look → Presenter'}.`;
}
/** Segoe UI's em as a share of its line height: libass sizes a font by the line height, CSS by the em. */
const EM = 2048 / 2724;
/** CSS that draws a subtitle at the size the video does (the canvas is the 1920 × 1080 frame). */
export const subtitlePreview = (size: number) => ({ fontSize: Math.round(size * EM * 10) / 10, lineHeight: `${size}px`, padding: Math.round(size * 0.36) });
/** A long line at the very bottom (`chars` of it, in `size` px) moves its centre left as far as it needs to miss the logos. */
export const clearOfLogos = (cx: number, y: number, chars: number, size: number) => {
  const half = Math.ceil((chars * size * 0.44) / 2 + size * 0.36); // Segoe UI bold in libass: about 0.43 of the size a character
  return chars && y >= 960 ? Math.min(cx, LOGO_EDGE - half) : cx;
};
/** Where a subtitle box is centred (1920 px frame): moved away from the presenter when both are in the lower half. */
export const subtitleCentre = (side: 'left' | 'right' | 'none', y: number, chars = 0, size: number = SUB_SIZE.l) =>
  clearOfLogos(y < 540 || side === 'none' ? 960 : side === 'right' ? 900 : 1020, y, chars, size);

/** Sensible layout when nobody has chosen one. */
export function defaultLayout(s: Slide): SlideLayout {
  if (s.kind === 'title') return 'title';
  if (s.kind === 'summary') return 'summary';
  if (s.stat?.value) return 'stat';
  const n = s.items?.length ?? s.bullets.length;
  if (s.kind === 'case' && n >= 3) return 'steps';
  return n >= 2 ? 'cards' : 'bullets';
}
export function itemsOf(s: Slide): SlideItem[] {
  if (s.items?.length) return s.items;
  return s.bullets.map((b, i) => ({ icon: ['lightbulb', 'target', 'chart-line', 'circle-check'][i % 4], title: b, text: '' }));
}

/** Built-in voices of the two presenters (MiniMax cloned voices). */
export const PRESET_VOICES = {
  arman: { kind: 'preset', id: 'Voiceb2cbdef81790612411', label: 'Prof. Arman voice' },
  hermawan: { kind: 'preset', id: 'Voice121a46c21790779388', label: 'Hermawan Kartajaya voice' },
} as const;

/** The setup the app recommends first (the Module 10/11 house style). */
export function recommendedStyle(): VideoStyle {
  return {
    mode: 'html', presenter: 'arman',
    voice: { ...PRESET_VOICES.arman },
    subtitles: { burnIn: true, y: SUB_PRESETS.bottom, size: 'l', box: 'dark' },
    overlays: [{ id: 'logo1', assetId: 'brand_strip', x: 1442, y: 1007, w: 478, opacity: 1, hideOnTitle: false }], // flush bottom right, as in Module 11
    outro: true, setupDone: false,
  };
}

/** When the parts of a designed slide appear (seconds): spread over the first 80 % of the speech (same as the render). */
export function revealTimes(count: number, dur: number, from = 1.0) {
  if (!count) return [];
  const start = Math.min(from, dur * 0.12); const span = Math.max(0.6, dur * 0.8 - start);
  return Array.from({ length: count }, (_, i) => Math.round((start + (span * i) / count) * 100) / 100);
}

const STOP = new Set(['about', 'after', 'again', 'also', 'because', 'before', 'being', 'between', 'could', 'every', 'first', 'from', 'have', 'here', 'into', 'just', 'look', 'more', 'most', 'much', 'only', 'other', 'over', 'same', 'some', 'than', 'that', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'under', 'very', 'what', 'when', 'where', 'which', 'while', 'with', 'would', 'your']);
const stem = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
/**
 * When each part appears: at the moment the narration first mentions it (Hyperframes keys beats to the
 * caption cue), slightly before the word, in reading order, at least 0.7 s apart. Parts the narration
 * never names are placed between their neighbours. Falls back to even spacing when the narration names
 * fewer than half of the parts. Speech is assumed to run at an even pace over the slide minus the pause.
 */
export function cueTimes(labels: string[], narration: string, dur: number): number[] {
  const even = revealTimes(labels.length, dur);
  if (labels.length < 2 || !narration.trim()) return even;
  const tokens = narration.split(/\s+/).map(stem);
  const speak = Math.max(1, dur - LEAD - PAD);
  let from = 0;
  const found = labels.map((l) => {
    const keys = l.split(/\s+/).map(stem).filter((k) => k.length >= 4 && !STOP.has(k));
    if (!keys.length) return NaN;
    for (let i = from; i < tokens.length; i++) {
      if (keys.some((k) => tokens[i].startsWith(k.slice(0, Math.min(k.length, 5))))) { from = i + 1; return LEAD + (i / tokens.length) * speak - 0.3; }
    }
    return NaN;
  });
  if (found.filter((x) => Number.isFinite(x)).length < Math.ceil(labels.length / 2)) return even;
  const lo = Math.min(1.0, dur * 0.12); const hi = dur * 0.85;
  const out = found.map((x, i) => (Number.isFinite(x) ? x : even[i]));
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.max(lo, Math.min(hi, out[i]));
    if (i && out[i] < out[i - 1] + 0.7) out[i] = out[i - 1] + 0.7;
  }
  // if pushing apart ran past the end, squeeze back evenly
  if (out[out.length - 1] > hi) return even;
  return out.map((x) => Math.round(x * 100) / 100);
}

/**
 * When each part appears, from the real sentence times (brief 03 §3.4): the part shows 0.2 s after the sentence that
 * names it starts. Parts no sentence names sit between their neighbours. Without sentence times the old method
 * (`cueTimes`, an even speaking pace) is used.
 */
export function cueTimesBySentence(labels: string[], lines: { en: string }[] | undefined, times: { a: number; b: number }[] | undefined, dur: number, narration = ''): number[] {
  if (!lines?.length || times?.length !== lines.length || labels.length < 2) return cueTimes(labels, narration || (lines ?? []).map((l) => l.en).join(' '), dur);
  const toks = lines.map((l) => l.en.split(/\s+/).map(stem));
  let from = 0;
  const found = labels.map((l) => {
    const keys = l.split(/\s+/).map(stem).filter((k) => k.length >= 4 && !STOP.has(k));
    if (!keys.length) return NaN;
    for (let i = from; i < lines.length; i++) if (toks[i].some((t) => keys.some((k) => t.startsWith(k.slice(0, Math.min(k.length, 5)))))) { from = i; return LEAD + times[i].a + 0.2; }
    return NaN;
  });
  if (found.filter((x) => Number.isFinite(x)).length < Math.ceil(labels.length / 2)) return cueTimes(labels, narration || lines.map((l) => l.en).join(' '), dur);
  const even = revealTimes(labels.length, dur); const hi = dur * 0.9;
  const out = found.map((x, i) => (Number.isFinite(x) ? x : even[i]));
  for (let i = 0; i < out.length; i++) { out[i] = Math.max(0.5, Math.min(hi, out[i])); if (i && out[i] <= out[i - 1]) out[i] = out[i - 1] + 0.3; }
  return out.map((x) => Math.round(x * 100) / 100);
}

/**
 * Calm movement (brief 03 §3.5 item 3): the one-hand loop by default; another pose only when neither of the last two
 * presenter slides had one. Answers "more gestures" (PT-0184) and "too much movement" (PT-0583) together.
 */
export function calmPoses(wanted: string[], calm: string): string[] {
  const out: string[] = [];
  for (const w of wanted) { const recent = out.slice(-2); out.push(w !== calm && recent.some((p) => p !== calm) ? calm : w); }
  return out;
}
/** `presenter_track`: slides where the plan puts the presenter on screen but there is no side or no known pose to draw (PT-0040). */
export function presenterGaps(slides: Slide[], poseIds: string[], presenter: string): { n: number; why: string }[] {
  if (presenter === 'none') return [];
  const out: { n: number; why: string }[] = [];
  for (const s of slides) {
    if (s.avatar?.side === 'none') continue;
    if (!s.avatar) out.push({ n: s.n, why: 'no presenter plan' });
    else if (!poseIds.includes(s.avatar.pose)) out.push({ n: s.n, why: `unknown pose “${s.avatar.pose}”` });
  }
  return out;
}

/* -------------------------------- lip-sync -------------------------------- */

/** The lip-sync engine the server offers: LatentSync, on unless LIPSYNC_ENGINE in .env says otherwise ("none"). */
export type LipSyncEngine = 'latentsync' | 'none';
export const asLipSyncEngine = (v: unknown): LipSyncEngine => (['', 'latentsync'].includes(String(v ?? '').trim().toLowerCase()) ? 'latentsync' : 'none');
/** fal's list price for LatentSync (https://fal.ai/models/fal-ai/latentsync/llms.txt, read 7 December 2026). */
export const LIPSYNC_PRICE = { clip: 0.2, upToSec: 40, perSec: 0.005 } as const;
/** Estimated dollars for `clips` lip-sync clips that together last `seconds`. */
export const lipSyncUsd = (clips: number, seconds: number) => {
  if (!clips) return 0;
  const each = seconds / clips;
  return Math.round(clips * (each <= LIPSYNC_PRICE.upToSec ? LIPSYNC_PRICE.clip : each * LIPSYNC_PRICE.perSec) * 100) / 100;
};
/** Seconds of silence after the speech: LatentSync works in fixed chunks and cuts the last syllable without it (guide 03_5). */
export const LIPSYNC_TAIL = 1.5;
/** Whether this video's presenter gets lip-synced clips: an engine is set, a presenter is chosen, the lecturer did not switch it off. */
export const lipSyncOn = (style: VideoStyle, engine: LipSyncEngine) => engine === 'latentsync' && style.presenter !== 'none' && style.lipSync !== false;
/** Which presenter loop a slide uses ("arman/explain_one"); a clip made from another loop must be made again. */
export const lipSyncPose = (style: VideoStyle, s: Slide) => `${style.presenter}/${s.avatar?.pose ?? ''}`;
/** Slides on which the presenter is visible and whose lip-synced clip is missing or was made from another pose or audio. */
export function lipSyncTodo(slides: Slide[], style: VideoStyle, engine: LipSyncEngine) {
  if (!lipSyncOn(style, engine)) return [];
  return slides.filter((s) => s.avatar && s.avatar.side !== 'none'
    && !(s.lipSync && s.lipSync.mode === 'latentsync' && s.lipSync.pose === lipSyncPose(style, s) && !!s.audioUrl && s.lipSync.audio === s.audioUrl && s.voiceId === style.voice.id));
}

/**
 * One slide's lip-synced presenter on the video: keyed, framed, moved to start with its slide and shown only during
 * the slide. The clip runs a little longer than the slide (it has 1.5 s of silence at the end); the rest is cut.
 */
export function lipSyncOverlay(o: { idx: number; prev: string; key: string; frame: string; pos: { x: number; y: number }; start: number; dur: number; tag: string }) {
  const a = o.start.toFixed(3); const b = (o.start + o.dur - 0.001).toFixed(3);
  return {
    lines: [
      `[${o.idx}:v]${o.key},${o.frame},format=yuva420p,setpts=PTS-STARTPTS+${a}/TB[${o.tag}]`,
      `[${o.prev}][${o.tag}]overlay=x=${o.pos.x}:y=${o.pos.y}:eof_action=pass:enable='between(t,${a},${b})'[${o.tag}o]`,
    ],
    prev: `${o.tag}o`,
  };
}

/** What making a video will use: paid calls (voice, pictures, text, lip-sync) and work done on this computer. */
export function videoUnits(v: { slides: Slide[] }, style: VideoStyle, engine: LipSyncEngine = 'none') {
  const voiceSlides = v.slides.filter((s) => !s.audioUrl || s.voiceId !== style.voice.id);
  const pictures = style.mode === 'image' ? v.slides.filter((s) => s.block !== 'case' && !s.imageUrl).length : 0;
  const lips = lipSyncTodo(v.slides, style, engine);
  return {
    voiceClips: voiceSlides.length,
    voiceChars: voiceSlides.reduce((a, s) => a + s.narration.length, 0),
    pictures,
    subtitleCalls: v.slides.some((s) => !s.subtitle) || voiceSlides.length ? 1 : 0,
    lipSyncClips: lips.length,
    lipSyncSec: Math.round(lips.reduce((a, s) => a + LEAD + (s.audioSec || estSec(s)) + LIPSYNC_TAIL, 0)),
  };
}
/** Rough units for a video that has no plan yet (from the course's length setting). */
export function plannedUnits(minutes: number, style: VideoStyle, withCase: boolean, engine: LipSyncEngine = 'none') {
  const slides = 8 + (withCase ? 5 : 0);
  const chars = Math.round(minutes * WPM * 6.1 + (withCase ? 5 * 38 * 6.1 : 0));
  // the presenter is off on the title and summary slides, so about two slides fewer get a lip-synced clip
  const lipSyncClips = lipSyncOn(style, engine) ? Math.max(0, slides - 2) : 0;
  const lipSyncSec = lipSyncClips ? Math.round((minutes * 60 * lipSyncClips) / slides + lipSyncClips * LIPSYNC_TAIL) : 0;
  return { slides, voiceClips: slides, voiceChars: chars, pictures: style.mode === 'image' ? 8 : 0, textCalls: 3 + (withCase ? 2 : 0), lipSyncClips, lipSyncSec };
}
