import test from 'node:test';
import assert from 'node:assert/strict';
import { indexPage, pagePage, renderMarkdown } from './render.ts';
import { leftoverSymbols, visibleText } from '../shared/qc.ts';

const MD = '# Arus kas\n\nUang **masuk** dan keluar.\n\n![Peta konsep arus kas](figures/a.svg)\n\n*Gambar 1. Peta konsep*\n\n| Bulan | Kas |\n|---|---|\n| 1 | Rp12 juta |\n\n- satu\n- dua\n';

test('Markdown becomes real HTML: headings, bold, a table, a list and a picture with alt text', () => {
  const html = renderMarkdown(MD);
  assert.match(html, /<h1>Arus kas<\/h1>/); assert.match(html, /<strong>masuk<\/strong>/); assert.match(html, /<table>/); assert.match(html, /<li>satu<\/li>/);
  assert.match(html, /<img[^>]*src="figures\/a\.svg"[^>]*alt="Peta konsep arus kas"|<img[^>]*alt="Peta konsep arus kas"[^>]*src="figures\/a\.svg"/);
});
test('a rendered clean page shows no Markdown symbols', () => {
  const page = pagePage({ title: 'Arus kas', lang: 'id', md: MD, back: 'index.html' });
  assert.deepEqual(leftoverSymbols(visibleText(page)), []);
  assert.match(page, /<html lang="id">/); assert.match(page, /font-size:\s*18px/); assert.match(page, /line-height:\s*1\.6/); assert.match(page, /max-width:\s*72ch/);
});
test('raw LaTeX written by the AI stays visible in the page, so rendered_clean can catch it', () => {
  const page = pagePage({ title: 'T', lang: 'id', md: 'Rumus $$x^2$$ di sini.', back: 'index.html' });
  assert.ok(leftoverSymbols(visibleText(page)).includes('latex'));
});
test('the week index lists the items in order with their minutes', () => {
  const html = indexPage({ title: 'Pekan 1', lang: 'id', items: [{ href: '1_0-ringkasan.html', title: 'Ringkasan pekan', minutes: 5 }, { href: '1_1-bacaan.html', title: 'Bacaan', minutes: 20 }] });
  assert.ok(html.indexOf('Ringkasan pekan') < html.indexOf('Bacaan')); assert.match(html, /20 menit/);
});
