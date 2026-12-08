/**
 * The final assessment parts (round 9), shaped after the week-8 outputs of Modules 7-11:
 *  - case study (M9, M10): instructions, how to answer, the case with data, 3-4 questions with sub-questions and
 *    points; lecturer guide with key concepts, model answers, what an excellent answer adds, common mistakes;
 *  - capstone project (M8): purpose, tasks or milestones, deliverables, rules; lecturer guide with what a strong
 *    project shows, pitfalls, defence questions, moderation notes;
 *  - spoken interview (M9): student brief; examiner pack with role, opening question, question bank with probes,
 *    strong-answer signs and red flags;
 *  - enrichment assessment (M7, M11): a stretch task, or an auto-marked online quiz (same writer and checks as the
 *    weekly quizzes).
 * Every part has a student brief (markdown) and a lecturer-only guide (never in the student package), a rubric and
 * checks. The lecturer's format and notes steer it; real cases from the references are offered for case studies.
 */
import type { CourseDoc, FinalBranch, FinalKind, ItemType } from '../shared/course.ts';
import { minutesAllowed, needsGrading, renderGuide, specHash } from '../shared/marking.ts';
import { testMarking, writeGrading } from './marking.ts';
import { QUIZ_DEFAULTS } from '../shared/course.ts';
import { balanceKeys, cleanSettings, finalChecks, isQuizFormat, quizChecks, quizContext } from '../shared/quiz.ts';
import { llmJson } from './fal.ts';
import { courseText, curriculumText, cut, refTextOf, syncFinalWeek, system, termsFor } from './pipeline.ts';
import { retellMadeUp } from './retell.ts';
import { textStyle } from '../shared/style.ts';
import { unlabelHeadings } from '../shared/qc.ts';
import { casePassages } from './cases.ts';
import { autoRefine, courseMaterial, reviewQuestions, weekRefs, writeQuestions } from './quiz.ts';

export { finalChecks, isQuizFormat };

const SHAPE: Record<FinalKind, { student: string; guide: string; rubric: string }> = {
  case_study: {
    student: `# <title>
## Instructions: at most six short lines. The time allowed written as "Waktu: N menit" (N between 45 and 120), individual or team, that the work is OPEN BOOK (students may use their notes and the materials), that every answer is written on the web in the answer field under its question (nothing to upload, no other program), use of AI tools and sources, academic honesty.
## How to answer: a short answer pattern (state your judgement; support it with evidence from the case and a course concept or framework; end with a decision or recommendation), with one two-sentence example of the pattern.
## The case: at most 250 words: background in one or two short paragraphs, then ONE small Markdown table (at most 8 rows) with the data the questions need.
## Questions: 2 or 3 questions, never more. Each starts "### Question N: <title> (<points> points)", has "Case context" (1-2 sentences for this question) and at most 2 sub-questions (a), (b). Directly under EACH sub-question comes its own answer field on a line of its own, exactly in this form: "**<ANSWER LABEL> 1a** (<points> <POINTS WORD> · ≈ 80-120 <WORDS WORD>): <one short instruction>". The sub-question points add up to the question's points. Move from diagnosing to evaluating to deciding (Analyze, Evaluate, Create); tie each to concepts or frameworks taught in weeks 1-7. A question applies an idea to the case: it never asks students to recall a video, a reading or an app.
## Marks: a table of the questions and their points.`,
    guide: `Lecturer only, notes to go with the marking spec (the key ideas, ideal answers and accepted wordings are generated from the spec, do not repeat them): "What an excellent answer adds" (per question); "Common mistakes" (per question); "Marking notes" (partial credit, moderation between markers).`,
    rubric: '4-6 criteria (for example diagnosis, use of course concepts, evidence and numbers, decision and justification, communication)',
  },
  capstone_project: {
    student: `# <title>
## Purpose: what the project proves about the student, in two sentences.
## Your task: 3 to 5 numbered parts (milestones). Each part has: its purpose (one line); 2 to 5 numbered steps; the form of the result with a one-line example of a good result; the criteria in one line; and its own answer field on a line of its own, exactly in this form: "**<ANSWER LABEL> 1** (<points> <POINTS WORD>): <one short instruction>". Under the field, the ANSWER TEMPLATE: the headings the student fills in, each heading with a one-line prompt and, in italics, a one-line example of a good entry. The part points add up to the part's points.
## How to hand in: <HAND-IN RULE>
## Timeline: milestones by week (dates for the lecturer to fill in as [date]).
## Rules: team or individual work, AI tools and sources, academic honesty, late work.
## How it is marked: the criteria in plain words.`,
    guide: `Lecturer only, notes to go with the marking spec (the key ideas and accepted wordings are generated from the spec, do not repeat them): "What a strong project shows" for each part; "Common pitfalls"; "Questions to ask in feedback or a defence" (6-10, tied to the course competencies); "Marking and moderation notes".`,
    rubric: '4-6 criteria tied to the project parts and the competencies',
  },
  spoken_interview: {
    student: `# <title>
## What happens: length, one-to-one or recorded, who asks (a role such as an investor, a manager or a client).
## Topics you will be asked about: tied to the weeks.
## How to prepare: what to bring, how to practise.
## How it is marked: the criteria in plain words.`,
    guide: `Lecturer only, the examiner's pack: "Role and setting" (the examiner's persona and the situation, like a role-play); "Opening question"; "Question bank": for each competency area a main question, two follow-up probes, "A strong answer includes" and "Red flags"; "Timing and scoring" (how to run 10-15 minutes and score while listening).`,
    rubric: '3-5 criteria (for example understanding, use of evidence and numbers, reasoning under follow-up questions, communication)',
  },
  enrichment_assessment: {
    student: `# <title>
## Purpose: how it stretches beyond the core course (optional or required, as the lecturer says), in two sentences.
## Instructions: the time allowed written as "Waktu: N menit", open book, and that every answer is written on the web in its answer field (nothing to upload).
## The task: 1 to 3 numbered tasks. Each has its purpose (one line), 2 to 4 numbered steps, the form of the answer with a one-line example, and its own answer field on a line of its own, exactly in this form: "**<ANSWER LABEL> 1** (<points> <POINTS WORD> · ≈ 100-150 <WORDS WORD>): <one short instruction>". The points add up to the part's points. A task applies an idea; it never asks students to recall a video, a reading or an app.
## How it is marked: the criteria in plain words.`,
    guide: `Lecturer only, notes to go with the marking spec (the key ideas and accepted wordings are generated from the spec, do not repeat them): "What an excellent response adds"; "Common weaknesses"; "Feedback prompts" for the lecturer.`,
    rubric: '3-5 criteria',
  },
};
const QUIZ_SHAPE = {
  student: `# <title>
## What it is: an auto-marked online quiz, the number of questions, the time allowed and the number of attempts.
## What it covers: the weeks and competency areas.
## How it is marked: points per question, how the result is used.`,
  guide: `Lecturer only: "How the questions map to the competency areas"; "How to use the results" (as a diagnostic: which areas need support, which students need remediation).`,
};

/** Create one part (one AI call; an online quiz adds the questions and their independent review). */
export async function generateFinalBranch(doc: CourseDoc, b: FinalBranch) {
  const comps = doc.design?.competencies ?? [];
  const quiz = isQuizFormat(b);
  const lang = doc.language;
  const written = needsGrading(b, quiz);
  const handIn = b.fileHandIn
    ? 'The lecturer chose a FILE hand-in: every milestone is handed in as exactly ONE file (say which kind), and its field line starts with "**' + (lang === 'id-ID' ? 'Berkas' : 'File') + ' 1**" instead of the answer label.'
    : 'Every answer is written on the web in the answer field of its part. There is nothing to upload and no other program (no Word, no PDF, no second form).';
  const shape0 = quiz ? { ...QUIZ_SHAPE, rubric: '' } : SHAPE[b.kind];
  const shape = { ...shape0, student: shape0.student.replace('<HAND-IN RULE>', handIn).replace(/<ANSWER LABEL>/g, lang === 'id-ID' ? 'Jawaban' : 'Answer').replace(/<POINTS WORD>/g, lang === 'id-ID' ? 'poin' : 'points').replace(/<WORDS WORD>/g, lang === 'id-ID' ? 'kata' : 'words') };
  const weeksText = (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek).map((w) => `Week ${w.week}: ${w.title}: ${w.question}`).join('\n');
  // real cases from the lecturer's references (no AI, no web): offered for case studies and projects
  const real = ['case_study', 'capstone_project'].includes(b.kind)
    ? casePassages(doc, { id: 'FINAL', week: doc.weeksCount, itemKey: '', title: `${doc.title} final ${b.label}`, slides: [] } as never, comps.map((c) => c.title).join(' '), 3) : [];
  const others = doc.final.branches.filter((x) => x.selected && x.kind !== b.kind).map((x) => `${x.label} (${x.points} points${x.format ? `, ${x.format}` : ''})`);
  const j = await llmJson<{ markdown: string; guide: string; rubric?: { criterion: string; weight: number; levels: string[] }[]; competencies: string[]; outcomes?: string[]; timeAllowed?: number }>(doc, {
    system: system(doc, 'the assessment designer (Asesor)', courseText(doc)),
    prompt: `Create the "${b.label}" part of the week ${doc.weeksCount} final assessment, worth ${b.points} of 100 course points. It uses only what weeks 1-${doc.weeksCount - 1} taught (no new lessons).${others.length ? ` The final assessment also has: ${others.join('; ')}: do not repeat what they assess; they may refer to each other (for example an interview about the capstone).` : ''}
${b.format ? `FORMAT chosen by the lecturer: ${b.format}. Build the task, the hand-in${quiz ? '' : ' and the rubric'} for this format.\n` : ''}${b.notes ? `THE LECTURER'S NOTES AND TIPS (follow them): ${cut(b.notes, 1500)}\n` : ''}
LANGUAGE: write the student brief AND the lecturer guide in ${doc.language === 'id-ID' ? 'Bahasa Indonesia' : 'English'}, including every heading: translate the section names below${doc.language === 'id-ID' ? ' (for example "Petunjuk", "Cara menjawab", "Kasus", "Pertanyaan 1: … (N poin)", "Rekap nilai", "Yang membuat jawaban sangat baik", "Kesalahan umum", "Jawaban 1a")' : ''}. Use exactly the words on COURSE TERMS for every concept; the student brief does not define terms or give hints that answer a question.
${termsFor(doc, doc.weeksCount)}
STUDENT BRIEF ("markdown", Markdown, with exactly these sections):
${shape.student}
${written ? 'NOTES FOR THE LECTURER' : 'LECTURER GUIDE'} ("guide", Markdown, never shown to students):
${shape.guide}
${quiz ? 'No rubric: the quiz is auto-marked ("rubric": []).' : `RUBRIC ("rubric"): ${shape.rubric}; weights add up to 100; each has 4 levels "Excellent: …", "Good: …", "Adequate: …", "Needs work: …" describing what the work shows at that level.`}
"competencies": the competency area ids this part really assesses (${comps.map((c) => `${c.id} ${c.title}`).join('; ')}). "outcomes": 2-3 measurable outcomes in the student language, each starting with a verb.
Never invent statistics, citations or company facts.${real.length ? ` If one of the REAL CASE PASSAGES below fits, base the case on it: use only its facts and cite the document and page in the case. Otherwise write a realistic situation, told plainly as a short everyday story (never labelled "fictional", never opened with "Imagine…", no real company names).` : ' Write any case as a realistic situation, told plainly as a short everyday story (never labelled "fictional", never opened with "Imagine…", no real company names).'}
Return JSON: {"markdown": "...", "guide": "...", ${written ? '"timeAllowed": 60, ' : ''}"rubric": [{"criterion": "...", "weight": 25, "levels": ["Excellent: …", "Good: …", "Adequate: …", "Needs work: …"]}], "competencies": ["C1"], "outcomes": ["..."]}

WEEKS:
${weeksText}
${real.length ? `\nREAL CASE PASSAGES FROM THE LECTURER'S REFERENCES:\n${real.map((p) => `[${p.source}, ${p.where}]\n${cut(p.text, 1600)}`).join('\n\n')}\n` : ''}
SOURCES: curriculum document (assessment parts):
${cut(curriculumText(doc, 200_000).split(/asesmen|assessment|capstone|ujian/i).slice(1).join(' … ').slice(0, 12_000) || curriculumText(doc, 12_000), 12_000)}`,
    maxTokens: 10_000, temperature: 0.4,
  }, (v) => (typeof v?.markdown !== 'string' || typeof v?.guide !== 'string' || (!quiz && !Array.isArray(v?.rubric)) ? 'markdown, guide and rubric are required' : null));
  // a label left in a heading, a table head or on a line of its own goes (Module 6 lesson 2026-12-07); no other word changes
  b.markdown = unlabelHeadings(j.markdown); b.guide = j.guide;
  // a sentence still worded as made up is retold once (one text call, only when one is left; guarded, see server/retell.ts)
  b.markdown = (await retellMadeUp(doc, b.markdown, { type: b.kind as ItemType, refText: refTextOf(doc) })).markdown;
  b.guideNotes = written ? j.guide : undefined;
  b.timeAllowed = written ? ((Number(j.timeAllowed) >= 10 && Number(j.timeAllowed) <= 300 ? Math.round(Number(j.timeAllowed)) : undefined) ?? minutesAllowed(j.markdown)) : undefined;
  b.grading = undefined; b.markingTest = undefined;
  b.rubric = (j.rubric ?? []).map((r) => ({ criterion: String(r.criterion ?? '').slice(0, 160), weight: Number(r.weight) || 0, levels: (r.levels ?? []).slice(0, 4).map(String) }));
  b.competencies = (j.competencies ?? []).filter((c) => comps.some((x) => x.id === c));
  b.outcomes = (j.outcomes ?? []).filter((o) => typeof o === 'string' && o.trim()).slice(0, 3);
  if (quiz) {
    b.quizSettings = cleanSettings(b.quizSettings ?? { ...QUIZ_DEFAULTS, count: 20 });
    const material = courseMaterial(doc);
    const parts = comps.flatMap((c) => c.subs.map((s) => s.id));
    const bank = { title: `the final online quiz of the course "${doc.title}" (all weeks)`, material, competencies: parts.length ? parts : comps.map((c) => c.id), idPrefix: 'F.', settings: b.quizSettings, refs: weekRefs(doc) };
    const qs = await writeQuestions(doc, bank, b.notes);
    b.keyVersion = (b.keyVersion ?? 0) + 1;
    balanceKeys(qs, `${doc.id}|final-${b.kind}|v${b.keyVersion}`, (quizContext(doc, { finalKind: b.kind }).others ?? []).map((o) => o.seq));
    await reviewQuestions(doc, qs, material).catch(() => undefined);
    await autoRefine(doc, bank, qs, () => quizChecks(qs, b.quizSettings, textStyle(doc), quizContext(doc, { finalKind: b.kind })));
    b.questions = qs;
  } else b.questions = undefined;
  // brief 05: how each sub-question is marked (data), the lecturer guide rendered from it, and a first test of the marking
  if (written) {
    b.grading = await writeGrading(doc, b);
    b.guide = renderGuide(b, lang);
    b.markingTest = await testMarking(doc, b).catch((e) => ({ at: new Date().toISOString(), hash: specHash(b.grading), rows: [], ok: false, error: (e as Error).message }));
  }
  b.edited = false;
  b.checks = finalChecks(b, textStyle(doc), doc);
  b.state = 'IN_REVIEW';
  syncFinalWeek(doc);
}
