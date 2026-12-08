/**
 * The new pre-publish rows of pilot-feedback brief 08 §3.2, applied to a whole course. Pure (no I/O): the caller gives the
 * sizes of the picture files, the other local courses and the year. `server/qc.ts` adds the older checks and the report.
 */
import type { Check, CourseDoc } from '../shared/course.ts';
import { chartProblems, gramList, gramSet, imageProblems, markingLeaks, wrongLanguage, inventedLabels, storyOpeners, unbackedCompanies, longestSharedRun, selfCitations, leftoverSymbols, otherModuleHits, quizStudentText, regulationRefs, sharedShare, staleStats, titleFits, visibleText } from '../shared/qc.ts';
import { studentPart } from '../shared/style.ts';
import { quizPageMd, renderMarkdown } from './render.ts';

/**
 * One finding. `place` is where the lecturer fixes it, relative to the course's address in the app
 * ("content?week=1&item=1.3", "assessment?week=2", "assessment?tab=final", "videos/V1A", "outline", "sources").
 */
export interface QcRow { week: number | null; itemKey: string; label: string; check: string; name: string; level: 'fix' | 'check'; detail: string; place?: string }
export interface QcCtx {
  /** picture path inside the package ("figures/x.svg") → bytes */
  files: Map<string, number>;
  /** the other local courses: title, module number and the texts of their items */
  others: { title: string; moduleNo?: number; texts: string[] }[];
  now: number;
  /** this course's module number, when the admitted files name one */
  ownModule?: number;
  /** titles of the curriculum documents (the course plan), which students should never see cited */
  plan?: string[];
  /** the language students read; a page in the other language is a "Fix this" row */
  lang?: 'id' | 'en';
  /** the final parts with their marking guides: a page that gives one away is a "Fix this" row (the export stops on it too) */
  grading?: Parameters<typeof markingLeaks>[1];
  /** every admitted reference text (files and ticked web pages): a company name none of them gives is made up or unsupported */
  refText?: string;
}

const TEXT_TYPES = new Set(['week_overview', 'reading_material', 'glossary', 'guided_activity', 'interactive_poll', 'discussion_forum', 'embedded_interactive_app']);
const NAME: Record<string, string> = {
  course_language: 'Written in the course language',
  marking_leak: 'The marking guide stays with the lecturer',
  rendered_clean: 'No code or symbols on the page', images_load: 'Every picture is there', title_match: 'Title fits the content', other_module: 'Nothing from another module',
  source_module: 'Sources belong to this module', self_citation: 'The course plan is not cited to students', regulation_year: 'Laws and data are current', chart_sanity: 'Charts are drawn right', no_screenshots: 'Pictures explain something', invented_label: 'Made-up examples read naturally', story_opener: 'Stories start plainly', stand_in: 'Made-up businesses are stand-ins',
};
const row = (week: number | null, itemKey: string, label: string, check: string, level: 'fix' | 'check', detail: string, place?: string): QcRow => ({ week, itemKey, label, check, name: NAME[check], level, detail, place });
const short = (t: string) => (t.length > 48 ? `${t.slice(0, 46)}…` : t);
/** The other courses' 8-word runs, built once per check run (QA 2026-12-07: per page it took 3 s for one other course). */
const SETS = new WeakMap<QcCtx['others'], { o: QcCtx['others'][number]; sets: Set<string>[] }[]>();
function otherSets(ctx: QcCtx) {
  let v = SETS.get(ctx.others);
  if (!v) { v = ctx.others.map((o) => ({ o, sets: o.texts.map((t) => gramSet(t)) })); SETS.set(ctx.others, v); }
  return v;
}
/** A stretch this long copied word for word from another course is not a shared phrase. */
const COPIED_WORDS = 20;
const INVENTED_TIP = 'Name the real source, or tell it as a short everyday story without a label (no “fiktif”, no “Bayangkan …”); the app keeps the fact that it is made up as hidden data.';

/** The module number most of the admitted file names agree on (undefined when none names one). */
export function ownModuleOf(doc: Pick<CourseDoc, 'sources'>): number | undefined {
  const count = new Map<number, number>();
  for (const s of doc.sources ?? []) { const n = moduleNoOf(`${s.title} ${s.relPath ?? ''}`); if (n !== undefined) count.set(n, (count.get(n) ?? 0) + 1); }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}
const moduleNoOf = (s: string) => { const m = s.match(/\b(?:modul|module|m)[\s_-]*(\d{1,2})\b/i); return m ? Number(m[1]) : undefined; };

/**
 * The checks every page students read gets, whatever made it: leftover symbols on the rendered page, words that call an
 * example made up, another module's name or text, and laws or figures to confirm. `page` is the Markdown students get.
 */
function pageRows(md: string, at: (check: string, level: 'fix' | 'check', detail: string) => void, own: { title: string; moduleNo?: number }, ctx: QcCtx, opts: { copied?: boolean } = {}) {
  const kinds = leftoverSymbols(visibleText(renderMarkdown(md)));
  if (kinds.length) at('rendered_clean', 'fix', `The page would show ${kinds.join(', ')} as text`);
  const self = selfCitations(md, ctx.plan ?? [], ctx.ownModule); if (self) at('self_citation', 'check', `Names the course plan (${[...(ctx.plan ?? []), ctx.ownModule !== undefined ? `Modul ${ctx.ownModule}` : ''].filter(Boolean).join(', ')}) ${self} time${self > 1 ? 's' : ''}. Name the report, book or company it quotes instead, or leave the source out.`);
  const wrong = ctx.lang ? wrongLanguage(md, ctx.lang) : undefined; if (wrong) at('course_language', 'fix', wrong);
  const leaks = ctx.grading ? markingLeaks(md, ctx.grading) : []; if (leaks.length) at('marking_leak', 'fix', `Gives away ${leaks.join(', ')}`);
  const inv = inventedLabels(md); if (inv.length) at('invented_label', 'fix', `Says “${[...new Set(inv)].join('”, “')}” in text students read. ${INVENTED_TIP}`);
  // Module 6 lesson (2026-12-07): the writer retells these first (styleLeftovers, autoRefine); what is left is listed here
  const open = storyOpeners(md); if (open.length) at('story_opener', 'check', `Opens a story with “${open[0]} …” ${open.length > 1 ? `${open.length} times` : 'once'}. Tell it plainly: a person, a small business, what happened.`);
  const made = ctx.refText === undefined ? [] : unbackedCompanies(md, ctx.refText);
  if (made.length) at('stand_in', 'check', `${made.slice(0, 3).join(', ')} read${made.length > 1 ? '' : 's'} like a registered company that none of your references names. If it is made up, introduce it once as “sebut saja …” (never “PT … Tbk”); if it is real, add the reference or keep only what your references say.`);
  // a title that is part of this course's own plan document is the course naming itself (self_citation), not another module
  const mine = (h: string) => (ctx.plan ?? []).some((p) => p.toLowerCase().includes(h.toLowerCase()));
  const hits = otherModuleHits(md, own, ctx.others).filter((h) => (ctx.ownModule !== undefined || !/^modul/i.test(h)) && !mine(h));
  if (hits.length) at('other_module', 'fix', `Mentions ${hits.slice(0, 3).join(', ')}`);
  if (opts.copied !== false) {
    // a page that shares over 5% of its 8-word runs, or one stretch of 20 words or more, with another course's item
    const page = gramList(md);
    const copied = otherSets(ctx).map(({ o, sets }) => ({ o, s: Math.max(0, ...sets.map((t) => sharedShare(page, t))), run: Math.max(0, ...sets.map((t) => longestSharedRun(page, t))) })).filter((x) => x.s > 0.05 || x.run >= COPIED_WORDS);
    if (copied.length) at('other_module', 'fix', copied[0].s > 0.05 ? `${Math.round(copied[0].s * 100)}% of the 8-word runs are also in “${copied[0].o.title}”` : `${copied[0].run} words in a row are copied from “${copied[0].o.title}”`);
  }
  const refs = regulationRefs(md); const stale = staleStats(md, ctx.now);
  if (refs.length || stale.length) at('regulation_year', 'check', [...refs.map((r) => `${r.ref}${r.year && ctx.now - r.year > 5 ? ' (old)' : ''}`), ...stale.map((s) => `figure from ${s.year}: “${s.sentence}”`)].slice(0, 6).join('; '));
}

export function newRows(doc: CourseDoc, ctx: QcCtx): QcRow[] {
  const out: QcRow[] = [];
  const own = { title: doc.title, moduleNo: ctx.ownModule };
  const myId = doc.id;
  const id = doc.language !== 'en-US';
  // the course start page (brief 07)
  if (doc.courseOverview?.markdown) {
    pageRows(studentPart(doc.courseOverview.markdown), (check, level, detail) => out.push(row(null, 'course-overview', 'Course start page', check, level, detail, 'content')), own, ctx, { copied: false });
  }
  for (const w of doc.outline?.weeks ?? []) for (const it of w.items) {
    const v = doc.content?.[w.week]?.items?.[it.key]; if (!v || !TEXT_TYPES.has(it.type)) continue;
    const md = studentPart(v.markdown); const label = short(it.title); const place = `content?week=${w.week}&item=${encodeURIComponent(it.key)}`;
    const at = (check: string, level: 'fix' | 'check', detail: string) => out.push(row(w.week, it.key, label, check, level, detail, place));
    // a week overview is built by the app from fixed phrases that every course shares, so it is not compared word for word
    pageRows(md, at, own, ctx, { copied: it.type !== 'week_overview' });
    const img = imageProblems(md, ctx.files); if (img.length) at('images_load', 'fix', img.slice(0, 3).join('. '));
    if (!titleFits(it.title, md)) at('title_match', 'check', `No word of the title “${it.title}” is in the first 300 words`);
    for (const vis of v.visuals ?? []) {
      if (vis.kind === 'bars' || vis.kind === 'line') { const p = chartProblems({ type: vis.kind === 'bars' ? 'bar' : 'line', unit: vis.unit, series: vis.series ?? [] }); if (p.length) at('chart_sanity', 'fix', `“${vis.title}”: ${p.join('; ')}`); }
      if (vis.kind === 'figure' && vis.title.trim().split(/\s+/).length < 4) at('no_screenshots', 'check', `The picture “${vis.title}” needs a caption that says what it shows`);
      if (vis.file && !/^[\w.-]+$/.test(vis.file)) at('images_load', 'fix', `The picture file name “${vis.file}” is not a plain file name`);
    }
  }
  // weekly quizzes: the page students answer, and the feedback they read after submitting (brief 04)
  for (const [wk, qz] of Object.entries(doc.quizzes ?? {})) {
    if (!qz?.questions?.length) continue;
    const week = Number(wk); const label = id ? `Kuis pekan ${week}` : `Week ${week} quiz`;
    const at = (check: string, level: 'fix' | 'check', detail: string) => out.push(row(week, `quiz-${week}`, label, check, level, detail, `assessment?week=${week}`));
    pageRows(`${quizPageMd(qz.questions, label)}\n\n${qz.questions.map(quizStudentText).join('\n\n')}`, at, own, ctx, { copied: false });
  }
  // the final parts students read: the brief and, for an online quiz, its questions (brief 05)
  for (const b of doc.final?.branches?.filter((x) => x.selected) ?? []) {
    const at = (check: string, level: 'fix' | 'check', detail: string) => out.push(row(doc.weeksCount, `final-${b.kind}`, b.label, check, level, detail, 'assessment?tab=final'));
    const text = [b.markdown ? studentPart(b.markdown) : '', b.questions?.length ? quizPageMd(b.questions, b.label) : ''].filter(Boolean).join('\n\n');
    if (text) pageRows(text, at, own, ctx, { copied: false });
  }
  for (const v of doc.videos ?? []) {
    const label = `Video ${v.id}`; const place = `videos/${v.id}`;
    for (const s of v.slides ?? []) {
      const where = `${label} slide ${s.n}`;
      if (s.chart) { const p = chartProblems({ type: s.chart.type, unit: s.chart.unit, series: s.chart.series }); if (p.length) out.push(row(v.week, v.id, label, 'chart_sanity', 'fix', `Slide ${s.n}: ${p.join('; ')}`, place)); }
      if (s.figureSourceId && s.title.trim().split(/\s+/).length < 3) out.push(row(v.week, v.id, label, 'no_screenshots', 'check', `Slide ${s.n} shows a picture from a book or page with a title that does not say what it shows`, place));
      const inv = inventedLabels(`${s.narration ?? ''} ${s.subtitle ?? ''} ${s.title}`); if (inv.length) out.push(row(v.week, v.id, label, 'invented_label', 'fix', `${where} says “${[...new Set(inv)].join('”, “')}”. ${INVENTED_TIP}`, place));
      for (const url of [s.imageUrl, s.htmlUrl, s.audioUrl].filter(Boolean) as string[]) { const m = url.match(/\/files\/([^/]+)\//); if (m && m[1] !== myId) out.push(row(v.week, v.id, label, 'other_module', 'fix', `${where} uses a file from another course (${m[1]})`, place)); }
    }
    const url = v.videoUrl?.match(/\/files\/([^/]+)\//); if (url && url[1] !== myId) out.push(row(v.week, v.id, label, 'other_module', 'fix', `The video file belongs to another course (${url[1]})`, place));
    const text = (v.slides ?? []).map((s) => s.narration).join(' ');
    const refs = regulationRefs(text); const stale = staleStats(text, ctx.now);
    if (refs.length || stale.length) out.push(row(v.week, v.id, label, 'regulation_year', 'check', [...refs.map((r) => r.ref), ...stale.map((s) => `figure from ${s.year}`)].slice(0, 6).join('; '), place));
  }
  // admission: a file whose name or title names a different module
  if (ctx.ownModule !== undefined) for (const s of doc.sources ?? []) {
    const n = moduleNoOf(`${s.title} ${s.relPath ?? ''}`);
    if (n !== undefined && n !== ctx.ownModule) out.push(row(null, s.id, short(s.title), 'source_module', 'check', `${s.id} “${s.title}” names Modul ${n}, this course is Modul ${ctx.ownModule}`, 'sources'));
  }
  return out;
}

const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
/** The key a lecturer's "Looked at" tick is stored under: changes when the finding changes, so a new finding needs a new look. */
export const ackKey = (r: Pick<QcRow, 'itemKey' | 'check' | 'detail'>) => `${r.itemKey}|${r.check}|${hash(r.detail)}`;
export type QcAck = Record<string, { at: string; by: string }>;
/** Rows that block the export: every "Fix this" row (they cannot be ticked away). */
export const openFixes = (rows: QcRow[], _ack: QcAck) => rows.filter((r) => r.level === 'fix');
/** "Look at this" rows the lecturer has not ticked yet. */
export const openLooks = (rows: QcRow[], ack: QcAck) => rows.filter((r) => r.level === 'check' && !ack[ackKey(r)]);

/**
 * Rows from the older checks (briefs 01 to 07). A check that names several items with one message becomes one row
 * ("3 items") so the table is not filled with the same sentence. `place` gives where an item is fixed.
 */
export function fromChecks(checks: Check[] | undefined, week: number | null, label: (key: string) => string, place?: (key: string) => string | undefined): QcRow[] {
  const out: QcRow[] = [];
  for (const c of checks ?? []) {
    if (c.level === 'ok') continue;
    const keys = c.itemKeys ?? []; const level = c.level === 'fix' ? 'fix' : 'check';
    const one = (itemKey: string, lab: string) => out.push({ week, itemKey, label: lab, check: c.id, name: c.name, level, detail: c.detail, place: place?.(itemKey) });
    if (keys.length > 1 && !keys.some((k) => c.detail.includes(label(k)))) one(keys[0], `${keys.length} items`);
    else if (keys.length) keys.forEach((k) => one(k, label(k)));
    else one('', label(''));
  }
  return out;
}
