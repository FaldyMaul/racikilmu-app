/**
 * The style layer for every text students read or hear (pilot-feedback brief 01): the writing rules given to the
 * AI writers, plain-language checks that only count what the rules ask to avoid, the course term list helpers, and
 * the fact guard of the polish pass. Pure functions, no I/O; used by the server prompts and checks.
 *
 * Ported content (MIT licence; full licence texts in docs/THIRD_PARTY_NOTICES.md):
 *  - blader/humanizer, Copyright (c) 2025 Siqi Chen, commit a32f2440: patterns 1 (not X but Y), 2 (one-line closers),
 *    6 (forced triads), 8 (dashes), 12 (overused AI words), 19 (bold as decoration), 22 (chatbot residue) and the four
 *    editing steps of the polish pass;
 *  - nothinx/naskah-id, Copyright (c) 2026 nothinx, commit e18d574c, references/pola-ai.md: the Indonesian forms
 *    (AI-01 to AI-19), English calques, and the "weak alone" rule (a connector counts only when it repeats);
 *  - RamaAditya49/tutur, Copyright (c) 2026 Rama Aditya, commit d8252ea2,
 *    skills/tutur-humanizer/references/pattern-bank.md: openers, vague importance, bureaucratic padding, calques.
 * These signs are not proof that a text was machine-made (Wikipedia, "Signs of AI writing"); the rules say what to
 * write, and the checks only count. The aim is text students can follow, not hiding that it is AI-assisted.
 */
import type { Check, CourseTerm, ItemType } from './course.ts';
import { inventedLabels, storyOpeners, unbackedCompanies } from './qc.ts';

/** The language of the text being written (not of the course: narration is English in an Indonesian course). */
export type TextLang = 'id' | 'en';

/* =============================== writing rules =============================== */

/** Rules for Indonesian student text. Instructions in English for the model, examples in Indonesian. */
export const STYLE_ID = `STYLE FOR TEXT STUDENTS READ (Bahasa Indonesia)
Reader: a first-year student from any major who has never studied this topic. They should follow it after one read.
1. One idea per sentence: 12-18 words on average, never more than 30. Active voice. Paragraphs of 2-4 sentences.
2. Tone: a lecturer explaining in class: warm, direct, semi-formal. Call the student "Anda" every time, never "kamu", "kalian", "Saudara" or "-mu". No figurative language or idioms, no rhetorical questions in a row, no exclamation marks, no words in capitals for emphasis.
3. Terms: in a reading, the first time a term appears, write the Indonesian term, the original term once in brackets and italics, then the definition in its own short sentence and one short example, for example: "Arus kas (*cash flow*) adalah uang yang benar-benar masuk dan keluar dalam satu periode. Contohnya, ...". Never pack two definitions into one sentence. Activities, forums, polls and app guides do not define terms again (the reading and the glossary do): they use the term as it is. Always use exactly the same word for a concept (COURSE TERMS below). Keep a term in English only when COURSE TERMS marks it so (for example *startup*); then never translate it. Never invent a stiff word-for-word translation.
4. In a reading, give each core concept one everyday analogy of 1-2 sentences, introduced as an analogy ("Ibaratnya, ...").
5. Prefer examples from Indonesia: a real case from the sources first (files or web pages the lecturer chose), saying where it comes from; otherwise a short everyday story told plainly (a person, a small business, what happened; not opened with "Bayangkan ...", no real company names, no facts about the real world the sources do not give; an invented business is introduced once as a stand-in name, "sebut saja Kopi Senja", never as "PT … Tbk"). Never call an example "fiktif" or "simulasi".
6. Citations: author and year in brackets at the end of the sentence. Page numbers only in the reference list.
7. Plain Markdown: no backticks, no emoji, no LaTeX, no words in capitals, at most one bold phrase per paragraph, no bold label at the start of a list item ("- **Arus kas:** ..."). The one exception is a glossary: each entry starts with its term in bold, then the English term ("- **arus kas** (*cash flow*): ...").
WRITE LIKE A PERSON (these shapes make text feel machine-made):
8. State the point directly. Use "bukan X, melainkan Y" only when students really believe X. Never "lebih dari sekadar".
9. Do not end a paragraph with a sentence that repeats it ("Dengan demikian ...", "Secara keseluruhan ...", "Hal ini menunjukkan bahwa ...").
10. A list of three only when there really are three things.
11. No long dashes (— or –) in sentences: use a comma, a colon, brackets or a new sentence.
12. Direct Indonesian verbs, not English calques: "berperan" (not "memainkan peran"), "berlangsung" (not "mengambil tempat"), "untuk" (not "dalam rangka"), "memantau" (not "melakukan pemantauan"), "yang", "tempat" or "saat" (not "di mana" or "yang mana" as connectors).
13. Name the thing instead of "hal ini" or "berbagai aspek"; name the effect instead of "penting", "krusial" or "kunci".
14. No opening that fits any text ("Di era digital ...", "Tidak dapat dipungkiri ...", "Mari kita ...") and no chat leftovers ("Berikut adalah materi ...", "Semoga bermanfaat").
EXAMPLES (before -> after; the after keeps only the facts of the before):
- "Arus kas memainkan peran yang sangat krusial dalam keberlangsungan sebuah startup." -> "Startup yang kehabisan kas tidak bisa terus berjalan."
- "Persamaan ini bukan sekadar rumus, melainkan pernyataan bahwa setiap rupiah harus tercatat." -> "Persamaan ini menyatakan bahwa setiap rupiah harus tercatat."
- "Laba akrual dan kas—dua konsep yang sering tertukar—menentukan keputusan pendanaan." -> "Laba akrual dan kas sering tertukar. Keduanya menentukan keputusan pendanaan."
- "Dalam rangka melakukan pemantauan arus kas, di mana setiap transaksi harus dicatat, pemilik usaha perlu disiplin." -> "Untuk memantau arus kas, pemilik usaha perlu disiplin mencatat setiap transaksi."
- "- **Burn rate:** kecepatan startup menghabiskan kas setiap bulan." -> "- Burn rate adalah kecepatan startup menghabiskan kas setiap bulan."`;

/** Rules for English text students read or hear: easy English for an IELTS 6-7 listener (about CEFR B2, decision D9). */
export const STYLE_EN = `STYLE FOR ENGLISH TEXT STUDENTS READ OR HEAR
Reader or listener: an Indonesian first-year student from any major with IELTS 6-7 English (about CEFR B2).
1. Everyday words and short sentences: one idea per sentence, about 10-18 words. Active voice. Speak to the student as "you".
2. Keep every real term from the sources and COURSE TERMS exactly (for example "cash flow", "accrual accounting", "burn rate"), and explain each one in plain words the first time it appears. Never swap a real term for an easier word.
3. Use the common word when there is one: "use" not "utilise", "help" not "facilitate", "show" not "demonstrate", "about" not "approximately", "start" not "commence", "enough" not "sufficient", "so" not "consequently".
4. State the point directly. No "not X but Y" unless students really believe X; never "more than just".
5. Do not end a paragraph or slide by repeating it ("In conclusion", "Overall", "This shows that").
6. A list of three only when there really are three things. No long dashes. No bold label at the start of a list item, except in a glossary, where each entry starts with its term in bold.
7. Avoid these words: delve, crucial, pivotal, landscape, showcase, underscore, testament, tapestry, vibrant, meticulous, intricate, interplay, garner, bolster, enhance, valuable, enduring, robust (unless technical), align with, deep dive, additionally, key (as an adjective).
8. No exclamation marks, no words in capitals for emphasis, no idioms, no chat leftovers ("Great question", "I hope this helps", "Let's dive in").`;

/** Extra rule for narration that a voice speaks. */
export const SPEECH_EN = `FOR SPEECH (the voice reads the narration aloud): no dashes, no brackets, no slashes and no symbols the voice would read out; one breath per sentence.`;

/** The writing rules for the language of the text being written. */
export const styleBlock = (lang: TextLang) => (lang === 'id' ? STYLE_ID : STYLE_EN);

/** The short language line for roles that do not write student text themselves (plans, outlines, lecturer help). */
export const LANG_LINE: Record<TextLang, string> = {
  id: 'Students read Bahasa Indonesia: write every text students see in Bahasa Indonesia, even when a source is in English. Clear and semi-formal, for first-year undergraduates from any major. Call the student "Anda". Use an English term only where Indonesian practitioners say it in English (for example startup).',
  // QA 2026-12-07: with Indonesian sources, "Students read English" alone gave an English course an Indonesian week 1
  en: 'Students read English. Write every text students see in English (titles, headings, body text, questions, options, feedback), even when the SOURCES are in Indonesian: take their facts and say them in English (amounts too: "Rp12 million", not "Rp12 juta"). Clear, for undergraduates. Call the student "you".',
};

/**
 * Rules for Indonesian subtitles of the English narration: the facts of a translation in the words of a subtitle. A word
 * for word translation ran at 17 characters a second, too fast to read (the user, 8 December 2026).
 */
export const SUBTITLES_ID = `Translate each narration into natural Bahasa Indonesia subtitles. Keep every number, name, term and step; add nothing.
Students read these while they listen, so write as a subtitler does, not word for word: the fewest natural words, about as long as the English sentence and under 100 characters. Drop filler and a subject that was just named.
Short plain sentences, as a lecturer speaks in class. Call the student "Anda". No long dashes.
Numbers: write one to ten as words and anything above ten as digits (60 hari, Rp180 juta). Money and percentages are always digits.`;
/** What the subtitle translator does with terms, with and without a course term list. */
export const SUBTITLE_TERMS_RULE = {
  listed: 'A term that is not on the list: use the usual Indonesian word, with the English term in brackets only the first time it appears.',
  none: 'Use the usual Indonesian word for each term, with the English term in brackets only the first time it appears. Keep a word in English only where Indonesian practitioners say it in English (for example startup).',
};

/** The four editing steps of the polish pass (blader/humanizer "How to work", adapted). */
export const POLISH_STEPS = `1. Read the whole text and mark every sentence that breaks the STYLE rules: long sentences, stock phrases, "not X but Y" contrasts, closing sentences that repeat a paragraph, lists of three that are not really three, long dashes, English calques, vague words, bold labels on list items, words other than "Anda" for the student, and a word other than the one in COURSE TERMS for a concept.
2. Rewrite those sentences. Split long sentences. You may merge or reorder sentences within a paragraph. Keep every claim, explanation, example, step, question and list item: the result is about as long as the text (cut only filler). Do not add definitions to an activity, forum, poll or app guide.
3. Check your draft against the text: every number, money amount, percentage, year, citation (author, year), name, quoted text, picture and heading is still there and written exactly the same. A heading may only lose a dash. Keep the order of the sections. Add nothing that is not in the text.
4. Write the final version in Markdown, starting with the same "# " title. No comments before or after it.`;

/** The language and term list a course's checks use. */
export const textStyle = (doc: { language: string; terms?: CourseTerm[] }): { lang: TextLang; terms: CourseTerm[] } => ({ lang: doc.language === 'id-ID' ? 'id' : 'en', terms: doc.terms ?? [] });

/* ============================ phrase and pattern lists ============================ */

/** Stock phrases that fit any text (naskah-id AI-01..AI-12, tutur openers and vague importance, brief 01 §3.1). */
export const BANNED_PHRASES_ID: RegExp[] = [
  /\b(di|dalam) era digital\b/i, /\bseiring (dengan )?perkembangan zaman\b/i, /\bdi tengah pesatnya\b/i, /\bpada era modern ini\b/i,
  /\bdi tengah dinamika\b/i, /\blanskap\b/i, /\btidak dapat dipungkiri\b/i, /\bseperti yang kita ketahui bersama\b/i,
  /\bsudah menjadi rahasia umum\b/i, /\bperlu dicatat bahwa\b/i, /\bperlu diingat bahwa\b/i, /\bpenting untuk dipahami bahwa\b/i,
  /\bmari kita (selami|jelajahi|bahas)\b/i, /\bmemainkan peran (yang )?(sangat )?(penting|krusial|vital|kunci)\b/i,
  /\bmemegang peranan (yang )?(sangat )?(penting|krusial|vital)\b/i, /\bmerupakan aspek (yang )?krusial\b/i, /\bsangat vital\b/i,
  /\bkunci keberhasilan\b/i, /\bfondasi yang kokoh\b/i, /\bsecara holistik\b/i, /\bsinergi\b/i, /\bparadigma baru\b/i,
  /\bsolusi (yang )?inovatif\b/i, /\bpengalaman yang mulus\b/i, /\bmenjadi kian\b/i, /\btak ternilai\b/i,
  /\bdengan demikian,? dapat disimpulkan\b/i, /(^|[.!?]\s+)pada akhirnya,/im, /\blebih dari sekadar\b/i,
  /\bbukan sekadar\b[^.?!\n]{1,80}\bmelainkan\b/i,
];
/** English stock phrases (humanizer 12, 13, 22). */
export const BANNED_PHRASES_EN: RegExp[] = [
  /\bdelve\b/i, /\btapestry\b/i, /\btestament to\b/i, /\bpivotal\b/i, /\bin today's (fast-paced|digital|ever-changing) world\b/i,
  /\bit is important to note\b/i, /\blet's dive in\b/i, /\bdeep dive\b/i, /\bplays? a (crucial|key|pivotal|vital) role\b/i,
  /\bnavigat(e|ing) the (complex )?landscape\b/i, /\bunlock(s|ing)? the (power|potential)\b/i, /\bgame[- ]changer\b/i,
  /\bmore than just\b/i, /\bin conclusion\b/i,
];

/**
 * "Not X but Y" contrasts (humanizer 1, naskah-id AI-10): "bukan X, melainkan/tetapi Y", "tidak hanya/sekadar X,
 * tetapi Y", "lebih dari sekadar". A plain "tidak ..., tetapi ..." ("Anda boleh tidak setuju, tetapi jelaskan
 * alasannya") is ordinary Indonesian and is not counted. Narrower than the metrics tool's pattern, which stays as it
 * is so its numbers compare with the Module 6 baseline.
 */
const CONTRAST_RE = /\bbukan\s+(hanya\s+|sekadar\s+|cuma\s+|semata\s+)?[^.?!\n]{1,80}?\b(melainkan|tetapi|namun)\b|\btidak\s+(hanya|sekadar|cuma|semata)\b[^.?!\n]{1,80}?\b(melainkan|tetapi|namun)\b|\blebih dari sekadar\b|\bnot (just|only|merely)\b[^.?!\n]{1,60}?\bbut\b|\bnot [^.?!\n]{1,40}?, but\b/gi;
/** English calques and bureaucratic padding (naskah-id AI-05..AI-14, tutur): always flagged. */
const CALQUE_RE = /\bmemainkan peran\b|\bmengambil tempat\b|\byang mana\b|\bdalam rangka\b|\bguna melakukan\b|\bterkait dengan\b|\bmelakukan (pemantauan|koordinasi|optimalisasi|perbandingan|analisis|evaluasi|pengecekan|perhitungan)\b|\bmemberikan kontribusi\b|\bmenavigasi\b|\bberesonansi\b|\bmengorkestrasi\b|\bmengkurasi\b|\badalah penting untuk\b/gi;
/** Connectors that are fine alone and a tell when they repeat in one item (naskah-id "lemah bila sendirian"): [pattern, from the nth use]. */
const WEAK_CONNECTORS: [RegExp, number][] = [
  [/\bhal (ini|tersebut)\b/gi, 3], [/\bselain itu\b/gi, 3], [/\boleh karena itu\b/gi, 3],
  [/\bsecara keseluruhan\b/gi, 2], [/\bdengan kata lain\b/gi, 2], [/\bdalam hal ini\b/gi, 2],
];
/** List items that start with a bold label and a colon (humanizer 19). */
const BOLD_LABEL_RE = /^\s*(?:[-*]|\d+\.)\s+\*\*[^*\n]+?(?::\*\*|\*\*\s*:)/gm;
/** Chat leftovers anywhere in the text (humanizer 22). */
const CHAT_ANY_RE = /\bsemoga (bermanfaat|membantu)\b|\bsebagai (sebuah )?(model bahasa|AI|asisten AI)\b|\bI hope this helps\b|\bgreat question\b|\blet me know\b|\b(certainly|of course)!|\btentu, berikut\b|\btentu!/gi;
/** Chat leftovers that only count as the first or last line of an item ("Berikut adalah tiga langkah ..." is fine inside). */
const CHAT_EDGE_RE = /^(berikut (adalah|ini)|baik,? berikut|here is|here's|below is)\b/i;
/** Verbs that start an indirect question, after which "di mana" (where) is correct. */
const INDIRECT_Q = /\b(melihat|mengetahui|tahu|menunjukkan|menentukan|memahami|menjelaskan|bertanya|menanyakan|mencari|menilai|memeriksa|menandai|mengecek|menemukan|menelusuri|mengamati|mencatat|catat|lihat|tentukan|tunjukkan|perhatikan|jelaskan|tandai|cari)\s+di mana\b/i;
/** Ordinary words written in capitals for emphasis (acronyms such as UMKM or EBITDA are not flagged). */
const LOUD = new Set(['PENTING', 'JANGAN', 'WAJIB', 'HARUS', 'INGAT', 'PERHATIAN', 'CATATAN', 'SELALU', 'TIDAK', 'SANGAT', 'NOTE', 'IMPORTANT', 'NEVER', 'ALWAYS', 'MUST']);
/** Words ending in "-mu" that are not "your" (ilmu, bertemu, laba semu, meramu, bertamu, jamu ...). */
const MU_WORDS = ['ilmu', 'jamu', 'tamu', 'temu', 'ramu', 'jemu', 'semu'];

/* ================================ text helpers ================================ */

const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
/**
 * Words for a length limit: tokens with a letter or a digit. Markdown and formula symbols ("|", "|---|", "-", "#", "=",
 * "÷", "·") are not words (QA 2026-12-07: a guided activity of 419 words was counted as 476).
 */
export const countWords = (s: string) => s.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s: string) => s.toLowerCase().replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
const LECTURER_RE = /^##\s*(Catatan untuk dosen|Notes for the lecturer)\b/im;
const TAIL_RE = /^##\s*(Catatan untuk dosen|Notes for the lecturer|Daftar pustaka|Daftar referensi|Referensi|References|Reference list)\b/im;

/** What students see: everything before the lecturer's notes. */
export function studentPart(md: string) { const i = md.search(LECTURER_RE); return i >= 0 ? md.slice(0, i) : md; }
/**
 * The running text the polish pass may edit (body) and what stays exactly as it is (tail: the reference list and
 * the lecturer's notes, from the first of those headings to the end).
 */
export function splitForPolish(md: string) { const i = md.search(TAIL_RE); return i >= 0 ? { body: md.slice(0, i), tail: md.slice(i) } : { body: md, tail: '' }; }
const bodyOf = (md: string) => splitForPolish(md).body;
/** Lines of running prose: not headings, tables, quotes, list items or images (the rule of the metrics tool). */
const NOT_PROSE = /^\s*([#|>]|[-*]\s|\d+[.)]\s|!\[)/;
/** A formula line ("Runway = saldo kas ÷ burn rate"): maths, not a sentence. */
const isFormulaLine = (t: string) => /\s[=≈]\s/.test(t) && !/[.!?]["”)]?$/.test(t);
/**
 * Paragraphs of running prose (lines joined up to a blank line, a list, a table or a heading). A formula line is left
 * out and a label line ending in ":" ("Rumus runway:") stands alone. QA 2026-12-07: joining every prose line of an
 * item read three formulas and their labels as one 47-word "sentence".
 */
function proseUnits(md: string): string[] {
  const units: string[] = []; let cur: string[] = [];
  const flush = () => { if (cur.length) units.push(cur.join(' ')); cur = []; };
  for (const line of md.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || NOT_PROSE.test(line) || isFormulaLine(t)) { flush(); continue; }
    cur.push(t);
    if (t.endsWith(':')) flush();
  }
  flush();
  return units;
}
const sentencesOf = (md: string) => proseUnits(md).flatMap((u) => u.split(/(?<=[.!?])\s+/)).filter((s) => wordsOf(s) > 2);
/** Quoted words (from a source or a person in a case) and block quotes are not the writer's own voice. */
const withoutQuotes = (s: string) => s.replace(/^\s*>.*$/gm, ' ').replace(/“[^”\n]*”/g, ' ').replace(/"[^"\n]*"/g, ' ');
const ITALIC_RE = /(?<!\*)\*[^*\s][^*\n]*\*(?!\*)|(?<!_)_[^_\s][^_\n]*_(?!_)/g;
const wordRe = (w: string, flags = 'giu') => new RegExp(`(?<![\\p{L}\\d])${esc(w).replace(/\s+/g, '\\s+')}(?![\\p{L}\\d])`, flags);

/* ================================ measurements ================================ */

/** Average sentence length and the share of sentences over 30 words (running prose only). */
export function sentenceStats(md: string) {
  const lens = sentencesOf(bodyOf(md)).map(wordsOf);
  return { n: lens.length, avg: lens.length ? +(lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(1) : 0, over30pct: lens.length ? +((100 * lens.filter((x) => x > 30).length) / lens.length).toFixed(1) : 0 };
}

export function aiPhraseHits(md: string, lang: TextLang) {
  const t = withoutQuotes(bodyOf(md));
  return (lang === 'id' ? BANNED_PHRASES_ID : BANNED_PHRASES_EN).flatMap((re) => [...t.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))].map((m) => m[0].replace(/^[.!?\s]+/, '').trim()));
}

/** Italic terms that are not on the course term list, and how many words of text there are per such term. */
export function englishTermHits(md: string, terms: CourseTerm[], type?: ItemType) {
  let t = bodyOf(md);
  // a glossary lists the English term next to each bold term by design
  // (bold or not: "- arus kas (*cash flow*) adalah ..." is an entry too)
  if (type === 'glossary') t = t.replace(/\*\*[^*\n]+\*\*\s*\(\s*[*_][^*_\n]+[*_]\s*\)/g, ' ').replace(/^(\s*[-*]\s+[^(*\n]{1,80}?)\(\s*[*_][^*_\n]+[*_]\s*\)/gm, '$1');
  const known = new Set(terms.flatMap((x) => [x.term, x.en ?? '']).filter(Boolean).map(norm));
  const spans = [...t.matchAll(ITALIC_RE)].map((m) => m[0].slice(1, -1).trim()).filter((x) => !known.has(norm(x)));
  const words = wordsOf(t);
  return { spans, words, wordsPerTerm: spans.length ? Math.round(words / spans.length) : null };
}

/**
 * Words used for a concept other than the one on the term list: the English term in running text when students
 * read the Indonesian one (the first-use bracket "(*cash flow*)" is the allowed place), or the Indonesian word
 * when the term stays in English. In English text (narration) the English term is the right one and the Indonesian
 * word is the variant. Longer terms are matched first, so "cash" is not found inside "cash flow".
 */
/** "CAC" is the acronym of "Customer Acquisition Cost", "ARPU" of "Average Revenue per User". */
const isAcronymOf = (short: string, long: string) => /^[A-Z]{2,6}s?$/.test(short.trim()) && long.trim().split(/[\s-]+/).map((w) => w[0]?.toUpperCase()).join('') === short.trim().replace(/s$/, '');

export function termVariants(text: string, terms: CourseTerm[], lang: TextLang = 'id') {
  // an acronym and its full name are one word ("CAC" / "Customer Acquisition Cost"): neither is a variant
  const listed = terms.filter((x) => x.en && norm(x.en) !== norm(x.term) && !isAcronymOf(x.term, x.en) && !isAcronymOf(x.en, x.term));
  const pick = (x: CourseTerm) => (lang === 'en' || x.keepEnglish ? { allowed: x.en!, variant: x.term } : { allowed: x.term, variant: x.en! });
  const variants = new Set(listed.map((x) => norm(pick(x).variant)));
  // brackets are glosses ("arus kas (*cash flow*)", "pendapatan (revenue)") and an italic phrase that is not itself a
  // listed word is another term ("*matching cost and revenue*"): only words in the running text count
  let t = withoutQuotes(text).replace(/^#{1,6}\s.*$/gm, ' ').replace(/\([^()\n]{0,160}\)/g, ' ')
    .replace(/\*\*([^*\n]+)\*\*/g, (m, inner: string) => (variants.has(norm(inner)) ? inner : ' '.repeat(m.length)))
    .replace(ITALIC_RE, (m) => (variants.has(norm(m.slice(1, -1))) ? m.slice(1, -1) : ' '.repeat(m.length)));
  const out: { term: string; used: string; n: number }[] = [];
  const byLength = [...listed].sort((a, b) => Math.max(b.en!.length, b.term.length) - Math.max(a.en!.length, a.term.length));
  for (const x of byLength) {
    const { allowed, variant } = pick(x);
    const re = wordRe(variant);
    const n = (t.match(re) ?? []).length;
    if (n) out.push({ term: allowed, used: variant, n });
    t = t.replace(re, (m) => ' '.repeat(m.length)).replace(wordRe(allowed), (m) => ' '.repeat(m.length));
  }
  return out;
}

/** Exclamation marks (images "![" excluded) and ordinary words written in capitals. */
export function emphasisHits(md: string) {
  const t = bodyOf(md);
  const marks = (t.replace(/!\[/g, '').match(/!/g) ?? []).length;
  const loud = [...new Set([...t.matchAll(/\b\p{Lu}{4,}\b/gu)].map((m) => m[0]))].filter((w) => LOUD.has(w) || wordRe(w.toLowerCase(), 'u').test(t.replace(/\b\p{Lu}{4,}\b/gu, ' ')) && t.includes(w.toLowerCase()));
  return { marks, loud };
}

/** Forms of address other than "Anda" in the writer's own words (quotes from a source or a case are left out). */
export function addressHits(md: string) {
  const t = withoutQuotes(bodyOf(md));
  const hits = [
    ...[...t.matchAll(/\b(kamu|kalian)\b/gi)].map((m) => m[0]),
    ...[...t.matchAll(/\bSaudara\b/g)].map((m) => m[0]),
    ...[...t.matchAll(/\b[a-z]{3,}mu\b/g)].map((m) => m[0]).filter((w) => !MU_WORDS.some((x) => w.endsWith(x))),
  ];
  return [...new Set(hits)];
}

export function contrastCount(md: string) { const t = bodyOf(md); return { n: (t.match(CONTRAST_RE) ?? []).length, words: wordsOf(t) }; }

/** Long dashes in sentences; a dash between two numbers (2019–2023, 10–12) is a range and is fine. */
export function dashCount(md: string) {
  const t = bodyOf(md);
  let n = 0;
  for (const m of t.matchAll(/\s*[—–]+\s*|\s--\s/g)) { const a = t[m.index! - 1] ?? ''; const b = t[m.index! + m[0].length] ?? ''; if (!(/\d/.test(a) && /\d/.test(b))) n += 1; }
  return n;
}

export function boldLabelCount(md: string) { return (bodyOf(md).match(BOLD_LABEL_RE) ?? []).length; }

export function chatResidueHits(md: string, edges = true) {
  const t = studentPart(md);
  const hits = [...t.matchAll(CHAT_ANY_RE)].map((m) => m[0]);
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^#/.test(l));
  if (edges) for (const l of [lines[0], lines.at(-1)]) if (l && CHAT_EDGE_RE.test(l.replace(/^[-*>\s]+/, ''))) hits.push(l.slice(0, 40));
  return [...new Set(hits)];
}

/** English calques (always), "di mana" as a connector (not in a question), and connectors that repeat too often. */
export function calqueHits(md: string) {
  const t = withoutQuotes(bodyOf(md));
  // "yang mana" asks "which one" in a question ("termasuk kelompok yang mana?"); only the connector is a calque
  const inQuestion = (i: number) => /^[^.!?\n]*\?/.test(t.slice(i));
  const hits = [...t.matchAll(CALQUE_RE)].filter((m) => !(/^yang mana$/i.test(m[0]) && inQuestion(m.index!))).map((m) => m[0].toLowerCase());
  // "di mana" is right as a question, also an indirect one ("melihat di mana laba terbentuk")
  for (const s of sentencesOf(t)) if (!/\?\s*$/.test(s) && /\S\s+di mana\b/i.test(s) && !INDIRECT_Q.test(s)) hits.push('di mana');
  for (const [re, from] of WEAK_CONNECTORS) { const n = (t.match(re) ?? []).length; if (n >= from) hits.push(`${re.source.replace(/\\b|\(|\)|\|tersebut/g, '').replace(/ini$/, 'ini')} (${n}×)`); }
  return hits;
}

/* ================================== the checks ================================== */

/**
 * `contrastMd`: the text the "not X but Y" count reads when part of an item may use the shape by the rule (the
 * feedback on a wrong quiz option answers what the student believed); the rate is still per word of the whole item.
 */
export interface CheckItem { key: string; type: ItemType; md: string; label: string; contrastMd?: string }
type Failing = { key: string; note: string }[];
const mk = (id: string, name: string, what: string, failing: Failing, level: 'check' | 'fix', okText: string): Check => ({
  id, name, what, ok: !failing.length, level: failing.length ? level : 'ok',
  detail: failing.length ? failing.slice(0, 4).map((f) => f.note).join('. ') + (failing.length > 4 ? `. And ${failing.length - 4} more` : '') : okText,
  itemKeys: failing.map((f) => f.key),
});
const few = (xs: string[], n = 3) => [...new Set(xs)].slice(0, n).map((x) => `“${x}”`).join(', ');

/**
 * The plain-language checks of brief 01 for a set of written items (a week, or a quiz, a final brief, subtitles).
 * Indonesian text gets every check; English text skips the Indonesian-only ones (English terms, "Anda", calques).
 * Levels: "fix" blocks approval (address form, chat leftovers); all others are "check".
 */
export function languageChecks(items: CheckItem[], o: { lang: TextLang; terms: CourseTerm[]; short?: boolean }): Check[] {
  const id = o.lang === 'id';
  const out: Check[] = [];
  const each = (fn: (it: CheckItem) => string | null): Failing => items.flatMap((it) => { const note = fn(it); return note ? [{ key: it.key, note: `${it.label}: ${note}` }] : []; });

  out.push(mk('sentences', 'Sentences are short', 'On average 18 words or fewer, and at most 1 in 20 sentences over 30 words.', each((it) => {
    const s = sentenceStats(it.md); return s.n && (s.avg > 18 || s.over30pct > 5) ? `average ${s.avg} words, ${s.over30pct}% over 30` : null;
  }), 'check', 'All items have short sentences'));
  out.push(mk('ai_phrases', 'No stock AI phrases', 'Phrases that fit any text, like “Tidak dapat dipungkiri” or “memainkan peran penting”.', each((it) => {
    const h = aiPhraseHits(it.md, o.lang); return h.length ? few(h) : null;
  }), 'check', 'None found'));
  if (id) {
    out.push(mk('english_terms', 'English terms kept in check', 'At most one English term in italics per 40 words, not counting the course terms.', each((it) => {
      const h = englishTermHits(it.md, o.terms, it.type); return h.spans.length && h.words / h.spans.length < 40 ? `one every ${h.wordsPerTerm} words (${few(h.spans)})` : null;
    }), 'check', 'Within the limit'));
  }
  out.push(mk('terms_consistent', 'One term per concept', 'Each idea uses the word on the course term list, not a second word for it.', each((it) => {
    if (it.type === 'glossary') return null;
    const v = termVariants(bodyOf(it.md), o.terms, o.lang); return v.length ? v.slice(0, 3).map((x) => `“${x.used}” instead of “${x.term}”`).join(', ') : null;
  }), 'check', o.terms.length ? 'Every item uses the listed terms' : 'No course terms yet'));
  out.push(mk('emphasis', 'Calm emphasis', 'No exclamation marks and no ordinary words written in capitals.', each((it) => {
    const e = emphasisHits(it.md); return e.marks || e.loud.length ? [e.marks ? `${e.marks} exclamation mark(s)` : '', e.loud.length ? few(e.loud) : ''].filter(Boolean).join(', ') : null;
  }), 'check', 'Calm throughout'));
  if (id) {
    out.push(mk('address_form', 'Students are called “Anda”', 'No “kamu”, “kalian”, “Saudara” or “-mu” in the writer’s own words (quotes are left out).', each((it) => {
      const h = addressHits(it.md); return h.length ? few(h, 4) : null;
    }), 'fix', 'Always “Anda”'));
  }
  out.push(mk('contrast_pattern', 'Few “not X but Y” sentences', 'At most one “bukan X, melainkan Y” sentence per 600 words.', each((it) => {
    const c = { n: contrastCount(it.contrastMd ?? it.md).n, words: contrastCount(it.md).words };
    return c.n && (c.n * 600) / Math.max(1, c.words) > 1 ? `${c.n} in ${c.words} words` : null;
  }), 'check', 'Within the limit'));
  out.push(mk('dashes', 'No long dashes', 'Use a comma, a colon or a new sentence instead of — or –. A range such as 2019–2023 is fine.', each((it) => {
    const n = dashCount(it.md); return n ? `${n} dash${n > 1 ? 'es' : ''}` : null;
  }), 'check', 'None found'));
  if (id) {
    out.push(mk('calques', 'Plain Indonesian verbs', 'No English calques like “memainkan peran” or “dalam rangka”, no “di mana” as a connector, and no connector repeated in every paragraph.', each((it) => {
      const h = calqueHits(it.md); return h.length ? few(h, 4) : null;
    }), 'check', 'None found'));
  }
  out.push(mk('bold_labels', 'No bold labels on lists', 'List items do not start with a bold label and a colon.', each((it) => {
    // a glossary's entries are "**term**: meaning" by design (QA 2026-12-07: an English term without brackets was flagged)
    if (it.type === 'glossary') return null;
    const n = boldLabelCount(it.md); return n ? `${n} list item${n > 1 ? 's' : ''}` : null;
  }), 'check', 'None found'));
  out.push(mk('chat_residue', 'No chat leftovers', 'No “Semoga bermanfaat”, “Berikut adalah materi …” as an opening, or similar.', each((it) => {
    const h = chatResidueHits(it.md, !o.short); return h.length ? few(h) : null;
  }), 'fix', 'None found'));
  return out;
}

/** A sentence the language checks still flag after the polish, and what to do with it. */
export interface StyleLeft { check: string; sentence: string; why: string }
/**
 * What the language checks still find in one written item, sentence by sentence, for one more polish (QA 2026-12-07:
 * an app guide kept a "tidak hanya … tetapi juga" sentence). Only checks that fail on the item are listed, so an item
 * within the limits costs no extra call. Sentences of list items count too, except for the length (as in the check).
 */
export function styleLeftovers(md: string, o: { lang: TextLang; terms: CourseTerm[]; type: ItemType; refText?: string }): StyleLeft[] {
  const failing = new Set(languageChecks([{ key: 'x', type: o.type, md, label: 'x' }], { lang: o.lang, terms: o.terms }).filter((c) => c.level !== 'ok').map((c) => c.id));
  // a reading sentence with two bold terms packs two definitions (rule 3); the layout fix cannot split a sentence
  const twoBold = o.type === 'reading_material' ? sentencesOf(bodyOf(md)).filter((s) => (s.match(/(?<!\*)\*\*[^*\n]+?\*\*(?!\*)/g) ?? []).length >= 2) : [];
  // Module 6 lesson (2026-12-07): made-up examples labelled "fiktif", opened with "Bayangkan …" or named like registered
  // companies reached students in 33 items; such sentences now go back to the editor here, before anyone reads them
  const body = bodyOf(md);
  const madeUp = inventedLabels(body).length > 0 || storyOpeners(body).length > 0;
  const unbacked = o.refText === undefined ? [] : unbackedCompanies(body, o.refText);
  if (!failing.size && !twoBold.length && !madeUp && !unbacked.length) return [];
  const id = o.lang === 'id';
  const all = bodyOf(md).split(/\r?\n/).filter((l) => l.trim() && !/^\s*(#|\||!\[)/.test(l))
    .flatMap((l) => l.replace(/^\s*(?:[-*>]|\d+[.)])\s+/, '').split(/(?<=[.!?])\s+/)).map((s) => s.trim()).filter((s) => wordsOf(s) > 2);
  const out: StyleLeft[] = [];
  const add = (check: string, s: string, why: string) => { const had = out.find((x) => x.sentence === s); if (had) had.why += `; ${why}`; else out.push({ check, sentence: s, why }); };
  const contrast = new RegExp(CONTRAST_RE.source, 'i');
  if (failing.has('sentences')) for (const s of sentencesOf(bodyOf(md))) { const n = wordsOf(s); if (n > 30) add('sentences', s, `${n} words: split it into sentences of 10-18 words`); }
  for (const s of twoBold) add('bold_density', s, 'two terms in bold in one sentence: give each term its own sentence and keep both in bold');
  for (const s of all) {
    if (failing.has('contrast_pattern') && contrast.test(s)) add('contrast_pattern', s, id ? 'a "bukan X, melainkan Y" or "tidak hanya X, tetapi juga Y" shape: state the point directly' : 'a "not X but Y" shape: state the point directly');
    if (failing.has('calques') && calqueHits(s).length) add('calques', s, `an English calque (${calqueHits(s).join(', ')}): use the direct Indonesian word`);
    if (failing.has('dashes') && dashCount(s)) add('dashes', s, 'a long dash: use a comma, a colon or a new sentence');
    if (failing.has('ai_phrases') && aiPhraseHits(s, o.lang).length) add('ai_phrases', s, `a stock phrase (${aiPhraseHits(s, o.lang).join(', ')}): say the point plainly`);
    if (failing.has('address_form') && addressHits(s).length) add('address_form', s, 'call the student "Anda"');
    if (inventedLabels(s).length) add('invented_label', s, `calls the example made up (${[...new Set(inventedLabels(s))].join(', ')}): ${STORY_FIX[o.lang]}`);
    if (storyOpeners(s).length) add('story_opener', s, `opens a story with "${storyOpeners(s)[0]} …": ${STORY_FIX[o.lang]}`);
  }
  // the first sentence that names each such company is where it is introduced
  for (const name of unbacked) {
    const s = all.find((x) => x.replace(/[*_`]/g, '').includes(name.replace(/ Tbk$/, '')));
    if (s) add('stand_in', s, `"${name}" reads like a registered company, but none of the references names it: if the business is made up, introduce it once as ${id ? '"sebuah …, sebut saja <nama>, …"' : '"a …, let\'s call it <name>, …"'} (never "PT … Tbk"); if it is a real company, keep only what the references say about it`);
  }
  return out;
}

/** The checks of `styleLeftovers` that are about made-up examples (what `retellMadeUp` retells). */
export const MADE_UP_CHECKS = ['invented_label', 'story_opener', 'stand_in'];
const numbersOf = (s: string) => (s.match(/\d[\d.,]*\d|\d/g) ?? []).map((n) => n.replace(/[.,]$/, '')).sort();
/** Capitalised words that start no sentence: the names in a sentence ("PT", "Tbk" and the labels aside). */
function namesIn(s: string): string[] {
  const plain = s.replace(/[*_`"“”()[\]]/g, '');
  return [...plain.matchAll(/(^|[.!?:]\s+|\s)([A-Z][\p{L}\d'’&-]*)/gu)]
    .filter((m) => m[1] !== '' && !/[.!?:]/.test(m[1]) && !['PT', 'CV', 'Tbk'].includes(m[2]) && !inventedLabels(m[2]).length).map((m) => m[2]);
}
const wordsIn = (s: string) => new Set(s.replace(/[*_`"“”()[\]]/g, '').split(/[\s,.;:!?]+/));
/** Capitalised words a retelling may add: how a plain story starts or addresses the reader. */
const COMMON_CAPS = new Set(['Anda', 'Sebuah', 'Seorang', 'Ada', 'Contoh', 'Example', 'A', 'An', 'The', 'I']);
/**
 * Why a retold made-up sentence cannot replace the original (null: it can). The guards of the Module 6 training copy
 * rewrite (2026-12-07), where unguarded rewrites changed numbers, wrote "sebut saja" without a name, switched to "kamu"
 * or dropped the bold: the same numbers, the same Markdown marks and list prefix, no label or opener, "sebut saja" (or
 * "let's call it") once and followed by a name, the same way of addressing the reader, and about the same length.
 */
export function retellProblem(before: string, after: string, lang: TextLang): string | null {
  const a = after.trim(); const b = before.trim();
  if (!a || a === b) return 'unchanged';
  if (numbersOf(a).join('|') !== numbersOf(b).join('|')) return 'every number must stay exactly as written';
  const marks = (s: string) => [(s.match(/\*\*/g) ?? []).length, (s.match(/\|/g) ?? []).length, (s.match(/^\s*(?:[-*>]|\d+[.)]|#{1,6})\s/) ?? [''])[0].trim()].join('/');
  if (marks(a) !== marks(b)) return 'keep the Markdown (bold marks, table bars, the list or heading start) as it was';
  if (inventedLabels(a).length) return `still has a label (${inventedLabels(a).join(', ')})`;
  if (storyOpeners(a).length) return `still has the story opener "${storyOpeners(a)[0]}"`;
  const intro = lang === 'id' ? /sebut saja/gi : /let['’]?s call (?:it|her|him|them)/gi;
  const n = (a.match(intro) ?? []).length - (b.match(intro) ?? []).length;
  if (n > 1) return 'introduce the stand-in name once';
  if (n === 1 && !new RegExp(`${intro.source}\\s+["“*_]*[A-Z]`).test(a)) return 'a stand-in needs its name right after it ("sebut saja Kopi Senja")';
  // the names stay and none are added (live test 2026-12-08: "PT Kopi Nusantara" came back as the prompt's "Kopi Senja",
  // and "yang bergerak di bidang SaaS" was added)
  const lost = namesIn(b).filter((w) => !wordsIn(a).has(w));
  if (lost.length) return `keep the names as written (${lost.slice(0, 3).join(', ')})`;
  const added = namesIn(a).filter((w) => !wordsIn(b).has(w) && !COMMON_CAPS.has(w));
  if (added.length) return `add no names or facts (${added.slice(0, 3).join(', ')})`;
  const you = (s: string) => (s.match(lang === 'id' ? /\b(kamu|kalian|-mu)\b/gi : /\bthou\b/gi) ?? []).length;
  if (you(a) !== you(b)) return 'keep the way the text addresses the reader ("Anda")';
  const wa = a.split(/\s+/).length, wb = b.split(/\s+/).length;
  if (wa > wb * 1.8 + 6 || wa < wb * 0.5) return 'keep about the same length';
  return null;
}

/** How to retell a labelled made-up example: a plain everyday story whose numbers and names stay. */
const STORY_FIX: Record<TextLang, string> = {
  id: 'tell it as a plain everyday story without the label (no "fiktif", no "Bayangkan"); an invented business is introduced once as "sebut saja <nama>"; keep every number and name',
  en: 'tell it as a plain everyday story without the label (no "fictional", no "Imagine"); an invented business is introduced once as "let\'s call it <name>"; keep every number and name',
};

/**
 * Bold labels at the start of list items ("- **Option A:** …") lose their asterisks; no word changes (humanizer 19,
 * style rule 7). QA 2026-12-07: an English forum listed its options and its answer structure this way.
 */
export function unboldListLabels(md: string): string {
  return md.replace(/^(\s*(?:[-*]|\d+[.)])\s+)\*\*([^*\n]+?)(?::\*\*|\*\*\s*:)/gm, (_m, pre: string, label: string) => `${pre}${label}:`);
}

/** Several language checks folded into one row, for screens that already list many checks (a video plan). */
export function styleSummary(id: string, name: string, what: string, checks: Check[]): Check {
  const bad = checks.filter((c) => c.level !== 'ok');
  return {
    id, name, what, ok: !bad.length, level: bad.some((c) => c.level === 'fix') ? 'fix' : bad.length ? 'check' : 'ok',
    detail: bad.length ? bad.map((c) => `${c.name}: ${c.detail}`).join('. ') : 'Follows the style rules',
    itemKeys: [...new Set(bad.flatMap((c) => c.itemKeys ?? []))],
  };
}

/* ================================= term list ================================= */

/**
 * Terms from a glossary in the format the writer uses: "**Indonesian term** (*English term*)" and the explanation on the
 * same line or the next one. A list marker in front is allowed. Labels such as "**Contoh:**" are skipped.
 */
export function parseGlossaryTerms(md: string, week: number): CourseTerm[] {
  const lines = bodyOf(md).split(/\r?\n/);
  const out: CourseTerm[] = []; const seen = new Set<string>();
  lines.forEach((line, i) => {
    // "- **arus kas** (*cash flow*): ..." or, without the bold, a list item "- arus kas (*cash flow*) adalah ..."
    const m = line.match(/^\s*(?:[-*]\s+)?\*\*([^*\n]{1,80}?)\*\*\s*(?:\(\s*[*_]+([^*_\n]{1,80}?)[*_]+\s*\))?\s*[:–—-]?\s*(.*)$/)
      ?? line.match(/^\s*[-*]\s+([^(*:\n]{1,80}?)\s*\(\s*[*_]+([^*_\n]{1,80}?)[*_]+\s*\)\s*[:–—-]?\s*(.*)$/);
    if (!m) return;
    let term = m[1].trim().replace(/[:.]$/, '');
    // "Laba bersih" is capitalised only because it starts the line; acronyms (EBITDA, UMKM) stay as they are
    if (/^\p{Lu}\p{Ll}/u.test(term)) term = term[0].toLowerCase() + term.slice(1);
    if (!term || /:/.test(m[1]) || /^(contoh|catatan|ingat|analogi|definisi|example|note)\b/i.test(term)) return;
    let def = m[3].trim().replace(/^(adalah|merupakan|ialah|yaitu|is|are|means)\s+/i, '');
    if (!def) for (let k = i + 1; k < lines.length; k++) { const l = lines[k].trim(); if (!l) continue; if (/^(#|\s*(?:[-*]\s+)?\*\*)/.test(l)) break; def = l; break; }
    def = def.replace(/\s+/g, ' ');
    const first = def.match(/^.{20,}?[.!?](?=\s|$)/)?.[0] ?? def;
    const key = norm(term); if (seen.has(key)) return; seen.add(key);
    out.push({ term, ...(m[2] ? { en: m[2].trim() } : {}), definition: first.slice(0, 240), firstWeek: week });
  });
  return out;
}

/** Add new terms to the list; what the list already has (the lecturer's edits) wins, only empty fields are filled. */
export function mergeTerms(existing: CourseTerm[], incoming: CourseTerm[]): CourseTerm[] {
  const out = existing.map((x) => ({ ...x }));
  for (const t of incoming) {
    const hit = out.find((x) => norm(x.term) === norm(t.term) || (!!x.en && !!t.en && norm(x.en) === norm(t.en)));
    if (!hit) { out.push({ ...t }); continue; }
    if (!hit.en && t.en) hit.en = t.en;
    if (!hit.definition && t.definition) hit.definition = t.definition;
    hit.firstWeek = Math.min(hit.firstWeek, t.firstWeek);
  }
  return out;
}

/** Clean a term list sent by the browser: required fields, sensible lengths, one row per term. */
export function cleanTerms(raw: unknown, weeksCount: number): CourseTerm[] {
  const xs = Array.isArray(raw) ? raw : [];
  const out: CourseTerm[] = []; const seen = new Set<string>();
  for (const r of xs) {
    const term = String((r as CourseTerm)?.term ?? '').trim().slice(0, 80); if (!term || seen.has(norm(term))) continue;
    seen.add(norm(term));
    const en = String((r as CourseTerm)?.en ?? '').trim().slice(0, 80);
    const wk = Math.round(Number((r as CourseTerm)?.firstWeek));
    out.push({ term, ...(en ? { en } : {}), definition: String((r as CourseTerm)?.definition ?? '').trim().slice(0, 300), firstWeek: Number.isFinite(wk) ? Math.min(Math.max(1, wk), weeksCount) : 1, ...((r as CourseTerm)?.keepEnglish ? { keepEnglish: true } : {}) });
  }
  return out;
}

/** The terms a writer of this week must use: those met up to this week, this week's first. */
export function termsUpTo(terms: CourseTerm[], week: number) {
  return terms.filter((x) => x.firstWeek <= week).sort((a, b) => b.firstWeek - a.firstWeek).slice(0, 80);
}

/**
 * The term list as a prompt block, for Indonesian text, English narration, or the subtitle translator.
 * `definitions: false` (the writers and the editor of the week's pages, 8 December 2026): only the terms, not their
 * stored meanings. Given the meaning sentence, the reading, glossary and app guide of a later week each copied it word
 * for word, even when told not to; the reading and the glossary explain a term, the other pages use it.
 */
export function termsPrompt(terms: CourseTerm[], use: 'id' | 'en' | 'subtitles', o: { definitions?: boolean } = {}) {
  if (!terms.length) return '';
  if (use === 'en') {
    const xs = terms.filter((x) => x.en || x.keepEnglish);
    return xs.length ? `COURSE TERMS (say each idea with exactly this English term; explain it plainly the first time, in your own words: the meaning after the colon is for you, not to be copied):\n${xs.map((x) => `- ${x.en ?? x.term}${x.definition ? `: ${x.definition}` : ''}`).join('\n')}` : '';
  }
  if (use === 'subtitles') {
    const xs = terms.filter((x) => x.en);
    return xs.length ? `COURSE TERMS (translate each English term with exactly this word; a term marked "keep in English" stays in English):\n${xs.map((x) => `- ${x.en} -> ${x.keepEnglish ? `${x.en} (keep in English)` : x.term}`).join('\n')}` : '';
  }
  if (o.definitions === false) return `COURSE TERMS (use exactly these terms for these ideas, every time; a term from an earlier week was explained there: use it, with at most a short reminder in new words; define a term new this week at its first use, in your own words):\n${terms.map((x) => `- ${x.keepEnglish ? `${x.en ?? x.term} (keep in English, never translate)` : `${x.term}${x.en ? ` (${x.en})` : ''}`} [week ${x.firstWeek}]`).join('\n')}`;
  return `COURSE TERMS (use exactly these terms for these ideas, every time; define a term at its first use in this item if it is new this week. The meaning after the colon is for you: when you explain a term, say it in your own words, never copy that sentence):\n${terms.map((x) => `- ${x.keepEnglish ? `${x.en ?? x.term} (keep in English, never translate)` : `${x.term}${x.en ? ` (${x.en})` : ''}`}${x.definition ? `: ${x.definition}` : ''} [week ${x.firstWeek}]`).join('\n')}`;
}

/**
 * The term block for subtitles: only the listed terms these narrations say. A translator follows a short list; given
 * a whole course list (100+ terms) it skipped most of them (run C, brief 01).
 */
export function subtitleTerms(terms: CourseTerm[], narrations: string[]) {
  let text = narrations.join(' ');
  const used: CourseTerm[] = [];
  // longer terms first: "cash" inside "cash flow" is not a use of "cash"
  for (const t of terms.filter((x) => x.en).sort((a, b) => b.en!.length - a.en!.length)) {
    const re = wordRe(t.en!, 'giu');
    if (re.test(text)) { used.push(t); text = text.replace(wordRe(t.en!, 'giu'), (m) => ' '.repeat(m.length)); }
  }
  return termsPrompt(used, 'subtitles');
}

/* ======================= polish pass: the fact guard and dashes ======================= */

/** Facts a polish must not change: numbers, citations, names in the middle of a sentence, quotes, headings, images. */
export function factsOf(md: string) {
  const headings = new Set(md.split(/\r?\n/).filter((l) => /^#{1,6}\s/.test(l)).map((l) => headingKey(l)));
  const t = md.replace(/^\s*\d+[.)]\s+/gm, ' ').replace(/^#{1,6}\s.*$/gm, ' ');
  const numbers = new Set([...t.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => m[0]));
  const citations = new Set([...t.matchAll(/\(([^()\n]{0,80}?\p{Lu}[^()\n]{0,80}?,?\s\d{4}[a-z]?)\)/gu)].map((m) => m[1].replace(/\s+/g, ' ').trim()));
  const names = new Set([...t.matchAll(/(?<=[\p{Ll}\d,;]\s)\p{Lu}[\p{L}\d'’&-]+/gu)].map((m) => m[0]).filter((w) => w !== 'Anda'));
  const quotes = new Set([...t.matchAll(/“([^”\n]{8,})”|"([^"\n]{8,})"/g)].map((m) => (m[1] ?? m[2]).replace(/\s+/g, ' ').trim()));
  const images = new Set([...md.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)].map((m) => m[1]));
  return { numbers, citations, names, quotes, images, headings };
}
const headingKey = (l: string) => l.replace(/^#{1,6}\s+/, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** What the polished text lost compared with the draft (empty = every fact is still there, written the same way). */
export function lostFacts(draft: string, polished: string): string[] {
  const a = factsOf(draft); const b = factsOf(polished);
  const flat = polished.replace(/\s+/g, ' ');
  const lost: string[] = [];
  for (const n of a.numbers) if (!b.numbers.has(n)) lost.push(n);
  for (const c of a.citations) if (!flat.includes(c)) lost.push(`(${c})`);
  for (const n of a.names) if (!wordRe(n, 'u').test(polished)) lost.push(n);
  for (const q of a.quotes) if (!flat.includes(q)) lost.push(`“${q.slice(0, 40)}${q.length > 40 ? '…' : ''}”`);
  for (const i of a.images) if (!b.images.has(i)) lost.push(`picture ${i.split('/').pop()}`);
  for (const h of a.headings) if (!b.headings.has(h)) lost.push(`heading “${h}”`);
  return lost;
}

/** Whether to keep a polished text: it is not much shorter, and no fact was lost or changed. */
export function acceptPolish(draftBody: string, polishedBody: string): { ok: boolean; lost: string[]; why?: string } {
  if (!polishedBody.trim()) return { ok: false, lost: [], why: 'the edit came back empty' };
  if (wordsOf(polishedBody) < 0.6 * wordsOf(draftBody)) return { ok: false, lost: [], why: 'the edited text was much shorter than the draft' };
  const lost = lostFacts(draftBody, polishedBody);
  return lost.length ? { ok: false, lost, why: `the edit changed ${lost.length === 1 ? 'a fact' : `${lost.length} facts`}` } : { ok: true, lost: [] };
}

/**
 * Replace long dashes in sentences with a comma (in a heading, the first one with a colon). Ranges between numbers
 * (2019–2023) stay. Only the running text changes; the reference list and the lecturer's notes stay as they are.
 */
export function fixDashes(md: string) {
  const { body, tail } = splitForPolish(md);
  const fixed = body.split(/\r?\n/).map((line) => {
    if (/^\s*\|/.test(line)) return line;
    let first = /^#{1,6}\s/.test(line);
    const out = line.replace(/\s*(?:[—–]+|\s--\s)\s*/g, (m, i: number, s: string) => {
      const a = s[i - 1] ?? ''; const b = s[i + m.length] ?? '';
      if (/\d/.test(a) && /\d/.test(b)) return m;
      if (first) { first = false; return ': '; }
      return ', ';
    });
    return out.replace(/,\s*([,.;:!?)])/g, '$1').replace(/^(\s*(?:[-*]|\d+\.)?\s*), /, '$1');
  }).join(md.includes('\r\n') ? '\r\n' : '\n');
  return fixed + tail;
}
