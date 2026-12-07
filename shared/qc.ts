/**
 * Pre-publish checks (pilot-feedback brief 08, §3.2): the rules of `rendered_clean`, `images_load`, `title_match`,
 * `other_module`, `regulation_year`, `chart_sanity` and `invented_label` as pure functions. The server (`server/qc.ts`)
 * applies them to the whole course. No web lookup: laws and statistics are listed for the lecturer to confirm.
 */

/* ============================== rendered page ============================== */

const INLINE = /<\/?(em|strong|b|i|u|span|a|code|sub|sup|mark|small)(\s[^>]*)?>/gi;
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
/** The text a reader sees on a rendered HTML page. */
export function visibleText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(INLINE, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, ' ').trim();
}

const LEFTOVER: [string, RegExp][] = [
  ['bold', /\*\*/],
  ['heading', /(^|\s)#{1,6}\s+\S/],
  ['table', /\|\s*:?-{3,}/],
  ['latex', /\$\$|\\\(|\\\)|\\(frac|sqrt|sum|times|cdot|text|left|right|alpha|beta)\b/],
  ['backtick', /`/],
  ['braces', /\{\{|\}\}/],
  ['tag', /<\/?[a-z][a-z0-9]*(\s[^>]*)?>/i],
  ['link', /\]\(/],
  ['emoji', /\p{Extended_Pictographic}/u],
];
/** Kinds of leftover Markdown, code or symbols in the visible text of a rendered page. */
export function leftoverSymbols(text: string): string[] { return LEFTOVER.filter(([, re]) => re.test(text)).map(([k]) => k); }

/** Words that say an example is invented; students should read natural wording instead (the fact is kept as metadata). */
export function inventedLabels(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/\b(fiktif|hipotetis|fictional|hypothetical)\b/gi)) found.push(m[1].toLowerCase());
  return found;
}

/* ================================== titles ================================== */

const STOP = new Set(['dan', 'yang', 'untuk', 'dengan', 'pada', 'dari', 'atau', 'dalam', 'serta', 'the', 'and', 'for', 'with', 'from', 'that', 'this', 'apa', 'bagaimana', 'cara', 'tentang']);
const lower = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ');
/** At least one content word of the title is in the first 300 words (a title with no content word cannot fail). */
export function titleFits(title: string, md: string): boolean {
  const words = lower(title).split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w));
  if (!words.length) return true;
  const head = lower(md).split(/\s+/).slice(0, 300).join(' ');
  return words.some((w) => head.includes(w.slice(0, Math.max(4, w.length - 2))));
}

/* ================================== charts ================================== */

export interface ChartLike { type: 'bar' | 'line' | 'donut'; unit?: string; axisMin?: number; series: { label: string; value: number }[] }
/** Bars start at zero, parts of a whole add up to 100 (±1), every value has a label, and the unit is shown. */
export function chartProblems(c: ChartLike | undefined): string[] {
  if (!c) return [];
  const out: string[] = [];
  if (!c.series.length) return ['The chart has no values'];
  if (c.series.some((d) => !String(d.label ?? '').trim())) out.push('A value has no label');
  if (c.series.some((d) => !Number.isFinite(d.value))) out.push('A value is not a number');
  if (c.type === 'bar' && (c.series.some((d) => d.value < 0) || (c.axisMin ?? 0) > 0)) out.push('Bars must start at zero (a negative value or an axis that starts above zero)');
  if (c.type === 'donut') { const sum = c.series.reduce((s, d) => s + d.value, 0); if (Math.abs(sum - 100) > 1) out.push(`The parts add up to ${Math.round(sum * 10) / 10}, not 100`); }
  if (!String(c.unit ?? '').trim()) out.push('No unit is shown');
  return out;
}

/* ================================== pictures ================================== */

export const MAX_IMAGE_BYTES = 300 * 1024;
/** Every picture of a page resolves to a file inside the package, has alt text and weighs at most 300 KB. `files`: path → bytes. */
export function imageProblems(md: string, files: Map<string, number>): string[] {
  const out: string[] = [];
  for (const m of md.matchAll(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)) {
    const alt = m[1].trim(); const src = m[2];
    if (!alt) out.push(`The picture ${src} has no alt text`);
    if (/^[a-z]+:\/\//i.test(src) || src.startsWith('/') || src.startsWith('..')) { out.push(`The picture ${src} is outside the package`); continue; }
    const size = files.get(src);
    if (size === undefined) out.push(`The picture ${src} is not in the package`);
    else if (size > MAX_IMAGE_BYTES) out.push(`The picture ${src} is ${Math.round(size / 1024)} KB (300 KB at most)`);
  }
  return out;
}

/* ================================ other courses ================================ */

export interface ModuleRef { title: string; moduleNo?: number }
/** Mentions of another module number or another course's title in a text. */
export function otherModuleHits(text: string, own: ModuleRef, others: ModuleRef[]): string[] {
  const hits = new Set<string>();
  for (const m of text.matchAll(/\bmodul\s+(\d+)\b/gi)) if (own.moduleNo === undefined || Number(m[1]) !== own.moduleNo) hits.add(m[0]);
  const low = text.toLowerCase();
  for (const o of others) if (o.title.trim().length >= 6 && o.title.toLowerCase() !== own.title.toLowerCase() && low.includes(o.title.toLowerCase())) hits.add(o.title);
  return [...hits];
}
const grams = (s: string, n: number) => { const w = lower(s).split(/\s+/).filter(Boolean); return w.length < n ? [] : Array.from({ length: w.length - n + 1 }, (_, i) => w.slice(i, i + n).join(' ')); };
/** The 8-word runs of a text, once, to compare many pages with it. */
export const gramSet = (s: string, n = 8) => new Set(grams(s, n));
/** The 8-word runs of a page in order, once, to compare it with many texts. */
export const gramList = (s: string, n = 8) => grams(s, n);
/** Share of the 8-word runs of `a` that also stand in `b` (a text, or its `gramSet`). */
export function sharedShare(a: string | string[], b: string | Set<string>, n = 8): number {
  const ga = typeof a === 'string' ? grams(a, n) : a; if (!ga.length) return 0;
  const gb = typeof b === 'string' ? new Set(grams(b, n)) : b;
  return ga.filter((g) => gb.has(g)).length / ga.length;
}

/* ================================ laws and data ================================ */

const YEAR = /(?<!\d)(19|20)\d{2}(?!\d)/g;
const lastYear = (s: string) => { const y = [...s.matchAll(YEAR)].map((m) => Number(m[0])); return y.length ? y[y.length - 1] : undefined; };
const REG: RegExp[] = [
  /\b(?:UU|PP|Perpres|Permen[A-Za-z]*|POJK|SEOJK|Perda|Kepmen|Inpres)\s+(?:No\.?\s*|Nomor\s*)?\d+[A-Za-z]*(?:\/\d{2,4})?(?:\s+Tahun\s+\d{4})?/g,
  /\bKBLI(?:\s+\d{4})?/g,
  /\b(?:SNI\s+)?ISO\s+\d+(?::\d{4})?/g,
  /\bSNI\s+[\d.:-]+/g,
];
/** Regulations and standards named in a text, with the year when one is given (the lecturer confirms each is current). */
export function regulationRefs(text: string): { ref: string; year?: number }[] {
  const seen = new Set<string>(); const out: { ref: string; year?: number }[] = [];
  for (const re of REG) for (const m of text.matchAll(re)) {
    const ref = m[0].trim().replace(/[.,;:]$/, '');
    if (seen.has(ref) || [...seen].some((s) => s.includes(ref) && s !== ref)) continue;
    seen.add(ref); out.push({ ref, year: lastYear(ref) });
  }
  // a shorter match already covered by a longer one is dropped
  return out.filter((a) => !out.some((b) => b !== a && b.ref.includes(a.ref) && b.ref.length > a.ref.length));
}
/** Sentences that give a figure with a year more than five years before `now`. */
export function staleStats(text: string, now: number): { year: number; sentence: string }[] {
  const out: { year: number; sentence: string }[] = [];
  for (const s of text.split(/(?<=[.!?])\s+/)) {
    if (!/(%|persen|juta|miliar|triliun|ribu|Rp\s?\d|\d[\d.,]*\s?(?:million|billion))/i.test(s)) continue;
    for (const m of s.matchAll(YEAR)) { const y = Number(m[0]); if (now - y > 5 && y <= now) out.push({ year: y, sentence: s.length > 140 ? `${s.slice(0, 138)}…` : s }); }
  }
  return out;
}

/* ============================ where examples come from ============================ */

export interface ExampleProvenance { imagined: string[]; cited: number }
const IMAGINE = /(?:^|[.!?]\s+|\n)\s*((?:Bayangkan|Misalkan|Andaikan|Anggap saja|Imagine|Suppose|Picture this)\b[^.!?\n]{0,90})/g;
const CITED = /\((?:Sumber|Source):|\b(?:[Mm]enurut|[Aa]ccording to|[Dd]ilaporkan oleh|[Rr]eported by)\s+[A-Z]|\([A-Z][\w&.\s-]{1,40},\s*(?:19|20)\d{2}\)/g;
/**
 * Where the examples of a text come from, as machine metadata (AGENTS.md: provenance is stored, never printed as "fiktif"):
 * the openings of imagined situations ("Bayangkan …") and how many cited real cases or sources it names.
 */
export function exampleProvenance(md: string): ExampleProvenance {
  const imagined = [...md.matchAll(IMAGINE)].map((m) => m[1].trim().replace(/\s+/g, ' '));
  return { imagined: [...new Set(imagined)].slice(0, 12), cited: [...md.matchAll(CITED)].length };
}

/** What students can read of one quiz question: the stem, the options, and the feedback and explanation shown after submitting. */
export function quizStudentText(q: { text: string; explanation?: string; options: { text: string; feedback?: string }[] }): string {
  return [q.text, ...q.options.flatMap((o) => [o.text, o.feedback ?? '']), q.explanation ?? ''].filter(Boolean).join('\n\n');
}

/* ================================ admission ================================ */

const KEYISH = /\b(kunci|jawaban|answer|key|solusi|solution|pembahasan)\b/i;
const PRACTICEISH = /\b(latihan|practice|exercise|soal|template|kosong|blank|worksheet)\b/i;
/**
 * Admitted files whose bytes are the same (Module 6 lesson, QA 2026-12-07: "Kunci" and "Latihan" were one file, so either
 * students get the answers or the key is blank). An answer key that equals a practice file is said plainly.
 */
export function sameFileWarnings(files: { title: string; sha256?: string; relPath?: string }[]): { title: string; detail: string; keyAndPractice: boolean }[] {
  const by = new Map<string, typeof files>();
  for (const f of files) if (f.sha256) by.set(f.sha256, [...(by.get(f.sha256) ?? []), f]);
  return [...by.values()].filter((g) => g.length > 1).map((g) => {
    const names = g.map((f) => `“${f.title}”`).join(' and ');
    const name = (f: (typeof g)[number]) => `${f.title} ${f.relPath ?? ''}`;
    const keyAndPractice = g.some((f) => KEYISH.test(name(f))) && g.some((f) => PRACTICEISH.test(name(f)) && !KEYISH.test(name(f)));
    return {
      title: keyAndPractice ? 'The answer key is the same file as the practice file' : `Two files are the same: ${g[0].title}`,
      detail: keyAndPractice
        ? `${names} have the same content. Either students would get the answers, or the key is empty. Put the right files in the folder and scan again.`
        : `${names} have the same content. Keep one, or check that the right file was saved.`,
      keyAndPractice,
    };
  });
}

/* ============================ citing the course plan ============================ */

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * How often a student text names the course's own plan (the curriculum document's title, or "Modul N" of this module).
 * QA 2026-12-07: writers asked to "say where it comes from" cited the plan itself as a source.
 */
export function selfCitations(text: string, planTitles: string[], ownModule?: number): number {
  const parts = planTitles.filter((t) => t.trim().length >= 8).map((t) => escRe(t.trim()));
  if (ownModule !== undefined) parts.push(`\\bModul(?:e)?\\s+${ownModule}\\b`);
  if (!parts.length) return 0;
  // an admitted file's real name ("Modul 6 - Build Your Own P&L (Latihan).xlsx") is not the course naming its plan
  const plain = text.replace(/`[^`\n]*`/g, ' ').replace(/\bModul(?:e)?\s+\d+\s*[-–][^\n]{0,90}?\.(?:xlsx|xls|ipynb|docx|pdf|csv|pptx)\b/gi, ' ');
  return [...plain.matchAll(new RegExp(`(?:${parts.join('|')})`, 'gi'))].length;
}

/**
 * The longest stretch of `a` that also stands word for word in `b`, in words (0 when no 8-word run is shared). A copied
 * sentence in a long page is under 5% of its 8-word runs, so the share alone missed it (QA 2026-12-07, planted defect 4).
 */
export function longestSharedRun(a: string | string[], b: string | Set<string>, n = 8): number {
  const ga = typeof a === 'string' ? grams(a, n) : a; if (!ga.length) return 0;
  const gb = typeof b === 'string' ? new Set(grams(b, n)) : b; let best = 0; let run = 0;
  for (const g of ga) { run = gb.has(g) ? run + 1 : 0; if (run > best) best = run; }
  return best ? best + n - 1 : 0;
}

/* ------------- the course language (QA 2026-12-07: an English course wrote week 1 in Indonesian) ------------- */

/** Very common words of each language: about one word in six of running text, and rare in the other language. */
const FW: Record<'id' | 'en', Set<string>> = {
  id: new Set('yang dan di ke dari untuk dengan adalah ini itu tidak akan pada atau juga dalam bisa karena anda kamu kita saat jika agar sehingga tetapi masih sudah'.split(' ')),
  en: new Set('the and of to is are in that for with this you it be on as not or can your when what which but was will'.split(' ')),
};
/** Share of each language's common words in a text (code spans, links and Markdown marks left out). */
export function languageShares(text: string): { words: number; id: number; en: number } {
  const plain = text.replace(/`[^`\n]*`/g, ' ').replace(/\]\([^)]*\)/g, '] ').replace(/https?:\/\/\S+/g, ' ');
  const ws = lower(plain).split(/\s+/).filter((w) => /\p{L}/u.test(w));
  const n = ws.length || 1;
  return { words: ws.length, id: ws.filter((w) => FW.id.has(w)).length / n, en: ws.filter((w) => FW.en.has(w)).length / n };
}
/** Why a page students read is not in the course language, or undefined when it is (or is too short to judge). */
export function wrongLanguage(text: string, want: 'id' | 'en'): string | undefined {
  const s = languageShares(text); if (s.words < 60) return undefined;
  const mine = s[want]; const other = s[want === 'id' ? 'en' : 'id'];
  if (other < 0.06 || other < mine * 1.5) return undefined;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return want === 'en'
    ? `Written in Indonesian (${pct(other)} of the words are common Indonesian words, ${pct(mine)} English ones), but the course is in English`
    : `Written in English (${pct(other)} of the words are common English words, ${pct(mine)} Indonesian ones), but the course is in Indonesian`;
}

/* ------------- the marking guide stays with the lecturer (QA 2026-12-07) ------------- */

/** A stretch this long copied from a sample answer, or from the note on why it scores, gives the answer away. */
const LEAK_WORDS = 12;
type GradedBranch = { grading?: { examples?: { answer: string; why?: string }[] }[] };
/**
 * What of the marking guide a page students read gives away: the guide's heading, a sample answer or the lecturer's
 * note on it (12 words or more in a row). The accepted wordings of a concept are the course's own terms ("arus kas
 * operasi", "accounts receivable"): every reading uses them, so they are not a leak. Counting them stopped the QA export
 * on 9 pages that only taught the terms.
 */
export function markingLeaks(text: string, branches: GradedBranch[]): string[] {
  const out: string[] = [];
  if (/^#+\s*(Panduan penilaian|Marking guide)\b|marking-guide/im.test(text)) out.push('the marking guide heading');
  const page = gramList(text);
  for (const b of branches) for (const g of b.grading ?? []) for (const e of g.examples ?? []) {
    if (e.answer && longestSharedRun(page, e.answer) >= LEAK_WORDS) out.push(`a sample answer (“${e.answer.slice(0, 50)}…”)`);
    if (e.why && longestSharedRun(page, e.why) >= LEAK_WORDS) out.push(`the lecturer's note on a sample answer (“${e.why.slice(0, 50)}…”)`);
  }
  return [...new Set(out)];
}
