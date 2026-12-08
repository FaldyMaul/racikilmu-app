/**
 * Indonesian subtitles (pilot-feedback brief 03, §3.2): one cue per English sentence, timed from the real audio, at most
 * 17 characters per second (Netflix's Indonesian Timed Text Style Guide), no overlaps, and one number format. Longer than
 * that guide's 2 × 42 characters and 7 s on the user's request (8 December 2026): a whole sentence where it fits two
 * lines of 50, for at most 10 s; a longer sentence is cut at a comma or before a linking word. Pure functions, no I/O.
 *
 * Reading time: a cue stays up to 1 s after its sentence is said; two cues are always 2 frames apart so the eye sees the
 * change; a gap under half a second is closed to those 2 frames (no flicker); a cue that is still too fast holds longer
 * and the next one starts a little later (at most half a second).
 */

export const MAX_LINE = 50;
export const MAX_CPS = 17;
export const MIN_CUE = 1.2;
export const MAX_CUE = 10;
/** 2 frames at 25 fps between two cues. */
export const CUE_GAP = 0.08;
/** How long a cue stays after its sentence has been said, when nothing else needs the time. */
export const LINGER = 1;
/** Gaps shorter than this are closed to CUE_GAP. */
const CHAIN = 0.5;
/** The most the next cue may start after its sentence begins, to give a fast cue time to be read. */
export const MAX_DELAY = 0.5;
/** The most a cue may appear before its sentence begins, for the same reason. */
const MAX_EARLY = 0.2;

export interface Cue { a: number; b: number; text: string; sentence: number }
export interface Pair { en: string; id: string }
export interface Silence { from: number; to: number }

/* ================================== numbers ================================== */

/** Numbers in Indonesian form: "0,004", "Rp12,5 juta", "1.500.000", "35%". */
export function normalizeNumbers(text: string): string {
  let t = text;
  t = t.replace(/(\d)\s+%/g, '$1%').replace(/\b(Rp\.?)\s+(\d)/g, 'Rp$2');
  t = t.replace(/(?<![\d.,])(\d{1,3}(?:,\d{3}){2,})(?![\d,])/g, (m) => m.replace(/,/g, '.'));
  t = t.replace(/(?<![\d.,])0\.(\d+)(?![\d.])/g, '0,$1');
  t = t.replace(/(?<![\d.,])(\d+)\.(\d{1,2})(?![\d.,])/g, '$1,$2');
  t = t.replace(/(?<![\d.,])(\d+)\.(\d{4,})(?![\d.])/g, '$1,$2');
  return t;
}
/** The numbers of the subtitles that are written in the English way, or with a space before a percent sign that others do not have. */
export function mixedNumbers(texts: string[]): string[] {
  const all = texts.join('\n'); const out: string[] = [];
  for (const m of all.matchAll(/(?<![\d.,])(\d{1,3}(?:,\d{3}){2,}|0\.\d+|\d+\.\d{1,2}|\d+\.\d{4,})(?![\d.,])/g)) out.push(m[1]);
  const spaced = [...all.matchAll(/\d\s+%/g)].map((m) => m[0]); const glued = /\d%/.test(all);
  if (spaced.length && glued) out.push(...spaced);
  return [...new Set(out)];
}

/* ================================== lines ================================== */

// Netflix (Indonesian) and DCMP: break after punctuation and before conjunctions and prepositions; never leave a
// conjunction, preposition, article, negation or helper word at the end of a line.
const CONJ = /^(dan|atau|tetapi|namun|karena|sehingga|yang|dengan|untuk|dari|pada|di|ke|dalam|agar|jika|ketika|saat|sedangkan|serta|sebelum|setelah|walaupun|meskipun|bahwa)$/i;
const NO_END = /^(tidak|bukan|belum|tak|yang|di|ke|dari|untuk|dan|atau|dengan|pada|dalam|agar|jika|se|serta|sebuah|suatu|para|sang|si|karena|tetapi|namun|sehingga|ketika|saat|sedangkan|sebelum|setelah|walaupun|meskipun|bahwa|maka|oleh|bagi|tanpa|hingga|sampai|antara|akan|bisa|dapat|harus|perlu|sudah|telah|sedang|masih|justru|lebih|paling|sangat|secara)$/i;
/** The second word of a number said in words ("enam puluh", "lima ratus", "dua belas"): never the start of a new line. */
const NUMBER_TAIL = /^(belas|puluh|ratus|ribu|juta|miliar|triliun|persen|rupiah)\b/i;
/** Words that open a new clause: a good place to change subtitle (a plain preposition is a weaker one). */
const CLAUSE = /^(tetapi|namun|karena|sehingga|agar|supaya|jika|kalau|apabila|ketika|sedangkan|sementara|padahal|melainkan|sebelum|setelah|walaupun|meskipun|bahwa|maka|tanpa|seperti|misalnya|yaitu|yakni|serta|untuk)$/i;
/** One or two lines of at most 50 characters, broken where reading is easiest; null when it cannot fit (100 characters). */
export function breakLines(text: string, max = MAX_LINE): string[] | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return [t];
  const words = t.split(' '); let best: { score: number; lines: string[] } | null = null;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' '); const l2 = words.slice(i).join(' ');
    if (l1.length > max || l2.length > max) continue;
    const prev = words[i - 1]; const next = words[i];
    let score = Math.abs(l1.length - l2.length);
    if (/^\p{Lu}/u.test(prev) && /^\p{Lu}/u.test(next) && i > 1) score += 60; // a first and last name: only when nothing else fits
    if (NO_END.test(prev)) score += 30;
    if (/[,;:]$/.test(prev)) score -= 12;
    if (CONJ.test(next)) score -= 8;
    if (NUMBER_TAIL.test(next)) score += 80;
    if (!best || score < best.score) best = { score, lines: [l1, l2] };
  }
  return best?.lines ?? null;
}

/* ================================== timing ================================== */

export interface SentenceTimes { times: { a: number; b: number }[]; method: 'words' | 'silence' | 'share' }
/**
 * Start and end of each English sentence inside one slide's audio. All boundaries are chosen together: each one is a pause
 * found in the audio (long pauses preferred, because sentences end with the longer ones) or, when none fits, the point
 * given by the share of characters; the choice that keeps every sentence near its expected length wins. Silence at the
 * start and end of the file is not part of any sentence. `sentences` should be the text as it is spoken.
 */
export function sentenceTimes(sentences: string[], dur: number, silences: Silence[]): SentenceTimes {
  const onset = silences.find((x) => x.from <= 0.05)?.to ?? 0;
  const offset = silences.find((x) => x.to >= dur - 0.05 && x.from > onset)?.from ?? dur;
  const n = sentences.length;
  const w = sentences.map((s) => s.length + 1); const sum = w.reduce((x, y) => x + y, 0) || 1;
  const exp = w.map((x) => (x / sum) * (offset - onset));
  if (n < 2) return { times: sentences.map(() => ({ a: onset, b: offset })), method: 'share' };
  const pauses = silences.filter((x) => x.from > onset + 0.05 && x.to < offset - 0.05).sort((a, b) => a.from - b.from);
  type Pt = { from: number; to: number; cost: number; real: boolean };
  let acc = onset;
  const options: Pt[][] = exp.slice(0, -1).map((e) => {
    acc += e;
    return [...pauses.map((p) => ({ from: p.from, to: p.to, cost: -0.6 * Math.min(p.to - p.from, 1.2), real: true })), { from: acc, to: acc, cost: 0.6, real: false }];
  });
  const seg = (from: number, to: number, i: number) => 4 * ((to - from - exp[i]) / (exp[i] + 1)) ** 2;
  // dynamic programme over the boundaries, in order
  let best: { total: number; path: Pt[] }[] = options[0].map((o) => ({ total: o.cost + (o.from > onset ? seg(onset, o.from, 0) : Infinity), path: [o] }));
  for (let i = 1; i < options.length; i++) {
    best = options[i].map((o) => {
      let pick = { total: Infinity, path: [o] as Pt[] };
      for (const prev of best) {
        const last = prev.path[prev.path.length - 1];
        if (!(o.from > last.to)) continue;
        const total = prev.total + o.cost + seg(last.to, o.from, i);
        if (total < pick.total) pick = { total, path: [...prev.path, o] };
      }
      return pick;
    });
  }
  let chosen = { total: Infinity, path: options.map((o) => o[o.length - 1]) };
  for (const c of best) {
    const last = c.path[c.path.length - 1];
    const total = c.path.length === n - 1 && last.to < offset ? c.total + seg(last.to, offset, n - 1) : Infinity;
    if (total < chosen.total) chosen = { total, path: c.path };
  }
  const times = sentences.map((_, i) => ({ a: i ? chosen.path[i - 1].to : onset, b: i < n - 1 ? chosen.path[i].from : offset }));
  return { times, method: chosen.path.filter((p) => p.real).length * 2 >= n - 1 ? 'silence' : 'share' };
}

/** One word the speech recogniser heard, and when it starts. */
export interface HeardWord { text: string; a: number }
/** Below this share of the script's words recognised, the recogniser's times are not trusted. */
const MIN_HEARD = 0.6;
/** How far a pause may be from the heard word and still be taken as the sentence boundary. */
const NEAR_PAUSE = 0.45;
const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').replace(/^rp(?=\d)/, '');

/**
 * Sentence times from the words a recogniser heard in the audio. The script is known, so the heard words are only matched
 * to it (longest common subsequence); a sentence starts where its first word was heard, estimated from the nearest matched
 * words when that word was not recognised. A pause beside that point gives the exact edges. Null when too little matched.
 */
export function wordSentenceTimes(sentences: string[], heard: HeardWord[], dur: number, silences: Silence[]): SentenceTimes | null {
  const script: { w: string; at: number; sentence: number }[] = []; let chars = 0;
  sentences.forEach((s, i) => s.split(/\s+/).forEach((raw) => { const w = plain(raw); if (w) { script.push({ w, at: chars, sentence: i }); chars += w.length + 1; } }));
  const got = heard.map((h) => ({ w: plain(h.text), a: h.a })).filter((h) => h.w);
  const n = script.length; const m = got.length;
  if (!n || !m) return null;
  const len = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) len[i][j] = script[i].w === got[j].w ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const time = new Array<number | undefined>(n);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (script[i].w === got[j].w) { time[i] = got[j].a; i++; j++; } else if (len[i + 1][j] >= len[i][j + 1]) i++; else j++;
  }
  if (len[0][0] / n < MIN_HEARD) return null;
  const onset = silences.find((x) => x.from <= 0.05)?.to ?? 0;
  const offset = silences.find((x) => x.to >= dur - 0.05 && x.from > onset)?.from ?? dur;
  const estimate = (i: number) => {
    if (time[i] !== undefined) return time[i]!;
    let p = i - 1; while (p >= 0 && time[p] === undefined) p--;
    let q = i + 1; while (q < n && time[q] === undefined) q++;
    const from = p >= 0 ? { t: time[p]!, c: script[p].at } : { t: onset, c: 0 };
    const to = q < n ? { t: time[q]!, c: script[q].at } : { t: offset, c: chars };
    return from.t + ((to.t - from.t) * (script[i].at - from.c)) / Math.max(1, to.c - from.c);
  };
  const edges: { end: number; start: number }[] = [];
  let last = onset;
  for (let k = 1; k < sentences.length; k++) {
    const first = script.findIndex((x) => x.sentence === k);
    const at = Math.max(last + 0.1, first < 0 ? offset : estimate(first));
    const gap = (x: Silence) => Math.max(0, x.from - at, at - x.to);
    const pause = silences.filter((x) => x.from > last && x.to < offset && gap(x) <= NEAR_PAUSE).sort((a, b) => gap(a) - gap(b) || Math.abs(a.to - at) - Math.abs(b.to - at))[0];
    edges.push(pause ? { end: pause.from, start: pause.to } : { end: at, start: at });
    last = edges[edges.length - 1].start;
  }
  return { times: sentences.map((_, i) => ({ a: i ? edges[i - 1].start : onset, b: i < edges.length ? edges[i].end : offset })), method: 'words' };
}

/** A piece shorter than this is a poor subtitle of its own ("Ketiga,"). */
const MIN_PIECE = 25;
/**
 * Split text longer than two lines into the fewest pieces that each fit two lines: after a comma or other punctuation
 * first, then before a word that opens a clause, then before a preposition, and only then by length.
 */
export function splitLong(text: string): string[] {
  if (breakLines(text)) return [text];
  const words = text.split(' '); let best = -1; let score = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' '); const l2 = words.slice(i).join(' ');
    let s = Math.abs(l1.length - l2.length) / 2;
    if (/[,;:.?!]$/.test(words[i - 1])) s -= 40;
    else if (CLAUSE.test(words[i])) s -= 30;
    else if (CONJ.test(words[i])) s -= 12;
    if (Math.min(l1.length, l2.length) < MIN_PIECE) s += 60;
    if (text.length <= 4 * MAX_LINE && (!breakLines(l1) || !breakLines(l2))) s += 50; // two subtitles, not three
    if (NO_END.test(words[i - 1])) s += 40;
    if (NUMBER_TAIL.test(words[i])) s += 80;
    if (s < score) { score = s; best = i; }
  }
  if (best < 0) return [text];
  return [...splitLong(words.slice(0, best).join(' ')), ...splitLong(words.slice(best).join(' '))];
}

/** The first subtitle of a slide, cut as the video cuts it (the studio canvas shows it while nothing plays). */
export function firstCueText(s: { lines?: Pair[]; subtitle?: string }): string {
  const sentence = s.lines?.[0]?.id ?? (s.subtitle ?? '').split(/(?<=[.!?])\s+/)[0] ?? '';
  const text = normalizeNumbers(sentence).replace(/\s+/g, ' ').trim();
  return text ? splitLong(text)[0] : '';
}

export interface CueOptions {
  /** When the slide leaves the screen (same clock as the cues): no cue passes it. */
  end?: number;
  /** Pauses of this slide's audio (same clock as `times`): a long sentence changes subtitle at one of them. */
  silences?: Silence[];
}
/**
 * One cue per Indonesian line of a sentence, from the time its English sentence is said. A text of more than two lines
 * becomes two or more cues that share that time by characters (changing at a pause when one is near). Then each cue gets
 * its reading time: see the rules in the file header. A cue is at least 1.2 s when there is room, at most 7 s, and never
 * overlaps the next.
 */
export function buildCues(pairs: Pair[], times: { a: number; b: number }[], offset: number, opts: CueOptions = {}): Cue[] {
  const raw: Cue[] = [];
  pairs.forEach((p, i) => {
    const t = times[i]; if (!t || !p.id.trim()) return;
    const parts = splitLong(normalizeNumbers(p.id).replace(/\s+/g, ' ').trim());
    const total = parts.reduce((s, x) => s + x.length, 0) || 1; let at = t.a; let done = 0;
    parts.forEach((part, k) => {
      done += part.length;
      let to = t.a + ((t.b - t.a) * done) / total; let from = to;
      if (k < parts.length - 1) {
        const near = (opts.silences ?? []).filter((x) => x.from > at + 0.5 && x.to < t.b - 0.5 && Math.abs(x.to - to) <= 0.9).sort((a, b) => Math.abs(a.to - to) - Math.abs(b.to - to))[0];
        if (near) { to = near.from; from = near.to; }
      } else { to = t.b; from = t.b; }
      raw.push({ a: offset + at, b: offset + to, text: part, sentence: i });
      at = from;
    });
  });
  const need = (c: Cue) => Math.min(MAX_CUE, Math.max(MIN_CUE, c.text.length / MAX_CPS));
  const last = (i: number) => (opts.end !== undefined ? opts.end - CUE_GAP : raw[i].b + Math.max(LINGER, need(raw[i])));
  /** The latest this cue may stay, given where the next one starts now. */
  const room = (i: number) => (raw[i + 1] ? raw[i + 1].a - CUE_GAP : last(i));
  raw.forEach((c, i) => {
    const next = raw[i + 1];
    let b = Math.min(room(i), c.b + LINGER);
    if (next && next.a - CUE_GAP - b < CHAIN - CUE_GAP) b = next.a - CUE_GAP;
    if (b - c.a < need(c)) b = Math.min(room(i), c.a + need(c));
    if (next && b - c.a < need(c)) {
      // push the next cue back, only as far as it can still be read itself
      const spare = room(i + 1) - next.a - need(next);
      const delay = Math.max(0, Math.min(MAX_DELAY, c.a + need(c) - b, spare));
      next.a += delay; b = Math.min(next.a - CUE_GAP, c.a + need(c));
    }
    if (b - c.a < need(c)) {
      const prev = raw[i - 1];
      // inside one sentence the change point is only an estimate, so it may move as far as the other half allows;
      // between sentences a cue appears at most MAX_EARLY before its words
      const half = prev && prev.sentence === c.sentence;
      const floor = half ? prev.a + need(prev) + CUE_GAP : Math.max(prev ? prev.b + CUE_GAP : offset - MAX_EARLY, c.a - MAX_EARLY);
      c.a = Math.min(c.a, Math.max(floor, b - need(c)));
      if (half) prev.b = Math.min(prev.b, c.a - CUE_GAP);
    }
    c.b = Math.min(b, c.a + MAX_CUE);
  });
  // a cue that moved earlier may leave a flicker gap behind it: close it
  raw.forEach((c, i) => {
    const next = raw[i + 1];
    if (!next || next.a - c.b >= CHAIN) return;
    if (next.a - CUE_GAP - c.a <= MAX_CUE) c.b = next.a - CUE_GAP;
    else if (next.a - CHAIN - c.a >= need(c)) c.b = next.a - CHAIN; // held to the limit: leave a clear gap instead
  });
  return raw;
}

/* ================================== checks ================================== */

export interface CueProblem { id: 'sub_overlap' | 'sub_duration' | 'sub_speed' | 'sub_lines'; level: 'fix' | 'check'; at: number; note: string }
const stamp = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
/** The rules of §3.2 for every cue: no overlap (fix), 1.2 to 10 s, at most 17 characters per second, two lines of 50. */
export function cueProblems(cues: Cue[]): CueProblem[] {
  const out: CueProblem[] = [];
  cues.forEach((c, i) => {
    const d = c.b - c.a; const at = stamp(c.a);
    if (i && c.a < cues[i - 1].b - 0.001) out.push({ id: 'sub_overlap', level: 'fix', at: c.a, note: `${at} starts before the previous subtitle ends` });
    if (d < MIN_CUE - 0.001 || d > MAX_CUE + 0.001) out.push({ id: 'sub_duration', level: 'check', at: c.a, note: `${at} stays ${d.toFixed(1)} s (${MIN_CUE} to ${MAX_CUE} s)` });
    const cps = c.text.replace(/\s+/g, ' ').length / Math.max(d, 0.1);
    if (cps > MAX_CPS + 0.05) out.push({ id: 'sub_speed', level: 'check', at: c.a, note: `${at} has ${cps.toFixed(0)} characters per second (17 at most)` });
    if (!breakLines(c.text)) out.push({ id: 'sub_lines', level: 'check', at: c.a, note: `${at} has ${c.text.length} characters (${2 * MAX_LINE} at most, two lines of ${MAX_LINE})` });
  });
  return out;
}

/* ================================ caption files ================================ */

const clock = (t: number, sep: '.' | ',') => {
  const ms = Math.round(t * 1000); const h = Math.floor(ms / 3_600_000); const m = Math.floor((ms % 3_600_000) / 60_000); const s = Math.floor((ms % 60_000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(ms % 1000).padStart(3, '0')}`;
};
const body = (c: Cue) => (breakLines(c.text) ?? [c.text]).join('\n');
export const vttOf = (cues: Cue[]) => `WEBVTT\n\n${cues.map((c, i) => `${i + 1}\n${clock(c.a, '.')} --> ${clock(c.b, '.')}\n${body(c)}`).join('\n\n')}\n`;
export const srtOf = (cues: Cue[]) => `${cues.map((c, i) => `${i + 1}\n${clock(c.a, ',')} --> ${clock(c.b, ',')}\n${body(c)}`).join('\n\n')}\n`;
