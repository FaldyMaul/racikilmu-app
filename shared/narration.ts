/**
 * Easy English for the video narration (pilot-feedback brief 03, §3.1; decision D9: a listener with IELTS 6-7 follows it).
 * The words around a term are simple; the course's real terms are said exactly as the literature says them.
 * Pure functions: the writer block, the deterministic `narration_level` check and `speakable()` (what is sent to the voice).
 */

/** Hard word → easy word (the writer block and the check use the same table). */
export const HARD_WORDS: Record<string, string> = {
  utilise: 'use', utilize: 'use', utilisation: 'use', facilitate: 'help', demonstrate: 'show', approximately: 'about', commence: 'start',
  sufficient: 'enough', ascertain: 'find out', subsequently: 'then', therefore: 'so', furthermore: 'also', consequently: 'so', additionally: 'also',
  endeavour: 'try', endeavor: 'try', purchase: 'buy', obtain: 'get', require: 'need', assist: 'help', terminate: 'end', regarding: 'about',
  numerous: 'many', whereby: 'where', prior: 'before', commencement: 'start', indicate: 'show', comprehend: 'understand',
};
/** Idioms the voice and the listener may not know. */
export const IDIOMS = ['rule of thumb', 'in the red', 'out of the red', 'in the black', 'ballpark', 'bottom line', 'at the end of the day', 'piece of cake', 'break the bank', 'cut corners', 'on the same page', 'think outside the box', 'low-hanging fruit', 'move the needle', 'deep dive', 'tip of the iceberg', 'back of the envelope'];

const fmtList = (o: Record<string, string>, n: number) => Object.entries(o).slice(0, n).map(([h, e]) => `"${e}" (not "${h}")`).join(', ');

/** The easy-English block for the storyboard prompt (brief 03 §3.1). */
export const NARRATION_EN = `EASY ENGLISH: the listeners are Indonesian students who follow English at about IELTS 6 (B2). Write so they follow it without effort.
- Words: everyday words a B2 learner knows: ${fmtList(HARD_WORDS, 9)}, "find out" (not "ascertain"). No idioms ("rule of thumb", "in the red"), no chains of phrasal verbs.
- Terms: every term of the course term list and of the references is said exactly as listed, never replaced by an easier word. When a term first appears, explain it in plain words in the same or the next sentence ("Runway is how many months the cash will last.").
- Sentences: one idea per sentence, 8 to 18 words, active voice, the subject first. Write numbers as digits ("Rp12.5 million", "35%", "0.4"): the app turns them into spoken words for the voice, and the Indonesian subtitle writes them the Indonesian way ("Rp12,5 juta", "35%", "0,4"). Round a number when the exact figure does not matter ("about Rp12 million").
- Tone: a warm, calm lecturer: "you", "let us look at". Positive, never salesy.
- Slide titles and bullets follow the same word rule; the real terms stay.
- Examples: introduce an example as a real case with its source, or tell a short everyday story plainly (a person, a small business, what happened), without "Imagine …"; an invented business is introduced once with a stand-in name ("a coffee shop, let's call it Kopi Senja"). Never call an example fictional, made-up, hypothetical or a simulation.
Before you answer, find any word a B2 learner may not know that is not a course term, and replace it.`;

/* ============================== sentences and words ============================== */

/** Sentences of a narration (a decimal point or an abbreviation like "Rp12.5" does not end one). */
export function sentencesOf(text: string): string[] {
  const t = text.replace(/\s+/g, ' ').trim(); if (!t) return [];
  const out = t.split(/(?<=[.!?…])(?<!\b\d\.)\s+(?=[A-Z"“'(\[]|\d)/).map((x) => x.trim()).filter(Boolean);
  return out.length ? out : [t];
}
const wordsIn = (s: string) => s.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Words of a text that are neither in the common-word list nor part of a course term (lower case). */
export function unknownWords(text: string, common: Set<string>, terms: string[]): string[] {
  const termWords = new Set(terms.flatMap((t) => wordsIn(t)));
  // names are not vocabulary: a word written with a capital where no sentence starts ("Kedai Kopi Racik", "Bandung",
  // "January"; first run with the lists, 8 December 2026, flagged these)
  const names = new Set([...text.matchAll(/(?<![.!?]\s|^)(?<=\s|["“(])([A-Z][a-z]+(?:'[a-z]+)?)/g)].map((m) => m[1].toLowerCase()));
  const found = new Set<string>();
  for (const w of wordsIn(text)) {
    if (w.length < 3 || common.has(w) || termWords.has(w) || names.has(w)) continue;
    const base = [w.replace(/'s$/, ''), w.replace(/(ing|ed|es|s|ly)$/, ''), w.replace(/(ing|ed)$/, 'e'), w.replace(/ies$/, 'y')];
    if (base.some((b) => common.has(b))) continue;
    found.add(w);
  }
  return [...found];
}

export interface NarrationLevel { avg: number; longest: number; sentences: number; words: number; unknown: string[]; unknownShare: number; vocabulary: 'checked' | 'no-list'; problems: string[] }
/**
 * The deterministic `narration_level` check: sentences average ≤ 16 words and none over 25; no word of the hard-word table
 * (unless it is part of a course term) and no idiom; and, when the common-word lists are installed, at most 3 % of the words
 * outside the lists and the term list (those words are listed for the lecturer).
 */
export function narrationLevel(parts: { id: string; text: string }[], o: { terms: string[]; common?: Set<string> }): NarrationLevel {
  const termText = o.terms.map((t) => t.toLowerCase());
  const termHas = (w: string) => termText.some((t) => new RegExp(`\\b${w}\\b`).test(t));
  const problems: string[] = []; let sentences = 0; let total = 0; let longest = 0; const hard = new Map<string, string[]>(); const idioms = new Map<string, string[]>(); const all: string[] = [];
  for (const p of parts) {
    const low = p.text.toLowerCase(); all.push(p.text);
    for (const s of sentencesOf(p.text)) { const n = countWords(s); sentences += 1; total += n; longest = Math.max(longest, n); if (n > 25) problems.push(`${p.id}: a sentence has ${n} words (over 25): “${s.slice(0, 60)}…”`); }
    for (const h of Object.keys(HARD_WORDS)) if (new RegExp(`\\b${h}\\b`).test(low) && !termHas(h)) hard.set(h, [...(hard.get(h) ?? []), p.id]);
    for (const i of IDIOMS) if (low.includes(i)) idioms.set(i, [...(idioms.get(i) ?? []), p.id]);
  }
  const avg = sentences ? total / sentences : 0;
  if (avg > 16) problems.push(`The average sentence has ${avg.toFixed(1)} words (the aim is 16 or fewer)`);
  for (const [h, ids] of hard) problems.push(`${ids.slice(0, 3).join(', ')}: “${h}” → say “${HARD_WORDS[h]}”`);
  for (const [i, ids] of idioms) problems.push(`${ids.slice(0, 3).join(', ')}: the idiom “${i}” is hard for listeners`);
  let unknown: string[] = []; let share = 0; let vocabulary: NarrationLevel['vocabulary'] = 'no-list';
  if (o.common?.size) {
    vocabulary = 'checked';
    const all2 = all.join(' '); const nWords = wordsIn(all2).length || 1;
    const termWords = new Set(o.terms.flatMap((t) => wordsIn(t)));
    unknown = unknownWords(all2, o.common, o.terms);
    const unknownSet = new Set(unknown);
    const hits = wordsIn(all2).filter((w) => unknownSet.has(w) && !termWords.has(w)).length;
    share = hits / nWords;
    if (share > 0.03) problems.push(`${(share * 100).toFixed(1)}% of the words are outside the common-word lists and the term list (3% at most): ${unknown.slice(0, 12).join(', ')}`);
  }
  return { avg, longest, sentences, words: total, unknown, unknownShare: share, vocabulary, problems };
}

/* ================================ speech text ================================ */

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** A whole number in English words (up to the trillions). */
export function numberToWords(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (n < 0) return `minus ${numberToWords(-n)}`;
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${numberToWords(n % 100)}` : ''}`;
  for (const [v, name] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']] as const) {
    if (n >= v) return `${numberToWords(Math.floor(n / v))} ${name}${n % v ? ` ${numberToWords(n % v)}` : ''}`;
  }
  return String(n);
}
const digitsWords = (s: string) => s.split('').map((d) => ONES[Number(d)]).join(' ');
/** "12.5" → "twelve point five". */
const decimalWords = (s: string) => { const [i, f] = s.split('.'); return f ? `${numberToWords(Number(i))} point ${digitsWords(f)}` : numberToWords(Number(i)); };

/**
 * The text sent to the voice (brief 03 §3.1): numbers, money and percent written as English words, plus the lecturer's
 * respellings of names (whole words only). The slide and the subtitle keep the true spelling.
 */
export function speakable(text: string, respell: Record<string, string>): string {
  let t = text;
  const unit = '(thousand|million|billion|trillion)';
  // money: "Rp12.5 million", "Rp 50,000", "IDR 1,200,000"
  t = t.replace(new RegExp(`\\b(?:Rp\\.?|IDR)\\s?(\\d[\\d.,]*)(?:\\s?${unit})?`, 'gi'), (_, num: string, u?: string) => {
    const clean = u ? num.replace(/,/g, '') : num.replace(/[.,](?=\d{3}\b)/g, '');
    return `${decimalWords(clean)}${u ? ` ${u.toLowerCase()}` : ''} rupiah`;
  });
  t = t.replace(/(\d[\d.,]*)\s?%/g, (_, num: string) => `${decimalWords(num.replace(/,/g, ''))} percent`);
  t = t.replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, (m) => decimalWords(m.replace(/,/g, '')));
  t = t.replace(/\b\d+\.\d+\b/g, (m) => decimalWords(m));
  t = t.replace(/\b\d+\b/g, (m) => numberToWords(Number(m)));
  for (const [from, to] of Object.entries(respell)) if (from.trim() && to.trim()) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu'), to);
  return t;
}

/* ============================ the video and the reading ============================ */

/** Whether the first sentences tell the student what they will see ("In this video you will see how …"). */
export function hasPurposeSentence(text: string): boolean {
  return sentencesOf(text).slice(0, 3).some((s) => /\b(in this video|you will (see|learn|find)|you.ll (see|learn)|today (we|you)|let us (look|see|start|work)|let's (look|see|start|work)|we will (look|see|work|learn))\b/i.test(s));
}
/** The questions the reading asks students to watch for in the video ("Perhatikan di video: …"), without their lead-in. */
export function watchQuestions(readingMd: string): string[] {
  const m = readingMd.match(/^##\s+(?:Sebelum menonton video|Before you watch the video)\s*$([\s\S]*?)(?=^##\s|\s*$(?![\s\S]))/im);
  if (!m) return [];
  return [...m[1].matchAll(/^\s*[-*]\s+(?:Perhatikan di video|Watch for)\s*:\s*(.+)$/gim)].map((x) => x[1].trim());
}
const grams = (text: string, n: number) => { const w = text.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter(Boolean); return w.length < n ? [] : Array.from({ length: w.length - n + 1 }, (_, i) => w.slice(i, i + n).join(' ')); };
/** Share of the subtitles' 5-word runs that also stand in the reading (the video should show, not repeat), and the repeated parts. */
export function overlapShare(subtitles: string[], reading: string, n = 5): { share: number; parts: string[] } {
  const mine = grams(reading, n); const set = new Set(mine);
  let total = 0; let hit = 0; const parts: string[] = [];
  for (const sub of subtitles) {
    const g = grams(sub, n); total += g.length;
    const h = g.filter((x) => set.has(x)); hit += h.length;
    if (h.length) parts.push(sub.length > 90 ? `${sub.slice(0, 88)}…` : sub);
  }
  return { share: total ? hit / total : 0, parts };
}

/* ------------- the video's own case (QA 2026-12-07: V1A re-told the reading's opening, paraphrased) ------------- */

const SCALE: Record<string, number> = { ribu: 1e3, thousand: 1e3, rb: 1e3, juta: 1e6, million: 1e6, jt: 1e6, miliar: 1e9, billion: 1e9, triliun: 1e12, trillion: 1e12 };
/** Read "1.500.000", "1,5", "1.5" or "30" as a number (Indonesian or English separators). */
function plain(n: string): number {
  if (/^\d{1,3}([.,]\d{3})+$/.test(n)) return Number(n.replace(/[.,]/g, ''));
  return Number(n.replace(',', '.'));
}
/**
 * The distinctive numbers of a text, as a case would use them: money and counts with their scale written out
 * ("Rp30 juta" = 30000000), percentages ("15%"). Years and small counts (under 10) are left out: they are not a case.
 */
export function caseNumbers(text: string): string[] {
  const out = new Set<string>();
  const re = /(Rp\s?)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(%|persen|percent|ribu|thousand|rb|juta|million|jt|miliar|billion|triliun|trillion)?(?![\p{L}\d])/giu;
  for (const m of text.matchAll(re)) {
    const v = plain(m[2]); if (!Number.isFinite(v)) continue;
    const unit = (m[3] ?? '').toLowerCase();
    if (unit === '%' || unit === 'persen' || unit === 'percent') { out.add(`${v}%`); continue; }
    const value = Math.round(v * (SCALE[unit] ?? 1));
    if (!m[1] && !unit && (value < 10 || (value >= 1900 && value <= 2100))) continue;
    out.add(String(value));
  }
  return [...out];
}
/** Distinctive numbers the video and the reading share: two or more mean the video tells the reading's example again. */
export function sharedCaseNumbers(videoText: string, readingText: string): string[] {
  const mine = new Set(caseNumbers(readingText));
  return caseNumbers(videoText).filter((n) => mine.has(n));
}

/** Capitalised words that say nothing about which case it is (the reader, the country, months, days). */
const NOT_A_NAME = new Set('Anda Indonesia Rupiah January February March April June July August September October November December Januari Februari Maret Mei Juni Juli Agustus Oktober Desember Monday Tuesday Wednesday Thursday Friday Saturday Sunday Senin Selasa Rabu Kamis Jumat Sabtu Minggu'.split(' '));
/** The names of a case: words written with a capital inside a sentence (a place, a business, a person), headings left out. */
export function caseNames(text: string): string[] {
  const out = new Set<string>();
  for (const line of text.split('\n')) {
    if (/^\s*#/.test(line)) continue;
    for (const sentence of line.split(/(?<=[.!?:])\s+/)) {
      const words = sentence.replace(/[*_`"“”()]/g, ' ').split(/\s+/).filter(Boolean);
      for (const w of words.slice(1)) { const m = w.match(/^([A-Z][a-z]{3,})[,.;:!?]*$/); if (m && !NOT_A_NAME.has(m[1])) out.add(m[1]); }
    }
  }
  return [...out];
}
/**
 * Whether the video tells the reading's own example again: two of its distinctive numbers, or one number and one of its
 * names (QA 2026-12-07: both told of an online shop in Bandung with Rp80 juta; one shared number alone was let through).
 */
export function sameCase(videoText: string, readingText: string): { numbers: string[]; names: string[]; same: boolean } {
  const numbers = sharedCaseNumbers(videoText, readingText);
  const mine = new Set(caseNames(readingText)); const names = caseNames(videoText).filter((n) => mine.has(n));
  return { numbers, names, same: numbers.length >= 2 || (numbers.length >= 1 && names.length >= 1) };
}
