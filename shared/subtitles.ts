/**
 * Indonesian subtitles (pilot-feedback brief 03, §3.2): one cue per English sentence, timed from the real audio, checked against
 * the rules of Netflix's Indonesian Timed Text Style Guide (≤ 2 lines × 42 characters, ≤ 17 characters per second), with
 * a minimum of 1.2 s and a maximum of 7 s per cue, no overlaps, and one number format. Pure functions, no I/O.
 */

export const MAX_LINE = 42;
export const MAX_CPS = 17;
export const MIN_CUE = 1.2;
export const MAX_CUE = 7;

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

const CONJ = /^(dan|atau|tetapi|namun|karena|sehingga|yang|dengan|untuk|dari|pada|di|ke|dalam|agar|jika|ketika|saat|sedangkan|serta)$/i;
const NO_END = /^(tidak|bukan|belum|tak|yang|di|ke|dari|untuk|dan|atau|dengan|pada|dalam|agar|jika|se|serta|sebuah|suatu|para|sang|si)$/i;
/** One or two lines of at most 42 characters, broken where reading is easiest; null when it cannot fit (84 characters). */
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
    if (!best || score < best.score) best = { score, lines: [l1, l2] };
  }
  return best?.lines ?? null;
}

/* ================================== timing ================================== */

export interface SentenceTimes { times: { a: number; b: number }[]; method: 'silence' | 'share' }
/**
 * Start and end of each English sentence inside one slide's audio. First by the share of characters (the last-resort
 * method), then each boundary is pulled to a silence found in the real audio when one lies near it.
 */
export function sentenceTimes(sentences: string[], dur: number, silences: Silence[]): SentenceTimes {
  const w = sentences.map((s) => s.length + (/[.!?]$/.test(s) ? 3 : 1)); const sum = w.reduce((x, y) => x + y, 0) || 1;
  const bounds: number[] = []; let acc = 0;
  for (let i = 0; i < sentences.length - 1; i++) { acc += w[i]; bounds.push((acc / sum) * dur); }
  const a = new Array<number>(sentences.length).fill(0); const b = new Array<number>(sentences.length).fill(dur);
  const used = new Set<number>(); let snapped = 0;
  bounds.forEach((bd, i) => {
    const tol = Math.max(0.6, dur * 0.12);
    let pick = -1; let dist = tol;
    silences.forEach((s, k) => { const mid = (s.from + s.to) / 2; const d = Math.abs(mid - bd); if (!used.has(k) && d <= dist && s.to <= dur + 0.05) { dist = d; pick = k; } });
    if (pick >= 0) { used.add(pick); snapped += 1; b[i] = silences[pick].from; a[i + 1] = silences[pick].to; } else { b[i] = bd; a[i + 1] = bd; }
  });
  for (let i = 1; i < sentences.length; i++) { if (a[i] < b[i - 1]) a[i] = b[i - 1]; if (b[i] < a[i]) b[i] = a[i]; }
  return { times: sentences.map((_, i) => ({ a: a[i], b: b[i] })), method: bounds.length && snapped * 2 >= bounds.length ? 'silence' : bounds.length ? 'share' : 'share' };
}

/** Split text longer than two lines into the fewest pieces that each fit two lines, at clause boundaries where possible. */
function splitLong(text: string, max = MAX_LINE * 2): string[] {
  if (text.length <= max) return [text];
  const words = text.split(' '); let best = -1; let score = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' '); const l2 = words.slice(i).join(' ');
    let s = Math.abs(l1.length - l2.length);
    if (/[,;:.]$/.test(words[i - 1])) s -= 15;
    if (CONJ.test(words[i])) s -= 8;
    if (NO_END.test(words[i - 1])) s += 30;
    if (s < score) { score = s; best = i; }
  }
  if (best < 0) return [text];
  return [...splitLong(words.slice(0, best).join(' '), max), ...splitLong(words.slice(best).join(' '), max)];
}

/**
 * One cue per Indonesian line of a sentence, inside the time of its English sentence. A text of more than two lines
 * becomes two or more cues that share that time by characters; a cue is at least 1.2 s when the next one leaves room, at
 * most 7 s, and never overlaps the next.
 */
export function buildCues(pairs: Pair[], times: { a: number; b: number }[], offset: number): Cue[] {
  const raw: Cue[] = [];
  pairs.forEach((p, i) => {
    const t = times[i]; if (!t || !p.id.trim()) return;
    const parts = splitLong(normalizeNumbers(p.id).replace(/\s+/g, ' ').trim());
    const total = parts.reduce((s, x) => s + x.length, 0) || 1; let at = t.a;
    for (const part of parts) { const d = ((t.b - t.a) * part.length) / total; raw.push({ a: offset + at, b: offset + at + d, text: part, sentence: i }); at += d; }
  });
  raw.forEach((c, i) => {
    const next = raw[i + 1];
    if (c.b - c.a < MIN_CUE) c.b = next ? Math.min(c.a + MIN_CUE, Math.max(c.b, next.a)) : c.a + MIN_CUE;
    if (c.b - c.a > MAX_CUE) c.b = c.a + MAX_CUE;
    if (next && c.b > next.a) c.b = next.a;
  });
  return raw;
}

/* ================================== checks ================================== */

export interface CueProblem { id: 'sub_overlap' | 'sub_duration' | 'sub_speed' | 'sub_lines'; level: 'fix' | 'check'; at: number; note: string }
const stamp = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
/** The rules of §3.2 for every cue: no overlap (fix), 1.2 to 7 s, at most 17 characters per second, two lines of 42. */
export function cueProblems(cues: Cue[]): CueProblem[] {
  const out: CueProblem[] = [];
  cues.forEach((c, i) => {
    const d = c.b - c.a; const at = stamp(c.a);
    if (i && c.a < cues[i - 1].b - 0.001) out.push({ id: 'sub_overlap', level: 'fix', at: c.a, note: `${at} starts before the previous subtitle ends` });
    if (d < MIN_CUE - 0.001 || d > MAX_CUE + 0.001) out.push({ id: 'sub_duration', level: 'check', at: c.a, note: `${at} stays ${d.toFixed(1)} s (1.2 to 7 s)` });
    const cps = c.text.replace(/\s+/g, ' ').length / Math.max(d, 0.1);
    if (cps > MAX_CPS) out.push({ id: 'sub_speed', level: 'check', at: c.a, note: `${at} has ${cps.toFixed(0)} characters per second (17 at most)` });
    if (!breakLines(c.text)) out.push({ id: 'sub_lines', level: 'check', at: c.a, note: `${at} has ${c.text.length} characters (84 at most, two lines of 42)` });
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
