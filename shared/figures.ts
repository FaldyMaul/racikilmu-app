/**
 * Static pictures for readings (pilot-feedback brief 02 §3.3): diagrams, bars, a line, steps and tables drawn from
 * data, with no image AI and no animation. One hue (the reference palette's slot 1) on a white page, thin marks,
 * a recessive grid, text in the text ink; every svg carries <title> and <desc> for screen readers. The server saves
 * each svg as a file under content/figures and puts "![alt](figures/file)" and a caption line in the Markdown.
 * Pure functions, shared by the server and the tests.
 */
import type { Datum, ReadingVisual } from './course.ts';
import { parseAmount } from './numbers.ts';

type Lang = 'id' | 'en';
const W = 720;
const INK = '#191919'; const MUTED = '#666666'; const GRID = '#e3e3e3'; const ACCENT = '#257de0'; const TINT = '#e8f1fc'; const EDGE = '#9cc0ee';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Words on at most `lines` lines of about `max` characters (the last line is cut with an ellipsis). */
function wrap(text: string, max: number, lines = 3): string[] {
  const out: string[] = []; let cur = '';
  for (const w of text.trim().split(/\s+/)) {
    if (cur && (cur + ' ' + w).length > max) { out.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  if (out.length > lines) { const keep = out.slice(0, lines); keep[lines - 1] = `${keep[lines - 1].slice(0, Math.max(1, max - 1)).trimEnd()}…`; return keep; }
  return out;
}
const tspans = (ls: string[], x: number, lh: number) => ls.map((l, i) => `<tspan x="${r1(x)}" dy="${i ? lh : 0}">${esc(l)}</tspan>`).join('');

export function fmtValue(v: number, unit: string | undefined, lang: Lang) {
  const n = v.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 2 });
  if (!unit) return n;
  if (/^(rp|idr|usd|\$)$/i.test(unit)) return `${unit}${n}`;
  if (unit === '%') return `${n}%`;
  return `${n} ${unit}`;
}

function frame(v: ReadingVisual, h: number, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${r1(h)}" viewBox="0 0 ${W} ${r1(h)}" role="img" aria-labelledby="t d" font-family="'Segoe UI', system-ui, Arial, sans-serif">`
    + `<title id="t">${esc(v.title)}</title><desc id="d">${esc(v.alt)}</desc>`
    + `<rect x=".5" y=".5" width="${W - 1}" height="${r1(h - 1)}" rx="10" fill="#ffffff" stroke="${GRID}"/>${body}</svg>`;
}

/* ---------------------------------- diagram ---------------------------------- */

function diagramSvg(v: ReadingVisual) {
  const { nodes, edges } = v.diagram!;
  // columns by the longest path along the arrows (cycles are cut after as many rounds as there are nodes)
  const level = new Map(nodes.map((n) => [n.id, 0]));
  for (let k = 0; k < nodes.length; k++) for (const e of edges) { const a = level.get(e.from) ?? 0; if ((level.get(e.to) ?? 0) < a + 1 && a + 1 < nodes.length) level.set(e.to, a + 1); }
  const maxLevel = Math.max(0, ...level.values());
  const perBlock = 4; const nw = 142; const nh = 58; const gapY = 28;
  const blocks = Math.ceil((maxLevel + 1) / perBlock);
  const byLevel = Array.from({ length: maxLevel + 1 }, (_, l) => nodes.filter((n) => level.get(n.id) === l));
  const blockH = (b: number) => Math.max(1, ...byLevel.slice(b * perBlock, b * perBlock + perBlock).map((x) => x.length)) * (nh + gapY);
  const cols = Math.min(perBlock, maxLevel + 1);
  const gapX = cols > 1 ? (W - 40 - cols * nw) / (cols - 1) : 0;
  const pos = new Map<string, { x: number; y: number }>();
  let top = 24;
  for (let b = 0; b < blocks; b++) {
    for (let l = b * perBlock; l < Math.min(byLevel.length, b * perBlock + perBlock); l++) {
      const col = l - b * perBlock;
      const x = cols > 1 ? 20 + col * (nw + gapX) : (W - nw) / 2;
      byLevel[l].forEach((n, i) => pos.set(n.id, { x, y: top + i * (nh + gapY) }));
    }
    top += blockH(b);
  }
  const H = top + 6;
  const edgeSvg = edges.map((e) => {
    const a = pos.get(e.from); const b = pos.get(e.to); if (!a || !b) return '';
    const ax = a.x + nw / 2; const ay = a.y + nh / 2; const bx = b.x + nw / 2; const by = b.y + nh / 2;
    const dx = bx - ax; const dy = by - ay; const len = Math.hypot(dx, dy) || 1;
    // leave and enter at the box borders
    const clip = (sign: number) => { const t = Math.min((nw / 2 + 2) / Math.abs(dx || 1e-9), (nh / 2 + 2) / Math.abs(dy || 1e-9), len); return { x: ax + (sign > 0 ? 0 : dx) + sign * (dx / len) * (t * len), y: ay + (sign > 0 ? 0 : dy) + sign * (dy / len) * (t * len) }; };
    const p = clip(1); const q = clip(-1);
    const label = e.label ? `<text x="${r1((p.x + q.x) / 2)}" y="${r1((p.y + q.y) / 2 - 6)}" text-anchor="middle" font-size="12" fill="${MUTED}" stroke="#ffffff" stroke-width="4" paint-order="stroke">${esc(e.label)}</text>` : '';
    return `<line x1="${r1(p.x)}" y1="${r1(p.y)}" x2="${r1(q.x)}" y2="${r1(q.y)}" stroke="${ACCENT}" stroke-width="2" marker-end="url(#ah)"/>${label}`;
  }).join('');
  const nodeSvg = nodes.map((n) => {
    const p = pos.get(n.id)!; const ls = wrap(n.label, 17, 2);
    return `<rect x="${r1(p.x)}" y="${r1(p.y)}" width="${nw}" height="${nh}" rx="8" fill="${TINT}" stroke="${EDGE}"/><text x="${r1(p.x + nw / 2)}" y="${r1(p.y + nh / 2 - (ls.length - 1) * 8 + 5)}" text-anchor="middle" font-size="14" font-weight="600" fill="${INK}">${tspans(ls, p.x + nw / 2, 17)}</text>`;
  }).join('');
  const defs = `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${ACCENT}"/></marker></defs>`;
  return frame(v, H, `${defs}${edgeSvg}${nodeSvg}`);
}

/* ------------------------------------ bars ------------------------------------ */

function barsSvg(v: ReadingVisual, lang: Lang) {
  const s = (v.series ?? []).slice(0, 8); const row = 46; const top = 18; const x0 = 232; const x1 = 560;
  const max = Math.max(1e-9, ...s.map((d) => Math.abs(d.value)));
  const H = top + s.length * row + 14;
  const body = s.map((d, i) => {
    const y = top + i * row; const w = Math.max(3, (Math.abs(d.value) / max) * (x1 - x0));
    const ls = wrap(d.label, 28, 2);
    return `<text x="${x0 - 14}" y="${r1(y + 20 - (ls.length - 1) * 7)}" text-anchor="end" font-size="14" fill="${INK}">${tspans(ls, x0 - 14, 16)}</text>`
      + `<path d="M${x0} ${y + 8} h${r1(w - 4)} a4 4 0 0 1 4 4 v10 a4 4 0 0 1 -4 4 h-${r1(w - 4)} z" fill="${ACCENT}"/>`
      + `<text class="val" x="${r1(x0 + w + 8)}" y="${y + 24}" font-size="14" font-weight="600" fill="${INK}">${esc((d.value < 0 ? '−' : '') + fmtValue(Math.abs(d.value), v.unit, lang))}</text>`;
  }).join('');
  return frame(v, H, `<line x1="${x0}" y1="${top}" x2="${x0}" y2="${H - 12}" stroke="${GRID}"/>${body}`);
}

/* ------------------------------------ line ------------------------------------ */

function lineSvg(v: ReadingVisual, lang: Lang) {
  const s = (v.series ?? []).slice(0, 12); const H = 250; const L = 66; const R = W - 40; const T = 34; const B = 188;
  const lo = Math.min(0, ...s.map((d) => d.value)); const hi = Math.max(1e-9, ...s.map((d) => d.value)); const span = hi - lo || 1;
  const px = (i: number) => (s.length > 1 ? L + (i * (R - L)) / (s.length - 1) : (L + R) / 2);
  const py = (val: number) => B - ((val - lo) / span) * (B - T);
  const grid = [0, 0.5, 1].map((f) => `<line x1="${L}" x2="${R}" y1="${r1(B - f * (B - T))}" y2="${r1(B - f * (B - T))}" stroke="${GRID}"/>`).join('');
  const yl = `<text x="${L - 8}" y="${B + 4}" text-anchor="end" font-size="12" fill="${MUTED}">${esc(fmtValue(lo, undefined, lang))}</text><text x="${L - 8}" y="${T + 4}" text-anchor="end" font-size="12" fill="${MUTED}">${esc(fmtValue(hi, undefined, lang))}</text>`;
  const path = s.map((d, i) => `${i ? 'L' : 'M'}${r1(px(i))} ${r1(py(d.value))}`).join(' ');
  const every = s.length > 8 ? 2 : 1;
  const pts = s.map((d, i) => `<circle cx="${r1(px(i))}" cy="${r1(py(d.value))}" r="4.5" fill="${ACCENT}" stroke="#ffffff" stroke-width="2"/>`
    + (i === 0 || i === s.length - 1 ? `<text class="val" x="${r1(px(i))}" y="${r1(py(d.value) - 12)}" text-anchor="${i === 0 ? 'start' : 'end'}" font-size="14" font-weight="600" fill="${INK}">${esc(fmtValue(d.value, v.unit, lang))}</text>` : '')
    + (i % every === 0 || i === s.length - 1 ? `<text x="${r1(px(i))}" y="${B + 24}" text-anchor="middle" font-size="12" fill="${MUTED}">${esc(wrap(d.label, 12, 1)[0] ?? '')}</text>` : '')).join('');
  return frame(v, H, `${grid}${yl}<path d="${path}" fill="none" stroke="${ACCENT}" stroke-width="2" stroke-linejoin="round"/>${pts}`);
}

/* ------------------------------------ steps ------------------------------------ */

function stepsSvg(v: ReadingVisual) {
  const s = (v.steps ?? []).slice(0, 8); const per = s.length > 4 ? Math.ceil(s.length / 2) : s.length;
  const bw = Math.min(160, (W - 40 - (per - 1) * 28) / per); const bh = 96; const gap = per > 1 ? (W - 40 - per * bw) / (per - 1) : 0;
  const rows = Math.ceil(s.length / per); const H = 24 + rows * (bh + 30) - 10;
  const body = s.map((t, i) => {
    const r = Math.floor(i / per); const c = i % per; const x = 20 + c * (bw + gap); const y = 20 + r * (bh + 30);
    const ls = wrap(t, Math.max(10, Math.floor(bw / 8.4)), 3);
    const arrow = c < per - 1 && i < s.length - 1 ? `<path d="M${r1(x + bw + 6)} ${y + bh / 2} h${r1(gap - 12)}" stroke="${ACCENT}" stroke-width="2" marker-end="url(#ah)"/>` : '';
    return `<rect x="${r1(x)}" y="${y}" width="${r1(bw)}" height="${bh}" rx="8" fill="${TINT}" stroke="${EDGE}"/>`
      + `<circle class="num" cx="${r1(x + 22)}" cy="${y + 22}" r="12" fill="${ACCENT}"/><text x="${r1(x + 22)}" y="${y + 27}" text-anchor="middle" font-size="13" font-weight="700" fill="#ffffff">${i + 1}</text>`
      + `<text x="${r1(x + 12)}" y="${y + 52}" font-size="13.5" fill="${INK}">${tspans(ls, x + 12, 16)}</text>${arrow}`;
  }).join('');
  return frame(v, H, `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${ACCENT}"/></marker></defs>${body}`);
}

/** The svg of a diagram, bars, line or steps picture; tables and admitted figures have none. */
export function renderFigureSvg(v: ReadingVisual, lang: Lang): string | null {
  if (v.kind === 'diagram' && v.diagram?.nodes.length) return diagramSvg(v);
  if (v.kind === 'bars' && v.series?.length) return barsSvg(v, lang);
  if (v.kind === 'line' && v.series?.length) return lineSvg(v, lang);
  if (v.kind === 'steps' && v.steps?.length) return stepsSvg(v);
  return null;
}

/* --------------------------------- markdown --------------------------------- */

const CAP: Record<Lang, { fig: string; tab: string }> = { id: { fig: 'Gambar', tab: 'Tabel' }, en: { fig: 'Figure', tab: 'Table' } };
const cell = (s: string) => String(s ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();

/** The Markdown of a picture: the image line and its caption (n is the figure number in the reading). */
export function figureMarkdown(v: ReadingVisual, n: number, lang: Lang) {
  return `![${v.alt.replace(/[\[\]]/g, '')}](figures/${v.file})\n\n*${CAP[lang].fig} ${n}. ${v.title}*`;
}
/** A table as a Markdown table with its caption line. */
export function tableMarkdown(v: ReadingVisual, n: number, lang: Lang) {
  const t = v.table!; const cols = Math.max(1, t.head.length);
  const row = (xs: string[]) => `| ${Array.from({ length: cols }, (_, i) => cell(xs[i] ?? '')).join(' | ')} |`;
  return `${row(t.head)}\n|${Array.from({ length: cols }, () => '---').join('|')}|\n${t.rows.map(row).join('\n')}\n\n*${CAP[lang].tab} ${n}. ${v.title}*`;
}

/** A visual from the writer's JSON, or null when it cannot be drawn (alt text and a caption are required). */
export function cleanVisual(raw: unknown, lang: 'id' | 'en' = 'id'): ReadingVisual | null {
  const r = raw as Record<string, any> | null; if (!r || typeof r !== 'object') return null;
  const kind = String(r.kind ?? '') as ReadingVisual['kind'];
  const after = String(r.after ?? '').replace(/^#+\s*/, '').trim(); const title = String(r.title ?? '').trim().slice(0, 140); const alt = String(r.alt ?? '').trim().slice(0, 300);
  if (!['diagram', 'table', 'bars', 'line', 'steps', 'figure'].includes(kind) || !after || !title || !alt) return null;
  const v: ReadingVisual = { after, kind, title, alt };
  if (kind === 'diagram') {
    const nodes = (Array.isArray(r.diagram?.nodes) ? r.diagram.nodes : []).slice(0, 6).map((n: any, i: number) => ({ id: String(n?.id ?? `n${i}`).slice(0, 20), label: String(n?.label ?? '').trim().slice(0, 40) })).filter((n: { label: string }) => n.label);
    const ids = new Set(nodes.map((n: { id: string }) => n.id));
    const edges = (Array.isArray(r.diagram?.edges) ? r.diagram.edges : []).map((e: any) => ({ from: String(e?.from ?? ''), to: String(e?.to ?? ''), ...(e?.label ? { label: String(e.label).slice(0, 28) } : {}) })).filter((e: { from: string; to: string }) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to).slice(0, 10);
    if (nodes.length < 2 || !edges.length) return null;
    v.diagram = { nodes, edges };
  } else if (kind === 'bars' || kind === 'line') {
    const series: Datum[] = (Array.isArray(r.series) ? r.series : []).filter((d: any) => /\d/.test(String(d?.value ?? '')) && String(d?.label ?? '').trim()).slice(0, kind === 'bars' ? 8 : 12).map((d: any) => ({ label: String(d.label).trim().slice(0, 40), value: parseAmount(d.value) }));
    if (series.length < 2) return null;
    const vals = series.map((d) => Math.abs(d.value)).filter((x) => x > 0);
    if (kind === 'bars' && vals.length >= 2 && Math.max(...vals) / Math.min(...vals) > 30) return null; // the small bar would be invisible
    const unit = r.unit ? String(r.unit).slice(0, 12) : '';
    // bars are drawn from zero: a value below zero turns the chart into a table with the same labels and values (QA 2026-12-07)
    if (kind === 'bars' && series.some((d) => d.value < 0)) {
      const num = (x: number) => Math.abs(x).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 2 });
      const show = (x: number) => `${x < 0 ? '-' : ''}${unit === 'Rp' ? 'Rp' : ''}${num(x)}${unit === '%' ? '%' : unit && unit !== 'Rp' ? ` ${unit}` : ''}`;
      return { after, kind: 'table', title, alt, table: { head: lang === 'id' ? ['Pos', 'Nilai'] : ['Item', 'Amount'], rows: series.map((d) => [d.label, show(d.value)]) } };
    }
    v.series = series; if (unit) v.unit = unit;
  } else if (kind === 'steps') {
    const steps = (Array.isArray(r.steps) ? r.steps : []).map((s: unknown) => String(s ?? '').trim().slice(0, 80)).filter(Boolean).slice(0, 8);
    if (steps.length < 2) return null;
    v.steps = steps;
  } else if (kind === 'table') {
    const head = (Array.isArray(r.table?.head) ? r.table.head : []).slice(0, 5).map(cell);
    const rows = (Array.isArray(r.table?.rows) ? r.table.rows : []).slice(0, 8).map((x: unknown) => (Array.isArray(x) ? x : []).slice(0, 5).map(cell));
    if (!head.length || !rows.length) return null;
    v.table = { head, rows };
  } else if (kind === 'figure') {
    if (!r.figureSourceId) return null;
    v.figureSourceId = String(r.figureSourceId);
  }
  return v;
}

/**
 * Puts each picture block into the reading: a concept map right under the heading "Yang akan Anda pelajari", any other
 * picture after the first paragraph of its section (context first, then the picture). A heading that is not found
 * puts the picture in the first concept section.
 */
export function insertVisuals(md: string, blocks: { heading: string; block: string }[]): string {
  const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  let lines = md.split('\n');
  for (const b of blocks) {
    let h = lines.findIndex((l) => /^##\s/.test(l) && flat(l.replace(/^##\s+/, '')) === flat(b.heading));
    if (h < 0) h = lines.findIndex((l) => /^##\s/.test(l) && !/^##\s*(yang akan anda pelajari|what you will learn)/i.test(l));
    if (h < 0) { lines = [...lines, '', b.block]; continue; }
    let end = lines.findIndex((l, i) => i > h && /^##\s/.test(l)); if (end < 0) end = lines.length;
    let at = h + 1;
    if (!/^##\s*(yang akan anda pelajari|what you will learn)/i.test(lines[h])) {
      // after the first paragraph: skip blank lines, then run to the next blank line
      let i = h + 1; while (i < end && !lines[i].trim()) i++;
      while (i < end && lines[i].trim()) i++;
      at = i;
    }
    lines.splice(at, 0, '', ...b.block.split('\n'), ...(lines[at]?.trim() ? [''] : []));
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n');
}
