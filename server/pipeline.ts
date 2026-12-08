/**
 * The AI steps. Each one reads only its slice of the course, calls the LLM
 * through fal (openrouter/router), validates the answer, and writes the result
 * onto the course document. Prompts are compact versions of guide/prompts/*.md.
 */
import type { Bloom, Check, Choice, Competency, ContentItem, ContentWeek, CoreConcept, CourseDoc, CourseTerm, FinalKind, Finding, Item, ItemJob, ItemType, PlainFinding, TermFinding, Week } from '../shared/course.ts';
import { glossaryCopies, glossaryMeanings, proseOf, weekRepeats, type RepeatPage } from '../shared/repeats.ts';
import { backfillParts, boldOnlyGlossary, partIdOf, practiseEveryConcept, DEFAULT_MAX_WEEK_WORDS, JOB_LABEL, boldTerms, keepGlossaryInReading, limitBoldTerms, PRACTICE, courseOverviewMarkdown, demoteUnpractised, forumWeeksCheck, glossaryShort, glossarySync, jobOf, orderCheck, plannedWithConcepts, rolesCheck, sortWeekItems, weekOverviewMarkdown, weekWords, weekWordsCheck } from '../shared/outline.ts';
import { LANG_LINE, POLISH_STEPS, textStyle, acceptPolish, fixDashes, languageChecks, mergeTerms, parseGlossaryTerms, splitForPolish, styleBlock, styleLeftovers, termsPrompt, termsUpTo, unboldListLabels, type StyleLeft, type TextLang } from '../shared/style.ts';
import type { QuizSettings } from '../shared/course.ts';
import { finalSetChecks } from '../shared/marking.ts';
import { balanceKeys, cleanSettings, quizChecks, quizChecksFor, quizContext } from '../shared/quiz.ts';
import { autoRefine, reviewQuestions, weekMaterial, weekRefs, writeQuestions } from './quiz.ts';
import { citeable } from '../shared/course.ts';
import { machineFormatChecks, numberSet, oneBoldPerParagraph, planRefsOut, readingChecks, readingFormat, uncodeNumbers } from '../shared/reading.ts';
import { designReading, removeVisual } from './reading_visuals.ts';
import { activityChecks, activityFit, appFormat, cleanPoll, fitAsk, forumFormat, gaFormat, pollFormat, pollMarkdown, replyPromptOf, withReplyBox } from '../shared/activities.ts';
import { LAYOUT_GROUPS, PALETTES, SYSTEMS } from '../shared/themes.ts';
import { ICONS } from './slides_html.ts';
import { llm, llmJson } from './fal.ts';
import { sourceText } from './admission.ts';
import { inventedLabels, unlabelHeadings, unlabelTitle } from '../shared/qc.ts';
import { retellMadeUp } from './retell.ts';
import { clamp, now, sha256, uid, words } from './util.ts';
import type { JobCtl } from './store.ts';

/* ============================== shared context ============================== */

const BLOOMS: Bloom[] = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];
const asBloom = (v: unknown): Bloom => BLOOMS.find((b) => String(v ?? '').toLowerCase().includes(b.toLowerCase().slice(0, 5))) ?? 'Understand';

/** The language of the text students read in this course (narration is English in every course, D1). */
export const courseText = (doc: CourseDoc): TextLang => (doc.language === 'id-ID' ? 'id' : 'en');

/**
 * The shared rules of every AI role. `style` is the language of the text this role writes for students: it adds the
 * full writing rules of shared/style.ts (brief 01). Without it (plans, outlines, lecturer help) a short line is enough.
 */
export function system(doc: CourseDoc, role: string, style?: TextLang) {
  const lang = LANG_LINE[courseText(doc)];
  const plan = (doc.sources ?? []).filter((s) => s.role === 'curriculum').map((s) => `"${s.title}"`).join(', ');
  return [
    `You are ${role} in RacikIlmu, a tool that helps a university lecturer build an eight-week online course called "${doc.title}".`,
    'Rules:',
    '- Use only the material under SOURCES. Never invent statistics, citations, page numbers, company facts, laws or URLs. If a point is not in the sources, explain it in general terms without a citation.',
    `- ${lang}`, // always, also with the full style rules (QA 2026-12-07: the style block alone did not name the language)
    '- Never put internal codes (item numbers, CPMK or competency ids, labels like W1) in text meant for students.',
    '- Prefer real cases from the SOURCES (files and web pages chosen by the lecturer) and say where they come from. When no source has one, tell a practice situation as a short everyday story: a person with an everyday Indonesian name, a small business or organisation, what happened and the numbers (for example "Rina mengelola kedai kopi di Bandung. Bulan ini …"). Do not open it with "Bayangkan…" / "Imagine…" and never label it "fiktif", "fictional", "hypothetical" or "simulasi". It never names a real company or brand, never cites a source and never states a fact about the real world that the sources do not give. An invented business gets a plain name introduced once as a stand-in, so nobody takes it for a registered company ("sebuah kedai kopi, sebut saja Kopi Senja, …"); no "PT … Tbk" names. If the item has lecturer notes, say there that the story is a practice situation.',
    // QA 2026-12-07: "say where it comes from" made writers cite the course plan itself ("Modul 6 - … memberi contoh") 3.9 times per 1,000 words
    `- The curriculum document${plan ? ` (${plan})` : ''} is the lecturer's course plan, not a source for students: in text students read, never name it, its module number or "the module document", and never put it in a reference list. When an example or figure comes from it, name the original source it quotes (a report, book, company or dataset), or tell the example without naming a source.`,
    '- When JSON is requested, reply with JSON only, no commentary.',
    ...(style ? ['', styleBlock(style)] : []),
  ].join('\n');
}

/** The course terms a writer of this week uses, as a prompt block (empty when there are none yet). */
export function termsFor(doc: CourseDoc, week: number, use: 'id' | 'en' | 'subtitles' = courseText(doc), extra: CourseTerm[] = [], o: { definitions?: boolean } = {}) {
  return termsPrompt(termsUpTo(mergeTerms(doc.terms ?? [], extra), week), use, o);
}

/** Add the terms of a week's glossary to the course term list (on approval). The lecturer's own rows win. */
export function addGlossaryTerms(doc: CourseDoc, week: number) {
  const w = doc.outline?.weeks.find((x) => x.week === week); const cw = doc.content[week];
  if (!w || !cw) return 0;
  const before = doc.terms?.length ?? 0;
  for (const it of w.items.filter((i) => i.type === 'glossary')) {
    const md = cw.items[it.key]?.markdown; if (md) doc.terms = mergeTerms(doc.terms ?? [], parseGlossaryTerms(md, week));
  }
  return (doc.terms?.length ?? 0) - before;
}

export const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}\n[…shortened…]` : s);

const REF_TEXT = new Map<string, string>();
/**
 * Every admitted reference (files and ticked web pages) as one lower-case text, for the company-name check: a name
 * written like a registered company that none of them gives is made up or unsupported (`unbackedCompanies`). Kept for
 * the same set of files, so writing a week reads them once.
 */
export function refTextOf(doc: CourseDoc): string {
  const ready = (doc.sources ?? []).filter((s) => s.status === 'ready');
  const key = `${doc.id}|${ready.map((s) => `${s.id}:${s.sha256 ?? ''}`).join('|')}`;
  let t = REF_TEXT.get(key);
  if (t === undefined) {
    t = ready.map((s) => sourceText(doc, s.id)).join('\n').toLowerCase();
    if (REF_TEXT.size > 3) REF_TEXT.delete(REF_TEXT.keys().next().value!);
    REF_TEXT.set(key, t);
  }
  return t;
}

export function curriculumText(doc: CourseDoc, max = 70_000) {
  return cut(doc.sources.filter((s) => s.role === 'curriculum' && s.status === 'ready').map((s) => `### ${s.title}\n${sourceText(doc, s.id)}`).join('\n\n'), max);
}

function otherSourcesBrief(doc: CourseDoc, perSource = 1500) {
  return doc.sources.filter((s) => s.role !== 'curriculum' && s.status === 'ready' && s.kind === 'file' && !s.lecturerOnly && (s.words ?? 0) > 0)
    .map((s) => `### [${s.id}] ${s.title} (${s.role === 'index' ? 'list of web links: the books named here were NOT read; never cite them' : s.role})\n${cut(sourceText(doc, s.id).replace(/\s+\n/g, '\n'), perSource)}`).join('\n\n');
}

function sourceList(doc: CourseDoc) {
  return doc.sources.filter(citeable).map((s) => `- ${s.id}: ${s.title} (${s.role})`).join('\n');
}

/** Strip "Video A:" style prefixes; the app shows the video letter itself. */
/** The outline's own words about cases (Module 6 lesson 2026-12-07): the writers copy a "fiktif" from a title or description. */
const NO_LABEL = 'Titles, questions, descriptions and outcomes never call a case made up ("fiktif", "fictional", "hipotetis", "contoh fiktif"): name a practice case by what it is ("Studi kasus: arus kas sebuah kedai kopi").';
// a title never calls a case made up (Module 6 lesson 2026-12-07: "Membedah Laporan Keuangan Startup Fiktif")
const cleanTitle = (t: string) => unlabelTitle(String(t ?? '').replace(/^\s*(video(\s+(pembelajaran|lecture))?|bagian|part)\s*[A-Z0-9]?\s*[:\u2013\u2014-]\s*/i, '').trim());

/** Week-8 item titles in the course language. */
export const finalTitle = (doc: CourseDoc, kind: FinalKind) => (doc.language === 'id-ID'
  ? { capstone_project: 'Proyek capstone', spoken_interview: 'Wawancara lisan', case_study: 'Studi kasus', enrichment_assessment: 'Asesmen pengayaan' }
  : { capstone_project: 'Capstone project', spoken_interview: 'Spoken interview', case_study: 'Case study', enrichment_assessment: 'Enrichment assessment' })[kind];

/** Paragraphs of the curriculum document that talk about one week. */
export function weekSection(doc: CourseDoc, week: number, max = 14_000) {
  const text = curriculumText(doc, 200_000);
  const re = new RegExp(`(Pekan|Minggu|Week)\\s*0?${week}(?!\\d)`, 'gi');
  const spans: [number, number][] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) && spans.length < 12) spans.push([Math.max(0, m.index - 600), Math.min(text.length, m.index + 2600)]);
  spans.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const s of spans) { const last = merged.at(-1); if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else merged.push([...s]); }
  return cut(merged.map(([a, b]) => text.slice(a, b)).join('\n…\n') || text.slice(0, 6000), max);
}

export const competencyName = (doc: CourseDoc, id: string) => {
  for (const c of doc.design?.competencies ?? []) { if (c.id === id) return c.title; const s = c.subs.find((x) => x.id === id); if (s) return s.title; }
  return id;
};

/* ================================ 2. design ================================ */

const STANDARD_PLAN = `RacikIlmu standard plan: weeks 1-7 each have a reading and a weekly quiz worth 10 points (70 points in total); the other items (glossary, up to two short videos of 3-7 minutes, guided activity, poll, discussion forum, interactive app) are chosen per week by what students need that week, so weeks differ. Week 8 has no new lessons, only the final assessment worth 30 points: the lecturer picks ONE main part that carries all 30 points (a capstone project, a case study, a spoken interview or an enrichment assessment; rarely two parts with a split of the 30). Modules 7 to 11 each used one main part. Plan week 8 with the part or parts the lecturer chose, never with four fixed parts.`;

interface DesignJson {
  summary: string;
  clo: { bloom: string; text: string }[];
  cpmk: { bloom: string; text: string; passing: string; weeks: number[]; competencies: string[] }[];
  competencies: { title: string; weight: number; description: string; subs: { title: string; weight: number; bloom: string; indicator: string; struggling: string }[] }[];
  phases: { name: string; weeks: number[]; focus: string }[];
  choices: { topic: string; curriculum: string; standard: string }[];
  rules: { week: number; text: string }[];
}

export async function generateDesign(doc: CourseDoc, ctl: JobCtl, opts: { count?: number; parts?: number; notes?: string } = {}) {
  ctl.step(0);
  const areas = opts.count ? `exactly ${opts.count} areas` : '4-6 areas'; const parts = opts.parts ?? 3;
  const prompt = `Draft the course blueprint for "${doc.title}" (${doc.sks} credits, ${doc.weeksCount} weeks). Learners: ${doc.audience || 'undergraduate students'}.

Return JSON:
{"summary": "2-3 sentences on what the course achieves",
 "clo": [{"bloom": "Understand", "text": "course learning outcome"}],              // 3-5 items
 "cpmk": [{"bloom": "Apply", "text": "subject-level outcome", "passing": "how a student passes it", "weeks": [1,2], "competencies": ["C1"]}],  // 3-5 items
 "competencies": [{"title": "max 3 words", "weight": 20, "description": "one sentence",
    "subs": [{"title": "short", "weight": 7, "bloom": "Apply", "indicator": "what the student can show", "struggling": "what a struggling student does"}]}],  // ${areas}, ${parts} parts each; area weights add to 100, part weights add to their area weight
 "phases": [{"name": "phase name", "weeks": [1,2,3], "focus": "one sentence"}],    // week 8 is the final assessment phase
 "choices": [{"topic": "short topic", "curriculum": "what the curriculum document says", "standard": "what the standard plan says"}],  // only real disagreements on assessment weights, video format or week 8
 "rules": [{"week": 1, "text": "a fact from the sources that later materials must state correctly"}]}   // 4-8 items
Competency ids in "cpmk.competencies" are C1, C2, … in the order of the "competencies" list. If the curriculum document already defines outcomes or competency areas, keep them close to the document.

${STANDARD_PLAN}
${opts.count ? `
The lecturer asked for exactly ${opts.count} competency areas with ${parts} parts each.` : ''}${opts.notes ? `
THE LECTURER'S NOTES FOR THIS DRAFT (follow them where the sources allow):
${cut(opts.notes, 1500)}
` : ''}
SOURCES — curriculum document:
${curriculumText(doc)}

SOURCES — other files (short excerpts):
${cut(otherSourcesBrief(doc), 12_000)}`;
  const j = await llmJson<DesignJson>(doc, { system: system(doc, 'the course designer (Arsitek)'), prompt, maxTokens: 9000, temperature: 0.3 },
    (v) => (!Array.isArray(v?.competencies) || v.competencies.length < (opts.count ?? 3) ? `need ${opts.count ? `exactly ${opts.count}` : '4-6'} competencies with subs` : opts.count && v.competencies.length !== opts.count ? `need exactly ${opts.count} competencies, not ${v.competencies.length}` : !Array.isArray(v?.clo) ? 'clo missing' : null));
  ctl.step(1);
  const notes: string[] = [];
  const comps: Competency[] = j.competencies.slice(0, opts.count ?? 6).map((c, i) => ({
    id: `C${i + 1}`, title: c.title, weight: Number(c.weight) || 0, description: c.description,
    subs: (c.subs ?? []).slice(0, Math.max(4, parts)).map((s, k) => ({ id: `C${i + 1}.${k + 1}`, title: s.title, weight: Number(s.weight) || 0, bloom: asBloom(s.bloom), indicator: s.indicator ?? '', struggling: s.struggling ?? '' })),
  }));
  const total = comps.reduce((s, c) => s + c.weight, 0);
  if (Math.abs(total - 100) > 0.01) {
    notes.push(`Competency weights added up to ${total}; they were scaled to 100.`);
    comps.forEach((c) => { c.weight = Math.round((c.weight / (total || 1)) * 1000) / 10; });
    const diff = Math.round((100 - comps.reduce((s, c) => s + c.weight, 0)) * 10) / 10;
    comps[0].weight = Math.round((comps[0].weight + diff) * 10) / 10;
  }
  for (const c of comps) {
    const st = c.subs.reduce((s, x) => s + x.weight, 0);
    if (c.subs.length && Math.abs(st - c.weight) > 0.05) {
      c.subs.forEach((x) => { x.weight = Math.round((x.weight / (st || 1)) * c.weight * 10) / 10; });
      const d = Math.round((c.weight - c.subs.reduce((s, x) => s + x.weight, 0)) * 10) / 10;
      c.subs[0].weight = Math.round((c.subs[0].weight + d) * 10) / 10;
    }
  }
  if (notes.length === 0) notes.push('Competency weights add up to 100.');
  const choices: Choice[] = (j.choices ?? []).slice(0, 4).map((c) => ({
    id: uid(3), topic: c.topic,
    options: [{ id: 'curriculum', label: 'Follow my curriculum document', detail: c.curriculum }, { id: 'standard', label: 'Use the RacikIlmu standard plan', detail: c.standard }],
  }));
  doc.design = {
    summary: j.summary ?? '',
    clo: (j.clo ?? []).map((c, i) => ({ id: `CLO-${i + 1}`, bloom: c.bloom, text: c.text })),
    cpmk: (j.cpmk ?? []).map((c, i) => ({ id: `CPMK-${i + 1}`, bloom: c.bloom, text: c.text, passing: c.passing, weeks: c.weeks ?? [], competencies: c.competencies ?? [] })),
    competencies: comps,
    phases: j.phases ?? [],
    choices,
    rules: (j.rules ?? []).filter((r) => r?.text),
    generatedAt: now(),
    notes,
  };
}

/* ================================ 3. outline ================================ */

const ITEM_ORDER: ItemType[] = ['reading_material', 'glossary', 'video_lecture', 'interactive_quiz', 'guided_activity', 'interactive_poll', 'discussion_forum', 'embedded_interactive_app'];
/** Every teaching week has a reading, a glossary (D3) and the graded quiz; everything else is chosen for what the week needs. */
const REQUIRED: ItemType[] = ['reading_material', 'glossary', 'interactive_quiz'];
/** Practice items: every week needs one (the week's app counts). */
const ACTIVE: ItemType[] = PRACTICE;
/** What each kind of item does for students and its job (brief 07; the planner chooses by this, not by a fixed list). */
const ITEM_JOBS = `- reading_material (always; job "prepare"): introduces the week's 2-3 core concepts and their terms and leads into the video. Anything beyond the core concepts goes into a short "Pendalaman" part of the reading, never into a new item.
- glossary (always; job "term_pairs"): 6-10 terms of the week, Indonesian with the English term the video says, taken from the reading.
- interactive_quiz (always, last; job "check"): the graded weekly check.
- video_lecture (0 to VIDEOS; never a summary of the reading): job "visual_explainer" (makes a hard idea visible), "worked_case" (works through a case), "demonstration" (shows how a method is done) or "decision_walkthrough" (walks through a decision). Use a video when seeing it helps more than reading; not every week needs two.
- embedded_interactive_app (job "practice"): only the app named for this week. It counts as the week's practice item.
- guided_activity (job "apply_method"): only in a method week (a calculation, a model, a template to fill), and never when this week's app already practises the same skill.
- interactive_poll (job "decide" or "misconception_check"): the default light practice item, 10-20 minutes: a real decision or a common misunderstanding. "position": "before" (a warm-up before the reading) or "after" (after the videos).
- discussion_forum (job "argue" or "apply_to_own_business"): only in 2-3 weeks of the course, where students must argue a trade-off or apply the idea to their own business. A poll and a forum never work on the same case in one week, unless the forum builds on the poll's vote ("followsPoll": true).`;

/** The four kinds of final part. None is chosen for a new course (brief 05, D5): the lecturer picks one main part, which carries the whole final weight. */
export const FINAL_DEFAULTS: { kind: FinalKind; label: string; points: number }[] = [
  { kind: 'capstone_project', label: 'Capstone project', points: 0 },
  { kind: 'spoken_interview', label: 'Spoken interview', points: 0 },
  { kind: 'case_study', label: 'Case study', points: 0 },
  { kind: 'enrichment_assessment', label: 'Enrichment assessment', points: 0 },
];

function weekBudget(doc: CourseDoc, week: number) {
  const scale = doc.sks / 3;
  return Math.round((week === doc.weeksCount ? 960 : 1020) * scale);
}

interface SkeletonJson { weeks: { week: number; phase: string; title: string; question: string; competencies: string[]; app?: string; items?: ItemType[]; mixWhy?: string }[] }
interface ItemsJson {
  mixWhy?: string; coreConcepts?: { name?: string; en?: string; oneLine?: string }[]; prerequisites?: string[];
  items: { type: ItemType; job?: string; concepts?: unknown; position?: string; followsPoll?: boolean; why?: string; title: string; minutes: number; bloom: string; cpmk: string; mainCompetency: string; alsoCompetencies: string[]; outcomes: string[]; description: string; sources: string[] }[];
}

/** The 2-3 core concepts of an AI answer, with ids K1-K3 (brief 07). */
function cleanConcepts(raw: unknown): CoreConcept[] {
  return (Array.isArray(raw) ? raw : []).map((c: any) => ({ name: String(c?.name ?? '').trim().slice(0, 80), en: String(c?.en ?? '').trim().slice(0, 80), oneLine: String(c?.oneLine ?? '').trim().slice(0, 240) }))
    .filter((c) => c.name).slice(0, 3).map((c, k) => ({ id: `K${k + 1}`, name: c.name, ...(c.en && c.en.toLowerCase() !== c.name.toLowerCase() ? { en: c.en } : {}), oneLine: c.oneLine }));
}
/** A concept reference in an AI answer (1, "2", "K3" or the concept's name) as its id. */
function conceptId(x: unknown, cs: CoreConcept[]): string | undefined {
  const t = String(x ?? '').trim(); const n = Number(t.replace(/^K/i, ''));
  if (Number.isInteger(n) && n >= 1 && n <= cs.length) return cs[n - 1].id;
  return cs.find((c) => c.name.toLowerCase() === t.toLowerCase() || c.en?.toLowerCase() === t.toLowerCase())?.id;
}

/** Why a course plan gives the weeks too similar a mix (null when it is varied enough). */
function tooUniform(sk: SkeletonJson, weeksCount: number, parts: number, videosPerWeek: number): string | null {
  const ws = sk.weeks.filter((w) => w.week < weeksCount);
  const n = ws.length; const half = Math.ceil(n / 2);
  const count = (t: ItemType) => ws.filter((w) => (w.items ?? []).includes(t)).length;
  const twoVideos = ws.filter((w) => (w.items ?? []).filter((t) => t === 'video_lecture').length >= 2).length;
  const distinct = new Set(ws.map((w) => [...(w.items ?? [])].sort().join())).size;
  const seen: Record<string, number> = {}; for (const w of ws) for (const c of new Set(w.competencies ?? [])) seen[c] = (seen[c] ?? 0) + 1;
  const recurring = Object.values(seen).filter((x) => x > 1).length;
  const out: string[] = [];
  // brief 07: a glossary every week and the poll as the light default; forums only in 2-3 weeks (scaled to the length)
  const fLo = n >= 4 ? 2 : 1; const fHi = Math.max(fLo, Math.round((n * 3) / 7));
  if (count('discussion_forum') < fLo || count('discussion_forum') > fHi) out.push(`a forum is in ${count('discussion_forum')} weeks (use it in ${fLo}-${fHi}: only where students argue a trade-off or apply the idea to their own business)`);
  if (videosPerWeek > 1 && twoVideos > half) out.push(`${twoVideos} weeks have two videos (at most ${half})`);
  if (distinct < Math.min(n, half + 1)) out.push(`only ${distinct} different mixes for ${n} weeks (at least ${Math.min(n, half + 1)})`);
  if (recurring < Math.floor(parts / 4)) out.push(`only ${recurring} competency parts come back in a later week (at least ${Math.floor(parts / 4)})`);
  return out.length ? out.join('; ') : null;
}
const score = (sk: SkeletonJson) => new Set(sk.weeks.map((w) => [...(w.items ?? [])].sort().join())).size;

export async function generateOutline(doc: CourseDoc, ctl: JobCtl, notes?: string) {
  const lecturerNotes = notes ? `

THE LECTURER'S NOTES AND TIPS FOR THIS PLAN (follow them where the sources and the rules allow):
${cut(notes, 1500)}` : '';
  if (!doc.design) throw new Error('Draft the course blueprint first (step 2).');
  const d = doc.design;
  const subIds = d.competencies.flatMap((c) => c.subs.map((s) => s.id));
  const allParts = d.competencies.flatMap((c) => c.subs);
  const compText = d.competencies.map((c) => `${c.id} ${c.title} (${c.weight}%)\n${c.subs.map((s) => `  ${s.id} ${s.title} [${s.bloom}]: ${s.indicator}`).join('\n')}`).join('\n');
  const cpmkText = d.cpmk.map((c) => `${c.id} [${c.bloom}] ${c.text} (weeks ${c.weeks.join(', ')})`).join('\n');
  const choiceText = d.choices.map((c) => `- ${c.topic}: lecturer chose ${c.decided === 'curriculum' ? `the curriculum document (${c.options[0].detail})` : `the standard plan (${c.options[1].detail})`}`).join('\n') || '- none';

  ctl.step(0);
  const skOpts = {
    system: system(doc, 'the course designer (Arsitek)'),
    prompt: `Plan the ${doc.weeksCount} weeks of the course. Week ${doc.weeksCount} has no new lessons: it is only the final assessment.
Return JSON: {"weeks": [{"week": 1, "phase": "phase name", "title": "week title in the student language", "question": "the one question this week helps students answer", "competencies": ["C1.1", "C1.2"], "app": "", "items": ["reading_material", "interactive_quiz", "..."], "mixWhy": "..."}]}
"items" (weeks 1 to ${doc.weeksCount - 1}): the kinds of learning items this week needs, decided for the whole course at once so that weeks DIFFER by what each topic needs. Kinds and when to use them:
${ITEM_JOBS.replace('VIDEOS', String(doc.profile.videosPerWeek))}
Rules for "items": always reading_material, glossary and interactive_quiz; video_lecture may appear up to ${doc.profile.videosPerWeek} times; every other kind at most once; at least one practice item (embedded_interactive_app, guided_activity, interactive_poll or discussion_forum; the week's app counts); 4 to 8 items. Across the course, vary the mix by what each topic needs: a poll in any week with a real decision or a common misunderstanding, a guided activity only in method weeks whose app does not already practise the method, a forum in only 2-3 weeks, two videos only where a concept and a case both need showing. Not every week may have the same kinds.
"mixWhy": one or two plain sentences for the lecturer: why this week has this mix.
${NO_LABEL}
"competencies": 2 to 4 part ids per week. About a third of the parts should come back in a later week, where students practise or apply them again.
"app": the id of an existing interactive app that students should use in that week, or "" (empty). Use an app only in the week or two whose topic it practises; most weeks have none.
A competency part may and often should appear in several weeks (introduced, then practised, then applied to a case); list it in every week that works on it. Apps: ${doc.sources.filter((s) => s.role === 'app' && citeable(s)).map((a) => `${a.id} ${a.title}`).join('; ') || 'none'}.
Use these competency part ids only: ${subIds.join(', ')}. Every part must appear in at least one week from 1 to ${doc.weeksCount - 1}. Week ${doc.weeksCount} lists all parts.
Follow the order of topics in the curriculum document.

COMPETENCIES:
${compText}

OUTCOMES (CPMK):
${cpmkText}

PHASES: ${d.phases.map((p) => `${p.name}: weeks ${p.weeks.join(', ')}`).join('; ')}

LECTURER CHOICES:
${choiceText}${lecturerNotes}

SOURCES — curriculum document:
${curriculumText(doc, 50_000)}`,
    maxTokens: 4000, temperature: 0.3,
  };
  const weeksOk = (v: any) => (!Array.isArray(v?.weeks) || v.weeks.length < doc.weeksCount ? `need ${doc.weeksCount} weeks` : null);
  let sk = await llmJson<SkeletonJson>(doc, skOpts, weeksOk);
  // Weeks that all look alike are sent back with the reason (at most twice); the best answer is kept either way.
  for (let k = 0; k < 2; k++) {
    const why = tooUniform(sk, doc.weeksCount, subIds.length, doc.profile.videosPerWeek);
    if (!why) break;
    ctl.note(`Planning the weeks (making the weeks fit their topics, try ${k + 2})`);
    const again = await llmJson<SkeletonJson>(doc, { ...skOpts, prompt: `${skOpts.prompt}\n\nYOUR PREVIOUS PLAN MADE THE WEEKS TOO ALIKE: ${why}. Plan again and follow the rules for "items" and "competencies".` }, weeksOk).catch(() => null);
    if (!again) break;
    // keep the plan that breaks fewer rules; between equals, the one with more different week mixes
    const problems = (x: SkeletonJson) => tooUniform(x, doc.weeksCount, subIds.length, doc.profile.videosPerWeek)?.split('; ').length ?? 0;
    if (problems(again) < problems(sk) || (problems(again) === problems(sk) && score(again) > score(sk))) sk = again;
  }

  const readyIds = doc.sources.filter(citeable).map((s) => s.id);
  const apps = doc.sources.filter((s) => s.role === 'app' && citeable(s));
  // The plan may name an app by "S23", "S23 Modul 6 - ..." or its title: resolve it to the source id, so the app is not
  // lost while the "why" text still mentions it. A week that uses an app has the app as an item (its practice item).
  const flatT = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const appIdOf = (v: unknown) => {
    const s = String(v ?? '').trim(); if (!s) return '';
    const hit = apps.find((a) => a.id === s) ?? apps.find((a) => s.startsWith(`${a.id} `) || s.startsWith(`${a.id}:`))
      ?? apps.find((a) => flatT(s).length > 5 && (flatT(a.title).includes(flatT(s)) || flatT(s).includes(flatT(a.title))));
    return hit?.id ?? '';
  };
  for (const w of sk.weeks) {
    w.app = appIdOf(w.app);
    if (w.app && w.week < doc.weeksCount && !(w.items ?? []).includes('embedded_interactive_app')) w.items = [...(w.items ?? []), 'embedded_interactive_app'];
  }
  const weeks: Week[] = [];
  const quizPoints = Math.round((doc.profile.weeklyQuizPct / (doc.weeksCount - 1)) * 10) / 10;

  ctl.step(1);
  let done = 0;
  const teachingWeeks = sk.weeks.filter((w) => w.week < doc.weeksCount).sort((a, b) => a.week - b.week);
  /** The mix chosen in the course plan, if it follows the rules. */
  const mixOf = (w: SkeletonJson['weeks'][number]) => {
    const xs = (w.items ?? []).filter((t) => ITEM_ORDER.includes(t) && (t !== 'embedded_interactive_app' || apps.some((a) => a.id === w.app)));
    const ok = REQUIRED.every((t) => xs.includes(t)) && xs.some((t) => ACTIVE.includes(t)) && xs.length >= 4;
    return ok ? xs : null;
  };
  /** The week built from the AI's answer (brief 07): core concepts, each item's job and concepts, the overview, the fixed order. */
  const buildWeek = (w: SkeletonJson['weeks'][number], j: ItemsJson, mixWhy: string): Week => {
    const coreConcepts = cleanConcepts(j.coreConcepts);
    const ids = coreConcepts.map((c) => c.id);
    const conceptIds = (v: unknown) => [...new Set((Array.isArray(v) ? v : [v]).map((x) => conceptId(x, coreConcepts)).filter((x): x is string => !!x))];
    // the course plan decided where forums go (2-3 weeks) and how many videos a week has: a forum it did not choose is
    // left out, and videos stay at its count. A poll or guided activity may be added to practise a core concept.
    const mix = mixOf(w);
    const maxVideos = mix ? mix.filter((t) => t === 'video_lecture').length : doc.profile.videosPerWeek;
    const sorted = (j.items ?? []).filter((i) => ITEM_ORDER.includes(i.type) && (i.type !== 'embedded_interactive_app' || apps.some((a) => a.id === w.app)) && (!mix || i.type !== 'discussion_forum' || mix.includes(i.type)));
    let videoN = 0;
    const counters: Record<string, number> = {};
    const mapped: Item[] = [];
    for (const i of sorted) {
      counters[i.type] = (counters[i.type] ?? 0) + 1;
      if (i.type !== 'video_lecture' && counters[i.type] > 1) continue;
      if (i.type === 'video_lecture' && ++videoN > Math.min(maxVideos, doc.profile.videosPerWeek)) continue;
      const keyTail = { reading_material: '1', glossary: '1b', video_lecture: `2${String.fromCharCode(64 + videoN)}`, interactive_quiz: '3', guided_activity: '4', interactive_poll: '5', discussion_forum: '6', embedded_interactive_app: '7' }[i.type as string] ?? String(mapped.length + 1);
      const main = partIdOf(i.mainCompetency, w.competencies, allParts) ?? w.competencies[0];
      const key = `${w.week}.${keyTail}`;
      const everyConcept = ['reading_material', 'glossary', 'interactive_quiz'].includes(i.type);
      mapped.push({
        key, type: i.type, title: cleanTitle(i.title), minutes: Math.round(Number(i.minutes) || 30),
        points: i.type === 'interactive_quiz' ? quizPoints : 0, bloom: asBloom(i.bloom), cpmk: i.cpmk,
        mainCompetency: main, alsoCompetencies: [...new Set((Array.isArray(i.alsoCompetencies) ? i.alsoCompetencies : [i.alsoCompetencies]).map((c) => partIdOf(c, subIds, allParts)).filter((c): c is string => !!c && c !== main))].slice(0, 2),
        outcomes: (i.outcomes ?? []).slice(0, 4), description: i.description ?? '', why: i.why ? String(i.why).slice(0, 200) : undefined, sources: [...new Set([...(i.sources ?? []).filter((s) => readyIds.includes(s)), ...(i.type === 'embedded_interactive_app' && w.app ? [w.app] : [])])],
        job: jobOf({ type: i.type, key, job: i.job as ItemJob }),
        concepts: everyConcept ? ids : conceptIds(i.concepts),
        ...(i.type === 'interactive_poll' ? { position: i.position === 'before' ? 'before' as const : 'after' as const } : {}),
        ...(i.type === 'discussion_forum' && i.followsPoll === true ? { followsPoll: true } : {}),
      });
    }
    const notes: string[] = [];
    // every part of the week is taught by some item (QA 2026-12-07: an id the AI wrote in another form used to drop the part)
    backfillParts(mapped, allParts.filter((p) => w.competencies.includes(p.id)));
    // D8: no guided activity where the week's app already practises the same concept (the app is the fixed input)
    const app = mapped.find((i) => i.type === 'embedded_interactive_app'); const ga = mapped.find((i) => i.type === 'guided_activity');
    // the activity keeps the concepts the app does not practise; with none left it is not used
    if (app && ga && (ga.concepts ?? []).some((c) => (app.concepts ?? []).includes(c))) {
      const own = (ga.concepts ?? []).filter((c) => !(app.concepts ?? []).includes(c));
      if (own.length) ga.concepts = own;
      else { mapped.splice(mapped.indexOf(ga), 1); notes.push(courseText(doc) === 'id' ? 'Aktivitas terpandu tidak dipakai: aplikasi minggu ini sudah melatih konsep yang sama.' : 'No guided activity: the app already practises the same concept.'); }
    }
    // a poll and a forum on the same concept: the forum builds on the poll's vote
    const poll = mapped.find((i) => i.type === 'interactive_poll'); const forum = mapped.find((i) => i.type === 'discussion_forum');
    if (poll && forum && (forum.concepts ?? []).some((c) => (poll.concepts ?? []).includes(c))) forum.followsPoll = true;
    if (coreConcepts.length) mapped.push(overviewItem(w.week, w.competencies[0] ?? ''));
    const items = sortWeekItems(mapped);
    fitBudget(items, weekBudget(doc, w.week));
    return {
      week: w.week, phase: w.phase, title: unlabelTitle(w.title ?? ''), question: w.question, competencies: w.competencies.filter((c) => subIds.includes(c)), budget: weekBudget(doc, w.week), finalWeek: false, items,
      mixWhy: [mixWhy, ...notes].filter(Boolean).join(' ').slice(0, 400) || undefined,
      ...(coreConcepts.length ? { coreConcepts, prerequisites: (Array.isArray(j.prerequisites) ? j.prerequisites : []).map((p) => String(p ?? '').trim().slice(0, 200)).filter(Boolean).slice(0, 3) } : {}),
    };
  };
  /** The week overview item (built from the outline when the week is written; no AI). */
  const overviewItem = (week: number, comp: string): Item => ({
    key: `${week}.0`, type: 'week_overview', title: courseText(doc) === 'id' ? `Pengantar minggu ${week}` : `Week ${week} overview`, minutes: 5, points: 0, bloom: 'Remember',
    cpmk: d.cpmk[0]?.id ?? '', mainCompetency: comp, alsoCompetencies: [],
    outcomes: [courseText(doc) === 'id' ? 'Menyebutkan pertanyaan, konsep inti dan kegiatan minggu ini' : 'Name the question, core concepts and activities of this week'],
    description: 'Built from this plan when the week is written: the question of the week, its core concepts, what to know first, every item with its job and minutes, and the total time.',
    sources: [], job: 'overview',
  });

  const results = await mapLimit(teachingWeeks, 3, async (w) => {
    const weekOpts = {
      system: system(doc, 'the course designer (Arsitek)'),
      prompt: `Design the learning items for week ${w.week}: "${w.title}". Question of the week: ${w.question}
Competency parts for this week: ${w.competencies.map((c) => `${c} ${competencyName(doc, c)}`).join('; ')}.
The week has a time budget of ${weekBudget(doc, w.week)} student minutes.

First pick the week's 2 or 3 CORE CONCEPTS: the ideas students must understand this week. Everything else becomes a short "Pendalaman" part of the reading, never a new item.

${mixOf(w) ? `Create these items (decided for the whole course): ${mixOf(w)!.join(', ')}. Why this mix: ${w.mixWhy ?? ''}
Add no forum and no other video. You may add one interactive_poll or one guided_activity only when a core concept would otherwise have no practice item.
For reference, what each kind is for:` : 'Choose the mix of items this week needs. Weeks should differ: do not give every week every kind of item. Item kinds and when to use them:'}
${ITEM_JOBS.replace('VIDEOS', String(doc.profile.videosPerWeek))}
Use 4 to 8 items, at most one of each kind except videos, and at least one practice item (guided_activity, discussion_forum, interactive_poll or the app).${apps.some((a) => a.id === w.app) ? ` This week uses the existing app ${w.app} ${apps.find((a) => a.id === w.app)!.title}.` : ' Do not add an embedded_interactive_app.'}
Every core concept is prepared by the reading and practised by at least one practice item: its number is in the "concepts" of a guided_activity, discussion_forum, interactive_poll or app that really works on it. An app practises only what it really does. If the practice items cannot cover 3 concepts, pick 2 core concepts. No two items do the same job for the same core concept.
"mixWhy": one or two plain sentences for the lecturer: why this week has this mix (what students struggle with, what they practise).
"coreConcepts": 2 or 3 objects {"name": "the term students read, in ${courseText(doc) === 'id' ? 'Bahasa Indonesia' : 'English'}", "en": "the English term exactly as the English video will say it", "oneLine": "one plain sentence in ${courseText(doc) === 'id' ? 'Bahasa Indonesia' : 'English'}"}.
"prerequisites": 0 to 3 things a beginner must know before this week, one short sentence each in the student language ([] if none).
For each item return: type, job (one of the jobs listed for its kind), concepts (the numbers of the core concepts it serves, for example [1, 2]), why (one short sentence: what this item does for students this week), title (student language), minutes, bloom (Remember/Understand/Apply/Analyze/Evaluate/Create), cpmk (one of ${d.cpmk.map((c) => c.id).join(', ')}), mainCompetency (one part id of this week), alsoCompetencies (0-2 part ids), outcomes (2-4 measurable outcomes in the student language, starting with a verb that matches the bloom level), description (3-5 sentences: what this item must cover and which example or case to use), sources (ids from this list that support it: ${readyIds.join(', ')}); a poll also has "position" ("before" or "after"), a forum "followsPoll" (true or false).
Videos take 30-40 minutes including notes; the quiz 25 minutes; the reading 150-200 minutes; the glossary 15-30; the guided activity 120-240 minutes; poll 15; forum 60-90. Titles never start with "Video A" or "Video B". ${NO_LABEL}
Return JSON: {"mixWhy": "...", "coreConcepts": [ … ], "prerequisites": [ … ], "items": [ … ]}${lecturerNotes}

SOURCES list:
${sourceList(doc)}

SOURCES — curriculum document, parts about week ${w.week}:
${weekSection(doc, w.week)}`,
      maxTokens: 7000, temperature: 0.4,
    };
    const valid = (v: any) => {
      if (!Array.isArray(v?.items)) return 'items missing';
      if (!Array.isArray(v?.coreConcepts) || v.coreConcepts.length < 2 || v.coreConcepts.length > 3) return 'need 2 or 3 coreConcepts';
      const types = v.items.map((i: any) => i.type);
      const missing = REQUIRED.filter((t) => !types.includes(t));
      if (missing.length) return `missing item types: ${missing.join(', ')}`;
      const want = mixOf(w); if (want) { const lack = want.filter((t, i) => types.filter((x: string) => x === t).length < want.slice(0, i + 1).filter((x) => x === t).length); if (lack.length) return `missing item types: ${[...new Set(lack)].join(', ')}`; }
      return types.some((t: ItemType) => ACTIVE.includes(t)) ? null : 'add one practice item';
    };
    const j = await llmJson<ItemsJson>(doc, weekOpts, valid);
    const why = (x: ItemsJson) => String(w.mixWhy || x.mixWhy || '').slice(0, 300);
    let week = buildWeek(w, j, why(j));
    // the roles are checked on the built week; a week whose items overlap or leave a concept unpractised is planned once more
    const roles = rolesCheck([week]);
    if (roles.level === 'fix') {
      ctl.note(`Planning week ${w.week} again (${roles.detail.slice(0, 80)})`);
      const practice = week.items.filter((i) => PRACTICE.includes(i.type)).map((i) => `${i.type} (concepts ${(i.concepts ?? []).join(', ') || 'none'})`).join('; ');
      const again = await llmJson<ItemsJson>(doc, { ...weekOpts, prompt: `${weekOpts.prompt}\n\nYOUR PREVIOUS PLAN FOR THIS WEEK HAD THESE PROBLEMS: ${roles.detail}.
Its practice items were: ${practice || 'none'}. Every core concept needs at least one practice item that really works on it. Either list the concept in the "concepts" of a practice item that practises it, or choose 2 core concepts instead of 3 so that each one is practised. Keep the same kinds of items.` }, valid).catch(() => null);
      // keep the plan with fewer role problems
      const count = (x: Week) => { const c = rolesCheck([x]); return c.level === 'fix' ? c.detail.split('. ').length : 0; };
      if (again) { const w2 = buildWeek(w, again, why(again)); if (count(w2) < count(week)) week = w2; }
    }
    // brief 07: a concept still without a practice item is not core; it goes to the reading's "Pendalaman" (no new item)
    week = demoteUnpractised(week, courseText(doc));
    // D8: a core concept still without practice (a week keeps at least 2 core concepts) gets the default poll
    week = practiseEveryConcept(week, courseText(doc));
    fitBudget(week.items, weekBudget(doc, w.week));
    done += 1; ctl.note(`Planning the items of each week (${done} of ${teachingWeeks.length})`);
    return week;
  });
  weeks.push(...results.sort((a, b) => a.week - b.week));

  ctl.step(2);
  const last = sk.weeks.find((w) => w.week === doc.weeksCount) ?? { week: doc.weeksCount, phase: 'Final assessment', title: 'Final assessment', question: 'Can students bring everything together?', competencies: subIds };
  doc.final.branches = doc.final.branches.length ? doc.final.branches : FINAL_DEFAULTS.map((b) => ({ ...b, selected: false, state: 'NOT_STARTED' as const }));
  weeks.push(finalWeek(doc, last.title, last.question, subIds));
  doc.outline = { weeks, generatedAt: now(), draft: 0, changes: [], history: [] };
}

export function finalWeek(doc: CourseDoc, title: string, question: string, subIds: string[]): Week {
  const budget = weekBudget(doc, doc.weeksCount);
  const sel = doc.final.branches.filter((b) => b.selected);
  const subsOf = (areas: string[] = []) => doc.design?.competencies.filter((c) => areas.includes(c.id)).flatMap((c) => c.subs.map((x) => x.id)) ?? [];
  const usedMain = new Set<string>();
  const items: Item[] = sel.map((b, i) => {
    const subs = subsOf(b.competencies);
    const main = subs.find((s) => !usedMain.has(s)) ?? subs[0] ?? subIds[0] ?? '';
    usedMain.add(main);
    return {
      key: `${doc.weeksCount}.${i + 1}`, type: b.kind, title: finalTitle(doc, b.kind), minutes: Math.round(budget / Math.max(1, sel.length)), points: b.points,
      bloom: b.kind === 'capstone_project' ? 'Create' : 'Evaluate', cpmk: doc.design?.cpmk.at(-1)?.id ?? 'CPMK-1',
      mainCompetency: main, alsoCompetencies: subs.filter((s) => s !== main).slice(0, 2), outcomes: b.outcomes ?? [], description: '', sources: [],
    };
  });
  return { week: doc.weeksCount, phase: 'Final assessment', title, question, competencies: subIds, budget, finalWeek: true, items };
}

/** Keep each item in a sensible range; trim the activity if the week is over budget. Unused time stays unused. */
const MINUTES: Partial<Record<ItemType, [number, number]>> = { week_overview: [5, 10], reading_material: [90, 200], glossary: [15, 45], video_lecture: [20, 45], interactive_quiz: [15, 40], guided_activity: [60, 240], interactive_poll: [10, 20], discussion_forum: [30, 90], embedded_interactive_app: [30, 120] };
export function fitBudget(items: Item[], budget: number) {
  for (const i of items) { const r = MINUTES[i.type]; if (r) i.minutes = clamp(i.minutes, r[0], r[1]); }
  const over = items.reduce((s, i) => s + i.minutes, 0) - budget;
  const flex = items.find((i) => i.type === 'guided_activity');
  if (over > 0 && flex) flex.minutes = Math.max(60, flex.minutes - over);
}

async function mapLimit<T, R>(xs: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) { const k = i++; out[k] = await fn(xs[k]); } }));
  return out;
}

/* ======================= outline checks (before approval) ======================= */

const VERB_LEVEL: [number, RegExp][] = [
  [1, /^(menyebutkan|mengingat|mendaftar|mengenali|mendefinisikan|list|recall|define|name)\b/i],
  [2, /^(menjelaskan|mengidentifikasi|menguraikan|merangkum|menafsirkan|mengklasifikasikan|membedakan|membandingkan|explain|identify|describe|summari[sz]e|classify|compare)\b/i],
  [3, /^(menerapkan|menggunakan|menghitung|memetakan|menentukan|menyusun|mengisi|mencatat|mendemonstrasikan|apply|use|calculate|compute|map|complete|prepare)\b/i],
  [4, /^(menganalisis|mendiagnosis|menelaah|menguji|mengurai|membandingkan secara kritis|analy[sz]e|diagnose|examine)\b/i],
  [5, /^(mengevaluasi|menilai|menolak|mempertahankan|membenarkan|menjustifikasi|memutuskan|merekomendasikan|evaluate|judge|justify|defend|recommend)\b/i],
  [6, /^(merancang|menciptakan|merumuskan|mengembangkan|membangun|design|create|formulate|develop|build)\b/i],
];
export const verbLevel = (s: string) => VERB_LEVEL.find(([, re]) => re.test(s.trim()))?.[0] ?? null;

export function outlineChecks(doc: CourseDoc): Check[] {
  const weeks = doc.outline?.weeks ?? [];
  const items = weeks.flatMap((w) => w.items.filter(() => !w.finalWeek).map((i) => ({ ...i, week: w.week })));
  const noGoals = items.filter((i) => !i.outcomes.length);
  const noSource = items.filter((i) => !i.sources.length && !['interactive_quiz', 'interactive_poll', 'week_overview'].includes(i.type));
  const off = items.filter((i) => { const l = BLOOMS.indexOf(i.bloom) + 1; return i.outcomes.some((g) => { const v = verbLevel(g); return v !== null && Math.abs(v - l) >= 2; }); });
  const over = weeks.filter((w) => w.items.reduce((s, i) => s + i.minutes, 0) > w.budget * 1.02);
  const covered = new Set(items.flatMap((i) => [i.mainCompetency, ...i.alsoCompetencies]));
  const subs = doc.design?.competencies.flatMap((c) => c.subs) ?? [];
  const uncovered = subs.filter((s) => !covered.has(s.id));
  const w8 = weeks.find((w) => w.finalWeek);
  const w8new = (w8?.items ?? []).filter((i) => !['capstone_project', 'spoken_interview', 'case_study', 'enrichment_assessment'].includes(i.type));
  const keys = (xs: { key: string }[]) => xs.map((x) => x.key);
  // Module 6 lesson (2026-12-07): "…Startup Fiktif" in the outline reached the item's heading, and the writers copy a
  // "fiktif" from a description; the outline is where it is cheapest to fix
  const labelled = items.filter((i) => inventedLabels([i.title, i.description, ...i.outcomes].join(' ')).length);
  const labelledWeeks = weeks.filter((w) => !w.finalWeek && inventedLabels(`${w.title} ${w.question}`).length);
  const labelWords = [...new Set([...labelled, ...labelledWeeks].flatMap((x) => inventedLabels('items' in x ? `${x.title} ${x.question}` : [x.title, x.description, ...x.outcomes].join(' '))))];
  return [
    { id: 'invented_label', name: 'No case is called made up', what: 'Titles, questions, descriptions and outcomes name a practice case by what it is, without “fiktif” or “fictional”: the writers copy these words into what students read.', ok: !labelled.length && !labelledWeeks.length, level: labelled.length || labelledWeeks.length ? 'fix' : 'ok', detail: labelled.length || labelledWeeks.length ? `Says “${labelWords.join('”, “')}” in ${[...labelledWeeks.map((w) => `week ${w.week}`), ...labelled.map((i) => i.key)].join(', ')}` : 'None found', itemKeys: keys(labelled) },
    { id: 'outcomes', name: 'Every item has learning outcomes', what: 'Each item states what students can do afterwards.', ok: !noGoals.length, level: noGoals.length ? 'fix' : 'ok', detail: noGoals.length ? `${noGoals.length} item(s) have none` : `All ${items.length} items have them`, itemKeys: keys(noGoals) },
    { id: 'sources', name: 'Items are backed by your sources', what: 'Readings, videos and activities point to at least one approved file.', ok: !noSource.length, level: noSource.length ? 'check' : 'ok', detail: noSource.length ? `${noSource.length} item(s) point to no source` : 'Every item points to a source', itemKeys: keys(noSource) },
    { id: 'bloom', name: 'Outcomes match each item’s Bloom level', what: 'The first verb of each outcome fits the item level.', ok: !off.length, level: off.length ? 'check' : 'ok', detail: off.length ? `${off.length} item(s) have an outcome far above or below their level` : 'No big mismatch', itemKeys: keys(off) },
    { id: 'time', name: 'Each week fits its time', what: 'Item minutes add up to no more than the week budget.', ok: !over.length, level: over.length ? 'fix' : 'ok', detail: over.length ? over.map((w) => `Week ${w.week}: ${w.items.reduce((s, i) => s + i.minutes, 0) - w.budget} minutes too many`).join('. ') : 'Every week fits' },
    { id: 'coverage', name: 'Every competency part is taught', what: 'Each part appears in at least one item in weeks 1-7.', ok: !uncovered.length, level: uncovered.length ? 'fix' : 'ok', detail: uncovered.length ? `Not taught: ${uncovered.map((s) => s.title).join(', ')}` : `All ${subs.length} parts are taught` },
    { id: 'week8', name: 'The last week only assesses', what: 'No new lessons in the final week.', ok: !w8new.length, level: w8new.length ? 'fix' : 'ok', detail: w8new.length ? 'Move these items to an earlier week' : 'Assessment only', itemKeys: keys(w8new) },
    // brief 07: each item has a job, forums in a few weeks, the fixed order (shared/outline.ts)
    rolesCheck(weeks), forumWeeksCheck(weeks), orderCheck(weeks),
    // brief 05: the chosen final parts add up to the final weight; one main part, rarely two
    ...finalSetChecks(doc),
  ];
}

export const outlineHash = (doc: CourseDoc) => sha256(JSON.stringify(doc.outline?.weeks ?? [])).slice(0, 12);

/* ============================ 5. weekly materials ============================ */

const CONTENT_TYPES: ItemType[] = ['week_overview', 'reading_material', 'glossary', 'guided_activity', 'interactive_poll', 'discussion_forum', 'embedded_interactive_app'];
export const isContentItem = (t: ItemType) => CONTENT_TYPES.includes(t);

const FORMAT: Partial<Record<ItemType, string>> = {
  glossary: '6 to 10 terms of this week, taken from the reading (the terms it writes in bold first), as one plain list: no "##" groups, no table, at most 300 words. Each entry on one line: "- **Indonesian term** (*English term exactly as the video says it*): the meaning in one short sentence. Contoh: one short example." The meaning is the one the reading gives, said in new, shorter words: never 8 words in a row from the reading (students have just read it; the glossary is a reminder, not a copy). The example is a new one, not the example of the reading. Leave out the English term only when the term itself is English.',
};

/** The format text for the writer of one item; the reading's depends on the week's videos and core concepts (brief 02). */
export function formatOf(doc: CourseDoc, w: Week, it: Item): string | undefined {
  const lang = courseText(doc);
  if (it.type === 'guided_activity') return gaFormat(lang);
  if (it.type === 'discussion_forum') return forumFormat(lang);
  if (it.type === 'embedded_interactive_app') return appFormat(lang);
  if (it.type === 'interactive_poll') return pollFormat(lang, { position: it.position, check: jobOf(it) === 'misconception_check', followsForum: w.items.some((i) => i.type === 'discussion_forum' && i.followsPoll) });
  // an English course's glossary lists English terms (QA 2026-12-07: it copied the Indonesian "**arus kas** (*cash flow*)" form,
  // and half its terms were not in the English reading)
  if (it.type === 'glossary' && lang === 'en') return '6 to 10 terms of this week, taken from the reading (the terms it writes in bold first), as one plain list: no "##" groups, no table, at most 300 words. Each entry on one line, in English: "- **term exactly as the reading writes it**: the meaning in one short sentence. Example: one short example." The meaning is the one the reading gives, said in new, shorter words: never 8 words in a row from the reading. The example is a new one, not the example of the reading. Only terms the reading uses.';
  if (it.type !== 'reading_material') return FORMAT[it.type];
  const videos = w.items.filter((i) => i.type === 'video_lecture').map((v) => ({ title: v.title, job: jobOf(v) ? JOB_LABEL[jobOf(v)!] : undefined }));
  return readingFormat(courseText(doc), { videos, concepts: w.coreConcepts?.length ?? 0 });
}

export async function generateWeekContent(doc: CourseDoc, week: number, ctl: JobCtl, instruction?: string, tips?: string) {
  const w = doc.outline?.weeks.find((x) => x.week === week);
  if (!w) throw new Error('This week is not in the outline.');
  const cw: ContentWeek = doc.content[week] ?? { state: 'GENERATING', items: {} };
  cw.state = 'GENERATING'; cw.error = undefined; cw.items = {}; cw.checks = undefined; cw.review = undefined;
  doc.content[week] = cw;
  const items = w.items.filter((i) => isContentItem(i.type));
  const section = weekSection(doc, week, 12_000);
  ctl.step(1);
  let n = 0;
  const done = () => { n += 1; ctl.note(`Writing and polishing the items (${n} of ${items.length})`); };
  // Brief 07: the overview is built from the outline (no AI). The reading comes first and introduces the core concepts
  // with their English terms; the glossary is then taken from the reading; every other item uses both.
  for (const it of items.filter((i) => i.type === 'week_overview')) { cw.items[it.key] = overviewContent(doc, w); done(); }
  for (const it of items.filter((i) => i.type === 'reading_material')) { cw.items[it.key] = await writeAndPolish(doc, w, it, section, [], instruction, tips); done(); }
  let weekTerms: CourseTerm[] = [];
  for (const it of items.filter((i) => i.type === 'glossary')) {
    cw.items[it.key] = await writeGlossary(doc, w, it, section, weekTerms, ctl, instruction, tips);
    weekTerms = mergeTerms(weekTerms, parseGlossaryTerms(cw.items[it.key].markdown, week)); done();
  }
  // the poll comes before the forum, so the forum can build on it without telling the same case (brief 06)
  for (const it of items.filter((i) => i.type === 'interactive_poll')) { cw.items[it.key] = await writeFitted(doc, w, it, section, weekTerms, instruction, tips, ctl); done(); }
  await mapLimit(items.filter((i) => !['week_overview', 'reading_material', 'glossary', 'interactive_poll'].includes(i.type)), 3, async (it) => {
    cw.items[it.key] = await writeFitted(doc, w, it, section, weekTerms, instruction, tips, ctl); done();
  });
  ctl.step(2);
  cw.checks = contentChecks(doc, week);
  ctl.step(3);
  await reviewWeek(doc, week, items, section);
  cw.state = 'IN_REVIEW';
}

/**
 * The glossary, after the reading (brief 07): every term the reading writes in bold is in a glossary, and no entry the
 * reading never uses; and (8 December 2026) no meaning copies the reading word for word. A glossary with any of these
 * is written once more with what to change, and the version with fewer problems stays. Last, the reading keeps bold
 * only on terms a glossary explains. Returns the glossary; the reading may lose some bold (only asterisks go).
 */
async function writeGlossary(doc: CourseDoc, w: Week, it: Item, section: string, weekTerms: CourseTerm[], ctl: JobCtl | undefined, instruction?: string, tips?: string): Promise<ContentItem> {
  const cw = doc.content[w.week]!;
  let out = await writeAndPolish(doc, w, it, section, weekTerms, instruction, tips);
  const reading = w.items.find((i) => i.type === 'reading_material'); const rmd = reading ? cw.items[reading.key]?.markdown : undefined;
  if (!reading || !rmd) return out;
  const synced = plannedWithConcepts(w);
  const known = mergeTerms(doc.terms ?? [], earlierGlossaryTerms(doc, w.week));
  const look = (md: string) => { const s = synced ? glossarySync(rmd, md, known, w.week) : { notInGlossary: [], missingInReading: [] }; return { ...s, copies: glossaryCopies(rmd, md) }; };
  const problems = (md: string) => { const s = look(md); return s.notInGlossary.length + s.missingInReading.length + s.copies.length; };
  const first = look(out.markdown);
  if (first.notInGlossary.length || first.missingInReading.length || first.copies.length) {
    // also an entry the reading never uses (QA 2026-12-07: the six-entry minimum kept 5 such entries of an English glossary)
    const copied = [...new Set(first.copies.map((c) => c.term))];
    ctl?.note(`Glossary ${it.key}: ${[first.notInGlossary.length ? `misses ${first.notInGlossary.join(', ')}` : '', first.missingInReading.length ? `has ${first.missingInReading.join(', ')}, which the reading never uses` : '', copied.length ? `copies the reading for ${copied.join(', ')}` : ''].filter(Boolean).join('; ')}: writing it once more`);
    const ask = [
      first.notInGlossary.length ? `The glossary must also define these terms the reading writes in bold: ${first.notInGlossary.join(', ')}.` : '',
      first.missingInReading.length ? `Leave out these entries: the reading never uses them: ${first.missingInReading.join(', ')}.` : '',
      copied.length ? `These meanings copy the reading word for word: ${first.copies.slice(0, 6).map((c) => `${c.term} ("${c.phrase}")`).join('; ')}. Say each of them in new, shorter words with the same meaning, and give a new example (a name of a law, standard or organisation may stay).` : '',
      'Keep 6 to 10 entries, all of them terms the reading uses.',
    ].filter(Boolean).join(' ');
    cw.items[it.key] = out; // writeItem revises the version it finds there
    const again = await writeAndPolish(doc, w, it, section, weekTerms, `${instruction ? `${instruction}\n` : ''}${ask}`, tips).catch(() => null);
    if (again && problems(again.markdown) < problems(out.markdown)) out = again;
  }
  // last: the reading keeps bold only on terms a glossary explains (only asterisks go), so glossary_sync holds
  if (synced) {
    const fixed = boldOnlyGlossary(rmd, out.markdown, known, w.week);
    if (fixed.unbolded.length) { cw.items[reading.key] = { ...cw.items[reading.key], markdown: fixed.markdown, words: words(fixed.markdown) }; ctl?.note(`Reading: bold taken off ${fixed.unbolded.join(', ')} (not in a glossary)`); }
  }
  return out;
}

/** Rewrite one item of a written week, then re-run the checks and the review. */
export async function rewriteItem(doc: CourseDoc, week: number, key: string, ctl: JobCtl, instruction?: string) {
  const w = doc.outline?.weeks.find((x) => x.week === week); const cw = doc.content[week];
  const it = w?.items.find((i) => i.key === key);
  if (!w || !cw || !it) throw new Error('This item is not in the written week.');
  ctl.step(0);
  const section = weekSection(doc, week, 12_000);
  cw.items[key] = it.type === 'week_overview' ? overviewContent(doc, w)
    // a glossary is written against the reading (its own entries are not given back to it as terms to keep)
    : it.type === 'glossary' ? await writeGlossary(doc, w, it, section, [], ctl, instruction)
    : await writeFitted(doc, w, it, section, weekGlossaryTerms(doc, week), instruction, undefined, ctl);
  ctl.step(1);
  cw.checks = contentChecks(doc, week);
  await reviewWeek(doc, week, w.items.filter((i) => isContentItem(i.type)), section);
  cw.state = 'IN_REVIEW';
}

/**
 * "Make the language simpler": the polish pass again, with the sentences the second review found hard. Only the
 * wording changes, and the result is kept only if every fact survived (a full rewrite is the "Rewrite" button).
 */
export async function simplifyItem(doc: CourseDoc, week: number, key: string, ctl: JobCtl) {
  const w = doc.outline?.weeks.find((x) => x.week === week); const cw = doc.content[week];
  const it = w?.items.find((i) => i.key === key); const cur = cw?.items[key];
  if (!w || !cw || !it || !cur) throw new Error('This item is not in the written week.');
  if (it.type === 'week_overview') throw new Error('The week overview is built from the outline. Change the outline, then press Rewrite to build it again.');
  ctl.step(0);
  const hard = (cw.review?.plain ?? []).filter((p) => p.itemKey === key);
  const res = await polishItem(doc, w, it, cur.markdown, weekGlossaryTerms(doc, week), hard);
  cw.items[key] = { ...cur, ...res, words: words(res.markdown), generatedAt: res.polish.kept ? now() : cur.generatedAt };
  if (res.polish.kept) cw.review = cw.review && { ...cw.review, plain: (cw.review.plain ?? []).filter((p) => p.itemKey !== key) };
  ctl.step(1);
  cw.checks = contentChecks(doc, week);
  if (cw.state === 'APPROVED' && res.polish.kept) cw.state = 'IN_REVIEW';
  return res.polish;
}

/** Remove one picture (by its number in the reading) from a written reading: its lines, its file and its data (brief 02 §3.6). */
export function removeFigure(doc: CourseDoc, week: number, key: string, n: number) {
  const w = doc.outline?.weeks.find((x) => x.week === week); const cw = doc.content[week]; const it = w?.items.find((i) => i.key === key); const cur = cw?.items[key];
  const v = cur?.visuals?.[n];
  if (!w || !cw || !it || !cur || !v) throw new Error('This picture is not in the reading.');
  const markdown = removeVisual(doc.id, it, cur.markdown, v);
  const visuals = (cur.visuals ?? []).filter((_, i) => i !== n);
  cw.items[key] = { ...cur, markdown, words: words(markdown), visuals, generatedAt: now(), polish: undefined };
  cw.checks = contentChecks(doc, week);
  if (cw.state === 'APPROVED') cw.state = 'IN_REVIEW';
}

/** Draw the pictures of a written reading again (one text call, no image AI); the text itself does not change. */
export async function redrawFigures(doc: CourseDoc, week: number, key: string, ctl: JobCtl) {
  const w = doc.outline?.weeks.find((x) => x.week === week); const cw = doc.content[week]; const it = w?.items.find((i) => i.key === key); const cur = cw?.items[key];
  if (!w || !cw || !it || !cur || it.type !== 'reading_material') throw new Error('Only a written reading has pictures.');
  ctl.step(0);
  let md = cur.markdown;
  for (const v of cur.visuals ?? []) md = removeVisual(doc.id, it, md, v);
  const d = await designReading(doc, w, it, md, { system: system(doc, 'the figure designer', courseText(doc)), section: weekSection(doc, week, 12_000), lang: courseText(doc) });
  cw.items[key] = { ...cur, markdown: d.markdown, words: words(d.markdown), visuals: d.visuals, formulas: d.formulas.length ? d.formulas : cur.formulas, generatedAt: now(), polish: undefined };
  ctl.step(1);
  cw.checks = contentChecks(doc, week);
  if (cw.state === 'APPROVED') cw.state = 'IN_REVIEW';
}

/** Replace long dashes with commas in one item or in the whole week (no AI; number ranges such as 2019–2023 stay). */
export function fixWeekDashes(doc: CourseDoc, week: number, key?: string) {
  const cw = doc.content[week]; if (!cw) return 0;
  let changed = 0;
  for (const [k, v] of Object.entries(cw.items)) {
    if (key && k !== key) continue;
    const md = fixDashes(v.markdown);
    if (md !== v.markdown) { v.markdown = md; v.words = words(md); v.generatedAt = now(); changed += 1; }
  }
  if (changed) { cw.checks = contentChecks(doc, week); if (cw.state === 'APPROVED') cw.state = 'IN_REVIEW'; }
  return changed;
}

/** Terms from this week's glossary when it is written but not yet on the course list. */
function weekGlossaryTerms(doc: CourseDoc, week: number) {
  const w = doc.outline?.weeks.find((x) => x.week === week); const cw = doc.content[week];
  return (w?.items ?? []).filter((i) => i.type === 'glossary' && cw?.items[i.key]).reduce<CourseTerm[]>((a, i) => mergeTerms(a, parseGlossaryTerms(cw.items[i.key].markdown, week)), []);
}

/** Write an item, then polish its wording (two text calls). The draft is kept when the polish changed a fact. */
async function writeAndPolish(doc: CourseDoc, w: Week, it: Item, section: string, weekTerms: CourseTerm[], instruction?: string, tips?: string): Promise<ContentItem> {
  const draft = await writeItem(doc, w, it, section, weekTerms, instruction, tips);
  // a poll is data rendered from JSON (brief 06): its wording is checked, not polished, so the parts stay apart
  if (it.type === 'interactive_poll') return { ...draft, draftHash: sha256(draft.markdown).slice(0, 16) };
  let res = await polishItem(doc, w, it, draft.markdown, weekTerms);
  // QA 2026-12-07: an edit thrown away because it changed a fact (an app's title) is tried once more, told what it changed
  const lost = 'lost' in res.polish ? res.polish.lost ?? [] : [];
  if (!res.polish.kept && lost.length) {
    const again = await polishItem(doc, w, it, draft.markdown, weekTerms, [], [], lost);
    if (again.polish.kept) res = again;
  }
  // QA 2026-12-07 (brief 01): what the language checks still find goes back to the editor once, sentence by sentence;
  // the second edit stays only if it kept every fact and leaves fewer such sentences
  // the made-up examples too: a "fiktif" label, a "Bayangkan …" opener, a company name no reference gives
  const style = { ...textStyle(doc), type: it.type, refText: refTextOf(doc) };
  const left = styleLeftovers(res.markdown, style);
  if (left.length) {
    const again = await polishItem(doc, w, it, res.markdown, weekTerms, [], left);
    if (again.polish.kept && styleLeftovers(again.markdown, style).length < left.length) res = { markdown: again.markdown, polish: { ...again.polish, draftWords: words(draft.markdown) } };
  }
  // a made-up example the editor still left worded as made up is retold sentence by sentence (guarded; no call when none is left)
  const retold = await retellMadeUp(doc, res.markdown, { type: it.type, refText: style.refText });
  if (retold.changed) res = { ...res, markdown: retold.markdown };
  // a label left in a heading, a table head or on a line of its own ("## Skenario (contoh fiktif)") goes; no other word changes
  let markdown = unlabelHeadings(fitToReading(doc, w, it, res.markdown));
  // formatting only, no word changes: list items without bold labels (activities), one bold phrase per paragraph (reading)
  if (['guided_activity', 'discussion_forum', 'embedded_interactive_app'].includes(it.type)) markdown = unboldListLabels(markdown);
  // numbers are text, not code: an app guide showed a cell value as `Rp120,000,000` (8 December 2026)
  markdown = uncodeNumbers(markdown, courseText(doc)).markdown;
  if (it.type === 'reading_material') markdown = oneBoldPerParagraph(markdown);
  const extra: Pick<ContentItem, 'visuals' | 'formulas' | 'replyPrompt'> = {};
  if (it.type === 'discussion_forum') { markdown = withReplyBox(markdown, courseText(doc)); extra.replyPrompt = replyPromptOf(markdown); }
  if (it.type === 'reading_material') {
    // brief 02: pictures for each core concept and the formulas as data (drawn by the server, no image AI)
    const d = await designReading(doc, w, it, markdown, { system: system(doc, 'the figure designer', courseText(doc)), section, lang: courseText(doc) });
    markdown = d.markdown;
    if (d.visuals.length) extra.visuals = d.visuals;
    if (d.formulas.length) extra.formulas = d.formulas;
  }
  return { ...draft, markdown, words: words(markdown), draftHash: sha256(draft.markdown).slice(0, 16), polish: res.polish, ...extra };
}

const FITTED: ItemType[] = ['guided_activity', 'interactive_poll', 'discussion_forum', 'embedded_interactive_app'];
/**
 * Brief 06 (QA 2026-12-07: a guided activity of 476 words and 8 steps, a poll that told the reading's case again): an
 * activity, poll, forum or app guide outside its shape is written once more with what to change, as a revision of the
 * first version. The version closer to the shape stays; other items are returned as written.
 */
async function writeFitted(doc: CourseDoc, w: Week, it: Item, section: string, weekTerms: CourseTerm[], instruction?: string, tips?: string, ctl?: JobCtl): Promise<ContentItem> {
  const first = await writeAndPolish(doc, w, it, section, weekTerms, instruction, tips);
  if (!FITTED.includes(it.type)) return first;
  const r = w.items.find((i) => i.type === 'reading_material'); const rmd = r ? doc.content[w.week]?.items[r.key]?.markdown : undefined;
  const ctx = { lang: courseText(doc), reading: rmd ? splitForPolish(rmd).body : undefined };
  const fit = activityFit(it.type, first.markdown, ctx);
  if (!fit.problems.length) return first;
  ctl?.note(`${it.title}: ${fit.problems.join('; ')}: writing it once more`);
  const cw = doc.content[w.week];
  if (cw) cw.items[it.key] = first; // writeItem revises the version it finds there
  const again = await writeAndPolish(doc, w, it, section, weekTerms, `${instruction ? `${instruction}\n` : ''}${fitAsk(it.type, fit)}`, tips).catch(() => null);
  return again && activityFit(it.type, again.markdown, ctx).score < fit.score ? again : first;
}

/**
 * Brief 07, after writing (formatting and selection only, no word of a sentence changes): the reading keeps bold on at
 * most 10 terms, core concepts first, so the glossary can hold them all; the glossary leaves out an entry the reading
 * never uses, as long as 6 entries stay. Weeks planned before core concepts are left as written.
 */
function fitToReading(doc: CourseDoc, w: Week, it: Item, md: string): string {
  if (!plannedWithConcepts(w)) return md;
  if (it.type === 'reading_material') return limitBoldTerms(md, w.coreConcepts ?? []).markdown;
  if (it.type === 'glossary') {
    const r = w.items.find((i) => i.type === 'reading_material');
    const reading = r ? doc.content[w.week]?.items[r.key]?.markdown : undefined;
    return reading ? keepGlossaryInReading(md, reading, w.week).markdown : md;
  }
  return md;
}

/** The week overview, built from the outline (brief 07; no AI call). */
function overviewContent(doc: CourseDoc, w: Week): ContentItem {
  const markdown = weekOverviewMarkdown(w, courseText(doc));
  return { markdown, words: words(markdown), generatedAt: now() };
}

/** What the writer must know about the item's place in the week (brief 07): its job, its concepts, and its neighbours. */
function roleLines(doc: CourseDoc, w: Week, it: Item): string {
  if (!plannedWithConcepts(w)) return '';
  const id = courseText(doc) === 'id';
  const job = jobOf(it);
  const cs = (w.coreConcepts ?? []).filter((c) => !it.concepts?.length || it.concepts.includes(c.id));
  const lines: string[] = [];
  if (job) lines.push(`THIS ITEM'S JOB IN THE WEEK: ${JOB_LABEL[job]}. Do only this job: the other items of the week do the rest.`);
  if (cs.length) lines.push(`CORE CONCEPTS IT SERVES: ${cs.map((c) => `${c.name}${c.en ? ` (English term in the video: ${c.en})` : ''}: ${c.oneLine}`).join('; ')}`);
  if (it.type === 'reading_material') lines.push(`Introduce each core concept: write its term in bold the first time${id ? ', with the English term in brackets and italics, for example **arus kas** (*cash flow*),' : ','} then its definition in its own sentence. Write in bold only the 6 to 10 most important terms of the week (the core concepts first): the glossary is made from them. Anything beyond the core concepts goes into the optional "Pendalaman" section at the end of the reading.`);
  if (it.type === 'glossary') {
    const r = w.items.find((i) => i.type === 'reading_material');
    const md = r ? doc.content[w.week]?.items[r.key]?.markdown : undefined;
    const bold = md ? boldTerms(md) : [];
    if (bold.length) lines.push(`THE TERMS THE READING WRITES IN BOLD: ${bold.join('; ')}. The glossary has every one of these terms${bold.length < 6 ? `, plus ${6 - bold.length} or more other terms that the reading uses and explains` : ''}, and no term the reading does not use.`);
    if (md) lines.push(`THE READING OF THIS WEEK (take the terms and their meanings from it, then say each meaning in new, shorter words: do not copy its sentences):
${cut(splitForPolish(md).body, 7000)}`);
  }
  if (['guided_activity', 'interactive_poll', 'discussion_forum'].includes(it.type)) {
    const r = w.items.find((i) => i.type === 'reading_material'); const md = r ? doc.content[w.week]?.items[r.key]?.markdown : undefined;
    if (md) lines.push(`THE READING OF THIS WEEK (students have read it: use another case than its example, and do not explain its concepts again):
${cut(splitForPolish(md).body, 3500)}`);
  }
  if (it.type === 'discussion_forum') {
    const po = w.items.find((i) => i.type === 'interactive_poll'); const p = po && doc.content[w.week]?.items[po.key]?.poll;
    if (p) lines.push(`THE WEEK'S POLL (students have answered it: do not tell its case again${it.followsPoll ? '; build on their vote instead' : ''}): ${p.scenario} ${p.question}`);
  }
  if (it.type === 'discussion_forum' && it.followsPoll) lines.push("This forum builds on the week's poll: students defend the answer they chose in the poll. Do NOT retell the poll's case or copy its sentences: open with \"In this week's poll you chose one option …\" and add something new (a complication, a new number from the sources, or a counter-argument).");
  return lines.join('\n');
}

const ITEM_NAMES: Partial<Record<ItemType, string>> = { reading_material: 'reading', glossary: 'glossary', guided_activity: 'guided activity', interactive_poll: 'poll', discussion_forum: 'discussion prompt', embedded_interactive_app: 'guide to an interactive app' };

/**
 * The polish pass (brief 01 §3.5d): an edit of the wording only, following the four steps of the humanizer skill
 * (blader/humanizer, MIT). The reference list and the lecturer's notes are not sent and come back unchanged. The
 * result is compared with the draft (shared/style.ts acceptPolish) and kept only when every fact survived.
 */
export async function polishItem(doc: CourseDoc, w: Week, it: Item, draft: string, weekTerms: CourseTerm[], hard: PlainFinding[] = [], fix: StyleLeft[] = [], keep: string[] = []) {
  const { body, tail } = splitForPolish(draft);
  const lang = courseText(doc);
  const at = now();
  const simpler = hard.length ? true : undefined;
  const draftWords = words(draft);
  let out = '';
  try {
    out = await llm(doc, {
      system: system(doc, 'the language editor', lang),
      prompt: `Edit the wording of this ${ITEM_NAMES[it.type] ?? 'text'} for week ${w.week} so a first-year student from any major can follow it after one read. This is an edit, not a new text. Work in four steps and return only the result of step 4:
${POLISH_STEPS}
${hard.length ? `\nTHE SECOND REVIEW FOUND THESE SENTENCES HARD TO FOLLOW. Make each one simpler (a suggestion is given; keep its facts):\n${hard.map((h) => `- "${h.sentence}" -> for example: "${h.simpler}"`).join('\n')}\n` : ''}${fix.length ? `\nTHE CHECKS STILL FIND THESE SENTENCES. Rewrite each one as asked and keep every fact; leave the rest of the text as it is:\n${fix.map((x) => `- "${x.sentence}" (${x.why})`).join('\n')}\n` : ''}${keep.length ? `\nAN EARLIER EDIT OF THIS TEXT CHANGED THESE (written here without capitals and signs). Keep each one exactly as the text writes it, with its capitals and signs:\n${keep.map((k) => `- ${k}`).join('\n')}\n` : ''}
${termsFor(doc, w.week, lang, weekTerms, { definitions: false })}

TEXT TO EDIT:
${body.trim()}`,
      maxTokens: 6000, temperature: 0.3,
    });
  } catch (e) {
    return { markdown: draft, polish: { at, kept: false, draftWords, why: `the edit failed (${(e as Error).message.slice(0, 120)})`, ...(simpler ? { simpler } : {}) } };
  }
  const polished = out.replace(/^```(?:markdown|md)?\s*|```\s*$/g, '').trim();
  const verdict = acceptPolish(body, polished);
  if (!verdict.ok) return { markdown: draft, polish: { at, kept: false, draftWords, lost: verdict.lost.slice(0, 12), why: verdict.why, ...(simpler ? { simpler } : {}) } };
  return { markdown: tail ? `${polished}\n\n${tail.trim()}` : polished, polish: { at, kept: true, draftWords, ...(simpler ? { simpler } : {}) } };
}

async function writeItem(doc: CourseDoc, w: Week, it: Item, section: string, weekTerms: CourseTerm[], instruction?: string, tips?: string) {
  const before = instruction ? doc.content[w.week]?.items[it.key]?.markdown : undefined;
  const week = w.week;
  const srcs = it.sources.map((s) => doc.sources.find((x) => x.id === s)).filter((s) => s && citeable(s)) as CourseDoc['sources'];
  // App guides also read the app's own README/notes (context only; never listed as references).
  const dirOf = (rel = '') => rel.replace(/[\\/][^\\/]*$/, '');
  const appNotes = it.type === 'embedded_interactive_app'
    ? doc.sources.filter((n) => n.role === 'notes' && n.status === 'ready' && srcs.some((a) => a.role === 'app' && dirOf(a.relPath) === dirOf(n.relPath))) : [];
  const cited = [...srcs.filter((s) => s.role !== 'curriculum'), ...appNotes].map((src) => `### ${src.title}\n${cut(sourceText(doc, src.id), 5000)}`).join('\n\n');
  // QA 2026-12-07: the plan is the lecturer's, not a student reference (every reading listed it); only the other files may be cited
  const titles = srcs.filter((s) => s.role !== 'curriculum').map((s) => s.title);
  // the week's pages get the terms without their stored meanings (they copied them, 8 December 2026)
  const terms = termsFor(doc, week, courseText(doc), weekTerms, { definitions: false });
  const roles = roleLines(doc, w, it);
  const isPoll = it.type === 'interactive_poll';
  const ask = isPoll ? (o: Parameters<typeof llmJson>[1]) => llmJson<Record<string, unknown>>(doc, o, (v) => (cleanPoll(v) ? null : 'need a scenario, a question and 3 or 4 options with text')) : llm.bind(null, doc);
  const md = await ask({
      system: system(doc, 'the materials writer (Pustaka)', courseText(doc)),
      prompt: `Write the "${it.title}" item for week ${week} ("${w.title}"). ${isPoll ? '' : 'Format: '}${formatOf(doc, w, it)}
${isPoll ? 'The title of the poll is given; do not return it.' : 'Start with a "# " title. Write in Markdown.'}
${roles ? `${roles}
` : ''}${terms ? `${terms}\n${it.type === 'glossary' ? 'A concept already on this list keeps exactly its term and English term, and the same meaning said in this glossary\'s own words; add the new terms of this week.'
    : it.type === 'reading_material' ? 'Explain each term of this week the first time the reading uses it (definition in its own sentence).'
    : 'The reading and the glossary already explain these terms: use them exactly as listed, without defining them again.'}\n` : ''}
What it must cover: ${it.description}
Learning outcomes:
${it.outcomes.map((o, k) => `${k + 1}. ${o}`).join('\n')}
Competency: ${competencyName(doc, it.mainCompetency)}. Bloom level: ${it.bloom}.
${tips ? `THE LECTURER'S TIPS AND CONTEXT FOR THE MATERIALS (follow them, but keep every fact supported by the sources): ${cut(tips, 1500)}
` : ''}${instruction ? `THE LECTURER ASKS FOR THIS CHANGE (follow it, but keep every fact supported by the sources): ${instruction}\n${before ? `Current version to revise (keep what already works):\n${cut(before, 7000)}\n` : ''}` : ''}
${(doc.design?.rules ?? []).filter((r) => r.week === week).map((r) => `Fact to get right (explain it in your own words; never copy this sentence, never write "Mahasiswa harus dapat"): ${r.text}`).join('\n')}

SOURCES — curriculum document, parts about week ${week}:
${section}

${cited ? `SOURCES — other files:\n${cited}` : ''}

${titles.length ? `SOURCES — the ONLY titles a reference list may contain: ${titles.join('; ')}. Never list the curriculum document. Do not list books or reports that are only mentioned inside these files.` : 'SOURCES — no file here may be listed as a reference (the curriculum document is the lecturer\'s plan). Keep the reference heading with no entries under it; the app fills it.'}`,
    maxTokens: 6000, temperature: 0.5,
  });
  if (isPoll) {
    // brief 06: the poll is data; the Markdown is rendered from it (what students see first, what is shown after voting apart)
    const poll = cleanPoll(md)!; const markdown = pollMarkdown(poll, it.title, courseText(doc));
    return { markdown, words: words(markdown), generatedAt: now(), poll };
  }
  const clean = planRefsOut((md as string).replace(/^```(?:markdown|md)?\s*|```\s*$/g, '').trim(), planRefsFor(doc));
  return { markdown: clean, words: words(clean), generatedAt: now() };
}

/** What `planRefsOut` needs: the plan's titles, the lecturer's chosen books and articles (titles only) and the language. */
export const planRefsFor = (doc: CourseDoc) => ({
  plan: doc.sources.filter((s) => s.role === 'curriculum').map((s) => s.title),
  further: doc.sources.filter((s) => (s.role === 'book' || s.role === 'article') && (s.status === 'ready' || s.status === 'link_only') && !s.lecturerOnly).map((s) => s.title).slice(0, 6),
  lang: (doc.language === 'id-ID' ? 'id' : 'en') as 'id' | 'en',
});

async function reviewWeek(doc: CourseDoc, week: number, items: Item[], section: string) {
  const cw = doc.content[week];
  const gloss = weekGlossaryTerms(doc, week);
  const review = await llmJson<{ summary: string; findings: Finding[]; plain?: PlainFinding[]; terms?: TermFinding[] }>(doc, {
    system: system(doc, 'the reviewer', courseText(doc)),
    prompt: `Review the week ${week} materials against the outline and the sources. Look for: statements not supported by the sources, numbers that look invented, items that miss their outcomes, wrong language level, and anything confusing for students.
Then read as a first-year student from any major who has never studied this topic (PLAIN LANGUAGE):
- "plain": up to 5 sentences such a student would need to read twice, copied exactly from the materials, each with a simpler version that keeps every fact;
- "terms": terms used before they are explained, and terms of this week's glossary that a reading or activity uses without explaining them.
Return JSON: {"summary": "2 sentences for the lecturer", "findings": [{"severity": "fix" | "check" | "note", "itemKey": "${items[0]?.key}", "text": "one plain sentence"}], "plain": [{"itemKey": "...", "sentence": "the exact sentence from the item", "simpler": "..."}], "terms": [{"itemKey": "...", "term": "...", "problem": "one plain sentence"}]}  (0-6 findings, most important first)

OUTLINE:
${items.map((i) => `${i.key} ${i.title}: ${i.outcomes.join(' / ')}`).join('\n')}
${gloss.length ? `\nTHIS WEEK'S GLOSSARY TERMS: ${gloss.map((t) => `${t.term}${t.en ? ` (${t.en})` : ''}`).join('; ')}\n` : ''}
MATERIALS:
${items.map((i) => `=== ${i.key} ${i.title}\n${cut(cw.items[i.key]?.markdown ?? '', 6000)}`).join('\n\n')}

SOURCES — curriculum document, week ${week}:
${cut(section, 8000)}`,
    maxTokens: 3500, temperature: 0.2,
  });
  const keys = new Set(items.map((i) => i.key));
  const flat = (x: string) => String(x ?? '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
  // a hard sentence is kept only when it really is in that item (the reviewer must quote it, not paraphrase it)
  const plain = (Array.isArray(review.plain) ? review.plain : [])
    .filter((p) => p && keys.has(p.itemKey) && flat(p.sentence).length > 10 && flat(p.simpler) && flat(cw.items[p.itemKey]?.markdown ?? '').includes(flat(p.sentence)))
    .slice(0, 5).map((p) => ({ itemKey: p.itemKey, sentence: flat(p.sentence), simpler: flat(p.simpler) }));
  const terms = (Array.isArray(review.terms) ? review.terms : [])
    .filter((t) => t && keys.has(t.itemKey) && flat(t.term) && flat(t.problem)).slice(0, 8)
    .map((t) => ({ itemKey: t.itemKey, term: flat(t.term), problem: flat(t.problem) }));
  cw.review = { summary: review.summary ?? '', findings: (review.findings ?? []).filter((f) => f?.text).slice(0, 6), plain, terms };
}

const CODE_RE = /\b(ITEM-\d|CPMK-?\d|CLO-?\d|COMP-[A-Z]|C\d\.\d|W\d{1,2}\b|GENERATED_EXAMPLE|SOURCE_NEEDED)/;
export function contentChecks(doc: CourseDoc, week: number): Check[] {
  const cw = doc.content[week];
  const w = doc.outline?.weeks.find((x) => x.week === week);
  if (!cw || !w) return [];
  const entries = Object.entries(cw.items);
  const studentText = (md: string) => md.split(/##\s*Catatan untuk dosen/i)[0];
  const codes = entries.filter(([, v]) => CODE_RE.test(studentText(v.markdown)));
  const links = entries.filter(([, v]) => /https?:\/\//.test(v.markdown));
  const minWords: Partial<Record<ItemType, number>> = { reading_material: 800, glossary: 120, guided_activity: 250, interactive_poll: 80, discussion_forum: 150, embedded_interactive_app: 150 };
  const short = entries.filter(([k, v]) => { const it = w.items.find((i) => i.key === k); return it && v.words < (minWords[it.type] ?? 0); });
  const reading = entries.find(([k]) => w.items.find((i) => i.key === k)?.type === 'reading_material');
  const cites = reading ? /daftar pustaka|referensi|references/i.test(reading[1].markdown) : true;
  const money = entries.filter(([, v]) => /\bRp\s?\d+(?:[.,]\d+)?\s?(?:M|jt|rb)\b/i.test(v.markdown));
  const idWords = (s: string) => (s.match(/\b(yang|dan|untuk|dengan|dalam|adalah|ini|pada|dari|tidak)\b/gi) ?? []).length / Math.max(1, words(s));
  // the week overview is built from the outline (brief 07): its language is the outline's
  const lang = doc.language === 'id-ID' ? entries.filter(([key, v]) => w.items.find((i) => i.key === key)?.type !== 'week_overview' && idWords(v.markdown) < 0.03) : [];
  // Writer instructions leaking into student text (stating the fact itself is fine).
  const copied = entries.filter(([, v]) => /mahasiswa harus dapat|students must be able to|fact to get right/i.test(studentText(v.markdown)));
  // Cut off = the last line is running prose that stops without punctuation. Lists, headings and tables may end bare.
  const cutOff = entries.filter(([, v]) => {
    const last = v.markdown.trim().split(/\r?\n/).filter((l) => l.trim()).at(-1)?.trim() ?? '';
    if (/^([-*+>|#]|\d+[.)]|\[[ x]\])/.test(last)) return false;
    return !/[.!?:;)\]*_"”'`|]$/.test(last);
  });
  const k = (xs: [string, unknown][]) => xs.map(([key]) => key);
  return [
    { id: 'codes', name: 'No internal codes in student text', what: 'Item numbers, outcome codes or week labels must not appear to students.', ok: !codes.length, level: codes.length ? 'fix' : 'ok', detail: codes.length ? `${codes.length} item(s) contain codes` : 'None found', itemKeys: k(codes) },
    { id: 'links', name: 'No unchecked web links', what: 'Students only see references from your source list.', ok: !links.length, level: links.length ? 'check' : 'ok', detail: links.length ? `${links.length} item(s) contain a web link` : 'None found', itemKeys: k(links) },
    { id: 'length', name: 'Each item is long enough', what: 'Readings at least 800 words, glossaries at least 120; other items have their minimum length.', ok: !short.length, level: short.length ? 'check' : 'ok', detail: short.length ? `${short.length} item(s) look short` : 'All items have enough content', itemKeys: k(short) },
    { id: 'cite', name: 'The reading lists its sources', what: 'The reading ends with a reference list.', ok: cites, level: cites ? 'ok' : 'fix', detail: cites ? 'Reference list found' : 'No reference list in the reading' },
    { id: 'money', name: 'Money amounts are written clearly', what: 'Write Rp1.500.000, not "Rp1,5M" or "Rp 2jt".', ok: !money.length, level: money.length ? 'check' : 'ok', detail: money.length ? `${money.length} item(s) use short forms` : 'All clear', itemKeys: k(money) },
    { id: 'copied', name: 'No instructions copied into student text', what: 'Rules for the writer (like “Mahasiswa harus dapat …”) must not appear word for word.', ok: !copied.length, level: copied.length ? 'check' : 'ok', detail: copied.length ? `${copied.length} item(s) copy a rule` : 'None found', itemKeys: k(copied) },
    { id: 'ending', name: 'Every item ends properly', what: 'No item stops in the middle of a sentence.', ok: !cutOff.length, level: cutOff.length ? 'fix' : 'ok', detail: cutOff.length ? `${cutOff.length} item(s) look cut off` : 'All complete', itemKeys: k(cutOff) },
    { id: 'language', name: 'Written in the students’ language', what: 'Materials are in Bahasa Indonesia.', ok: !lang.length, level: lang.length ? 'fix' : 'ok', detail: lang.length ? `${lang.length} item(s) do not read as Indonesian` : 'All in Bahasa Indonesia', itemKeys: k(lang) },
    // brief 01: plain-language checks (shared/style.ts), and what the polish pass did
    ...languageChecks(entries.flatMap(([key, v]) => {
      const it = w.items.find((i) => i.key === key); if (!it) return [];
      return [{ key, type: it.type, md: v.markdown, label: it.title.length > 48 ? `${it.title.slice(0, 46)}…` : it.title }];
    }), { lang: courseText(doc), terms: mergeTerms(doc.terms ?? [], weekGlossaryTerms(doc, week)) }),
    factsKeptCheck(w, cw),
    // brief 02: the reading's parts, pictures, length and formulas; no machine formatting in any student item
    ...readingItemChecks(doc, w, cw),
    ...machineFormatChecks(entries.flatMap(([key, v]) => { const it = w.items.find((i) => i.key === key); return it ? [{ key, md: v.markdown, label: it.title.length > 48 ? `${it.title.slice(0, 46)}…` : it.title, reading: it.type === 'reading_material', code: it.type === 'embedded_interactive_app' || it.type === 'guided_activity' }] : []; })),
    // brief 06: the four parts of an activity, poll, forum and app guide
    ...activityItemChecks(doc, w, cw),
    // brief 07: the glossary is short and agrees with the reading; the week stays under the words limit
    ...weekStructureChecks(doc, w, cw),
  ];
}

/** The text of an admitted interactive app and its notes (what its buttons and screens are called), for `app_grounded`. */
function appTextOf(doc: CourseDoc, it: Item): string {
  const dirOf = (rel = '') => rel.replace(/[\\/][^\\/]*$/, '');
  const srcs = it.sources.map((s) => doc.sources.find((x) => x.id === s)).filter((s): s is CourseDoc['sources'][number] => !!s && s.role === 'app');
  const notes = doc.sources.filter((n) => n.role === 'notes' && n.status === 'ready' && srcs.some((a) => dirOf(a.relPath) === dirOf(n.relPath)));
  return [...srcs, ...notes].map((s) => sourceText(doc, s.id)).join('\n');
}

/** The activity, poll, forum and app-guide checks of brief 06 for the written items of a week. */
function activityItemChecks(doc: CourseDoc, w: Week, cw: ContentWeek): Check[] {
  const items = Object.entries(cw.items).flatMap(([key, v]) => { const it = w.items.find((i) => i.key === key); return it ? [{ key, type: it.type, md: v.markdown, label: it.title.length > 48 ? `${it.title.slice(0, 46)}…` : it.title }] : []; });
  const others: { label: string; text: string }[] = [];
  const read = items.find((i) => i.type === 'reading_material'); if (read) others.push({ label: 'the reading', text: splitForPolish(read.md).body });
  const forum = items.find((i) => i.type === 'discussion_forum'); if (forum) others.push({ label: 'the forum', text: forum.md });
  const apps: Record<string, string> = {};
  for (const i of items.filter((x) => x.type === 'embedded_interactive_app')) apps[i.key] = appTextOf(doc, w.items.find((x) => x.key === i.key)!);
  return activityChecks(items, { lang: courseText(doc), others, apps });
}

/** The reading checks of brief 02 (`shape`, `bridge`, `visuals`, `core_length`, formulas): the week's video cases come from its slides. */
function readingItemChecks(doc: CourseDoc, w: Week, cw: ContentWeek): Check[] {
  const it = w.items.find((i) => i.type === 'reading_material'); const v = it && cw.items[it.key];
  if (!it || !v) return [];
  const caseSlides = doc.videos.filter((x) => x.week === w.week).flatMap((x) => x.slides.filter((s) => s.block === 'case'));
  const caseNames = [...new Set(caseSlides.map((s) => s.caseTitle ?? '').filter(Boolean))];
  const caseNumbers = [...new Set(caseSlides.flatMap((s) => [...(s.chart?.series ?? []), ...(s.formula?.parts ?? [])].map((d) => String(Math.abs(d.value)))))];
  return readingChecks({
    key: it.key, md: v.markdown, label: 'Reading', hasVideo: w.items.some((i) => i.type === 'video_lecture'), englishVideo: doc.profile.voiceLanguage === 'en-US',
    concepts: (w.coreConcepts ?? []).map((c) => ({ name: c.name, en: c.en })), caseNames, caseNumbers, visuals: v.visuals ?? [], formulas: v.formulas ?? [],
    corpus: new Set([...numberSet(v.markdown), ...numberSet(weekSection(doc, w.week, 40_000)), ...numberSet((doc.facts ?? []).map((f) => f.claim).join(' '))]),
    planned: plannedWithConcepts(w),
  });
}

/** Glossaries of the weeks before this one (written or approved), for "this or an earlier glossary". */
function earlierGlossaryTerms(doc: CourseDoc, week: number) {
  return (doc.outline?.weeks ?? []).filter((x) => x.week < week).reduce<CourseTerm[]>((a, x) => mergeTerms(a, weekGlossaryTerms(doc, x.week)), []);
}

/** `glossary_short`, `glossary_sync` and `week_words` (brief 07). Outlines planned before core concepts get `glossary_sync` as a yellow note. */
function weekStructureChecks(doc: CourseDoc, w: Week, cw: ContentWeek): Check[] {
  const out: Check[] = [];
  const written = (t: ItemType) => { const it = w.items.find((i) => i.type === t); const v = it && cw.items[it.key]; return it && v ? { it, md: v.markdown } : undefined; };
  const g = written('glossary'); const r = written('reading_material');
  if (g) {
    const gs = glossaryShort(g.md, w.week);
    out.push({ id: 'glossary_short', name: 'The glossary is short', what: '6 to 10 terms and at most 300 words: the terms students need for this week and its video.', ok: gs.ok, level: gs.ok ? 'ok' : 'check', detail: `${gs.terms} terms, ${gs.words} words`, itemKeys: gs.ok ? [] : [g.it.key] });
    if (r) {
      const sy = glossarySync(r.md, g.md, mergeTerms(doc.terms ?? [], earlierGlossaryTerms(doc, w.week)), w.week);
      const bad = sy.missingInReading.length + sy.notInGlossary.length;
      out.push({
        id: 'glossary_sync', name: 'Glossary and reading agree', what: 'Every glossary term is in the reading, and every term the reading writes in bold is in this glossary or an earlier one.',
        ok: !bad, level: !bad ? 'ok' : plannedWithConcepts(w) ? 'fix' : 'check',
        detail: bad ? [sy.missingInReading.length ? `Not in the reading: ${sy.missingInReading.slice(0, 5).join(', ')}` : '', sy.notInGlossary.length ? `In bold in the reading but in no glossary: ${sy.notInGlossary.slice(0, 5).join(', ')}` : ''].filter(Boolean).join('. ') : 'They agree',
        itemKeys: [...(bad ? [g.it.key] : []), ...(sy.notInGlossary.length && r ? [r.it.key] : [])], // the glossary, and the reading too when it bolds a term the glossary lacks
      });
    }
  }
  const ww = weekWords(Object.entries(cw.items).flatMap(([key, v]) => { const it = w.items.find((i) => i.key === key); return it ? [{ key, type: it.type, md: v.markdown }] : []; }));
  out.push(weekWordsCheck(ww, doc.profile.maxWeekWords ?? DEFAULT_MAX_WEEK_WORDS, w.week));
  out.push(repeatedTextCheck(w, cw));
  return out;
}

/**
 * `repeated_text` (8 December 2026): no page of the week copies 8 or more words in a row from another (Modules 6-11:
 * 0-4% of a week's 8-word runs; the new system was at 5%, mostly a glossary that gave the reading's definitions word
 * for word). Headings, reference lists, the lecturer's notes, the glossary's term names and the week overview (a list
 * of the other pages) are left out. A yellow note with the copied words; the lecturer decides.
 */
export function repeatedTextCheck(w: Week, cw: ContentWeek): Check {
  const pages: RepeatPage[] = Object.entries(cw.items).flatMap(([key, v]) => {
    const it = w.items.find((i) => i.key === key); if (!it || it.type === 'week_overview') return [];
    const text = it.type === 'glossary' ? glossaryMeanings(v.markdown).map((g) => g.meaning).join('\n') : proseOf(v.markdown);
    return [{ key, label: ITEM_NAMES[it.type] ?? it.title, text }];
  });
  const r = weekRepeats(pages);
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const notes = r.pairs.flatMap((p) => p.phrases.slice(0, 2).map((x) => `${cap(p.a.label)} and ${p.b.label}: "${x.split(' ').length > 14 ? `${x.split(' ').slice(0, 14).join(' ')} …` : x}"`));
  return {
    id: 'repeated_text', name: 'Pages do not copy each other', what: 'No page copies 8 or more words in a row from another page of the week: the glossary says the reading\'s meanings in its own words, and other pages use the terms without explaining them again.',
    ok: !r.pairs.length, level: r.pairs.length ? 'check' : 'ok',
    detail: r.pairs.length ? `${Math.round(r.share * 100)}% of the week's text stands on two pages. ${notes.slice(0, 4).join('. ')}${notes.length > 4 ? `. And ${notes.length - 4} more` : ''}` : 'No copied sentences between pages',
    itemKeys: [...new Set(r.pairs.flatMap((p) => [p.a.key, p.b.key]))],
  };
}

/* ============================ course start page ============================ */

/**
 * The course start page "Mulai di sini" (brief 07 §3.5). One text call writes what the module is for; the week map,
 * how each kind of item works, the video language, the final assessment and the study time come from the course.
 */
export async function generateCourseOverview(doc: CourseDoc, ctl: JobCtl) {
  const o = doc.outline; if (!o?.approved) throw new Error('Approve the outline first (step 4).');
  const d = doc.design; const lang = courseText(doc);
  ctl.step(0);
  const raw = await llm(doc, {
    system: system(doc, 'the materials writer (Pustaka)', lang),
    prompt: `Write the opening of the course start page for students: 2 to 4 sentences on what this module is for and what students will be able to do at the end of it. Use only the blueprint below. No heading and no list: return only the sentences.

BLUEPRINT SUMMARY: ${d?.summary ?? doc.title}
COURSE OUTCOMES:
${(d?.clo ?? []).map((c) => `- ${c.text}`).join('\n')}`,
    maxTokens: 600, temperature: 0.4,
  });
  const purpose = raw.replace(/^```\w*\s*|```\s*$/g, '').replace(/^#.*$/gm, '').trim();
  ctl.step(1);
  const markdown = courseOverviewMarkdown(doc, purpose);
  doc.courseOverview = { markdown, words: words(markdown), generatedAt: now(), state: 'IN_REVIEW', outlineVersion: o.approved.version, checks: courseOverviewChecks(doc, markdown) };
}
/** The language checks of brief 01 on the start page. */
export const courseOverviewChecks = (doc: CourseDoc, md: string): Check[] => languageChecks([{ key: 'start', type: 'week_overview', md, label: 'Start page' }], textStyle(doc));

/** The polish pass keeps a draft when its edit changed a fact; this says so (nothing to fix: the draft is in place). */
function factsKeptCheck(w: Week, cw: ContentWeek): Check {
  const notKept = Object.entries(cw.items).filter(([, v]) => v.polish && !v.polish.kept);
  const title = (key: string) => w.items.find((i) => i.key === key)?.title ?? key;
  return {
    id: 'facts_kept', name: 'Polish kept every fact', what: 'After writing, the wording is polished. A polished version is used only when every number, citation, name, quote, picture and heading is still the same.',
    ok: !notKept.length, level: notKept.length ? 'check' : 'ok',
    detail: notKept.length
      ? notKept.slice(0, 3).map(([key, v]) => `${title(key)}: ${v.polish!.why ?? 'not kept'}${v.polish!.lost?.length ? ` (${v.polish!.lost.slice(0, 3).join(', ')})` : ''}, so the first draft was kept`).join('. ')
      : Object.values(cw.items).some((v) => v.polish) ? 'Every polished version kept its facts' : 'Not polished (written before this step existed)',
    itemKeys: notKept.map(([key]) => key),
  };
}

/* ================================ 7. quizzes ================================ */

/**
 * Write a week's quiz (round 9): the lecturer's number of questions, difficulty mix and types (settings), their notes,
 * the quality rules of guide 05_1, keys spread over A-D, then an independent review that re-solves every question.
 */
export async function generateQuiz(doc: CourseDoc, week: number, ctl: JobCtl, settings?: QuizSettings, notes?: string) {
  const w = doc.outline?.weeks.find((x) => x.week === week);
  if (!w) throw new Error('This week is not in the outline.');
  const quiz = doc.quizzes[week] ?? { state: 'GENERATING', questions: [] };
  quiz.state = 'GENERATING'; quiz.error = undefined; doc.quizzes[week] = quiz;
  quiz.settings = cleanSettings(settings ?? quiz.settings ?? doc.quizDefaults);
  const material = weekMaterial(doc, week);
  const bank = { title: `the week ${week} quiz ("${w.title}")`, material, competencies: w.competencies, idPrefix: `Q${week}.`, settings: quiz.settings, week, refs: weekRefs(doc, week) };
  ctl.step(1);
  const qs = await writeQuestions(doc, bank, notes);
  // brief 04: a sequence of correct letters of its own: seeded by course, week and version, never the same as another quiz's
  quiz.keyVersion = (quiz.keyVersion ?? 0) + 1;
  balanceKeys(qs, `${doc.id}|w${week}|v${quiz.keyVersion}`, (quizContext(doc, { week }).others ?? []).map((o) => o.seq));
  ctl.step(2);
  await reviewQuestions(doc, qs, material).catch(() => undefined); // the review is extra: the quiz is kept without it
  await autoRefine(doc, bank, qs, () => quizChecksFor(doc, qs, { week }, quiz.settings, textStyle(doc)));
  quiz.questions = qs; quiz.checks = quizChecksFor(doc, qs, { week }, quiz.settings, textStyle(doc)); quiz.state = 'IN_REVIEW'; quiz.approvedAt = undefined;
}
export { quizChecks };

/* ============================ 7b. final assessment ============================ */

// the parts are created in server/final.ts (shaped after the Modules 7-11 week-8 outputs)
export { finalChecks, generateFinalBranch, isQuizFormat } from './final.ts';

/** Keep the week-8 outline items in step with the final-assessment parts (titles, competencies, outcomes, points). */
export function syncFinalWeek(doc: CourseDoc) {
  const w = doc.outline?.weeks.find((x) => x.finalWeek);
  if (!w || !doc.design) return;
  w.items = finalWeek(doc, w.title, w.question, w.competencies).items;
}

/* ===================== a new item the lecturer added: what it could be ===================== */

const LOOK_HINT: Partial<Record<ItemType, string>> = {
  video_lecture: 'For "look": the shape of the video in 2-3 sentences: what it explains, which worked example or case it shows (motion graphics, 3D world, block world or whiteboard), and one chart or diagram it draws. No numbers that are not in the sources.',
  guided_activity: 'For "look": the steps students follow and what they hand in (a template, a calculation, a short plan).',
  discussion_forum: 'For "look": the prompt students answer and how they reply to each other.',
  interactive_poll: 'For "look": the poll question and its 3-4 answer options.',
  glossary: 'For "look": the 6-10 terms it should define.',
  reading_material: 'For "look": the sections of the reading.',
  embedded_interactive_app: 'For "look": what students do in the app.',
};
export async function suggestItem(doc: CourseDoc, weekN: number, key: string) {
  const w = doc.outline?.weeks.find((x) => x.week === weekN); const it = w?.items.find((i) => i.key === key);
  if (!w || !it) throw new Error('Unknown item.');
  const parts = doc.design?.competencies.flatMap((c) => c.subs.map((s) => `${s.id} ${s.title} (${s.bloom})`)).join('; ') ?? '';
  const j = await llmJson<{ title: string; description: string; outcomes: string[]; minutes: number; bloom: string; mainCompetency: string; alsoCompetencies: string[]; sources: string[]; why: string; look?: string }>(doc, {
    system: system(doc, 'the course designer (Arsitek)'),
    prompt: `The lecturer added a new ${it.type.replace(/_/g, ' ')} to week ${w.week} and wants a suggestion for what it should be.
Week ${w.week}: "${w.title}". The week answers: ${w.question}
Other items this week: ${w.items.filter((i) => i.key !== key).map((i) => `${i.type.replace(/_/g, ' ')} “${i.title}”`).join('; ') || 'none'}.
Competency parts of this week: ${w.competencies.map((c) => `${c} ${competencyName(doc, c)}`).join('; ')}.
All competency parts: ${parts}.
${it.title && it.title !== 'New item' ? `The lecturer's working title: “${it.title}”.` : ''}${it.description ? ` The lecturer's note: ${cut(it.description, 600)}` : ''}${doc.aiNotes?.outline ? `\nThe lecturer's notes for the plan: ${cut(doc.aiNotes.outline, 800)}` : ''}
The item must add something the other items of this week do not do. Write in ${doc.language === 'id-ID' ? 'Indonesian' : 'English'} (titles and outcomes in the student language).
${LOOK_HINT[it.type] ?? ''}
Return JSON: {"title": "max 10 words", "description": "what it must cover, 2-4 sentences", "outcomes": ["2-3 measurable outcomes starting with a verb"], "minutes": 30, "bloom": "Apply", "mainCompetency": "a part id from the list", "alsoCompetencies": ["0-2 part ids"], "sources": ["ids of the files below that fit"], "why": "what it does for students this week, one sentence", "look": "…"}

SOURCES (ids):
${sourceList(doc)}

CURRICULUM DOCUMENT about week ${w.week}:
${weekSection(doc, w.week, 6000)}`,
    maxTokens: 1800, temperature: 0.4,
  }, (v) => (typeof v?.title !== 'string' || typeof v?.description !== 'string' ? 'title and description are required' : null));
  const subIds = new Set(doc.design?.competencies.flatMap((c) => c.subs.map((s) => s.id)) ?? []);
  const srcIds = new Set(doc.sources.filter(citeable).map((s) => s.id));
  const r = MINUTES[it.type] ?? [15, 120];
  doc.outline!.itemSuggestions = {
    ...(doc.outline!.itemSuggestions ?? {}),
    [key]: {
      title: cleanTitle(j.title).slice(0, 140), description: String(j.description).trim(), outcomes: (j.outcomes ?? []).filter((o) => typeof o === 'string' && o.trim()).slice(0, 4),
      minutes: clamp(Math.round(Number(j.minutes) || r[0]), r[0], r[1]), bloom: asBloom(j.bloom),
      mainCompetency: subIds.has(j.mainCompetency) ? j.mainCompetency : it.mainCompetency, alsoCompetencies: (j.alsoCompetencies ?? []).filter((x) => subIds.has(x) && x !== j.mainCompetency).slice(0, 2),
      sources: (j.sources ?? []).filter((x) => srcIds.has(x)).slice(0, 4), why: String(j.why ?? '').trim(), look: j.look ? String(j.look).trim() : undefined, at: now(),
    },
  };
}
/** Use the suggestion: the item takes its title, text, outcomes, level, time, competencies and sources. */
export function applyItemSuggestion(doc: CourseDoc, it: Item) {
  const sg = doc.outline?.itemSuggestions?.[it.key]; if (!sg) throw new Error('There is no suggestion for this item.');
  Object.assign(it, { title: sg.title, description: sg.look ? `${sg.description}\n\nHow it could look: ${sg.look}` : sg.description, outcomes: sg.outcomes, minutes: sg.minutes, bloom: sg.bloom, mainCompetency: sg.mainCompetency, alsoCompetencies: sg.alsoCompetencies, sources: sg.sources, why: sg.why || it.why });
  delete doc.outline!.itemSuggestions![it.key];
}

/* ================================ assistant ================================ */

export function findItem(doc: CourseDoc, key: string) {
  for (const w of doc.outline?.weeks ?? []) { const it = w.items.find((i) => i.key === key); if (it) return { week: w, item: it }; }
  return null;
}

/** Blueprint parts the assistant (and the lecturer) can edit: where each text lives. */
export function designPart(doc: CourseDoc, target: string, id: string): { label: string; fields: Record<string, string> } | null {
  const d = doc.design; if (!d) return null;
  if (target === 'summary') return { label: 'Blueprint summary', fields: { text: d.summary } };
  if (target === 'competency') { const c = d.competencies.find((x) => x.id === id); return c ? { label: `Competency “${c.title}”`, fields: { title: c.title, description: c.description } } : null; }
  if (target === 'sub') { const s = d.competencies.flatMap((c) => c.subs).find((x) => x.id === id); return s ? { label: `Competency part “${s.title}”`, fields: { title: s.title, indicator: s.indicator, struggling: s.struggling ?? '' } } : null; }
  if (target === 'clo') { const c = d.clo.find((x) => x.id === id); return c ? { label: `Course outcome ${d.clo.indexOf(c) + 1}`, fields: { text: c.text } } : null; }
  if (target === 'cpmk') { const c = d.cpmk.find((x) => x.id === id); return c ? { label: `Subject outcome ${d.cpmk.indexOf(c) + 1}`, fields: { text: c.text, passing: c.passing } } : null; }
  if (target === 'rule') { const r = d.rules[Number(id)]; return r ? { label: `Accuracy rule for week ${r.week}`, fields: { text: r.text } } : null; }
  return null;
}

/** Which week a question is about when the lecturer names one ("edit full week 7 content", "minggu 3"). */
export const weekInText = (text: string) => { const m = text.match(/\b(?:week|minggu|pekan)\s*(?:ke[- ]?)?(\d{1,2})\b/i); return m ? Number(m[1]) : null; };

/** The last messages of the conversation (before the new question), so follow-ups like "do it" or "and week 3?" make sense. */
function history(doc: CourseDoc) {
  const xs = doc.assistant.slice(0, -1).slice(-10);
  if (!xs.length) return '';
  return `CONVERSATION SO FAR (oldest first):\n${xs.map((m) => `${m.role === 'user' ? 'Lecturer' : 'You'} [about: ${m.scopeLabel}]: ${cut(m.text.replace(/\s+/g, ' '), 500)}${m.suggestion ? ` (you suggested a change to ${m.suggestion.field}; it was ${m.suggestion.status})` : ''}`).join('\n')}\n\n`;
}

export async function assistantReply(doc: CourseDoc, scope: string, text: string) {
  // A question that names a week is about that week, unless something smaller (an item, a slide) is selected.
  const named = weekInText(text);
  if (named && doc.outline?.weeks.some((w) => w.week === named) && !/item\/|^video\/|^blueprint\//.test(scope)) scope = `outline/week/${named}`;
  let context = `Course: ${doc.title}. ${doc.design?.summary ?? ''}`;
  let canSuggest = '';
  const itemM = scope.match(/item\/([^/]+)/);
  const slideM = scope.match(/^video\/(\w+)\/slide\/(\d+)/);
  if (itemM) {
    const f = findItem(doc, itemM[1]);
    if (f) {
      context += `\nWeek ${f.week.week}: ${f.week.title}\nItem (${f.item.type}): ${JSON.stringify({ title: f.item.title, bloom: f.item.bloom, minutes: f.item.minutes, outcomes: f.item.outcomes, description: f.item.description, competency: competencyName(doc, f.item.mainCompetency) })}`;
      const md = doc.content[f.week.week]?.items[f.item.key]?.markdown;
      if (md) context += `\nWritten material (start):\n${cut(md, 5000)}`;
      canSuggest = `You may suggest ONE change to this item: field "title", "description" or "outcome" (with "index", 0-based)${md ? ', or field "rewrite" (value: a clear instruction for rewriting the whole written material of this item, in the lecturer\'s words, when the lecturer asks to change, shorten, simplify, extend or redo the material)' : ''}.`;
    }
  } else if (slideM) {
    const v = doc.videos.find((x) => x.id === slideM[1]);
    const s = v?.slides.find((x) => x.n === Number(slideM[2]));
    if (v && s) {
      const st = v.style ?? doc.videoStyle;
      context += `\nVideo: ${v.title} (${v.slides.length} slides; look: ${st?.mode === 'image' ? 'AI-illustrated pictures' : 'designed HTML slides'}; presenter: ${st?.presenter ?? 'arman'})
Slide ${s.n} of ${v.slides.length}: ${JSON.stringify({ kind: s.kind, layout: s.layout, title: s.title, points: s.bullets, items: s.items, narration: s.narration, spokenWords: words(s.narration), seconds: s.audioSec, presenter: s.avatar })}
Neighbouring slides: ${v.slides.filter((x) => Math.abs(x.n - s.n) === 1).map((x) => `${x.n}. ${x.title}`).join('; ')}
Rules: slide titles max 7 words, at most 3 points of max 9 words, narration 45-65 words (about 115 words per minute), English narration and slide text; students see Indonesian subtitles. Presenter positions: none on title/summary slides, otherwise alternate right/left; close-up ("bust") for one big number or quote.`;
      canSuggest = `You may suggest ONE change to this slide: field "title", "bullets" (one point per line), "narration", or "design" (a new look for the slide: value is a JSON object as text with "layout" and its data). Pick the field that answers the question.
Layouts for "design": ${LAYOUT_GROUPS.flatMap((g) => g.items.map((i) => `${i.id} (${i.use})`)).join(', ')}.
Data per layout: items [{"icon","title","text"}] for bullets/cards/compare/steps/summary/flow/hub/matrix/timeline/before_after; "stat" {"value","label"}; "chart" {"type":"bar|line|donut","unit","series":[{"label","value","note"}],"source"} for chart/statgrid/race/world3d/evidence; "table" {"head":[],"rows":[[]]}; "formula" {"parts":[{"label","value"}],"op":"+|-|x|/","result":{"label","value"}}; "trap" {"myth","reality"}; "frameworkId" for framework.
Icons: ${ICONS.slice(0, 40).join(', ')}. Use only numbers that are already in the slide or this week's sources.
Frameworks in this course: ${(doc.frameworks ?? []).map((f) => `${f.id} ${f.name}`).join('; ') || 'none'}.`;
    }
  } else if (/^video\/\w+$/.test(scope)) {
    const v = doc.videos.find((x) => x.id === scope.split('/')[1]);
    if (v) {
      const st = v.style ?? doc.videoStyle;
      context += `\nVideo: ${v.title} (week ${v.week}). Look: ${st?.mode === 'image' ? 'AI-illustrated pictures' : 'designed HTML slides'}; presenter: ${st?.presenter ?? 'arman'}; voice: ${st?.voice.label ?? 'Prof. Arman voice'}.
Slides: ${v.slides.map((s) => `${s.n}. [${s.layout ?? s.kind}] "${s.title}" — ${words(s.narration)} spoken words; presenter ${s.avatar?.side ?? 'none'}`).join('\n')}
Estimated length: ${(v.slides.reduce((n, s) => n + words(s.narration), 0) / 115).toFixed(1)} minutes. Steps: ${JSON.stringify(v.steps)}.
Current theme: ${JSON.stringify(st?.theme ?? { system: 'atelier', palette: 'navy_coral', motion: 'lively' })}.`;
      canSuggest = `You may suggest ONE change: field "theme" (value is a JSON object as text: {"system": one of ${SYSTEMS.map((x) => `${x.id} = ${x.what}`).join(' | ')}, "palette": one of ${PALETTES.map((x) => `${x.id} (${x.label})`).join(', ')}, "motion": calm | lively | still}). Only when the lecturer asks about the look, style, colours or design.`;
    }
  } else if (/^(outline|content)\/week\/\d+/.test(scope) || /^quiz\/\d+/.test(scope)) {
    const n = Number(scope.match(/(\d+)/)![1]);
    const w = doc.outline?.weeks.find((x) => x.week === n);
    const cw = doc.content[n]; const q = doc.quizzes[n];
    if (cw) context += `\nWeek ${n} materials: ${cw.state}. Written items: ${Object.entries(cw.items).map(([k, v]) => `${w?.items.find((i) => i.key === k)?.title ?? k} (${v.words} words)`).join('; ')}. Checks needing attention: ${cw.checks?.filter((c) => c.level !== 'ok').map((c) => c.name).join('; ') || 'none'}.`;
    if (q) context += `\nWeek ${n} quiz: ${q.state}, ${q.questions.length} questions${scope.startsWith('quiz/') ? `: ${JSON.stringify(q.questions.map((x) => ({ text: x.text, options: x.options, difficulty: x.difficulty })))}` : ''}.`;
    if (w) {
      context += `\nWeek ${w.week}: ${w.title}. Question: ${w.question}. Budget ${w.budget} minutes, used ${w.items.reduce((s, i) => s + i.minutes, 0)}.\nItems:\n${w.items.map((i) => `- key ${i.key} | ${i.type} | "${i.title}" | ${i.minutes} min | covers: ${cut(i.description, 300)}`).join('\n')}\nCompetencies: ${w.competencies.map((c) => competencyName(doc, c)).join(', ')}`;
      if (!w.finalWeek) canSuggest = `You may suggest ONE change to this week:
- field "rewrite" (value: a clear instruction, in the lecturer's words, for rewriting ALL written materials of week ${w.week}${cw ? '' : ' (they are written for the first time with this instruction)'}) when the lecturer asks to edit, redo, simplify, shorten or change the content of the week;
- field "plan" (value: a JSON object as text: {"title": "...", "question": "...", "remove": ["item keys"], "add": [{"type": one of reading_material|glossary|video_lecture|guided_activity|interactive_poll|discussion_forum, "title": "...", "description": "...", "why": "..."}], "edit": [{"key": "...", "title": "...", "description": "..."}]}, only the parts that change) when the lecturer asks to change the week's plan, its items or their titles.`;
    }
  } else if (/^blueprint\/(\w+)\/?(.*)$/.test(scope) || scope === 'blueprint') {
    const [, target = 'summary', id = ''] = scope.match(/^blueprint\/(\w+)\/?(.*)$/) ?? [];
    const part = designPart(doc, target, id);
    const d = doc.design;
    if (d) context += `\nCourse blueprint. Competencies (${d.competencies.length}): ${d.competencies.map((c) => `[${c.id}] ${c.title} (${c.weight}%) — ${c.description}: ${c.subs.map((s) => `[${s.id}] ${s.title} (${s.bloom})`).join(', ')}`).join('; ')}.`;
    if (part) {
      context += `\nSelected: ${part.label}: ${JSON.stringify(part.fields)}`;
      canSuggest = `You may suggest ONE change to the selected part: field one of ${Object.keys(part.fields).map((f) => `"${f}"`).join(', ')} with the full new text.`;
    }
    if (d && (target === 'summary' || target === 'competency')) {
      canSuggest = `${canSuggest || 'You may suggest ONE change.'}
Or field "competencies" when the lecturer asks to add, remove, merge or split competencies, or for a different number of them (for example "make 6 competencies"): the value is a JSON list as text of ALL competencies after the change, in order: [{"id": "C1" for a competency that stays (omit "id" for a new one), "title": "max 3 words", "weight": 20, "description": "one sentence", "subs": [{"id": "C1.1" for a part that stays (omit for a new one), "title": "short", "bloom": "Apply", "indicator": "what a student shows", "struggling": "what a struggling student does"}]}]. Weights add up to 100; give every competency 2 to 4 parts; keep what the lecturer did not ask to change.`;
    }
    if (d && target === 'competency' && part) {
      const c = d.competencies.find((x) => x.id === id);
      if (c?.renamedFrom) context += `\nThe lecturer renamed this competency from “${c.renamedFrom}”; its parts may still describe the old meaning.`;
      canSuggest += `\nOr field "parts" when the lecturer asks to change, replace or regenerate the parts of this competency (for example after renaming it): the value is a JSON list as text of all its parts after the change: [{"title": "short", "bloom": "Apply", "indicator": "what a student shows", "struggling": "what a struggling student does"}].`;
    }
  } else if (scope === 'final') {
    context += `\nFinal assessment (${doc.profile.finalPct} points): ${doc.final.branches.map((b) => `${b.label} ${b.selected ? `${b.points} pts, ${b.state}` : 'switched off'}${b.outcomes?.length ? `; outcomes: ${b.outcomes.join(' / ')}` : ''}`).join('; ')}`;
  } else if (doc.outline) {
    const d = doc.design;
    if (d) context += `\nBlueprint competencies: ${d.competencies.map((c) => `[${c.id}] ${c.title} (${c.weight}%): ${c.subs.map((s) => `[${s.id}] ${s.title}`).join(', ')}`).join(' | ')}`;
    context += `\nWEEKS (${doc.outline.approved ? `outline approved as version ${doc.outline.approved.version}` : 'outline not approved yet'}):\n${doc.outline.weeks.map((w) => `Week ${w.week}${w.finalWeek ? ' (final assessment only)' : ''}: "${w.title}" — question: ${w.question}. Materials: ${doc.content[w.week]?.state ?? 'not written'}.\n${w.items.map((i) => `  - key ${i.key} | ${i.type} | "${i.title}"`).join('\n')}`).join('\n')}`;
    context += `\nVideos: ${doc.videos.length} (${doc.videos.filter((v) => v.videoUrl).length} made).`;
    canSuggest = `You may suggest ONE course-wide change that does what the lecturer asks, in field "course". Its value is a JSON object as text with only the parts that change:
{"weeks": [{"week": 3, "title": "...", "question": "...", "remove": ["item keys"], "add": [{"type": one of reading_material|glossary|video_lecture|guided_activity|interactive_poll|discussion_forum, "title": "...", "description": "...", "why": "..."}], "edit": [{"key": "...", "title": "...", "description": "..."}]}],
 "rewrite": {"weeks": [1, 2, 3], "instruction": "a clear instruction for rewriting all written materials of these weeks, in the lecturer's words"},
 "blueprint": [{"target": "summary" | "competency" | "sub", "id": "the id in square brackets", "field": "title" | "description" | "indicator" | "text", "value": "the full new text"}]}
Use "rewrite" when the lecturer wants the content of the materials changed (simpler, shorter, more examples, another language level); list every week it applies to (all teaching weeks for "the whole course"). Use "weeks" for changes to the plan (titles, questions, which items a week has). Never remove the reading or the quiz of a week. Do not invent facts.`;
  }
  const j = await llmJson<{ reply: string; suggestion?: { field: string; index?: number; value: string; why: string } | null }>(doc, {
    system: system(doc, 'the lecturer’s assistant'),
    prompt: `${history(doc)}The lecturer asks now: "${text}"
Answer in the same language as the lecturer's question (an Indonesian question gets an Indonesian answer), at most 120 words, concrete, no jargon. The last week of the course (week ${doc.weeksCount}) holds only the final assessment by design: never call it weak for having no lessons and never suggest adding lessons, readings or other learning items to it; when judging or changing "a week", consider weeks 1 to ${doc.weeksCount - 1}. Use the conversation so far: "yes", "do it" or "apply that" refer to your last proposal; make the change as a suggestion again if it is not applied yet. When the lecturer asks for a change you can make, make it as a suggestion instead of describing steps. ${canSuggest || 'Do not suggest edits.'}
Return JSON: {"reply": "...", "suggestion": ${canSuggest ? '{"field": "...", "index": 0, "value": "the full new text", "why": "one sentence"} or null' : 'null'}}

WHAT THE LECTURER SELECTED:
${context}`,
    maxTokens: 3500, temperature: 0.3,
  });
  return { ...j, scope };
}

export { clamp };
