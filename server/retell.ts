/**
 * Made-up examples retold sentence by sentence (lessons of the Module 6 training copy, 2026-12-07). The writers are told
 * to tell a practice situation as a plain everyday story; a sentence that still says "fiktif", opens with "Bayangkan …"
 * or names a made-up business like a registered company goes back to the AI once. Each answer replaces its sentence only
 * when `retellProblem` finds nothing (same numbers, same Markdown, no label, a stand-in with its name); otherwise the
 * sentence stays and the pre-publish check lists it for the lecturer. One text call, made only when such a sentence is left.
 */
import type { CourseDoc, ItemType } from '../shared/course.ts';
import { MADE_UP_CHECKS, retellProblem, styleLeftovers, type TextLang } from '../shared/style.ts';
import { llmJson } from './fal.ts';
import { courseText, cut, system } from './pipeline.ts';

export interface Retold { markdown: string; changed: number; kept: number }
type Ask = (prompt: string) => Promise<{ sentences?: { n?: number; text?: string }[] }>;

/** The prompt for the sentences to retell (exported for the tests). */
export function retellPrompt(md: string, left: { sentence: string; why: string }[], lang: TextLang): string {
  const id = lang === 'id';
  return `Some sentences of this text present a practice example in a way students should not read. Retell each one.
RULES
- Tell the example plainly as an everyday story: a person, a small business, what happened. No "${id ? 'fiktif' : 'fictional'}", "${id ? 'hipotetis' : 'hypothetical'}" or similar label, and do not start with "${id ? 'Bayangkan' : 'Imagine'}".
- An invented business keeps the name the sentence already gives it, introduced once as a stand-in right after the words ${id ? '"sebut saja"' : '"let\'s call it"'}, without "PT" or "Tbk". Example: ${id ? '"PT Maju Tani adalah perusahaan fiktif yang menjual pupuk." → "Sebuah perusahaan, sebut saja Maju Tani, menjual pupuk."' : '"PT Maju Tani is a fictional company that sells fertiliser." → "A company, let\'s call it Maju Tani, sells fertiliser."'} Never take a name from this example.
- A label at the start keeps its bold or italics and loses only the label word: "**${id ? 'Contoh fiktif' : 'Fictional example'}.** …" → "**${id ? 'Contoh' : 'Example'}.** …".
- Keep every number exactly as written, every name, the Markdown marks (** and *) around the same words, and the list or heading start of the line.
- Add nothing the sentence does not say: no sector, city, product or detail. ${id ? 'Address the student as "Anda", never "kamu".' : 'Address the student as "you".'} One sentence in, one sentence (or two short ones) out, in ${id ? 'Bahasa Indonesia' : 'English'}.

SENTENCES
${left.map((l, i) => `${i + 1}. ${l.sentence}\n   (problem: ${l.why})`).join('\n')}

THE WHOLE TEXT, for context only:
${cut(md, 6000)}

Return JSON: {"sentences": [{"n": 1, "text": "the retold sentence"}]}`;
}

/**
 * Retell the made-up sentences that are left in `md`. `ask` is the AI call (the tests pass a fake). Never throws: on any
 * failure the text comes back as it was.
 */
export async function retellMadeUp(doc: CourseDoc, md: string, o: { type: ItemType; refText: string; ask?: Ask }): Promise<Retold> {
  const lang = courseText(doc) as TextLang;
  const left = styleLeftovers(md, { lang, terms: [], type: o.type, refText: o.refText }).filter((x) => MADE_UP_CHECKS.includes(x.check));
  if (!left.length) return { markdown: md, changed: 0, kept: 0 };
  const ask: Ask = o.ask ?? ((prompt) => llmJson(doc, { system: system(doc, 'the editor', courseText(doc)), prompt, maxTokens: 3000, temperature: 0.3 },
    (v) => (Array.isArray((v as { sentences?: unknown })?.sentences) ? null : 'sentences missing')));
  let j: Awaited<ReturnType<Ask>>;
  try { j = await ask(retellPrompt(md, left, lang)); } catch { return { markdown: md, changed: 0, kept: left.length }; }
  let out = md; let changed = 0;
  for (const s of j.sentences ?? []) {
    const l = left[Number(s.n) - 1]; const text = String(s.text ?? '').trim();
    if (!l || retellProblem(l.sentence, text, lang) || out.split(l.sentence).length !== 2) continue;
    out = out.replace(l.sentence, () => text); changed++;
  }
  return { markdown: out, changed, kept: left.length - changed };
}
