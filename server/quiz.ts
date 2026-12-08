/**
 * Quizzes with AI (round 9): write questions under the quality rules of guide/prompts/05_1, review them
 * independently (a second call re-solves every question without the key), rewrite one question with the lecturer's
 * note, and improve only the questions a check or the review flagged. Used by the weekly quizzes and by a final
 * assessment part that is an auto-marked quiz.
 */
import type { Check, CourseDoc, Question, QuizSettings } from '../shared/course.ts';
import { balanceKeys, cleanQuestion, lengthHint, materialRefs, placeKey, planCounts, refsPrompt, type MaterialRef } from '../shared/quiz.ts';
import { studentPart } from '../shared/style.ts';
import { inventedLabels, quizStudentText, storyOpeners } from '../shared/qc.ts';
import { llmJson } from './fal.ts';
import { competencyName, courseText, cut, system, termsFor, weekSection } from './pipeline.ts';

/** The quality rules every question follows (05_1 "8 golden pillars", written for any subject). */
export const QUALITY_RULES = `QUALITY RULES (an independent reviewer checks every one; students must not be able to guess the answer):
1. The correct answer must not stand out. All options of a question have similar length (the longest at most 1.4 times the shortest), the same grammatical form and the same level of detail. The correct answer is NOT usually the longest or most precise option.
2. Every wrong option is a real misconception students have about THIS topic: a reversed formula or a near-miss number, a common-sense fallacy, two concepts confused, a calculation stopped one step early, a true statement that does not answer the question. Never silly, never obviously wrong. For each wrong option give "why": the misconception that makes it tempting and why it is wrong. For the correct option give "why": why it is right.
3. Never "all of the above", "none of the above" or "both A and B". No giveaway words (always, never, only) that appear only in wrong options. Do not repeat a key word of the question only in the correct option.
4. Easy questions check understanding of one idea (Bloom: Understand or Apply). Medium and hard questions are short realistic situations (a person, a small business, numbers from the materials) in which students apply, analyse or decide (Apply, Analyze, Evaluate). No plain definition recall such as "What is…" or "stands for".
5. Exactly one clearly best answer ("multi": 2 or 3 clearly correct of 4, at least one wrong), defensible from the materials. True/false statements are fully true or clearly false, never trick wording.
6. "explanation": 2-3 sentences on why the correct answer is right, without option letters ("This is right because…", never "Option B"); platforms shuffle the options.
7. Numbers only from the materials. Compute every answer exactly and show the short arithmetic in the explanation.
8. Write in the course language and follow the STYLE rules for the wording, with one exception: a question never defines a term or adds an analogy or example that gives the answer away. Use exactly the words on COURSE TERMS for every concept.
9. "feedback" on EVERY option (also true/false): one or two sentences for the student who picked it, in the course language, plain and kind, never blaming. Correct option: start with "Tepat." (English course: "Correct.") and say why it works. Wrong option: start with "Kurang tepat." (English course: "Not quite.") then say what that option gets wrong and what the right idea takes into account. No option letters. Do not copy "why": "why" is the note for the lecturer, "feedback" is what the student reads.
10. A question stands alone. Never write where something was taught: no "berdasarkan video", "menurut bacaan", "seperti di aplikasi", "pada modul", no author names or "dkk.", no title of a reading, video or app. Describe the situation instead. The "materialRef" says where students can read the idea again.
11. Short stems: at most 45 words for an easy question and at most 90 words for a scenario (two or three short sentences, then the question as the last sentence). One question per stem, no double negatives, everyday words.
12. No option is the only careful one. If one option says "tergantung", "sebaiknya mempertimbangkan" or "namun", at least one wrong option sounds just as careful and balanced.`;

export interface Bank {
  title: string;              // "the week 3 quiz", "the final online quiz"
  material: string;           // what students were taught
  competencies: string[];     // competency (part) ids the questions test
  idPrefix: string;           // "Q3." or "F."
  settings: QuizSettings;
  /** the week the bank tests (its course terms); a final quiz uses every week */
  week?: number;
  /** the headings of the materials a question can point back to (a final quiz: every week's) */
  refs: MaterialRef[];
}

function compList(doc: CourseDoc, ids: string[]) { return ids.map((c) => `${c} ${competencyName(doc, c)}`).join('; '); }

/** Write `n` (or the planned number of) questions for a bank. `avoid`: questions already there (not repeated). */
export async function writeQuestions(doc: CourseDoc, bank: Bank, notes?: string, only?: { count: number; difficulty?: Question['difficulty']; type?: Question['type'] }, avoid: Question[] = []): Promise<Question[]> {
  const p = planCounts(bank.settings);
  const want = only ? `${only.count} question${only.count > 1 ? 's' : ''}${only.difficulty ? `, ${only.difficulty}` : ''}${only.type ? `, type "${only.type}"` : ''}`
    : `exactly ${bank.settings.count} questions: ${p.easy} easy, ${p.medium} medium, ${p.hard} hard. Types: ${p.mc} "mc" (4 options, one correct), ${p.tf} "tf" (2 options: true, false in the course language; about half of them false), ${p.multi} "multi" (4 options, 2 or 3 correct). Spread the questions over the competency parts`;
  const total = only?.count ?? bank.settings.count;
  const j = await llmJson<{ questions: any[] }>(doc, {
    system: system(doc, 'the assessment designer (Asesor)', courseText(doc)),
    prompt: `Write ${bank.title}: ${want}.
Competency parts: ${compList(doc, bank.competencies)}.
${QUALITY_RULES}
${termsFor(doc, bank.week ?? doc.weeksCount)}
${refsPrompt(bank.refs, bank.week === undefined)}${notes ? `THE LECTURER'S NOTES AND TIPS (follow them where the rules allow):\n${cut(notes, 1500)}\n` : ''}${avoid.length ? `Do not repeat these existing questions:\n${avoid.map((q) => `- ${q.text.slice(0, 140)}`).join('\n')}\n` : ''}
Return JSON: {"questions": [{"type": "mc", "difficulty": "medium", "bloom": "Analyze", "competency": "${bank.competencies[0] ?? 'C1'}", "text": "...", "options": [{"text": "...", "correct": false, "why": "the misconception and why it is wrong (for the lecturer)", "feedback": "what the student reads after picking this"}, {"text": "...", "correct": true, "why": "why it is right (for the lecturer)", "feedback": "what the student reads after picking this"}], "explanation": "...", "materialRef": "a heading from the list${bank.week === undefined ? '", "materialWeek": 3' : '"'}}]}

MATERIALS:
${cut(bank.material, 16_000)}`,
    maxTokens: Math.min(16_000, 1800 + total * 640), temperature: 0.45,
  }, (v) => (!Array.isArray(v?.questions) || v.questions.length < Math.max(1, Math.ceil(total * 0.8)) ? `need ${total} questions` : null));
  const qs = j.questions.slice(0, total).map((q, i) => cleanQuestion(q, `${bank.idPrefix}${i + 1}`, bank.competencies, bank.competencies[0] ?? '', bank.refs));
  for (const q of qs) if (q.type === 'tf' && q.options.length === 2 && !q.options.some((o) => o.correct)) q.options[0].correct = true;
  return qs;
}

/**
 * Independent review (05_1 step 1-2): a second AI call solves every question WITHOUT the key and notes problems
 * (unclear stem, two defensible answers, weak or silly distractors, length or grammar cues, untaught content,
 * calculation errors). Where it chooses differently from the key, the question is flagged for the lecturer.
 */
export async function reviewQuestions(doc: CourseDoc, qs: Question[], material: string) {
  if (!qs.length) return;
  const j = await llmJson<{ reviews: { id: string; answer: string[]; issues?: string[]; guessable?: string; guessWhy?: string }[] }>(doc, {
    system: system(doc, 'an independent assessment reviewer who did not write these questions'),
    prompt: `Solve every question below yourself, using only the materials. You do not see the answer key.
Then note problems a careful reviewer would report: the question is unclear; more than one option is defensible; a wrong option is silly or easy to rule out; the correct option stands out by length, detail or grammar; the question tests something not in the materials; a calculation is wrong. Keep each note short and in the course language. No problem: "issues": [].
Also answer for every question: could a student who has NOT studied pick the right answer from the wording alone (the longest or most careful option, a word repeated from the question, an odd one out, a pattern)? "guessable": "yes" or "no", and when "yes" a short "guessWhy" in the course language.
Return JSON: {"reviews": [{"id": "Q1.1", "answer": ["C"], "issues": [], "guessable": "no", "guessWhy": ""}]} ("answer": the option letters you think are correct; "multi" may have several).

QUESTIONS:
${qs.map((q) => `${q.id} (${q.type === 'multi' ? 'choose all that apply' : q.type === 'tf' ? 'true or false' : 'one answer'}): ${q.text}\n${q.options.map((o) => `  ${o.id}. ${o.text}`).join('\n')}`).join('\n\n')}

MATERIALS:
${cut(material, 12_000)}`,
    maxTokens: Math.min(8000, 600 + qs.length * 200), temperature: 0.1,
  }, (v) => (!Array.isArray(v?.reviews) ? 'reviews missing' : null));
  const at = new Date().toISOString();
  for (const r of j.reviews) {
    const q = qs.find((x) => x.id === String(r.id)); if (!q) continue;
    const answer = (Array.isArray(r.answer) ? r.answer : [r.answer]).map((x) => String(x).trim().toUpperCase().slice(0, 1)).filter(Boolean).sort();
    const key = q.options.filter((o) => o.correct).map((o) => o.id).sort();
    const guessable = /^y/i.test(String(r.guessable ?? ''));
    const label = doc.language === 'id-ID' ? 'Bisa ditebak dari kata-katanya saja' : 'Could be guessed from the wording alone';
    const notes = (r.issues ?? []).map((x) => String(x).slice(0, 240)).slice(0, 4);
    if (guessable) notes.push(`${label}${(r as any).guessWhy ? `: ${String((r as any).guessWhy).slice(0, 200)}` : ''}`);
    q.review = { answer, agrees: answer.join() === key.join(), notes, at, ...(guessable ? { guessable: true } : {}) };
  }
}

/** Rewrite one question, following the lecturer's note (and fixing what was flagged). Keeps its id, level and part. */
export async function rewriteQuestion(doc: CourseDoc, bank: Bank, q: Question, note: string, flags: string[] = []): Promise<Question> {
  const j = await llmJson<{ question: any }>(doc, {
    system: system(doc, 'the assessment designer (Asesor)', courseText(doc)),
    prompt: `Rewrite this quiz question${note ? ` following the lecturer's note: "${cut(note, 600)}"` : ''}.${flags.length ? ` Fix these problems: ${flags.join('; ')}.` : ''}
Keep the type "${q.type}", the level "${q.difficulty}" and the competency part ${q.competency} (${competencyName(doc, q.competency)}) unless the note says otherwise.
${QUALITY_RULES}
${termsFor(doc, bank.week ?? doc.weeksCount)}
${refsPrompt(bank.refs, bank.week === undefined)}Return JSON: {"question": {"type": "${q.type}", "difficulty": "${q.difficulty}", "bloom": "...", "competency": "${q.competency}", "text": "...", "options": [{"text": "...", "correct": true, "why": "...", "feedback": "..."}], "explanation": "...", "materialRef": "a heading from the list"${bank.week === undefined ? ', "materialWeek": 3' : ''}}}

THE QUESTION NOW:
${JSON.stringify(asJson(q))}

MATERIALS:
${cut(bank.material, 10_000)}`,
    maxTokens: 2200, temperature: 0.4,
  }, (v) => (!v?.question?.text || !Array.isArray(v?.question?.options) ? 'question missing' : null));
  const out = cleanQuestion(j.question, q.id, bank.competencies, q.competency, bank.refs);
  keepPosition(q, out);
  return { ...out, difficulty: j.question.difficulty ? out.difficulty : q.difficulty };
}

/** Improve only the questions with flags (not the ones the lecturer edited). Returns the ids that changed. */
export async function refineQuestions(doc: CourseDoc, bank: Bank, qs: Question[], flagsOf: (q: Question) => string[]): Promise<string[]> {
  const todo = qs.filter((q) => !q.edited && flagsOf(q).length);
  if (!todo.length) return [];
  const j = await llmJson<{ questions: any[] }>(doc, {
    system: system(doc, 'the assessment designer (Asesor)', courseText(doc)),
    prompt: `Improve these quiz questions. For each, fix the listed problems and keep the id, type, level and competency part. Keep the same correct idea unless the review shows the key was wrong.
${QUALITY_RULES}
${termsFor(doc, bank.week ?? doc.weeksCount)}
${refsPrompt(bank.refs, bank.week === undefined)}Return JSON: {"questions": [{"id": "Q1.1", "type": "mc", "difficulty": "medium", "bloom": "...", "competency": "...", "text": "...", "options": [{"text": "...", "correct": true, "why": "...", "feedback": "..."}], "explanation": "...", "materialRef": "a heading from the list"${bank.week === undefined ? ', "materialWeek": 3' : ''}}]}

QUESTIONS AND THEIR PROBLEMS:
${todo.map((q) => `${q.id} [${q.type}, ${q.difficulty}, ${q.competency}] problems: ${[...flagsOf(q), ...(q.review?.notes ?? []), q.review && !q.review.agrees ? `the reviewer chose ${q.review.answer?.join(', ')} instead of the key` : ''].filter(Boolean).join('; ')}
${JSON.stringify(asJson(q))}`).join('\n\n')}

MATERIALS:
${cut(bank.material, 10_000)}`,
    maxTokens: Math.min(14_000, 900 + todo.length * 950), temperature: 0.35,
  }, (v) => (!Array.isArray(v?.questions) ? 'questions missing' : null));
  const changed: string[] = [];
  for (const raw of j.questions) {
    const i = qs.findIndex((x) => x.id === String(raw?.id)); if (i < 0 || qs[i].edited) continue;
    const old = qs[i]; qs[i] = cleanQuestion(raw, old.id, bank.competencies, old.competency, bank.refs); keepPosition(old, qs[i]); changed.push(qs[i].id);
  }
  return changed;
}

/** A question as the AI sees it when it rewrites or improves it (the student text, the lecturer notes, the pointer back). */
const asJson = (q: Question) => ({ text: q.text, options: q.options.map((o) => ({ text: o.text, correct: o.correct, why: o.why, feedback: o.feedback })), explanation: q.explanation, materialRef: q.materialRef, materialWeek: q.materialWeek });
/** A rewritten question keeps the place of its correct answer, so the other questions and the key sequence stay as they are. */
function keepPosition(old: Question, nq: Question) {
  const at = old.options.findIndex((o) => o.correct);
  if (old.type === 'mc' && nq.type === 'mc' && old.options.length === 4 && nq.options.length === 4 && old.options.filter((o) => o.correct).length === 1 && at >= 0) placeKey(nq, at);
}

/** What a week's quiz is written from: the week's reading and glossary (student text only), or its part of the curriculum. */
export function weekMaterial(doc: CourseDoc, week: number) {
  const w = doc.outline?.weeks.find((x) => x.week === week); const cw = doc.content[week];
  return cw ? Object.entries(cw.items).filter(([k]) => ['reading_material', 'glossary'].includes(w?.items.find((i) => i.key === k)?.type ?? '')).map(([, v]) => cut(studentPart(v.markdown), 9000)).join('\n\n') : weekSection(doc, week);
}
/** The places in a week's materials (or in the whole course's) a question can point back to. */
export const weekRefs = (doc: CourseDoc, week?: number): MaterialRef[] => (week !== undefined ? materialRefs(doc, week) : (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek).flatMap((w) => materialRefs(doc, w.week)));
/** The whole course's taught material, shortened (for a final online quiz). */
export function courseMaterial(doc: CourseDoc) {
  return (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek).map((w) => `## Week ${w.week}: ${w.title}\n${cut(weekMaterial(doc, w.week), 2400)}`).join('\n\n');
}
export { balanceKeys };

/** The checks whose flags the writer fixes by itself right after writing (one extra pass; the lecturer can still improve more by hand). */
const AUTO_FIX = ['longest', 'nuance', 'refs', 'stem_length', 'feedback', 'absolute', 'length'];
/**
 * A question whose stem, options, feedback or explanation calls its example made up or opens it with "Bayangkan …"
 * (Module 6 lesson 2026-12-07: 7 of its quiz questions did). The pre-publish check reports it too; this fixes it first.
 */
export function madeUpFlag(q: Pick<Question, 'text' | 'explanation' | 'options'>): string[] {
  const t = quizStudentText(q);
  return inventedLabels(t).length || storyOpeners(t).length
    ? ['The example is worded as made up: tell the situation plainly as an everyday story, without "fiktif"/"fictional" or "Bayangkan"/"Imagine"; an invented business is introduced once as "sebut saja <nama>" ("let\'s call it <name>"). Keep every number and what makes the correct answer correct.']
    : [];
}

/** One automatic pass over the questions the wording rules flag (brief 04). Returns the ids that changed. Positions of the correct answers stay. */
export async function autoRefine(doc: CourseDoc, bank: Bank, qs: Question[], checksOf: () => Check[]): Promise<string[]> {
  const checks = checksOf();
  // a length flag carries this question's real lengths and a target band (QA 2026-12-07: the general rule alone was not followed)
  const flagged = (q: Question) => [...checks.filter((c) => AUTO_FIX.includes(c.id) && c.level !== 'ok' && c.itemKeys?.includes(q.id))
    .map((c) => { const h = c.id === 'longest' || c.id === 'length' ? lengthHint(q) : undefined; return `${c.name}: ${c.what}${h ? ` Here ${h}.` : ''}`; }), ...madeUpFlag(q)];
  if (!qs.some((q) => !q.edited && flagged(q).length)) return [];
  const changed = await refineQuestions(doc, bank, qs, flagged).catch(() => [] as string[]);
  if (changed.length) await reviewQuestions(doc, qs.filter((q) => changed.includes(q.id)), bank.material).catch(() => undefined);
  return changed;
}
