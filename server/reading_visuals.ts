/**
 * Pictures and formulas of a reading (pilot-feedback brief 02 §3.3-3.4). After a reading is written and polished, one
 * text call chooses a picture for each core concept (a diagram, chart, steps, table, or an admitted figure) and lists
 * the formulas the reading states, with one worked example each. The server draws the pictures itself (shared/figures.ts,
 * no image AI), saves them under files/content/figures, and puts the image lines and captions into the Markdown.
 * Numbers in a picture must be in the reading or the week's sources; a picture that breaks that rule is left out.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { CourseDoc, FormulaDoc, Item, ReadingVisual, Week } from '../shared/course.ts';
import { cleanVisual, figureMarkdown, insertVisuals, renderFigureSvg, tableMarkdown } from '../shared/figures.ts';
import { numberSet, readingSections, visualNumbers, visualNumbersMissing } from '../shared/reading.ts';
import { llmJson } from './fal.ts';
import { filesDir } from './store.ts';

export const figuresDir = (docId: string) => join(filesDir(docId), 'content', 'figures');
const prefix = (it: Pick<Item, 'key'>) => `${it.key.replace(/\./g, '_')}-`;
const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Delete the picture files made for one reading (admitted figures copied from the references stay). */
export function clearFigures(docId: string, it: Pick<Item, 'key'>) {
  const dir = figuresDir(docId); if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) if (f.startsWith(prefix(it)) && f.endsWith('.svg')) rmSync(join(dir, f), { force: true });
}

/** An admitted reference picture copied next to the readings (only pictures the lecturer may show). */
function copyFigure(doc: CourseDoc, sourceId: string) {
  const src = doc.sources.find((x) => x.id === sourceId && x.role === 'figure' && x.kind === 'file' && x.status === 'ready' && !x.lecturerOnly);
  if (!src?.root || !src.relPath) return undefined;
  const from = join(src.root, src.relPath); if (!existsSync(from)) return undefined;
  const dir = figuresDir(doc.id); mkdirSync(dir, { recursive: true });
  const name = `${src.id}${extname(from).toLowerCase()}`;
  if (!existsSync(join(dir, name))) copyFileSync(from, join(dir, name));
  return { name, title: src.title };
}

interface Answer { visuals?: unknown[]; formulas?: unknown[] }

const cleanFormula = (r: any): FormulaDoc | null => {
  const inputs: Record<string, number> = {};
  for (const [k, v] of Object.entries(r?.example?.inputs ?? {})) { const n = Number(v); if (k.trim() && Number.isFinite(n)) inputs[k.trim()] = n; }
  const result = Number(r?.example?.result);
  if (!String(r?.expression ?? '').includes('=') || !Object.keys(inputs).length || !Number.isFinite(result)) return null;
  return {
    name: String(r.name ?? '').trim().slice(0, 80) || 'Formula', question: String(r.question ?? '').trim().slice(0, 200), expression: String(r.expression).trim().slice(0, 200),
    variables: (Array.isArray(r.variables) ? r.variables : []).slice(0, 8).map((v: any) => ({ symbol: String(v?.symbol ?? '').trim().slice(0, 60), meaning: String(v?.meaning ?? '').trim().slice(0, 160), ...(v?.unit ? { unit: String(v.unit).slice(0, 20) } : {}) })).filter((v: { symbol: string }) => v.symbol),
    example: { inputs, steps: (Array.isArray(r.example.steps) ? r.example.steps : []).slice(0, 8).map((s: unknown) => String(s ?? '').trim().slice(0, 200)).filter(Boolean), result, ...(r.example.unit ? { unit: String(r.example.unit).slice(0, 20) } : {}) },
  };
};

/**
 * Add pictures and formulas to a written reading. Returns the Markdown with the image lines and captions, the pictures'
 * data, and the formulas. When the reading has no concept sections, or the call fails, the reading is returned as it is.
 */
export async function designReading(doc: CourseDoc, w: Week, it: Item, md: string, o: { system: string; section: string; lang: 'id' | 'en' }): Promise<{ markdown: string; visuals: ReadingVisual[]; formulas: FormulaDoc[]; notes: string[] }> {
  const secs = readingSections(md);
  const concepts = secs.filter((s) => s.kind === 'concept');
  const none = { markdown: md, visuals: [] as ReadingVisual[], formulas: [] as FormulaDoc[], notes: [] as string[] };
  if (!concepts.length) return { ...none, notes: ['no concept sections to put pictures in'] };
  const corpus = new Set([...numberSet(md), ...numberSet(o.section), ...numberSet((doc.facts ?? []).map((f) => f.claim).join(' '))]);
  const figs = doc.sources.filter((s) => s.role === 'figure' && s.status === 'ready' && s.kind === 'file' && !s.lecturerOnly && s.root && s.relPath);
  const learn = secs.find((s) => s.kind === 'learn');
  const want = concepts.length + (learn && concepts.length >= 3 ? 1 : 0);
  const ask = (feedback = '') => llmJson<Answer>(doc, {
    system: o.system,
    prompt: `Choose the pictures for this reading and list its formulas. Return JSON: {"visuals": [...], "formulas": [...]}.

PICTURES: one picture for each concept section${learn && concepts.length >= 3 ? ` and one concept map under "${learn.title}"` : ''} (${want} in all). Each picture:
{"after": "the exact heading of the section it belongs to", "kind": "diagram" | "table" | "bars" | "line" | "steps" | "figure", "title": "caption in plain words, max 12 words", "alt": "one sentence describing what the picture shows, for screen readers",
 "diagram": {"nodes": [{"id": "a", "label": "max 4 words"}], "edges": [{"from": "a", "to": "b", "label": "max 3 words"}]},      // diagram: 3 to 6 nodes joined by labelled arrows
 "table": {"head": ["..."], "rows": [["..."]]},                                                                     // table: 2 to 5 columns, 2 to 6 rows
 "series": [{"label": "...", "value": 12.5}], "unit": "Rp" | "%" | "bulan" | "",                                      // bars (2 to 6 values) or line (3 to 8 points over time)
 "steps": ["max 10 words each"],                                                                                      // steps: 3 to 6 steps in order
 "figureSourceId": "id of an admitted picture below"}                                                                   // figure
Pick the kind by what helps a beginner see the idea: how parts connect -> diagram; steps in order -> steps; a comparison -> table; amounts -> bars; change over time -> line. At least one picture must be a diagram, table, bars or line that you build from the reading (not a "figure").
Rules: text in ${o.lang === 'id' ? 'Bahasa Indonesia' : 'English'}, the same words for each concept as the reading. Every number in a picture must be written in the reading text below, exactly as a value (never invent or round a number). A picture shows what the section says; it adds no new claim. Bars start at zero: every bar value is zero or more, so money going out is a positive amount in a bar labelled as going out (for example "${o.lang === 'id' ? 'Kas keluar' : 'Cash out'}"); for amounts that go below zero (a balance that turns negative) use a table instead (QA 2026-12-07: a bar chart with a negative value could not be drawn). "after" is copied from the headings: ${concepts.map((c) => `"${c.title}"`).join(', ')}${learn ? `, "${learn.title}"` : ''}.
${figs.length ? `ADMITTED PICTURES you may use with kind "figure" (only where one clearly fits a section; the caption must say what it shows): ${figs.map((f) => `${f.id} ${f.title}`).join('; ')}` : 'No admitted pictures: do not use kind "figure".'}

FORMULAS: every formula the reading states on its own line, with its worked calculation:
{"name": "...", "question": "the business question it answers", "expression": "copied exactly from the reading, for example Runway (bulan) = Saldo kas ÷ Burn rate bulanan", "variables": [{"symbol": "a name exactly as it appears in the expression", "meaning": "...", "unit": "..."}],
 "example": {"inputs": {"<symbol>": <number>}, "steps": ["numbered calculation steps as the reading writes them"], "result": <number>, "unit": "..."}}
The inputs and the result are the numbers of the reading's own worked calculation. Use ÷ and × in expressions. [] when the reading has no formula.${feedback ? `\n\n${feedback}` : ''}

READING:
${md.slice(0, 9000)}`,
    maxTokens: 3500, temperature: 0.3,
  }, (v) => (!Array.isArray(v?.visuals) ? 'visuals missing' : null));

  const headings = new Map([...concepts, ...(learn ? [learn] : [])].map((s) => [flat(s.title), s.title]));
  const build = (a: Answer) => {
    const notes: string[] = []; const kept: ReadingVisual[] = [];
    const taken = new Set<string>();
    for (const raw of a.visuals ?? []) {
      const v = cleanVisual(raw, o.lang === 'id' ? 'id' : 'en'); if (!v) { notes.push('a picture without data, alt text or a caption was left out'); continue; }
      if (v.kind === 'figure' && !figs.some((f) => f.id === v.figureSourceId)) { notes.push('a picture that is not an admitted figure was left out'); continue; }
      const h = headings.get(flat(v.after)) ?? [...headings.values()].find((x) => !taken.has(flat(x)));
      if (!h) continue;
      const isMap = learn && flat(h) === flat(learn.title);
      if (!isMap && taken.has(flat(h))) { notes.push(`a second picture for “${h}” was left out`); continue; }
      if (visualNumbersMissing([v], corpus).length) { notes.push(`“${v.title}” was left out: its numbers (${visualNumbersMissing([v], corpus).slice(0, 3).join(', ')}) are not in the reading or the sources`); continue; }
      kept.push({ ...v, after: h }); taken.add(flat(h));
    }
    return { kept, notes, formulas: (a.formulas ?? []).map(cleanFormula).filter((f): f is FormulaDoc => !!f).slice(0, 4) };
  };

  let a: Answer; try { a = await ask(); } catch (e) { return { ...none, notes: [`no pictures: ${(e as Error).message.slice(0, 100)}`] }; }
  let built = build(a);
  if (built.kept.filter((v) => !learn || flat(v.after) !== flat(learn.title)).length < concepts.length) {
    const lacking = concepts.filter((c) => !built.kept.some((v) => flat(v.after) === flat(c.title))).map((c) => c.title);
    try { const b = build(await ask(`YOUR PREVIOUS ANSWER LACKED A VALID PICTURE FOR: ${lacking.join('; ')}. ${built.notes.slice(0, 3).join('. ')}. Give every concept section a picture whose numbers are all in the reading (a diagram or steps needs no numbers).`)); if (b.kept.length > built.kept.length) built = b; } catch { /* keep the first answer */ }
  }

  // draw and save
  const dir = figuresDir(doc.id); mkdirSync(dir, { recursive: true }); clearFigures(doc.id, it);
  let nf = 0; let nt = 0; let n = 0;
  const visuals: ReadingVisual[] = []; const blocks: { heading: string; block: string }[] = [];
  for (const v of built.kept) {
    n += 1;
    if (v.kind === 'table') { nt += 1; blocks.push({ heading: v.after, block: tableMarkdown(v, nt, o.lang) }); visuals.push(v); continue; }
    if (v.kind === 'figure') {
      const f = copyFigure(doc, v.figureSourceId!); if (!f) continue;
      nf += 1; const vv = { ...v, file: f.name, title: `${v.title} (${o.lang === 'id' ? 'sumber' : 'source'}: ${f.title})` };
      blocks.push({ heading: v.after, block: figureMarkdown(vv, nf, o.lang) }); visuals.push(vv); continue;
    }
    const svg = renderFigureSvg(v, o.lang); if (!svg) continue;
    nf += 1; const file = `${prefix(it)}${n}.svg`; writeFileSync(join(dir, file), svg);
    const vv = { ...v, file }; blocks.push({ heading: v.after, block: figureMarkdown(vv, nf, o.lang) }); visuals.push(vv);
  }
  // the concept map goes first, then the pictures in reading order
  return { markdown: blocks.length ? insertVisuals(md, blocks) : md, visuals, formulas: built.formulas, notes: built.notes };
}

/** Remove one picture from a reading: its image line and caption (or table and caption) and its file. Returns the new Markdown. */
export function removeVisual(docId: string, it: Pick<Item, 'key'>, md: string, v: ReadingVisual): string {
  const lines = md.split('\n'); const out: string[] = [];
  const cap = (s: string) => /^\*\s*(Gambar|Tabel|Figure|Table)\b/i.test(s.trim()) && s.includes(v.title.slice(0, 30));
  for (let i = 0; i < lines.length; i++) {
    if (v.file && lines[i].includes(`(figures/${v.file})`)) { while (i + 1 < lines.length && !lines[i + 1].trim()) i++; if (cap(lines[i + 1] ?? '')) i++; continue; }
    if (!v.file && v.table && /^\s*\|/.test(lines[i])) {
      let k = i; while (k + 1 < lines.length && /^\s*\|/.test(lines[k + 1])) k++;
      let c = k + 1; while (c < lines.length && !lines[c].trim()) c++;
      if (lines[i].includes(v.table.head[0] ?? '\u0000') && cap(lines[c] ?? '')) { i = c; continue; }
    }
    out.push(lines[i]);
  }
  if (v.file && v.kind !== 'figure') rmSync(join(figuresDir(docId), v.file), { force: true });
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

export { visualNumbers };
