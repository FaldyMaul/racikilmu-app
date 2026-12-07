/**
 * Student pages as self-contained HTML (pilot-feedback brief 08 §3.3). The same Markdown renderer as the app preview
 * (shared/mdrender.ts), inline CSS with readable defaults: 18 px text, 1.6 line height, left aligned, at most 72 characters per line.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import { mdProps } from '../shared/mdrender.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function renderMarkdown(md: string): string {
  return renderToStaticMarkup(createElement(ReactMarkdown, mdProps() as never, md));
}

const CSS = `body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:18px;line-height:1.6;color:#1b2430;background:#fff;margin:0;padding:24px 16px;text-align:left}
main{max-width:72ch;margin:0 auto}
h1{font-size:1.7em;line-height:1.25;margin:0 0 .6em}h2{font-size:1.3em;margin:1.6em 0 .4em}h3{font-size:1.1em}
p,li{margin:.6em 0}img{max-width:100%;height:auto;display:block;margin:1em 0}
table{border-collapse:collapse;width:100%;margin:1em 0;font-size:.95em}th,td{border:1px solid #c9d1da;padding:6px 10px;text-align:left;vertical-align:top}th{background:#eef2f6}
em{color:#44505f}nav{margin:0 0 1.2em;font-size:.9em}a{color:#1750a8}.doc-link{color:inherit}ol.items{padding-left:1.3em}ol.items li{margin:.7em 0}.min{color:#5a6675;font-size:.9em}`;

const shell = (lang: string, title: string, inner: string) => `<!doctype html>\n<html lang="${esc(lang)}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${esc(title)}</title>\n<style>${CSS}</style>\n</head>\n<body>\n<main>\n${inner}\n</main>\n</body>\n</html>\n`;

/** One item as a page. `back` is the relative link to the week's index. */
export function pagePage(o: { title: string; lang: 'id' | 'en'; md: string; back?: string }): string {
  const nav = o.back ? `<nav><a href="${esc(o.back)}">${o.lang === 'id' ? 'Kembali ke daftar pekan' : 'Back to the week'}</a></nav>\n` : '';
  return shell(o.lang, o.title, `${nav}${renderMarkdown(o.md)}`);
}
/** The week's list of items in the fixed order, with minutes. */
export function indexPage(o: { title: string; lang: 'id' | 'en'; items: { href: string; title: string; minutes?: number }[] }): string {
  const unit = o.lang === 'id' ? 'menit' : 'minutes';
  const li = o.items.map((i) => `<li><a href="${esc(i.href)}">${esc(i.title)}</a>${i.minutes ? ` <span class="min">· ${i.minutes} ${unit}</span>` : ''}</li>`).join('\n');
  return shell(o.lang, o.title, `<h1>${esc(o.title)}</h1>\n<ol class="items">\n${li}\n</ol>`);
}

/** A quiz as students see it before answering: questions and lettered options, no key, no feedback (the platform shows those after submitting). */
export function quizPageMd(qs: { text: string; options: { text: string }[] }[], title: string): string {
  return `# ${title}\n\n${qs.map((q, i) => `**${i + 1}. ${q.text}**\n\n${q.options.map((o, k) => `- ${String.fromCharCode(65 + k)}. ${o.text}`).join('\n')}`).join('\n\n')}\n`;
}
