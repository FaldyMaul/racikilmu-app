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
import type { CourseDoc, FinalBranch, FinalKind } from '../shared/course.ts';
import { QUIZ_DEFAULTS } from '../shared/course.ts';
import { balanceKeys, cleanSettings, finalChecks, isQuizFormat } from '../shared/quiz.ts';
import { llmJson } from './fal.ts';
import { curriculumText, cut, syncFinalWeek, system } from './pipeline.ts';
import { casePassages } from './cases.ts';
import { courseMaterial, reviewQuestions, writeQuestions } from './quiz.ts';

export { finalChecks, isQuizFormat };

const SHAPE: Record<FinalKind, { student: string; guide: string; rubric: string }> = {
  case_study: {
    student: `# <title>
## Instructions: time allowed, individual or team, length, what to hand in, use of AI tools and sources, academic honesty.
## How to answer: a short answer pattern (state your judgement; support it with evidence from the case and a course concept or framework; end with a decision or recommendation), with one two-sentence example of the pattern.
## The case: background in 1-3 paragraphs; a small Markdown table of data where numbers help.
## Questions: 3 or 4 questions. Each starts "### Question N: <title> (<points> points)", has "Case context" (2-4 sentences for this question) and sub-questions (a), (b) with their points. Move from diagnosing to evaluating to deciding (Analyze, Evaluate, Create); tie each to concepts or frameworks taught in weeks 1-7. The question points add up to the part's points.
## Marks: a table of the questions and their points.`,
    guide: `Lecturer only. For every question: "Key concepts that must appear"; "Ideal answer" for each sub-question (a model answer in 3-6 sentences, or the full calculation step by step, with the points for each element); "What an excellent answer adds"; "Common mistakes". End with "Marking notes" (partial credit, moderation between markers).`,
    rubric: '4-6 criteria (for example diagnosis, use of course concepts, evidence and numbers, decision and justification, communication)',
  },
  capstone_project: {
    student: `# <title>
## Purpose: what the project proves about the student.
## Your task: 3-5 parts or milestones, each with what to produce and its points (adding up to the part's points).
## Deliverables and format: files, length or slide count, template, team size.
## Timeline: milestones by week (dates for the lecturer to fill in as [date]).
## Rules: team or individual work, AI tools and sources, academic honesty, late work.
## How it is marked: the criteria in plain words.`,
    guide: `Lecturer only: "What a strong project shows" for each part; "Common pitfalls"; "Questions to ask in feedback or a defence" (6-10, tied to the course competencies); "Marking and moderation notes".`,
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
## Purpose: how it stretches beyond the core course (optional or required, as the lecturer says).
## The task: what to do, step by step.
## Hand-in: format and length.
## How it is marked: the criteria in plain words.`,
    guide: `Lecturer only: "What an excellent response shows"; "Common weaknesses"; "Feedback prompts" for the lecturer.`,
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
  const shape = quiz ? { ...QUIZ_SHAPE, rubric: '' } : SHAPE[b.kind];
  const weeksText = (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek).map((w) => `Week ${w.week}: ${w.title}: ${w.question}`).join('\n');
  // real cases from the lecturer's references (no AI, no web): offered for case studies and projects
  const real = ['case_study', 'capstone_project'].includes(b.kind)
    ? casePassages(doc, { id: 'FINAL', week: doc.weeksCount, itemKey: '', title: `${doc.title} final ${b.label}`, slides: [] } as never, comps.map((c) => c.title).join(' '), 3) : [];
  const others = doc.final.branches.filter((x) => x.selected && x.kind !== b.kind).map((x) => `${x.label} (${x.points} points${x.format ? `, ${x.format}` : ''})`);
  const j = await llmJson<{ markdown: string; guide: string; rubric?: { criterion: string; weight: number; levels: string[] }[]; competencies: string[]; outcomes?: string[] }>(doc, {
    system: system(doc, 'the assessment designer (Asesor)'),
    prompt: `Create the "${b.label}" part of the week ${doc.weeksCount} final assessment, worth ${b.points} of 100 course points. It uses only what weeks 1-${doc.weeksCount - 1} taught (no new lessons).${others.length ? ` The final assessment also has: ${others.join('; ')}: do not repeat what they assess; they may refer to each other (for example an interview about the capstone).` : ''}
${b.format ? `FORMAT chosen by the lecturer: ${b.format}. Build the task, the hand-in${quiz ? '' : ' and the rubric'} for this format.\n` : ''}${b.notes ? `THE LECTURER'S NOTES AND TIPS (follow them): ${cut(b.notes, 1500)}\n` : ''}
LANGUAGE: write the student brief AND the lecturer guide in ${doc.language === 'id-ID' ? 'Bahasa Indonesia' : 'English'}, including every heading: translate the section names below${doc.language === 'id-ID' ? ' (for example "Petunjuk", "Cara menjawab", "Kasus", "Pertanyaan 1: … (N poin)", "Rekap nilai", "Konsep kunci", "Jawaban ideal", "Kesalahan umum")' : ''}. Keep established English business terms in italics.
STUDENT BRIEF ("markdown", Markdown, with exactly these sections):
${shape.student}
LECTURER GUIDE ("guide", Markdown, never shown to students):
${shape.guide}
${quiz ? 'No rubric: the quiz is auto-marked ("rubric": []).' : `RUBRIC ("rubric"): ${shape.rubric}; weights add up to 100; each has 4 levels "Excellent: …", "Good: …", "Adequate: …", "Needs work: …" describing what the work shows at that level.`}
"competencies": the competency area ids this part really assesses (${comps.map((c) => `${c.id} ${c.title}`).join('; ')}). "outcomes": 2-3 measurable outcomes in the student language, each starting with a verb.
Never invent statistics, citations or company facts.${real.length ? ` If one of the REAL CASE PASSAGES below fits, base the case on it: use only its facts and cite the document and page in the case. Otherwise write a realistic situation, introduced naturally (never labelled "fictional").` : ' Write any case as a realistic situation, introduced naturally (never labelled "fictional").'}
Return JSON: {"markdown": "...", "guide": "...", "rubric": [{"criterion": "...", "weight": 25, "levels": ["Excellent: …", "Good: …", "Adequate: …", "Needs work: …"]}], "competencies": ["C1"], "outcomes": ["..."]}

WEEKS:
${weeksText}
${real.length ? `\nREAL CASE PASSAGES FROM THE LECTURER'S REFERENCES:\n${real.map((p) => `[${p.source}, ${p.where}]\n${cut(p.text, 1600)}`).join('\n\n')}\n` : ''}
SOURCES: curriculum document (assessment parts):
${cut(curriculumText(doc, 200_000).split(/asesmen|assessment|capstone|ujian/i).slice(1).join(' … ').slice(0, 12_000) || curriculumText(doc, 12_000), 12_000)}`,
    maxTokens: 10_000, temperature: 0.4,
  }, (v) => (typeof v?.markdown !== 'string' || typeof v?.guide !== 'string' || (!quiz && !Array.isArray(v?.rubric)) ? 'markdown, guide and rubric are required' : null));
  b.markdown = j.markdown; b.guide = j.guide;
  b.rubric = (j.rubric ?? []).map((r) => ({ criterion: String(r.criterion ?? '').slice(0, 160), weight: Number(r.weight) || 0, levels: (r.levels ?? []).slice(0, 4).map(String) }));
  b.competencies = (j.competencies ?? []).filter((c) => comps.some((x) => x.id === c));
  b.outcomes = (j.outcomes ?? []).filter((o) => typeof o === 'string' && o.trim()).slice(0, 3);
  if (quiz) {
    b.quizSettings = cleanSettings(b.quizSettings ?? { ...QUIZ_DEFAULTS, count: 20 });
    const material = courseMaterial(doc);
    const parts = comps.flatMap((c) => c.subs.map((s) => s.id));
    const qs = await writeQuestions(doc, { title: `the final online quiz of the course "${doc.title}" (all weeks)`, material, competencies: parts.length ? parts : comps.map((c) => c.id), idPrefix: 'F.', settings: b.quizSettings }, b.notes);
    balanceKeys(qs);
    await reviewQuestions(doc, qs, material).catch(() => undefined);
    b.questions = qs;
  } else b.questions = undefined;
  b.edited = false;
  b.checks = finalChecks(b);
  b.state = 'IN_REVIEW';
  syncFinalWeek(doc);
}
