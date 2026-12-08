/**
 * Worked-example beats in the "Living 3D scene" look (Module 10/11 case simulations, "Claude motion"):
 *   evidence  the real case first: a hero card with the source and 2-4 key numbers, then it moves aside and the
 *             case's world appears (motion guide rule 8: evidence zoom-in first, then simulation)
 *   scene     the world of the case where things move: people, money, goods, data (server/vendor/casekit.js)
 *   trap      the tempting mistake happens in the world (it breaks, a ✗ stamp), then what the evidence shows
 *   ledger    one number per line, each with the page it comes from
 *   formula   the calculation, step by step
 *   table     "your turn": the case's answers beside blanks for the student's own business
 * Every page is a pure function of time (window.setTime) so it is captured frame by frame like the other slides.
 */
import type { Slide } from '../shared/course.ts';
import { SUB_SIZE, cueTimes } from '../shared/video.ts';
import { DEFAULT_THEME, palette } from '../shared/themes.ts';
import type { PageInput } from './slide_page.ts';
import { iconSvg } from './slides_html.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmt = (v: number) => { const a = Math.abs(v); return (v < 0 ? '−' : '') + a.toLocaleString('en-US', { maximumFractionDigits: Number.isInteger(v) || a >= 100 ? 0 : a < 10 ? 2 : 1 }); };
const dec = (v: number) => (Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1);
const pre = (u?: string) => (u && /^(rp|idr)$/i.test(u.trim()) ? 'Rp ' : u && /^(\$|usd)$/i.test(u.trim()) ? '$' : '');
const suf = (u?: string) => { const x = (u ?? '').trim(); if (!x || /^(rp|idr|\$|usd)$/i.test(x)) return ''; return x === '%' ? '%' : x.length <= 3 ? ` ${x}` : ''; };
const counter = (v: number, at: number, p = '', s = '') => `<span data-count="${v}" data-at="${at}" data-dec="${dec(v)}" data-pre="${esc(p)}" data-suf="${esc(s)}">${esc(p)}${fmt(v)}${esc(s)}</span>`;

/** Short names of the beats for the stepper at the top. */
export const STEP_NAME: Partial<Record<string, string>> = { evidence: 'Evidence', scene: 'What happens', trap: 'The trap', ledger: 'Ledger', race: 'Compare', world3d: 'The data', formula: 'The calculation', table: 'Your turn' };

/** Beats of this look that have their own page (others fall back to the 3D-world look of the slide page). */
export const SCENE_LAYOUTS = ['evidence', 'scene', 'trap', 'ledger', 'formula', 'table'];

export function scenePage(p: PageInput & { steps?: { labels: string[]; index: number } }): string {
  const { s, dur, subs, fontsRel, vendorRel } = p;
  const pal = palette((p.theme ?? DEFAULT_THEME).palette);
  const layout = s.layout ?? 'scene';
  const D = dur;
  // the frame stays clear of burned-in subtitles
  const subsBottom = subs.burnIn && subs.y >= 540; const subsTop = subs.burnIn && subs.y < 540;
  const FY = subsTop ? subs.y + 58 : 84; const FB = subsBottom ? subs.y - SUB_SIZE[subs.size] * 2 : 1050; const FH = FB - FY; // room for two lines
  const src = s.caseSource;
  const where = src?.kind === 'real' ? [src.source, src.where].filter(Boolean).join(', ') : '';
  const caseName = s.caseTitle || 'Case';
  const steps = p.steps && p.steps.labels.length > 1 ? `<div class="steps">${p.steps.labels.map((l, i) => i === p.steps!.index ? `<span class="pill">${esc(l)}</span>` : `<i class="${i < p.steps!.index ? 'done' : ''}"></i>`).join('')}</div>` : '';
  const sceneOn = !!s.scene?.props.length && ['evidence', 'scene', 'trap'].includes(layout);
  const head = (title = true) => `<header class="fh"><span class="chip navy">${esc(caseName)}</span>${title ? `<h1 class="rv2" data-at="0.15">${esc(s.title)}</h1>` : ''}<span class="sp"></span>${where ? `<span class="chip ice src">${iconSvg('book-open', 26, 'currentColor')}<span class="sn">${esc(src?.source ?? '')}</span>${src?.where ? `<span class="sw">, ${esc(src.where)}</span>` : ''}</span>` : ''}</header>`;

  let inner = ''; let evMove = -1;
  switch (layout) {
    case 'evidence': {
      const ser = s.chart?.series ?? []; const t = cueTimes(['', ...ser.map((d) => d.label)], s.narration, sceneOn ? D * 0.45 : D);
      evMove = sceneOn ? Math.max(3, D * 0.45) : -1;
      inner = `${head(false)}
<div id="ev" class="ev"><div class="ev-bar"><span class="dots"><i></i><i></i><i></i></span>${src?.kind === 'real' ? 'CASE EVIDENCE' : 'THE SITUATION'}${where ? ` <span class="ev-w">· ${esc(where)}</span>` : ''}</div>
  <div class="ev-body"><h2 class="rv2" data-at="0.2">${esc(s.title)}</h2>
  ${ser.length ? `<div class="ev-tiles n${ser.length}">${ser.map((d, i) => `<div class="ev-tile rv2" data-at="${t[i + 1]}"><b>${counter(d.value, t[i + 1], pre(s.chart?.unit), suf(s.chart?.unit))}</b><span>${esc(d.label)}</span>${d.note ? `<em>${esc(d.note)}</em>` : ''}</div>`).join('')}</div>` : ''}
  ${s.bullets[0] ? `<p class="ev-line rv2" data-at="${t[t.length - 1] + 0.3}">${esc(s.bullets[0])}</p>` : ''}
  ${s.chart?.source && !where ? `<p class="ev-src">${esc(s.chart.source)}</p>` : ''}</div></div>`;
      break;
    }
    case 'trap': {
      const myth = s.trap?.myth ?? ''; const real = s.trap?.reality ?? '';
      const t = cueTimes([myth.split(' ').slice(0, 3).join(' '), real.split(' ').slice(0, 3).join(' ')], s.narration, D);
      const tm = Math.min(t[0], D * 0.25); const tr = Math.max(t[1], D * 0.55);
      inner = `${head()}<div class="trap ${sceneOn ? 'low' : 'big'}"><section class="myth rv2" data-at="${tm.toFixed(2)}"><span class="tag bad">${iconSvg('triangle-alert', 26, 'currentColor')}The tempting idea</span><p class="strike" data-strike data-at="${(tr - 0.5).toFixed(2)}">${esc(myth)}</p></section>
        <section class="real rv2" data-at="${tr.toFixed(2)}"><span class="tag good">${iconSvg('circle-check', 26, 'currentColor')}What the evidence shows</span><p>${esc(real)}</p></section></div>`;
      break;
    }
    case 'ledger': {
      const rows = s.ledger?.rows ?? []; const t = cueTimes(rows.map((r) => r.label), s.narration, D);
      const key = Math.max(0, rows.findIndex((r) => /key|lesson|main|kunci/i.test(r.note ?? '')));
      inner = `${head()}<div class="card ledger"><div class="ev-bar"><span class="dots"><i></i><i></i><i></i></span>EVIDENCE LEDGER <span class="ev-w">· one number, one source</span></div>
        <div class="lrows">${rows.map((r, i) => `<div class="lrow rv2${i === key ? ' key' : ''}" data-at="${t[i]}"><b class="lv">${esc(r.value)}</b><span class="ll"><strong>${esc(r.label)}</strong>${r.note ? `<em>${esc(r.note)}</em>` : ''}</span><span class="lw">${esc(r.where ?? '')}</span></div>`).join('')}</div>
        ${s.bullets[0] ? `<div class="lesson rv2" data-at="${(t[t.length - 1] ?? 1) + 0.6}">${esc(s.bullets[0])}</div>` : ''}</div>`;
      break;
    }
    case 'formula': {
      const parts = s.formula?.parts ?? []; const t = cueTimes([...parts.map((x) => x.label), s.formula?.result.label ?? ''], s.narration, D);
      const plus = s.formula?.op === '+'; const op = { '+': '+', '-': '−', x: '×', '/': '÷' }[s.formula?.op ?? 'x'];
      const longest = Math.max(...[...parts, s.formula?.result ?? { value: 0 }].map((d) => fmt(d.value).length)); const size = parts.length >= 3 && longest > 9 ? ' long' : longest > 9 || parts.length >= 3 ? ' mid' : '';
      inner = `${head()}<div class="card fcard${size}"><div class="frow">${parts.map((d, i) => `${i ? `<span class="op rv2" data-at="${t[i]}">${plus && d.value < 0 ? '−' : op}</span>` : ''}<div class="fpart rv2" data-at="${t[i]}"><b>${counter(plus ? Math.abs(d.value) : d.value, t[i])}</b><span>${esc(d.label)}</span></div>`).join('')}
        <span class="op rv2" data-at="${t[parts.length]}">=</span><div class="fpart res rv2" data-at="${t[parts.length]}"><b>${counter(s.formula?.result.value ?? 0, t[parts.length])}</b><span>${esc(s.formula?.result.label)}</span></div></div>
        ${s.bullets[0] ? `<p class="fline rv2" data-at="${t[parts.length] + 0.4}">${esc(s.bullets[0])}</p>` : ''}</div>`;
      break;
    }
    case 'table': {
      const head0 = s.table?.head ?? []; const rows = s.table?.rows ?? []; const t = cueTimes(rows.map((r) => r[0] ?? ''), s.narration, D);
      const blank = (c: string) => !c.trim() || /^[?\-_.…\s]+$/.test(c) || /your (answer|business|startup)/i.test(c);
      inner = `${head()}<div class="card transfer"><div class="ev-bar"><span class="dots"><i></i><i></i><i></i></span>FROM THE CASE TO YOUR OWN DECISION</div>
        <table><thead><tr>${head0.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="rv2" data-at="${t[i]}">${r.map((c, k) => `<td class="${k === 0 ? 'k' : ''}${blank(c) ? ' blank' : ''}">${blank(c) ? '<span>Your answer</span>' : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      break;
    }
    default: inner = head();
  }
  const chips = (s.scene?.chips ?? []).map((c) => `<span class="chip ${c.tone} rv2" data-at="${(c.at * D).toFixed(2)}">${esc(c.text)}</span>`).join('');
  const world = sceneOn ? `<div id="wbox" class="wbox"><canvas id="gl" width="10" height="10"></canvas><svg id="lines" class="lines"></svg><div id="kl" class="klayer"></div></div>` : '';
  const P = { navy: pal.ink, coral: pal.accent, good: '#10B981', bad: '#EF4444', amber: '#D97706', slate: pal.secondary, sand: pal.warm, ice: pal.soft };

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(s.title)}</title>
<script>window.__errs=[];addEventListener('error',function(e){window.__errs.push(String(e.message))});</script>
${sceneOn ? `<script src="${vendorRel}/three.min.js"></script><script src="${vendorRel}/casekit.js"></script>` : ''}
<style>
@font-face{font-family:Jakarta;src:url('${fontsRel}/plus-jakarta-sans.woff2') format('woff2');font-weight:200 800}
@font-face{font-family:Inter;src:url('${fontsRel}/inter.woff2') format('woff2');font-weight:100 900}
:root{--navy:${pal.ink};--coral:${pal.accent};--slate:${pal.secondary};--ice:${pal.soft};--sand:${pal.warm};--good:#047857;--goodbg:#ECFDF5;--goodln:#10B981;--bad:#B91C1C;--badbg:#FEF2F2;--badln:#EF4444;--amber:#B45309;--muted:#BEC8DA;--bg:${pal.bg}}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:var(--bg);font-family:Inter,'Segoe UI',sans-serif;color:var(--navy)}
.steps{position:absolute;left:0;right:0;top:${subsTop ? 1032 : 30}px;display:flex;justify-content:center;align-items:center;gap:12px}
.steps i{width:14px;height:14px;border-radius:50%;background:var(--muted)}.steps i.done{background:var(--navy)}
.steps .pill{padding:6px 18px;border-radius:999px;background:var(--coral);color:var(--navy);font:800 22px Jakarta,Inter,sans-serif}
.frame{position:absolute;left:40px;top:${FY}px;width:1840px;height:${FH}px;border-radius:22px;background:#fff;border:2px solid var(--muted);overflow:hidden}
.fh{position:absolute;left:28px;right:28px;top:22px;display:flex;align-items:center;gap:18px;z-index:3}
.fh h1{font:800 38px/1.15 Jakarta,Inter,sans-serif;color:var(--navy);letter-spacing:-.01em;max-width:1150px}
.fh .sp{flex:1}
.chip{display:inline-flex;align-items:center;gap:10px;padding:8px 18px;border-radius:999px;font:800 24px/1.1 Inter,sans-serif;white-space:nowrap}
.chip svg{flex:none}
.chip.navy{background:var(--navy);color:#fff}.chip.ice{background:#fff;border:2px solid var(--muted);color:var(--navy);font-weight:700}
.chip.coral{background:var(--coral);color:var(--navy)}.chip.good{background:var(--goodbg);border:2px solid var(--goodln);color:var(--good)}
.chip.bad{background:var(--badbg);border:2px solid var(--badln);color:var(--bad)}.chip.amber{background:#FFF7ED;border:2px solid var(--coral);color:var(--amber)}
.chip.slate{background:var(--ice);color:var(--slate)}.chip.violet{background:#F5F3FF;border:2px solid #A78BFA;color:#5B21B6}.chip.sand{background:#FAF5F0;border:2px solid var(--sand);color:var(--navy)}
.src{max-width:720px;min-width:0}.src .sn{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.src .sw{flex:none;margin-left:-6px}
.wbox{position:absolute;left:0;right:0;bottom:0}
.wbox canvas{position:absolute;left:0;top:0}
.lines,.klayer{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.lines line{stroke:var(--navy);stroke-width:2.5;stroke-dasharray:6 6}.lines circle{fill:var(--navy)}
.kc{position:absolute;left:0;top:0;display:flex;align-items:center;gap:8px;padding:8px 18px;border-radius:999px;background:#fff;border:2px solid var(--navy);font:700 24px/1.1 Inter,sans-serif;color:var(--navy);white-space:nowrap;box-shadow:0 8px 20px rgba(18,35,89,.12);transform-origin:50% 100%}
.kc b{font:800 26px Jakarta,Inter,sans-serif}
.kc-coral{background:var(--coral);border-color:var(--coral)}.kc-good{background:var(--goodbg);border-color:var(--goodln);color:var(--good)}.kc-bad{background:var(--badbg);border-color:var(--badln);color:var(--bad)}
.kc-amber{background:#FFF7ED;border-color:var(--coral);color:var(--amber)}.kc-slate{border-color:var(--slate);color:var(--slate)}.kc-violet{border-color:#A78BFA;color:#5B21B6}.kc-sand{background:#FAF5F0;border-color:var(--sand)}
.kstamp{position:absolute;left:0;top:0;width:140px;height:140px}.kstamp svg{width:140px;height:140px}
.kstamp.no circle{fill:#EF4444}.kstamp.ok circle{fill:#10B981}.kstamp path{stroke:#fff;stroke-width:10;stroke-linecap:round;stroke-linejoin:round;fill:none}
.chips{position:absolute;left:0;right:0;bottom:20px;display:flex;justify-content:center;gap:28px;z-index:3}
.card{background:#fff;border:2px solid var(--muted);border-radius:18px;box-shadow:0 14px 36px rgba(18,35,89,.12);overflow:hidden}
.ev-bar{display:flex;align-items:center;gap:14px;padding:14px 24px;background:var(--navy);color:#fff;font:800 22px Inter,sans-serif;letter-spacing:.08em}
.ev-w{font-weight:600;letter-spacing:.01em;opacity:.85;text-transform:none}
.dots{display:inline-flex;gap:7px}.dots i{width:13px;height:13px;border-radius:50%;background:#EF4444}.dots i:nth-child(2){background:#F59E0B}.dots i:nth-child(3){background:#10B981}
.ev{position:absolute;left:50%;top:50%;width:1220px;transform:translate(-50%,-46%);background:#fff;border:2px solid var(--navy);border-radius:18px;box-shadow:0 18px 44px rgba(18,35,89,.18);overflow:hidden;transform-origin:50% 50%;z-index:2}
.ev-body{padding:30px 36px 34px;display:flex;flex-direction:column;gap:24px}
.ev h2{font:800 46px/1.12 Jakarta,Inter,sans-serif;letter-spacing:-.01em}
.ev-tiles{display:grid;gap:18px;grid-template-columns:repeat(var(--n,3),minmax(0,1fr))}.ev-tiles.n2{--n:2}.ev-tiles.n4{--n:4}.ev-tiles.n1{--n:1}
.ev-tile{background:var(--navy);color:#fff;border-radius:14px;padding:22px 24px;display:flex;flex-direction:column;gap:8px;min-width:0}
.ev-tile b{font:800 60px/1 Jakarta,Inter,sans-serif;color:var(--coral);white-space:nowrap}
.ev-tile>span{font:700 24px/1.25 Inter,sans-serif}.ev-tile>em{font-style:normal;font-size:20px;opacity:.8}
.ev-line{font:500 28px/1.4 Inter,sans-serif;color:#334155}.ev-src{font-size:20px;color:var(--slate)}
.trap{position:absolute;left:36px;right:36px;display:flex;gap:28px;z-index:3}
.trap.low{bottom:24px}.trap.big{top:170px;bottom:60px;align-items:stretch}
.trap section{flex:1;border-radius:18px;padding:22px 28px;display:flex;flex-direction:column;gap:12px;background:#fff}
.trap .myth{border:3px solid var(--badln)}.trap .real{border:3px solid var(--goodln);background:var(--goodbg)}
.trap.big p{font:700 40px/1.3 Jakarta,Inter,sans-serif}.trap.low p{font:700 27px/1.3 Inter,sans-serif}
.tag{display:inline-flex;align-items:center;gap:8px;font:800 20px Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase}
.tag.bad{color:var(--bad)}.tag.good{color:var(--good)}
.strike{position:relative}.strike::after{content:'';position:absolute;left:0;top:52%;height:5px;width:calc(var(--s,0)*100%);background:var(--badln);border-radius:4px}
.ledger,.fcard,.transfer{position:absolute;left:50%;top:${Math.round(FH / 2 + 40)}px;transform:translate(-50%,-50%);width:1300px}
.lrows{padding:18px 26px 8px;display:flex;flex-direction:column;gap:14px}
.lrow{display:grid;grid-template-columns:300px 1fr 230px;align-items:center;gap:22px;padding:16px 22px;border-radius:14px;background:var(--ice)}
.lrow.key{background:#FFF7ED;outline:4px solid var(--coral)}
.lv{font:800 44px/1 Jakarta,Inter,sans-serif;color:var(--coral);white-space:nowrap}.lrow:not(.key) .lv{color:var(--navy)}
.ll strong{display:block;font:700 27px/1.25 Inter,sans-serif}.ll em{display:block;font-style:normal;font-size:21px;color:#475569;margin-top:4px}
.lw{font:600 21px Inter,sans-serif;color:var(--slate);text-align:right}
.lesson{margin:12px 26px 24px;padding:16px 22px;border-radius:12px;background:var(--navy);color:#fff;font:700 26px/1.35 Inter,sans-serif}
.fcard{padding:40px 36px}.frow{display:flex;align-items:center;justify-content:center;gap:20px;flex-wrap:nowrap}
.fpart{min-width:230px;padding:24px 22px;border-radius:16px;background:var(--ice);display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center}
.fpart b{font:800 52px/1 Jakarta,Inter,sans-serif;white-space:nowrap}.fpart>span{font:600 22px/1.25 Inter,sans-serif;color:#475569}
.fpart.res{background:var(--navy);color:#fff}.fpart.res b{color:var(--coral)}.fpart.res>span{color:#E2E8F0}
.op{font:800 56px Jakarta,Inter,sans-serif;color:var(--coral)}
.fcard.mid,.fcard.long{width:1640px}.fcard.mid .fpart{min-width:0;padding:22px 18px}.fcard.mid .fpart b{font-size:44px}.fcard.mid .op{font-size:46px}
.fcard.long .frow{gap:12px}.fcard.long .fpart{min-width:0;padding:20px 14px}.fcard.long .fpart b{font-size:36px}.fcard.long .op{font-size:40px}
.fline{margin-top:26px;text-align:center;font:500 27px/1.4 Inter,sans-serif;color:#334155}
.transfer table{width:100%;border-collapse:separate;border-spacing:0 12px;padding:6px 22px 14px}
.transfer th{text-align:left;padding:12px 18px;font:800 20px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--slate)}
.transfer td{padding:18px 18px;font:600 25px/1.3 Inter,sans-serif;background:var(--goodbg);border-top:2px solid var(--goodln);border-bottom:2px solid var(--goodln)}
.transfer td:first-child{border-left:2px solid var(--goodln);border-radius:12px 0 0 12px}.transfer td:last-child{border-right:2px solid var(--goodln);border-radius:0 12px 12px 0}
.transfer td.k{font-weight:800}.transfer td.blank span{display:block;color:#94A3B8;font-weight:600;border-bottom:2px dashed #94A3B8;padding-bottom:4px}
</style></head>
<body data-layout="${layout}">
${steps}
<div class="frame" id="frame">${inner}${world}${chips ? `<div class="chips">${chips}</div>` : ''}</div>
<script>
const D=${JSON.stringify(D)},EVM=${evMove},SCENE=${sceneOn ? JSON.stringify(s.scene) : 'null'},PAL=${JSON.stringify(P)};
const clamp=(x,a,b)=>Math.max(a==null?0:a,Math.min(b==null?1:b,x));const ease=(p)=>1-Math.pow(1-clamp(p),3);
const spring=(sec)=>{if(sec<=0)return 0;const w0=Math.sqrt(130),z=15/(2*Math.sqrt(130)),wd=w0*Math.sqrt(1-z*z);return 1-Math.exp(-z*w0*sec)*(Math.cos(wd*sec)+(z*w0/wd)*Math.sin(wd*sec));};
const q=(s)=>[...document.querySelectorAll(s)];
const rvs=q('.rv2'),counts=q('[data-count]'),strikes=q('[data-strike]');
const ev=document.getElementById('ev');let kit=null;
window.RENDER_CONFIG={durationSec:D,fps:25};
function draw(t){
  window.__t=t;
  for(const e of rvs){const s=spring(t-(+e.dataset.at));e.style.opacity=String(clamp(s*1.4));e.style.transform=e.classList.contains('kc')?'':'translateY('+((1-clamp(s))*18).toFixed(1)+'px)';}
  for(const e of counts){const p=clamp((t-(+e.dataset.at))/1.1);const v=+e.dataset.count*ease(p);const d=+e.dataset.dec;const a=Math.abs(v);e.textContent=(v<0?'−':'')+e.dataset.pre+a.toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:d})+e.dataset.suf;}
  for(const e of strikes){e.style.setProperty('--s',String(ease(clamp((t-(+e.dataset.at))/0.6))));}
  if(ev&&EVM>0){const k=ease(clamp((t-EVM)/1.1));ev.style.left=(50-27.5*k).toFixed(2)+'%';ev.style.transform='translate(-50%,'+(-46+4*k).toFixed(1)+'%) scale('+(1-0.36*k).toFixed(3)+')';}
  if(kit)kit.render(t);
}
function fitNums(){for(const e of q('.ev-tile b,.lv,.fpart b')){let f=parseFloat(getComputedStyle(e).fontSize);const box=e.parentElement;const cs=getComputedStyle(box);const room=box.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);for(let k=0;k<40&&e.scrollWidth>room+1&&f>20;k++){f*=0.94;e.style.fontSize=f.toFixed(1)+'px';}}}
window.setTime=draw;
${sceneOn ? 'window.__world=function(){};' : ''}
window.seekToFrame=function(f,fps){draw(f/(fps||25));};
const qs=new URLSearchParams(location.search);const T0=qs.has('t')?+qs.get('t'):D;
window.__ready=false;
function layoutWorld(){
  const box=document.getElementById('wbox');if(!box||!SCENE||!window.CaseKit)return;
  const fr=document.getElementById('frame');const fh=fr.querySelector('.fh');const ch=fr.querySelector('.chips, .trap.low');
  const top=fh?fh.offsetTop+fh.offsetHeight+6:0;const bottom=ch?fr.clientHeight-ch.offsetTop+4:0;
  box.style.top=top+'px';box.style.bottom=bottom+'px';
  const W=box.clientWidth,H=box.clientHeight;const cv=document.getElementById('gl');cv.width=W;cv.height=H;cv.style.width=W+'px';cv.style.height=H+'px';
  // evidence: the world takes the right part once the card has moved aside
  const rect=EVM>0?{x:Math.round(W*0.45),y:0,w:Math.round(W*0.55),h:H}:{x:0,y:0,w:W,h:H};
  kit=window.__kit=window.CaseKit.mount({canvas:cv,layer:document.getElementById('kl'),svg:document.getElementById('lines'),rect,bounds:{w:W,h:H},scene:SCENE,dur:D,t0:EVM>0?EVM+0.4:0,pal:PAL,focusMin:EVM>0?0.88:0.74});
}
draw(T0);
document.fonts.ready.then(()=>{draw(D);fitNums();try{layoutWorld();}catch(e){console.error(e);}draw(window.__t??T0);window.__ready=true;});
</script></body></html>`;
}

/** Labels of the beats of one worked example (for the stepper). */
export function caseSteps(all: Slide[], s: Slide): { labels: string[]; index: number } | undefined {
  if (s.block !== 'case') return undefined;
  const i = all.indexOf(s); let a = i, z = i;
  while (a > 0 && all[a - 1].block === 'case') a--;
  while (z < all.length - 1 && all[z + 1].block === 'case') z++;
  const block = all.slice(a, z + 1);
  return { labels: block.map((x) => STEP_NAME[x.layout ?? ''] ?? 'Step'), index: i - a };
}
