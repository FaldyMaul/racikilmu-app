/**
 * Extra visuals for the designed slide pages (round 4):
 *  - SVG charts and the "Connections" diagram (ideas joined by labelled arrows, a pulse runs along each arrow);
 *  - the four looks of a worked example: motion graphics, 3D world, block world, whiteboard;
 *  - the page runtime additions: fit-to-box text, pulses along arrows, whiteboard marker, 3D camera drift.
 *
 * Patterns follow the Module 10/11 motion guide (projects/module-1x/design_principle/AGENT_GUIDE_MOTION_VIDEO_BUILDER.md):
 * every visual is a pure function of time t (Hyperframes seekToFrame), springs as in Remotion, seeded randomness only,
 * HTML labels projected from 3D anchors, whiteboard strokes revealed left to right with a marker tip.
 */
import type { CaseLook, Diagram } from '../shared/course.ts';
import { iconSvg } from './slides_html.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const r1 = (x: number) => Math.round(x * 10) / 10;
export const fmtNum = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 1 }) : Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 10 ? 2 : 1).replace(/0$/, ''));
const decimals = (v: number) => (Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1);
/** A counting number inside SVG (the page script counts every [data-count] element). */
const svgCounter = (v: number, at: number, pre: string, suf: string, attrs: string) =>
  `<text ${attrs} data-count="${v}" data-at="${at}" data-dec="${decimals(v)}" data-pre="${esc(pre)}" data-suf="${esc(suf)}">${v < 0 ? '−' : ''}${esc(pre)}${fmtNum(Math.abs(v))}${esc(suf)}</text>`;
/** Split a label into at most two lines for SVG text. */
function twoLines(s: string, max = 16): string[] {
  if (s.length <= max) return [s];
  const words = s.split(/\s+/); let a = '';
  for (const w of words) { if ((a + ' ' + w).trim().length > max && a) break; a = (a + ' ' + w).trim(); }
  const b = s.slice(a.length).trim();
  return b ? [a, b.length > max + 4 ? `${b.slice(0, max + 2)}…` : b] : [a];
}

/* --------------------------------- SVG charts --------------------------------- */

/** Bar chart as SVG: light gridlines, bars that grow from the baseline, the key bar in the accent colour. */
export function svgBars(series: { label: string; value: number; note?: string }[], t: number[], pre: string, suf: string, W = 1100, H = 600) {
  const max = Math.max(1e-9, ...series.map((d) => Math.abs(d.value)));
  const n = series.length; const slot = W / n; const bw = Math.min(170, slot * 0.58);
  const base = H - 92; const top = 64; const span = base - top;
  const key = Math.max(0, series.findIndex((d) => /best|win|highest|lowest|key|terbaik/i.test(d.note ?? '')));
  const keyIdx = series.some((d) => /best|win|highest|lowest|key|terbaik/i.test(d.note ?? '')) ? key : series.reduce((bi, d, i) => (Math.abs(d.value) > Math.abs(series[bi].value) ? i : bi), 0);
  const grid = [1, 2, 3, 4].map((k) => `<line class="sgrid" x1="0" x2="${W}" y1="${r1(base - (span * k) / 4)}" y2="${r1(base - (span * k) / 4)}"/>`).join('');
  const bars = series.map((d, i) => {
    const h = Math.max(4, (Math.abs(d.value) / max) * span); const x = slot * i + (slot - bw) / 2; const cx = slot * i + slot / 2;
    const lines = twoLines(d.label, Math.max(10, Math.round(slot / 17)));
    return `<g class="rv hl-svg" data-at="${t[i]}">
      <rect class="sbar${i === keyIdx ? ' key' : ''}${d.value < 0 ? ' neg' : ''}" x="${r1(x)}" y="${r1(base - h)}" width="${r1(bw)}" height="${r1(h)}" rx="12" data-grow data-at="${t[i]}"/>
      ${svgCounter(d.value, t[i], pre, suf, `class="sval" x="${r1(cx)}" y="${r1(base - h - 18)}" text-anchor="middle"`)}
      <text class="sxl" x="${r1(cx)}" y="${base + 40}" text-anchor="middle">${lines.map((l, k) => `<tspan x="${r1(cx)}" dy="${k ? 30 : 0}">${esc(l)}</tspan>`).join('')}</text>
    </g>`;
  }).join('');
  return `<svg class="schart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${grid}<line class="saxis" x1="0" x2="${W}" y1="${base}" y2="${base}"/>${bars}</svg>`;
}

/** Line chart as SVG: the line draws itself, the area under it fades in, points and values appear in turn. */
export function svgLine(series: { label: string; value: number }[], t: number[], pre: string, suf: string, W = 1100, H = 560) {
  const max = Math.max(1e-9, ...series.map((d) => Math.abs(d.value))); const min = Math.min(0, ...series.map((d) => d.value));
  const base = H - 70; const top = 70; const span = base - top;
  const pts = series.map((d, i) => [r1(50 + (i * (W - 100)) / Math.max(1, series.length - 1)), r1(base - ((d.value - min) / (max - min || 1)) * span)]);
  const path = `M${pts.map((p) => p.join(' ')).join(' L')}`;
  const area = `${path} L${pts[pts.length - 1][0]} ${base} L${pts[0][0]} ${base} Z`;
  const grid = [1, 2, 3, 4].map((k) => `<line class="sgrid" x1="0" x2="${W}" y1="${r1(base - (span * k) / 4)}" y2="${r1(base - (span * k) / 4)}"/>`).join('');
  return `<svg class="schart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet"><defs><linearGradient id="ar" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--primary)" stop-opacity=".28"/><stop offset="1" stop-color="var(--primary)" stop-opacity="0"/></linearGradient></defs>
    ${grid}<line class="saxis" x1="0" x2="${W}" y1="${base}" y2="${base}"/>
    <path class="sarea rv" data-at="${t[t.length - 1]}" d="${area}" fill="url(#ar)"/>
    <path class="sline" data-draw data-at="${t[0]}" pathLength="1" d="${path}"/>
    ${pts.map((p, i) => `<g class="rv" data-at="${t[i]}"><circle class="spt" cx="${p[0]}" cy="${p[1]}" r="11"/>${svgCounter(series[i].value, t[i], pre, suf, `class="sval" x="${p[0]}" y="${r1(p[1] - 26)}" text-anchor="middle"`)}<text class="sxl" x="${p[0]}" y="${base + 42}" text-anchor="middle">${esc(series[i].label)}</text></g>`).join('')}</svg>`;
}

/* ------------------------------ Connections diagram ------------------------------ */

/**
 * Ideas joined by labelled arrows. Nodes are placed in columns by how far along the arrows they are
 * (longest path), so causes sit left of effects; more than four columns wrap into two rows.
 * Arrows are SVG curves that draw themselves; a pulse runs along each arrow once, just after it is drawn.
 */
export function diagramHtml(d: Diagram, times: number[], W: number, H: number) {
  const nodes = d.nodes; const N = nodes.length; const idx = new Map(nodes.map((x, i) => [x.id, i]));
  const edges = d.edges.filter((e) => idx.has(e.from) && idx.has(e.to));
  const layer = new Array(N).fill(0);
  for (let k = 0; k < N; k++) for (const e of edges) { const a = idx.get(e.from)!; const b = idx.get(e.to)!; if (layer[b] < layer[a] + 1 && layer[a] + 1 < N) layer[b] = layer[a] + 1; }
  const used = [...new Set(layer)].sort((a, b) => a - b); const col = layer.map((l) => used.indexOf(l)); const L = used.length;
  // place: up to 4 columns in one row; more wrap into two rows
  const rows = L > 4 ? 2 : 1; const perRow = Math.ceil(L / rows);
  const cellW = W / perRow; const rowH = H / rows;
  const members = (c: number) => nodes.map((_, i) => i).filter((i) => col[i] === c);
  const maxK = Math.max(...used.map((_, c) => members(c).length));
  const bw = Math.min(300, cellW * 0.6); const bh = Math.min(rows === 2 ? 140 : 160, (rowH / maxK) * 0.62);
  const pos: { x: number; y: number }[] = new Array(N);
  for (let c = 0; c < L; c++) {
    const r = Math.floor(c / perRow); const cc = c % perRow; const m = members(c);
    m.forEach((i, j) => { pos[i] = { x: cellW * cc + cellW / 2, y: rowH * r + (rowH * (j + 0.5)) / m.length }; });
  }
  const at = (i: number) => times[i] ?? 1;
  const paths: string[] = []; const heads: string[] = []; const labels: string[] = []; const dots: string[] = [];
  edges.forEach((e, k) => {
    const a = idx.get(e.from)!; const b = idx.get(e.to)!; const p = pos[a]; const q = pos[b];
    let P0: number[]; let P1: number[]; let P2: number[]; let P3: number[];
    const skips = Math.abs(col[b] - col[a]) > 1 && Math.floor(col[a] / perRow) === Math.floor(col[b] / perRow);
    if (skips) { // jumps over a column: arc above (or below) the boxes in between
      const rowTop = rowH * Math.floor(col[a] / perRow); const up = (p.y + q.y) / 2 - rowTop < rowH / 2;
      P0 = [p.x, p.y + (up ? -bh / 2 : bh / 2)]; P3 = [q.x, q.y + (up ? -bh / 2 - 14 : bh / 2 + 14)];
      const yy = up ? Math.max(8, Math.min(p.y, q.y) - bh / 2 - 110) : Math.max(p.y, q.y) + bh / 2 + 110; P1 = [P0[0], yy]; P2 = [P3[0], yy];
    } else if (q.x > p.x + 1 && Math.abs(q.y - p.y) < rowH * 0.6) { // forward in the same row: right side to left side
      P0 = [p.x + bw / 2, p.y]; P3 = [q.x - bw / 2 - 14, q.y]; const dx = (P3[0] - P0[0]) / 2; P1 = [P0[0] + dx, P0[1]]; P2 = [P3[0] - dx, P3[1]];
    } else if (Math.abs(q.y - p.y) >= rowH * 0.6) { // to the other row: bottom to top
      const down = q.y > p.y; P0 = [p.x, p.y + (down ? bh / 2 : -bh / 2)]; P3 = [q.x, q.y + (down ? -bh / 2 - 14 : bh / 2 + 14)]; const dy = (P3[1] - P0[1]) / 2; P1 = [P0[0], P0[1] + dy]; P2 = [P3[0], P3[1] - dy];
    } else { // backwards or same column: loop underneath
      P0 = [p.x, p.y + bh / 2]; P3 = [q.x, q.y + bh / 2 + 14]; const dip = Math.max(p.y, q.y) + bh / 2 + 90; P1 = [P0[0], dip]; P2 = [P3[0], dip];
    }
    const id = `e${k}`; const t0 = Math.max(at(a), at(b)) + 0.15;
    const dpath = `M${r1(P0[0])} ${r1(P0[1])} C${r1(P1[0])} ${r1(P1[1])} ${r1(P2[0])} ${r1(P2[1])} ${r1(P3[0])} ${r1(P3[1])}`;
    paths.push(`<path id="${id}" class="dedge" data-draw data-at="${t0}" pathLength="1" d="${dpath}"/>`);
    // arrowhead pointing along the curve's last tangent
    const ang = Math.atan2(P3[1] - P2[1], P3[0] - P2[0]) || 0; const tip = [P3[0] + Math.cos(ang) * 14, P3[1] + Math.sin(ang) * 14];
    const side = (s: number) => [tip[0] - Math.cos(ang + s) * 26, tip[1] - Math.sin(ang + s) * 26];
    heads.push(`<path class="dhead rv" data-at="${t0 + 0.5}" d="M${r1(side(0.45)[0])} ${r1(side(0.45)[1])} L${r1(tip[0])} ${r1(tip[1])} L${r1(side(-0.45)[0])} ${r1(side(-0.45)[1])}"/>`);
    dots.push(`<circle class="fdot" r="9" data-flow="${id}" data-at="${t0 + 0.35}"/>`);
    if (e.label) {
      const m = [0.125 * P0[0] + 0.375 * P1[0] + 0.375 * P2[0] + 0.125 * P3[0], 0.125 * P0[1] + 0.375 * P1[1] + 0.375 * P2[1] + 0.125 * P3[1]];
      labels.push(`<div class="at" style="left:${r1(m[0])}px;top:${r1(m[1])}px"><div class="delabel rv" data-at="${t0 + 0.4}">${esc(e.label)}</div></div>`);
    }
  });
  // the outer box holds the position (centred); the inner box is animated, so the two never fight over transform
  const boxes = nodes.map((x, i) => `<div class="at" style="left:${r1(pos[i].x)}px;top:${r1(pos[i].y)}px"><div class="dnode rv hl" data-at="${at(i)}" data-i="${i}" style="width:${r1(bw)}px;min-height:${r1(bh)}px">
    ${x.icon ? `<span class="dic">${iconSvg(x.icon, 30, 'var(--primary)')}</span>` : ''}<b>${esc(x.label)}</b>${x.note ? `<em>${esc(x.note)}</em>` : ''}</div></div>`).join('');
  return `<div class="diagram" style="width:${r1(W)}px;height:${r1(H)}px"><svg class="dsvg" viewBox="0 0 ${r1(W)} ${r1(H)}" width="${r1(W)}" height="${r1(H)}">${paths.join('')}${heads.join('')}${dots.join('')}</svg>${boxes}${labels.join('')}</div>`;
}

/* --------------------------------- block world --------------------------------- */

/**
 * Block world: every value is a tower of blocks that stacks up block by block on a grass platform,
 * while the camera turns slowly. Pixel textures are generated from a seeded random number, so every
 * frame is the same each time it is drawn. Labels are HTML, projected from the top of each tower.
 */
/**
 * Browser helpers shared by the 3D looks. placeLabels: each label (anchored at its bottom centre) moves up
 * until it touches no label placed before it, and never leaves the top of the frame. unitText: "1 month".
 */
export const WORLD_HELPERS = `function placeLabels(tops){if(!tops.length)return;const wl=tops[0].el.parentElement;const base=wl.getBoundingClientRect();const k=wl.offsetWidth?base.width/wl.offsetWidth:1;const placed=[];
 const box=function(el){const b=el.getBoundingClientRect();return {l:(b.left-base.left)/k,t:(b.top-base.top)/k,r:(b.right-base.left)/k,b:(b.bottom-base.top)/k};};
 tops.forEach(function(p){let y=p.y,down=false;p.el.style.left=p.x+'px';let r;
  // move up past any label it touches; if the top of the frame is reached, go below the labels instead
  for(let g=0;g<12;g++){p.el.style.top=y+'px';r=box(p.el);if(r.t<4){y+=4-r.t;down=true;continue;}
   const hit=placed.find(function(q){return r.l<q.r+6&&q.l<r.r+6&&r.t<q.b+6&&q.t<r.b+6;});if(!hit)break;y+=down?(hit.b-r.t+8):-(r.b-hit.t+8);}
  placed.push(r);});}
function unitText(v,suf){return Math.abs(v)===1&&/^\\s.*[a-z]s$/i.test(suf)?suf.slice(0,-1):suf;}`;

export function blocksScript(series: { label: string; value: number; note?: string }[], times: number[], pre: string, suf: string, dur: number, accent: string, primary: string, bad: string) {
  const data = JSON.stringify(series.map((d, i) => ({ l: d.label, v: Math.abs(d.value), raw: d.value, best: /best|win|lowest|highest|terbaik|result/i.test(d.note ?? ''), at: times[i] ?? 1 })));
  return `(function(){
  const data=${data};const pre=${JSON.stringify(pre)},suf=${JSON.stringify(suf)};const D=${dur};
  const cv=document.getElementById('gl');const wl=document.getElementById('wl');const lg=document.getElementById('wlegend');
  let ok=false;try{ok=!!window.THREE&&!!cv.getContext('webgl');}catch(e){}
  const max=Math.max(1e-9,...data.map(d=>d.v));
  // one block = a round amount (1, 2, 2.5 or 5 x 10^k), so the tallest tower has at most 12 blocks
  // small whole numbers (months, customers): one block each; otherwise a round amount so the tallest tower has at most 12 blocks
  const whole=data.every(d=>Number.isInteger(d.v))&&max<=12;
  const raw=max/10,p10=Math.pow(10,Math.floor(Math.log10(raw)));const unit=whole?1:[1,1.5,2,2.5,3,4,5,6,8,10].map(m=>m*p10).find(u=>u>=raw-1e-12);
  const cnt=data.map(d=>d.v>0?Math.max(1,Math.round(d.v/unit)):0);const TOP=Math.max(...cnt,1);
  const fmt=(v)=>(Math.abs(v)>=1000?v.toLocaleString('en-US',{maximumFractionDigits:1}):Number.isInteger(v)?String(v):v.toFixed(Math.abs(v)<10?2:1).replace(/0$/,''));
  ${WORLD_HELPERS}
  if(lg)lg.textContent='1 layer of blocks = '+pre+fmt(unit)+unitText(unit,suf);
  const step=(i)=>Math.min(0.16,1.3/Math.max(1,cnt[i]));
  if(!ok){cv.style.display='none';wl.innerHTML='<div class="pixbars">'+data.map((d,i)=>'<div class="pixcol"><div class="pixstack">'+Array.from({length:cnt[i]},(_,k)=>'<i data-k="'+k+'" data-i="'+i+'"></i>').join('')+'</div><b>'+(d.raw<0?'−':'')+pre+fmt(d.v)+suf+'</b><span>'+d.l+'</span></div>').join('')+'</div>';
    const bs=[...wl.querySelectorAll('i')];window.__world=(t)=>bs.forEach(e=>{const i=+e.dataset.i,k=+e.dataset.k;e.style.opacity=t>=data[i].at+k*step(i)?1:0;});return;}
  const r=new THREE.WebGLRenderer({canvas:cv,antialias:false,alpha:true,preserveDrawingBuffer:true});r.setPixelRatio(1);r.setSize(cv.width,cv.height,false);
  const sc=new THREE.Scene();const n=data.length,gap=3.4;const span=Math.max(8,n*gap+1),asp=cv.width/cv.height;
  const cam=new THREE.OrthographicCamera(-10,10,10,-10,0.1,400);
  const aim=(a)=>{const d=60;cam.position.set(d*Math.sin(a),d*0.5,d*Math.cos(a));cam.lookAt(0,TOP*0.42,0);cam.updateMatrixWorld();};
  // frame the whole scene (towers, labels, ground) for every camera angle used, with a small margin
  {let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;const p=new THREE.Vector3();
   for(let k=0;k<=6;k++){aim(0.42+0.16*Math.sin(k/6*Math.PI*2));for(const cx of [-span/2,span/2])for(const cy of [-1,TOP+2.4])for(const cz of [-2,2]){p.set(cx,cy,cz).applyMatrix4(cam.matrixWorldInverse);x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}}
   const cx=(x0+x1)/2,cy=(y0+y1)/2;let hw=(x1-x0)/2*1.06,hh=(y1-y0)/2*1.06;if(hw/hh<asp)hw=hh*asp;else hh=hw/asp;
   cam.left=cx-hw;cam.right=cx+hw;cam.top=cy+hh;cam.bottom=cy-hh;cam.updateProjectionMatrix();}
  sc.add(new THREE.AmbientLight(0xffffff,0.72));const sun=new THREE.DirectionalLight(0xffffff,0.55);sun.position.set(-5,12,7);sc.add(sun);
  let seed=7;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  function tex(rgb,grass){const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d');
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){const k=0.82+0.3*rnd();let col=rgb;if(grass&&y<4+((x*7)%3))col=[96,168,64];g.fillStyle='rgb('+col.map(v=>Math.min(255,Math.round(v*k))).join(',')+')';g.fillRect(x,y,1,1);}
    const t=new THREE.CanvasTexture(c);t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestFilter;return t;}
  const hex=(h)=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
  const mat=(t)=>new THREE.MeshLambertMaterial({map:t});
  const dirtSide=mat(tex([134,96,67],true)),grassTop=mat(tex([96,168,64],false)),dirt=mat(tex([134,96,67],false));
  const box=new THREE.BoxGeometry(1,1,1);const cube=new THREE.BoxGeometry(0.94,0.94,0.94);
  for(let x=-Math.ceil(span/2);x<=Math.ceil(span/2);x++)for(let z=-2;z<=1;z++){const m=new THREE.Mesh(box,[dirtSide,dirtSide,grassTop,dirt,dirtSide,dirtSide]);m.position.set(x,-0.5,z);sc.add(m);}
  const mats={p:mat(tex(hex('${primary}'),false)),a:mat(tex(hex('${accent}'),false)),b:mat(tex(hex('${bad}'),false))};
  // each layer of a pillar is 2 x 2 blocks
  const edge=new THREE.EdgesGeometry(cube),eMat=new THREE.LineBasicMaterial({color:0x1b1f33,transparent:true,opacity:0.5});
  const towers=data.map((d,i)=>{const x=(i-(n-1)/2)*gap;return Array.from({length:cnt[i]},(_,k)=>{const g=new THREE.Group();g.position.set(x,k+0.5,0);g.visible=false;
    for(const [dx,dz] of [[-0.5,-0.5],[0.5,-0.5],[-0.5,0.5],[0.5,0.5]]){const m=new THREE.Mesh(cube,d.raw<0?mats.b:d.best?mats.a:mats.p);m.position.set(dx,0,dz-0.5);m.add(new THREE.LineSegments(edge,eMat));g.add(m);}
    sc.add(g);return g;});});
  wl.innerHTML=data.map((d,i)=>'<span class="wlab blab'+(d.best?' best':'')+'" id="wl'+i+'"><b>'+(d.raw<0?'−':'')+pre+fmt(d.v)+unitText(d.v,suf)+'</b>'+d.l+'</span>').join('');
  const v=new THREE.Vector3();
  window.__world=function(t){
    aim(0.42+0.16*Math.sin(t/Math.max(1,D)*Math.PI*1.2));
    const W=cv.getBoundingClientRect().width,H=cv.getBoundingClientRect().height;const tops=[];
    towers.forEach((blocks,i)=>{let h=0;blocks.forEach((m,k)=>{const t0=data[i].at+k*step(i);const p=Math.max(0,Math.min(1,(t-t0)/0.28));m.visible=p>0;
        const drop=(1-p)*(1-p)*2.6;m.position.y=k+0.5+drop;if(p>0)h=k+1;});
      const el=document.getElementById('wl'+i);v.set((i-(n-1)/2)*gap,Math.max(h,0.2)+0.6,-0.5).project(cam);let y=(1-v.y)/2*H;
      tops.push({el,x:(v.x+1)/2*W,y});el.style.opacity=String(Math.max(0,Math.min(1,(t-data[i].at)/0.4)));});
    placeLabels(tops);
    r.render(sc,cam);};
})();`;
}

/* --------------------------------- look styles --------------------------------- */

/** CSS of the worked-example looks (on top of the design system). Sizes are slide pixels (1920x1080 frame). */
export function lookCss(look: CaseLook | undefined, accent: string) {
  if (look === 'whiteboard') return `
body.look-whiteboard{background:#FCFCFA radial-gradient(circle at 50% 40%,#ffffff 0,#F4F4EF 100%)!important;background-image:none}
body.look-whiteboard .glow,body.look-whiteboard .orb{display:none}
body.look-whiteboard,body.look-whiteboard b,body.look-whiteboard .head h1,body.look-whiteboard .t-num,body.look-whiteboard .lv,body.look-whiteboard p{font-family:'Segoe Print','Bradley Hand','Comic Sans MS',cursive!important;color:#1F2A5A}
body.look-whiteboard .head h1{font-weight:700;letter-spacing:0}
body.look-whiteboard .kick{color:${accent}}
body.look-whiteboard .evid,body.look-whiteboard .ev-tile,body.look-whiteboard .myth,body.look-whiteboard .real,body.look-whiteboard .fpart,body.look-whiteboard .dtable td,body.look-whiteboard .tile{background:transparent!important;box-shadow:none!important;border:0!important;position:relative}
body.look-whiteboard .ev-tile::before,body.look-whiteboard .myth::before,body.look-whiteboard .real::before,body.look-whiteboard .fpart::before,body.look-whiteboard .evid::before{content:'';position:absolute;inset:0;border:4px solid #1F2A5A;border-radius:18px 26px 14px 22px;filter:url(#rough);pointer-events:none}
body.look-whiteboard .real::before{border-color:#1F8A4C}body.look-whiteboard .myth::before{border-color:#C93C3C}
body.look-whiteboard .fpart.res::before{border-color:${accent};border-width:6px}
body.look-whiteboard .fpart.res .t-num{color:${accent}}body.look-whiteboard .fpart.res .t-lbl{color:#1F2A5A}
body.look-whiteboard .ev-tag,body.look-whiteboard .tag{background:transparent!important;border:3px solid currentColor;color:${accent}}
body.look-whiteboard .tag.good{color:#1F8A4C}body.look-whiteboard .tag.bad{color:#C93C3C}
body.look-whiteboard .track{background:transparent;border:3px solid #1F2A5A;filter:url(#rough)}
body.look-whiteboard .barh,body.look-whiteboard .bar-v{background:repeating-linear-gradient(135deg,#2457C5 0 7px,transparent 7px 15px)!important}
body.look-whiteboard .lane.win .barh{background:repeating-linear-gradient(135deg,${accent} 0 7px,transparent 7px 15px)!important}
body.look-whiteboard .strike::after{height:8px;background:#C93C3C;filter:url(#rough)}
body.look-whiteboard .dtable th{background:transparent;color:#1F2A5A;border-bottom:4px solid #1F2A5A;font-family:'Segoe Print',cursive}
body.look-whiteboard .dtable td{border-bottom:2px dashed #9AA3BD!important;border-radius:0!important}
body.look-whiteboard .op{color:${accent};font-family:'Segoe Print',cursive}
body.look-whiteboard .hl::after{border-style:dashed;background:transparent}
#marker{position:absolute;left:0;top:0;width:86px;height:86px;pointer-events:none;z-index:9;transform-origin:4px 82px;display:none}
`;
  if (look === 'blocks') return `
body.look-blocks{background:linear-gradient(#7EC8F5 0%,#BFE6FB 62%,#E8F6FD 100%)!important;background-image:linear-gradient(#7EC8F5 0%,#BFE6FB 62%,#E8F6FD 100%)!important}
body.look-blocks .glow,body.look-blocks .orb{display:none}
body.look-blocks::after{content:'';position:absolute;left:0;right:0;bottom:0;height:46px;background:
  linear-gradient(#5FA83F 0 14px,transparent 14px),repeating-linear-gradient(90deg,#8A6343 0 22px,#7A5536 22px 44px,#936B49 44px 66px);opacity:.9}
body.look-blocks .cloud{position:absolute;height:44px;background:#fff;box-shadow:44px 0 0 #fff,22px -22px 0 #fff;opacity:.9}
body.look-blocks,body.look-blocks b,body.look-blocks .head h1,body.look-blocks .t-num,body.look-blocks .lv,body.look-blocks p,body.look-blocks td,body.look-blocks th{font-family:Consolas,'Cascadia Mono','Courier New',monospace!important;letter-spacing:0}
body.look-blocks .head h1{color:#fff;text-shadow:4px 4px 0 #2B2F45,0 0 0 #000;font-weight:800}
body.look-blocks .kick{color:#2B2F45}body.look-blocks .kick i{background:#2B2F45}
body.look-blocks .evid,body.look-blocks .ev-tile,body.look-blocks .myth,body.look-blocks .real,body.look-blocks .fpart,body.look-blocks .dtable td,body.look-blocks .formula-line{border-radius:0!important;border:6px solid #2B2F45!important;box-shadow:inset -8px -8px 0 rgba(0,0,0,.22),inset 8px 8px 0 rgba(255,255,255,.35)!important;background:#C9A77A!important}
body.look-blocks .real{background:#9BD27A!important}body.look-blocks .myth{background:#E8B4A8!important}
body.look-blocks .fpart.res{background:${accent}!important}body.look-blocks .fpart.res .t-lbl,body.look-blocks .fpart.res .t-num{color:#2B2F45}
body.look-blocks .ev-tag,body.look-blocks .tag{border-radius:0!important;background:#2B2F45!important;color:#fff!important}
body.look-blocks .dtable th{border-radius:0!important;background:#2B2F45}
body.look-blocks .hl::after{border-radius:0;border-width:6px}
body.look-blocks .wlab{border-radius:0;border:4px solid #2B2F45;background:#FFF8E7;box-shadow:4px 4px 0 rgba(0,0,0,.25)}
body.look-blocks .wlab b{font-family:Consolas,monospace}
.wlegend{position:absolute;right:16px;top:12px;padding:8px 16px;background:#2B2F45;color:#fff;font:700 24px Consolas,monospace}
body.look-blocks .formula-line,body.look-blocks .formula-line span{color:#2B2F45!important;font-family:Consolas,monospace}
body.look-blocks .formula-line .op-s{color:#fff!important;text-shadow:3px 3px 0 #2B2F45}
body.look-blocks .formula-line .res{background:${accent};padding:2px 12px;border:4px solid #2B2F45}
body.look-blocks .blab b{font-size:34px}body.look-blocks .blab{font-size:20px}
body.look-blocks .src{color:#2B2F45}
.pixbars{display:flex;align-items:flex-end;gap:40px;height:560px;justify-content:center}.pixcol{display:flex;flex-direction:column;align-items:center;gap:8px}
.pixstack{display:flex;flex-direction:column-reverse;gap:3px}.pixstack i{width:56px;height:44px;background:var(--primary);border:3px solid #2B2F45}
`;
  if (look === 'world3d') return `
body.look-world3d .tilt3d{transform-style:preserve-3d;will-change:transform}
body.look-world3d .body{perspective:1800px}
body.look-world3d .myth,body.look-world3d .real,body.look-world3d .dtable td,body.look-world3d .fpart{box-shadow:0 30px 60px rgba(18,35,89,.16),0 6px 0 rgba(18,35,89,.08)!important}
`;
  return '';
}

/** Hand-drawn wobble for whiteboard strokes and a marker pen that follows what is being written. */
export const whiteboardDefs = (accent: string) => `<svg width="0" height="0" style="position:absolute"><filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter></svg>
<svg id="marker" viewBox="0 0 86 86" aria-hidden="true"><g transform="rotate(-38 43 43)"><rect x="34" y="-6" width="18" height="70" rx="5" fill="#2B2F45"/><rect x="34" y="44" width="18" height="10" fill="${accent}"/><path d="M34 64 L52 64 L46 80 L40 80 Z" fill="#E9E5DA"/><path d="M40 80 L46 80 L43 88 Z" fill="#1F2A5A"/></g></svg>`;

/**
 * Page runtime added to every designed page (plain JS, runs inside the page script after setTime is defined):
 * fit-to-box, pulses along arrows, whiteboard writing with the marker, 3D camera drift for cards.
 */
export const RUNTIME = `
const LOOK=document.body.dataset.look||'';
const dots=q('.fdot');const tilts=q('.tilt3d');const marker=document.getElementById('marker');
const baseSet=window.setTime;
window.setTime=function(t){
  baseSet(t);
  for(const c of dots){const p=document.getElementById(c.dataset.flow);if(!p)continue;const u=(t-+c.dataset.at)/0.9;
    if(u<0||u>1){c.style.opacity='0';continue;}const L=p.getTotalLength();const pt=p.getPointAtLength(L*u);c.setAttribute('cx',pt.x);c.setAttribute('cy',pt.y);c.style.opacity=String(Math.min(1,u*6,(1-u)*6));}
  if(LOOK==='whiteboard'){let cur=null,cp=0;
    for(const e of els){const p=clamp((t-+e.dataset.at)/0.9);e.style.opacity=p>0?'1':'0';e.style.transform='none';e.style.clipPath=p>=1||p<=0?'none':'inset(-30px '+((1-ease(p))*100)+'% -30px -30px)';if(p>0&&p<1&&(!cur||+e.dataset.at>=+cur.dataset.at)){cur=e;cp=p;}}
    if(marker){if(cur){const r=cur.getBoundingClientRect();marker.style.display='block';const x=r.left+r.width*ease(cp),y=r.top+r.height*0.55+Math.sin(t*22)*6;marker.style.transform='translate('+(x-4)+'px,'+(y-82)+'px)';}else marker.style.display='none';}}
  if(tilts.length){const k=Math.sin(Math.min(1,t/Math.max(1,D))*Math.PI);for(const e of tilts){const a=clamp((t-+(e.dataset.at||0))/1.2);const s=spring(a);e.style.transform='rotateY('+(-28*(1-s)-6+9*k).toFixed(2)+'deg) rotateX('+(8-4*k).toFixed(2)+'deg) translateZ('+(-160*(1-s)).toFixed(1)+'px)';}}
};
if(tilts.length&&!window.__world)window.__world=function(){};
window.__ready=false;
function fitAll(){
  for(const e of q('.fit1')){let f=parseFloat(getComputedStyle(e).fontSize);for(let k=0;k<45&&e.scrollWidth>e.clientWidth+1&&f>16;k++){f*=0.94;e.style.fontSize=f.toFixed(1)+'px';}}
  const b=document.querySelector('.body');if(!b||!b.children.length)return;
  const kids=[...b.children];kids.forEach(c=>c.style.zoom='');
  const ch=b.clientHeight,cw=b.clientWidth;let h=0,w=0;for(const c of kids){const s=getComputedStyle(c);if(s.position==='absolute')continue;h+=c.offsetHeight+parseFloat(s.marginTop)+parseFloat(s.marginBottom);w=Math.max(w,c.scrollWidth,c.offsetWidth);}
  if(!h||!w)return;const z=Math.max(0.55,Math.min(1.16,(ch-40)/h,cw/w));if(Math.abs(z-1)>0.02)kids.forEach(c=>{c.style.zoom=z.toFixed(3);});
}
`;
