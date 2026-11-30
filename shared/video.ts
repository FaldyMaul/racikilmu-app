/**
 * Video geometry shared by the editor preview and the final render, so what the lecturer
 * sees on the canvas is what ffmpeg draws (frame: 1920x1080).
 * Benchmark: Module 10/11 master combiner (avatar 750x800 at x=1260 / -60, y=280; bust 780x780 at y=300).
 */
import type { Slide, SlideItem, SlideLayout, SubtitleStyle, VideoStyle } from './course.ts';

export const W = 1920;
export const H = 1080;
export const WPM = 115;               // MiniMax speaking rate measured on Module 6 V1A
export const PAD = 0.6;               // breathing space after each slide (seconds)

export const AVATAR_BOX = {
  waist: { w: 750, h: 800, right: { x: 1260, y: 280 }, left: { x: -60, y: 280 } },
  bust: { w: 780, h: 780, right: { x: 1260, y: 300 }, left: { x: -40, y: 300 } },
} as const;
/** Bust framing = this square of the 720x768 waist-up loop, scaled to 780x780. */
export const BUST_CROP = { x: 90, y: 30, size: 540, src: { w: 720, h: 768 } } as const;

export const SUB_SIZE = { s: 28, m: 32, l: 40 } as const;
export const SUB_PRESETS = { bottom: 995, top: 85 } as const;

export interface Box { x: number; y: number; w: number; h: number }
/** Where slide content may go: away from the presenter and the subtitle band. */
export function contentBox(side: 'left' | 'right' | 'none', subs: SubtitleStyle): Box {
  const x = side === 'right' ? 70 : side === 'left' ? 700 : 130;
  const w = side === 'none' ? 1660 : 1150;
  let top = 60; let bottom = 1030;
  if (subs.burnIn) { if (subs.y >= 540) bottom = Math.min(bottom, subs.y - 70); else top = Math.max(top, subs.y + 70); }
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
/** Seconds a slide is on screen: its recorded speech (or an estimate) plus a short pause. */
export const slideDur = (s: Slide) => Math.max(3, (s.audioSec || estSec(s)) + PAD);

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
    subtitles: { burnIn: true, y: SUB_PRESETS.bottom, size: 'm', box: 'dark' },
    overlays: [{ id: 'logo1', assetId: 'brand_strip', x: 1442, y: 1007, w: 478, opacity: 1, hideOnTitle: false }],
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
  const speak = Math.max(1, dur - PAD);
  let from = 0;
  const found = labels.map((l) => {
    const keys = l.split(/\s+/).map(stem).filter((k) => k.length >= 4 && !STOP.has(k));
    if (!keys.length) return NaN;
    for (let i = from; i < tokens.length; i++) {
      if (keys.some((k) => tokens[i].startsWith(k.slice(0, Math.min(k.length, 5))))) { from = i + 1; return (i / tokens.length) * speak - 0.3; }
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

/** What making a video will use: paid calls (voice, pictures, text) and work done on this computer. */
export function videoUnits(v: { slides: Slide[] }, style: VideoStyle) {
  const voiceSlides = v.slides.filter((s) => !s.audioUrl || s.voiceId !== style.voice.id);
  const pictures = style.mode === 'image' ? v.slides.filter((s) => s.block !== 'case' && !s.imageUrl).length : 0;
  return {
    voiceClips: voiceSlides.length,
    voiceChars: voiceSlides.reduce((a, s) => a + s.narration.length, 0),
    pictures,
    subtitleCalls: v.slides.some((s) => !s.subtitle) || voiceSlides.length ? 1 : 0,
  };
}
/** Rough units for a video that has no plan yet (from the course's length setting). */
export function plannedUnits(minutes: number, style: VideoStyle, withCase: boolean) {
  const slides = 8 + (withCase ? 5 : 0);
  const chars = Math.round(minutes * WPM * 6.1 + (withCase ? 5 * 38 * 6.1 : 0));
  return { slides, voiceClips: slides, voiceChars: chars, pictures: style.mode === 'image' ? 8 : 0, textCalls: 3 + (withCase ? 2 : 0) };
}
