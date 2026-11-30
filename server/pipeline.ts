/**
 * The AI steps. Each one reads only its slice of the course, calls the LLM
 * through fal (openrouter/router), validates the answer, and writes the result
 * onto the course document. Prompts are compact versions of guide/prompts/*.md.
 */
import type { Bloom, Check, Choice, Competency, ContentWeek, CourseDoc, FinalBranch, FinalKind, Finding, Item, ItemType, Question, Week } from '../shared/course.ts';
import { citeable } from '../shared/course.ts';
import { LAYOUT_GROUPS, PALETTES, SYSTEMS } from '../shared/themes.ts';
import { ICONS } from './slides_html.ts';
import { llm, llmJson } from './fal.ts';
import { sourceText } from './admission.ts';
import { clamp, now, sha256, uid, words } from './util.ts';
import type { JobCtl } from './store.ts';

/* ============================== shared context ============================== */

const BLOOMS: Bloom[] = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];
const asBloom = (v: unknown): Bloom => BLOOMS.find((b) => String(v ?? '').toLowerCase().includes(b.toLowerCase().slice(0, 5))) ?? 'Understand';

export function system(doc: CourseDoc, role: string) {
  const lang = doc.language === 'id-ID'
    ? 'Students read Bahasa Indonesia: formal, clear, for undergraduates. Keep established English business terms in English and in italics, for example *cash flow*.'
    : 'Students read English: clear, for undergraduates.';
  return [
    `You are ${role} in RacikIlmu, a tool that helps a university lecturer build an eight-week online course called "${doc.title}".`,
    'Rules:',
    '- Use only the material under SOURCES. Never invent statistics, citations, page numbers, company facts, laws or URLs. If a point is not in the sources, explain it in general terms without a citation.',
    `- ${lang}`,
    '- Never put internal codes (item numbers, CPMK or competency ids, labels like W1) in text meant for students.',
    '- Prefer real cases from the SOURCES and say where they come from. A made-up example is introduced as a situation to imagine ("Bayangkan…" / "Imagine…"); never label it "fiktif", "fictional" or "hypothetical".',
    '- When JSON is requested, reply with JSON only, no commentary.',
  ].join('\n');
}

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}\n[…shortened…]` : s);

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
const cleanTitle = (t: string) => String(t ?? '').replace(/^\s*(video(\s+(pembelajaran|lecture))?|bagian|part)\s*[A-Z0-9]?\s*[:\u2013\u2014-]\s*/i, '').trim();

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

const competencyName = (doc: CourseDoc, id: string) => {
  for (const c of doc.design?.competencies ?? []) { if (c.id === id) return c.title; const s = c.subs.find((x) => x.id === id); if (s) return s.title; }
  return id;
};

/* ================================ 2. design ================================ */

const STANDARD_PLAN = `RacikIlmu standard plan: weeks 1-7 each have a reading and a weekly quiz worth 10 points (70 points in total); the other items (glossary, up to two short videos of 3-7 minutes, guided activity, poll, discussion forum, interactive app) are chosen per week by what students need that week, so weeks differ. Week 8 has no new lessons, only the final assessment worth 30 points: capstone project 15, spoken interview 5, case study 5, enrichment assessment 5.`;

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
/** Every teaching week has a reading and the graded quiz; everything else is chosen for what the week needs. */
const REQUIRED: ItemType[] = ['reading_material', 'interactive_quiz'];
const ACTIVE: ItemType[] = ['guided_activity', 'discussion_forum', 'interactive_poll', 'embedded_interactive_app'];
/** What each kind of item does for students (the planner chooses by this, not by a fixed list). */
const ITEM_JOBS = `- reading_material (always): the core explanation with sources.
- interactive_quiz (always): the graded weekly check.
- video_lecture (0 to VIDEOS): part A explains a hard concept, part B shows it on a case. Use a video when seeing it explained or worked through helps more than reading; not every week needs two.
- glossary: when the week brings many new terms (usually early weeks or a new topic area).
- guided_activity: when students must practise a method step by step (calculations, building a model, filling a template).
- discussion_forum: when there is a real judgment or trade-off to argue, or students apply the idea to their own business.
- interactive_poll: a quick warm-up or misconception check before or after a tricky idea.
- embedded_interactive_app: only the app named for this week.`;

export const FINAL_DEFAULTS: { kind: FinalKind; label: string; points: number }[] = [
  { kind: 'capstone_project', label: 'Capstone project', points: 15 },
  { kind: 'spoken_interview', label: 'Spoken interview', points: 5 },
  { kind: 'case_study', label: 'Case study', points: 5 },
  { kind: 'enrichment_assessment', label: 'Enrichment assessment', points: 5 },
];

function weekBudget(doc: CourseDoc, week: number) {
  const scale = doc.sks / 3;
  return Math.round((week === doc.weeksCount ? 960 : 1020) * scale);
}

interface SkeletonJson { weeks: { week: number; phase: string; title: string; question: string; competencies: string[]; app?: string; items?: ItemType[]; mixWhy?: string }[] }
interface ItemsJson { mixWhy?: string; items: { type: ItemType; why?: string; title: string; minutes: number; bloom: string; cpmk: string; mainCompetency: string; alsoCompetencies: string[]; outcomes: string[]; description: string; sources: string[] }[] }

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
  if (count('interactive_poll') > half) out.push(`a poll is in ${count('interactive_poll')} weeks (use it in at most ${half})`);
  if (count('glossary') > half) out.push(`a glossary is in ${count('glossary')} weeks (at most ${half}, only where many new terms come)`);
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
Rules for "items": always reading_material and interactive_quiz; video_lecture may appear up to ${doc.profile.videosPerWeek} times; every other kind at most once; at least one of guided_activity, discussion_forum, interactive_poll; 4 to 8 items. Across the course, vary the mix: for example, a glossary only in weeks with many new terms, polls only in 2-4 weeks, two videos only where a concept and a case both need showing, a forum where there is a real judgment to argue. Not every week may have the same kinds.
"mixWhy": one or two plain sentences for the lecturer: why this week has this mix.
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
    if (!tooUniform(again, doc.weeksCount, subIds.length, doc.profile.videosPerWeek) || score(again) > score(sk)) sk = again;
  }

  const readyIds = doc.sources.filter(citeable).map((s) => s.id);
  const apps = doc.sources.filter((s) => s.role === 'app' && citeable(s));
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
  const results = await mapLimit(teachingWeeks, 3, async (w) => {
    const j = await llmJson<ItemsJson>(doc, {
      system: system(doc, 'the course designer (Arsitek)'),
      prompt: `Design the learning items for week ${w.week}: "${w.title}". Question of the week: ${w.question}
Competency parts for this week: ${w.competencies.map((c) => `${c} ${competencyName(doc, c)}`).join('; ')}.
The week has a time budget of ${weekBudget(doc, w.week)} student minutes.

${mixOf(w) ? `Create exactly these items (decided for the whole course): ${mixOf(w)!.join(', ')}. Why this mix: ${w.mixWhy ?? ''}
For reference, what each kind is for:` : 'Choose the mix of items this week needs. Weeks should differ: do not give every week every kind of item. Item kinds and when to use them:'}
${ITEM_JOBS.replace('VIDEOS', String(doc.profile.videosPerWeek))}
Use 4 to 8 items, at most one of each kind except videos, and at least one item where students do something (guided_activity, discussion_forum, interactive_poll or the app).${apps.some((a) => a.id === w.app) ? ` This week uses the existing app ${w.app} ${apps.find((a) => a.id === w.app)!.title}.` : ' Do not add an embedded_interactive_app.'}
"mixWhy": one or two plain sentences for the lecturer: why this week has this mix (what students struggle with, what they practise).
For each item return: type, why (one short sentence: what this item does for students this week), title (student language), minutes, bloom (Remember/Understand/Apply/Analyze/Evaluate/Create), cpmk (one of ${d.cpmk.map((c) => c.id).join(', ')}), mainCompetency (one part id of this week), alsoCompetencies (0-2 part ids), outcomes (2-4 measurable outcomes in the student language, starting with a verb that matches the bloom level), description (3-5 sentences: what this item must cover and which example or case to use), sources (ids from this list that support it: ${readyIds.join(', ')}).
Videos take 30-40 minutes including notes; the quiz 25 minutes; the reading 150-200 minutes; the guided activity 120-240 minutes; poll 15; forum 60-90. Titles never start with "Video A" or "Video B".
Return JSON: {"mixWhy": "...", "items": [ … ]}${lecturerNotes}

SOURCES list:
${sourceList(doc)}

SOURCES — curriculum document, parts about week ${w.week}:
${weekSection(doc, w.week)}`,
      maxTokens: 7000, temperature: 0.4,
    }, (v) => {
      if (!Array.isArray(v?.items)) return 'items missing';
      const types = v.items.map((i: any) => i.type);
      const missing = REQUIRED.filter((t) => !types.includes(t));
      if (missing.length) return `missing item types: ${missing.join(', ')}`;
      const want = mixOf(w); if (want) { const lack = want.filter((t, i) => types.filter((x: string) => x === t).length < want.slice(0, i + 1).filter((x) => x === t).length); if (lack.length) return `missing item types: ${[...new Set(lack)].join(', ')}`; }
      return types.some((t: ItemType) => ACTIVE.includes(t)) ? null : 'add one item where students do something';
    });
    done += 1; ctl.note(`Planning the items of each week (${done} of ${teachingWeeks.length})`);
    return { w, items: j.items, mixWhy: String(w.mixWhy || (j as { mixWhy?: string }).mixWhy || '').slice(0, 300) };
  });

  for (const { w, items, mixWhy } of results.sort((a, b) => a.w.week - b.w.week)) {
    const sorted = items.filter((i) => ITEM_ORDER.includes(i.type) && (i.type !== 'embedded_interactive_app' || apps.some((a) => a.id === w.app)))
      .sort((a, b) => ITEM_ORDER.indexOf(a.type) - ITEM_ORDER.indexOf(b.type));
    let videoN = 0;
    const counters: Record<string, number> = {};
    const mapped: Item[] = [];
    for (const i of sorted) {
      counters[i.type] = (counters[i.type] ?? 0) + 1;
      if (i.type !== 'video_lecture' && counters[i.type] > 1) continue;
      if (i.type === 'video_lecture' && ++videoN > doc.profile.videosPerWeek) continue;
      const keyTail = { reading_material: '1', glossary: '1b', video_lecture: `2${String.fromCharCode(64 + videoN)}`, interactive_quiz: '3', guided_activity: '4', interactive_poll: '5', discussion_forum: '6', embedded_interactive_app: '7' }[i.type as string] ?? String(mapped.length + 1);
      const main = w.competencies.includes(i.mainCompetency) ? i.mainCompetency : w.competencies[0];
      mapped.push({
        key: `${w.week}.${keyTail}`, type: i.type, title: cleanTitle(i.title), minutes: Math.round(Number(i.minutes) || 30),
        points: i.type === 'interactive_quiz' ? quizPoints : 0, bloom: asBloom(i.bloom), cpmk: i.cpmk,
        mainCompetency: main, alsoCompetencies: (i.alsoCompetencies ?? []).filter((c) => subIds.includes(c) && c !== main).slice(0, 2),
        outcomes: (i.outcomes ?? []).slice(0, 4), description: i.description ?? '', why: i.why ? String(i.why).slice(0, 200) : undefined, sources: [...new Set([...(i.sources ?? []).filter((s) => readyIds.includes(s)), ...(i.type === 'embedded_interactive_app' && w.app ? [w.app] : [])])],
      });
    }
    fitBudget(mapped, weekBudget(doc, w.week));
    weeks.push({ week: w.week, phase: w.phase, title: w.title, question: w.question, competencies: w.competencies.filter((c) => subIds.includes(c)), budget: weekBudget(doc, w.week), finalWeek: false, items: mapped, mixWhy: mixWhy || undefined });
  }

  ctl.step(2);
  const last = sk.weeks.find((w) => w.week === doc.weeksCount) ?? { week: doc.weeksCount, phase: 'Final assessment', title: 'Final assessment', question: 'Can students bring everything together?', competencies: subIds };
  doc.final.branches = doc.final.branches.length ? doc.final.branches : FINAL_DEFAULTS.map((b) => ({ ...b, selected: true, state: 'NOT_STARTED' as const }));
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
const MINUTES: Partial<Record<ItemType, [number, number]>> = { reading_material: [90, 200], glossary: [15, 45], video_lecture: [20, 45], interactive_quiz: [15, 40], guided_activity: [60, 240], interactive_poll: [10, 20], discussion_forum: [30, 90], embedded_interactive_app: [30, 120] };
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
  const noSource = items.filter((i) => !i.sources.length && !['interactive_quiz', 'interactive_poll'].includes(i.type));
  const off = items.filter((i) => { const l = BLOOMS.indexOf(i.bloom) + 1; return i.outcomes.some((g) => { const v = verbLevel(g); return v !== null && Math.abs(v - l) >= 2; }); });
  const over = weeks.filter((w) => w.items.reduce((s, i) => s + i.minutes, 0) > w.budget * 1.02);
  const covered = new Set(items.flatMap((i) => [i.mainCompetency, ...i.alsoCompetencies]));
  const subs = doc.design?.competencies.flatMap((c) => c.subs) ?? [];
  const uncovered = subs.filter((s) => !covered.has(s.id));
  const w8 = weeks.find((w) => w.finalWeek);
  const w8new = (w8?.items ?? []).filter((i) => !['capstone_project', 'spoken_interview', 'case_study', 'enrichment_assessment'].includes(i.type));
  const keys = (xs: { key: string }[]) => xs.map((x) => x.key);
  return [
    { id: 'outcomes', name: 'Every item has learning outcomes', what: 'Each item states what students can do afterwards.', ok: !noGoals.length, level: noGoals.length ? 'fix' : 'ok', detail: noGoals.length ? `${noGoals.length} item(s) have none` : `All ${items.length} items have them`, itemKeys: keys(noGoals) },
    { id: 'sources', name: 'Items are backed by your sources', what: 'Readings, videos and activities point to at least one approved file.', ok: !noSource.length, level: noSource.length ? 'check' : 'ok', detail: noSource.length ? `${noSource.length} item(s) point to no source` : 'Every item points to a source', itemKeys: keys(noSource) },
    { id: 'bloom', name: 'Outcomes match each item’s Bloom level', what: 'The first verb of each outcome fits the item level.', ok: !off.length, level: off.length ? 'check' : 'ok', detail: off.length ? `${off.length} item(s) have an outcome far above or below their level` : 'No big mismatch', itemKeys: keys(off) },
    { id: 'time', name: 'Each week fits its time', what: 'Item minutes add up to no more than the week budget.', ok: !over.length, level: over.length ? 'fix' : 'ok', detail: over.length ? over.map((w) => `Week ${w.week}: ${w.items.reduce((s, i) => s + i.minutes, 0) - w.budget} minutes too many`).join('. ') : 'Every week fits' },
    { id: 'coverage', name: 'Every competency part is taught', what: 'Each part appears in at least one item in weeks 1-7.', ok: !uncovered.length, level: uncovered.length ? 'fix' : 'ok', detail: uncovered.length ? `Not taught: ${uncovered.map((s) => s.title).join(', ')}` : `All ${subs.length} parts are taught` },
    { id: 'week8', name: 'The last week only assesses', what: 'No new lessons in the final week.', ok: !w8new.length, level: w8new.length ? 'fix' : 'ok', detail: w8new.length ? 'Move these items to an earlier week' : 'Assessment only', itemKeys: keys(w8new) },
  ];
}

export const outlineHash = (doc: CourseDoc) => sha256(JSON.stringify(doc.outline?.weeks ?? [])).slice(0, 12);

/* ============================ 5. weekly materials ============================ */

const CONTENT_TYPES: ItemType[] = ['reading_material', 'glossary', 'guided_activity', 'interactive_poll', 'discussion_forum', 'embedded_interactive_app'];
export const isContentItem = (t: ItemType) => CONTENT_TYPES.includes(t);

const FORMAT: Partial<Record<ItemType, string>> = {
  reading_material: 'A reading of 1,000 to 1,500 words. Start with a short hook, then 4 to 6 sections with "##" headings, one worked example with numbers (a real case from the sources, named with its source, or a situation introduced with "Bayangkan…"), a short summary, three reflection questions, and a "Daftar pustaka" section that lists only the provided sources.',
  glossary: '15 to 20 key terms for this week, grouped under 3 or 4 "##" headings. Each term: the term in bold, the English term in italics if different, and a one or two sentence explanation tied to this week. No tables.',
  guided_activity: 'A step-by-step guided activity: purpose, what students need, 4 to 7 numbered steps with the time for each, what they hand in, and a short checklist the lecturer uses to give feedback.',
  interactive_poll: 'One poll question with 4 answer options for students, then a section "## Catatan untuk dosen" (for the lecturer only) explaining what each answer reveals and how to discuss the results.',
  discussion_forum: 'A discussion prompt: the scenario or question, 3 guiding questions, rules for a good post and replies (length, evidence, respect), and a short note on how posts are assessed.',
  embedded_interactive_app: 'A guide for using the existing interactive app: what it shows, 4 to 6 steps to try, what to notice, and 3 questions to answer after using it.',
};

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
  await mapLimit(items, 3, async (it) => {
    cw.items[it.key] = await writeItem(doc, w, it, section, instruction, tips);
    n += 1; ctl.note(`Writing the items (${n} of ${items.length})`);
  });
  ctl.step(2);
  cw.checks = contentChecks(doc, week);
  ctl.step(3);
  await reviewWeek(doc, week, items, section);
  cw.state = 'IN_REVIEW';
}

/** Rewrite one item of a written week, then re-run the checks and the review. */
export async function rewriteItem(doc: CourseDoc, week: number, key: string, ctl: JobCtl, instruction?: string) {
  const w = doc.outline?.weeks.find((x) => x.week === week); const cw = doc.content[week];
  const it = w?.items.find((i) => i.key === key);
  if (!w || !cw || !it) throw new Error('This item is not in the written week.');
  ctl.step(0);
  const section = weekSection(doc, week, 12_000);
  cw.items[key] = await writeItem(doc, w, it, section, instruction);
  ctl.step(1);
  cw.checks = contentChecks(doc, week);
  await reviewWeek(doc, week, w.items.filter((i) => isContentItem(i.type)), section);
  cw.state = 'IN_REVIEW';
}

async function writeItem(doc: CourseDoc, w: Week, it: Item, section: string, instruction?: string, tips?: string) {
  const before = instruction ? doc.content[w.week]?.items[it.key]?.markdown : undefined;
  const week = w.week;
  const srcs = it.sources.map((s) => doc.sources.find((x) => x.id === s)).filter((s) => s && citeable(s)) as CourseDoc['sources'];
  // App guides also read the app's own README/notes (context only; never listed as references).
  const dirOf = (rel = '') => rel.replace(/[\\/][^\\/]*$/, '');
  const appNotes = it.type === 'embedded_interactive_app'
    ? doc.sources.filter((n) => n.role === 'notes' && n.status === 'ready' && srcs.some((a) => a.role === 'app' && dirOf(a.relPath) === dirOf(n.relPath))) : [];
  const cited = [...srcs.filter((s) => s.role !== 'curriculum'), ...appNotes].map((src) => `### ${src.title}\n${cut(sourceText(doc, src.id), 5000)}`).join('\n\n');
  const titles = (srcs.some((s) => s.role === 'curriculum') ? srcs : [...doc.sources.filter((s) => s.role === 'curriculum' && citeable(s)), ...srcs]).map((s) => s.title);
  const md = await llm(doc, {
      system: system(doc, 'the materials writer (Pustaka)'),
      prompt: `Write the "${it.title}" item for week ${week} ("${w.title}"). Format: ${FORMAT[it.type]}
Start with a "# " title. Write in Markdown.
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

SOURCES — the ONLY titles a reference list may contain: ${titles.join('; ')}. Do not list books or reports that are only mentioned inside these files.`,
    maxTokens: 6000, temperature: 0.5,
  });
  const clean = md.replace(/^```(?:markdown|md)?\s*|```\s*$/g, '').trim();
  return { markdown: clean, words: words(clean), generatedAt: now() };
}

async function reviewWeek(doc: CourseDoc, week: number, items: Item[], section: string) {
  const cw = doc.content[week];
  const review = await llmJson<{ summary: string; findings: Finding[] }>(doc, {
    system: system(doc, 'the reviewer'),
    prompt: `Review the week ${week} materials against the outline and the sources. Look for: statements not supported by the sources, numbers that look invented, items that miss their outcomes, wrong language level, and anything confusing for students.
Return JSON: {"summary": "2 sentences for the lecturer", "findings": [{"severity": "fix" | "check" | "note", "itemKey": "${items[0]?.key}", "text": "one plain sentence"}]}  (0-6 findings, most important first)

OUTLINE:
${items.map((i) => `${i.key} ${i.title}: ${i.outcomes.join(' / ')}`).join('\n')}

MATERIALS:
${items.map((i) => `=== ${i.key} ${i.title}\n${cut(cw.items[i.key]?.markdown ?? '', 6000)}`).join('\n\n')}

SOURCES — curriculum document, week ${week}:
${cut(section, 8000)}`,
    maxTokens: 2500, temperature: 0.2,
  });
  cw.review = { summary: review.summary ?? '', findings: (review.findings ?? []).filter((f) => f?.text).slice(0, 6) };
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
  const minWords: Partial<Record<ItemType, number>> = { reading_material: 800, glossary: 250, guided_activity: 250, interactive_poll: 80, discussion_forum: 150, embedded_interactive_app: 150 };
  const short = entries.filter(([k, v]) => { const it = w.items.find((i) => i.key === k); return it && v.words < (minWords[it.type] ?? 0); });
  const reading = entries.find(([k]) => w.items.find((i) => i.key === k)?.type === 'reading_material');
  const cites = reading ? /daftar pustaka|referensi|references/i.test(reading[1].markdown) : true;
  const money = entries.filter(([, v]) => /\bRp\s?\d+(?:[.,]\d+)?\s?(?:M|jt|rb)\b/i.test(v.markdown));
  const idWords = (s: string) => (s.match(/\b(yang|dan|untuk|dengan|dalam|adalah|ini|pada|dari|tidak)\b/gi) ?? []).length / Math.max(1, words(s));
  const lang = doc.language === 'id-ID' ? entries.filter(([, v]) => idWords(v.markdown) < 0.03) : [];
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
    { id: 'length', name: 'Each item is long enough', what: 'Readings at least 800 words; other items have their minimum length.', ok: !short.length, level: short.length ? 'check' : 'ok', detail: short.length ? `${short.length} item(s) look short` : 'All items have enough content', itemKeys: k(short) },
    { id: 'cite', name: 'The reading lists its sources', what: 'The reading ends with a reference list.', ok: cites, level: cites ? 'ok' : 'fix', detail: cites ? 'Reference list found' : 'No reference list in the reading' },
    { id: 'money', name: 'Money amounts are written clearly', what: 'Write Rp1.500.000, not "Rp1,5M" or "Rp 2jt".', ok: !money.length, level: money.length ? 'check' : 'ok', detail: money.length ? `${money.length} item(s) use short forms` : 'All clear', itemKeys: k(money) },
    { id: 'copied', name: 'No instructions copied into student text', what: 'Rules for the writer (like “Mahasiswa harus dapat …”) must not appear word for word.', ok: !copied.length, level: copied.length ? 'check' : 'ok', detail: copied.length ? `${copied.length} item(s) copy a rule` : 'None found', itemKeys: k(copied) },
    { id: 'ending', name: 'Every item ends properly', what: 'No item stops in the middle of a sentence.', ok: !cutOff.length, level: cutOff.length ? 'fix' : 'ok', detail: cutOff.length ? `${cutOff.length} item(s) look cut off` : 'All complete', itemKeys: k(cutOff) },
    { id: 'language', name: 'Written in the students’ language', what: 'Materials are in Bahasa Indonesia.', ok: !lang.length, level: lang.length ? 'fix' : 'ok', detail: lang.length ? `${lang.length} item(s) do not read as Indonesian` : 'All in Bahasa Indonesia', itemKeys: k(lang) },
  ];
}

/* ================================ 7. quizzes ================================ */

export async function generateQuiz(doc: CourseDoc, week: number, ctl: JobCtl) {
  const w = doc.outline?.weeks.find((x) => x.week === week);
  if (!w) throw new Error('This week is not in the outline.');
  const quiz = doc.quizzes[week] ?? { state: 'GENERATING', questions: [] };
  quiz.state = 'GENERATING'; quiz.error = undefined; doc.quizzes[week] = quiz;
  const cw = doc.content[week];
  const material = cw ? Object.entries(cw.items).filter(([k]) => ['reading_material', 'glossary'].includes(w.items.find((i) => i.key === k)?.type ?? '')).map(([, v]) => cut(v.markdown, 9000)).join('\n\n') : weekSection(doc, week);
  ctl.step(1);
  const j = await llmJson<{ questions: any[] }>(doc, {
    system: system(doc, 'the assessment designer (Asesor)'),
    prompt: `Write the week ${week} quiz ("${w.title}"): 10 questions marked automatically.
Mix: 6 "mc" (one correct of 4 options), 2 "tf" (options "Benar"/"Salah"), 2 "multi" (4 options, 2 correct). Difficulty: 4 easy, 4 medium, 2 hard.
Each question tests one of these competency parts: ${w.competencies.map((c) => `${c} ${competencyName(doc, c)}`).join('; ')}.
Use scenarios from the materials. Explanations must not mention option letters. Distractors must be plausible.
Return JSON: {"questions": [{"type": "mc", "difficulty": "easy", "bloom": "Understand", "competency": "C1.1", "text": "...", "options": [{"text": "...", "correct": true}], "explanation": "why the answer is right"}]}

MATERIALS:
${cut(material, 16_000)}`,
    maxTokens: 7000, temperature: 0.4,
  }, (v) => (!Array.isArray(v?.questions) || v.questions.length < 8 ? 'need 10 questions' : null));
  ctl.step(2);
  quiz.questions = j.questions.slice(0, 10).map((q: any, i: number): Question => {
    const type: Question['type'] = q.type === 'tf' ? 'tf' : q.type === 'multi' ? 'multi' : 'mc';
    let options = (q.options ?? []).map((o: any, k: number) => ({ id: String.fromCharCode(65 + k), text: String(o.text ?? o), correct: Boolean(o.correct) }));
    if (type === 'tf') options = options.slice(0, 2);
    return { id: `Q${week}.${i + 1}`, type, difficulty: ['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium', bloom: asBloom(q.bloom), competency: w.competencies.includes(q.competency) ? q.competency : w.competencies[0], text: q.text, options, explanation: q.explanation ?? '' };
  });
  balanceKeys(quiz.questions);
  quiz.checks = quizChecks(quiz.questions);
  quiz.state = 'IN_REVIEW';
}

/** Move correct answers so no letter is correct much more often than others. */
function balanceKeys(qs: Question[]) {
  const mc = qs.filter((q) => q.type === 'mc' && q.options.length === 4 && q.options.filter((o) => o.correct).length === 1);
  mc.forEach((q, i) => {
    const target = i % 4;
    const cur = q.options.findIndex((o) => o.correct);
    if (cur === target) return;
    const opts = [...q.options];
    [opts[cur], opts[target]] = [opts[target], opts[cur]];
    q.options = opts.map((o, k) => ({ ...o, id: String.fromCharCode(65 + k) }));
  });
}

export function quizChecks(qs: Question[]): Check[] {
  const badKey = qs.filter((q) => (q.type === 'multi' ? q.options.filter((o) => o.correct).length < 2 : q.options.filter((o) => o.correct).length !== 1));
  const letters = qs.filter((q) => /\b(option|opsi|pilihan|jawaban)\s+[A-D]\b/i.test(q.explanation));
  const counts: Record<string, number> = {};
  qs.filter((q) => q.type === 'mc').forEach((q) => { const k = q.options.find((o) => o.correct)?.id ?? '?'; counts[k] = (counts[k] ?? 0) + 1; });
  const max = Math.max(0, ...Object.values(counts));
  const mcN = qs.filter((q) => q.type === 'mc').length;
  const diff = (d: string) => qs.filter((q) => q.difficulty === d).length;
  return [
    { id: 'keys', name: 'Every question has a valid answer key', what: 'One correct answer (two or more for "choose all").', ok: !badKey.length, level: badKey.length ? 'fix' : 'ok', detail: badKey.length ? `${badKey.length} question(s) need fixing` : 'All keys valid', itemKeys: badKey.map((q) => q.id) },
    { id: 'spread', name: 'Correct answers are spread evenly', what: 'No letter is correct much more often than the others.', ok: max <= Math.ceil(mcN / 2), level: max <= Math.ceil(mcN / 2) ? 'ok' : 'check', detail: Object.entries(counts).sort().map(([k, v]) => `${k}: ${v}`).join(', ') },
    { id: 'letters', name: 'Explanations do not name option letters', what: 'So the platform can shuffle options.', ok: !letters.length, level: letters.length ? 'check' : 'ok', detail: letters.length ? `${letters.length} explanation(s) mention a letter` : 'None do', itemKeys: letters.map((q) => q.id) },
    { id: 'mix', name: 'Easy, medium and hard questions', what: 'Roughly 4 easy, 4 medium, 2 hard.', ok: diff('hard') >= 1 && diff('easy') >= 2, level: diff('hard') >= 1 && diff('easy') >= 2 ? 'ok' : 'check', detail: `${diff('easy')} easy, ${diff('medium')} medium, ${diff('hard')} hard` },
  ];
}

/* ============================ 7b. final assessment ============================ */

export async function generateFinalBranch(doc: CourseDoc, b: FinalBranch) {
  const comps = doc.design?.competencies ?? [];
  const weeksText = (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek).map((w) => `Week ${w.week}: ${w.title} — ${w.question}`).join('\n');
  const j = await llmJson<{ markdown: string; rubric: { criterion: string; weight: number; levels: string[] }[]; competencies: string[]; outcomes?: string[] }>(doc, {
    system: system(doc, 'the assessment designer (Asesor)'),
    prompt: `Create the "${b.label}" part of the week ${doc.weeksCount} final assessment, worth ${b.points} of 100 points. It must use only what weeks 1-${doc.weeksCount - 1} taught (no new lessons).${b.format ? `
FORMAT chosen by the lecturer: ${b.format}. Build the task, the hand-in and the rubric for this format.` : ''}${b.notes ? `
THE LECTURER'S NOTES (follow them): ${cut(b.notes, 1000)}` : ''}
Return JSON: {"markdown": "the student brief in Markdown: purpose, the task, what to hand in, time and format, academic honesty, how it is marked", "rubric": [{"criterion": "...", "weight": 25, "levels": ["Excellent: …", "Good: …", "Adequate: …", "Needs work: …"]}], "competencies": ["C1", "C2"], "outcomes": ["2-3 measurable outcomes in the student language, each starting with a verb"]}
Rubric weights add up to 100. "competencies" lists the competency area ids (${comps.map((c) => `${c.id} ${c.title}`).join('; ')}) this part really assesses.

WEEKS:
${weeksText}

SOURCES — curriculum document (assessment parts):
${cut(curriculumText(doc, 200_000).split(/asesmen|assessment|capstone|ujian/i).slice(1).join(' … ').slice(0, 14_000) || curriculumText(doc, 14_000), 14_000)}`,
    maxTokens: 6000, temperature: 0.4,
  }, (v) => (typeof v?.markdown !== 'string' || !Array.isArray(v?.rubric) ? 'markdown and rubric are required' : null));
  b.markdown = j.markdown;
  b.rubric = j.rubric.map((r) => ({ criterion: r.criterion, weight: Number(r.weight) || 0, levels: (r.levels ?? []).slice(0, 4) }));
  b.competencies = (j.competencies ?? []).filter((c) => comps.some((x) => x.id === c));
  b.outcomes = (j.outcomes ?? []).filter((o) => typeof o === 'string' && o.trim()).slice(0, 3);
  b.state = 'IN_REVIEW';
  syncFinalWeek(doc);
}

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
