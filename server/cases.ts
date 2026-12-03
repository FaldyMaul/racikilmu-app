/**
 * Real cases for worked examples, found in the lecturer's own admitted references (never on the web).
 *
 * 1. Passages: every citeable reference is cut into pages ("[page N]" from PDFs) or blocks, and each passage is scored
 *    without AI: words of this video's topic, named organisations, numbers, and case words ("company", "pilot", …).
 * 2. One AI call reads the best passages and names up to 3 real cases (a named organisation, person or event the
 *    passage itself describes), each with facts and the exact words they come from.
 * 3. Every quote is checked word for word against the passage, and every number of a fact must be in its quote.
 *    Facts that fail are dropped; a case needs two checked facts. Nothing unchecked reaches the students.
 * The AI may also name well-known published cases that are NOT in the files (name and where published, no numbers),
 * so the lecturer knows which article or chapter to add.
 */
import { createHash } from 'node:crypto';
import type { CaseFinds, CaseSuggestion, CourseDoc, RealCase, VideoDoc } from '../shared/course.ts';
import { citeable } from '../shared/course.ts';
import { sourceText } from './admission.ts';
import { llmJson } from './fal.ts';
import { findItem, system } from './pipeline.ts';
import { ENV } from './util.ts';

export interface Passage { id: string; sourceId: string; source: string; where: string; text: string; score: number }
/** RACIKILMU_CASES_DEBUG=1 logs every fact that failed the word-for-word check (for QA). */
const DEBUG = ENV.RACIKILMU_CASES_DEBUG === '1';

const STOP = new Set('about above after again against also among because been before being below between both could does doing down during each from further have having here into itself just more most other over same should some such than that their them then there these they this those through under until very what when where which while will with would your yours week video lecture students student course using used learn learning'.split(' '));
const stem = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
const CASE_WORDS = /\b(case|company|companies|firm|startup|start-up|founded|founder|ceo|launched|pilot|customers?|clients?|revenue|sales|profit|bank|hospital|airport|government|agency|ministry|exhibit|example|for instance|study|deployed|implemented|adopted|tbk|pt\b|inc\.?|ltd|corp|gmbh|umkm|warung|toko|perusahaan|studi kasus)\b/gi;
const NUMS = /(\d[\d.,]*\s?(%|percent|persen|million|billion|juta|miliar|ribu|rp|usd|\$))|((rp|\$|usd)\s?\d[\d.,]*)|\b\d{2,}\b/gi;
/** Verbs of something that happened: a case, not a rule. */
const ACTS = /\b(tested|piloted|deployed|launched|implemented|introduced|reduced|increased|grew|fell|lost|saved|found|discovered|reported|measured|failed|succeeded|achieved|paid|raised|acquired|matched|probed|used|adopted|meningkat|menurun|menguji|meluncurkan|menerapkan)\b/gi;
const NAMES = /\b([A-Z][a-zA-Z&'’.-]{2,}(?:\s+(?:of|de|and|&)?\s?[A-Z][a-zA-Z&'’.-]{1,}){0,3})/g;

/** The words that say what this video is about. */
function topicWords(doc: CourseDoc, v: VideoDoc, focus: string): Set<string> {
  const f = findItem(doc, v.itemKey);
  const text = [v.title, f?.item.title, f?.item.description, ...(f?.item.outcomes ?? []), f?.week.title, focus, ...v.slides.filter((s) => s.block !== 'case').map((s) => s.title)].join(' ');
  return new Set(text.split(/[^A-Za-z0-9-]+/).filter((w) => w.length >= 4 && !STOP.has(w.toLowerCase())).map(stem));
}

/** Cut one reference into passages: PDF pages, or blocks of about 1,800 characters at paragraph breaks. */
function cutPassages(sourceId: string, source: string, text: string): Omit<Passage, 'score' | 'id'>[] {
  const out: Omit<Passage, 'score' | 'id'>[] = [];
  if (/\[page \d+\]/.test(text)) {
    for (const part of text.split(/(?=\[page \d+\])/)) {
      const m = part.match(/^\[page (\d+)\]\s*/); if (!m) continue;
      const body = part.slice(m[0].length).trim(); if (body.length >= 250) out.push({ sourceId, source, where: `p. ${m[1]}`, text: body });
    }
    return out;
  }
  const paras = text.split(/\n\s*\n/); let buf = ''; let k = 1;
  for (const p of paras) {
    if ((buf + '\n\n' + p).length > 1800 && buf.length >= 250) { out.push({ sourceId, source, where: `part ${k++}`, text: buf.trim() }); buf = ''; }
    buf += `\n\n${p}`;
  }
  if (buf.trim().length >= 250) out.push({ sourceId, source, where: `part ${k}`, text: buf.trim() });
  return out;
}

/** The best passages for this video, scored without AI (at most 2 per reference, about 16,000 characters). */
export function casePassages(doc: CourseDoc, v: VideoDoc, focus = '', max = 10): Passage[] {
  const topic = topicWords(doc, v, focus);
  const all: (Passage & { caseness: number })[] = [];
  const refs = doc.sources.filter(citeable).filter((x) => x.role !== 'app');
  const key = (t: string) => t.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '');
  // the same document twice (a PDF and its text extract, or one PDF under two names) counts once: the paged copy
  const same = (x: typeof refs[number], y: typeof refs[number]) => key(y.title) === key(x.title) || (!!x.words && x.words === y.words && (x.pages ?? 0) === (y.pages ?? 0));
  const keep = refs.filter((x) => !refs.some((y) => y !== x && same(x, y) && ((y.pages ?? 0) > (x.pages ?? 0) || ((y.pages ?? 0) === (x.pages ?? 0) && y.id < x.id))));
  for (const s of keep) {
    for (const p of cutPassages(s.id, s.title, sourceText(doc, s.id))) {
      const words = p.text.split(/[^A-Za-z0-9-]+/).map(stem);
      const hits = new Set(words.filter((w) => topic.has(w))).size;
      const names = new Set((p.text.match(NAMES) ?? []).filter((n) => !/^(The|This|That|These|Those|In|On|For|And|But|When|What|Where|How|Why|Figure|Table|Chapter|Page|Source|Note)$/.test(n))).size;
      const nums = (p.text.match(NUMS) ?? []).length; const cw = (p.text.match(CASE_WORDS) ?? []).length;
      const acts = (p.text.match(ACTS) ?? []).length;
      const caseness = Math.min(10, names * 0.6) + Math.min(6, nums * 0.5) + Math.min(10, cw * 1.2) + Math.min(8, acts * 1.5);
      const score = hits * 2 + caseness;
      all.push({ ...p, id: '', score, caseness });
    }
  }
  // most slots by topic + case signals; the last slots by case signals alone (a report in English for an Indonesian title)
  const byScore = [...all].sort((a, b) => b.score - a.score); const byCase = [...all].sort((a, b) => b.caseness - a.caseness);
  const order = [...byScore.slice(0, Math.ceil(max * 0.6)), ...byCase.slice(0, max), ...byScore];
  const per = new Map<string, number>(); const picked: Passage[] = []; const seen = new Set<string>(); let chars = 0;
  for (const p of order) {
    const k = `${p.sourceId}|${p.where}`; if (seen.has(k)) continue;
    if ((per.get(p.sourceId) ?? 0) >= 2 || picked.length >= max) continue;
    seen.add(k);
    const text = p.text.length > 1700 ? `${p.text.slice(0, 1700)} […]` : p.text;
    if (chars + text.length > 16_000) continue;
    per.set(p.sourceId, (per.get(p.sourceId) ?? 0) + 1); chars += text.length;
    picked.push({ id: `P${picked.length + 1}`, sourceId: p.sourceId, source: p.source, where: p.where, text, score: p.score });
  }
  return picked;
}

/** Text compared without case, quote styles, dashes, hyphenated line breaks or spacing. */
export const normText = (s: string) => s.toLowerCase().replace(/[‘’‛`]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―]/g, '-').replace(/-\s*\n\s*/g, '').replace(/[^\S\n]*\n[^\S\n]*/g, ' ').replace(/\s+/g, ' ').trim();
const WORDNUM: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19', twenty: '20', satu: '1', dua: '2', tiga: '3', empat: '4', lima: '5', enam: '6', tujuh: '7', delapan: '8', sembilan: '9', sepuluh: '10' };
/** Numbers in a text, with number words turned into digits. */
export const numbersIn = (s: string) => digitsOf(s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\b/gi, (w) => WORDNUM[w.toLowerCase()]));
/** A title that is really a file name or a code ("Preview 9781137270962 A29486848"): never read it aloud. */
export const looksLikeFile = (t: string) => /\d{6,}|_|\.(pdf|docx?|xlsx?|pptx?)$/i.test(t) || /^(preview|scan|img|doc|file|untitled)\b/i.test(t.trim());
/** A file name made readable: "large-language-model-starter-kit-IMDA" → "Large Language Model Starter Kit IMDA". */
export const prettyTitle = (t: string) => t.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_-]+/g, ' ').replace(/\s*\(\d+\)\s*$/, '').replace(/\s+/g, ' ').trim().replace(/\b([a-z])/g, (m) => m.toUpperCase());
const digitsOf = (s: string) => (s.match(/\d[\d.,]*/g) ?? []).map((x) => x.replace(/[.,](?=\d{3}\b)/g, '').replace(/[.,]$/, '').replace(',', '.'));

/** Find real cases for this video's worked example (one AI text call). */
export async function findRealCases(doc: CourseDoc, v: VideoDoc, focus = ''): Promise<CaseFinds> {
  const passages = casePassages(doc, v, focus);
  const f = findItem(doc, v.itemKey);
  if (!passages.length) return { at: new Date().toISOString(), focus, found: [], suggestions: [], searched: 0 };
  // a file name like "preview-9781137270962_A29486848" says nothing: the title is usually on the first pages
  const firstPages = [...new Set(passages.map((p) => p.sourceId))].map((sid) => ({ sourceId: sid, text: sourceText(doc, sid).replace(/\[page \d+\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 700) }));
  const j = await llmJson<{ cases: any[]; suggestions?: any[] }>(doc, {
    system: system(doc, 'the case researcher'),
    prompt: `Find REAL cases in the passages below for a worked example in the lecture video "${v.title}" (week ${v.week}).
What the video teaches: ${f?.item.description ?? v.title}${f?.item.outcomes.length ? ` (${f.item.outcomes.join(' / ')})` : ''}
${focus ? `The lecturer wants the example to show: ${focus}\n` : ''}
A real case is a NAMED organisation, team, person or product AND something it did or that happened to it, with a result, a measurement or a consequence, as the passage itself describes it (for example: "Changi Airport's virtual assistant was red-teamed across 6 content safety areas").
NOT a real case: a guideline, standard, framework, law or report by itself (but a named organisation applying it, and what happened, IS a case); a hypothetical ("imagine", "suppose", "a company might"); a made-up teaching scenario; a general statement or a list of recommendations.
Write "name", "summary", "setting", "why" and every fact "text" in English (quotes stay exactly as in the passage).
Return up to 3 cases, the best for this video first:
{"cases": [{"passage": "P3", "kind": "case" or "guidance", "document": "the document's title exactly as printed in its first page or in the passage (a book or report title, not a file name), or empty", "name": "max 6 words", "summary": "one sentence", "setting": "the physical place and things to draw, e.g. airport help desk, travellers, an app, servers", "why": "one sentence: why it teaches this video's idea", "facts": [{"text": "the fact in your words, max 15 words", "quote": "the exact words from the passage, copied character for character, 6-40 words"}]}],
 "suggestions": [{"name": "a well-known real published case on this topic that is NOT in the passages", "where": "the book or article where it is published", "why": "one sentence"}]}
Rules: 2-6 facts per case. Every number in a fact's "text" must appear in its "quote". Quotes are checked word for word against the passage: copy them exactly, do not shorten words inside a quote. Suggestions: up to 3, name and where published only, no numbers. If no passage describes a real case, return "cases": [].

FIRST PAGE OF EACH DOCUMENT (only to read the document's printed title for "document"):
${firstPages.map((x) => `[${x.sourceId}] ${x.text}`).join('\n')}

PASSAGES:
${passages.map((p) => `[${p.id}] ${p.source}, ${p.where}\n${p.text}`).join('\n\n')}`,
    maxTokens: 3500, temperature: 0.2,
  }, (x) => (!Array.isArray(x?.cases) ? 'cases missing' : null));

  const found: RealCase[] = [];
  for (const c of (j.cases ?? []).slice(0, 3)) {
    const p = passages.find((x) => x.id === String(c?.passage ?? '').trim()); if (!p) continue;
    if (String(c?.kind ?? 'case').toLowerCase() !== 'case') { if (DEBUG) console.log(`[cases] dropped guidance: ${c?.name}`); continue; }
    const hay = normText(p.text);
    const facts = (Array.isArray(c.facts) ? c.facts : []).map((x: any) => ({ text: String(x?.text ?? '').slice(0, 160), quote: String(x?.quote ?? '').trim().replace(/^["“]|["”]$/g, '') }))
      .filter((x: { text: string; quote: string }) => {
        const inFile = x.quote.length >= 12 && hay.includes(normText(x.quote));               // the quote is really in the file
        const q = new Set(numbersIn(x.quote)); const numsOk = numbersIn(x.text).every((d) => q.has(d)); // and its numbers are in the quote
        if (DEBUG && !(inFile && numsOk)) console.log(`[cases] dropped (${inFile ? 'number not in quote' : 'quote not in file'}): ${x.text} | "${x.quote}"`);
        return inFile && numsOk;
      })
      .map((x: { text: string; quote: string }) => ({ ...x, where: p.where }));
    if (facts.length < 2) continue;
    const name = String(c.name ?? '').slice(0, 60).trim() || 'Case';
    // the document's printed name, only when it really is printed in the file; else the file name made readable
    const printed = String(c.document ?? '').trim().replace(/^["“]|["”]$/g, '').slice(0, 90);
    const source = printed.length >= 4 && !looksLikeFile(printed) && normText(sourceText(doc, p.sourceId)).includes(normText(printed)) ? printed : prettyTitle(p.source);
    found.push({ id: `C${createHash('sha1').update(`${p.sourceId}|${name}`).digest('hex').slice(0, 8)}`, name, sourceId: p.sourceId, source, where: p.where,
      summary: String(c.summary ?? '').slice(0, 300), setting: String(c.setting ?? '').slice(0, 200), why: String(c.why ?? '').slice(0, 240), facts: facts.slice(0, 6), excerpt: p.text.slice(0, 2500) });
  }
  const suggestions: CaseSuggestion[] = (j.suggestions ?? []).slice(0, 3).map((x: any) => ({ name: String(x?.name ?? '').slice(0, 100), where: String(x?.where ?? '').slice(0, 160), why: String(x?.why ?? '').slice(0, 240) })).filter((x: CaseSuggestion) => x.name)
    // a suggested "case" must not carry numbers (they would come from the AI's memory, not from a file)
    .map((x: CaseSuggestion) => ({ ...x, why: x.why.replace(/\d[\d.,]*\s?%?/g, '').replace(/\s{2,}/g, ' ').trim() }));
  return { at: new Date().toISOString(), focus, found, suggestions, searched: passages.length };
}
