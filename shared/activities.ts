/**
 * Guided activity, poll, discussion forum and interactive-app guide (pilot-feedback brief 06). Students did not know
 * what to do or what to hand in, so each item has a fixed short shape: the writer formats below, the poll as data
 * (what is shown after voting is stored apart from what students see first), and the checks `ga_parts`, `ga_length`,
 * `poll_parts`, `poll_short`, `poll_reveal`, `poll_options`, `poll_overlap`, `forum_parts`, `forum_reply`, `forum_short`,
 * `forum_varied`, `app_parts` and `app_grounded`. Pure functions, no I/O.
 */
import type { Check, ItemType, PollDoc } from './course.ts';
import { countWords, studentPart } from './style.ts';
import { COPY_RUN, proseOf, sharedPhrases } from './repeats.ts';

export type ActLang = 'id' | 'en';
const wordsOf = countWords;
const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Headings and labels in each course language (the checks read both). */
export const ACT_HEADS = {
  id: {
    purpose: 'Tujuan', graded: 'Dinilai?', workIn: 'Kerjakan di', time: 'Waktu', submitted: 'Dikumpulkan?', yes: 'Ya', no: 'Tidak',
    steps: 'Langkah', output: 'Yang Anda hasilkan', example: 'Contoh', template: 'Templat', criteria: 'Kriteria', lecturer: 'Catatan untuk dosen',
    case: 'Kasus', question: 'Pertanyaan', write: 'Tulis jawaban Anda', reply: 'Balas teman', replyBox: 'Di kolom balasan',
    before: 'Sebelum mulai', tryFirst: 'Coba dulu', notice: 'Yang perlu Anda perhatikan', code: 'Untuk coding atau spreadsheet', after: 'Pertanyaan setelah mencoba',
    reveal: 'Tampilkan setelah peserta memilih', discuss: 'Memandu diskusi', afterVote: 'Setelah pemungutan suara', best: 'Jawaban terbaik',
  },
  en: {
    purpose: 'Purpose', graded: 'Graded?', workIn: 'Work in', time: 'Time', submitted: 'Hand in?', yes: 'Yes', no: 'No',
    steps: 'Steps', output: 'What you hand in', example: 'Example', template: 'Template', criteria: 'Criteria', lecturer: 'Notes for the lecturer',
    case: 'Case', question: 'Question', write: 'Write your answer', reply: 'Reply to a classmate', replyBox: 'At the reply box',
    before: 'Before you start', tryFirst: 'Try it first', notice: 'What to notice', code: 'For code or spreadsheets', after: 'Questions after trying',
    reveal: 'Show after students vote', discuss: 'Leading the discussion', afterVote: 'After the vote', best: 'Best answer',
  },
} as const;
type HeadKey = keyof typeof ACT_HEADS.id;
const is = (title: string, key: HeadKey) => [ACT_HEADS.id[key], ACT_HEADS.en[key]].some((h) => flat(title).startsWith(flat(h)));

interface Sec { title: string; body: string }
/** The "##" sections of the student part, and of the whole text (with the lecturer's notes). */
function sections(md: string, studentOnly = true): Sec[] {
  const out: Sec[] = []; let cur: { title: string; lines: string[] } | null = null;
  for (const line of (studentOnly ? studentPart(md) : md).split(/\r?\n/)) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (m) { if (cur) out.push({ title: cur.title, body: cur.lines.join('\n').trim() }); cur = { title: m[1], lines: [] }; } else if (cur) cur.lines.push(line);
  }
  if (cur) out.push({ title: cur.title, body: cur.lines.join('\n').trim() });
  return out;
}
const labelRe = (key: HeadKey) => new RegExp(`\\*\\*(${ACT_HEADS.id[key]}|${ACT_HEADS.en[key]})[:?]*\\s*\\*\\*|\\*\\*(${ACT_HEADS.id[key]}|${ACT_HEADS.en[key]})[:?]*\\*\\*`.replace(/\?/g, '\\?'), 'i');

/** Whether two texts share a run of `n` words (a repeated case or example). */
export function sharedRun(a: string, b: string, n = 6): boolean {
  const ta = flat(a).split(' '); const tb = flat(b);
  for (let i = 0; i + n <= ta.length; i++) if (tb.includes(ta.slice(i, i + n).join(' '))) return true;
  return false;
}
const contentWords = (s: string) => new Set(flat(s).split(' ').filter((w) => w.length >= 4));
const jaccard = (a: Set<string>, b: Set<string>) => { const i = [...a].filter((x) => b.has(x)).length; return a.size + b.size - i ? i / (a.size + b.size - i) : 0; };

/* ============================= writer formats ============================= */

/** The guided activity format for the writer (brief 06 §3.1): at most 450 student words plus the template. */
export const gaFormat = (lang: ActLang) => { const h = ACT_HEADS[lang]; return `A guided activity of at most 450 words for students (the lecturer's notes are extra). Use exactly this structure:
- "# " title
- A line: **${h.purpose}:** one sentence on what students can do afterwards.
- A line: **${h.graded}** ${h.yes} or ${h.no} · **${h.workIn}:** where students work (this page, or the attached sheet or file) · **${h.time}:** about N minutes.
- "## ${h.steps}": 3 to 7 numbered steps, one action each, at most 25 words, the minutes in brackets at the end.
- "## ${h.output}": the form of the output in one sentence, then **${h.example}:** a short filled-in example on a different case than the student's own.
- "## ${h.template}": the fill-in template: headings or a table with empty cells, each with a one-line prompt. If the activity has a calculation, give the formula the same way as a reading does.
- "## ${h.criteria}": 3 or 4 bullets in student words, "A good result: …".
- "## ${h.lecturer}": the feedback checklist and common mistakes (lecturer only).
No definitions of terms (the reading and the glossary have them). Do not repeat what the week's interactive app already practises.`; };

/** The discussion forum format (brief 06 §3.3): think first, then reply. */
export const forumFormat = (lang: ActLang) => { const h = ACT_HEADS[lang]; return `A discussion prompt. Use exactly this structure:
- "# " title
- "## ${h.case}": at most 120 words (a real case from the sources with its source named, or a short everyday story told plainly, not opened with "Bayangkan …"); data in one small table if needed. Never a fact about the student's own organisation that they would not want to share.
- "## ${h.question}": ONE main question, designed so answers differ: each student uses their own business idea, or picks one of 3 roles or options.
- "## ${h.write}": 80 to 150 words; the structure (position, reason, evidence from the material); then **${h.example}:** a 2 to 3 sentence example answer on another case.
- "## ${h.reply}": the student must reply to at least 1 classmate, 40 to 80 words: agree or disagree with one reason, or ask one question; give 3 sentence starters.
- "## ${h.criteria}": 3 bullets.
- "## ${h.lecturer}": how posts are assessed and what to look for (lecturer only).
The case and the question must not repeat the week's poll or the reading's example.`; };

/** The interactive-app guide format (brief 06 §3.4). The app is a fixed input: the guide only describes what it really does. */
export const appFormat = (lang: ActLang) => { const h = ACT_HEADS[lang]; return `A guide to the existing interactive app. Never ask for, promise or describe a change to the app, and name a button or screen only if the app's own files below show it, written exactly as there, in quotes. Where the files do not show something you need (a result, a button), write [diisi dosen: what is missing] instead of guessing. Use exactly this structure:
- "# " the app's name
- A line: **${h.purpose}:** one sentence · **${h.workIn}:** the app on this page, or the file to download · **${h.submitted}** ${h.yes} or ${h.no} · **${h.time}:** about N minutes.
- "## ${h.before}": how to open it; use a laptop; if the screen looks cut off, zoom the browser out with Ctrl and the minus key; how to come back to this week's page when done.
- "## ${h.tryFirst}": only if the app allows a restart or an unscored run: how to use it as a first try.
- "## ${h.steps}": 4 to 6 numbered steps using the app's own button and screen names.
- "## ${h.notice}": 2 or 3 things to notice.
- "## ${h.code}": only if the app has code or a sheet: students do not need to understand all the code; which cells or lines to change; the expected result and how to read it.
- "## ${h.after}": 3 questions that link the app to the week's core concepts.`; };

/** The poll as JSON (brief 06 §3.2): the markdown is rendered from it, so what is shown after voting stays apart. */
export const pollFormat = (lang: ActLang, o: { position?: 'before' | 'after'; check?: boolean; followsForum?: boolean }) => `Return ONLY JSON for ONE poll, in ${lang === 'id' ? 'Bahasa Indonesia' : 'English'}:
{"kind": "${o.check ? 'check' : 'opinion'}",
 "scenario": "at most 80 words; a real case from the sources with its source named, or a short everyday story told plainly (not opened with \\"Bayangkan …\\"); never a question about the student's own organisation",
 "question": "one line, at most 30 words, separate from the scenario",
 "options": [{"text": "at most 15 words", "reveal": "2 or 3 sentences shown after voting: what this choice means, its strength and its risk", "best": false}],
 "reasonPrompt": "a short instruction: choose one and write a short reason (1 or 2 sentences)",
 "afterVote": "at most 80 words: what the spread of answers usually shows and the key idea",
 "lecturerNotes": "how to run the discussion in class (lecturer only)"}
3 or 4 options. ${o.check ? 'One option is best ("best": true); each reveal explains why that option is or is not best, using a real misconception.' : 'There is no single right answer: the options cover the realistic range and must not say the same thing; no option is marked best.'}
${o.position === 'before' ? 'This poll is a warm-up before the reading: ask what students think now, not what the reading teaches.' : 'This poll comes after the videos: students apply what they learned.'}${o.followsForum ? '\nThe forum builds on this poll ("you chose A; defend it"): do not tell the same case twice.' : ''}`;

/* ================================== poll ================================== */

const optLabel = (i: number) => String.fromCharCode(65 + i);

/** Normalise the writer's poll JSON; null when it cannot be a poll (fewer than 3 options with text). */
export function cleanPoll(raw: unknown): PollDoc | null {
  const r = raw as Record<string, any> | null; if (!r || typeof r !== 'object') return null;
  const options = (Array.isArray(r.options) ? r.options : []).slice(0, 4).map((o: any) => ({ text: String(o?.text ?? '').trim().slice(0, 140), reveal: String(o?.reveal ?? '').trim().slice(0, 600), ...(o?.best === true ? { best: true } : {}) })).filter((o: { text: string }) => o.text);
  const scenario = String(r.scenario ?? '').trim(); const question = String(r.question ?? '').trim();
  if (options.length < 3 || !scenario || !question) return null;
  const kind = r.kind === 'check' ? 'check' : 'opinion';
  if (kind === 'opinion') for (const o of options) delete (o as { best?: boolean }).best;
  return { kind, scenario, question, options, reasonPrompt: String(r.reasonPrompt ?? '').trim().slice(0, 200), afterVote: String(r.afterVote ?? '').trim().slice(0, 700), lecturerNotes: String(r.lecturerNotes ?? '').trim().slice(0, 1200) };
}

/** The poll as Markdown: students see the scenario, the question, the options and the reason prompt; the reveal texts are in the lecturer's part. */
export function pollMarkdown(p: PollDoc, title: string, lang: ActLang): string {
  const h = ACT_HEADS[lang];
  // a part the model left out is left out of the page (never the word "undefined"); the `ending` and poll checks still flag it
  const t = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
  const block = (...parts: string[]) => parts.filter(Boolean).join('\n\n');
  const reveals = (p.options ?? []).map((o, i) => (t(o.reveal) ? `**${optLabel(i)}.** ${o.best ? `${h.best}. ` : ''}${t(o.reveal)}` : '')).filter(Boolean).join('\n\n');
  return `${block(
    `# ${title}`,
    t(p.scenario),
    t(p.question) ? `**${h.question}:** ${t(p.question)}` : '',
    (p.options ?? []).map((o, i) => `- ${optLabel(i)}. ${t(o.text)}`).join('\n'),
    t(p.reasonPrompt),
    `## ${h.lecturer}`,
    `### ${h.reveal}`,
    reveals,
    t(p.afterVote) ? `**${h.afterVote}:** ${t(p.afterVote)}` : '',
    t(p.lecturerNotes) ? block(`### ${h.discuss}`, t(p.lecturerNotes)) : '',
  )}
`;
}

export interface ParsedPoll { scenario: string; question: string; options: { label: string; text: string }[]; reasonPrompt: string; reveals: { label: string; text: string; best: boolean }[]; afterVote: string }
/** A poll read back from its Markdown (the lecturer may have edited it). */
export function parsePoll(md: string): ParsedPoll {
  const stud = studentPart(md).replace(/^#\s.*$/m, '').trim();
  const paras = stud.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  const qIdx = paras.findIndex((x) => /^\*\*(Pertanyaan|Question):?\*\*/i.test(x));
  const question = qIdx >= 0 ? paras[qIdx].replace(/^\*\*[^*]+\*\*:?\s*/, '') : '';
  const optIdx = paras.findIndex((x, i) => i > qIdx && /^-\s+[A-D]\.\s/.test(x));
  const options = optIdx >= 0 ? paras[optIdx].split('\n').map((l) => l.match(/^-\s+([A-D])\.\s+(.+)$/)).filter((m): m is RegExpMatchArray => !!m).map((m) => ({ label: m[1], text: m[2].trim() })) : [];
  const lec = md.slice(studentPart(md).length);
  const best = new RegExp(`^(${ACT_HEADS.id.best}|${ACT_HEADS.en.best})\\.\\s*`, 'i');
  const reveals = [...lec.matchAll(/^\*\*([A-D])\.\*\*[ \t]*(.+)$/gm)].map((m) => ({ label: m[1], text: m[2].replace(best, '').trim(), best: best.test(m[2]) }));
  const av = lec.match(/^\*\*(?:Setelah pemungutan suara|After the vote):\*\*[ \t]*(.+)$/im);
  return {
    scenario: qIdx > 0 ? paras.slice(0, qIdx).join('\n\n') : '', question, options,
    reasonPrompt: optIdx >= 0 && paras[optIdx + 1] ? paras[optIdx + 1] : '', reveals, afterVote: av?.[1]?.trim() ?? '',
  };
}

export interface Problem { id: string; level: 'check' | 'fix'; note: string }
/** The poll checks: scenario 80 words and question 30 words at most, 3-4 options with reveals, options that differ. */
export function pollProblems(md: string): Problem[] {
  const p = parsePoll(md); const out: Problem[] = [];
  const miss = [!p.scenario && 'scenario', !p.question && 'question', (p.options.length < 3 || p.options.length > 4) && `3 or 4 options (has ${p.options.length})`, !p.reasonPrompt && 'reason prompt'].filter(Boolean);
  if (miss.length) out.push({ id: 'poll_parts', level: 'fix', note: `Missing: ${miss.join(', ')}` });
  const noReveal = p.options.filter((o) => !((p.reveals.find((r) => r.label === o.label)?.text ?? '').split(/\s+/).filter(Boolean).length >= 6));
  if (noReveal.length) out.push({ id: 'poll_reveal', level: 'fix', note: `No explanation to show after voting for option${noReveal.length > 1 ? 's' : ''} ${noReveal.map((o) => o.label).join(', ')}` });
  if (wordsOf(p.scenario) > 80 || wordsOf(p.question) > 30) out.push({ id: 'poll_short', level: 'check', note: `Scenario ${wordsOf(p.scenario)} words (at most 80), question ${wordsOf(p.question)} words (at most 30)` });
  const sets = p.options.map((o) => contentWords(o.text)); const alike: string[] = [];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) if (jaccard(sets[i], sets[j]) >= 0.6) alike.push(`${p.options[i].label} and ${p.options[j].label}`);
  if (alike.length) out.push({ id: 'poll_options', level: 'check', note: `Options ${alike.join('; ')} say almost the same thing` });
  return out;
}

/* ============================ guided activity ============================ */

/** Parts of a guided activity in order, its length and its steps. */
export function gaProblems(md: string): { parts: string[]; words: number; steps: number } {
  const secs = sections(md); const parts: string[] = [];
  if (!labelRe('purpose').test(studentPart(md))) parts.push('Missing “Tujuan”');
  const order: [HeadKey, string][] = [['steps', 'Langkah'], ['output', 'Yang Anda hasilkan'], ['template', 'Templat'], ['criteria', 'Kriteria']];
  let last = -1;
  for (const [k, name] of order) {
    const i = secs.findIndex((s) => is(s.title, k));
    if (i < 0) parts.push(`Missing “${name}”`); else if (i < last) parts.push(`“${name}” is out of order`); else last = i;
  }
  const out = secs.find((s) => is(s.title, 'output'));
  if (out && !labelRe('example').test(out.body)) parts.push('“Yang Anda hasilkan” has no Contoh');
  const steps = (secs.find((s) => is(s.title, 'steps'))?.body.match(/^\s*\d+[.)]\s+\S/gm) ?? []).length;
  return { parts, words: wordsOf(studentPart(md)), steps };
}

/* ================================== forum ================================== */

const PERSONAL = /\b(usaha Anda|bisnis Anda|ide (usaha|bisnis)|pilih|pilihan|peran|posisi|salah satu|sudut pandang|your (own )?(business|idea)|choose|pick|role|position|which of|one of)\b/i;
/** The six parts of a forum, its reply task, the length of the case and whether the question asks for something personal. */
export function forumProblems(md: string): Problem[] {
  const secs = sections(md, false); const out: Problem[] = [];
  const order: [HeadKey, string][] = [['case', 'Kasus'], ['question', 'Pertanyaan'], ['write', 'Tulis jawaban Anda'], ['reply', 'Balas teman'], ['criteria', 'Kriteria'], ['lecturer', 'Catatan untuk dosen']];
  const missing: string[] = []; let last = -1;
  for (const [k, name] of order) { const i = secs.findIndex((s) => is(s.title, k)); if (i < 0) missing.push(`“${name}” is missing`); else if (i < last) missing.push(`“${name}” is out of order`); else last = i; }
  if (missing.length) out.push({ id: 'forum_parts', level: 'fix', note: missing.join(', ') });
  const get = (k: HeadKey) => secs.find((s) => is(s.title, k))?.body ?? '';
  const reply = get('reply');
  if (!(/\b(\d+|satu|dua|tiga|one|two|three|sedikitnya|at least)\b/i.test(reply) && /\b(balas|reply|respond|tanggapi)/i.test(reply))) out.push({ id: 'forum_reply', level: 'fix', note: 'There is no reply task with a number (reply to at least 1 classmate)' });
  const kw = wordsOf(get('case'));
  if (kw > 120) out.push({ id: 'forum_short', level: 'check', note: `The case has ${kw} words (at most 120)` });
  if (get('question') && !PERSONAL.test(get('question'))) out.push({ id: 'forum_varied', level: 'check', note: 'The question does not ask for something personal or a choice, so many answers will be alike' });
  return out;
}
/** The reply instruction printed again next to the reply box: the "Balas teman" text, short. */
export function replyPromptOf(md: string): string {
  const body = sections(md, false).find((s) => is(s.title, 'reply'))?.body ?? '';
  const sents = body.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/);
  const first = sents.slice(0, 2).join(' ').trim();
  return first.slice(0, 300);
}
/** Adds the "at the reply box" part before the lecturer's notes (or at the end), once. */
export function withReplyBox(md: string, lang: ActLang): string {
  const h = ACT_HEADS[lang]; const prompt = replyPromptOf(md);
  if (!prompt || sections(md, false).some((s) => is(s.title, 'replyBox'))) return md;
  const block = `## ${h.replyBox}\n\n${prompt}\n\n`;
  const i = md.search(new RegExp(`^##\\s*(${ACT_HEADS.id.lecturer}|${ACT_HEADS.en.lecturer})`, 'im'));
  return i >= 0 ? `${md.slice(0, i)}${block}${md.slice(i)}` : `${md.trimEnd()}\n\n${block.trimEnd()}\n`;
}

/* ================================ app guide ================================ */

/** What the guide to an interactive app must have: its parts, where to work, whether to hand in, the zoom tip and the way back. */
export function appProblems(md: string): string[] {
  const secs = sections(md); const t = studentPart(md); const out: string[] = [];
  if (!labelRe('purpose').test(t)) out.push('Missing “Tujuan”');
  if (!/\*\*(Kerjakan di|Work in)/i.test(t)) out.push('Missing “Kerjakan di”');
  if (!/\*\*(Dikumpulkan|Hand in)/i.test(t)) out.push('Missing “Dikumpulkan?”');
  const before = secs.find((s) => is(s.title, 'before'));
  if (!before) out.push('Missing “Sebelum mulai”');
  else {
    if (!/zoom|ctrl|perkecil/i.test(before.body)) out.push('“Sebelum mulai” has no zoom tip');
    if (!/kembali|back to|this week'?s page|halaman minggu/i.test(before.body)) out.push('“Sebelum mulai” does not say how to come back to the week');
  }
  if (!secs.some((s) => is(s.title, 'steps'))) out.push('Missing “Langkah”');
  return out;
}
/** Quoted button or screen names in the guide that the app's own files do not contain, and teacher placeholders left in. */
export function appGrounded(md: string, appText: string): { unknown: string[]; placeholders: number; quoted: number } {
  const body = sections(md).filter((s) => is(s.title, 'steps') || is(s.title, 'tryFirst') || is(s.title, 'code') || is(s.title, 'notice')).map((s) => s.body).join('\n');
  const quoted = [...new Set([...body.matchAll(/“([^”\n]{2,60})”|"([^"\n]{2,60})"/g)].map((m) => (m[1] ?? m[2]).trim()))];
  const app = flat(appText);
  return { unknown: quoted.filter((q) => !app.includes(flat(q))), placeholders: (md.match(/\[diisi dosen:[^\]]*\]/gi) ?? []).length, quoted: quoted.length };
}

/* ============================ fitting after writing ============================ */

/** How far a written activity, poll, forum or app guide is from its shape: what to change, and a score (0 = within it). */
export interface Fit { problems: string[]; score: number; repeats?: string; /** sentences copied from the reading (8 words or more in a row) */ copies?: string[] }

/**
 * Shared phrases that retell another text's case: 6 or more words in a row that carry a detail of it (a number), or
 * that run 10 words. A shared stock phrase ("the income statement shows a profit of") is not the same case.
 */
export const caseRepeats = (a: string, b: string): string[] => sharedPhrases(a, b).filter((p) => /\d/.test(p) || p.split(' ').length >= 10);

/**
 * Brief 06 after writing (QA 2026-12-07: a guided activity of 476 words and 8 steps; a poll that told the reading's
 * case again). The same limits as the checks: a missing part weighs most, then each word or step over the limit.
 */
export function activityFit(type: ItemType, md: string, o: { lang: ActLang; reading?: string }): Fit {
  const problems: string[] = []; let score = 0;
  if (type === 'guided_activity') {
    const r = gaProblems(md);
    for (const p of r.parts) { problems.push(p); score += 100; }
    if (r.words > 450) { problems.push(`${r.words} words for students (at most 450)`); score += r.words - 450; }
    if (r.steps > 7) { problems.push(`${r.steps} steps (at most 7)`); score += 25 * (r.steps - 7); }
  } else if (type === 'discussion_forum') {
    for (const p of forumProblems(md)) {
      problems.push(p.note);
      score += p.id === 'forum_short' ? Math.max(1, Number(p.note.match(/(\d+) words/)?.[1] ?? 121) - 120) : p.level === 'fix' ? 100 : 30;
    }
  } else if (type === 'embedded_interactive_app') {
    for (const p of appProblems(md)) { problems.push(p); score += 100; }
  } else if (type === 'interactive_poll') {
    for (const p of pollProblems(md)) { problems.push(p.note); score += p.level === 'fix' ? 100 : 30; }
    const sc = parsePoll(md).scenario;
    const same = sc && o.reading ? caseRepeats(sc, o.reading) : [];
    if (same.length) { problems.push('the scenario repeats the reading’s example'); score += 50; return { problems, score, repeats: same.slice(0, 3).join('" / "') }; }
  }
  // 8 December 2026: an app guide gave the reading's definition of a term again, word for word ("repeated text" score)
  const copies = o.reading ? sharedPhrases(proseOf(md), o.reading, COPY_RUN) : [];
  if (copies.length) { problems.push(`${copies.length} sentence${copies.length > 1 ? 's' : ''} copied from the reading`); score += 20 * copies.length; return { problems, score, copies }; }
  return { problems, score };
}

/** What the writer is asked when an item is outside its shape (one more pass; the version closer to the shape stays). */
export function fitAsk(type: ItemType, f: Fit): string {
  const what = `This version is outside its shape: ${f.problems.join('; ')}.`;
  const copies = f.copies?.length ? ` These words are copied from the reading: "${f.copies.slice(0, 3).join('" / "')}". Students have read it: do not explain its terms again; use the terms, and say anything you must repeat in new words (a name of a law, standard or organisation may stay).` : '';
  const shapeToo = (f.problems.length > (f.copies?.length ? 1 : 0));
  if (type === 'guided_activity') return shapeToo
    ? `${what} Write it again within the limits: at most 6 steps (merge steps that belong together, one action each), at most 400 words before the lecturer's notes (those notes do not count), and every part in order.${copies} Keep the template, the formulas and the example.`
    : `${what}${copies} Keep the steps, the template, the formulas and the example.`;
  if (type === 'interactive_poll' && f.repeats) return `${what} It uses the same words as the reading: "${f.repeats}". Use another case than the reading's example: another kind of business, other people and other numbers, so students apply the idea to something new.${f.problems.length > 1 ? ' Fix the other points too.' : ''}`;
  if (type === 'discussion_forum' && shapeToo) return `${what} Write it again with every part in order, a case of at most 100 words, and a reply task that asks for at least 1 reply.${copies}`;
  return `${what} Write it again with every part of the format, and keep what already works.${copies}`;
}

/* ================================== checks ================================== */

export interface ActItem { key: string; type: ItemType; md: string; label: string }
export interface ActCtx { lang: ActLang; /** texts a poll must not repeat: the reading's example, the forum's case */ others: { label: string; text: string }[]; /** the admitted app's own text, by item key */ apps: Record<string, string> }

const row = (id: string, name: string, what: string, level: 'check' | 'fix', bad: { key: string; note: string }[], ok: string): Check => ({
  id, name, what, ok: !bad.length, level: bad.length ? level : 'ok',
  detail: bad.length ? bad.slice(0, 4).map((b) => b.note).join('. ') + (bad.length > 4 ? `. And ${bad.length - 4} more` : '') : ok, itemKeys: bad.map((b) => b.key),
});

/** All checks of brief 06 for the written items of a week (a row only when the week has that kind of item). */
export function activityChecks(items: ActItem[], ctx: ActCtx): Check[] {
  const of = (t: ItemType) => items.filter((i) => i.type === t);
  const at = (i: ActItem, note: string) => ({ key: i.key, note: `${i.label}: ${note}` });
  const out: Check[] = [];
  const ga = of('guided_activity').map((i) => ({ i, r: gaProblems(i.md) }));
  if (ga.length) {
    out.push(row('ga_parts', 'Activity has its four parts', 'Purpose, steps, what to hand in with an example, a template and criteria, in this order.', 'fix', ga.filter((x) => x.r.parts.length).map((x) => at(x.i, x.r.parts.join(', '))), 'All parts are there'));
    out.push(row('ga_length', 'Activity is short', 'At most 450 words for students and at most 7 steps.', 'check', ga.filter((x) => x.r.words > 450 || x.r.steps > 7).map((x) => at(x.i, `${x.r.words} words, ${x.r.steps} steps`)), 'Short enough'));
  }
  const polls = of('interactive_poll').map((i) => ({ i, p: pollProblems(i.md) }));
  if (polls.length) {
    const by = (id: string) => polls.flatMap((x) => x.p.filter((q) => q.id === id).map((q) => at(x.i, q.note)));
    out.push(row('poll_parts', 'Poll has its parts', 'A scenario, a question, 3 or 4 options and a reason prompt.', 'fix', by('poll_parts'), 'All parts are there'));
    out.push(row('poll_reveal', 'Every option has its explanation', 'The text shown after voting exists for each option.', 'fix', by('poll_reveal'), 'Every option explained'));
    out.push(row('poll_short', 'Poll is short', 'Scenario at most 80 words, question at most 30.', 'check', by('poll_short'), 'Short enough'));
    out.push(row('poll_options', 'Poll options differ', 'No two options say almost the same thing.', 'check', by('poll_options'), 'The options differ'));
    const rep = polls.flatMap((x) => { const sc = parsePoll(x.i.md).scenario; const hit = ctx.others.find((o) => sc && caseRepeats(sc, o.text).length); return hit ? [at(x.i, `repeats text of ${hit.label}`)] : []; });
    out.push(row('poll_overlap', 'Poll tells a different case', 'The poll’s scenario is not the forum’s case or the reading’s example (6 words in a row with one of its numbers, or 10 words in a row).', 'check', rep, 'A different case'));
  }
  const forums = of('discussion_forum').map((i) => ({ i, p: forumProblems(i.md) }));
  if (forums.length) {
    const by = (id: string) => forums.flatMap((x) => x.p.filter((q) => q.id === id).map((q) => at(x.i, q.note)));
    out.push(row('forum_parts', 'Forum has its parts', 'Case, question, how to answer, how to reply, criteria and the lecturer’s notes.', 'fix', by('forum_parts'), 'All parts are there'));
    out.push(row('forum_reply', 'Forum asks for a reply', 'Students reply to at least one classmate, with its own instruction.', 'fix', by('forum_reply'), 'A reply task is there'));
    out.push(row('forum_short', 'Forum case is short', 'At most 120 words.', 'check', by('forum_short'), 'Short enough'));
    out.push(row('forum_varied', 'Forum answers will differ', 'The question asks for something personal or a choice among options.', 'check', by('forum_varied'), 'The question invites different answers'));
  }
  const apps = of('embedded_interactive_app').map((i) => ({ i, p: appProblems(i.md), g: appGrounded(i.md, ctx.apps[i.key] ?? ''), text: ctx.apps[i.key] }));
  if (apps.length) {
    out.push(row('app_parts', 'App guide has its parts', 'Purpose, where to work, whether to hand in, how to start (with the zoom tip and the way back) and the steps.', 'fix', apps.filter((x) => x.p.length).map((x) => at(x.i, x.p.join(', '))), 'All parts are there'));
    out.push(row('app_grounded', 'Names come from the app', 'Every button or screen name in quotes is in the app’s own files, and nothing is left for the lecturer to fill in.', 'check',
      apps.flatMap((x) => [
        ...(x.g.unknown.length ? [at(x.i, x.text ? `not in the app’s files: ${x.g.unknown.slice(0, 4).map((u) => `“${u}”`).join(', ')}` : `the app’s files could not be read, so ${x.g.quoted} quoted name${x.g.quoted === 1 ? '' : 's'} cannot be checked`)] : []),
        ...(x.g.placeholders ? [at(x.i, `${x.g.placeholders} “[diisi dosen: …]” left for you to fill in`)] : []),
      ]), 'Every name is in the app'));
  }
  return out;
}

/* ============ keeping the stored data in step with the lecturer's edits ============ */

/** The poll data read back from its Markdown, keeping what the Markdown does not show (kind) from the earlier data. */
export function pollDocFromMarkdown(md: string, prev?: PollDoc): PollDoc | undefined {
  const p = parsePoll(md);
  if (p.options.length < 2 || !p.question) return undefined;
  const notes = md.match(new RegExp(`^###\s*(?:${ACT_HEADS.id.discuss}|${ACT_HEADS.en.discuss})\s*\n+([\s\S]*)$`, 'im'))?.[1]?.trim() ?? prev?.lecturerNotes ?? '';
  return {
    kind: prev?.kind ?? 'opinion', scenario: p.scenario, question: p.question,
    options: p.options.map((o) => { const r = p.reveals.find((x) => x.label === o.label); return { text: o.text, reveal: r?.text ?? '', ...(r?.best ? { best: true } : {}) }; }),
    reasonPrompt: p.reasonPrompt, afterVote: p.afterVote, lecturerNotes: notes,
  };
}
/** The text of the "at the reply box" part (what the forum's reply box should show), or the reply task when the part is not there. */
export function currentReplyPrompt(md: string): string {
  return sections(md, false).find((s) => is(s.title, 'replyBox'))?.body.trim() || replyPromptOf(md);
}
