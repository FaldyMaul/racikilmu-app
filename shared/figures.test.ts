import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanVisual, figureMarkdown, insertVisuals, renderFigureSvg, tableMarkdown } from './figures.ts';
import type { ReadingVisual } from './course.ts';

const base = { after: 'Runway', title: 'Peta konsep', alt: 'Kas mengalir ke biaya' };
const diagram: ReadingVisual = { ...base, kind: 'diagram', diagram: { nodes: [{ id: 'a', label: 'Kas awal' }, { id: 'b', label: 'Burn rate bulanan' }, { id: 'c', label: 'Runway' }], edges: [{ from: 'a', to: 'c', label: 'dibagi' }, { from: 'b', to: 'c' }] } };

test('a diagram becomes an accessible static svg', () => {
  const svg = renderFigureSvg(diagram, 'id')!;
  assert.match(svg, /^<svg [^>]*viewBox="0 0 720 \d+"/);
  assert.match(svg, /<title[^>]*>Peta konsep<\/title>/);
  assert.match(svg, /<desc[^>]*>Kas mengalir ke biaya<\/desc>/);
  for (const t of ['Kas awal', 'Burn rate', 'Runway', 'dibagi']) assert.ok(svg.includes(t), t);
  assert.doesNotMatch(svg, /NaN|undefined|<animate|<script/);
});

test('a diagram with a cycle and a lone node still draws', () => {
  const v: ReadingVisual = { ...diagram, diagram: { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'z', label: 'Z' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }] } };
  assert.doesNotMatch(renderFigureSvg(v, 'en')!, /NaN/);
});

test('bars show the values with the unit and the language number format', () => {
  const v: ReadingVisual = { ...base, kind: 'bars', unit: 'Rp', series: [{ label: 'Kas awal', value: 120_000_000 }, { label: 'Kas akhir', value: 90_000_000 }] };
  const svg = renderFigureSvg(v, 'id')!;
  assert.ok(svg.includes('Rp120.000.000'), 'id format');
  assert.ok(renderFigureSvg(v, 'en')!.includes('Rp120,000,000'), 'en format');
  assert.doesNotMatch(svg, /NaN/);
});

test('a line chart labels only the first and last point', () => {
  const v: ReadingVisual = { ...base, kind: 'line', unit: 'juta', series: [1, 2, 3, 4, 5].map((i) => ({ label: `M${i}`, value: i * 10 })) };
  const svg = renderFigureSvg(v, 'id')!;
  assert.equal((svg.match(/class="val"/g) ?? []).length, 2);
  assert.doesNotMatch(svg, /NaN/);
});

test('steps are numbered boxes', () => {
  const svg = renderFigureSvg({ ...base, kind: 'steps', steps: ['Catat kas', 'Hitung burn rate', 'Bagi'] }, 'id')!;
  assert.ok(svg.includes('Hitung burn rate'));
  assert.equal((svg.match(/class="num"/g) ?? []).length, 3);
});

test('tables and admitted figures have no generated svg', () => {
  assert.equal(renderFigureSvg({ ...base, kind: 'table', table: { head: ['a'], rows: [['1']] } }, 'id'), null);
  assert.equal(renderFigureSvg({ ...base, kind: 'figure', figureSourceId: 'S1' }, 'id'), null);
});

test('a table is a markdown table with a caption', () => {
  const md = tableMarkdown({ ...base, kind: 'table', table: { head: ['Bulan', 'Kas'], rows: [['Jan', '120'], ['Feb', '100']] } }, 1, 'id');
  assert.match(md, /\| Bulan \| Kas \|\n\|---\|---\|\n\| Jan \| 120 \|/);
  assert.match(md, /\*Tabel 1\. Peta konsep\*$/);
});

test('an image block has alt text and a caption line', () => {
  const md = figureMarkdown({ ...diagram, file: 'r1-1.svg' }, 2, 'id');
  assert.equal(md, '![Kas mengalir ke biaya](figures/r1-1.svg)\n\n*Gambar 2. Peta konsep*');
});

test('cleanVisual keeps good data and drops what cannot be drawn', () => {
  assert.equal(cleanVisual({ ...base, kind: 'bars', series: [{ label: 'x', value: 'abc' }] }), null);
  assert.equal(cleanVisual({ ...base, kind: 'diagram', diagram: { nodes: [{ id: 'a', label: 'A' }], edges: [] } }), null);
  assert.equal(cleanVisual({ ...base, kind: 'steps', steps: ['satu'] }), null);
  const ok = cleanVisual({ ...base, kind: 'bars', unit: 'Rp', series: [{ label: 'x', value: '12,5' }, { label: 'y', value: 3 }] })!;
  assert.equal(ok.series![0].value, 12.5);
  assert.equal(cleanVisual({ kind: 'bars', series: [{ label: 'x', value: 1 }, { label: 'y', value: 2 }], after: 'A' }), null, 'alt and caption are required');
});

test('pictures go after the first paragraph of their section, and a concept map right after the heading', () => {
  const md = '# T\n\nBuka.\n\n## Yang akan Anda pelajari\n\n- a\n\n## Runway\n\nParagraf satu.\n\nParagraf dua.\n\n## Ringkasan\n\n- x\n';
  const out = insertVisuals(md, [{ heading: 'Runway', block: '![alt](figures/a.svg)\n\n*Gambar 1. cap*' }, { heading: 'Yang akan Anda pelajari', block: '![peta](figures/m.svg)\n\n*Gambar 2. peta*' }]);
  assert.ok(out.indexOf('Paragraf satu.') < out.indexOf('figures/a.svg') && out.indexOf('figures/a.svg') < out.indexOf('Paragraf dua.'));
  assert.ok(out.indexOf('## Yang akan Anda pelajari') < out.indexOf('figures/m.svg') && out.indexOf('figures/m.svg') < out.indexOf('- a'));
  assert.equal(insertVisuals(md, [{ heading: 'Tidak ada', block: 'x' }]).includes('x'), true, 'a heading that is not found: the picture goes at the end of the first concept section');
});

test('a bar chart whose bars differ more than 30 times is dropped (the small bar would be invisible)', () => {
  const mk = (a: number, b: number) => ({ after: 'x', kind: 'bars', title: 't', alt: 'a', series: [{ label: 'A', value: a }, { label: 'B', value: b }] });
  assert.equal(cleanVisual(mk(80_000, 25_000_000)), null);
  assert.ok(cleanVisual(mk(80, 400)));
});

test('a bar chart with a value below zero becomes a table with the same labels and values (QA 2026-12-07)', () => {
  const b = { after: 'Arus kas', title: 'Kas bulan ini', alt: 'Kas masuk dan keluar bulan ini.' };
  const id = cleanVisual({ ...b, kind: 'bars', unit: 'Rp', series: [{ label: 'Kas masuk', value: 30000000 }, { label: 'Kas keluar', value: -12500000 }] }, 'id')!;
  assert.equal(id.kind, 'table');
  assert.deepEqual(id.table, { head: ['Pos', 'Nilai'], rows: [['Kas masuk', 'Rp30.000.000'], ['Kas keluar', '-Rp12.500.000']] });
  const en = cleanVisual({ ...b, kind: 'bars', unit: '%', series: [{ label: 'Margin A', value: 12 }, { label: 'Margin B', value: -3.5 }] }, 'en')!;
  assert.deepEqual(en.table, { head: ['Item', 'Amount'], rows: [['Margin A', '12%'], ['Margin B', '-3.5%']] });
  assert.equal(cleanVisual({ ...b, kind: 'bars', unit: 'Rp', series: [{ label: 'a', value: 3 }, { label: 'b', value: 5 }] })!.kind, 'bars');
});
