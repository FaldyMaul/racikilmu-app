/**
 * Marking of the written final parts (pilot-feedback brief 05). Students said an AI grader matched words, not meaning
 * (F4): "miring" against "menceng", "4-6 kpi" against "4 sampai 6 kpi", a right answer marked wrong. So every
 * sub-question gets a `GradingPart` stored as data: the ideas that earn marks (with the many ways to say them), the
 * numbers (with their equivalent forms and a tolerance), part credit, what earns nothing, sample answers with scores
 * and the sentence a student sees when an idea is missing. The lecturer guide and the marking guide are rendered FROM
 * this data, so the two cannot disagree. Pure functions, no I/O: used by the server writer and by the editor.
 */
import type { Check, CourseDoc, FinalBranch, GradingConcept, GradingNumber, GradingPart, MarkingRow } from './course.ts';
import { parseAmount } from './numbers.ts';
import { pointsAtSource } from './stems.ts';

type Lang = 'id-ID' | 'en-US';
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const round1 = (x: number) => Math.round(x * 10) / 10;
const clean = (s: unknown, n = 400) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** A short stable hash (FNV-1a) of a text, as hex: tells whether the spec changed since the marking was tested. */
export const hashText = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
/** The part of the spec that decides the marks (not the sample wording of the feedback): the test is valid for exactly this. */
export const specHash = (g: GradingPart[] | undefined) => hashText(JSON.stringify((g ?? []).map((p) => [p.ref, p.points, p.concepts.map((c) => [c.id, c.meaning, c.accepted, c.points, c.required]), p.numbers ?? [], p.partialCredit, p.notCredit])));

/** Parts the AI writes a marking spec for: written work, not an examiner's pack and not an auto-marked quiz. */
export const needsGrading = (b: Pick<FinalBranch, 'kind'>, quiz: boolean) => !quiz && b.kind !== 'spoken_interview';

/* ============================ answer fields in the brief ============================ */

/** One labelled answer field of the student brief: "**Jawaban 1a** (6 poin · ≈ 80–120 kata): …". */
export interface AnswerField { ref: string; kind: 'answer' | 'file'; points?: number; words?: [number, number]; question: string; line: string }
const FIELD_RE = /^\s*\*\*(Jawaban|Answer|Berkas|File)\s+(\d+[a-z]?)\*\*\s*(?:\(([^)\n]*)\))?\s*:?\s*(.*)$/i;
export function parseFields(md: string): AnswerField[] {
  const out: AnswerField[] = []; let buf: string[] = [];
  for (const line of md.split(/\r?\n/)) {
    const m = line.match(FIELD_RE);
    if (m) {
      const meta = m[3] ?? '';
      const pts = meta.match(/(\d+(?:[.,]\d+)?)\s*(?:poin|points?|pts?)\b/i); const wr = meta.match(/(\d+)\s*[–-]\s*(\d+)\s*(?:kata|words?)/i);
      out.push({ ref: m[2].toLowerCase(), kind: /^(berkas|file)$/i.test(m[1]) ? 'file' : 'answer', ...(pts ? { points: Number(pts[1].replace(',', '.')) } : {}), ...(wr ? { words: [Number(wr[1]), Number(wr[2])] as [number, number] } : {}), question: buf.join(' ').replace(/\s+/g, ' ').trim().slice(-700), line: line.trim() });
      buf = [];
    } else if (/^#{1,6}\s/.test(line)) buf = [];
    else if (line.trim() && !/^\s*\|/.test(line)) buf.push(line.replace(/^\s*[-*>]\s+/, '').replace(/[*_`]/g, ''));
  }
  return out;
}
/** The `##` sections of a brief (a `###` heading stays inside its section). */
function sections(md: string) {
  const out: { title: string; body: string }[] = []; let cur: { title: string; lines: string[] } | null = null;
  for (const line of md.split(/\r?\n/)) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) { if (cur) out.push({ title: cur.title, body: cur.lines.join('\n') }); cur = { title: h[1], lines: [] }; } else if (cur) cur.lines.push(line);
  }
  if (cur) out.push({ title: cur.title, body: cur.lines.join('\n') });
  return out;
}
const prose = (s: string) => s.split(/\r?\n/).filter((l) => l.trim() && !/^\s*(\||#)/.test(l)).join(' ');

/* ================================ number forms ================================ */

/**
 * Problems in the accepted forms of one number: too few forms, no tolerance, or a form that reads as a different value
 * (an AI can slip a zero: "12,5 juta" for 125 000 000). Forms with words or ranges are accepted as written.
 */
export function numberProblems(n: GradingNumber): string[] {
  const out: string[] = [];
  if ((n.acceptedForms ?? []).length < 3) out.push(`“${n.label}” needs 3 or more accepted forms`);
  if (!Number.isFinite(n.tolerance) || n.tolerance < 0) out.push(`“${n.label}” needs a tolerance`);
  for (const f of n.acceptedForms ?? []) {
    if (!/\d/.test(f) || /\d\s*[–—-]\s*\d|\b(sampai|hingga|s\/d|to|until)\b/i.test(f)) continue;
    const v = parseAmount(f); const tol = Math.max(Number.isFinite(n.tolerance) ? n.tolerance : 0, Math.abs(n.value) * 1e-9);
    // a sign said in words (negatif, minus, rugi) or already written as "-" is not part of the amount: compare the size
    const [a, c] = n.value < 0 ? [Math.abs(v), Math.abs(n.value)] : [v, n.value];
    // a percentage may be written as a fraction (12% as 0,12)
    const asFraction = /%|persen|percent/i.test(n.unit ?? '') && Math.abs(a * 100 - c) <= Math.max(tol, 1e-9);
    if (Math.abs(a - c) > tol && !asFraction) out.push(`“${f}” reads as ${v}, not ${n.value}`);
  }
  return out;
}

/* ================================== the spec ================================== */

/** What is wrong with the spec of one part (empty: fine). */
export function partProblems(p: GradingPart): string[] {
  const out: string[] = [];
  if (p.concepts.length < 2) out.push('needs 2 or more ideas that earn marks');
  for (const c of p.concepts) if (c.accepted.length < 4) out.push(`${c.id} needs 4 or more accepted wordings`);
  const sum = round1(p.concepts.reduce((a, c) => a + c.points, 0));
  if (Math.abs(sum - p.points) > 0.05) out.push(`idea points add up to ${sum}, not ${p.points}`);
  for (const n of p.numbers ?? []) out.push(...numberProblems(n));
  if (!p.partialCredit.trim()) out.push('says nothing about part credit');
  if (!p.notCredit.length) out.push('does not say what earns nothing');
  const ex = p.examples; const full = ex.some((e) => e.score >= p.points - 0.01); const weak = ex.some((e) => e.score <= p.points * 0.3); const mid = ex.some((e) => e.score > p.points * 0.3 && e.score < p.points - 0.01);
  if (!(full && weak && mid)) out.push('needs a full, a partial and a weak sample answer');
  const missing = p.concepts.filter((c) => !p.feedback.some((f) => f.conceptId === c.id && f.ifMissing.trim()));
  if (missing.length) out.push(`no feedback sentence for ${missing.map((c) => c.id).join(', ')}`);
  return out;
}

/** A spec the AI wrote, made safe to store: one part per answer field, ideas with ids, points that add up. */
export function cleanGrading(raw: unknown, fields: AnswerField[], totalPoints: number): GradingPart[] {
  const arr: any[] = Array.isArray((raw as any)?.parts) ? (raw as any).parts : Array.isArray(raw) ? (raw as any[]) : [];
  const norm = (r: unknown) => String(r ?? '').toLowerCase().replace(/^(jawaban|answer|berkas|file)\s*/, '').replace(/[^0-9a-z]/g, '');
  // the points of every field when the brief states them all and they add up; otherwise an even split (halves)
  const stated = fields.every((f) => f.points !== undefined) && Math.abs(fields.reduce((a, f) => a + (f.points ?? 0), 0) - totalPoints) < 0.05;
  const even = fields.length ? Math.round((totalPoints / fields.length) * 2) / 2 : 0;
  return fields.map((f, i) => {
    const r = arr.find((x) => norm(x?.ref) === norm(f.ref)) ?? {};
    const points = stated ? (f.points as number) : i === fields.length - 1 ? round1(totalPoints - even * (fields.length - 1)) : even;
    let concepts: GradingConcept[] = (Array.isArray(r.concepts) ? r.concepts : []).slice(0, 6).map((c: any, k: number) => ({
      id: `K${k + 1}`, meaning: clean(c?.meaning, 300), accepted: [...new Set((Array.isArray(c?.accepted) ? c.accepted : []).map((a: unknown) => clean(a, 200)).filter(Boolean))].slice(0, 10) as string[],
      points: Math.max(0, Number(c?.points) || 0), required: Boolean(c?.required), ...(Number.isFinite(Number(c?.week)) && Number(c?.week) > 0 ? { week: Math.round(Number(c.week)) } : {}),
    })).filter((c: GradingConcept) => c.meaning);
    // idea points add up to the part's points (scaled; the last idea takes the rounding)
    const raw$ = concepts.reduce((a, c) => a + c.points, 0);
    concepts = concepts.map((c, k, all) => ({ ...c, points: raw$ > 0 ? (k === all.length - 1 ? 0 : round1((c.points / raw$) * points)) : round1(points / Math.max(1, all.length)) }));
    if (concepts.length) concepts[concepts.length - 1].points = round1(points - concepts.slice(0, -1).reduce((a, c) => a + c.points, 0));
    const numbers: GradingNumber[] = (Array.isArray(r.numbers) ? r.numbers : []).slice(0, 5).map((n: any) => ({
      label: clean(n?.label, 120), value: Number(n?.value), tolerance: Number(n?.tolerance), ...(clean(n?.unit, 20) ? { unit: clean(n.unit, 20) } : {}),
      acceptedForms: [...new Set((Array.isArray(n?.acceptedForms) ? n.acceptedForms : []).map((a: unknown) => clean(a, 80)).filter(Boolean))].slice(0, 10) as string[],
    })).filter((n: GradingNumber) => n.label && Number.isFinite(n.value));
    return {
      ref: f.ref, question: f.question, points, minutes: Math.max(1, Math.min(90, Math.round(Number(r.minutes)) || 8)), concepts, ...(numbers.length ? { numbers } : {}),
      partialCredit: clean(r.partialCredit, 500), notCredit: (Array.isArray(r.notCredit) ? r.notCredit : []).map((x: unknown) => clean(x, 200)).filter(Boolean).slice(0, 6),
      examples: (Array.isArray(r.examples) ? r.examples : []).slice(0, 5).map((e: any) => ({ answer: clean(e?.answer, 900), score: Math.max(0, Math.min(points, Number(e?.score) || 0)), why: clean(e?.why, 300) })).filter((e: { answer: string }) => e.answer),
      feedback: (Array.isArray(r.feedback) ? r.feedback : []).map((x: any) => ({ conceptId: String(x?.conceptId ?? '').trim(), ifMissing: clean(x?.ifMissing, 300) })).filter((x: { conceptId: string; ifMissing: string }) => concepts.some((c) => c.id === x.conceptId) && x.ifMissing),
    };
  });
}

/* ================================== rendering ================================== */

const L = {
  'id-ID': {
    guide: 'Panduan dosen', answer: 'Jawaban', points: 'poin', minutes: 'menit', ideas: 'Konsep kunci yang harus muncul', taught: 'diajarkan di pekan', ideal: 'Jawaban ideal', numbers: 'Angka', value: 'nilai', tol: 'toleransi', forms: 'Bentuk yang diterima',
    ideasMark: 'Gagasan yang diberi nilai', required: 'wajib', accepted: 'Boleh ditulis sebagai', partial: 'Nilai sebagian', none: 'Tidak diberi nilai', examples: 'Contoh jawaban dan skornya', score: 'Skor', sample: 'Jawaban', why: 'Alasan', fb: 'Umpan balik bila gagasan ini hilang', question: 'Pertanyaan',
    marking: 'Panduan penilaian', grader: 'Petunjuk untuk penilai (manusia atau AI)',
    graderText: ['Nilai berdasarkan makna, bukan kata. Terima gagasan dalam urutan apa pun dan dengan kata apa pun yang bermakna sama: sinonim, bahasa sehari-hari, istilah Inggris, imbuhan lain.', 'Terima bentuk angka yang setara ("4–6", "4 sampai 6", "empat hingga enam", "Rp12,5 juta", "12.500.000") selama nilainya dalam toleransi. Format angka yang berbeda dari kunci bukan kesalahan.', 'Daftar kata kunci tanpa penjelasan tidak diberi nilai. Menyalin teks kasus tanpa alasan tidak diberi nilai.', 'Untuk setiap bagian jawaban, beri satu skor dan satu kalimat alasan yang menyebut gagasan mana yang ada dan mana yang belum. Jangan memberi nilai di atas poin bagian itu.', 'Bila sebuah gagasan hilang, pakai kalimat umpan balik yang tersedia untuk gagasan itu.'],
    excellent: 'Yang membuat jawaban sangat baik',
  },
  'en-US': {
    guide: 'Lecturer guide', answer: 'Answer', points: 'points', minutes: 'minutes', ideas: 'Key ideas that must appear', taught: 'taught in week', ideal: 'Ideal answer', numbers: 'Numbers', value: 'value', tol: 'tolerance', forms: 'Accepted forms',
    ideasMark: 'Ideas that earn marks', required: 'required', accepted: 'May be written as', partial: 'Part credit', none: 'Earns nothing', examples: 'Sample answers and their scores', score: 'Score', sample: 'Answer', why: 'Reason', fb: 'Feedback when this idea is missing', question: 'Question',
    marking: 'Marking guide', grader: 'Instructions for the marker (a person or an AI)',
    graderText: ['Mark by meaning, not by words. Accept the ideas in any order and in any wording that means the same: synonyms, everyday words, the English term, other word endings.', 'Accept equivalent number forms ("4–6", "4 to 6", "four to six", "$12.5 million", "12,500,000") as long as the value is within the tolerance. A number format that differs from the key is not a mistake.', 'A list of key words without reasoning earns nothing. Copying the case text without a reason earns nothing.', 'For every part of the answer give one score and one sentence of reason that says which ideas are there and which are missing. Never give more than the points of that part.', 'When an idea is missing, use the feedback sentence given for that idea.'],
    excellent: 'What an excellent answer adds',
  },
} as const;
const label = (ref: string) => ref;

/** The marking guide of one part, as Markdown (also the text the test grader reads). */
export function renderPartMarking(p: GradingPart, lang: Lang, kindWord?: string) {
  const t = L[lang];
  const lines: string[] = [`### ${kindWord ?? t.answer} ${label(p.ref)}: ${p.points} ${t.points} (± ${p.minutes} ${t.minutes})`];
  if (p.question) lines.push('', `${t.question}: ${p.question}`);
  lines.push('', `**${t.ideasMark}**`, '');
  p.concepts.forEach((c) => lines.push(`${c.id}. ${c.meaning} (${c.points} ${t.points}${c.required ? `, ${t.required}` : ''})`, `   ${t.accepted}: ${c.accepted.join('; ')}`));
  if (p.numbers?.length) { lines.push('', `**${t.numbers}**`, ''); p.numbers.forEach((n) => lines.push(`- ${n.label}: ${t.value} ${n.value}${n.unit ? ` ${n.unit}` : ''}, ${t.tol} ${n.tolerance}. ${t.forms}: ${n.acceptedForms.join('; ')}`)); }
  lines.push('', `**${t.partial}**: ${p.partialCredit}`, '', `**${t.none}**`, '', ...p.notCredit.map((x) => `- ${x}`));
  if (p.examples.length) { lines.push('', `**${t.examples}**`, '', `| ${t.score} | ${t.sample} | ${t.why} |`, '|---|---|---|', ...p.examples.map((e) => `| ${e.score}/${p.points} | ${e.answer.replace(/\|/g, '/')} | ${e.why.replace(/\|/g, '/')} |`)); }
  if (p.feedback.length) { lines.push('', `**${t.fb}**`, ''); p.feedback.forEach((f) => lines.push(`- ${f.conceptId}: ${f.ifMissing}`)); }
  return lines.join('\n');
}
/** The instructions block a person or any AI grader can be given with the spec. */
export const graderInstructions = (lang: Lang) => `${L[lang].grader}\n\n${L[lang].graderText.map((x, i) => `${i + 1}. ${x}`).join('\n')}`;
/** `<part>-marking-guide.md`: for whoever marks (a person or an AI), rendered from the spec. Lecturer package only. */
export function renderMarkingGuide(b: Pick<FinalBranch, 'label' | 'grading' | 'fileHandIn'>, lang: Lang) {
  const t = L[lang]; const fileKind = lang === 'id-ID' ? 'Berkas' : 'File';
  return `# ${b.label}: ${t.marking}\n\n${graderInstructions(lang)}\n\n${(b.grading ?? []).map((p) => renderPartMarking(p, lang, b.fileHandIn ? fileKind : t.answer)).join('\n\n')}\n`;
}
/** The lecturer guide rendered from the spec (what the lecturer reads), plus the notes the lecturer or the AI wrote. */
export function renderGuide(b: Pick<FinalBranch, 'grading' | 'guideNotes'>, lang: Lang) {
  const t = L[lang];
  const body = (b.grading ?? []).map((p) => {
    const best = [...p.examples].sort((a, c) => c.score - a.score)[0];
    return [`## ${t.answer} ${label(p.ref)} (${p.points} ${t.points})`, '', `**${t.ideas}**`, '', ...p.concepts.map((c) => `- ${c.meaning} (${c.points} ${t.points}${c.required ? `, ${t.required}` : ''}${c.week ? `; ${t.taught} ${c.week}` : ''})`),
      ...(p.numbers?.length ? ['', `**${t.numbers}**`, '', ...p.numbers.map((n) => `- ${n.label}: ${n.value}${n.unit ? ` ${n.unit}` : ''} (± ${n.tolerance})`)] : []),
      ...(best ? ['', `**${t.ideal}**`, '', best.answer] : []), '', `**${t.partial}**: ${p.partialCredit}`].join('\n');
  }).join('\n\n');
  return `${body}${b.guideNotes?.trim() ? `\n\n${b.guideNotes.trim()}` : ''}\n`;
}

/* ============================== checks of a written part ============================== */

const NEGATED = /\b(tidak|tanpa|bukan|jangan|no|not|without|nothing|never)\b/i;
const FILE_WORDS = /\b(microsoft word|ms word|file word|dokumen word|di word|in word|docx?|pdf|unggah|mengunggah|diunggah|upload|uploaded|unduh)\b/i;
const FILE_KINDS: [string, RegExp][] = [['word', /\b(word|docx?)\b/i], ['pdf', /\bpdf\b/i], ['excel', /\b(excel|xlsx?|spreadsheet|lembar kerja)\b/i], ['slides', /\b(powerpoint|pptx?|slide deck|presentasi)\b/i], ['canvas', /\b(canvas|formulir)\b/i]];
const OPEN_BOOK = /\b(buka buku|open[- ]book|boleh membuka|boleh melihat|boleh menggunakan (?:materi|catatan|bahan)|boleh memakai|silakan (?:membuka|menggunakan|memakai))\b/i;

/** Minutes the instructions allow, read from the brief ("90 menit", "2 jam"). */
export function minutesAllowed(md: string): number | undefined {
  const first = sections(md)[0]?.body ?? md;
  const m = first.match(/(\d{2,3})\s*(?:menit|minutes?|mins?)\b/i); if (m) return Number(m[1]);
  const h = first.match(/(\d(?:[.,]5)?)\s*(?:jam|hours?|hrs?)\b/i); if (h) return Math.round(Number(h[1].replace(',', '.')) * 60);
  return undefined;
}
const mk = (id: string, name: string, what: string, problems: string[], level: 'fix' | 'check', ok: string): Check => ({ id, name, what, ok: !problems.length, level: problems.length ? level : 'ok', detail: problems.length ? problems.slice(0, 4).join('. ') + (problems.length > 4 ? `. And ${problems.length - 4} more` : '') : ok });

/** Checks of a written part against brief 05: answer fields, one place, marking spec and its test, case size, time, stand-alone questions. */
export function gradingChecks(b: FinalBranch, o: { quiz: boolean }): Check[] {
  if (!b.markdown || !needsGrading(b, o.quiz)) return [];
  const out: Check[] = []; const md = b.markdown; const fields = parseFields(md);

  // every sub-question has a labelled field, and the spec has one part per field
  const p1: string[] = [];
  if (!fields.length) p1.push('The brief has no labelled answer field such as “Jawaban 1a”');
  const dup = fields.filter((f, i) => fields.findIndex((x) => x.ref === f.ref) !== i).map((f) => f.ref); if (dup.length) p1.push(`Repeated field ${dup.join(', ')}`);
  const markers = [...md.matchAll(/^\s*(?:\*\*)?\(([a-d])\)/gim)].length; if (markers > fields.length) p1.push(`${markers} sub-questions but only ${fields.length} answer fields`);
  if (b.grading) {
    const lost = b.grading.filter((g) => !fields.some((f) => f.ref === g.ref)).map((g) => g.ref); if (lost.length) p1.push(`The marking has ${lost.join(', ')} but the brief has no such field`);
    const bare = fields.filter((f) => !b.grading!.some((g) => g.ref === f.ref)).map((f) => f.ref); if (bare.length) p1.push(`No marking for field ${bare.join(', ')}`);
  }
  out.push(mk('answer_fields', 'Every question has its own answer field', 'Each sub-question ends with a labelled field (“Jawaban 1a”) so the instruction sits next to where students write, and the marking has one part per field.', p1, 'fix', `${fields.length} answer field${fields.length === 1 ? '' : 's'}`));

  // one place, one file
  const p2: string[] = [];
  // a sentence that says there is nothing to upload is the rule being stated, not broken
  const asks = md.split(/(?<=[.!?\n])\s+/).filter((x) => !NEGATED.test(x)).join(' ');
  if (!b.fileHandIn) { const hit = asks.match(FILE_WORDS); if (hit) p2.push(`The brief asks for a file or another program (“${hit[0]}”) but answers are written on the web`); }
  else {
    for (const f of fields) { const kinds = FILE_KINDS.filter(([, re]) => re.test(f.line)).map(([k]) => k); if (kinds.length > 1) p2.push(`Field ${f.ref} asks for more than one file (${kinds.join(', ')})`); }
    const many = md.match(/\b(dua|tiga|empat|2|3|4|two|three|four) (file|berkas|files|dokumen)\b/i); if (many) p2.push(`The brief asks for “${many[0]}”: one file for each milestone`);
  }
  out.push(mk('one_place', 'Done in one place, one file at most', 'Answers are written on the web in labelled fields. A file hand-in only when the lecturer chose it, and then one file per milestone.', p2, 'fix', b.fileHandIn ? 'One file per milestone' : 'Answers are written on the web'));

  // the marking spec
  const p3: string[] = [];
  if (!b.grading?.length) p3.push('No marking spec yet: create the part again');
  for (const g of b.grading ?? []) for (const x of partProblems(g)) p3.push(`${g.ref}: ${x}`);
  out.push(mk('grading_spec', 'Marking is by meaning, with accepted wordings', 'Every sub-question lists the ideas that earn marks (2 or more, each with 4 or more accepted wordings), number forms with a tolerance, part credit, what earns nothing, sample answers and feedback.', p3, 'fix', `${b.grading?.length ?? 0} parts, ${(b.grading ?? []).reduce((a, g) => a + g.concepts.length, 0)} ideas`));

  // the marking was tested with answers worded in different ways
  if (b.grading?.length) {
    const p4: string[] = []; const t = b.markingTest;
    if (!t) p4.push('Not tested yet: press “Test the marking”');
    else if (t.hash !== specHash(b.grading)) p4.push('The marking changed after the last test: test it again');
    else if (t.error) p4.push(`The last test did not finish: ${t.error}`);
    else for (const r of t.rows.filter((x) => !x.ok)) p4.push(`${r.ref}: ${KIND_NAME[r.kind]} scored ${r.score} of ${r.max}`);
    out.push(mk('marking_test', 'The marking was tested', 'Six test answers per sub-question were marked with this spec: three correct in other words score 80% or more, a list of key words 30% or less, an off-topic answer 0, a partly correct one in between.', p4, 'fix', `${t?.rows.length ?? 0} test answers behaved as expected`));
  }

  // the stand-alone rule of brief 04: no question asks students to recall a video, reading or app
  const brief = md.split(/\r?\n/).filter((l) => !FIELD_RE.test(l)).join('\n');
  out.push(mk('refs', 'Questions stand alone', 'No question asks students to remember a particular video, reading or app (“seperti di video …”). Students may use their notes.', pointsAtSource(brief) ? ['The brief points at a video, reading, app or author'] : [], 'fix', 'No question points at a video, reading or app'));

  // lighter and applied: a short case, 2-3 questions, at most 2 sub-questions each, open book
  if (b.kind === 'case_study') {
    const p5: string[] = [];
    const caseSec = sections(md).find((s) => /^(kasus|studi kasus|the case|case|latar belakang)\b/i.test(s.title.trim()));
    const cw = caseSec ? words(prose(caseSec.body)) : 0;
    if (cw > 250) p5.push(`The case has ${cw} words (most 250)`);
    const tableRows = caseSec ? (caseSec.body.match(/^\s*\|(?!\s*-)/gm) ?? []).length : 0; if (tableRows > 14) p5.push(`The data table has ${tableRows} rows: keep one small table`);
    const qs = (md.match(/^#{3,4}\s+(?:pertanyaan|question|soal)\b/gim) ?? []).length; if (qs > 3) p5.push(`${qs} questions (most 3)`);
    const per = new Map<string, number>(); for (const f of fields) { const k = f.ref.replace(/[a-z]+$/, ''); per.set(k, (per.get(k) ?? 0) + 1); }
    const heavy = [...per].filter(([, n]) => n > 2).map(([k]) => k); if (heavy.length) p5.push(`Question ${heavy.join(', ')} has more than 2 sub-questions`);
    if (!OPEN_BOOK.test(md)) p5.push('The instructions do not say the work is open book');
    out.push(mk('case_size', 'The case is short and the work is light', 'A case of 250 words or fewer with one small table, 2 or 3 questions with at most 2 sub-questions each, open book.', p5, 'check', 'Short case, few questions'));
  }

  // time
  const allowed = b.timeAllowed ?? minutesAllowed(md); const need = (b.grading ?? []).reduce((a, g) => a + g.minutes, 0);
  const p6: string[] = [];
  // only work done in one sitting has a time to keep to: a capstone project runs over weeks
  if (b.grading?.length && b.kind !== 'capstone_project') { if (!allowed) p6.push('The instructions do not say how long students have'); else if (need > allowed) p6.push(`The sub-questions need about ${need} minutes but ${allowed} are allowed`); }
  if (b.kind !== 'capstone_project') out.push(mk('time_fits', 'The work fits the time', 'The minutes estimated for the sub-questions add up to no more than the time the instructions allow.', p6, 'check', allowed ? `${need} of ${allowed} minutes` : 'No time stated'));
  return out;
}

export const KIND_NAME: Record<MarkingRow['kind'], string> = { paraphrase: 'a correct answer in other words', synonyms: 'a correct answer with synonyms and another number format', order: 'a correct answer in another order', partial: 'a partly correct answer', stuffed: 'a list of key words', offtopic: 'an off-topic answer' };

/** Does a test answer's score fit what it should earn? (the bands of brief 05 §3.2) */
export function bandOk(kind: MarkingRow['kind'], score: number, max: number): boolean {
  if (kind === 'paraphrase' || kind === 'synonyms' || kind === 'order') return score >= max * 0.8 - 1e-9;
  if (kind === 'stuffed') return score <= max * 0.3 + 1e-9;
  if (kind === 'offtopic') return score <= 1e-9;
  return score > 1e-9 && score < max * 0.8 - 1e-9;   // partly correct: between nothing and the correct band
}

/* ================================ the final as a whole ================================ */

/** Checks of the chosen parts together: they add up to the final weight, and one main part (at most two). */
export function finalSetChecks(doc: Pick<CourseDoc, 'final' | 'profile'>): Check[] {
  const sel = doc.final.branches.filter((b) => b.selected); const total = round1(sel.reduce((a, b) => a + b.points, 0)); const target = doc.profile.finalPct;
  const p1: string[] = [];
  if (!sel.length) p1.push('No final part is chosen. Modules 7 to 11 each used one main part worth all the final points');
  else if (Math.abs(total - target) > 0.01) p1.push(`The chosen parts add up to ${total} points, not ${target}`);
  return [
    mk('final_points', 'The final parts add up to the final weight', `The chosen parts together are worth ${target} points.`, p1, 'fix', `${total} of ${target} points`),
    mk('final_count', 'One main final part, rarely two', 'Modules 7 to 11 each used one main part (one used two). More parts pile up work in the last week.', sel.length > 2 ? [`${sel.length} parts are chosen`] : [], 'check', `${sel.length} part${sel.length === 1 ? '' : 's'}`),
  ];
}

/**
 * The marking spec as the lecturer edited it in the screen: the same shape, cleaned again. Returns undefined when it is
 * not a usable spec. Parts keep their order and refs from the stored spec (the lecturer cannot add a field here).
 */
export function cleanGradingEdit(raw: unknown, current: GradingPart[]): GradingPart[] | undefined {
  if (!Array.isArray(raw) || !current.length) return undefined;
  const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return current.map((cur) => {
    const r: any = raw.find((x: any) => String(x?.ref ?? '') === cur.ref); if (!r) return cur;
    const points = Math.max(0, num(r.points, cur.points));
    const concepts: GradingConcept[] = (Array.isArray(r.concepts) ? r.concepts : cur.concepts).slice(0, 8).map((c: any, k: number) => ({
      id: String(c?.id ?? `K${k + 1}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 8) || `K${k + 1}`, meaning: clean(c?.meaning, 300),
      accepted: [...new Set((Array.isArray(c?.accepted) ? c.accepted : []).map((a: unknown) => clean(a, 200)).filter(Boolean))].slice(0, 12) as string[],
      points: Math.max(0, num(c?.points)), required: Boolean(c?.required), ...(num(c?.week) > 0 ? { week: Math.round(num(c.week)) } : {}),
    })).filter((c: GradingConcept) => c.meaning);
    const numbers: GradingNumber[] = (Array.isArray(r.numbers) ? r.numbers : cur.numbers ?? []).slice(0, 6).map((n: any) => ({
      label: clean(n?.label, 120), value: num(n?.value, NaN), tolerance: num(n?.tolerance, NaN), ...(clean(n?.unit, 20) ? { unit: clean(n.unit, 20) } : {}),
      acceptedForms: [...new Set((Array.isArray(n?.acceptedForms) ? n.acceptedForms : []).map((a: unknown) => clean(a, 80)).filter(Boolean))].slice(0, 12) as string[],
    })).filter((n: GradingNumber) => n.label && Number.isFinite(n.value));
    return {
      ...cur, points, minutes: Math.max(1, Math.min(120, Math.round(num(r.minutes, cur.minutes)))), concepts, ...(numbers.length ? { numbers } : { numbers: undefined }),
      partialCredit: clean(r.partialCredit ?? cur.partialCredit, 500), notCredit: (Array.isArray(r.notCredit) ? r.notCredit : cur.notCredit).map((x: unknown) => clean(x, 200)).filter(Boolean).slice(0, 8),
      examples: (Array.isArray(r.examples) ? r.examples : cur.examples).slice(0, 6).map((e: any) => ({ answer: clean(e?.answer, 900), score: Math.max(0, Math.min(points, num(e?.score))), why: clean(e?.why, 300) })).filter((e: { answer: string }) => e.answer),
      feedback: (Array.isArray(r.feedback) ? r.feedback : cur.feedback).map((x: any) => ({ conceptId: String(x?.conceptId ?? '').trim(), ifMissing: clean(x?.ifMissing, 300) })).filter((x: { conceptId: string; ifMissing: string }) => concepts.some((c) => c.id === x.conceptId) && x.ifMissing),
    };
  });
}

/* ============================ test answers built from the spec ============================ */

/** What a student who only strings key words together writes: terms from the spec, no reasoning, no numbers worked out. */
export function keywordList(p: GradingPart): string {
  // single words only (no number, no phrase that already carries a relation): a keyword grader's bait
  const terms = p.concepts.flatMap((c) => [...new Set(c.accepted.filter((a) => !/\d/.test(a)).flatMap((a) => a.split(/\s+/)).map((w) => w.replace(/[^\p{L}-]/gu, '')).filter((w) => w.length >= 5))].slice(0, 3));
  return [...new Set(terms)].join(', ');
}
/** The ideas a "partly correct" answer must contain: the first ones, while they stay at 60% of the points or less. */
export function partialIdeas(p: GradingPart) {
  const keep: GradingConcept[] = []; let sum = 0;
  for (const c of p.concepts) { if (sum + c.points <= p.points * 0.6 + 1e-9) { keep.push(c); sum += c.points; } }
  if (!keep.length && p.concepts.length) keep.push(p.concepts[p.concepts.length - 1]);   // every idea is large: the smallest-last one
  return { keep, drop: p.concepts.filter((c) => !keep.includes(c)) };
}

