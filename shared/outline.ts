/**
 * Week structure, item jobs and load (pilot-feedback brief 07). Pure functions shared by the server and the web app:
 * the jobs each kind of item may do, the fixed order of a week, the outline checks `roles`, `forum_weeks` and
 * `order`, the glossary checks, the words-per-week count, and the week overview and course map built from the
 * outline (no AI: the times and items always match the plan).
 */
import type { Check, CourseDoc, CourseTerm, Item, ItemJob, ItemType, Week } from './course.ts';
import { parseGlossaryTerms } from './style.ts';

export type TextLang = 'id' | 'en';

/* ================================ item jobs ================================ */

/** The jobs each kind of item may do; the first is its default. */
export const JOBS: Partial<Record<ItemType, ItemJob[]>> = {
  week_overview: ['overview'],
  reading_material: ['prepare'],
  glossary: ['term_pairs'],
  video_lecture: ['visual_explainer', 'worked_case', 'demonstration', 'decision_walkthrough'],
  embedded_interactive_app: ['practice'],
  guided_activity: ['apply_method'],
  interactive_poll: ['decide', 'misconception_check'],
  discussion_forum: ['argue', 'apply_to_own_business'],
  interactive_quiz: ['check'],
};

/** The job in plain words, for the lecturer. */
export const JOB_LABEL: Record<ItemJob, string> = {
  overview: 'Opens the week: question, concepts, time',
  prepare: 'Introduces the concepts and terms, leads into the video',
  term_pairs: 'Indonesian terms with the English words of the video',
  demonstration: 'Shows how a method is done',
  worked_case: 'Works through a case',
  decision_walkthrough: 'Walks through a decision',
  visual_explainer: 'Makes a hard idea visible',
  practice: 'Practice in the interactive app',
  apply_method: 'Apply a method step by step',
  decide: 'Make a real decision',
  misconception_check: 'Check a common misunderstanding',
  argue: 'Argue a trade-off',
  apply_to_own_business: 'Apply it to your own business',
  check: 'Graded check of the week',
};

/** The job in a few words for students (week overview). */
const JOB_STUDENT: Record<TextLang, Record<ItemJob, string>> = {
  id: {
    overview: 'Membuka minggu ini', prepare: 'Mengenalkan konsep dan istilah sebelum video', term_pairs: 'Istilah Indonesia dan Inggris yang Anda dengar di video',
    demonstration: 'Menunjukkan cara mengerjakannya', worked_case: 'Membahas satu kasus langkah demi langkah', decision_walkthrough: 'Menelusuri satu keputusan',
    visual_explainer: 'Menjelaskan konsep dengan gambar', practice: 'Berlatih langsung di aplikasi', apply_method: 'Menerapkan metode langkah demi langkah',
    decide: 'Memilih keputusan', misconception_check: 'Menguji pemahaman yang sering keliru', argue: 'Berdiskusi tentang pilihan yang sulit',
    apply_to_own_business: 'Menerapkan konsep pada usaha Anda', check: 'Mengecek pemahaman Anda (dinilai)',
  },
  en: {
    overview: 'Opens the week', prepare: 'Introduces the concepts and terms before the video', term_pairs: 'The terms you will hear in the video',
    demonstration: 'Shows how it is done', worked_case: 'Works through one case step by step', decision_walkthrough: 'Walks through one decision',
    visual_explainer: 'Explains the idea with pictures', practice: 'Practice in the app', apply_method: 'Apply the method step by step',
    decide: 'Make a decision', misconception_check: 'Test a common misunderstanding', argue: 'Discuss a hard choice',
    apply_to_own_business: 'Apply the idea to your own business', check: 'Check your understanding (graded)',
  },
};

/** Item kinds where students practise: every core concept needs one of them. */
export const PRACTICE: ItemType[] = ['embedded_interactive_app', 'guided_activity', 'interactive_poll', 'discussion_forum'];

/** The item's job; an older item (or a job that does not fit its kind) gets the default. Video B defaults to the worked case. */
export function jobOf(it: Pick<Item, 'type' | 'key' | 'job'>): ItemJob | undefined {
  const allowed = JOBS[it.type];
  if (!allowed) return undefined;
  if (it.job && allowed.includes(it.job)) return it.job;
  if (it.type === 'video_lecture') return /B$/i.test(it.key) ? 'worked_case' : 'visual_explainer';
  return allowed[0];
}
/** A poll without a position comes after the videos. */
export const pollPosition = (it: Pick<Item, 'position'>) => (it.position === 'before' ? 'before' : 'after');

/* ================================ fixed order ================================ */

/** Place in the fixed order of a week (brief 07 §3.2). */
export function orderRank(it: Pick<Item, 'type' | 'position'>): number {
  switch (it.type) {
    case 'week_overview': return 0;
    case 'interactive_poll': return pollPosition(it) === 'before' ? 1 : 8;
    case 'reading_material': return 2;
    case 'glossary': return 3;
    case 'video_lecture': return 4;
    case 'embedded_interactive_app': return 5;
    case 'guided_activity': return 6;
    case 'discussion_forum': return 7;
    case 'interactive_quiz': return 9;
    default: return 10;
  }
}
/** The items in the fixed order (items of the same kind keep their order). */
export function sortWeekItems<T extends Pick<Item, 'type' | 'position'>>(items: T[]): T[] {
  return items.map((it, i) => ({ it, i })).sort((a, b) => orderRank(a.it) - orderRank(b.it) || a.i - b.i).map((x) => x.it);
}
/** Where a new item goes in a week so that the order stays fixed. */
export function insertIndex(items: Pick<Item, 'type' | 'position'>[], it: Pick<Item, 'type' | 'position'>) {
  const r = orderRank(it); const k = items.findIndex((x) => orderRank(x) > r);
  return k < 0 ? items.length : k;
}

/* ================================ outline checks ================================ */

/** A week planned with core concepts (brief 07). Outlines planned before get the new rules as a yellow note only. */
export const plannedWithConcepts = (w: Pick<Week, 'coreConcepts'>) => (w.coreConcepts?.length ?? 0) > 0;
/** The concepts an item serves; the overview, reading, glossary and quiz serve all of them unless they say otherwise. */
function conceptsOf(it: Item, w: Week): string[] {
  if (it.concepts?.length) return it.concepts;
  return ['week_overview', 'reading_material', 'glossary', 'interactive_quiz'].includes(it.type) ? (w.coreConcepts ?? []).map((c) => c.id) : [];
}
const teaching = (weeks: Week[]) => weeks.filter((w) => !w.finalWeek);
const shared = (a: string[], b: string[]) => a.filter((x) => b.includes(x));

function summary(problems: { text: string; keys: string[]; hard: boolean }[], good: string, id: string, name: string, what: string): Check {
  const hard = problems.some((p) => p.hard);
  const shown = problems.slice(0, 4).map((p) => p.text).join('. ');
  return {
    id, name, what, ok: !problems.length, level: !problems.length ? 'ok' : hard ? 'fix' : 'check',
    detail: problems.length ? `${shown}${problems.length > 4 ? ` (and ${problems.length - 4} more)` : ''}` : good,
    itemKeys: [...new Set(problems.flatMap((p) => p.keys))],
  };
}

/**
 * `roles` (fix; brief 07 §3.1): in each week no two items do the same job for the same concept; every core concept is
 * prepared by the reading and practised by at least one item; no guided activity practises what the week's app
 * already practises; a poll and a forum on the same concept only when the forum builds on the poll.
 */
export function rolesCheck(weeks: Week[]): Check {
  const problems: { text: string; keys: string[]; hard: boolean }[] = [];
  for (const w of teaching(weeks)) {
    const hard = plannedWithConcepts(w);
    const title = (it: Item) => `“${it.title}”`;
    if (!w.items.some((i) => PRACTICE.includes(i.type))) problems.push({ text: `Week ${w.week} has no practice item (app, guided activity, poll or forum)`, keys: [], hard });
    if (!hard) continue;
    const name = (id: string) => w.coreConcepts!.find((c) => c.id === id)?.name ?? id;
    const items = w.items;
    for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
      const A = items[a]; const B = items[b];
      const both = shared(conceptsOf(A, w), conceptsOf(B, w));
      if (jobOf(A) && jobOf(A) === jobOf(B) && both.length) problems.push({ text: `Week ${w.week}: ${title(A)} and ${title(B)} do the same job (${JOB_LABEL[jobOf(A)!].toLowerCase()}) for “${name(both[0])}”`, keys: [A.key, B.key], hard });
    }
    const reading = items.find((i) => i.type === 'reading_material');
    for (const c of w.coreConcepts!) {
      if (!reading || !conceptsOf(reading, w).includes(c.id)) problems.push({ text: `Week ${w.week}: the reading does not prepare “${c.name}”`, keys: reading ? [reading.key] : [], hard });
      if (!items.some((i) => PRACTICE.includes(i.type) && conceptsOf(i, w).includes(c.id))) problems.push({ text: `Week ${w.week}: no practice item for “${c.name}”`, keys: [], hard });
    }
    const app = items.find((i) => i.type === 'embedded_interactive_app');
    const ga = items.find((i) => i.type === 'guided_activity');
    if (app && ga) { const both = shared(conceptsOf(ga, w), conceptsOf(app, w)); if (both.length) problems.push({ text: `Week ${w.week}: the guided activity practises “${name(both[0])}”, which the app already practises`, keys: [ga.key], hard }); }
    const poll = items.find((i) => i.type === 'interactive_poll');
    const forum = items.find((i) => i.type === 'discussion_forum');
    if (poll && forum && !forum.followsPoll) { const both = shared(conceptsOf(poll, w), conceptsOf(forum, w)); if (both.length) problems.push({ text: `Week ${w.week}: the poll and the forum both work on “${name(both[0])}”; drop one, or let the forum build on the poll's vote`, keys: [forum.key], hard }); }
  }
  return summary(problems, 'Every item has its own job; every core concept is prepared and practised', 'roles', 'Each item has its own job',
    'No two items do the same job for one concept; every core concept has the reading and a practice item; a guided activity never repeats the app.');
}

/**
 * A core concept that no practice item works on is not core (brief 07: "anything else becomes Pendalaman in the reading").
 * It leaves `coreConcepts` and the items' concept lists, the reading is asked to cover it in "Pendalaman", and the week's
 * note says why. Only while at least 2 core concepts stay; otherwise the week is returned as it is (`roles` marks it).
 */
export function demoteUnpractised(w: Week, lang: TextLang): Week {
  const cs = w.coreConcepts ?? [];
  const practised = (id: string) => w.items.some((i) => PRACTICE.includes(i.type) && conceptsOf(i, w).includes(id));
  const lone = cs.filter((c) => !practised(c.id));
  if (!lone.length || cs.length - lone.length < 2) return w;
  const keep = cs.filter((c) => practised(c.id)); const ids = keep.map((c) => c.id);
  const names = lone.map((c) => c.name).join(', ');
  const id = lang === 'id';
  const items = w.items.map((i) => {
    const next: Item = { ...i, ...(i.concepts ? { concepts: i.concepts.filter((x) => ids.includes(x)) } : {}) };
    if (i.type === 'reading_material') next.description = `${i.description}${i.description ? ' ' : ''}${id ? `Bahas ${names} secara singkat di bagian "Pendalaman".` : `Cover ${names} briefly in the "Pendalaman" part.`}`;
    return next;
  });
  const note = id ? `${names} tidak menjadi konsep inti karena tidak ada latihan untuknya; bacaan membahasnya di bagian Pendalaman.` : `${names} is not a core concept: no item practises it; the reading covers it in Pendalaman.`;
  return { ...w, coreConcepts: keep, items, mixWhy: [w.mixWhy, note].filter(Boolean).join(' ').slice(0, 500) };
}

/** `forum_weeks` (check): forums in 2-3 of 7 teaching weeks (scaled to the course length). */
export function forumWeeksCheck(weeks: Week[]): Check {
  const ws = teaching(weeks); const n = ws.length;
  const lo = n >= 4 ? 2 : 1; const hi = Math.max(lo, Math.round((n * 3) / 7));
  const f = ws.filter((w) => w.items.some((i) => i.type === 'discussion_forum'));
  const ok = f.length >= lo && f.length <= hi;
  return {
    id: 'forum_weeks', name: `Forums in ${lo === hi ? lo : `${lo}-${hi}`} weeks`, what: 'A forum costs students 30-90 minutes: keep it for the weeks with a real trade-off to argue or a step into their own business.',
    ok, level: ok ? 'ok' : 'check',
    detail: `${f.length ? `A forum in ${f.length} week${f.length > 1 ? 's' : ''} (${f.map((w) => w.week).join(', ')})` : 'No forum'}${ok ? '' : `, aim for ${lo}-${hi}`}`,
    itemKeys: ok ? [] : f.flatMap((w) => w.items.filter((i) => i.type === 'discussion_forum').map((i) => i.key)),
  };
}

/** `order` (check): items follow the fixed order of a week. The lecturer may change it; this only points it out. */
export function orderCheck(weeks: Week[]): Check {
  const off: { week: number; key: string }[] = [];
  for (const w of teaching(weeks)) {
    let top = -1;
    w.items.forEach((it, i) => {
      const later = w.items.slice(i + 1).some((x) => orderRank(x) < orderRank(it));
      if (later && orderRank(it) >= top) off.push({ week: w.week, key: it.key });
      top = Math.max(top, orderRank(it));
    });
  }
  const weeksOff = [...new Set(off.map((o) => o.week))];
  return {
    id: 'order', name: 'Items follow the usual order', what: 'Overview, warm-up poll, reading, glossary, videos, app, activity, forum, poll, then the quiz last.',
    ok: !off.length, level: off.length ? 'check' : 'ok',
    detail: off.length ? `Week${weeksOff.length > 1 ? 's' : ''} ${weeksOff.join(', ')} ha${weeksOff.length > 1 ? 've' : 's'} another order` : 'Every week follows it',
    itemKeys: off.map((o) => o.key),
  };
}

/* ================================ glossary ================================ */

const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const LECTURER_RE = /\n#{1,3}\s*(catatan untuk dosen|notes for the lecturer|lecturer notes)\b/i;
const studentPart = (md: string) => { const i = md.search(LECTURER_RE); return i >= 0 ? md.slice(0, i) : md; };
const beforeDeepening = (md: string) => md.split(/\n#{2,3}\s*(Pendalaman|Going deeper)\b/i)[0];
const flat = (s: string) => s.toLowerCase().replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const has = (text: string, phrase: string) => !!phrase && new RegExp(`(^|[^\\p{L}\\p{N}])${esc(flat(phrase))}($|[^\\p{L}\\p{N}])`, 'u').test(text);

/** `glossary_short`: 6-10 terms and at most 300 words. */
export function glossaryShort(md: string, week: number) {
  const terms = parseGlossaryTerms(md, week).length; const words = wordsOf(studentPart(md));
  return { terms, words, ok: terms >= 6 && terms <= 10 && words <= 300 };
}

/**
 * `glossary_sync`: every glossary term (or its English term) appears in the week's reading, and every term the reading
 * writes in bold is in this week's glossary or an earlier one (`known`). Bold that is not a term is left out: a label
 * with a colon, a number or amount, a heading-like phrase with a dash, and markers such as "contoh fiktif".
 */
export function glossarySync(readingMd: string, glossaryMd: string, known: CourseTerm[], week: number) {
  const gloss = parseGlossaryTerms(glossaryMd, week);
  const text = flat(studentPart(readingMd));
  const missingInReading = gloss.filter((t) => !has(text, t.term) && !(t.en && has(text, t.en))).map((t) => t.term);
  const names = new Set([...gloss, ...known].flatMap((t) => [t.term, t.en ?? '']).filter(Boolean).map(flat));
  const bold = [...studentPart(readingMd).matchAll(/(?<!\*)\*\*([^*\n]{2,60}?)\*\*(?!\*)/g)].map((m) => m[1].trim().replace(/[.,;]$/, ''))
    .filter((b) => isTermLike(b));
  // "Days Sales Outstanding (DSO)" is known when the long or the short form is
  const known_ = (b: string) => [b, b.replace(/\s*\([^)]*\)\s*$/, ''), b.match(/\(([^)]+)\)\s*$/)?.[1] ?? ''].some((x) => x && names.has(flat(x)));
  const notInGlossary = [...new Set(bold.filter((b) => !known_(b)))];
  return { missingInReading, notInGlossary };
}
/**
 * After the glossary is written, the reading keeps bold only on terms this glossary or an earlier week explains, so
 * `glossary_sync` holds (QA 2026-12-07: an English week bolded "Burn rate" and "Runway", which its glossary left out).
 * Only asterisks go; no word changes. Without a glossary nothing changes.
 */
export function boldOnlyGlossary(readingMd: string, glossaryMd: string, known: CourseTerm[], week: number): { markdown: string; unbolded: string[] } {
  if (!parseGlossaryTerms(glossaryMd, week).length) return { markdown: readingMd, unbolded: [] };
  const unbolded = glossarySync(readingMd, glossaryMd, known.filter((k) => (k.firstWeek ?? 0) < week), week).notInGlossary;
  if (!unbolded.length) return { markdown: readingMd, unbolded: [] };
  const drop = new Set(unbolded.map(flat));
  const student = studentPart(readingMd);
  const markdown = student.replace(/(?<!\*)\*\*([^*\n]{2,60}?)\*\*(?!\*)/g, (all, inner: string) => (drop.has(flat(inner.trim().replace(/[.,;]$/, ''))) ? inner : all)) + readingMd.slice(student.length);
  return { markdown, unbolded };
}
/** The term-like bold spans of a text, in order of first use (no duplicates). */
export function boldTerms(md: string): string[] {
  const out: string[] = []; const seen = new Set<string>();
  for (const m of studentPart(md).matchAll(/(?<!\*)\*\*([^*\n]{2,60}?)\*\*(?!\*)/g)) {
    const b = m[1].trim().replace(/[.,;]$/, '');
    if (!isTermLike(b) || seen.has(flat(b))) continue;
    seen.add(flat(b)); out.push(b);
  }
  return out;
}

/**
 * The reading keeps bold on at most `max` terms (brief 07: the 6-10 terms the glossary is made from). Core concepts keep
 * their bold first, then the earliest terms. Only the asterisks of the other term-like spans go; no word changes.
 */
export function limitBoldTerms(md: string, concepts: { name: string; en?: string }[], max = 10): { markdown: string; unbolded: string[] } {
  const terms = boldTerms(md);
  if (terms.length <= max) return { markdown: md, unbolded: [] };
  const core = new Set(concepts.flatMap((c) => [c.name, c.en ?? '']).filter(Boolean).map(flat));
  const keep = new Set<string>();
  for (const t of terms.filter((x) => core.has(flat(x)))) if (keep.size < max) keep.add(flat(t));
  for (const t of terms) if (keep.size < max) keep.add(flat(t));
  const unbolded = terms.filter((t) => !keep.has(flat(t)));
  const drop = new Set(unbolded.map(flat));
  const markdown = md.replace(/(?<!\*)\*\*([^*\n]{2,60}?)\*\*(?!\*)/g, (all, inner: string) => (drop.has(flat(inner.trim().replace(/[.,;]$/, ''))) ? inner : all));
  return { markdown, unbolded };
}

/**
 * Glossary entries whose term (and English term) the reading never uses are left out (brief 07: the glossary is made
 * from the reading), as long as at least `min` entries stay. Returns the terms left out.
 */
export function keepGlossaryInReading(glossaryMd: string, readingMd: string, week: number, min = 6, max = 10): { markdown: string; dropped: string[] } {
  const text = flat(studentPart(readingMd));
  const terms = parseGlossaryTerms(glossaryMd, week);
  const out = terms.filter((t) => !has(text, t.term) && !(t.en && has(text, t.en)));
  // over 10 entries: the last entries whose term the reading does not write in bold go too (brief 07: 6-10 terms)
  const bold = new Set(boldTerms(readingMd).map(flat));
  const left = terms.filter((t) => !out.includes(t));
  if (left.length > max) out.push(...left.filter((t) => !bold.has(flat(t.term)) && !(t.en && bold.has(flat(t.en)))).slice(-(left.length - max)));
  if (!out.length || terms.length - out.length < min) return { markdown: glossaryMd, dropped: [] };
  const gone = new Set(out.map((t) => flat(t.term)));
  const lines = glossaryMd.split(/\r?\n/);
  // a list entry ends at its first line that is not indented; a bold block entry ("**term**" then its lines) at the next
  // entry, heading or list item
  const kept: string[] = []; let mode: 'keep' | 'list' | 'block' = 'keep';
  for (const line of lines) {
    const entry = parseGlossaryTerms(line, week)[0];
    if (entry) mode = gone.has(flat(entry.term)) ? (/^\s*[-*]\s/.test(line) ? 'list' : 'block') : 'keep';
    else if (/^\s*(#|[-*]\s)/.test(line)) mode = 'keep';
    else if (mode === 'list' && !/^\s+\S/.test(line)) mode = 'keep';
    if (mode === 'keep') kept.push(line);
  }
  return { markdown: kept.join('\n').replace(/\n{3,}/g, '\n\n'), dropped: out.map((t) => t.term) };
}

const NOT_TERMS =/^(contoh|kasus|cerita) fiktif|fictional (teaching )?(case|example)|^(catatan|contoh|penting|ingat|tips?|langkah \w+|note|example|remember|step \w+)$/i;
/** Bold that names a term: 1-6 words, no digits, no colon, no dash, not a marker. */
export const isTermLike = (b: string) => wordsOf(b) >= 1 && wordsOf(b) <= 6 && !/\d/.test(b) && !/:/.test(b) && !/\s[-–—]\s|[–—]/.test(b) && !NOT_TERMS.test(b.trim());

/* ================================ load ================================ */

/** The words each kind of item should stay under (brief 07 §3.4); reading = its core, without "Pendalaman". */
export const WORD_SHARE: Partial<Record<ItemType, number>> = {
  week_overview: 200, reading_material: 1000, glossary: 300, guided_activity: 450, discussion_forum: 300, interactive_poll: 200, embedded_interactive_app: 300,
};
export const DEFAULT_MAX_WEEK_WORDS = 2800;

/** Student words of a week's written items: without "Pendalaman" and without the lecturer's notes. */
export function weekWords(items: { key: string; type: ItemType; md: string }[]) {
  const byItem = items.map((it) => ({ key: it.key, type: it.type, words: wordsOf(beforeDeepening(studentPart(it.md))) }));
  return { total: byItem.reduce((a, x) => a + x.words, 0), byItem };
}

const fmt = (n: number) => n.toLocaleString('en-US');
/** `week_words` (check): the week's student words stay under the course limit; items over their share are named. */
export function weekWordsCheck(w: ReturnType<typeof weekWords>, limit: number, week: number): Check {
  const ok = w.total <= limit;
  const over = w.byItem.filter((x) => (WORD_SHARE[x.type] ?? Infinity) < x.words);
  return {
    id: 'week_words', name: `At most ${fmt(limit)} student words this week`, what: 'Students read everything in one week: without the “Pendalaman” part and the lecturer notes, the written items stay under the course limit.',
    ok, level: ok ? 'ok' : 'check',
    detail: `${fmt(w.total)} student words in week ${week}${ok ? '' : `, ${fmt(w.total - limit)} over the limit of ${fmt(limit)}`}${!ok && over.length ? `; longer than their share: ${over.map((x) => `${x.key} (${fmt(x.words)} of ${fmt(WORD_SHARE[x.type]!)})`).join(', ')}` : ''}`,
    itemKeys: ok ? [] : over.map((x) => x.key),
  };
}

/* ================================ overview pages (no AI) ================================ */

/** What students call each kind of item. */
export const TYPE_STUDENT: Record<TextLang, Partial<Record<ItemType, string>>> = {
  id: { week_overview: 'Pengantar minggu', reading_material: 'Bacaan', glossary: 'Glosarium', video_lecture: 'Video', embedded_interactive_app: 'Aplikasi interaktif', guided_activity: 'Aktivitas terpandu', interactive_poll: 'Polling', discussion_forum: 'Forum diskusi', interactive_quiz: 'Kuis mingguan' },
  en: { week_overview: 'Week overview', reading_material: 'Reading', glossary: 'Glossary', video_lecture: 'Video', embedded_interactive_app: 'Interactive app', guided_activity: 'Guided activity', interactive_poll: 'Poll', discussion_forum: 'Discussion forum', interactive_quiz: 'Weekly quiz' },
};
/** Titles that already say what kind of item they are ("Kuis Mingguan: ...", "Poll: ...", "Latihan Terpandu: ..."). */
const SAYS_KIND = [/^(kuis|quiz|poll(ing)?|forum|diskusi|discussion|glosarium|glossary|latihan terpandu|latihan terbimbing|aktivitas terpandu|guided activity|aplikasi interaktif)\b/i];
const num = (n: number, lang: TextLang) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
const hours = (min: number, lang: TextLang) => { const h = Math.round(min / 6) / 10; return lang === 'id' ? `${String(h).replace('.', ',')} jam` : `${h} hours`; };

/**
 * "Pengantar minggu" (brief 07 §3.2): the week's question, its core concepts, what to know first, this week's items with
 * their job and minutes, and the total time. Built from the outline, so it always matches the plan.
 */
export function weekOverviewMarkdown(w: Week, lang: TextLang): string {
  // at most 200 words (brief 07, counted like tools/content_metrics.mjs): over that, the concepts lose their one-line
  // meaning (the reading gives it), then "what to know first" keeps 2 points, then the activities lose their job sentence,
  // then 1 point is kept
  const tries: [boolean, number, boolean][] = [[true, 3, true], [false, 3, true], [false, 2, true], [false, 2, false], [false, 1, false]];
  let md = '';
  for (const [meanings, pre, jobs] of tries) { md = overviewLines(w, lang, meanings, pre, jobs); if (wordsOf(md) <= 200) break; }
  return md;
}

function overviewLines(w: Week, lang: TextLang, meanings: boolean, maxPre: number, jobs: boolean): string {
  const T = TYPE_STUDENT[lang];
  const items = w.items.filter((i) => i.type !== 'week_overview');
  const total = w.items.reduce((s, i) => s + i.minutes, 0);
  const id = lang === 'id';
  const lines = [id ? `# Pengantar Minggu ${w.week}: ${w.title}` : `# Week ${w.week} overview: ${w.title}`, ''];
  if (w.question) lines.push(`${id ? 'Pertanyaan minggu ini' : 'This week’s question'}: ${w.question.trim()}`, '');
  if (w.coreConcepts?.length) {
    lines.push(id ? '## Konsep inti' : '## Core concepts', '');
    // an English course shows the English term only (QA 2026-12-07: "Laba vs kas (*Profit vs cash*)" in an English overview)
    for (const c of w.coreConcepts) lines.push(`- ${id ? `${c.name}${c.en && flat(c.en) !== flat(c.name) ? ` (*${c.en}*)` : ''}` : c.en?.trim() || c.name}${meanings && c.oneLine.trim() ? `: ${c.oneLine.trim()}` : ''}`);
    lines.push('');
  }
  lines.push(id ? '## Yang perlu Anda tahu sebelumnya' : '## What to know first', '');
  if (w.prerequisites?.length) for (const p of w.prerequisites.slice(0, maxPre)) lines.push(`- ${p.trim()}`);
  else lines.push(id ? 'Anda bisa mulai tanpa bekal khusus.' : 'You can start without special preparation.');
  lines.push('', id ? '## Kegiatan minggu ini' : '## This week', '');
  items.forEach((it, k) => {
    const job = jobOf(it);
    // "Kuis mingguan: Kuis Mingguan ..." reads twice: a title that already starts with its kind keeps only the title
    const kind = T[it.type] ?? it.type;
    const named = SAYS_KIND.some((re) => re.test(it.title.trim())) || flat(it.title).startsWith(flat(kind).split(' ')[0]);
    lines.push(`${k + 1}. ${named ? '' : `${kind}: `}${it.title} (${num(it.minutes, lang)} ${id ? 'menit' : 'minutes'}).${jobs && job ? ` ${JOB_STUDENT[lang][job]}.` : ''}`);
  });
  lines.push('', id ? `Total waktu: sekitar ${num(total, lang)} menit (${hours(total, lang)}).` : `Total time: about ${num(total, lang)} minutes (${hours(total, lang)}).`);
  return lines.join('\n');
}

/** One line per week for the course start page: title and core concepts; the final week says it has no new lessons. */
export function courseMapLines(weeks: Week[], lang: TextLang): string[] {
  const id = lang === 'id';
  return weeks.map((w) => w.finalWeek
    ? (id ? `- Minggu ${w.week}: asesmen akhir, tanpa materi baru` : `- Week ${w.week}: final assessment, no new lessons`)
    : `- ${id ? 'Minggu' : 'Week'} ${w.week}: ${w.title}${w.coreConcepts?.length ? ` (${w.coreConcepts.map((c) => c.name).join(', ')})` : ''}`);
}

/** How students use each kind of item (course start page); only the kinds the course has are listed. */
const HOW_TO: Record<TextLang, Partial<Record<ItemType, string>>> = {
  id: {
    week_overview: 'baca dulu untuk melihat pertanyaan, konsep inti dan waktu belajar minggu itu.',
    reading_material: 'pelajari konsep dan istilahnya sebelum menonton video.',
    glossary: 'daftar istilah minggu itu dalam bahasa Indonesia dan bahasa Inggris. Buka lagi saat menonton video.',
    embedded_interactive_app: 'berlatih langsung. Ikuti panduannya, lalu jawab pertanyaan di akhir panduan.',
    guided_activity: 'kerjakan langkah demi langkah dan kumpulkan hasilnya sesuai petunjuk.',
    interactive_poll: 'pilih satu jawaban yang paling sesuai dengan pendapat Anda.',
    discussion_forum: 'tulis jawaban Anda, lalu tanggapi jawaban teman sesuai petunjuk.',
    interactive_quiz: 'dinilai. Kerjakan setelah bagian lain minggu itu selesai.',
  },
  en: {
    week_overview: 'read it first to see the week’s question, core concepts and study time.',
    reading_material: 'learn the concepts and terms before you watch the video.',
    glossary: 'the week’s terms. Keep it open while you watch the video.',
    embedded_interactive_app: 'practise directly. Follow its guide, then answer the questions at the end of the guide.',
    guided_activity: 'work step by step and hand in the result as the guide says.',
    interactive_poll: 'choose the answer that fits your view best.',
    discussion_forum: 'post your answer, then reply to a classmate as the task says.',
    interactive_quiz: 'graded. Take it after the other parts of the week.',
  },
};

const FINAL_STUDENT: Record<TextLang, Record<string, string>> = {
  id: { capstone_project: 'proyek capstone', spoken_interview: 'wawancara lisan', case_study: 'studi kasus', enrichment_assessment: 'asesmen pengayaan' },
  en: { capstone_project: 'capstone project', spoken_interview: 'spoken interview', case_study: 'case study', enrichment_assessment: 'enrichment assessment' },
};

/**
 * The course start page "Mulai di sini" (brief 07 §3.5). `purpose` (2-4 sentences on what the module is for) is the
 * only written part; the week map, how each item works, the video language, the final and the time come from the course.
 */
export function courseOverviewMarkdown(doc: Pick<CourseDoc, 'title' | 'language' | 'profile' | 'weeksCount' | 'final'> & { outline?: { weeks: Week[] } }, purpose: string): string {
  const lang: TextLang = doc.language === 'id-ID' ? 'id' : 'en'; const id = lang === 'id';
  const weeks = doc.outline?.weeks ?? [];
  const teach = weeks.filter((w) => !w.finalWeek);
  const kinds = new Set(teach.flatMap((w) => w.items.map((i) => i.type)));
  const T = TYPE_STUDENT[lang];
  const how = (Object.keys(HOW_TO[lang]) as ItemType[]).filter((t) => kinds.has(t)).map((t) => `- ${T[t]}: ${HOW_TO[lang][t]}`);
  if (kinds.has('video_lecture')) {
    const v = doc.profile.voiceLanguage; const s = doc.profile.subtitleLanguage;
    const said = id ? (v === 'en-US' ? 'bahasa Inggris' : 'bahasa Indonesia') : (v === 'en-US' ? 'English' : 'Indonesian');
    const subs = id ? (s === 'id-ID' ? 'subtitle bahasa Indonesia' : 'subtitle bahasa Inggris') : (s === 'id-ID' ? 'Indonesian subtitles' : 'English subtitles');
    const gloss = kinds.has('glossary') && v !== (doc.language === 'id-ID' ? 'id-ID' : 'en-US') ? (id ? ' Glosarium memberi istilah Inggris yang Anda dengar.' : ' The glossary gives the terms you will hear.') : '';
    how.splice(Math.min(3, how.length), 0, `- ${T.video_lecture}: ${id ? `dijelaskan dalam ${said} dengan ${subs}. Tonton setelah bacaan.${gloss}` : `spoken in ${said} with ${subs}. Watch it after the reading.${gloss}`}`);
  }
  const parts = doc.final.branches.filter((b) => b.selected).map((b) => FINAL_STUDENT[lang][b.kind] ?? b.label);
  const last = doc.weeksCount;
  // weekly quizzes worth 0% are practice (8 December 2026): say so, never "worth 0%"
  const practice = doc.profile.weeklyQuizPct === 0;
  const quizLine = id
    ? (practice ? 'Kuis mingguan adalah latihan untuk mengecek pemahaman Anda dan tidak masuk nilai akhir.' : `Kuis mingguan bersama-sama bernilai ${doc.profile.weeklyQuizPct}%.`)
    : (practice ? 'The weekly quizzes are practice to check your understanding and do not count toward the final grade.' : `The weekly quizzes together are worth ${doc.profile.weeklyQuizPct}%.`);
  const finalLine = id
    ? `Minggu ${last} tidak berisi materi baru: Anda mengerjakan asesmen akhir${parts.length ? ` (${parts.join(', ')})` : ''}, bernilai ${doc.profile.finalPct}% dari nilai akhir. ${quizLine}`
    : `Week ${last} has no new lessons: you take the final assessment${parts.length ? ` (${parts.join(', ')})` : ''}, worth ${doc.profile.finalPct}% of the final grade. ${quizLine}`;
  // the real range of the planned weeks, not one average (weeks differ by what each topic needs)
  const mins = teach.map((w) => w.items.reduce((s, i) => s + i.minutes, 0));
  const lo = mins.length ? Math.min(...mins) : 0; const hi = mins.length ? Math.max(...mins) : 0;
  const span = lo === hi
    ? (id ? `sekitar ${num(lo, lang)} menit (${hours(lo, lang)})` : `about ${num(lo, lang)} minutes (${hours(lo, lang)})`)
    : (id ? `${num(lo, lang)} sampai ${num(hi, lang)} menit (${hours(lo, lang).replace(' jam', '')} sampai ${hours(hi, lang)})` : `${num(lo, lang)} to ${num(hi, lang)} minutes (${hours(lo, lang).replace(' hours', '')} to ${hours(hi, lang)})`);
  return [
    id ? `# Mulai di sini: ${doc.title}` : `# Start here: ${doc.title}`, '', purpose.trim(), '',
    id ? `## Peta ${num(weeks.length, lang)} minggu` : `## The ${weeks.length} weeks`, '', ...courseMapLines(weeks, lang), '',
    id ? '## Cara memakai setiap bagian' : '## How each part works', '', ...how, '',
    id ? '## Asesmen akhir' : '## Final assessment', '', finalLine, '',
    id ? '## Waktu belajar' : '## Study time', '',
    id ? `Satu minggu membutuhkan ${span} belajar. Pengantar tiap minggu menyebut waktu untuk setiap kegiatan.`
      : `One week takes ${span} of study. Each week overview gives the time for every part.`,
  ].join('\n');
}

/* ------------------------- competency part tags (QA 2026-12-07) ------------------------- */

const partWords = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter((w) => w.length >= 3);
/**
 * The competency part an AI answer means. The planner asks for a part id ("C2.2"); answers also come as "C2.2 Burn & Runway",
 * "c2.2:" or the part's name alone. Before this, anything but the exact id fell back to the week's first part, so whole
 * weeks were tagged with one part and the coverage check said their other parts were "not taught".
 */
export function partIdOf(raw: unknown, allowed: string[], parts: { id: string; title: string }[]): string | undefined {
  const s = String(raw ?? '').trim(); if (!s) return undefined;
  if (allowed.includes(s)) return s;
  const low = s.toLowerCase();
  const byId = allowed.find((id) => new RegExp(String.raw`(^|[^\w.])${id.toLowerCase().replace(/\./g, String.raw`\.`)}(?!\.?\d)`).test(low));
  if (byId) return byId;
  const byName = parts.filter((p) => allowed.includes(p.id) && p.title.trim().length >= 4 && low.includes(p.title.toLowerCase()));
  return byName.length === 1 ? byName[0].id : undefined;
}

/**
 * Parts of the week that no item names (main or also) go to the item whose title and description share the most words
 * with the part's name; with no such item, to the reading, which prepares every concept of the week. The quiz and the
 * overview never carry a part on their own. Returns the parts placed.
 */
export function backfillParts(items: Pick<Item, 'type' | 'title' | 'description' | 'mainCompetency' | 'alsoCompetencies'>[], weekParts: { id: string; title: string; indicator?: string }[]): string[] {
  const named = new Set(items.flatMap((i) => [i.mainCompetency, ...i.alsoCompetencies]));
  const placed: string[] = [];
  const able = items.filter((i) => !['interactive_quiz', 'week_overview'].includes(i.type));
  for (const p of weekParts) {
    if (named.has(p.id)) continue;
    const want = new Set(partWords(p.title));
    const score = (i: (typeof able)[number]) => partWords(`${i.title} ${i.description ?? ''}`).filter((w) => want.has(w)).length;
    const ranked = able.map((i) => ({ i, s: score(i) })).sort((a, b) => b.s - a.s);
    const best = ranked[0]?.s ? ranked[0].i : able.find((i) => i.type === 'reading_material');
    if (!best) continue;
    // no cap: dropping an earlier part here would leave it untaught again (a week has at most a few parts)
    best.alsoCompetencies = [...best.alsoCompetencies.filter((x) => x !== p.id), p.id];
    named.add(p.id); placed.push(p.id);
  }
  return placed;
}

/**
 * D8 and brief 07: every core concept is practised. When the planner (after its second try and the demotion above) still
 * leaves a core concept without a practice item, the week's poll takes it on, or one poll is added: the poll is the default
 * light practice item (15 minutes). The week's note tells the lecturer. Returns the same week when nothing is missing.
 */
export function practiseEveryConcept(w: Week, lang: TextLang): Week {
  const cs = w.coreConcepts ?? []; if (!cs.length) return w;
  const practised = (id: string) => w.items.some((i) => PRACTICE.includes(i.type) && conceptsOf(i, w).includes(id));
  const lone = cs.filter((c) => !practised(c.id)); if (!lone.length) return w;
  const id = lang === 'id'; const names = lone.map((c) => c.name).join(id ? ' dan ' : ' and ');
  const ask = id ? `Peserta memutuskan satu situasi singkat tentang ${names}.` : `Students decide one short situation about ${names}.`;
  const items = w.items.map((i) => ({ ...i }));
  const poll = items.find((i) => i.type === 'interactive_poll');
  if (poll) {
    poll.concepts = [...new Set([...(poll.concepts ?? []), ...lone.map((c) => c.id)])];
    poll.description = `${poll.description}${poll.description ? ' ' : ''}${ask}`;
  } else {
    const reading = items.find((i) => i.type === 'reading_material');
    items.push({
      key: `${w.week}.5`, type: 'interactive_poll', title: id ? `Poll: ${names}` : `Poll: ${names}`, minutes: 15, points: 0, bloom: 'Apply',
      cpmk: reading?.cpmk ?? items[0]?.cpmk ?? '', mainCompetency: reading?.mainCompetency ?? items[0]?.mainCompetency ?? '', alsoCompetencies: reading?.alsoCompetencies.slice(0, 2) ?? [],
      outcomes: [id ? `Memilih keputusan yang tepat tentang ${names} dan memberi alasannya` : `Choose a sound decision about ${names} and give the reason`],
      description: `${ask} ${id ? 'Pakai kasus nyata dari sumber bila ada.' : 'Use a real case from the sources when there is one.'}`,
      sources: reading?.sources ?? [], job: 'decide', concepts: lone.map((c) => c.id), position: 'after',
      why: id ? 'Melatih konsep inti yang belum punya latihan.' : 'Practises a core concept that had no practice item.',
    });
  }
  const note = id ? `Poll dipakai untuk melatih ${names}, yang belum punya latihan.` : `A poll practises ${names}, which had no practice item.`;
  return { ...w, items: sortWeekItems(items), mixWhy: [w.mixWhy, note].filter(Boolean).join(' ').slice(0, 500) };
}

/* ------------------------- videos and the outline (QA 2026-12-07) ------------------------- */

/** Keys of the video items the outline plans now. */
export const liveVideoKeys = (weeks: Pick<Week, 'items'>[]) => new Set(weeks.flatMap((w) => w.items.filter((i) => i.type === 'video_lecture').map((i) => i.key)));
/** A video record has work in it when it has slides or a made video; an empty record can go when its item is gone. */
export const videoHasWork = (v: { slides?: unknown[]; videoUrl?: string }) => !!(v.slides?.length || v.videoUrl);
/**
 * The video records to keep after the outline is planned again: those the outline still plans, and those with work in
 * them (nothing made is deleted; they are shown as "no longer in the outline"). Before this, a new outline with fewer
 * videos left empty records that kept the video step from ever being done.
 */
export function keepVideos<T extends { itemKey: string; slides?: unknown[]; videoUrl?: string }>(videos: T[], weeks: Pick<Week, 'items'>[]): T[] {
  const live = liveVideoKeys(weeks);
  return videos.filter((v) => live.has(v.itemKey) || videoHasWork(v));
}
