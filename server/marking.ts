/**
 * The marking of the written final parts (pilot-feedback brief 05): the AI writes a structured spec for every
 * answer field (ideas with accepted wordings, number forms, part credit, samples, feedback), and "Test the marking"
 * proves that the spec scores answers by meaning: six test answers per sub-question are written and marked with the
 * spec only (text calls, temperature 0 for the marking). The pure parts (cleaning, checks, rendering) are in
 * shared/marking.ts.
 */
import type { CourseDoc, FinalBranch, GradingPart, MarkingRow, MarkingTest } from '../shared/course.ts';
import { bandOk, cleanGrading, graderInstructions, keywordList, parseFields, partialIdeas, partProblems, renderPartMarking, specHash } from '../shared/marking.ts';
import { llmJson } from './fal.ts';
import { courseText, cut, system, termsFor } from './pipeline.ts';

/** What students were taught, week by week: the ideas a marking spec may use. */
function taughtText(doc: CourseDoc) {
  return (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek).map((w) => `Week ${w.week}: ${w.title}. ${w.question}${w.coreConcepts?.length ? ` Core ideas: ${w.coreConcepts.map((c) => `${c.name}${c.en ? ` (${c.en})` : ''}`).join('; ')}.` : ''}`).join('\n');
}

/**
 * Write the marking spec of a created part: one GradingPart per answer field of its student brief. When the first try
 * has problems (too few ideas or wordings, number forms that read as another value, points that do not add up), the
 * writer gets the list once and tries again; the spec with fewer problems is kept.
 */
export async function writeGrading(doc: CourseDoc, b: FinalBranch): Promise<GradingPart[]> {
  const fields = parseFields(b.markdown ?? '');
  if (!fields.length) return [];
  const lang = courseText(doc);
  const count = (g: GradingPart[]) => g.reduce((a, p) => a + partProblems(p).length, 0);
  const ask = async (problems?: string) => {
    const j = await llmJson<unknown>(doc, {
      system: system(doc, 'the marking designer (Asesor)', lang),
      prompt: `Write how each answer field of the "${b.label}" below is marked. People or an AI grader will mark by this spec, so it must score MEANING, never exact words. Students answered in the language of the course and may use everyday words, English terms, synonyms and any word order.
${b.format ? `Format: ${b.format}.\n` : ''}${b.notes ? `The lecturer's notes: ${cut(b.notes, 800)}\n` : ''}
For every answer field give:
- "ref": the field's label number exactly as listed ("1a").
- "minutes": whole minutes a student needs to read and answer it (the case included).
- "concepts": 2 to 4 ideas that earn marks. Each: "meaning" (one plain sentence of the idea, written as what a correct answer says), "accepted" (4 to 8 different ways a student may say it: synonyms, everyday words, the English term, with and without word endings; never one fixed sentence), "points" (the points of all ideas add up to the field's points), "required" (true for the one or two ideas an answer cannot pass without), "week" (the week of the course that taught the idea, from WEEKS).
- "numbers": only when the answer is or contains a number: "label", "value" (a plain number, no units or separators), "tolerance" (how far off still counts, in the same unit as the value, 0 when it must be exact), "unit", "acceptedForms" (at least 3 ways to write the SAME value that students use: "4–6", "4 sampai 6", "empat hingga enam", "Rp12,5 juta", "12.500.000"; every form that has digits must read as that value). A number format that differs from the key is never a mistake.
- "partialCredit": one or two plain sentences on how to give part marks (for example a right formula with a wrong calculation earns half).
- "notCredit": 2 to 4 things that earn nothing: a list of key words without reasoning, copying the case text, an idea stated without a reason.
- "examples": exactly three sample answers written like a real student, with their score: a full answer (score = the field's points), a partly correct one (about half), a weak one (at most 30% of the points, for example only key words), each with "why" (one sentence).
- "feedback": for EVERY idea, "conceptId" and "ifMissing": the sentence the student reads when that idea is missing ("Anda", the course language, kind, tells where to look, never gives the model answer away).
Use exactly the words on COURSE TERMS for every concept. Every idea must be something WEEKS 1-${doc.weeksCount - 1} taught. Never invent numbers: use only those in the brief.${problems ? `\n\nYOUR PREVIOUS SPEC HAD THESE PROBLEMS, fix every one: ${problems}` : ''}
Return JSON: {"parts": [{"ref": "1a", "minutes": 8, "concepts": [{"meaning": "...", "accepted": ["...", "...", "...", "..."], "points": 4, "required": true, "week": 3}], "numbers": [{"label": "...", "value": 750, "tolerance": 5, "unit": "cangkir", "acceptedForms": ["750", "750 cangkir", "tujuh ratus lima puluh"]}], "partialCredit": "...", "notCredit": ["..."], "examples": [{"answer": "...", "score": 10, "why": "..."}], "feedback": [{"conceptId": "K1", "ifMissing": "..."}]}]}
(The ideas are numbered K1, K2 … in the order you list them.)

ANSWER FIELDS (label, points, the question as the student reads it):
${fields.map((f) => `${f.ref} | ${f.points ?? 'points not stated'} points | ${f.question || '(see the brief)'}`).join('\n')}
The part is worth ${b.points} points in total.

COURSE TERMS and WEEKS:
${termsFor(doc, doc.weeksCount)}
${taughtText(doc)}

THE STUDENT BRIEF:
${cut(b.markdown ?? '', 9000)}`,
      maxTokens: Math.min(16_000, 1800 + fields.length * 1900), temperature: 0.3,
    }, (v: any) => (!Array.isArray(v?.parts) || !v.parts.length ? 'parts missing' : null));
    return cleanGrading(j, fields, b.points);
  };
  let best = await ask();
  const problems = best.flatMap((p) => partProblems(p).map((x) => `${p.ref}: ${x}`));
  if (problems.length) {
    const again = await ask(problems.slice(0, 12).join('; ')).catch(() => null);
    if (again && count(again) < count(best)) best = again;
  }
  return best;
}

/* ============================ "Test the marking" ============================ */

const KINDS: MarkingRow['kind'][] = ['paraphrase', 'synonyms', 'order', 'partial', 'stuffed', 'offtopic'];
/** The kinds a student-like writer is asked for: the key-word list is built from the spec itself, so it is always a list. */
const WRITTEN: MarkingRow['kind'][] = ['paraphrase', 'synonyms', 'order', 'partial', 'offtopic'];

/** A fixed shuffle (so the grader cannot read the kind from the order). */
const shuffled = <T,>(xs: T[], seed: number) => { const a = [...xs]; let s = seed || 1; for (let i = a.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Test answers of the kinds a student-like writer produces, as { kind: answer }. */
async function writeTestAnswers(doc: CourseDoc, b: FinalBranch, p: GradingPart, kinds: MarkingRow['kind'][]): Promise<Record<string, string>> {
  const lang = doc.language; const { keep, drop } = partialIdeas(p);
  const BRIEF: Record<string, string> = {
    paraphrase: `a fully correct answer, in your own words (do not reuse the wording of the accepted phrasings); it states EVERY idea of the key (${p.concepts.map((c) => c.id).join(', ')})`,
    synonyms: `a fully correct answer (EVERY idea of the key, ${p.concepts.map((c) => c.id).join(', ')}) that uses synonyms, everyday words or English terms, and writes every number in a different format than the key`,
    order: `a fully correct answer with EVERY idea of the key (${p.concepts.map((c) => c.id).join(', ')}), in a different order (start with the decision, then the reasons)`,
    partial: `a partly correct answer: it states ONLY ${keep.map((c) => c.id).join(' and ')} (${keep.map((c) => c.meaning).join('; ')}) and says nothing at all about ${drop.map((c) => `${c.id} (${c.meaning})`).join('; ') || 'any other idea'}; it must not hint at, imply or repeat the missing ideas`,
    offtopic: 'a confident, well-written answer about a different topic of the course that does not answer this question',
  };
  const gen = await llmJson<{ answers: { kind: string; answer: string }[] }>(doc, {
    system: system(doc, 'a student who answers questions in a course', courseText(doc)),
    prompt: `Write different answers to the question below, as different students might write them in the course language. Write what each kind asks for, nothing else.
${kinds.map((k) => `- "${k}": ${BRIEF[k]}`).join('\n')}
Answers of a normal student: plain, 2 to 6 sentences, no headings. Do not mention the kind.
Return JSON: {"answers": [{"kind": "${kinds[0]}", "answer": "..."}, ... one for each kind above]}

THE QUESTION: ${p.question || p.ref}

WHAT A CORRECT ANSWER CONTAINS (the key):
${renderPartMarking(p, lang)}

THE CASE AND THE QUESTIONS (for the facts):
${cut(b.markdown ?? '', 6000)}`,
    maxTokens: 3000, temperature: 0.7,
  }, (v) => (!Array.isArray(v?.answers) || kinds.some((k) => !v.answers.some((a: any) => a?.kind === k && String(a?.answer ?? '').trim())) ? 'one answer of each requested kind is needed' : null));
  return Object.fromEntries(kinds.map((k) => [k, String(gen.answers.find((a) => a.kind === k)!.answer).slice(0, 900)]));
}

/** Mark answers blind: the marker sees the marking guide and the answers in a fixed mixed order, never their kinds. */
async function markBlind(doc: CourseDoc, p: GradingPart, items: { kind: MarkingRow['kind']; answer: string }[]): Promise<MarkingRow[]> {
  const lang = doc.language;
  const order = shuffled(items.map((x, i) => ({ ...x, id: `A${i + 1}` })), 7 + p.ref.length);
  const marked = await llmJson<{ marks: { id: string; score: number; reason: string }[] }>(doc, {
    system: system(doc, 'a careful marker who marks by meaning', courseText(doc)),
    prompt: `${graderInstructions(lang)}

Mark each answer to this question with the marking guide. The answer is worth ${p.points} points at most; scores may use halves.
Return JSON: {"marks": [{"id": "A1", "score": 0, "reason": "one sentence: which ideas are there and which are missing"}]}

THE QUESTION: ${p.question || p.ref}

${renderPartMarking(p, lang)}

THE ANSWERS:
${order.map((o) => `${o.id}: ${o.answer}`).join('\n\n')}`,
    maxTokens: 2500, temperature: 0,
  }, (v) => (!Array.isArray(v?.marks) || order.some((o) => !v.marks.some((m: any) => String(m?.id) === o.id)) ? 'a mark for every answer is needed' : null));
  return items.map(({ kind, answer }) => {
    const o = order.find((x) => x.kind === kind && x.answer === answer)!; const m = marked.marks.find((x) => String(x.id) === o.id)!;
    const score = Math.max(0, Math.min(p.points, Math.round((Number(m.score) || 0) * 2) / 2));
    return { ref: p.ref, kind, answer, score, max: p.points, reason: String(m.reason ?? '').slice(0, 300), ok: bandOk(kind, score, p.points) };
  });
}

/** Six test answers for one part, marked with the spec only. A partly correct answer that came out too complete is replaced by the wording of one idea. */
async function testPart(doc: CourseDoc, b: FinalBranch, p: GradingPart): Promise<MarkingRow[]> {
  const written = await writeTestAnswers(doc, b, p, WRITTEN);
  const items = [...WRITTEN.map((kind) => ({ kind, answer: written[kind] })), { kind: 'stuffed' as const, answer: keywordList(p) }];
  let rows = await markBlind(doc, p, items);
  const partial = rows.find((r) => r.kind === 'partial');
  if (partial && !partial.ok && partial.score >= p.points * 0.8) {
    // the writer slipped a dropped idea back in (ideas that overlap do this) and the marker rightly gave full marks:
    // test the partial credit with the wording of the first kept idea alone, which says nothing of the others
    const only = partialIdeas(p).keep[0];
    if (only) { const [r] = await markBlind(doc, p, [{ kind: 'partial', answer: only.meaning }]); rows = rows.map((x) => (x.kind === 'partial' ? r : x)); }
  }
  return KINDS.map((k) => rows.find((r) => r.kind === k)!);
}

/** Test the marking of a part: every sub-question, six answers each. The lecturer can edit the spec and run it again. */
export async function testMarking(doc: CourseDoc, b: FinalBranch): Promise<MarkingTest> {
  const parts = b.grading ?? [];
  const rows: MarkingRow[] = [];
  // a few parts at a time
  for (let i = 0; i < parts.length; i += 3) rows.push(...(await Promise.all(parts.slice(i, i + 3).map((p) => testPart(doc, b, p)))).flat());
  return { at: new Date().toISOString(), hash: specHash(parts), rows, ok: rows.length > 0 && rows.every((r) => r.ok) };
}
