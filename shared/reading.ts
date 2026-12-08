/**
 * The reading as a bridge into the video (pilot-feedback brief 02): its fixed parts, the formula rule, and the
 * deterministic checks `shape`, `bridge`, `visuals`, `core_length`, `formula_explained`, `formula_math`,
 * `formatting`, `bold_density` and `visual_numbers`. Pure functions, no I/O; shared by the server and the tests.
 */
import type { Check, CourseDoc, FormulaDoc, ReadingVisual } from './course.ts';
import { emphasisHits, studentPart } from './style.ts';

const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const flat = (s: string) => s.toLowerCase().replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const includesWord = (text: string, w: string) => !!w.trim() && new RegExp(`(?<![\\p{L}\\d])${esc(flat(w)).replace(/ /g, '\\s+')}(?![\\p{L}\\d])`, 'iu').test(flat(text));

/* ================================ headings ================================ */

/** What a "##" section of a reading is for. Headings are matched in Indonesian and in English. */
export type SectionKind = 'learn' | 'concept' | 'summary' | 'bridge' | 'check' | 'example' | 'deepening' | 'refs';
export interface Section { title: string; kind: SectionKind; body: string; words: number }

const KINDS: [SectionKind, RegExp][] = [
  ['learn', /^(yang akan anda pelajari|what you will learn)\b/i],
  ['summary', /^(ringkasan|summary|key points|poin penting)\b/i],
  ['bridge', /^(sebelum menonton( video)?|before (you )?watch(ing)?)\b/i],
  ['check', /^(cek pemahaman|check your understanding)\b/i],
  ['example', /^(contoh langkah demi langkah|step[- ]by[- ]step example)\b/i],
  ['deepening', /^(pendalaman|going deeper)\b/i],
  ['refs', /^(daftar pustaka|daftar referensi|referensi|references|reference list)\b/i],
];
const kindOf = (title: string): SectionKind => KINDS.find(([, re]) => re.test(title.trim()))?.[0] ?? 'concept';

/** The "##" sections of the student part, in order (the text before the first "##" is the opening). */
export function readingSections(md: string): Section[] {
  const out: Section[] = [];
  let cur: { title: string; lines: string[] } | null = null;
  const push = () => { if (cur) { const body = cur.lines.join('\n').trim(); out.push({ title: cur.title, kind: kindOf(cur.title), body, words: wordsOf(body) }); } };
  for (const line of studentPart(md).split(/\r?\n/)) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (m) { push(); cur = { title: m[1], lines: [] }; } else if (cur) cur.lines.push(line);
  }
  push();
  return out;
}

/** Lines that are questions in a section: list items, or lines that end with "?". */
const questionsIn = (body: string) => body.split(/\r?\n/).filter((l) => /^\s*([-*]|\d+[.)])\s+\S/.test(l) || /\?\s*$/.test(l.trim())).length;

/**
 * Problems with the fixed parts of a reading: 2 or 3 concept sections, a summary and a reference list, and, by
 * whether the week has a video, either "Sebelum menonton video" with 2-3 questions, or "Cek pemahaman" and a
 * step-by-step example.
 */
export function shapeProblems(md: string, o: { hasVideo: boolean }): string[] {
  const s = readingSections(md); const has = (k: SectionKind) => s.find((x) => x.kind === k);
  const out: string[] = [];
  const concepts = s.filter((x) => x.kind === 'concept').length;
  if (concepts < 2 || concepts > 3) out.push(`Needs 2 or 3 concept sections, has ${concepts}`);
  if (!has('summary')) out.push('Missing “Ringkasan”');
  if (!has('refs')) out.push('Missing “Daftar pustaka”');
  if (o.hasVideo) {
    const b = has('bridge');
    if (!b) out.push('Missing “Sebelum menonton video”');
    else { const q = questionsIn(b.body); if (q < 2 || q > 3) out.push(`“Sebelum menonton video” needs 2 or 3 questions, has ${q}`); }
  } else {
    if (!has('check')) out.push('Missing “Cek pemahaman” (this week has no video)');
    if (!has('example')) out.push('Missing “Contoh langkah demi langkah” (this week has no video)');
  }
  return out;
}

/** Words of the core part: up to "Pendalaman" or the reference list, without pictures and tables (brief 02 §3.2: 700-1,000). */
export function readingCoreWords(md: string): number {
  const lines = studentPart(md).split(/\r?\n/);
  const out: string[] = [];
  for (const l of lines) {
    if (/^##\s+/.test(l) && ['deepening', 'refs'].includes(kindOf(l.replace(/^##\s+/, '')))) break;
    if (/^#\s/.test(l) || /^\s*(!\[|\|)/.test(l)) continue;
    out.push(l);
  }
  return wordsOf(out.join(' '));
}

/* ================================ formatting ================================ */

/** Machine formatting students saw in the pilot: backticks (red code), LaTeX, emoji, HTML tags, words in capitals. */
export function formattingHits(md: string) {
  const t = studentPart(md);
  return {
    backticks: (t.match(/`/g) ?? []).length,
    latex: (t.match(/\$\$|\\[a-zA-Z]+\{|\\(?:frac|times|cdot|sqrt|sum|left|right)\b/g) ?? []).length,
    emoji: (t.match(/\p{Extended_Pictographic}/gu) ?? []).length,
    html: (t.match(/<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?>/gi) ?? []).length,
    caps: emphasisHits(md).loud,
    /** numbers and amounts in code font, also where code is allowed (an app guide or an activity) */
    codeNumbers: numberSpans(t).length,
  };
}

/** A code span that holds only a number or an amount: `Rp120,000,000`, `35%`, `1.5 juta`. Formulas (`=B9-B15`), cell references (`B6`) and names stay code. */
const NUMBER_SPAN = /`(\s*(?:Rp\s?)?[-−+]?\d[\d.,\s]*(?:%|\s?(?:juta|ribu|miliar|triliun|million|thousand|billion|bulan|hari|months?|days?))?\s*)`/giu;
export const numberSpans = (md: string): string[] => [...md.matchAll(NUMBER_SPAN)].map((m) => m[1].trim());

/**
 * Numbers are text, not code (scorecard "numbers in a computer-code font"; 8 December 2026: an app guide showed a cell
 * value as `Rp120,000,000`). Formatting only, after writing: the backticks around a number or amount go, and in an
 * Indonesian course an amount with English thousands commas takes the house style (Rp120.000.000). Fenced code is left
 * as it is; formulas, cell references, file and sheet names keep their code font.
 */
export function uncodeNumbers(md: string, lang: 'id' | 'en'): { markdown: string; changed: string[] } {
  const changed: string[] = [];
  const parts = md.split(/(```[\s\S]*?```)/g);
  const out = parts.map((p) => p.startsWith('```') ? p : p.replace(NUMBER_SPAN, (_m, inner: string) => {
    let v = inner.trim();
    if (lang === 'id') v = v.replace(/\d{1,3}(?:,\d{3})+(?![\d,])/g, (n) => n.replace(/,/g, '.'));
    changed.push(inner.trim());
    return v;
  }));
  return { markdown: out.join(''), changed };
}

/** Paragraphs of running text with more than one bold phrase (lists and the glossary are left out). */
export function boldDensity(md: string): number {
  return studentPart(md).split(/\n\s*\n/).filter((p) => {
    const t = p.trim(); if (!t || /^(#|[-*]\s|\d+[.)]\s|\||!\[)/.test(t)) return false;
    return (t.match(/(?<!\*)\*\*[^*\n]+?\*\*(?!\*)/g) ?? []).length > 1;
  }).length;
}

/**
 * At most one bold phrase per paragraph (style rule 7), by layout only: when a later sentence of a paragraph brings a
 * new bold term, that sentence starts a new paragraph, so each term opens its own paragraph with its definition. No
 * word changes and no bold is removed (the glossary is made from the bold terms). Two bold phrases in one sentence
 * stay together. QA 2026-12-07: readings introduced three classes of cash flow in one paragraph.
 */
export function oneBoldPerParagraph(md: string): string {
  const student = studentPart(md); const rest = md.slice(student.length);
  const BOLD = /(?<!\*)\*\*[^*\n]+?\*\*(?!\*)/g;
  const parts = student.split(/(\n[ \t]*\n)/);
  const out = parts.map((p, i) => {
    if (i % 2) return p;
    const lines = p.split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length || lines.some((l) => /^\s*(#|[-*]\s|\d+[.)]\s|\||!\[|>)/.test(l)) || (p.match(BOLD) ?? []).length < 2) return p;
    const lead = p.match(/^\s*/)![0]; const tail = p.match(/\s*$/)![0];
    const sents = lines.map((l) => l.trim()).join(' ').split(/(?<=[.!?])\s+(?=[*"“(\p{Lu}])/u);
    const groups: string[][] = [];
    for (const s of sents) {
      const cur = groups.at(-1);
      if (cur && (s.match(BOLD) ?? []).length && cur.some((x) => (x.match(BOLD) ?? []).length)) groups.push([s]);
      else if (cur) cur.push(s); else groups.push([s]);
    }
    return groups.length < 2 ? p : `${lead}${groups.map((g) => g.join(' ')).join('\n\n')}${tail}`;
  });
  return out.join('') + rest;
}

/* ================================ pictures ================================ */

const CAPTION = /^\*\s*(Gambar|Tabel|Figure|Table)\b/i;
/** Pictures and tables of a reading, how many lack alt text, and how many lack a caption line right after them. */
export function visualCount(md: string) {
  const lines = studentPart(md).split(/\r?\n/);
  let n = 0; let noAlt = 0; let noCaption = 0;
  const captionAfter = (i: number) => { let k = i + 1; while (k < lines.length && !lines[k].trim()) k++; return k < lines.length && CAPTION.test(lines[k].trim()); };
  for (let i = 0; i < lines.length; i++) {
    const img = lines[i].match(/^\s*!\[([^\]]*)\]\(([^)]+)\)/);
    if (img) { n++; if (!img[1].trim()) noAlt++; if (!captionAfter(i)) noCaption++; continue; }
    if (/^\s*\|/.test(lines[i]) && !/^\s*\|/.test(lines[i - 1] ?? '')) {
      let k = i; while (k + 1 < lines.length && /^\s*\|/.test(lines[k + 1])) k++;
      n++; if (!captionAfter(k)) noCaption++; i = k;
    }
  }
  return { n, noAlt, noCaption };
}

/* ================================ numbers ================================ */

const MULT: Record<string, number> = { ribu: 1e3, rb: 1e3, thousand: 1e3, juta: 1e6, jt: 1e6, million: 1e6, miliar: 1e9, milyar: 1e9, billion: 1e9, triliun: 1e12, trillion: 1e12 };
/** "1.500.000" and "1,500,000" are 1500000; "12,5" is 12.5. */
export function normNumber(raw: string): string {
  const s = raw.replace(/[.,]+$/, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return String(Number(s.replace(/[.,]/g, '')));
  const d = s.replace(',', '.'); const parts = d.split('.');
  return String(Number(parts.length > 2 ? parts.join('') : d));
}
/** Every number written in a text, normalised, with "120 juta" also as 120000000. */
export function numberSet(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(/(\d[\d.,]*)(?:\s*(ribu|rb|thousand|juta|jt|million|miliar|milyar|billion|triliun|trillion)\b)?/gi)) {
    const n = normNumber(m[1]); if (n === 'NaN') continue;
    out.add(n);
    if (m[2]) out.add(String(Math.round(Number(n) * MULT[m[2].toLowerCase()])));
  }
  return out;
}
/** Numbers a visual shows (data values, table cells, labels); the counts 1 to 9 are not data. */
export function visualNumbers(v: ReadingVisual): string[] {
  const out = new Set<string>();
  const add = (n: string) => { if (n !== 'NaN' && !(Number.isInteger(Number(n)) && Math.abs(Number(n)) < 10)) out.add(n); };
  for (const d of v.series ?? []) { add(String(Math.abs(d.value))); for (const m of d.label.match(/\d[\d.,]*/g) ?? []) add(normNumber(m)); }
  for (const c of [...(v.table?.head ?? []), ...(v.table?.rows.flat() ?? []), ...(v.steps ?? []), ...(v.diagram?.nodes.flatMap((n) => [n.label, n.note ?? '']) ?? []), ...(v.diagram?.edges.map((e) => e.label ?? '') ?? [])]) for (const m of c.match(/\d[\d.,]*/g) ?? []) add(normNumber(m));
  return [...out];
}
/** Numbers shown in the pictures that are not in the text or the sources (`visual_numbers`). */
export function visualNumbersMissing(visuals: ReadingVisual[], corpus: Set<string>): string[] {
  return [...new Set(visuals.flatMap(visualNumbers).filter((n) => !corpus.has(n)))];
}

/* ================================ formulas ================================ */

type Tok = { t: 'n'; v: number } | { t: 'o'; v: string };
function tokens(src: string): Tok[] | string {
  const out: Tok[] = []; let i = 0;
  const s = src.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, ' ');
  while (i < s.length) {
    const c = s[i];
    if (c === ' ') { i++; continue; }
    const m = s.slice(i).match(/^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i);
    if (m) { out.push({ t: 'n', v: Number(m[0]) }); i += m[0].length; continue; }
    if ('+-*/()'.includes(c)) { out.push({ t: 'o', v: c }); i++; continue; }
    return s.slice(i, i + 20).trim();
  }
  return out;
}
/** Recursive descent over + - * / and brackets; null when the expression cannot be read. */
function calc(toks: Tok[]): number | null {
  let p = 0;
  const peek = () => toks[p];
  const expr = (): number | null => { let a = term(); while (a !== null && peek()?.t === 'o' && '+-'.includes(peek().v as string)) { const op = (toks[p++] as { v: string }).v; const b = term(); if (b === null) return null; a = op === '+' ? a + b : a - b; } return a; };
  const term = (): number | null => { let a = unary(); while (a !== null && peek()?.t === 'o' && '*/'.includes(peek().v as string)) { const op = (toks[p++] as { v: string }).v; const b = unary(); if (b === null) return null; a = op === '*' ? a * b : a / b; } return a; };
  const unary = (): number | null => { if (peek()?.t === 'o' && peek().v === '-') { p++; const x = unary(); return x === null ? null : -x; } return atom(); };
  const atom = (): number | null => {
    const k = toks[p++]; if (!k) return null;
    if (k.t === 'n') return k.v;
    if (k.v === '(') { const x = expr(); if (x === null || toks[p++]?.v !== ')') return null; return x; }
    return null;
  };
  const r = expr();
  return r !== null && p === toks.length && Number.isFinite(r) ? r : null;
}

/**
 * Recomputes a formula's worked example: the right side of the expression with each symbol replaced by its input.
 * The result must match the stated one within 0.5% (`formula_math`).
 */
export function evalFormula(f: FormulaDoc): { ok: boolean; expected?: number; got: number; why?: string } {
  const got = Number(f.example.result);
  const eq = f.expression.indexOf('=');
  if (eq < 0) return { ok: false, got, why: 'The expression has no “=”, so it cannot be read' };
  let rhs = f.expression.slice(eq + 1);
  for (const [sym, val] of Object.entries(f.example.inputs).sort((a, b) => b[0].length - a[0].length)) {
    if (!sym.trim()) continue;
    rhs = rhs.replace(new RegExp(esc(sym), 'gi'), ` (${Number(val)}) `);
  }
  const tk = tokens(rhs);
  if (typeof tk === 'string') return { ok: false, got, why: `Cannot read “${tk}” in the expression: it has no input value` };
  const expected = calc(tk);
  if (expected === null) return { ok: false, got, why: 'The expression cannot be read as a calculation' };
  const ok = Math.abs(expected - got) <= Math.max(0.005 * Math.abs(got), 0.0005);
  return { ok, expected, got, ...(ok ? {} : { why: `The stated result ${got} differs from ${Math.round(expected * 1e6) / 1e6}` }) };
}

/** Formula lines in a reading (own line, "=" and an operator) and how many lack a meaning list and a numbered calculation within 15 lines. */
export function formulaExplained(md: string): { formulas: number; unexplained: number } {
  const lines = studentPart(md).split(/\r?\n/);
  let formulas = 0; let unexplained = 0;
  lines.forEach((raw, i) => {
    const l = raw.trim();
    if (!l || /^(#|>|\||!\[|[-*]\s|\d+[.)]\s)/.test(l) || /[.?!:]$/.test(l) || l.length > 200 || !/ = /.test(l)) return;
    const rhs = l.slice(l.indexOf('=') + 1).split('=')[0];
    if (!/[×÷+−*/-]/.test(l) || !/\p{L}{3,}/u.test(rhs)) return;
    formulas++;
    const near = lines.slice(i + 1, i + 16);
    const meaning = near.some((x) => /arti setiap bagian|keterangan|di mana|artinya|where:?|each part|dengan:/i.test(x)) || near.filter((x) => /^\s*[-*]\s+[^:=]{1,60}[:=]/.test(x)).length >= 2;
    const steps = near.some((x) => /^\s*\d+[.)]\s+\S/.test(x));
    if (!(meaning && steps)) unexplained++;
  });
  return { formulas, unexplained };
}

/* ================================ the bridge ================================ */

/**
 * The reading prepares the video (D6): each core concept has its English term when the video is in English, and the
 * reading's example is not the video's case (no shared case name, and not two or more shared large numbers).
 */
export function bridgeProblems(md: string, o: { concepts: { name: string; en?: string }[]; englishVideo: boolean; caseNames: string[]; caseNumbers: string[] }): string[] {
  const t = studentPart(md); const out: string[] = [];
  if (o.englishVideo) for (const c of o.concepts) if (c.en && c.en.trim().split(/\s+/).length <= 2 && flat(c.en) !== flat(c.name) && !includesWord(t, c.en)) out.push(`The English term “${c.en}” for “${c.name}” is not in the reading`);
  for (const n of o.caseNames) if (n.trim().length > 3 && includesWord(t, n)) out.push(`The reading and the video both use the case “${n}”`);
  const mine = numberSet(t); const shared = [...new Set(o.caseNumbers)].filter((n) => Number(n) >= 1000 && mine.has(n));
  if (shared.length >= 2) out.push(`The reading and the video both use the numbers ${shared.slice(0, 3).join(', ')}`);
  return out;
}

/* ================================== the checks ================================== */

const mk = (id: string, name: string, what: string, bad: { key: string; note: string }[], level: 'check' | 'fix', ok: string): Check => ({
  id, name, what, ok: !bad.length, level: bad.length ? level : 'ok',
  detail: bad.length ? bad.slice(0, 4).map((b) => b.note).join('. ') + (bad.length > 4 ? `. And ${bad.length - 4} more` : '') : ok,
  itemKeys: bad.map((b) => b.key),
});

export interface ReadingCtx {
  key: string; md: string; label: string;
  hasVideo: boolean; englishVideo: boolean;
  concepts: { name: string; en?: string }[];
  /** the case names and numbers of the week's part-B video(s) */
  caseNames: string[]; caseNumbers: string[];
  visuals: ReadingVisual[]; formulas: FormulaDoc[];
  /** every number of the week's sources and of this reading */
  corpus: Set<string>;
  /** the weeks' outline was planned with core concepts (so the fixed shape is required) */
  planned: boolean;
}

/** The reading checks of brief 02 for one reading. */
export function readingChecks(c: ReadingCtx): Check[] {
  const at = (note: string) => ({ key: c.key, note: `${c.label}: ${note}` });
  const sp = shapeProblems(c.md, { hasVideo: c.hasVideo });
  const br = bridgeProblems(c.md, { concepts: c.concepts, englishVideo: c.englishVideo, caseNames: c.caseNames, caseNumbers: c.caseNumbers });
  const vc = visualCount(c.md); const need = c.concepts.length || 2;
  const core = readingCoreWords(c.md); const fe = formulaExplained(c.md);
  const fm = c.formulas.map((f) => ({ f, r: evalFormula(f) })).filter((x) => !x.r.ok);
  const vm = visualNumbersMissing(c.visuals, c.corpus);
  return [
    mk('shape', 'Reading has its parts', '2 or 3 concept sections, a summary and a reference list; before a video, 2-3 questions to watch for; without a video, a check and a step-by-step example.', sp.length ? [at(sp.join('; '))] : [], c.planned ? 'fix' : 'check', 'All parts are there'),
    mk('bridge', 'Reading leads into the video', 'Each core concept has its English term, and the reading’s example is not the video’s case.', br.length ? [at(br.join('; '))] : [], 'check', 'The reading and the video do different jobs'),
    mk('visuals', 'One picture per core concept', 'At least one picture or table per core concept, each with alt text and a caption.',
      vc.n < need || vc.noAlt || vc.noCaption ? [at(`${vc.n} picture${vc.n === 1 ? '' : 's'} for ${need} concepts${vc.noAlt ? `, ${vc.noAlt} without alt text` : ''}${vc.noCaption ? `, ${vc.noCaption} without a caption` : ''}`)] : [], 'check', `${vc.n} pictures, all described`),
    mk('visual_numbers', 'Numbers in pictures come from the text', 'Every number in a picture is also in the reading or the sources.', vm.length ? [at(`not in the text: ${vm.slice(0, 5).join(', ')}`)] : [], 'check', 'All numbers found'),
    mk('core_length', 'Core part is short enough', 'The reading before “Pendalaman” is 700 to 1,000 words (about 5 minutes).', core < 700 || core > 1000 ? [at(`${core} words`)] : [], 'check', `${core} words`),
    mk('formula_explained', 'Formulas are explained', 'Each formula is followed by what each part means and a numbered calculation.', fe.unexplained ? [at(`${fe.unexplained} of ${fe.formulas} formula${fe.formulas === 1 ? '' : 's'} lack${fe.unexplained === 1 ? 's' : ''} a meaning list or a numbered calculation`)] : [], 'check', fe.formulas ? 'All explained' : 'No formulas'),
    mk('formula_math', 'Worked calculation adds up', 'The stated result of each formula example matches a recomputation within 0.5%.', fm.map((x) => at(`${x.f.name}: ${x.r.why}`)), 'fix', c.formulas.length ? 'All add up' : 'No formulas'),
  ];
}

/** `formatting` and `bold_density` for every student item (brief 08 reuses `formatting`). */
export function machineFormatChecks(items: { key: string; md: string; label: string; reading?: boolean; /** an app guide or an activity: file names and cell references may be in backticks */ code?: boolean }[]): Check[] {
  const f = items.flatMap((it) => {
    const h = formattingHits(it.md); if (it.code) h.backticks = 0; const bits = [h.backticks ? `${h.backticks} backtick${h.backticks > 1 ? 's' : ''}` : '', it.code && h.codeNumbers ? `${h.codeNumbers} number${h.codeNumbers > 1 ? 's' : ''} in code font` : '', h.latex ? 'LaTeX' : '', h.emoji ? 'emoji' : '', h.html ? 'HTML tags' : '', h.caps.length ? `capitals (${h.caps.slice(0, 2).join(', ')})` : ''].filter(Boolean);
    return bits.length ? [{ key: it.key, note: `${it.label}: ${bits.join(', ')}` }] : [];
  });
  const b = items.filter((it) => it.reading).flatMap((it) => { const n = boldDensity(it.md); return n ? [{ key: it.key, note: `${it.label}: ${n} paragraph${n > 1 ? 's' : ''} with more than one bold phrase` }] : []; });
  return [
    mk('formatting', 'No machine formatting', 'No backticks, LaTeX, emoji, HTML tags or ordinary words in capitals in what students read. App guides and activities may show file names, cells and formulas in code font, but never a number.', f, 'fix', 'Clean'),
    mk('bold_density', 'Calm emphasis in the reading', 'At most one bold phrase in a paragraph of the reading.', b, 'check', 'Within the limit'),
  ];
}

/** The figure files and the visuals data of a doc's week, used by the export. */
export const figureFiles = (doc: Pick<CourseDoc, 'content'>, week: number) => Object.values(doc.content[week]?.items ?? {}).flatMap((i) => (i.visuals ?? []).map((v) => v.file).filter((f): f is string => !!f));

/* ================================ the writer's format ================================ */

/** The fixed headings of a reading in each course language (the checks above read both). */
export const READING_HEADS = {
  id: { learn: 'Yang akan Anda pelajari', summary: 'Ringkasan', bridge: 'Sebelum menonton video', check: 'Cek pemahaman', example: 'Contoh langkah demi langkah', deepening: 'Pendalaman (opsional)', refs: 'Daftar pustaka', watch: 'Perhatikan di video' },
  en: { learn: 'What you will learn', summary: 'Summary', bridge: 'Before you watch the video', check: 'Check your understanding', example: 'Step-by-step example', deepening: 'Going deeper (optional)', refs: 'References', watch: 'Watch for' },
} as const;

/** The formula rule (brief 02 §3.4): reused by the guided activity and the video's worked example. */
export const FORMULA_RULE = `FORMULAS (only when this item teaches a calculation). For each formula, in this order:
1. One sentence with the business question it answers ("Berapa bulan lagi uang kas kita habis?").
2. The formula on its own line in plain notation, words for the variables: "Runway (bulan) = Saldo kas ÷ Burn rate bulanan". Use × ÷ − (never * / or LaTeX, never backticks).
3. A short list "Arti setiap bagian": each variable, its unit, and where to find it.
4. A numbered step-by-step calculation with real numbers, units shown, the result rounded the same way every time.
5. One sentence on how to read the result and which decision it supports.
6. One line on a common mistake to avoid.`;

/**
 * The reading format for the writer (brief 02 §3.2): built around the week's core concepts, a bridge into the video.
 * `videos` are the week's video items with their jobs, so "Sebelum menonton video" points at the right one.
 */
export function readingFormat(lang: 'id' | 'en', o: { videos: { title: string; job?: string }[]; concepts: number }): string {
  const h = READING_HEADS[lang]; const hasVideo = o.videos.length > 0;
  const n = o.concepts >= 2 ? o.concepts : 3;
  return `A reading of 700 to 1,000 words before the optional part, built around the week's ${n === 3 ? '2 or 3' : n} core concepts. Use exactly this structure; headings are plain words (no emoji, no numbering):
- After the "# " title, an opening of 60 to 120 words with no heading: a real situation from the sources (say where it comes from) or, when the sources have none, a short everyday story told plainly (a person, a small business, what happened; not opened with "Bayangkan …" / "Imagine …"). It makes the reader want to know the answer.
- "## ${h.learn}": one line for each core concept (a bullet list), so the reader sees the map of the reading.
- One "##" section for each core concept (2 or 3 sections, headed with the concept in plain words). Order inside a section: why it matters (context), the idea, one everyday analogy, then ONE small example from the sources with its numbers. At the first use of a term: the term in bold${lang === 'id' ? ', the English term the video says in brackets and italics' : ''}, then its meaning in its own short sentence. Introduce at most one new bold term per paragraph.
${hasVideo ? '' : `- "## ${h.example}" before the summary: the full worked case in numbered steps with numbers (this week has no video to show it).\n`}- "## ${h.summary}": 3 to 5 bullet points.
${hasVideo
    ? `- "## ${h.bridge}": one sentence on what the video shows that this reading did not (the video is "${o.videos[0].title}"${o.videos[0].job ? `, whose job is: ${o.videos[0].job}` : ''}), then 2 or 3 questions as a bullet list, each starting "${h.watch}: …". No answers here. Do not tell the video's worked case; the video does that.`
    : `- "## ${h.check}": 3 short questions, each answered in one sentence in the text.`}
- "## ${h.deepening}": only if the sources hold more worth reading: extra material, up to 400 words. Leave the heading out otherwise.
- "## ${h.refs}": lists only the provided sources.
Layout rules: an explanation is a paragraph of 2 to 4 sentences; three or more parallel things are a bullet list; steps are a numbered list. At most one bold phrase in a paragraph. Write numbers normally ("Rp12 juta", "35%"), never in backticks. Do not write picture lines: the pictures are added after you write.
${FORMULA_RULE}`;
}

/* ----------------- the course plan is not a student reference (QA 2026-12-07) ----------------- */

const escPlan = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const REFS_HEAD = /^##\s+(daftar pustaka|daftar referensi|referensi|references|reference list)\b.*$/im;
/**
 * Takes the lecturer's plan document out of the text students read: an inline citation "(<plan title>)" goes, a
 * reference line that names it goes. A reference list left empty shows the lecturer's chosen books as further reading
 * (titles only: they were not read, so they are not cited for any fact), or says there is no specific reference.
 * The lecturer's part is not touched. Before this, every reading of the QA run listed the plan as its reference.
 */
export function planRefsOut(md: string, o: { plan: string[]; further: string[]; lang: 'id' | 'en' }): string {
  const titles = o.plan.map((t) => t.trim()).filter((t) => t.length >= 8);
  const student = studentPart(md); const rest = md.slice(student.length);
  const any = titles.length ? new RegExp(titles.map(escPlan).join('|'), 'i') : null;
  const head = student.match(REFS_HEAD);
  if (!head && !any?.test(student)) return md;
  let body = head ? student.slice(0, head.index) : student;
  let refs = head ? student.slice(head.index! + head[0].length) : '';
  // inline: "(Plan)", "(Plan, 2026)", "(*Plan*)" right after a word, before the punctuation
  if (any) body = body.replace(new RegExp(String.raw`\s*\(\s*\*?(?:${titles.map(escPlan).join('|')})\*?(?:,\s*[^)]{0,30})?\)`, 'gi'), '');
  if (head) {
    // the reference section runs to the next "## " heading; one the writer left empty is filled the same way
    const next = refs.search(/^##\s/m); const after = next >= 0 ? refs.slice(next) : ''; let list = next >= 0 ? refs.slice(0, next) : refs;
    const lines = list.split('\n').filter((l) => !any?.test(l));
    if (lines.join('\n') === list && lines.some((l) => l.trim())) return `${body}${head[0]}${refs}${rest}`;
    const left = lines.filter((l) => l.trim()).length;
    if (!left) {
      const id = o.lang === 'id';
      list = o.further.length
        ? `${id ? 'Bacaan lanjutan pilihan dosen:' : 'Further reading chosen by your lecturer:'}\n\n${o.further.map((t) => `- *${t}*`).join('\n')}\n`
        : `${id ? 'Tidak ada rujukan khusus untuk bacaan ini.' : 'No specific references for this reading.'}\n`;
      refs = `\n\n${list}${after || rest ? '\n' : ''}${after}`;
    } else refs = `${lines.join('\n').replace(/\n{3,}/g, '\n\n')}${after}`;
  }
  return `${body}${head ? head[0] : ''}${refs}${rest}`;
}
