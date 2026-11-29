/**
 * Framework register (fidelity): frameworks and models from the literature with their exact
 * elements, so slides redraw them faithfully with a citation instead of letting the AI improvise.
 *
 * 1. If a reference folder contains a "05 - Framework Fidelity Pack/frameworks.json" (Modules 7-10),
 *    it is imported as is (verified by the module team), with its module drawings and fact register.
 * 2. Otherwise the frameworks are extracted from the curriculum document by the LLM. Every element
 *    name is checked against the document text; the lecturer must tick "checked" before relying on it.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { CourseDoc, FactDoc, FrameworkDoc } from '../shared/course.ts';
import { llmJson } from './fal.ts';
import { curriculumText, system } from './pipeline.ts';
import { filesDir, fileUrl } from './store.ts';

const LAYOUTS: FrameworkDoc['layout'][] = ['hub', 'chain', 'cycle', 'grid', 'groups', 'list', 'lanes', 'formula', 'diamond', 'matrix', 'pyramid'];
const DISPLAYS: FrameworkDoc['display'][] = ['MODULE_DRAWN', 'MODULE_OWN', 'INTERNAL_ONLY', 'NARRATION_ONLY'];

function findPacks(root: string, depth = 0, out: string[] = []): string[] {
  if (depth > 2 || !existsSync(root)) return out;
  for (const name of readdirSync(root)) {
    const p = join(root, name);
    try {
      if (!statSync(p).isDirectory()) continue;
      if (/framework fidelity pack/i.test(name) && existsSync(join(p, 'frameworks.json'))) out.push(p);
      else if (!name.startsWith('.') && !name.startsWith('_')) findPacks(p, depth + 1, out);
    } catch { /* unreadable */ }
  }
  return out;
}

/** Import every fidelity pack found in the course folders. Returns how many frameworks were added. */
export function importPacks(doc: CourseDoc): number {
  let added = 0;
  for (const root of doc.roots) for (const pack of findPacks(root)) {
    let j: any;
    try { j = JSON.parse(readFileSync(join(pack, 'frameworks.json'), 'utf8')); } catch { continue; }
    const list: any[] = Array.isArray(j) ? j : j.frameworks ?? [];
    const dir = join(filesDir(doc.id), 'frameworks'); mkdirSync(dir, { recursive: true });
    const fws: FrameworkDoc[] = list.map((f) => {
      const drawing = join(pack, 'images', 'module-drawn', `${f.id}.svg`);
      let drawingUrl: string | undefined;
      if (existsSync(drawing)) { copyFileSync(drawing, join(dir, `${f.id}.svg`)); drawingUrl = fileUrl(doc.id, `frameworks/${f.id}.svg`); }
      return {
        id: String(f.id), name: String(f.name ?? f.id), source: Array.isArray(f.source) ? f.source.join('; ') : String(f.source ?? ''),
        display: DISPLAYS.includes(f.display) ? f.display : f.quality === 'EMBEDDED_ORIGINAL' ? 'MODULE_DRAWN' : 'MODULE_OWN',
        layout: LAYOUTS.includes(f.layout) ? f.layout : 'groups', hub: f.hub ? String(f.hub) : undefined, formula: f.formula ? String(f.formula) : undefined,
        elements: (f.elements ?? []).map((e: any) => (typeof e === 'string' ? { label: e } : { label: String(e.label ?? ''), en: e.en ? String(e.en) : undefined, group: e.group ? String(e.group) : undefined })),
        rules: (f.rules ?? f.invariants ?? []).map(String), weeks: (f.weeks ?? []).map(Number), drawingUrl, origin: 'pack', verified: true,
      };
    });
    const facts: FactDoc[] = (j.facts ?? []).map((x: any) => ({ id: String(x.id), claim: String(x.claim ?? ''), source: String(x.source ?? ''), caution: x.caution ? String(x.caution) : undefined }));
    const keep = (doc.frameworks ?? []).filter((x) => x.origin !== 'pack' || !fws.some((y) => y.id === x.id));
    doc.frameworks = [...keep, ...fws];
    doc.facts = [...(doc.facts ?? []).filter((x) => !facts.some((y) => y.id === x.id)), ...facts];
    added += fws.length;
  }
  return added;
}

/** Extract frameworks from the curriculum document (no pack available). */
export async function extractFrameworks(doc: CourseDoc) {
  const text = curriculumText(doc, 80_000);
  const j = await llmJson<{ frameworks: any[] }>(doc, {
    system: system(doc, 'the framework librarian'),
    prompt: `List the frameworks, models, formulas and named classifications that this curriculum document teaches (at most 12), so slides can redraw them exactly.
For each: "name" (as written), "source" (the book or author the document cites for it, exactly as written; if none, "Curriculum document"), "weeks" (week numbers where it is taught),
"layout" (hub = one core with parts around; chain = ordered steps with arrows; cycle = steps in a loop; groups = parts in named groups; list = ordered list; matrix = 2x2; pyramid = levels; formula = an equation),
"hub" (core label for hub/cycle, else null), "formula" (the equation as written, for formula), "elements" ([{"label": "exact name as written in the document", "en": "English term if the document gives one", "group": "group name or null"}] in the document's order),
"rules" (1-3 things that must stay true when drawing it, e.g. "exactly three statements").
Copy names exactly from the document; do not add elements that are not there.
Return JSON: {"frameworks": [ ... ]}

CURRICULUM DOCUMENT:
${text}`,
    maxTokens: 7000, temperature: 0.2,
  }, (x) => (!Array.isArray(x?.frameworks) ? 'frameworks missing' : null));
  const low = text.toLowerCase();
  const found = (s: string) => !!s && low.includes(s.toLowerCase().slice(0, 40));
  const out: FrameworkDoc[] = j.frameworks.slice(0, 12).map((f, i): FrameworkDoc => {
    const elements = (f.elements ?? []).slice(0, 12).map((e: any) => ({ label: String(e?.label ?? e ?? '').slice(0, 80), en: e?.en ? String(e.en).slice(0, 80) : undefined, group: e?.group ? String(e.group).slice(0, 40) : undefined })).filter((e: { label: string }) => e.label);
    const missing = elements.filter((e: { label: string }) => !found(e.label)).map((e: { label: string }) => e.label);
    return {
      id: `FW-X${String(i + 1).padStart(2, '0')}`, name: String(f.name ?? '').slice(0, 90), source: String(f.source ?? 'Curriculum document').slice(0, 200),
      display: 'MODULE_DRAWN', layout: LAYOUTS.includes(f.layout) ? f.layout : 'groups', hub: f.hub ? String(f.hub) : undefined, formula: f.formula ? String(f.formula) : undefined,
      elements, rules: [...(f.rules ?? []).slice(0, 3).map(String), ...(missing.length ? [`Not found word for word in the document: ${missing.join(', ')}. Check these names.`] : [])],
      weeks: (f.weeks ?? []).map(Number).filter((n: number) => n >= 1 && n <= doc.weeksCount), origin: 'extracted', verified: false,
    };
  }).filter((f) => f.name && f.elements.length >= 2);
  doc.frameworks = [...(doc.frameworks ?? []).filter((x) => x.origin === 'pack'), ...out];
  return out.length;
}
