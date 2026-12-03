/**
 * Quiz rules shared by the server and the editor (round 9).
 *
 * Quality rules from guide/prompts/05_1_QUIZ_REVIEW_ANSWER_REFINEMENT.md (the 8 golden pillars), as checks that run
 * without AI: the correct answer cannot be guessed from its length or position, no "all of the above", wrong answers
 * are real misconceptions with a reason, scenarios instead of rote definitions, explanations that do not name option
 * letters (platforms shuffle options), keys spread evenly. The independent AI review (re-solving every question
 * without the key) adds its findings to each question; see server/quiz.ts.
 */
import type { Check, FinalBranch, Question, QuizSettings } from './course.ts';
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

/** Move correct answers so each letter is correct about equally often (one-answer questions with 4 options). */
export function balanceKeys(qs: Question[]) {
  const mc = qs.filter((q) => q.type === 'mc' && q.options.length === 4 && q.options.filter((o) => o.correct).length === 1);
  // a deterministic, even but not obvious pattern (not A, B, C, D in order)
  const PATTERN = [2, 0, 3, 1, 1, 3, 0, 2, 3, 2, 1, 0];
  mc.forEach((q, i) => {
    const target = PATTERN[i % PATTERN.length]; const cur = q.options.findIndex((o) => o.correct);
    if (cur === target) return;
    const opts = [...q.options]; [opts[cur], opts[target]] = [opts[target], opts[cur]];
    q.options = opts.map((o, k) => ({ ...o, id: String.fromCharCode(65 + k) }));
  });
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const len = (s: string) => s.replace(/\s+/g, ' ').trim().length;
const ALL_NONE = /\b(all|none|both|neither) of (the )?(above|these|them)\b|\bsemua (jawaban |pilihan )?(di atas )?benar\b|\bsemua (jawaban |pilihan )?di atas\b|\btidak ada (jawaban |pilihan )?yang benar\b|\bA dan B\b|\bA and B\b/i;
const ABSOLUTE = /\b(always|never|only|all|none|every|completely|guaranteed|selalu|tidak pernah|hanya|pasti|mutlak|seluruhnya|sama sekali|dijamin)\b/i;
const ROTE = /\b(what is the definition|which of the following (best )?defines|what does .{1,30} stand for|stands? for\b|is called\b|kepanjangan|apa (yang dimaksud|definisi|pengertian)|pengertian dari|disebut (dengan|sebagai)? ?apa|yang disebut)\b/i;
const LETTER = /\b(option|opsi|pilihan|jawaban|answer)\s+[A-E]\b|\b[A-E]\s+(is|adalah)\s+(correct|benar|salah|wrong)\b/i;
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Checks of a quiz (fix = must change before approving; check = look at it).
 * `planned` (optional) is the difficulty mix the lecturer asked for.
 */
export function quizChecks(qs: Question[], planned?: QuizSettings): Check[] {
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
  const longestRight = choice.filter((q) => {
    const right = q.options.filter((o) => o.correct); const wrong = q.options.filter((o) => !o.correct); if (!right.length || !wrong.length) return false;
    return Math.min(...right.map((o) => len(o.text))) > Math.max(...wrong.map((o) => len(o.text))) * 1.1;
  });
  const lrBad = longestRight.length > Math.max(1, Math.floor(choice.length * 0.25)) ? longestRight : [];
  add('longest', 'The correct answer is not usually the longest', 'Students learn to pick the longest, most detailed option; the correct one should be longest no more often than chance.', lrBad, 'check', `${longestRight.length} of ${choice.length} correct answers are the longest (fine)`, () => `In ${longestRight.length} of ${choice.length} questions the correct answer is clearly the longest`);

  const absolutes = choice.filter((q) => { const wrong = q.options.filter((o) => !o.correct && ABSOLUTE.test(o.text)).length; const right = q.options.some((o) => o.correct && ABSOLUTE.test(o.text)); return wrong >= 2 && !right; });
  add('absolute', 'No giveaway words', 'Wrong options full of "always", "never", "only" are easy to rule out.', absolutes, 'check', 'None found', (n) => `${n} question(s): the wrong options use words like "always/never/only"`);

  const rote = qs.filter((q) => q.difficulty !== 'easy' && ROTE.test(q.text));
  add('rote', 'Medium and hard questions are not definitions', 'Medium and hard questions use a situation to analyse or decide, not "what is the definition of…".', rote, 'check', 'None are plain definitions', (n) => `${n} medium/hard question(s) only ask for a definition`);

  const letters = qs.filter((q) => LETTER.test(q.explanation) || q.options.some((o) => LETTER.test(o.why ?? '')));
  add('letters', 'Explanations do not name option letters', 'The platform shuffles options, so "option B" would point at the wrong one.', letters, 'check', 'None do', (n) => `${n} explanation(s) mention a letter`);

  const noWhy = qs.filter((q) => !q.explanation.trim() || (q.type !== 'tf' && q.options.filter((o) => !o.correct).some((o) => !(o.why ?? '').trim())));
  add('why', 'Every answer is explained', 'An explanation for the correct answer and, for each wrong option, the misconception that makes it tempting.', noWhy, 'check', 'All explained', (n) => `${n} question(s) miss an explanation or a reason for a wrong option`);

  const seen = new Map<string, string>(); const dupQ: Question[] = [];
  for (const q of qs) { const k = norm(q.text).split(' ').slice(0, 14).join(' '); if (k && seen.has(k)) dupQ.push(q); else seen.set(k, q.id); }
  add('dupq', 'No repeated questions', 'Two questions never ask the same thing.', dupQ, 'check', 'All different', (n) => `${n} question(s) look like another one`);

  const disagree = qs.filter((q) => q.review && !q.review.agrees);
  add('review', 'The independent check found the same answers', 'A second AI solved every question without seeing the key; where it chose differently, the key or the question may be unclear.', disagree, 'check', qs.some((q) => q.review) ? 'It agreed on every question' : 'Not checked yet', (n) => `It chose a different answer in ${n} question(s): read them`);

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
  return out;
}

/** Questions a check points at, with the reason (for the flag on each question card). */
export function flagsOf(checks: Check[] | undefined, id: string): string[] {
  return (checks ?? []).filter((c) => c.level !== 'ok' && c.itemKeys?.includes(id)).map((c) => c.name);
}

/** A question the AI wrote, made safe to show and to edit. */
export function cleanQuestion(raw: any, id: string, competencies: string[], fallbackComp: string): Question {
  const type: Question['type'] = raw?.type === 'tf' ? 'tf' : raw?.type === 'multi' ? 'multi' : 'mc';
  let options = (Array.isArray(raw?.options) ? raw.options : []).slice(0, type === 'tf' ? 2 : 5).map((o: any, k: number) => ({
    id: String.fromCharCode(65 + k), text: String(o?.text ?? o ?? '').slice(0, 400), correct: Boolean(o?.correct), ...(o?.why ? { why: String(o.why).slice(0, 400) } : {}),
  }));
  if (type === 'tf' && options.length < 2) options = [{ id: 'A', text: 'True', correct: true }, { id: 'B', text: 'False', correct: false }];
  const bloom = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'].find((b) => String(raw?.bloom ?? '').toLowerCase().startsWith(b.toLowerCase().slice(0, 5))) ?? 'Apply';
  return {
    id, type, difficulty: ['easy', 'medium', 'hard'].includes(raw?.difficulty) ? raw.difficulty : 'medium', bloom: bloom as Question['bloom'],
    competency: competencies.includes(raw?.competency) ? raw.competency : fallbackComp, text: String(raw?.text ?? '').slice(0, 1500), options,
    explanation: String(raw?.explanation ?? '').slice(0, 1200),
  };
}
/** A final part in the "auto-marked online quiz" format is a question bank, not a written task. */
export const isQuizFormat = (b: { kind: string; format?: string }) => b.kind === 'enrichment_assessment' && /quiz|auto-marked|kuis|multiple choice|pilihan ganda/i.test(b.format ?? '');
/** Checks of one final part (fix = must change before approving). */
export function finalChecks(b: FinalBranch): Check[] {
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
  if (quiz) out.push(...quizChecks(b.questions ?? [], b.quizSettings));
  return out;
}

export { words };
