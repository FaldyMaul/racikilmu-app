/**
 * Changing the shape of the blueprint: adding and removing competencies and their parts, evening out the weights,
 * and asking the AI for new parts after a competency was renamed. Every change keeps the rest of the course
 * pointing at parts that exist (items, weeks, subject outcomes and final-assessment parts are re-pointed).
 */
import type { Bloom, Competency, CourseDoc, SubCompetency } from '../shared/course.ts';
import { llmJson } from './fal.ts';
import { system } from './pipeline.ts';

const BLOOMS: Bloom[] = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];
const asBloom = (v: unknown): Bloom => BLOOMS.find((b) => String(v ?? '').toLowerCase().includes(b.toLowerCase().slice(0, 5))) ?? 'Apply';
const r1 = (n: number) => Math.round(n * 10) / 10;

export interface PartIn { id?: string; title: string; weight?: number; bloom?: string; indicator?: string; struggling?: string }
export interface CompetencyIn { id?: string; title: string; weight?: number; description?: string; subs: PartIn[] }

/** Area weights add up to 100 and each area's part weights add up to the area weight (0.1 precision). */
export function normaliseWeights(comps: Competency[], even = false) {
  if (!comps.length) return;
  const total = comps.reduce((s, c) => s + (c.weight || 0), 0);
  comps.forEach((c) => { c.weight = even || !total ? r1(100 / comps.length) : r1((c.weight / total) * 100); });
  comps[0].weight = r1(comps[0].weight + 100 - comps.reduce((s, c) => s + c.weight, 0));
  for (const c of comps) {
    if (!c.subs.length) continue;
    const st = c.subs.reduce((s, x) => s + (x.weight || 0), 0);
    c.subs.forEach((x) => { x.weight = even || !st ? r1(c.weight / c.subs.length) : r1((x.weight / st) * c.weight); });
    c.subs[0].weight = r1(c.subs[0].weight + c.weight - c.subs.reduce((s, x) => s + x.weight, 0));
  }
}

/**
 * Replace the competency list. Ids are renumbered (C1, C1.1, …); a part or competency that keeps its old id keeps its
 * place in the course. Parts that disappear are replaced by the first part of the same competency (or of the course),
 * so no item points to a part that no longer exists.
 */
export function setCompetencies(doc: CourseDoc, list: CompetencyIn[]): string[] {
  const d = doc.design; if (!d) throw new Error('There is no blueprint yet.');
  if (!list.length) throw new Error('Keep at least one competency.');
  const oldSubs = new Map(d.competencies.flatMap((c) => c.subs.map((s) => [s.id, c.id] as const)));
  const areaMap = new Map<string, string>(); const subMap = new Map<string, string>();
  const comps: Competency[] = list.slice(0, 10).map((c, i) => {
    const id = `C${i + 1}`;
    if (c.id && d.competencies.some((x) => x.id === c.id)) areaMap.set(c.id, id);
    const subs: SubCompetency[] = (c.subs.length ? c.subs : [{ title: 'New part' }]).slice(0, 8).map((s, k) => {
      const sid = `${id}.${k + 1}`;
      if (s.id && oldSubs.has(s.id)) subMap.set(s.id, sid);
      const old = s.id ? d.competencies.flatMap((x) => x.subs).find((x) => x.id === s.id) : undefined;
      return { id: sid, title: String(s.title || old?.title || 'New part').trim(), weight: Number(s.weight ?? old?.weight ?? 0) || 0, bloom: asBloom(s.bloom ?? old?.bloom), indicator: String(s.indicator ?? old?.indicator ?? '').trim(), struggling: String(s.struggling ?? old?.struggling ?? '').trim() };
    });
    const old = c.id ? d.competencies.find((x) => x.id === c.id) : undefined;
    return { id, title: String(c.title || old?.title || 'New competency').trim(), weight: Number(c.weight ?? old?.weight ?? 0) || 0, description: String(c.description ?? old?.description ?? '').trim(), subs, renamedFrom: old?.renamedFrom, partsSuggestion: old?.partsSuggestion };
  });
  normaliseWeights(comps);
  // parts that are gone: the first part of the same competency (if it stayed), else the first part of the course
  for (const [sid, cid] of oldSubs) if (!subMap.has(sid)) {
    const area = areaMap.get(cid); subMap.set(sid, comps.find((c) => c.id === area)?.subs[0].id ?? comps[0].subs[0].id);
  }
  for (const c of d.competencies) if (!areaMap.has(c.id)) areaMap.set(c.id, comps[0].id);
  const ms = (id: string) => subMap.get(id) ?? id; const ma = (id: string) => areaMap.get(id) ?? id;
  for (const w of doc.outline?.weeks ?? []) {
    w.competencies = [...new Set(w.competencies.map(ms))];
    for (const it of w.items) { it.mainCompetency = ms(it.mainCompetency); it.alsoCompetencies = [...new Set(it.alsoCompetencies.map(ms))].filter((x) => x !== it.mainCompetency); }
  }
  for (const c of d.cpmk) c.competencies = [...new Set(c.competencies.map(ma))];
  for (const b of doc.final.branches) if (b.competencies) b.competencies = [...new Set(b.competencies.map(ma))];
  d.competencies = comps;
  const lost = [...oldSubs.keys()].filter((s) => !list.some((c) => c.subs.some((p) => p.id === s)));
  return lost;
}

const asIn = (c: Competency): CompetencyIn => ({ id: c.id, title: c.title, weight: c.weight, description: c.description, subs: c.subs.map((s) => ({ ...s })) });

export function addCompetency(doc: CourseDoc) {
  const d = doc.design!; const n = d.competencies.length;
  setCompetencies(doc, [...d.competencies.map(asIn), { title: 'New competency', weight: 100 / (n + 1), description: 'What students can do in this area.', subs: [{ title: 'New part', bloom: 'Apply', indicator: 'What a student shows' }] }]);
  normaliseWeights(d.competencies, true);
}
export function removeCompetency(doc: CourseDoc, id: string) {
  const d = doc.design!; if (d.competencies.length <= 1) throw new Error('Keep at least one competency.');
  setCompetencies(doc, d.competencies.filter((c) => c.id !== id).map(asIn));
}
export function addPart(doc: CourseDoc, id: string) {
  const d = doc.design!; const c = d.competencies.find((x) => x.id === id); if (!c) throw new Error('Unknown competency.');
  setCompetencies(doc, d.competencies.map((x) => (x.id === id ? { ...asIn(x), subs: [...x.subs.map((s) => ({ ...s })), { title: 'New part', bloom: 'Apply', weight: x.weight / (x.subs.length + 1), indicator: 'What a student shows' }] } : asIn(x))));
}
export function removePart(doc: CourseDoc, sid: string) {
  const d = doc.design!; const c = d.competencies.find((x) => x.subs.some((s) => s.id === sid)); if (!c) throw new Error('Unknown part.');
  if (c.subs.length <= 1) throw new Error('A competency keeps at least one part. Remove the competency instead.');
  setCompetencies(doc, d.competencies.map((x) => (x.id === c.id ? { ...asIn(x), subs: x.subs.filter((s) => s.id !== sid).map((s) => ({ ...s })) } : asIn(x))));
}

/** New parts that fit a competency's current name and meaning (kept as a suggestion until the lecturer uses them). */
export async function suggestParts(doc: CourseDoc, id: string) {
  const d = doc.design!; const c = d.competencies.find((x) => x.id === id); if (!c) throw new Error('Unknown competency.');
  const j = await llmJson<{ parts: PartIn[]; why: string }>(doc, {
    system: system(doc, 'the course designer (Arsitek)'),
    prompt: `The lecturer ${c.renamedFrom ? `renamed the competency “${c.renamedFrom}” to “${c.title}”` : `wants the parts of the competency “${c.title}” to fit it better`}. Its description: ${c.description}
Its parts now (they may still describe the old meaning): ${c.subs.map((s) => `“${s.title}” (${s.bloom}): ${s.indicator}`).join('; ')}.
Other competencies of the course (do not overlap with them): ${d.competencies.filter((x) => x.id !== id).map((x) => x.title).join('; ')}.
Course: ${doc.title}. Learners: ${doc.audience || 'undergraduate students'}.
Write ${Math.max(2, Math.min(5, c.subs.length))} parts that fit “${c.title}”. Keep a part that still fits (same title). Each part: a short title (max 6 words), a Bloom level, how a student shows it, and what a struggling student does. Write in ${doc.language === 'id-ID' ? 'Indonesian' : 'English'}.
Return JSON: {"parts": [{"title": "...", "bloom": "Apply", "indicator": "...", "struggling": "..."}], "why": "one sentence"}`,
    maxTokens: 1500, temperature: 0.3,
  }, (v) => (!Array.isArray(v?.parts) || v.parts.length < 2 ? 'need at least 2 parts' : null));
  c.partsSuggestion = { parts: j.parts.slice(0, 6).map((p) => ({ title: String(p.title ?? '').trim(), bloom: asBloom(p.bloom), indicator: String(p.indicator ?? '').trim(), struggling: String(p.struggling ?? '').trim() })).filter((p) => p.title), why: String(j.why ?? '') };
}

/** Use suggested parts: parts with the same title keep their place in the course; the rest replace the old ones in order. */
export function useParts(doc: CourseDoc, id: string, parts: PartIn[]) {
  const d = doc.design!; const c = d.competencies.find((x) => x.id === id); if (!c) throw new Error('Unknown competency.');
  const pool = [...c.subs];
  const next: PartIn[] = parts.map((p, k) => {
    const same = pool.find((s) => s.title.toLowerCase() === p.title.toLowerCase()) ?? pool[k];
    if (same) pool.splice(pool.indexOf(same), 1);
    return { ...p, id: same?.id, weight: c.weight / parts.length };
  });
  setCompetencies(doc, d.competencies.map((x) => (x.id === id ? { ...asIn(x), subs: next } : asIn(x))));
  const nc = d.competencies.find((x) => x.title === c.title) ?? d.competencies.find((x) => x.id === id);
  if (nc) { nc.renamedFrom = undefined; nc.partsSuggestion = undefined; }
}
