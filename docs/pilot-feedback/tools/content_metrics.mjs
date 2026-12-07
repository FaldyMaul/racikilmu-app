// Read-only metrics of a course document against the pilot feedback (briefs 01-08).
// Usage: node docs/pilot-feedback/tools/content_metrics.mjs server-data/courses/<id>/course.json [--weeks 1,2] [--json]
// It never writes anything. Compare a "before" and an "after" course with the same command.
import fs from 'node:fs';

const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith('.json'));
if (!file) { console.error('Give the path of a course.json'); process.exit(1); }
const onlyWeeks = (() => { const i = args.indexOf('--weeks'); return i >= 0 ? new Set(args[i + 1].split(',').map(Number)) : null; })();
const asJson = args.includes('--json');
const d = JSON.parse(fs.readFileSync(file, 'utf8'));

// Starter list from brief 01 §3.1 (keep in step with shared/style.ts once it exists).
const AI_PHRASES = [/dalam era digital yang terus berkembang/i, /tidak dapat dipungkiri/i, /perlu dicatat bahwa/i, /perlu diingat bahwa/i,
  /mari kita (selami|jelajahi)/i, /memainkan peran (penting|krusial|vital)/i, /\blanskap\b/i, /secara holistik/i, /\bsinergi\b/i,
  /paradigma baru/i, /di tengah dinamika/i, /kunci keberhasilan/i, /fondasi yang kokoh/i, /\bpada akhirnya,/i,
  /dengan demikian,? dapat disimpulkan/i, /bukan sekadar .{1,60} melainkan/i, /menjadi kian/i, /tak ternilai/i];

// Structural AI-writing tells (brief 01 §3.5; patterns from blader/humanizer, nothinx/naskah-id, RamaAditya49/tutur, all MIT).
const TELLS = {
  notXbutY: /\b(bukan|tidak)\s+(hanya|sekadar|cuma|semata)?[^.?!\n]{1,80}?\b(melainkan|tetapi juga|tetapi|namun)\b|\blebih dari sekadar\b|\bnot (just|only|merely)?[^.?!\n]{1,60}?\bbut\b/gi,
  dashes: /[—–]|\s--\s/g,
  triads: /\b[\p{L}-]+, [\p{L}-]+,? (dan|serta|atau|and|or) [\p{L}-]+\b/giu,
  boldLabelBullets: /^\s*(?:[-*]|\d+\.)\s+\*\*[^*\n]+?(?::\*\*|\*\*\s*:)/gm,
  calques: /\bmemainkan peran|\bmengambil tempat\b|\byang mana\b|\bdalam rangka\b|\bterkait dengan\b|\bmelakukan (pemantauan|koordinasi|optimalisasi|perbandingan|analisis)\b|\bmemberikan kontribusi\b|\bmenavigasi\b|\bberesonansi\b/gi,
  chatResidue: /\bsemoga bermanfaat\b|\btentu saja!|\bberikut (adalah|ini) (penjelasan|ringkasan|materi)\b|\bI hope this helps\b|\bGreat question\b/gi,
};

const count = (s, re) => (s.match(re) || []).length;
const wordsOf = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const studentPart = (md) => md.split(/\n##\s*Catatan untuk dosen/i)[0];
const beforeDeepening = (md) => md.split(/\n##\s*Pendalaman/i)[0];

function metrics(md) {
  const text = studentPart(md);
  // paragraphs of running prose, as shared/style.ts counts them (QA 2026-12-07): a formula line ("Runway = kas ÷ burn
  // rate") is not a sentence and a label line ending in ":" stands alone, so they are not joined into one long sentence
  const units = []; let cur = [];
  const flush = () => { if (cur.length) units.push(cur.join(' ')); cur = []; };
  for (const l of text.split(/\r?\n/)) {
    const t = l.trim();
    if (!t || /^\s*([#|>]|[-*]\s|\d+[.)]\s|!\[)/.test(l) || (/\s[=≈]\s/.test(t) && !/[.!?]["”)]?$/.test(t))) { flush(); continue; }
    cur.push(t); if (t.endsWith(':')) flush();
  }
  flush();
  const sents = units.flatMap((u) => u.split(/(?<=[.!?])\s+/)).filter((s) => wordsOf(s) > 2);
  const lens = sents.map(wordsOf);
  const w = wordsOf(text);
  const italics = count(text, /(?<!\*)\*[^*\s][^*\n]*\*(?!\*)|(?<!_)_[^_\s][^_\n]*_(?!_)/g);
  return {
    words: w,
    coreWords: wordsOf(beforeDeepening(text)),
    avgSentence: lens.length ? +(lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(1) : 0,
    over30pct: lens.length ? +((100 * lens.filter((x) => x > 30).length) / lens.length).toFixed(1) : 0,
    wordsPerItalicTerm: italics ? +(w / italics).toFixed(0) : null,
    aiPhrases: AI_PHRASES.reduce((a, re) => a + count(text, new RegExp(re.source, 'gi')), 0),
    exclamations: count(text, /!(?!\[)/g),
    capsWords: count(text, /\b[A-Z]{4,}\b/g),
    backticks: count(text, /`[^`\n]+`/g),
    latex: count(text, /\$\$|\\frac|\\times|\\text\{|\\\(|\\\[/g),
    emoji: count(text, /\p{Extended_Pictographic}/gu),
    html: count(text, /<\/?[a-z][^>]*>/gi),
    images: count(text, /!\[[^\]]*\]\([^)]+\)/g),
    tables: count(text, /^\|.*\|\s*$\n^\|\s*:?-{3,}/gm),
    h2: count(text, /^## /gm),
    fiktif: count(text, /\bfiktif\b|\bfictional\b|\bhipotetis\b|\bhypothetical\b/gi),
    refsToItems: count(text, /\b(berdasarkan|menurut|seperti (di|dalam)) (video|bacaan|reading|modul|aplikasi)\b/gi),
    notXbutY: count(text, TELLS.notXbutY), dashes: count(text, TELLS.dashes), triads: count(text, TELLS.triads),
    boldSpans: count(text, /(?<!\*)\*\*[^*\n]+\*\*(?!\*)/g), boldLabelBullets: count(text, TELLS.boldLabelBullets),
    calques: count(text, TELLS.calques), chatResidue: count(text, TELLS.chatResidue),
  };
}

const types = {};
for (const w of d.outline?.weeks ?? []) for (const it of w.items) types[it.key] = it.type;

const rows = [];
for (const [wk, cw] of Object.entries(d.content ?? {})) {
  if (onlyWeeks && !onlyWeeks.has(Number(wk))) continue;
  for (const [k, v] of Object.entries(cw.items ?? {})) if (v?.markdown) rows.push({ week: Number(wk), key: k, type: types[k] ?? 'unknown', ...metrics(v.markdown) });
}

const byType = {};
for (const r of rows) (byType[r.type] ??= []).push(r);
const mean = (rs, f) => { const xs = rs.map((r) => r[f]).filter((x) => typeof x === 'number'); return xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : null; };
const sum = (rs, f) => rs.reduce((a, r) => a + (r[f] || 0), 0);
const typeTable = Object.entries(byType).map(([t, rs]) => ({
  type: t, n: rs.length, words: mean(rs, 'words'), avgSentence: mean(rs, 'avgSentence'), over30pct: mean(rs, 'over30pct'),
  wordsPerItalicTerm: mean(rs, 'wordsPerItalicTerm'), images: mean(rs, 'images'), h2: mean(rs, 'h2'),
  aiPhrases: sum(rs, 'aiPhrases'), backticks: sum(rs, 'backticks'), latex: sum(rs, 'latex'), emoji: sum(rs, 'emoji'), html: sum(rs, 'html'),
  exclamations: sum(rs, 'exclamations'), capsWords: sum(rs, 'capsWords'), fiktif: sum(rs, 'fiktif'), refsToItems: sum(rs, 'refsToItems'),
}));
// Per 1,000 student words, so courses of different length compare fairly.
const per1k = (rs, f) => { const w = sum(rs, 'words'); return w ? +((1000 * sum(rs, f)) / w).toFixed(1) : null; };
const tellTable = Object.entries(byType).map(([t, rs]) => ({
  type: t, words: sum(rs, 'words'), notXbutY: per1k(rs, 'notXbutY'), dashes: per1k(rs, 'dashes'), triads: per1k(rs, 'triads'),
  boldSpans: per1k(rs, 'boldSpans'), boldLabelBullets: sum(rs, 'boldLabelBullets'), calques: sum(rs, 'calques'), chatResidue: sum(rs, 'chatResidue'),
}));

const weekWords = {};
for (const r of rows) weekWords[r.week] = (weekWords[r.week] || 0) + r.words;

// Quizzes: key sequences (brief 04 §3.1), feedback coverage, stems that point at a source item.
const quiz = [];
for (const [wk, qz] of Object.entries(d.quizzes ?? {})) {
  if (onlyWeeks && !onlyWeeks.has(Number(wk))) continue;
  const qs = qz.questions ?? [];
  const mc = qs.filter((q) => q.type === 'mc' && q.options?.filter((o) => o.correct).length === 1);
  const seq = mc.map((q) => 'ABCDEF'[q.options.findIndex((o) => o.correct)]).join('');
  const longest = mc.filter((q) => { const L = q.options.map((o) => o.text.length); return L[q.options.findIndex((o) => o.correct)] === Math.max(...L); }).length;
  quiz.push({
    week: Number(wk), questions: qs.length, keySequence: seq,
    correctIsLongestPct: mc.length ? Math.round((100 * longest) / mc.length) : null,
    optionsWithStudentFeedbackPct: qs.length ? Math.round((100 * qs.filter((q) => q.options.every((o) => o.feedback)).length) / qs.length) : null,
    withMaterialRef: qs.filter((q) => q.materialRef).length,
    stemsReferToItems: qs.filter((q) => /\b(berdasarkan|menurut|seperti (di|dalam)) (video|bacaan|reading|modul|aplikasi)\b|\bdkk\.|\bet al\./i.test(q.text)).length,
  });
}
const seqs = quiz.map((q) => q.keySequence.slice(0, 6)).filter((s) => s.length === 6);
const repeatedKeyPattern = seqs.length - new Set(seqs).size;

// Videos: narration language guess and subtitle = narration (brief 03).
const ID_WORDS = /\b(yang|dan|untuk|dengan|ini|itu|dari|tidak|adalah|pada|akan|bisa|kita|anda)\b/gi;
const videos = (d.videos ?? []).filter((v) => v.slides?.length && (!onlyWeeks || onlyWeeks.has(v.week))).map((v) => {
  const narr = v.slides.map((s) => s.narration || '').join(' ');
  const same = v.slides.filter((s) => s.subtitle && s.subtitle.trim() === (s.narration || '').trim()).length;
  return { id: v.id, slides: v.slides.length, narrationLooksIndonesian: count(narr, ID_WORDS) / Math.max(1, wordsOf(narr)) > 0.06, subtitleEqualsNarration: `${same}/${v.slides.length}`, presenter: v.style?.presenter ?? null };
});

const out = { course: d.title, id: d.id, language: d.language, items: rows.length, byType: typeTable, tellsPer1000Words: tellTable, weekWords, quiz, repeatedKeyPattern, videos };
if (asJson) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
console.log(`${d.title} (${d.id}), ${rows.length} written items`);
console.table(typeTable);
console.log('Writing tells per 1,000 student words (boldLabelBullets, calques, chatResidue: totals):');
console.table(tellTable);
console.log('Student words per week:', weekWords);
if (quiz.length) { console.table(quiz); console.log('Quizzes sharing the same first-6 key pattern with another week:', repeatedKeyPattern); }
if (videos.length) console.table(videos);
