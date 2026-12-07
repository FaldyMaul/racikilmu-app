/**
 * Quiz rules shared by the server and the editor (round 9).
 *
 * Quality rules from guide/prompts/05_1_QUIZ_REVIEW_ANSWER_REFINEMENT.md (the 8 golden pillars), as checks that run
 * without AI: the correct answer cannot be guessed from its length or position, no "all of the above", wrong answers
 * are real misconceptions with a reason, scenarios instead of rote definitions, explanations that do not name option
 * letters (platforms shuffle options), keys spread evenly. The independent AI review (re-solving every question
 * without the key) adds its findings to each question; see server/quiz.ts.
 */
import type { Check, CourseDoc, CourseTerm, FinalBranch, ItemType, Question, QuizSettings } from './course.ts';
import { languageChecks, parseGlossaryTerms, splitForPolish, type TextLang } from './style.ts';
import { HEDGE, REF_RE, REF_RE_CASE } from './stems.ts';
import { gradingChecks } from './marking.ts';

/** The course language and term list (shared/style.ts textStyle); without it only the quiz checks run. */
export type LanguageStyle = { lang: TextLang; terms: CourseTerm[] };
/** All the words of a question students read, one sentence per line. */
const questionText = (q: Question) => [q.text, ...q.options.map((o) => `${o.text}${o.feedback ? ` ${o.feedback}` : ''}${o.why ? ` ${o.why}` : ''}`), q.explanation].filter((x) => x?.trim()).map((x) => x.trim().replace(/([^.!?:])$/, '$1.')).join('\n\n');
/**
 * The same without the feedback and the misconception of wrong options: there "bukan X, melainkan Y" answers what the
 * student believed, which style rule 8 allows (QA 2026-12-07: "Pembaginya bukan kas keluar, melainkan burn rate").
 */
const contrastText = (q: Question) => [q.text, ...q.options.map((o) => (o.correct ? `${o.text}${o.feedback ? ` ${o.feedback}` : ''}${o.why ? ` ${o.why}` : ''}` : o.text)), q.explanation].filter((x) => x?.trim()).map((x) => x.trim().replace(/([^.!?:])$/, '$1.')).join('\n\n');
import { QUIZ_DEFAULTS } from './course.ts';

const clampInt = (x: unknown, lo: number, hi: number, d: number) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
/** Shares that add up to 100 (each 0-100). */
function shares(vals: number[]): number[] {
  const v = vals.map((x) => Math.max(0, Number(x) || 0)); const sum = v.reduce((a, b) => a + b, 0);
  if (!sum) return vals.map((_, i) => (i === 0 ? 100 : 0));
  const raw = v.map((x) => (x / sum) * 100); const out = raw.map(Math.floor); let rest = 100 - out.reduce((a, b) => a + b, 0);
  raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { out[i] += 1; rest -= 1; } });
  return out;
}
/** Settings the lecturer typed, made valid: 3-40 questions, each mix adding up to 100. */
export function cleanSettings(raw: Partial<QuizSettings> | undefined, base: QuizSettings = QUIZ_DEFAULTS): QuizSettings {
  const r = { ...base, ...(raw ?? {}) };
  const [easy, medium, hard] = shares([r.easy, r.medium, r.hard]);
  const [mc, tf, multi] = shares([r.mc, r.tf, r.multi]);
  return { count: clampInt(r.count, 3, 40, base.count), easy, medium, hard, mc, tf, multi };
}
/** Whole numbers that follow the shares and add up to n (largest remainder). */
export function split(n: number, pcts: number[]): number[] {
  const raw = pcts.map((p) => (p / 100) * n); const out = raw.map(Math.floor); let rest = n - out.reduce((a, b) => a + b, 0);
  raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { out[i] += 1; rest -= 1; } });
  return out;
}
/** How many questions of each level and type a quiz with these settings has. */
export function planCounts(st: QuizSettings) {
  const [easy, medium, hard] = split(st.count, [st.easy, st.medium, st.hard]);
  const [mc, tf, multi] = split(st.count, [st.mc, st.tf, st.multi]);
  return { easy, medium, hard, mc, tf, multi };
}

/* ======================= answer-key positions (brief 04 §3.1) ======================= */

/** A question whose correct answer has a position: one answer, four options. */
const isKeyed = (q: Question) => q.type === 'mc' && q.options.length === 4 && q.options.filter((o) => o.correct).length === 1;
const LETTERS = 'ABCD';
/** 32-bit FNV-1a hash of a text: the seed of a quiz's key sequence. */
const hashSeed = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
/** Small seeded random numbers (mulberry32): the same seed always gives the same numbers. */
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hasRun3 = (a: number[]) => a.some((x, i) => i >= 2 && a[i - 1] === x && a[i - 2] === x);

/**
 * The positions (0 = A … 3 = D) of the correct answers of `n` one-answer questions, from a seed: every letter is used
 * floor(n/4) or ceil(n/4) times, in a seeded random order, and no letter comes three times in a row. The seed is
 * made from the course, the quiz and its version, so every quiz of every week gets its own sequence.
 */
export function keySequence(n: number, seed: string): number[] {
  const r = rng(hashSeed(seed));
  const shuffle = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const extra = new Set(shuffle([0, 1, 2, 3]).slice(0, n % 4));
  const pool = [0, 1, 2, 3].flatMap((k) => Array.from({ length: Math.floor(n / 4) + (extra.has(k) ? 1 : 0) }, () => k));
  let seq = shuffle(pool);
  for (let tries = 0; tries < 400 && hasRun3(seq); tries++) seq = shuffle(pool);
  // a last resort for very short or odd cases: break a run by swapping with a later different letter
  for (let i = 2; i < seq.length && hasRun3(seq); i++) if (seq[i] === seq[i - 1] && seq[i] === seq[i - 2]) { const j = seq.findIndex((x, k) => k > i && x !== seq[i]); if (j > 0) [seq[i], seq[j]] = [seq[j], seq[i]]; }
  return seq;
}
/** The correct letters of the one-answer questions, in order: "BDACCA…". */
export const sequenceOf = (qs: Question[]) => qs.filter(isKeyed).map((q) => LETTERS[q.options.findIndex((o) => o.correct)]).join('');
/** Put a one-answer question's correct option at a position (the option that was there takes its old place). */
export function placeKey(q: Question, target: number) {
  if (!isKeyed(q)) return;
  const cur = q.options.findIndex((o) => o.correct); if (cur === target) return;
  const opts = [...q.options]; [opts[cur], opts[target]] = [opts[target], opts[cur]];
  q.options = opts.map((o, k) => ({ ...o, id: LETTERS[k] }));
}
/** The position for one more one-answer question at the end: the least used letter that does not make a run of three. */
export function bestLetter(qs: Question[]): number {
  const seq = [...sequenceOf(qs)].map((c) => LETTERS.indexOf(c));
  const count = [0, 1, 2, 3].map((k) => seq.filter((x) => x === k).length);
  const blocked = seq.length >= 2 && seq.at(-1) === seq.at(-2) ? seq.at(-1) : -1;
  return [0, 1, 2, 3].filter((k) => k !== blocked).sort((a, b) => count[a] - count[b] || a - b)[0];
}
/**
 * Move the correct answers of the one-answer questions to a seeded balanced sequence (see keySequence). `avoid` are
 * the first six letters of the course's other quizzes: a different salt is tried until this quiz does not repeat one.
 * Questions the lecturer edited stay where they are. Returns the sequence it used.
 */
export function balanceKeys(qs: Question[], seed: string, avoid: string[] = []) {
  const keyed = qs.filter(isKeyed); let seq: number[] = [];
  for (let salt = 0; salt < 60; salt++) {
    seq = keySequence(keyed.length, salt ? `${seed}#${salt}` : seed);
    const first = seq.slice(0, 6).map((k) => LETTERS[k]).join('');
    const same = avoid.some((a) => { const k = Math.min(a.length, first.length); return k >= 4 && a.slice(0, k) === first.slice(0, k); });
    if (keyed.length < 4 || !same) break;
  }
  keyed.forEach((q, i) => { if (!q.edited) placeKey(q, seq[i]); });
  return seq.map((k) => LETTERS[k]).join('');
}

/** The first six letters of each quiz of the course (for pattern_repeat), skipping quizzes without one-answer questions. */
export const otherSequences = (banks: { label: string; qs: Question[] }[]) => banks.map((b) => ({ label: b.label, seq: sequenceOf(b.qs).slice(0, 6) })).filter((b) => b.seq.length >= 4);

/* ===================== where a question's idea is taught (brief 04 §3.2) ===================== */

/** A place in the week's materials a question can send students back to. */
export interface MaterialRef { week: number; heading: string; kind: 'reading' | 'glossary'; itemKey: string }
const headingText = (s: string) => s.replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
const stem = (s: string) => headingText(s).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
/** The ## and ### headings of a week's readings and the terms of its glossaries (student text only, no notes or reference list). */
export function materialRefs(doc: CourseDoc, week: number): MaterialRef[] {
  const w = doc.outline?.weeks.find((x) => x.week === week); const cw = doc.content[week]; if (!w || !cw) return [];
  const out: MaterialRef[] = [];
  for (const it of w.items) {
    const md = cw.items[it.key]?.markdown; if (!md) continue;
    const body = splitForPolish(md).body;
    if (it.type === 'reading_material') for (const m of body.matchAll(/^#{2,3}\s+(.+?)\s*$/gm)) { const h = headingText(m[1]); if (h && !out.some((r) => r.heading === h)) out.push({ week, heading: h, kind: 'reading', itemKey: it.key }); }
    else if (it.type === 'glossary') for (const t of parseGlossaryTerms(md, week)) out.push({ week, heading: t.term, kind: 'glossary', itemKey: it.key });
  }
  return out;
}
/** The listed place a written heading means: the same words, or at least 60% of the words (an AI copies headings loosely). */
export function matchRef(raw: unknown, refs: MaterialRef[]): MaterialRef | undefined {
  // an AI may copy a label or a "[week 2]" mark along with the heading
  const a = stem(String(raw ?? '').replace(/\((?:glossary term|glossary|istilah(?: glosarium)?)\)/gi, ' ').replace(/^\s*\[(?:week|pekan)\s*\d+\]\s*/i, ''));
  if (!a) return undefined;
  const exact = refs.find((r) => stem(r.heading) === a); if (exact) return exact;
  const wa = new Set(a.split(' ')); let best: MaterialRef | undefined; let bestScore = 0;
  for (const r of refs) {
    const wb = new Set(stem(r.heading).split(' ')); const inter = [...wa].filter((x) => wb.has(x)).length;
    // the same words, or one heading written shorter than the other (two words or more all found in the longer one)
    const score = Math.max(inter / Math.max(wa.size, wb.size), Math.min(wa.size, wb.size) >= 2 && inter === Math.min(wa.size, wb.size) ? 0.8 : 0);
    if (score > bestScore) { bestScore = score; best = r; }
  }
  return bestScore >= 0.6 ? best : undefined;
}
/** The reference list as a prompt block: the writer copies one heading per question. */
export function refsPrompt(refs: MaterialRef[], withWeek: boolean) {
  if (!refs.length) return '';
  const line = (r: MaterialRef) => `- ${withWeek ? `[week ${r.week}] ` : ''}${r.heading}`;
  const reading = refs.filter((r) => r.kind === 'reading'); const terms = refs.filter((r) => r.kind === 'glossary');
  return `PLACES A QUESTION CAN POINT BACK TO ("materialRef": copy exactly one line below, without the dash${withWeek ? ' and without the week mark; "materialWeek": its week number' : ''}; choose the one where the idea of the question is explained, a reading heading first, a glossary term only when the question is about that term):\nReading headings:\n${reading.map(line).join('\n')}\n${terms.length ? `Glossary terms:\n${terms.map(line).join('\n')}\n` : ''}`;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const len = (s: string) => s.replace(/\s+/g, ' ').trim().length;
/**
 * The real lengths of a question whose options give the answer away by length, and a target band for the rewrite pass
 * (QA 2026-12-07: with only the general rule, the pass left 5 of 6 right answers the longest). Undefined when balanced.
 */
export function lengthHint(q: Pick<Question, 'type' | 'options'>): string | undefined {
  if (q.type === 'tf' || q.options.length < 3) return undefined;
  const ls = q.options.map((o) => len(o.text)); const min = Math.min(...ls); const max = Math.max(...ls);
  const right = q.options.findIndex((o) => o.correct);
  const rightLongest = right >= 0 && q.options.filter((o) => !o.correct).every((o) => len(o.text) < ls[right]);
  if (!(rightLongest || (min >= 6 && max / min > 1.4))) return undefined;
  const mean = ls.reduce((a, b) => a + b, 0) / ls.length;
  const lo = Math.max(6, Math.floor(mean / 1.17)); const hi = Math.floor(lo * 1.4);
  const wrong = ls.filter((_, i) => !q.options[i].correct);
  return `${right >= 0 ? `the right option has ${ls[right]} characters, the wrong options have ${wrong.join(', ')}` : `the options have ${ls.join(', ')} characters`}: write every option between ${lo} and ${hi} characters${rightLongest ? ', and make at least one wrong option as long as the right one or longer (add a believable detail to it, or say the right one more briefly)' : ''}`;
}
const ALL_NONE = /\b(all|none|both|neither) of (the )?(above|these|them)\b|\bsemua (jawaban |pilihan )?(di atas )?benar\b|\bsemua (jawaban |pilihan )?di atas\b|\btidak ada (jawaban |pilihan )?yang benar\b|\bA dan B\b|\bA and B\b/i;
const ABSOLUTE = /\b(always|never|only|all|none|every|completely|guaranteed|selalu|tidak pernah|hanya|pasti|mutlak|seluruhnya|sama sekali|dijamin)\b/i;
const ROTE = /\b(what is the definition|which of the following (best )?defines|what does .{1,30} stand for|stands? for\b|is called\b|kepanjangan|apa (yang dimaksud|definisi|pengertian)|pengertian dari|disebut (dengan|sebagai)? ?apa|yang disebut)\b/i;
const LETTER = /\b(option|opsi|pilihan|jawaban|answer)\s+[A-E]\b|\b[A-E]\s+(is|adalah)\s+(correct|benar|salah|wrong)\b/i;
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** What a quiz's checks may also know about the course: the other quizzes' key sequences and the places a question can point back to. */
export interface QuizContext { others?: { label: string; seq: string }[]; refs?: MaterialRef[] }

/**
 * Checks of a quiz (fix = must change before approving; check = look at it).
 * `planned` (optional) is the difficulty mix the lecturer asked for.
 */
export function quizChecks(qs: Question[], planned?: QuizSettings, style?: LanguageStyle, ctx?: QuizContext): Check[] {
  const byId = (xs: Question[]) => xs.map((q) => q.id);
  const out: Check[] = [];
  const add = (id: string, name: string, what: string, bad: Question[], level: 'fix' | 'check', good: string, badText: (n: number) => string) =>
    out.push({ id, name, what, ok: !bad.length, level: bad.length ? level : 'ok', detail: bad.length ? badText(bad.length) : good, itemKeys: byId(bad) });

  const badKey = qs.filter((q) => {
    const right = q.options.filter((o) => o.correct).length;
    if (q.type === 'tf') return q.options.length !== 2 || right !== 1;
    if (q.type === 'multi') return q.options.length < 4 || right < 2 || right === q.options.length;
    return q.options.length < 3 || right !== 1;
  });
  add('keys', 'Every question has a valid answer key', 'One correct answer of 4 (true/false: one of two; "choose all": at least two right and at least one wrong).', badKey, 'fix', 'All keys valid', (n) => `${n} question(s) need a correct answer marked`);

  const empty = qs.filter((q) => !q.text.trim() || q.options.some((o) => !o.text.trim()));
  add('empty', 'No empty questions or options', 'Every question and option has text.', empty, 'fix', 'All filled in', (n) => `${n} question(s) have an empty question or option`);

  const dupOpt = qs.filter((q) => new Set(q.options.map((o) => norm(o.text))).size < q.options.length);
  add('dup', 'No repeated options', 'Two options of one question never say the same thing.', dupOpt, 'fix', 'None repeated', (n) => `${n} question(s) repeat an option`);

  const allNone = qs.filter((q) => q.options.some((o) => ALL_NONE.test(o.text)));
  add('allnone', 'No "all of the above" or "none of the above"', 'These options give the answer away or test test-taking skill, not understanding.', allNone, 'fix', 'None used', (n) => `${n} question(s) use "all/none of the above"`);

  // the correct answer must not stand out by its length (pillar 1: ratio longest : shortest at most 1.4)
  const choice = qs.filter((q) => q.type !== 'tf' && q.options.length >= 3);
  const uneven = choice.filter((q) => { const ls = q.options.map((o) => len(o.text)); const min = Math.min(...ls); return min >= 6 && Math.max(...ls) / min > 1.4; });
  add('length', 'Options have similar length', 'In each question the longest option is at most 1.4 times the shortest, so length gives nothing away.', uneven, 'check', 'All balanced', (n) => `${n} question(s) have options of very different length`);
  // brief 04: students learn to pick the longest option; the right one may be longest in at most 40% of the one-answer questions
  const one = qs.filter(isKeyed);
  const longestRight = one.filter((q) => { const right = q.options.find((o) => o.correct)!; return q.options.filter((o) => !o.correct).every((o) => len(o.text) < len(right.text)); });
  const lrBad = one.length >= 4 && longestRight.length / one.length > 0.4 ? longestRight : [];
  add('longest', 'The right answer is not usually the longest', 'Students learn to pick the longest option. The right one should be the longest in at most 40% of the one-answer questions (chance is 25%).', lrBad, 'check', `${longestRight.length} of ${one.length} right answers are the longest (fine)`, () => `In ${longestRight.length} of ${one.length} one-answer questions the right answer is the longest option`);
  const hedged = (t: string) => HEDGE.test(t);
  const standsOut = one.filter((q) => { const right = q.options.find((o) => o.correct)!; return hedged(right.text) && q.options.filter((o) => !o.correct).every((o) => !hedged(o.text)); });
  const nuBad = one.length >= 4 && standsOut.length / one.length > 0.3 ? standsOut : [];
  add('nuance', 'The right answer does not stand out', 'When only the right option sounds careful ("tergantung", "sebaiknya mempertimbangkan", "namun"), students pick it without understanding. At least one wrong option has the same tone.', nuBad, 'check', `${standsOut.length} of ${one.length} (fine)`, () => `In ${standsOut.length} of ${one.length} questions only the right answer sounds careful and balanced`);

  const pointing = qs.filter((q) => REF_RE.test([q.text, ...q.options.map((o) => o.text)].join(' | ')) || REF_RE_CASE.test(q.text));
  add('refs', 'Questions stand alone', 'A question never says where something was taught ("berdasarkan video", "menurut bacaan", "seperti di aplikasi"), names an author or gives an item title. It tests understanding, not memory of a page.', pointing, 'fix', 'No question points at a video, reading or author', (n) => `${n} question(s) refer to a video, reading, app or author: ask the situation instead`);

  const longStem = qs.filter((q) => words(q.text) > (q.difficulty === 'easy' ? 45 : 90));
  add('stem_length', 'Questions are short', 'An easy question has at most 45 words; a scenario question at most 90 (two or three short sentences, then the question).', longStem, 'check', 'All within the limit', (n) => `${n} question(s) are longer than 45 words (easy) or 90 words (scenario)`);

  const absolutes = choice.filter((q) => { const wrong = q.options.filter((o) => !o.correct && ABSOLUTE.test(o.text)).length; const right = q.options.some((o) => o.correct && ABSOLUTE.test(o.text)); return wrong >= 2 && !right; });
  add('absolute', 'No giveaway words', 'Wrong options full of "always", "never", "only" are easy to rule out.', absolutes, 'check', 'None found', (n) => `${n} question(s): the wrong options use words like "always/never/only"`);

  const rote = qs.filter((q) => q.difficulty !== 'easy' && ROTE.test(q.text));
  add('rote', 'Medium and hard questions are not definitions', 'Medium and hard questions use a situation to analyse or decide, not "what is the definition of…".', rote, 'check', 'None are plain definitions', (n) => `${n} medium/hard question(s) only ask for a definition`);

  const letters = qs.filter((q) => LETTER.test(q.explanation) || q.options.some((o) => LETTER.test(o.why ?? '') || LETTER.test(o.feedback ?? '')));
  add('letters', 'Explanations do not name option letters', 'The platform shuffles options, so "option B" would point at the wrong one.', letters, 'check', 'None do', (n) => `${n} explanation(s) or feedback text(s) mention a letter`);

  const noWhy = qs.filter((q) => !(q.explanation ?? '').trim() || (q.type !== 'tf' && q.options.filter((o) => !o.correct).some((o) => !(o.why ?? '').trim())));
  add('why', 'Every answer is explained', 'An explanation for the correct answer and, for each wrong option, the misconception that makes it tempting.', noWhy, 'check', 'All explained', (n) => `${n} question(s) miss an explanation or a reason for a wrong option`);

  const seen = new Map<string, string>(); const dupQ: Question[] = [];
  for (const q of qs) { const k = norm(q.text).split(' ').slice(0, 14).join(' '); if (k && seen.has(k)) dupQ.push(q); else seen.set(k, q.id); }
  add('dupq', 'No repeated questions', 'Two questions never ask the same thing.', dupQ, 'check', 'All different', (n) => `${n} question(s) look like another one`);

  const disagree = qs.filter((q) => q.review && !q.review.agrees);
  add('review', 'The independent check found the same answers', 'A second AI solved every question without seeing the key; where it chose differently, the key or the question may be unclear.', disagree, 'check', qs.some((q) => q.review) ? 'It agreed on every question' : 'Not checked yet', (n) => `It chose a different answer in ${n} question(s): read them`);

  // brief 04 §3.2: what students read after answering, and where to read again
  const refList = ctx?.refs ?? [];
  const noFeedback = qs.filter((q) => q.options.some((o) => !(o.feedback ?? '').trim()) || !(q.materialRef ?? '').trim() || (refList.length > 0 && !refList.some((r) => stem(r.heading) === stem(q.materialRef ?? '') && (q.materialWeek === undefined || r.week === q.materialWeek))));
  add('feedback', 'Every option has feedback and a place to read again', 'Each option has a sentence for the student who picks it, and the question points to the heading in the materials where the idea is explained.', noFeedback, 'fix', 'All options have feedback and every question points to a real heading', (n) => `${n} question(s) miss feedback on an option, or point to a heading that does not exist`);

  // brief 04 §3.1: no run of three, and a sequence no other quiz of the course has
  const seq = sequenceOf(qs);
  const runQs = qs.filter(isKeyed).filter((_q, i, a) => { const k = (j: number) => a[j]?.options.findIndex((o) => o.correct); return (i >= 2 && k(i) === k(i - 1) && k(i) === k(i - 2)); });
  const sameAs = ctx?.others?.find((o) => { const k = Math.min(o.seq.length, seq.length, 6); return k >= 4 && o.seq.slice(0, k) === seq.slice(0, k); });
  const repeatBad = runQs.length || sameAs ? qs.filter(isKeyed) : [];
  add('pattern_repeat', 'The answer pattern changes every week', 'No letter is correct three times in a row, and no two quizzes of the course have the same first six correct letters.', repeatBad, 'fix', seq ? `Correct letters: ${seq}` : 'No one-answer questions', () => `${runQs.length ? 'The same letter is correct three times in a row. ' : ''}${sameAs ? `The first correct letters (${seq.slice(0, 6)}) are the same as in ${sameAs.label}. ` : ''}Use “Shuffle the answer positions”`);

  // keys spread over the letters (a diagnostic only: never change a correct answer for it)
  const mc = qs.filter((q) => q.type === 'mc' && q.options.filter((o) => o.correct).length === 1);
  const counts: Record<string, number> = {}; mc.forEach((q) => { const k = q.options.find((o) => o.correct)!.id; counts[k] = (counts[k] ?? 0) + 1; });
  const max = Math.max(0, ...Object.values(counts)); const spreadOk = mc.length < 4 || max <= Math.ceil(mc.length / 4) + 1;
  out.push({ id: 'spread', name: 'Correct answers are spread over A to D', what: 'No letter is correct much more often than the others.', ok: spreadOk, level: spreadOk ? 'ok' : 'check', detail: Object.entries(counts).sort().map(([k, v]) => `${k}: ${v}`).join(', ') || 'No one-answer questions' });
  const tf = qs.filter((q) => q.type === 'tf'); const tTrue = tf.filter((q) => q.options[0]?.correct).length;
  const tfOk = tf.length < 2 || (tTrue > 0 && tTrue < tf.length);
  out.push({ id: 'tf', name: 'True and false answers are mixed', what: 'Not every true/false statement has the same answer.', ok: tfOk, level: tfOk ? 'ok' : 'check', detail: tf.length ? `${tTrue} true, ${tf.length - tTrue} false` : 'No true/false questions' });

  const diff = (d: string) => qs.filter((q) => q.difficulty === d).length;
  if (planned) {
    const p = planCounts({ ...planned, count: qs.length });
    const okMix = Math.abs(diff('easy') - p.easy) <= 1 && Math.abs(diff('medium') - p.medium) <= 1 && Math.abs(diff('hard') - p.hard) <= 1;
    out.push({ id: 'mix', name: 'Easy, medium and hard as you asked', what: `You asked for ${planned.easy}% easy, ${planned.medium}% medium, ${planned.hard}% hard.`, ok: okMix, level: okMix ? 'ok' : 'check', detail: `${diff('easy')} easy, ${diff('medium')} medium, ${diff('hard')} hard (asked: ${p.easy}, ${p.medium}, ${p.hard})` });
  } else {
    const okMix = diff('hard') >= 1 && diff('easy') >= 1;
    out.push({ id: 'mix', name: 'Easy, medium and hard questions', what: 'A mix of levels.', ok: okMix, level: okMix ? 'ok' : 'check', detail: `${diff('easy')} easy, ${diff('medium')} medium, ${diff('hard')} hard` });
  }
  // brief 01: the language checks of the materials, reused for each question (stem, options, feedback, explanation)
  if (style && qs.length) out.push(...languageChecks(qs.map((q) => ({ key: q.id, type: 'interactive_quiz' as const, md: questionText(q), contrastMd: contrastText(q), label: q.id })), { ...style, short: true }));
  return out;
}

/** Questions a check points at, with the reason (for the flag on each question card). */
export function flagsOf(checks: Check[] | undefined, id: string): string[] {
  return (checks ?? []).filter((c) => c.level !== 'ok' && c.itemKeys?.includes(id)).map((c) => c.name);
}

/** A question the AI wrote, made safe to show and to edit. `refs` are the places it may point back to (a heading it invented is dropped). */
export function cleanQuestion(raw: any, id: string, competencies: string[], fallbackComp: string, refs: MaterialRef[] = []): Question {
  const type: Question['type'] = raw?.type === 'tf' ? 'tf' : raw?.type === 'multi' ? 'multi' : 'mc';
  let options = (Array.isArray(raw?.options) ? raw.options : []).slice(0, type === 'tf' ? 2 : 5).map((o: any, k: number) => ({
    id: String.fromCharCode(65 + k), text: String(o?.text ?? o ?? '').slice(0, 400), correct: Boolean(o?.correct), ...(o?.why ? { why: String(o.why).slice(0, 400) } : {}), ...(o?.feedback ? { feedback: String(o.feedback).slice(0, 400) } : {}),
  }));
  if (type === 'tf' && options.length < 2) options = [{ id: 'A', text: 'True', correct: true }, { id: 'B', text: 'False', correct: false }];
  const bloom = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'].find((b) => String(raw?.bloom ?? '').toLowerCase().startsWith(b.toLowerCase().slice(0, 5))) ?? 'Apply';
  // the heading must be one of the listed places (the week it names first, so a final quiz keeps its weeks apart)
  const wk = Number(raw?.materialWeek); const pool = Number.isFinite(wk) && refs.some((r) => r.week === wk) ? refs.filter((r) => r.week === wk) : refs;
  const ref = matchRef(raw?.materialRef, pool) ?? matchRef(raw?.materialRef, refs);
  return {
    id, type, difficulty: ['easy', 'medium', 'hard'].includes(raw?.difficulty) ? raw.difficulty : 'medium', bloom: bloom as Question['bloom'],
    competency: competencies.includes(raw?.competency) ? raw.competency : fallbackComp, text: String(raw?.text ?? '').slice(0, 1500), options,
    explanation: String(raw?.explanation ?? '').slice(0, 1200),
    ...(ref ? { materialRef: ref.heading, materialWeek: ref.week } : {}),
  };
}
/** A final part in the "auto-marked online quiz" format is a question bank, not a written task. */
export const isQuizFormat = (b: { kind: string; format?: string }) => b.kind === 'enrichment_assessment' && /quiz|auto-marked|kuis|multiple choice|pilihan ganda/i.test(b.format ?? '');
/** Checks of one final part (fix = must change before approving). */
export function finalChecks(b: FinalBranch, style?: LanguageStyle, doc?: CourseDoc): Check[] {
  const out: Check[] = [];
  const quiz = isQuizFormat(b);
  if (!quiz || b.rubric?.length) {
    const sum = (b.rubric ?? []).reduce((a, r) => a + (Number(r.weight) || 0), 0);
    const ok = (b.rubric ?? []).length > 0 && Math.abs(sum - 100) <= 1;
    out.push({ id: 'rubric', name: 'Rubric weights add up to 100%', what: 'Every criterion has a weight; together 100%.', ok, level: ok ? 'ok' : 'fix', detail: (b.rubric ?? []).length ? `${sum}%` : 'No rubric yet' });
  }
  const guideOk = !!b.guide?.trim();
  out.push({ id: 'guide', name: 'A lecturer guide is there', what: quiz ? 'How the questions map to the competencies and how to use the results.' : 'Model answers or what a strong answer shows, and common mistakes: for fair, consistent marking.', ok: guideOk, level: guideOk ? 'ok' : 'check', detail: guideOk ? 'Written' : 'Missing: create the part again or write it' });
  const leak = /kunci jawaban|answer key|model answer|jawaban ideal|ideal answer|✔|catatan (untuk )?dosen|lecturer only/i.test(b.markdown ?? '');
  out.push({ id: 'leak', name: 'The student brief holds no answers', what: 'Model answers and marking notes belong in the lecturer guide only.', ok: !leak, level: leak ? 'fix' : 'ok', detail: leak ? 'The student brief seems to contain answers or lecturer notes: move them to the lecturer guide' : 'Clean' });
  if (b.kind === 'case_study' && b.markdown) {
    const pts = [...b.markdown.matchAll(/^#{2,4}\s+(?:question|soal|pertanyaan)\b[^\n(]*\((\d+(?:[.,]\d+)?)\s*(?:points?|poin|pts?)\)/gim)].map((m) => Number(m[1].replace(',', '.')));
    if (pts.length) { const sum = pts.reduce((a, x) => a + x, 0); const ok = Math.abs(sum - b.points) < 0.01 || Math.abs(sum - 100) < 0.01; out.push({ id: 'points', name: 'Question points add up', what: `The questions add up to the part's ${b.points} points (or to 100%).`, ok, level: ok ? 'ok' : 'check', detail: `${pts.join(' + ')} = ${sum}` }); }
  }
  if (quiz) out.push(...quizChecks(b.questions ?? [], b.quizSettings, style, doc ? quizContext(doc, { finalKind: b.kind }) : undefined));
  // brief 05: answer fields, one place, the marking spec and its test, case size, time
  out.push(...gradingChecks(b, { quiz }));
  // brief 01: the student brief against the shared language checks
  if (style && b.markdown?.trim()) out.push(...languageChecks([{ key: 'brief', type: b.kind as ItemType, md: b.markdown, label: 'Student brief' }], style));
  return out;
}

export { words };

/**
 * What the checks of one quiz know about the course (brief 04): the other quizzes' first correct letters and the headings
 * its questions can point back to. `week` is a weekly quiz; `finalKind` is a final part that is an online quiz.
 */
export function quizContext(doc: CourseDoc, bank: { week?: number; finalKind?: string }): QuizContext {
  const banks: { label: string; qs: Question[] }[] = [];
  for (const [w, q] of Object.entries(doc.quizzes ?? {})) if (q.questions?.length && Number(w) !== bank.week) banks.push({ label: `week ${w}`, qs: q.questions });
  for (const b of doc.final?.branches ?? []) if (b.questions?.length && b.kind !== bank.finalKind) banks.push({ label: 'the final quiz', qs: b.questions });
  const weeks = bank.week !== undefined ? [bank.week] : (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek).map((w) => w.week);
  return { others: otherSequences(banks), refs: weeks.flatMap((w) => materialRefs(doc, w)) };
}
/** The checks of a weekly quiz (`week`) or of a final online quiz (`finalKind`), with the course around it. */
export const quizChecksFor = (doc: CourseDoc, qs: Question[], bank: { week?: number; finalKind?: string }, planned?: QuizSettings, style?: LanguageStyle) => quizChecks(qs, planned, style, quizContext(doc, bank));

/**
 * The lecturer's answer key of a quiz (brief 04 §3.2): per question the key, the explanation, each option's feedback
 * for the student and the "read again" heading, laid out so whoever enters the quiz into the LMS can paste the feedback
 * into each option's feedback field. Lecturer package only: the student copy (server/export.ts, no key) stays as it is.
 */
export function quizKeyMd(qs: Question[], title: string, lang: 'id-ID' | 'en-US') {
  const id = lang === 'id-ID';
  const T = id
    ? { how: 'Cara memakai: tempel "Umpan balik" ke kolom umpan balik pada opsi yang sama di LMS, dan "Baca lagi" ke umpan balik umum soal. Urutan opsi boleh diacak oleh platform.', key: 'Kunci', level: { easy: 'mudah', medium: 'sedang', hard: 'sulit' }, fb: 'Umpan balik', why: 'Alasan (untuk dosen)', ex: 'Penjelasan', again: 'Baca lagi', week: 'pekan', none: 'belum ada' }
    : { how: 'How to use: paste each "Feedback" into the feedback field of the same option in the LMS, and "Read again" into the general feedback of the question. The platform may shuffle the options.', key: 'Key', level: { easy: 'easy', medium: 'medium', hard: 'hard' }, fb: 'Feedback', why: 'Reason (lecturer only)', ex: 'Explanation', again: 'Read again', week: 'week', none: 'none yet' };
  const body = qs.map((q, i) => {
    const key = q.options.filter((o) => o.correct).map((o) => o.id).join(', ');
    const opts = q.options.map((o) => [`- ${o.correct ? '✔ ' : ''}**${o.id}.** ${o.text}`, `  - ${T.fb}: ${o.feedback?.trim() || T.none}`, ...(o.why ? [`  - ${T.why}: ${o.why}`] : [])].join('\n')).join('\n');
    const again = q.materialRef ? `**${T.again}:** ${q.materialRef}${q.materialWeek ? ` (${T.week} ${q.materialWeek})` : ''}` : `**${T.again}:** ${T.none}`;
    return [`## ${i + 1}. ${q.text}`, `${T.key}: **${key}** · ${T.level[q.difficulty]}`, opts, `**${T.ex}:** ${q.explanation}`, again].join('\n\n');
  }).join('\n\n');
  return `# ${title}\n\n${T.how}\n\n${body}\n`;
}
