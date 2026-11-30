/**
 * "Designed" video look: each slide is an HTML/CSS page (1920x1080) whose parts appear in time
 * with the narration, with a coral highlight ring on the part being explained
 * (benchmark: Module 10/11 "Hyperframes" pages, html/shot_XXX.html + seekToFrame).
 *
 * Pages are deterministic: window.setTime(t) draws the exact state at time t, so frames can be
 * captured one by one through the Chrome DevTools Protocol and turned into video with ffmpeg.
 */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contentBox, defaultLayout, itemsOf } from '../shared/video.ts';
export { contentBox, defaultLayout, itemsOf };
import { APP_DIR, ENV, sleep } from './util.ts';

/* ---------------------------------- icons ---------------------------------- */

export const ICONS = ['wallet', 'banknote', 'coins', 'piggy-bank', 'hand-coins', 'circle-dollar-sign', 'trending-up', 'trending-down', 'chart-line', 'chart-column',
  'chart-pie', 'calculator', 'receipt', 'file-text', 'scale', 'target', 'lightbulb', 'users', 'user', 'building-2', 'store', 'shopping-cart', 'factory', 'truck', 'package',
  'rocket', 'shield-check', 'triangle-alert', 'clock', 'calendar', 'hourglass', 'circle-check', 'circle-x', 'arrow-right', 'refresh-cw', 'layers', 'puzzle', 'briefcase',
  'handshake', 'landmark', 'percent', 'gauge', 'flag', 'search', 'message-circle', 'book-open', 'graduation-cap', 'sparkles', 'list-checks', 'git-compare', 'database', 'globe'];

const iconCache = new Map<string, string>();
/** Inline SVG for a lucide icon (read from the lucide-react package that the web app already uses). */
export function iconSvg(name: string, size = 48, color = 'currentColor') {
  const n = ICONS.includes(name) ? name : 'lightbulb';
  if (!iconCache.has(n)) {
    const src = readFileSync(join(APP_DIR, 'node_modules', 'lucide-react', 'dist', 'esm', 'icons', `${n}.mjs`), 'utf8');
    // The module declares `const __iconData = { name, size, node: [...], aliases?: [...] };` (plain data).
    const obj = src.match(/const __iconData = (\{[\s\S]*?\n\});/)?.[1] ?? '{"node":[]}';
    const nodes = (Function(`"use strict";return (${obj});`)() as { node: [string, Record<string, string>][] }).node ?? [];
    iconCache.set(n, nodes.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join(''));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconCache.get(n)}</svg>`;
}

/* --------------------------------- layout --------------------------------- */




export { revealTimes, slidePage, type PageInput } from './slide_page.ts';

/**
 * three.js (MIT, vendored from the Module 10 assets) and the worked-example scene kit next to the pages, for 3D beats.
 * A copy that differs from the app's file (the kit was improved) is replaced.
 */
export function ensureVendor(dir: string) {
  mkdirSync(dir, { recursive: true });
  for (const name of ['three.min.js', 'casekit.js']) {
    const src = join(APP_DIR, 'server', 'vendor', name); const dst = join(dir, name);
    if (!existsSync(src)) continue;
    if (!existsSync(dst) || statSync(dst).size !== statSync(src).size || readFileSync(dst, 'utf8') !== readFileSync(src, 'utf8')) copyFileSync(src, dst);
  }
}

/** Copy the two variable fonts next to the pages once. */
export function ensureFonts(dir: string) {
  mkdirSync(dir, { recursive: true });
  const nm = join(APP_DIR, 'node_modules', '@fontsource-variable');
  const pairs: [string, string][] = [[join(nm, 'inter', 'files', 'inter-latin-wght-normal.woff2'), 'inter.woff2'], [join(nm, 'plus-jakarta-sans', 'files', 'plus-jakarta-sans-latin-wght-normal.woff2'), 'plus-jakarta-sans.woff2']];
  for (const [src, name] of pairs) if (!existsSync(join(dir, name)) && existsSync(src)) copyFileSync(src, join(dir, name));
}

/* ------------------------------ frame capture ------------------------------ */

function browserPath() {
  const c = [ENV.RACIKILMU_BROWSER, 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean) as string[];
  const p = c.find((x) => existsSync(x));
  if (!p) throw new Error('No Chrome or Edge browser was found to draw the designed slides. Install one, or set RACIKILMU_BROWSER in .env.');
  return p;
}
const freePort = () => new Promise<number>((res) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); }); });

/** Does this slide page draw a 3D scene (three.js)? Only those need the browser's software 3D engine. */
export const needsWebgl = (pageFile: string) => { try { return /three\.min\.js/.test(readFileSync(pageFile, 'utf8')); } catch { return true; } };

/** Memory of a process and all its children in MB (Linux only, read from /proc; 0 elsewhere). For the diagnostics log. */
export function treeRssMb(pid?: number): number {
  if (!pid || process.platform !== 'linux') return 0;
  try {
    const kids = new Map<number, number[]>(); const rss = new Map<number, number>();
    for (const d of readdirSync('/proc')) {
      if (!/^\d+$/.test(d)) continue;
      try {
        const st = readFileSync(`/proc/${d}/status`, 'utf8');
        const pp = Number(st.match(/^PPid:\s+(\d+)/m)?.[1]); const kb = Number(st.match(/^VmRSS:\s+(\d+)/m)?.[1] ?? 0);
        rss.set(Number(d), kb); kids.set(pp, [...(kids.get(pp) ?? []), Number(d)]);
      } catch { /* gone */ }
    }
    let kb = 0; const todo = [pid];
    while (todo.length) { const p = todo.pop()!; kb += rss.get(p) ?? 0; todo.push(...(kids.get(p) ?? [])); }
    return Math.round(kb / 1024);
  } catch { return 0; }
}

/** A small headless browser session used to photograph the slides. */
export class Capture {
  private ws!: WebSocket; private id = 0; private pending = new Map<number, (v: any) => void>();
  private proc!: ReturnType<typeof spawn>; private prof!: string;
  /** webgl: start the software 3D engine (only 3D slides need it; without it the browser uses less memory). */
  private opts: { webgl?: boolean };
  constructor(opts: { webgl?: boolean } = {}) { this.opts = opts; }
  get pid() { return this.proc?.pid; }
  async open() {
    const port = await freePort();
    this.prof = mkdtempSync(join(tmpdir(), 'racik_cap_'));
    const low = ENV.RACIKILMU_LOW_MEMORY === '1';
    const gl = !low || this.opts.webgl !== false ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--disable-gpu', '--disable-3d-apis'];
    this.proc = spawn(browserPath(), ['--headless=new', ...gl, `--remote-debugging-port=${port}`, `--user-data-dir=${this.prof}`, '--window-size=1920,1080',
      '--force-device-scale-factor=1', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--allow-file-access-from-files',
      // small hosts: one renderer, no background services, a smaller script heap and smaller caches
      ...(low ? ['--renderer-process-limit=1', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--disable-sync',
        '--disable-features=Translate,MediaRouter,OptimizationHints,BackForwardCache,AudioServiceOutOfProcess', '--js-flags=--max-old-space-size=192', '--disk-cache-size=1048576', '--media-cache-size=1048576'] : []),
      'about:blank'], { stdio: 'ignore' });
    let url: string | undefined;
    for (let i = 0; i < 80 && !url; i++) {
      await sleep(250);
      url = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json() as Promise<any[]>).then((l) => l.find((t) => t.type === 'page')?.webSocketDebuggerUrl).catch(() => undefined);
    }
    if (!url) throw new Error('The browser used to draw the slides did not start.');
    this.ws = new WebSocket(url);
    await new Promise((r, j) => { this.ws.addEventListener('open', r, { once: true }); this.ws.addEventListener('error', j, { once: true }); });
    this.ws.addEventListener('message', (ev) => { const m = JSON.parse(String(ev.data)); if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)!(m); this.pending.delete(m.id); } });
    await this.send('Page.enable');
    await this.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  }
  send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr: string) { return (await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.value; }
  async load(fileUrl: string) {
    await this.send('Page.navigate', { url: fileUrl });
    // ready = the page script ran, fonts are loaded and text was fitted to its boxes
    for (let i = 0; i < 80; i++) { if (await this.eval("typeof window.setTime==='function'&&document.fonts.status==='loaded'&&window.__ready!==false")) return; await sleep(100); }
    throw new Error('A designed slide did not load in time.');
  }
  async shot(t: number): Promise<Buffer> {
    await this.eval(`window.setTime(${t})`);
    const r = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
    return Buffer.from(r.data, 'base64');
  }
  close() {
    try { this.ws?.close(); } catch { /* closed */ }
    try { this.proc?.kill(); } catch { /* gone */ }
    setTimeout(() => { try { rmSync(this.prof, { recursive: true, force: true }); } catch { /* locked */ } }, 1500);
  }
  /** Close and wait until the browser has really exited (its memory is free), at most 5 s. */
  async shut() {
    const p = this.proc;
    const gone = !p || p.exitCode !== null || p.signalCode !== null ? Promise.resolve() : new Promise<void>((ok) => { p.once('exit', () => ok()); setTimeout(ok, 5000); });
    this.close();
    await gone;
  }
}

/**
 * Photograph one slide: full frame rate only while something moves (0.5 s after each reveal),
 * one held frame in between. Returns an ffmpeg concat list (images with durations).
 */
export async function captureSlide(cap: Capture, pageFile: string, outDir: string, dur: number): Promise<string> {
  mkdirSync(outDir, { recursive: true });
  await cap.load(`file:///${pageFile.replace(/\\/g, '/')}`);
  const ats: number[] = await cap.eval("[...new Set([...document.querySelectorAll('[data-at]')].map(e=>Math.round(+e.dataset.at*100)/100))].filter(x=>isFinite(x)).sort((a,b)=>a-b)");
  // 3D worlds move continuously: photograph every frame
  const continuous: boolean = await cap.eval("typeof window.__world==='function'");
  const fps = 25; const step = 1 / fps; const times: number[] = [];
  let t = 0;
  for (const at of [...ats.filter((x) => x < dur), dur]) {
    if (at > t) { times.push(t); t = at; }                                   // hold until the next change
    const end = continuous ? dur : Math.min(dur, at + 1.25);
    for (; t < end - 1e-6; t += step) times.push(Math.round(t * 1000) / 1000); // animate
  }
  if (!times.length || times[times.length - 1] < dur - 1e-6) times.push(Math.min(t, dur - step));
  const lines: string[] = [];
  for (let i = 0; i < times.length; i++) {
    const f = join(outDir, `f${String(i).padStart(4, '0')}.jpg`);
    writeFileSync(f, await cap.shot(times[i]));
    const d = (i + 1 < times.length ? times[i + 1] : dur) - times[i];
    lines.push(`file '${f.replace(/\\/g, '/')}'`, `duration ${Math.max(step, d).toFixed(3)}`);
  }
  lines.push(`file '${join(outDir, `f${String(times.length - 1).padStart(4, '0')}.jpg`).replace(/\\/g, '/')}'`);
  const list = join(outDir, 'frames.txt'); writeFileSync(list, lines.join('\n'));
  return list;
}
