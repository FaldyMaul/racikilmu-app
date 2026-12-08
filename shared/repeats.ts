/**
 * Text copied between the pages of a week (pilot feedback, 8 December 2026: "Text repeated between pages", 8 words in a
 * row on two pages of a week, was 5% in the new system and 0-4% in Modules 6-11). Almost all of it was the glossary
 * giving the reading's definitions word for word, because the writer was told to. A page may use the same terms; it
 * should not copy another page's sentences. Pure functions, no I/O.
 */
import { splitForPolish } from './style.ts';

/** Words a run is made of: lower case, letters and digits only. */
const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The runs of `n` or more words in a row that text `a` shares with text `b`, joined into phrases (in `a`'s order). */
export function sharedPhrases(a: string, b: string, n = 6): string[] {
  const ta = flat(a).split(' ').filter(Boolean); const tb = ` ${flat(b)} `; const out: string[] = []; let run: string[] = [];
  for (let i = 0; i < ta.length; i++) {
    const hit = i + n <= ta.length && tb.includes(` ${ta.slice(i, i + n).join(' ')} `);
    if (hit) run = run.length ? [...run, ta[i + n - 1]] : ta.slice(i, i + n);
    else if (run.length) { out.push(run.join(' ')); run = []; }
  }
  if (run.length) out.push(run.join(' '));
  return out;
}

/** The scorecard's length of a copied run: 8 words in a row. */
export const COPY_RUN = 8;

/**
 * The running text students read on a page: without headings (a title may name another page), the reference list (a
 * source is meant to be cited the same way everywhere) and the lecturer's notes.
 */
export function proseOf(md: string): string {
  return splitForPolish(md).body.split(/\r?\n/).filter((l) => !/^\s*#{1,6}\s/.test(l)).join('\n');
}

/** A glossary entry's meaning and example: the line after "- **term** (*English*):" (the term itself may repeat). */
export function glossaryMeanings(md: string): { term: string; meaning: string }[] {
  const out: { term: string; meaning: string }[] = [];
  for (const line of proseOf(md).split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s+\*\*([^*\n]{1,80}?)\*\*\s*(?:\([^)\n]*\))?\s*[:–—-]?\s*(.+)$/);
    if (m) out.push({ term: m[1].trim().replace(/[:.]$/, ''), meaning: m[2].trim() });
  }
  return out;
}

/** Glossary meanings that copy 8 or more words in a row from the reading. */
export function glossaryCopies(readingMd: string, glossaryMd: string): { term: string; phrase: string }[] {
  const reading = proseOf(readingMd);
  return glossaryMeanings(glossaryMd).flatMap(({ term, meaning }) => sharedPhrases(meaning, reading, COPY_RUN).map((phrase) => ({ term, phrase })));
}

export interface RepeatPage { key: string; label: string; /** what students read: headings and the glossary's term names left out by the caller */ text: string }
/**
 * `repeated_text`: the pairs of pages of a week that share 8 or more words in a row, and the share of all 8-word runs
 * of the week that stand on two pages (the scorecard measure, here without headings and the week overview).
 */
export function weekRepeats(pages: RepeatPage[], n = COPY_RUN): { share: number; pairs: { a: RepeatPage; b: RepeatPage; phrases: string[] }[] } {
  const grams = pages.map((p) => { const w = flat(p.text).split(' ').filter(Boolean); const s = new Set<string>(); for (let i = 0; i + n <= w.length; i++) s.add(w.slice(i, i + n).join(' ')); return s; });
  const count = new Map<string, number>(); for (const s of grams) for (const g of s) count.set(g, (count.get(g) ?? 0) + 1);
  let all = 0; let rep = 0; for (const s of grams) for (const g of s) { all++; if ((count.get(g) ?? 0) > 1) rep++; }
  const pairs: { a: RepeatPage; b: RepeatPage; phrases: string[] }[] = [];
  for (let i = 0; i < pages.length; i++) for (let j = i + 1; j < pages.length; j++) {
    if (![...grams[i]].some((g) => grams[j].has(g))) continue;
    pairs.push({ a: pages[i], b: pages[j], phrases: sharedPhrases(pages[i].text, pages[j].text, n) });
  }
  return { share: all ? rep / all : 0, pairs };
}
