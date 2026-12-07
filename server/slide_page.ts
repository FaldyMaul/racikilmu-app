/**
 * Builds one designed slide page (1920x1080 HTML) for a theme (design system + palette + motion).
 *
 * Every visual is time-driven: window.setTime(t) draws the exact frame at t, so the page can be
 * captured frame by frame (Hyperframes pattern). Motion uses Remotion-style springs.
 * Layout vocabulary benchmarked on the lecturer's HTML decks (kicker + accent headline, stat tiles with
 * waffles, flows with drawn arrows, hub diagrams, charts, tables) and the Module 10/11 case simulations
 * (evidence card, trap, metric race, 3D world, formula, transfer table).
 */
import type { CourseDoc, FrameworkDoc, Slide, SlideItem, SubtitleStyle, Theme, VideoDoc } from '../shared/course.ts';
import { contentBox, cueTimes, cueTimesBySentence, defaultLayout, itemsOf } from '../shared/video.ts';
import { DEFAULT_THEME, palette, SYSTEMS } from '../shared/themes.ts';
import { iconSvg } from './slides_html.ts';
import { RUNTIME, WORLD_HELPERS, blocksScript, diagramHtml, lookCss, svgBars, svgLine, whiteboardDefs } from './slide_looks.ts';
import { SCENE_LAYOUTS, caseSteps, scenePage } from './case_scene.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface PageInput {
  doc: CourseDoc; v: VideoDoc; s: Slide; dur: number; side: 'left' | 'right' | 'none'; subs: SubtitleStyle;
  fontsRel: string; vendorRel: string; theme?: Theme; framework?: FrameworkDoc; figureUrl?: string; pageNo: number; pages: number;
}

/** Reveal times (seconds): spread over the first 80 % of the speech. */
export function revealTimes(count: number, dur: number, from = 1.0) {
  if (!count) return [];
  const start = Math.min(from, dur * 0.12); const span = Math.max(0.6, dur * 0.8 - start);
  return Array.from({ length: count }, (_, i) => Math.round((start + (span * i) / count) * 100) / 100);
}
const fmt = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 1 }) : Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 10 ? 2 : 1).replace(/0$/, ''));
const decimals = (v: number) => (Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1);
/** A number that counts up from 0 at time `at` (lively) or appears (calm/still). */
const counter = (v: number, at: number, pre = '', suf = '') => `<span class="num-c" data-count="${v}" data-at="${at}" data-dec="${decimals(v)}" data-pre="${esc(pre)}" data-suf="${esc(suf)}">${v < 0 ? '−' : ''}${esc(pre)}${fmt(Math.abs(v))}${esc(suf)}</span>`;
/** "Rp juta" → prefix "Rp", suffix " juta"; "%" → suffix; "days" → suffix " days". */
const CUR = /^\s*(rupiah|rp\.?|idr|\$|€|£)/i;
const unitPre = (u?: string) => { const m = u?.match(CUR); return m ? (/^(rupiah|rp|idr)/i.test(m[1]) ? 'Rp' : m[1]) : ''; };
const unitSuf = (u?: string) => { if (!u) return ''; const rest = u.replace(CUR, '').trim(); return rest === u.trim() ? (u === '%' ? '%' : ` ${u}`) : rest ? ` ${rest}` : ''; };

/** Headline with the part after ":" or "—" in the accent colour (executive / midnight systems). */
function headline(title: string, accent: boolean) {
  const m = title.match(/^(.+?)([:—–-]\s+)(.+)$/);
  if (!accent || !m) return esc(title);
  return `${esc(m[1])}${esc(m[2].trim())} <em>${esc(m[3])}</em>`;
}
const DEFAULT_EYEBROW: Record<string, string> = {
  chart: 'The data', statgrid: 'Key numbers', stat: 'Key number', flow: 'How it works', hub: 'The big picture', matrix: 'Two dimensions', timeline: 'Over time',
  before_after: 'What changes', framework: 'Framework', figure: 'From the literature', evidence: 'Case evidence', trap: 'Common trap', race: 'Head to head',
  world3d: 'The data in 3D', formula: 'The calculation', table: 'Apply it', compare: 'Compare', steps: 'Step by step', cards: 'Key ideas', bullets: 'Key idea', quote: 'Remember', summary: 'Takeaways',
};

export function slidePage(p: PageInput): string {
  const { doc, v, s, dur, side, subs, fontsRel, vendorRel } = p;
  // worked examples in the "Living 3D scene" look have their own page (server/case_scene.ts)
  if (s.block === 'case' && s.caseLook === 'scene' && SCENE_LAYOUTS.includes(s.layout ?? '')) return scenePage({ ...p, steps: caseSteps(v.slides, s) });
  const theme = p.theme ?? DEFAULT_THEME;
  const pal = palette(theme.palette);
  const sys = theme.system; const dark = !!SYSTEMS.find((x) => x.id === sys)?.dark;
  const box = contentBox(side, subs);
  const layout = s.layout ?? defaultLayout(s);
  const items = itemsOf(s);
  const accentHead = sys === 'executive' || sys === 'midnight';
  const W0 = 1150; const scale = Math.min(1, box.w / W0) * (box.h < 760 ? 0.92 : 1);
  const series = s.chart?.series ?? [];
  /** Reveal times: when the narration mentions each part (labels given), else evenly spread. */
  const n = (k: number, labels?: string[]) => (labels && labels.length === k ? cueTimesBySentence(labels, s.lines, s.times, dur, s.narration) : revealTimes(k, dur));
  // comparisons and 3D charts inside a "Living 3D scene" example use the 3D-world look of this page
  const look = s.block === 'case' ? (s.caseLook === 'scene' ? 'world3d' : s.caseLook ?? 'motion') : undefined;
  const stageW = box.w / scale; const stageH = box.h / scale;

  let body = ''; let extraHead = ''; let world = '';
  const pre = unitPre(s.chart?.unit); const suf = unitSuf(s.chart?.unit);
  /** A 3D world (columns) or a block world (towers of blocks) for a worked-example scene; top = HTML above it. */
  const world3dOf = (ser: { label: string; value: number; note?: string }[], times: number[], top = '') => {
    const h = top ? 540 : 640;
    body = `${top}<div class="world"><canvas id="gl" width="${Math.round(stageW * 1.25)}" height="${Math.round(h * 1.25)}" style="height:${h}px"></canvas><div class="w-labels" id="wl"></div>${look === 'blocks' ? '<div class="wlegend" id="wlegend"></div>' : ''}${s.chart?.source ? `<p class="src rv" data-at="0.5">Source: ${esc(s.chart.source)}</p>` : ''}</div>`;
    world = look === 'blocks' ? blocksScript(ser, times, pre, suf, dur, pal.accent, pal.primary, pal.bad) : worldScript(ser, pre, suf, dur, pal.primary, pal.accent, pal.soft, dark, pal.bad, times);
    extraHead = `<script src="${vendorRel}/three.min.js"></script>`;
  };
  const card = (it: SlideItem, i: number, at: number, cls = 'card') =>
    `<section class="${cls} rv hl" data-at="${at}" data-i="${i}"><span class="ci">${iconSvg(it.icon, 46, 'var(--primary)')}</span><b>${esc(it.title)}</b>${it.text ? `<p>${esc(it.text)}</p>` : ''}</section>`;

  switch (layout) {
    case 'title': {
      body = `<div class="titleslide"><div class="kicker rv" data-at="0">${esc(s.eyebrow || `${doc.title} · Week ${v.week}`)}</div>
        <h1 class="big rv" data-at="0.2">${headline(s.title, accentHead)}</h1><span class="bar big-bar rv" data-at="0.4"></span>
        ${s.bullets[0] ? `<p class="lead rv" data-at="0.6">${esc(s.bullets[0])}</p>` : ''}</div>
        <div class="tiles" aria-hidden="true">${Array.from({ length: 6 }, (_, i) => `<i class="t t${i} rv" data-at="${0.3 + i * 0.12}"></i>`).join('')}</div>`;
      break;
    }
    case 'stat': {
      const val = Number(String(s.stat?.value ?? '').replace(/[^\d.,-]/g, '').replace(/,/g, ''));
      const shown = Number.isFinite(val) && /\d/.test(s.stat?.value ?? '') ? counter(val, n(1)[0], (s.stat!.value.match(/^[^\d-]*/)?.[0] ?? ''), (s.stat!.value.match(/[^\d.,]*$/)?.[0] ?? '')) : esc(s.stat?.value);
      body = `<div class="stat rv hl" data-at="${n(1)[0]}" data-i="0"><div class="num">${shown}</div><div class="lbl">${esc(s.stat?.label)}</div>
        ${s.bullets.length ? `<ul class="plain">${s.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}</div>`;
      break;
    }
    case 'quote': body = `<blockquote class="quote rv hl" data-at="${n(1)[0]}" data-i="0"><span class="qm">“</span>${esc(s.bullets[0] ?? s.teachingJob)}</blockquote>`; break;
    case 'summary': {
      const t = n(items.length, items.map((x) => x.title));
      body = `<ul class="checks">${items.map((it, i) => `<li class="rv hl" data-at="${t[i]}" data-i="${i}"><span class="ck">${iconSvg('circle-check', 40, 'var(--good)')}</span><span><b>${esc(it.title)}</b>${it.text ? `<em>${esc(it.text)}</em>` : ''}</span></li>`).join('')}</ul>`;
      break;
    }
    case 'steps': {
      const t = n(items.length, items.map((x) => x.title));
      body = `<ol class="steps n${items.length}">${items.map((it, i) => `<li class="rv hl" data-at="${t[i]}" data-i="${i}"><span class="srow"><span class="sn">${i + 1}</span><span class="si">${iconSvg(it.icon, 40, 'var(--primary)')}</span></span><b>${esc(it.title)}</b>${it.text ? `<em>${esc(it.text)}</em>` : ''}</li>`).join('')}</ol>`;
      break;
    }
    case 'compare': case 'before_after': {
      const [a, b] = [items[0] ?? { icon: 'circle-x', title: '', text: '' }, items[1] ?? { icon: 'circle-check', title: '', text: '' }];
      const t = n(2, [a.title, b.title]); const ba = layout === 'before_after';
      body = `<div class="compare ${ba ? 'ba' : ''}"><section class="col a rv hl" data-at="${t[0]}" data-i="0">${ba ? '<span class="tag bad">Before</span>' : ''}<span class="ci">${iconSvg(a.icon, 50, 'var(--bad)')}</span><b>${esc(a.title)}</b><p>${esc(a.text)}</p></section>
        ${ba ? `<svg class="arrow" viewBox="0 0 120 60"><path class="dr" data-draw data-at="${t[1] - 0.4}" pathLength="1" d="M8 30 H104" /><path class="dr" data-draw data-at="${t[1] - 0.1}" pathLength="1" d="M92 16 L108 30 L92 44" /></svg>` : `<div class="vs rv" data-at="${t[0]}">vs</div>`}
        <section class="col b rv hl" data-at="${t[1]}" data-i="1">${ba ? '<span class="tag good">After</span>' : ''}<span class="ci">${iconSvg(b.icon, 50, 'var(--good)')}</span><b>${esc(b.title)}</b><p>${esc(b.text)}</p></section></div>`;
      break;
    }
    case 'chart': body = chartHtml(s, dur, stageW); break;
    case 'diagram': body = s.diagram?.nodes.length ? diagramHtml(s.diagram, n(s.diagram.nodes.length, s.diagram.nodes.map((x) => x.label)), stageW, Math.max(440, Math.min(700, stageH - 230))) : '<p class="lead">Add the ideas and arrows of this diagram.</p>'; break;
    case 'statgrid': {
      const t = n(series.length, series.map((d) => d.label));
      body = `<div class="tiles-grid n${series.length}">${series.map((d, i) => `<section class="tile rv hl" data-at="${t[i]}" data-i="${i}"><div class="t-num">${counter(d.value, t[i], unitPre(s.chart?.unit), unitSuf(s.chart?.unit))}</div><div class="t-lbl">${esc(d.label)}</div>
        ${s.chart?.unit === '%' && d.value <= 100 ? `<div class="waffle">${Array.from({ length: 50 }, (_, k) => `<i class="${k < Math.round(d.value / 2) ? 'on' : ''}" data-grow data-at="${t[i] + k * 0.012}"></i>`).join('')}</div>` : ''}
        ${d.note ? `<div class="t-note">${esc(d.note)}</div>` : ''}</section>`).join('')}</div>${s.chart?.source ? `<p class="src rv" data-at="${t[0]}">Source: ${esc(s.chart.source)}</p>` : ''}`;
      break;
    }
    case 'flow': {
      const t = n(items.length, items.map((x) => x.title));
      body = `<div class="flow n${items.length}">${items.map((it, i) => `${i ? `<svg class="farrow" viewBox="0 0 70 40"><path class="dr" data-draw data-at="${t[i] - 0.35}" pathLength="1" d="M4 20 H58 M48 10 L60 20 L48 30"/><path id="fa${i}" class="fa-track" d="M2 20 H60"/><circle class="fdot" r="6" data-flow="fa${i}" data-at="${t[i] - 0.15}"/></svg>` : ''}
        <section class="fbox rv hl" data-at="${t[i]}" data-i="${i}"><span class="fn">${i + 1}</span><span class="ci">${iconSvg(it.icon, 40, 'var(--primary)')}</span><b>${esc(it.title)}</b>${it.text ? `<p>${esc(it.text)}</p>` : ''}</section>`).join('')}</div>`;
      break;
    }
    case 'hub': body = hubHtml(s.stat?.label || s.bullets[0] || s.title, items.map((x) => ({ label: x.title, en: x.text, icon: x.icon })), dur, s.narration); break;
    case 'matrix': {
      const t = n(4);
      body = `<div class="matrix"><div class="ax ay">${esc(s.bullets[1] ?? '')}</div><div class="mgrid">${[0, 1, 2, 3].map((i) => { const it = items[i] ?? { icon: 'lightbulb', title: '', text: '' }; return `<section class="q q${i} rv hl" data-at="${t[i]}" data-i="${i}"><b>${esc(it.title)}</b><p>${esc(it.text)}</p></section>`; }).join('')}</div><div class="ax axx">${esc(s.bullets[0] ?? '')}</div></div>`;
      break;
    }
    case 'timeline': {
      const t = n(items.length, items.map((x) => x.title));
      body = `<div class="tline"><svg class="tl-line" viewBox="0 0 1000 10" preserveAspectRatio="none"><path class="dr" data-draw data-at="${t[0] - 0.4}" pathLength="1" d="M0 5 H1000"/></svg>
        <div class="tl-items n${items.length}">${items.map((it, i) => `<section class="tli rv hl" data-at="${t[i]}" data-i="${i}"><span class="dot"></span><b>${esc(it.title)}</b>${it.text ? `<p>${esc(it.text)}</p>` : ''}</section>`).join('')}</div></div>`;
      break;
    }
    case 'framework': body = p.framework ? frameworkHtml(p.framework, dur) : `<p class="lead">Choose a framework for this slide.</p>`; break;
    case 'figure': body = p.figureUrl ? `<figure class="fig rv" data-at="0.4"><img src="${esc(p.figureUrl)}" alt=""/><figcaption>${esc(s.bullets[0] ?? '')}</figcaption></figure>` : `<p class="lead">Choose a figure from your references.</p>`; break;
    case 'evidence': {
      const t = n(series.length + 1, ['', ...series.map((d) => d.label)]);
      const head = `<div class="ev-head"><span class="ev-tag">${esc(s.caseTitle || s.eyebrow || 'Case')}</span>${s.chart?.source ? `<span class="ev-src">${esc(s.chart.source)}</span>` : ''}</div>`;
      if (look === 'world3d' || look === 'blocks') { world3dOf(series, t.slice(1), `<section class="evid slim rv" data-at="0.2">${head}</section>`); break; }
      body = `<section class="evid rv" data-at="0.2">${head}
        <div class="ev-tiles n${series.length}">${series.map((d, i) => `<div class="ev-tile rv hl" data-at="${t[i + 1]}" data-i="${i}"><div class="t-num fit1">${counter(d.value, t[i + 1], unitPre(s.chart?.unit), unitSuf(s.chart?.unit))}</div><div class="t-lbl">${esc(d.label)}</div>${d.note ? `<div class="t-note">${esc(d.note)}</div>` : ''}</div>`).join('')}</div>
        ${s.bullets[0] ? `<p class="ev-line rv" data-at="${t[t.length - 1]}">${esc(s.bullets[0])}</p>` : ''}</section>`;
      break;
    }
    case 'trap': {
      const t = n(2);
      body = `<div class="trap${look === 'world3d' ? ' tilt3d' : ''}" data-at="0.2"><section class="myth rv" data-at="${t[0]}"><span class="tag bad">${iconSvg('triangle-alert', 26, 'currentColor')} Common belief</span><p class="strike" data-strike data-at="${t[1] - 0.6}">${esc(s.trap?.myth)}</p></section>
        <section class="real rv hl" data-at="${t[1]}" data-i="0"><span class="tag good">${iconSvg('circle-check', 26, 'currentColor')} What the evidence shows</span><p>${esc(s.trap?.reality)}</p></section></div>`;
      break;
    }
    case 'race': {
      const t = n(series.length, series.map((d) => d.label));
      if (look === 'world3d' || look === 'blocks') { world3dOf(series, t); break; }
      const max = Math.max(1e-9, ...series.map((d) => Math.abs(d.value)));
      body = `<div class="race">${series.map((d, i) => `<div class="lane rv ${/best|win|lowest|highest|terbaik/i.test(d.note ?? '') ? 'win' : ''}" data-at="${t[i]}"><span class="ln">${esc(d.label)}${d.note && !/best|win/i.test(d.note) ? `<small>${esc(d.note)}</small>` : ''}</span><span class="track"><i class="barh" data-grow data-at="${t[i]}" style="--w:${(Math.abs(d.value) / max) * 100}%"></i></span><span class="lv fit1">${counter(d.value, t[i], unitPre(s.chart?.unit), unitSuf(s.chart?.unit))}</span></div>`).join('')}</div>
        ${s.chart?.source ? `<p class="src rv" data-at="${t[0]}">Source: ${esc(s.chart.source)}</p>` : ''}`;
      break;
    }
    case 'world3d': {
      const t = n(series.length, series.map((d) => d.label));
      if (look === 'whiteboard') {
        const max = Math.max(1e-9, ...series.map((d) => Math.abs(d.value)));
        body = `<div class="bars n${series.length}">${series.map((d, i) => `<div class="bcol rv hl" data-at="${t[i]}" data-i="${i}"><span class="bv fit1">${counter(d.value, t[i], unitPre(s.chart?.unit), unitSuf(s.chart?.unit))}</span><span class="bwrap"><i class="bar-v" data-grow data-at="${t[i]}" style="--h:${(Math.abs(d.value) / max) * 100}%"></i></span><span class="bl">${esc(d.label)}</span></div>`).join('')}</div>${s.chart?.source ? `<p class="src rv" data-at="0.5">Source: ${esc(s.chart.source)}</p>` : ''}`;
        break;
      }
      world3dOf(series, t);
      break;
    }
    case 'formula': {
      const parts = s.formula?.parts ?? []; const t = n(parts.length + 1, [...parts.map((p) => p.label), s.formula?.result.label ?? '']);
      const op = { '+': '+', '-': '−', x: '×', '/': '÷' }[s.formula?.op ?? 'x'];
      // in a sum, a negative part is shown as "− 15,000,000" (taken away), not "+ −15,000,000"
      const plus = s.formula?.op === '+';
      const opAt = (i: number) => (plus && (parts[i]?.value ?? 0) < 0 ? '−' : op);
      const shown = (v: number) => (plus ? Math.abs(v) : v);
      if (look === 'world3d' || look === 'blocks') {
        const line = `<div class="formula-line rv" data-at="0.3">${parts.map((d, i) => `${i ? `<span class="op-s">${opAt(i)}</span>` : d.value < 0 && plus ? '<span class="op-s">−</span>' : ''}<span class="rv" data-at="${t[i]}">${esc(d.label)}</span>`).join('')}<span class="op-s">=</span><span class="rv res" data-at="${t[parts.length]}">${esc(s.formula?.result.label)}</span></div>`;
        world3dOf([...parts, { label: s.formula?.result.label ?? 'Result', value: s.formula?.result.value ?? 0, note: 'result' }], t, line);
        break;
      }
      body = `<div class="formula">${parts.map((d, i) => `${i ? `<span class="op rv" data-at="${t[i]}">${opAt(i)}</span>` : d.value < 0 && plus ? `<span class="op rv" data-at="${t[i]}">−</span>` : ''}<section class="fpart rv hl" data-at="${t[i]}" data-i="${i}"><div class="t-num fit1">${counter(shown(d.value), t[i])}</div><div class="t-lbl">${esc(d.label)}</div></section>`).join('')}
        <span class="op eq rv" data-at="${t[parts.length]}">=</span><section class="fpart res rv hl" data-at="${t[parts.length]}" data-i="${parts.length}"><div class="t-num fit1">${counter(s.formula?.result.value ?? 0, t[parts.length])}</div><div class="t-lbl">${esc(s.formula?.result.label)}</div></section></div>
        ${s.bullets[0] ? `<p class="ev-line rv" data-at="${t[parts.length]}">${esc(s.bullets[0])}</p>` : ''}`;
      break;
    }
    case 'table': {
      const rows = s.table?.rows ?? []; const t = n(rows.length, rows.map((r) => r[0] ?? ''));
      body = `<table class="dtable${look === 'world3d' ? ' tilt3d' : ''}" data-at="0.2"><thead class="rv" data-at="0.3"><tr>${(s.table?.head ?? []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="rv hl" data-at="${t[i]}" data-i="${i}">${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      break;
    }
    case 'cards': {
      const t = n(items.length, items.map((x) => x.title));
      body = `<div class="cards n${items.length}">${items.map((it, i) => card(it, i, t[i])).join('')}</div>`;
      break;
    }
    default: {
      const t = n(items.length, items.map((x) => x.title));
      body = `<ul class="bullets">${items.map((it, i) => `<li class="rv hl" data-at="${t[i]}" data-i="${i}"><span class="bi">${iconSvg(it.icon, 36, 'var(--primary)')}</span><span><b>${esc(it.title)}</b>${it.text ? `<em>${esc(it.text)}</em>` : ''}</span></li>`).join('')}</ul>`;
    }
  }

  const eyebrow = s.eyebrow || (s.block === 'case' && s.caseTitle ? s.caseTitle : DEFAULT_EYEBROW[layout] ?? '');
  const head = layout === 'title' ? '' : `<header class="head rv" data-at="0">${sys !== 'atelier' && eyebrow ? `<div class="kick"><i></i>${esc(eyebrow)}</div>` : ''}<h1>${headline(s.title, accentHead)}</h1>${sys === 'atelier' ? '<span class="bar"></span>' : ''}</header>`;
  const foot = sys === 'atelier' || layout === 'title' ? '' : `<div class="foot" style="${subs.burnIn && subs.y >= 540 ? 'top:22px' : 'bottom:22px'}"><span>${esc(doc.title)} · Week ${v.week}</span><span>${String(p.pageNo).padStart(2, '0')} / ${String(p.pages).padStart(2, '0')}</span></div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(s.title)}</title>${extraHead}
<style>${css(pal, sys, dark, box, scale, side).split("FONTSREL/").join(fontsRel + "/")}${lookCss(look, pal.accent)}</style></head>
<body class="sys-${sys} ${dark ? 'dark' : ''} lay-${layout} ${s.block === 'case' ? 'case' : ''}${look ? ` look-${look}` : ''}" data-look="${look ?? ''}">
${sys === 'executive' ? '<i class="orb" aria-hidden="true"></i>' : ''}${sys === 'midnight' ? '<i class="glow" aria-hidden="true"></i>' : ''}
${look === 'whiteboard' ? whiteboardDefs(pal.accent) : ''}${look === 'blocks' ? '<i class="cloud" style="left:1240px;top:90px;width:120px"></i><i class="cloud" style="left:420px;top:150px;width:90px"></i>' : ''}
<main class="stage">${head}<div class="body">${body}</div></main>${foot}
<script>
const D=${JSON.stringify(dur)},MOTION=${JSON.stringify(theme.motion)};
window.RENDER_CONFIG={durationSec:D,fps:25};
const q=(s)=>[...document.querySelectorAll(s)];
const els=q('.rv'),hls=q('.hl'),grows=q('[data-grow]'),counts=q('[data-count]'),draws=q('[data-draw]'),strikes=q('[data-strike]');
const clamp=(x)=>Math.max(0,Math.min(1,x));
const ease=(p)=>1-Math.pow(1-p,3);
// Remotion-style spring (damping ~12, mass 1): fast rise, small overshoot, settles at 1.
const spring=(p)=>p<=0?0:p>=1?1:1-Math.exp(-6.5*p)*Math.cos(9.5*p);
const move=(p)=>MOTION==='still'?(p>0?1:0):MOTION==='lively'?spring(p):ease(p);
const dur=MOTION==='lively'?0.75:0.5;
window.setTime=function(t){
  window.__t=t;
  for(const e of els){const p=clamp((t-+e.dataset.at)/dur);const k=move(p);e.style.opacity=MOTION==='still'?(p>0?1:0):Math.min(1,ease(p)*1.2);e.style.transform=MOTION==='still'?'none':'translateY('+((1-k)*(MOTION==='lively'?26:16))+'px)'+(MOTION==='lively'?' scale('+(0.96+0.04*k)+')':'');}
  for(const e of grows){const p=clamp((t-+e.dataset.at)/0.9);e.style.setProperty('--p',String(MOTION==='still'?(p>0?1:0):MOTION==='lively'?spring(p):ease(p)));}
  for(const e of counts){const p=clamp((t-+e.dataset.at)/1.1);const v=+e.dataset.count*(MOTION==='lively'?ease(p):(p>0?1:0));const d=+e.dataset.dec;const a=Math.abs(v);e.textContent=(v<0?'−':'')+e.dataset.pre+(Math.abs(+e.dataset.count)>=1000?a.toLocaleString('en-US',{maximumFractionDigits:d?1:0}):a.toFixed(d))+e.dataset.suf;}
  for(const e of draws){const p=clamp((t-+e.dataset.at)/0.6);e.style.strokeDashoffset=String(1-(MOTION==='still'?(p>0?1:0):ease(p)));}
  for(const e of strikes){const p=clamp((t-+e.dataset.at)/0.6);e.style.setProperty('--s',String(ease(p)));}
  let cur=-1;for(const e of hls){if(t>=+e.dataset.at)cur=+e.dataset.i;}
  for(const e of hls){const on=+e.dataset.i===cur&&hls.length>1&&window.__ring!==false;const p=on?clamp((t-+e.dataset.at)/0.35):0;e.style.setProperty('--ring',String(p));e.style.setProperty('--dim',String(window.__ring!==false&&hls.length>1&&cur>=0&&+e.dataset.i<cur?clamp((t-+hls[cur].dataset.at)/0.35):0));}
  if(window.__world)window.__world(t);
};
${world}
${RUNTIME}
window.seekToFrame=function(f,fps){window.setTime(f/(fps||25));};
const qs=new URLSearchParams(location.search);if(!qs.has('t'))window.__ring=false;
const T0=qs.has('t')?+qs.get('t'):D;
// measure at the final state (longest numbers), shrink what does not fit, then show the asked time
window.setTime(D);fitAll();window.setTime(T0);
document.fonts.ready.then(()=>{const keep=window.__t??T0;window.setTime(D);fitAll();window.setTime(keep);window.__ready=true;});
</script></body></html>`;
}

/* --------------------------------- pieces --------------------------------- */

function chartHtml(s: Slide, dur: number, stageW = 1150) {
  const c = s.chart; const series = c?.series ?? [];
  if (!series.length) return '<p class="lead">Add the values for this chart.</p>';
  const t = cueTimes(series.map((d) => d.label), s.narration, dur);
  const pre = unitPre(c?.unit); const suf = unitSuf(c?.unit);
  let inner = '';
  if (c?.type === 'line') inner = svgLine(series, t, pre, suf, Math.round(stageW), 560);
  else if (c?.type === 'donut') {
    const total = series.reduce((a, d) => a + Math.abs(d.value), 0) || 1; let acc = 0;
    const cols = ['var(--primary)', 'var(--accent)', 'var(--secondary)', 'var(--good)', 'var(--warm2)', 'var(--soft2)'];
    const big = series.reduce((bi, d, i) => (Math.abs(d.value) > Math.abs(series[bi].value) ? i : bi), 0);
    inner = `<div class="donut"><div class="dwrap"><svg viewBox="0 0 200 200">${series.map((d, i) => { const f = Math.abs(d.value) / total; const seg = `<circle class="dseg" r="70" cx="100" cy="100" pathLength="1" stroke="${cols[i % cols.length]}" style="stroke-dasharray:calc(${f} * var(--p,1)) 1;stroke-dashoffset:${-acc}" data-grow data-at="${t[i]}"/>`; acc += f; return seg; }).join('')}</svg>
      <div class="dcenter rv" data-at="${t[big]}"><b class="fit1">${esc(pre + fmt(series[big].value) + suf)}</b><span>${esc(series[big].label)}</span></div></div>
      <ul class="legend">${series.map((d, i) => `<li class="rv hl" data-at="${t[i]}" data-i="${i}"><i style="background:${cols[i % cols.length]}"></i><b>${counter(d.value, t[i], pre, suf)}</b><span>${esc(d.label)}</span></li>`).join('')}</ul></div>`;
  } else inner = svgBars(series, t, pre, suf, Math.round(stageW), 600);
  return `${inner}${c?.source ? `<p class="src rv" data-at="${t[0]}">Source: ${esc(c.source)}</p>` : ''}`;
}

function hubHtml(core: string, parts: { label: string; en?: string; icon?: string; group?: string }[], dur: number, narration = '') {
  const t = cueTimes(parts.map((x) => x.label), narration, dur); const R = 300; const cx = 560; const cy = 330;
  const pos = parts.map((_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / parts.length; return [cx + R * 1.35 * Math.cos(a), cy + R * 0.95 * Math.sin(a)]; });
  return `<div class="hub"><svg class="hub-lines" viewBox="0 0 1120 660">${pos.map((p, i) => `<path class="dr" data-draw data-at="${t[i] - 0.3}" pathLength="1" d="M${cx} ${cy} L${p[0]} ${p[1]}"/>`).join('')}</svg>
    <div class="at" style="left:${cx}px;top:${cy}px"><div class="hub-core rv" data-at="0.4">${esc(core)}</div></div>
    ${parts.map((x, i) => `<div class="at" style="left:${pos[i][0]}px;top:${pos[i][1]}px"><div class="hub-node rv hl ${x.group ? `g-${esc(x.group).replace(/\W+/g, '').toLowerCase()}` : ''}" data-at="${t[i]}" data-i="${i}">${x.icon ? iconSvg(x.icon, 30, 'var(--primary)') : ''}<b>${esc(x.label)}</b>${x.en && x.en !== x.label ? `<em>${esc(x.en)}</em>` : ''}</div></div>`).join('')}</div>`;
}

/** Redraw a framework from its exact element list (never an AI picture of it). */
function frameworkHtml(fw: FrameworkDoc, dur: number) {
  const el = fw.elements; const t = revealTimes(el.length, dur);
  const lbl = (e: FrameworkDoc['elements'][number]) => `<b>${esc(e.label)}</b>${e.en && e.en.toLowerCase() !== e.label.toLowerCase() ? `<em>${esc(e.en)}</em>` : ''}`;
  const cite = `<p class="cite rv" data-at="0.6">${fw.display === 'MODULE_OWN' ? '' : 'Redrawn from '}${esc(fw.source)}${fw.verified ? '' : ' · not yet checked by the lecturer'}</p>`;
  let g = '';
  switch (fw.layout) {
    case 'hub': return hubHtml(fw.hub || fw.name, el, dur) + cite;
    case 'chain': case 'lanes': case 'list':
      g = `<div class="flow n${el.length} ${fw.layout}">${el.map((e, i) => `${i && fw.layout === 'chain' ? `<svg class="farrow" viewBox="0 0 70 40"><path class="dr" data-draw data-at="${t[i] - 0.35}" pathLength="1" d="M4 20 H58 M48 10 L60 20 L48 30"/></svg>` : ''}<section class="fbox rv hl" data-at="${t[i]}" data-i="${i}"><span class="fn">${i + 1}</span>${lbl(e)}</section>`).join('')}</div>`; break;
    case 'cycle': {
      const R = 250; const cx = 560; const cy = 320;
      g = `<div class="hub cycle"><svg class="hub-lines" viewBox="0 0 1120 660"><circle class="dr" data-draw data-at="0.3" pathLength="1" cx="${cx}" cy="${cy}" r="${R}" /></svg>${fw.hub ? `<div class="at" style="left:${cx}px;top:${cy}px"><div class="hub-core rv" data-at="0.4">${esc(fw.hub)}</div></div>` : ''}
        ${el.map((e, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / el.length; return `<div class="at" style="left:${cx + R * Math.cos(a)}px;top:${cy + R * Math.sin(a)}px"><div class="hub-node rv hl" data-at="${t[i]}" data-i="${i}"><span class="fn">${i + 1}</span>${lbl(e)}</div></div>`; }).join('')}</div>`; break;
    }
    case 'pyramid':
      g = `<div class="pyr">${el.map((e, i) => `<section class="lvl rv hl" data-at="${t[i]}" data-i="${i}" style="width:${40 + (i * 60) / Math.max(1, el.length - 1)}%">${lbl(e)}</section>`).join('')}</div>`; break;
    case 'matrix': case 'diamond':
      g = `<div class="mgrid fw ${fw.layout}">${el.slice(0, 4).map((e, i) => `<section class="q q${i} rv hl" data-at="${t[i]}" data-i="${i}">${lbl(e)}</section>`).join('')}</div>`; break;
    case 'formula':
      g = `<div class="fw-formula"><div class="fx rv" data-at="0.4">${esc(fw.formula ?? fw.name)}</div><dl>${el.map((e, i) => `<div class="rv hl" data-at="${t[i]}" data-i="${i}"><dt>${esc(e.label)}</dt><dd>${esc(e.en ?? '')}</dd></div>`).join('')}</dl></div>`; break;
    default: { // grid / groups
      if (el.every((e) => !e.group)) {
        g = `<div class="cards n${Math.min(el.length, 4) === 4 ? 4 : el.length >= 3 ? 3 : 2} fw-tiles">${el.map((e, i) => `<section class="card rv hl" data-at="${t[i]}" data-i="${i}"><span class="sn">${i + 1}</span>${lbl(e)}</section>`).join('')}</div>`;
        break;
      }
      const groups = [...new Set(el.map((e) => e.group ?? ''))];
      g = `<div class="fw-groups n${groups.length}">${groups.map((gr) => `<section class="grp">${gr ? `<h3>${esc(gr)}</h3>` : ''}<div class="gitems">${el.map((e, i) => (e.group ?? '') === gr ? `<div class="gi rv hl" data-at="${t[i]}" data-i="${i}">${lbl(e)}</div>` : '').join('')}</div></section>`).join('')}</div>`;
    }
  }
  return g + cite;
}

/** three.js world: values as a row of 3D blocks on a grid, growing in turn while the camera drifts. */
function worldScript(series: { label: string; value: number; note?: string }[], pre: string, suf: string, dur: number, primary: string, accent: string, soft: string, dark: boolean, bad: string, times?: number[]) {
  const data = JSON.stringify(series.map((d, i) => ({ l: d.label, v: Math.abs(d.value), raw: d.value, best: /best|win|lowest|highest|terbaik|result/i.test(d.note ?? ''), at: times?.[i] })));
  return `(function(){
  const data=${data};const pre=${JSON.stringify(pre)},suf=${JSON.stringify(suf)};const D=${dur};
  const cv=document.getElementById('gl');const wl=document.getElementById('wl');
  let ok=false;try{ok=!!window.THREE&&!!cv.getContext('webgl');}catch(e){}
  const max=Math.max(1e-9,...data.map(d=>d.v));
  const at=(i)=>data[i].at!=null?data[i].at:Math.min(1+i*(D*0.6/Math.max(1,data.length)),D*0.8);
  if(!ok){ // 2D fallback with the same timing
    cv.style.display='none';wl.innerHTML='<div class="bars n'+data.length+'">'+data.map((d,i)=>'<div class="bcol"><span class="bwrap"><i class="bar-v" data-grow data-at="'+at(i)+'" style="--h:'+(d.v/max*100)+'%"></i></span><span class="bl">'+d.l+'</span></div>').join('')+'</div>';
    const gs=[...wl.querySelectorAll('[data-grow]')];window.__world=(t)=>gs.forEach(e=>e.style.setProperty('--p',String(Math.max(0,Math.min(1,(t-+e.dataset.at)/0.9)))));return;}
  ${WORLD_HELPERS}
  const r=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:true});r.setPixelRatio(1);r.setSize(cv.width,cv.height,false);
  const sc=new THREE.Scene();const asp=cv.width/cv.height;const HMAX=5.2;
  const cam=new THREE.OrthographicCamera(-10,10,10,-10,0.1,300);
  const aim=(t)=>{const a=-0.75+0.25*Math.sin(t/D*Math.PI);cam.position.set(30*Math.sin(a),18,30*Math.cos(a));cam.lookAt(0,HMAX*0.4,0);cam.updateMatrixWorld();};
  // frame the columns (tallest one plus room for its label) for every camera angle used, like the block world
  {const nn=data.length,gg=Math.min(2.2,16/Math.max(1,nn));const hx=nn*gg/2+0.8,hz=gg/2+0.8;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;const p=new THREE.Vector3();
   for(let k=0;k<=8;k++){aim(k/8*D);for(const cx of [-hx,hx])for(const cy of [-0.2,HMAX+1.4])for(const cz of [-hz,hz]){p.set(cx,cy,cz).applyMatrix4(cam.matrixWorldInverse);x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}}
   const cx=(x0+x1)/2,cy=(y0+y1)/2;let hw=(x1-x0)/2*1.08,hh=(y1-y0)/2*1.08;if(hw/hh<asp)hw=hh*asp;else hh=hw/asp;
   cam.left=cx-hw;cam.right=cx+hw;cam.top=cy+hh;cam.bottom=cy-hh;cam.updateProjectionMatrix();}
  sc.add(new THREE.AmbientLight(0xffffff,0.78));const sun=new THREE.DirectionalLight(0xffffff,0.62);sun.position.set(-6,12,8);sc.add(sun);
  const grid=new THREE.GridHelper(22,22,${dark ? '0x33415c' : '0xc9d1e3'},${dark ? '0x1f2a40' : '0xe3e8f2'});sc.add(grid);
  const n=data.length,gap=Math.min(2.2,16/Math.max(1,n));const bars=data.map((d,i)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(gap*0.62,1,gap*0.62),new THREE.MeshLambertMaterial({color:d.raw<0?'${bad}':d.best?'${accent}':'${primary}'}));m.position.set((i-(n-1)/2)*gap,0,0);sc.add(m);
    const e=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),new THREE.LineBasicMaterial({color:${dark ? "'#9fb3d9'" : "'#ffffff'"},transparent:true,opacity:0.5}));m.add(e);return m;});
  const base=new THREE.Mesh(new THREE.BoxGeometry(n*gap+1.2,0.12,gap+1.2),new THREE.MeshLambertMaterial({color:'${soft}'}));base.position.y=-0.06;sc.add(base);
  wl.innerHTML=data.map((d,i)=>'<span class="wlab'+(d.best?' best':'')+'" id="wl'+i+'"><b>'+(d.raw<0?'−':'')+pre+(Math.abs(d.raw)>=1000?Math.abs(d.raw).toLocaleString('en-US'):Math.abs(d.raw))+unitText(d.raw,suf)+'</b>'+d.l+'</span>').join('');
  const v=new THREE.Vector3();
  const tops=[];
  window.__world=function(t){
    aim(t);
    bars.forEach((m,i)=>{const p=Math.max(0,Math.min(1,(t-at(i))/1.0));const k=1-Math.pow(1-p,3);const h=Math.max(0.02,(data[i].v/max)*HMAX*k);m.scale.y=h;m.position.y=h/2;
      const el=document.getElementById('wl'+i);v.set(m.position.x,h+0.35,0).project(cam);const W=cv.getBoundingClientRect().width,H=cv.getBoundingClientRect().height;tops[i]={el,x:(v.x+1)/2*W,y:(1-v.y)/2*H};el.style.opacity=String(p);});
    placeLabels(tops);
    r.render(sc,cam);};
})();`;
}

/* ----------------------------------- css ----------------------------------- */

function css(pal: ReturnType<typeof palette>, sys: string, dark: boolean, box: { x: number; y: number; w: number; h: number }, scale: number, side: string) {
  const bg = dark ? '#0B1220' : sys === 'editorial' ? '#FFFFFF' : pal.bg;
  const text = dark ? '#C9D4EA' : pal.ink;
  const head = dark ? '#FFFFFF' : pal.ink;
  const cardBg = dark ? 'rgba(255,255,255,.045)' : '#fff';
  const cardBorder = dark ? '1px solid rgba(255,255,255,.12)' : sys === 'editorial' ? `1px solid ${pal.soft}` : sys === 'executive' ? '1px solid #dce4ec' : '0';
  const shadow = dark || sys === 'editorial' ? 'none' : sys === 'executive' ? '0 1px 2px rgba(13,39,64,.06)' : '0 2px 0 rgba(18,35,89,.06),0 14px 36px rgba(18,35,89,.08)';
  const radius = sys === 'atelier' ? 26 : sys === 'editorial' ? 6 : 16;
  return `
@font-face{font-family:Jakarta;src:url('FONTS/plus-jakarta-sans.woff2') format('woff2');font-weight:200 800}
@font-face{font-family:Inter;src:url('FONTS/inter.woff2') format('woff2');font-weight:100 900}
:root{--ink:${pal.ink};--primary:${dark ? '#8FB0FF' : pal.primary};--secondary:${dark ? '#6E8BC4' : pal.secondary};--accent:${pal.accent};--soft:${dark ? 'rgba(255,255,255,.07)' : pal.soft};--warm:${dark ? 'rgba(255,255,255,.05)' : pal.warm};--good:${pal.good};--bad:${pal.bad};--text:${text};--head:${head};--card:${cardBg};--warm2:${pal.warm};--soft2:${pal.soft};--r:${radius}px}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:${bg};font-family:Inter,'Segoe UI',sans-serif;color:var(--text)}
${dark ? `body{background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:64px 64px}
.glow{position:absolute;width:900px;height:900px;border-radius:50%;background:radial-gradient(circle,${pal.accent}33,transparent 65%);right:${side === 'right' ? 380 : -220}px;top:-260px}` : ''}
${sys === 'executive' ? `.orb{position:absolute;width:520px;height:520px;border-radius:50%;background:${pal.soft};right:${side === 'right' ? 520 : -160}px;top:-220px;opacity:.7}` : ''}
${sys === 'editorial' ? `body::before{content:'';position:absolute;left:${box.x}px;right:${1920 - box.x - box.w}px;top:${box.y - 18}px;height:3px;background:var(--ink)}` : ''}
.stage{position:absolute;left:${box.x}px;top:${box.y}px;width:${box.w / scale}px;height:${box.h / scale}px;transform:scale(${scale});transform-origin:0 0;display:flex;flex-direction:column;gap:30px}
.head h1{font-family:Jakarta,Inter,sans-serif;font-size:${sys === 'editorial' ? 60 : 62}px;line-height:1.08;font-weight:800;color:var(--head);letter-spacing:-.02em}
.head h1 em,.big em{font-style:normal;color:var(--accent)}
.kick{display:flex;align-items:center;gap:14px;margin-bottom:14px;font-size:22px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
.kick i{width:42px;height:4px;border-radius:4px;background:var(--accent)}
.bar{display:block;width:180px;height:9px;border-radius:9px;background:var(--accent);margin-top:18px}
.body{flex:1;display:flex;flex-direction:column;justify-content:center;padding:10px 0 30px;position:relative;min-height:0}
.foot{position:absolute;left:${box.x}px;right:${1920 - box.x - box.w}px;display:flex;justify-content:space-between;font-size:20px;font-weight:600;color:${dark ? '#7f8db0' : '#8597ab'};letter-spacing:.02em}
.hl{position:relative;filter:opacity(calc(1 - var(--dim,0) * .3))}
.hl::after{content:'';position:absolute;inset:-12px;border:4px solid var(--accent);border-radius:calc(var(--r) + 6px);background:${dark ? 'rgba(255,255,255,.03)' : 'rgba(246,141,85,.05)'};opacity:var(--ring,0);pointer-events:none;box-shadow:${dark ? `0 0 40px ${pal.accent}66` : 'none'}}
.src,.cite{margin-top:20px;font-size:22px;color:${dark ? '#8d9bbb' : '#6b7a90'}}
.cite{font-style:italic}
/* title */
.titleslide{display:flex;flex-direction:column;justify-content:center;height:100%;max-width:${side === 'none' ? 1100 : 980}px}
.kicker{font-size:28px;font-weight:700;color:var(--secondary);letter-spacing:.04em;margin-bottom:22px;${sys !== 'atelier' ? 'text-transform:uppercase;color:var(--accent);letter-spacing:.14em;font-size:24px;font-weight:800' : ''}}
.big{font-family:Jakarta,Inter,sans-serif;font-size:96px;line-height:1.02;font-weight:800;color:var(--head);letter-spacing:-.03em}
.big-bar{width:240px;height:12px;margin-top:30px}
.lead{font-size:36px;color:var(--secondary);margin-top:30px;line-height:1.35}
.tiles{position:absolute;right:${side === 'none' ? -10 : -40}px;top:50%;transform:translateY(-50%);display:grid;grid-template-columns:repeat(2,180px)}
.t{width:180px;height:180px;display:block}
.t0{background:var(--ink);border-radius:0 0 90px 0}.t1{background:var(--accent);border-radius:50%}.t2{background:var(--warm2)}
.t3{background:var(--primary);border-radius:90px 0 0 0}.t4{background:var(--soft2);border-radius:0 90px 90px 0}.t5{background:var(--secondary);clip-path:polygon(0 100%,100% 0,100% 100%)}
${dark ? '.t0{background:#1b2a4a}' : ''}
/* shared card look */
.card,.col,.steps li,.fbox,.tile,.ev-tile,.fpart,.q,.gi,.lvl,.hub-node,.tli,.bullets li,.checks li,.quote,.real,.myth{background:var(--card);border:${cardBorder};box-shadow:${shadow};border-radius:var(--r)}
.ci,.bi,.si{width:80px;height:80px;border-radius:calc(var(--r) * .8);background:var(--soft);display:grid;place-items:center;flex:none}
.bi{width:66px;height:66px}.si{width:70px;height:70px}
b{color:var(--head)}
.bullets,.checks,.plain{list-style:none;display:flex;flex-direction:column;gap:26px}
.bullets li,.checks li{display:flex;gap:24px;align-items:flex-start;padding:22px 26px}
.bullets b,.checks b{display:block;font-size:40px;line-height:1.25;font-weight:700}
.bullets em,.checks em,.steps em,.fbox p,.tli p,.q p{display:block;font-style:normal;font-size:28px;line-height:1.35;color:var(--secondary);margin-top:6px}
.cards{display:grid;gap:28px;grid-template-columns:repeat(2,1fr)}.cards.n3{grid-template-columns:repeat(3,1fr)}.cards.n1{grid-template-columns:1fr}
.card{padding:40px 34px;min-height:400px;display:flex;flex-direction:column;justify-content:center;gap:18px;${sys === 'atelier' ? 'border-top:8px solid var(--primary)' : ''}}
${sys === 'atelier' ? '.card:nth-child(2){border-top-color:var(--accent)}.card:nth-child(3){border-top-color:var(--secondary)}.card:nth-child(4){border-top-color:var(--good)}' : ''}
.card b{font-size:40px;line-height:1.2}.card p{font-size:30px;line-height:1.4;color:var(--secondary)}
.compare{display:grid;grid-template-columns:1fr 110px 1fr;align-items:stretch;gap:18px}
.col{padding:42px 36px;min-height:440px;display:flex;flex-direction:column;gap:18px}
.col.a{border-top:10px solid var(--bad)}.col.b{border-top:10px solid var(--good)}
.col b{font-size:40px;line-height:1.15}.col p{font-size:30px;line-height:1.4;color:var(--secondary)}
.vs{align-self:center;justify-self:center;width:90px;height:90px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;font:800 34px Jakarta,Inter,sans-serif}
.arrow{align-self:center;width:110px}.arrow path,.farrow path,.hub-lines path,.hub-lines circle,.tl-line path{fill:none;stroke:var(--accent);stroke-width:5;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1}
.tag{align-self:flex-start;display:inline-flex;align-items:center;gap:10px;padding:6px 16px;border-radius:999px;font-size:22px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.tag.bad{background:${dark ? '#7F1D1D' : pal.warm};color:${dark ? '#FECACA' : 'var(--bad)'}}.tag.good{background:${dark ? '#14532D' : '#E7F4EC'};color:${dark ? '#BBF7D0' : 'var(--good)'}}
.steps{list-style:none;display:grid;gap:22px;grid-template-columns:repeat(var(--n,3),1fr)}.steps.n2{--n:2}.steps.n4{--n:4}
.steps li{padding:36px 28px;min-height:400px;display:flex;flex-direction:column;gap:16px}
.srow{display:flex;align-items:center;justify-content:space-between}
.sn,.fn{width:56px;height:56px;border-radius:50%;background:var(--accent);color:#fff;font:800 28px Jakarta,Inter,sans-serif;display:grid;place-items:center;flex:none}
.steps b{font-size:34px;line-height:1.2}
.stat{display:flex;flex-direction:column;gap:14px;padding:30px 10px}
.num{font-family:Jakarta,Inter,sans-serif;font-size:190px;line-height:.95;font-weight:800;color:var(--primary);letter-spacing:-.04em}
.lbl{font-size:46px;font-weight:700;color:var(--head)}
.plain li{font-size:32px;color:var(--secondary);padding-left:30px;position:relative}.plain li::before{content:'';position:absolute;left:0;top:16px;width:12px;height:12px;border-radius:50%;background:var(--accent)}
.quote{font-family:Jakarta,Inter,sans-serif;font-size:56px;line-height:1.25;font-weight:700;color:var(--head);padding:40px 50px}
.qm{display:block;font-size:150px;line-height:.6;color:var(--accent);margin-bottom:10px}
/* numbers */
.tiles-grid,.ev-tiles{display:grid;gap:24px;grid-template-columns:repeat(var(--n,3),minmax(0,1fr))}
.tiles-grid.n2,.ev-tiles.n2{--n:2}.tiles-grid.n4,.ev-tiles.n4{--n:4}.tiles-grid.n1,.ev-tiles.n1{--n:1}
.tile,.ev-tile{padding:36px 30px;min-height:300px;display:flex;flex-direction:column;justify-content:center;gap:12px;min-width:0}
.t-num{font-family:Jakarta,Inter,sans-serif;font-size:96px;line-height:1;font-weight:800;color:var(--primary);letter-spacing:-.03em}
.t-lbl{font-size:28px;font-weight:600;line-height:1.3;color:var(--head)}
.t-note{font-size:22px;color:var(--secondary)}
.waffle{display:grid;grid-template-columns:repeat(10,1fr);gap:5px;margin-top:8px}
.waffle i{aspect-ratio:1;border-radius:4px;background:var(--soft)}
.waffle i.on{background:var(--accent);opacity:var(--p,1)}
/* charts */
.bars{display:flex;align-items:flex-end;gap:30px;height:600px;padding:0 10px}
.bcol{flex:1;display:flex;flex-direction:column;align-items:center;gap:10px;height:100%}
.bwrap{flex:1;width:100%;display:flex;align-items:flex-end}
.bar-v{display:block;width:100%;height:calc(var(--h) * var(--p,1));border-radius:12px 12px 4px 4px;background:var(--primary)}
.bar-v.last{background:var(--accent)}
.bv{font:800 34px Jakarta,Inter,sans-serif;color:var(--head)}.bl{font-size:24px;font-weight:600;text-align:center;color:var(--secondary)}
.line{width:100%;height:520px}.line .grid{stroke:${dark ? 'rgba(255,255,255,.15)' : '#d5dbe8'};stroke-width:2}
.line .ln{fill:none;stroke:var(--primary);stroke-width:7;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1}
.line circle{fill:var(--accent)}.line .vl{font:800 30px Jakarta,Inter,sans-serif;fill:var(--head)}.line .xl{font:600 24px Inter,sans-serif;fill:var(--secondary)}
.donut{display:grid;grid-template-columns:480px 1fr;gap:40px;align-items:center}
.donut svg{width:480px;height:480px;transform:rotate(-90deg)}.dseg{fill:none;stroke-width:44}
.legend{list-style:none;display:grid;gap:18px}.legend li{display:grid;grid-template-columns:28px auto 1fr;align-items:center;gap:16px;padding:14px 18px;border-radius:14px;font-size:28px}
.legend i{width:28px;height:28px;border-radius:8px}.legend b{font:800 38px Jakarta,Inter,sans-serif}
/* diagrams */
.flow{display:flex;align-items:stretch;gap:6px}.flow .farrow{flex:none;width:64px;align-self:center}
.fbox{flex:1;padding:32px 26px;min-height:380px;display:flex;flex-direction:column;gap:14px;min-width:0}
.fbox b{font-size:32px;line-height:1.2}.fbox em{font-style:normal;font-size:24px;color:var(--secondary)}
.flow.lanes,.flow.list{flex-direction:column;gap:16px}.flow.lanes .fbox,.flow.list .fbox{flex-direction:row;align-items:center;gap:20px;padding:20px 24px}
.hub{position:relative;width:1120px;height:660px;margin:0 auto}
.hub-lines{position:absolute;inset:0;width:100%;height:100%}
.at{position:absolute;transform:translate(-50%,-50%);z-index:1}
.hub-core{position:relative;width:250px;height:250px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;text-align:center;padding:30px;font:800 34px/1.15 Jakarta,Inter,sans-serif;box-shadow:0 0 0 14px var(--soft)}
${dark ? '.hub-core{background:var(--accent)}' : ''}
.hub-node{position:relative;width:290px;padding:16px 18px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
.hub-node b{font-size:31px;line-height:1.2}.hub-node em{font-style:italic;font-size:21px;color:var(--secondary)}
.hub-node .fn{width:44px;height:44px;font-size:22px}
.matrix{display:grid;grid-template-columns:60px 1fr;grid-template-rows:1fr 50px;gap:10px;height:620px}
.ax{font-size:24px;font-weight:700;color:var(--secondary);display:grid;place-items:center;text-transform:uppercase;letter-spacing:.08em}
.ay{writing-mode:vertical-rl;transform:rotate(180deg)}.axx{grid-column:2}
.mgrid{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:18px}
.q{padding:28px;display:flex;flex-direction:column;gap:10px}.q b{font-size:34px}
.q1{background:${dark ? 'rgba(255,255,255,.08)' : 'var(--warm2)'}}
.mgrid.diamond{transform:rotate(0)}
.tline{position:relative;padding-top:60px}.tl-line{position:absolute;left:0;right:0;top:84px;height:10px;width:100%}
.tl-items{display:grid;grid-template-columns:repeat(var(--n,4),1fr);gap:20px}.tl-items.n3{--n:3}.tl-items.n5{--n:5}
.tli{padding:60px 22px 22px;position:relative}.tli .dot{position:absolute;top:14px;left:22px;width:28px;height:28px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 8px var(--soft)}
.tli b{font-size:32px}
.pyr{display:flex;flex-direction:column-reverse;align-items:center;gap:12px}
.lvl{padding:20px;text-align:center;display:flex;flex-direction:column;gap:4px}.lvl b{font-size:30px}.lvl em,.gi em,.q em{font-style:italic;font-size:22px;color:var(--secondary)}
.fw-groups{display:grid;gap:22px;grid-template-columns:repeat(var(--n,2),1fr)}.fw-groups.n1{--n:1}.fw-groups.n3{--n:3}
.grp h3{font:800 24px Jakarta,Inter,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--accent);margin-bottom:12px}
.gitems{display:grid;gap:14px}.gi{padding:18px 22px;display:flex;flex-direction:column;gap:4px}.gi b{font-size:30px}
.fw-formula{display:flex;flex-direction:column;gap:30px}.fx{font:800 64px/1.15 Jakarta,Inter,sans-serif;color:var(--primary);padding:30px 40px;border-radius:var(--r);background:var(--soft)}
.fw-formula dl{display:grid;gap:14px}.fw-formula dl div{display:grid;grid-template-columns:260px 1fr;gap:20px;padding:16px 22px;border-radius:14px;background:var(--card)}
.fw-formula dt{font:800 30px Jakarta,Inter,sans-serif;color:var(--head)}.fw-formula dd{font-size:28px;color:var(--secondary)}
.fw-tiles .card{min-height:320px;justify-content:center}.fw-tiles b{font-size:42px;line-height:1.15}.fw-tiles em{font-style:italic;font-size:28px;color:var(--secondary)}
.cards.n4{grid-template-columns:repeat(4,1fr)}.cards.n5,.cards.n6{grid-template-columns:repeat(3,1fr)}
.fig{display:flex;flex-direction:column;gap:16px;align-items:center}.fig img{max-width:100%;max-height:640px;border-radius:12px;background:#fff;padding:12px}.fig figcaption{font-size:24px;color:var(--secondary)}
/* case simulation */
body.case .head h1{font-size:58px}
.evid{padding:36px 40px;border-radius:calc(var(--r) + 6px);background:${dark ? 'rgba(255,255,255,.05)' : '#fff'};border:${dark ? '1px solid rgba(255,255,255,.14)' : `2px solid ${pal.soft}`};display:flex;flex-direction:column;gap:26px}
.ev-head{display:flex;justify-content:space-between;align-items:center;gap:20px}
.ev-tag{padding:8px 18px;border-radius:999px;background:var(--accent);color:#fff;font-weight:800;font-size:22px;letter-spacing:.08em;text-transform:uppercase}
.ev-src{font-size:22px;color:var(--secondary)}.ev-tile{background:var(--soft);box-shadow:none;border:0}
.ev-line{font-size:32px;line-height:1.35;font-weight:600;color:var(--head);margin-top:16px}
.trap{display:grid;grid-template-columns:1fr 1fr;gap:30px}
.myth,.real{padding:44px;min-height:420px;display:flex;flex-direction:column;justify-content:center;gap:24px}
.myth p,.real p{font-size:44px;line-height:1.3;font-weight:700;color:var(--head)}
.strike{position:relative;color:var(--secondary)!important}
.strike::after{content:'';position:absolute;left:0;top:52%;height:6px;width:calc(var(--s,0) * 100%);background:var(--bad);border-radius:6px}
.real{border:3px solid var(--good)}
.race{display:flex;flex-direction:column;gap:22px}
.lane{display:grid;grid-template-columns:330px 1fr 280px;align-items:center;gap:22px;font-size:34px;position:relative}
.ln{font-weight:700;color:var(--head)}.track{height:78px;border-radius:14px;background:var(--soft);overflow:hidden}
.barh{display:block;height:100%;width:calc(var(--w) * var(--p,1));background:var(--secondary);border-radius:14px}
.lane.win .barh{background:var(--accent)}.lane.win .ln::before{content:'★ ';color:var(--accent)}
.ln small{display:block;font-size:22px;font-weight:600;color:var(--accent)}.lv{font:800 40px Jakarta,Inter,sans-serif;color:var(--head);white-space:nowrap}.lnote{display:none;font-size:22px;font-weight:700;color:var(--accent)}
.world{position:relative}.world canvas{display:block;width:100%;height:640px}
.w-labels{position:absolute;inset:0}.wlab{position:absolute;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;padding:4px 10px;border-radius:10px;background:${dark ? "rgba(11,18,32,.75)" : "rgba(255,255,255,.85)"};font-size:20px;font-weight:600;color:var(--secondary);white-space:nowrap}
.wlab b{font:800 30px Jakarta,Inter,sans-serif;color:var(--head)}.wlab.best b{color:var(--accent)}
.w-labels .bars{height:520px}
.formula{display:flex;align-items:center;gap:18px;flex-wrap:nowrap}
.fpart{padding:36px 30px;display:flex;flex-direction:column;gap:10px;flex:1 1 0;min-width:0}
.fpart.res{background:var(--ink);border:0}.fpart.res .t-num{color:var(--accent)}.fpart.res .t-lbl{color:#fff}
.op{font:800 80px Jakarta,Inter,sans-serif;color:var(--accent)}
.dtable{width:100%;border-collapse:separate;border-spacing:0 14px;font-size:32px}
.dtable th{text-align:left;padding:14px 22px;font-size:22px;letter-spacing:.06em;text-transform:uppercase;color:#fff;background:var(--ink)}
.dtable th:first-child{border-radius:12px 0 0 12px}.dtable th:last-child{border-radius:0 12px 12px 0}
.dtable td{padding:26px 24px;background:var(--card);color:var(--text)}.dtable td:first-child{font-weight:700;color:var(--head);border-radius:12px 0 0 12px}.dtable td:last-child{border-radius:0 12px 12px 0}

/* round 4: fit, SVG charts, connections diagram, pulses, 3D/blocks extras */
.fit1{display:block;white-space:nowrap;overflow:hidden;max-width:100%;text-overflow:clip}
.schart{width:100%;height:auto;max-height:600px;display:block;overflow:visible}
.sgrid{stroke:${dark ? 'rgba(255,255,255,.12)' : '#E1E6F0'};stroke-width:2;stroke-dasharray:6 8}
.saxis{stroke:${dark ? 'rgba(255,255,255,.35)' : '#9AA6BD'};stroke-width:3}
.sbar{fill:var(--secondary);transform-box:fill-box;transform-origin:50% 100%;transform:scaleY(var(--p,1))}
.sbar.key{fill:var(--accent)}.sbar.neg{fill:var(--bad)}
.sval{font:800 36px Jakarta,Inter,sans-serif;fill:var(--head)}
.sxl{font:600 26px Inter,sans-serif;fill:var(--secondary)}
.sline{fill:none;stroke:var(--primary);stroke-width:8;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1}
.spt{fill:var(--accent);stroke:${dark ? '#0B1220' : '#fff'};stroke-width:5}
.donut .dwrap{position:relative;width:480px;height:480px}
.dcenter{position:absolute;inset:110px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.dcenter b{font:800 54px Jakarta,Inter,sans-serif;color:var(--head);max-width:240px}.dcenter span{font-size:22px;color:var(--secondary);line-height:1.2}
.diagram{position:relative;margin:0 auto}
.dsvg{position:absolute;inset:0;overflow:visible}
.dedge{fill:none;stroke:var(--accent);stroke-width:5;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1}
.dhead{fill:none;stroke:var(--accent);stroke-width:5;stroke-linecap:round;stroke-linejoin:round}
.fdot{fill:var(--accent);opacity:0;filter:drop-shadow(0 0 6px var(--accent))}
.farrow .fa-track{fill:none;stroke:none}
.dnode{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:14px 16px;background:var(--card);border:${dark ? '1px solid rgba(255,255,255,.14)' : '2px solid var(--soft2)'};border-radius:var(--r);box-shadow:${dark ? 'none' : '0 10px 30px rgba(18,35,89,.10)'}}
.dnode b{font-size:30px;line-height:1.15}.dnode em{font-style:normal;font-size:21px;line-height:1.25;color:var(--secondary)}
.dic{width:48px;height:48px;border-radius:14px;background:var(--soft);display:grid;place-items:center}
.delabel{position:relative;padding:6px 14px;border-radius:999px;background:${dark ? '#1b2a4a' : '#fff'};border:2px solid var(--accent);font-size:21px;font-weight:700;color:var(--head);white-space:nowrap}
.evid.slim{padding:18px 26px;margin-bottom:14px}
.formula-line{display:flex;align-items:center;justify-content:center;gap:18px;flex-wrap:wrap;padding:16px 26px;border-radius:var(--r);background:var(--card);font:800 34px Jakarta,Inter,sans-serif;color:var(--head);margin-bottom:10px}
.formula-line .op-s{color:var(--accent);font-size:44px}.formula-line .res{color:var(--accent)}
.world canvas{width:100%}
`.replace(/FONTS\//g, 'FONTSREL/');
}
