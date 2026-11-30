/**
 * Spike driver: opens the spike page in a fresh, visible Chrome or Edge window (its own temporary profile), lets it
 * make the video, saves the MP4 it offers, and measures the browser's peak memory (all its processes, Windows working
 * set, sampled by memwatch.ps1). Writes <out>/<tag>.json.
 *
 *   node scripts/render/spike-run.ts --browser chrome|edge --base http://localhost:5191 --out <dir> --tag name [--query "qp=22"]
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const arg = (k: string, d = '') => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const which = arg('--browser', 'chrome');
const base = arg('--base', 'http://localhost:5191');
const out = resolve(arg('--out', '.'));
const tag = arg('--tag', `spike_${which}`);
const query = arg('--query', '');
const EXE = { chrome: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', edge: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' }[which]!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });

mkdirSync(out, { recursive: true });
const dl = join(out, `${tag}_download`); rmSync(dl, { recursive: true, force: true }); mkdirSync(dl, { recursive: true });
const prof = mkdtempSync(join(tmpdir(), 'racik_spike_'));
const port = await freePort();
const proc = spawn(EXE, [`--user-data-dir=${prof}`, `--remote-debugging-port=${port}`, '--no-first-run', '--no-default-browser-check', '--disable-features=Translate', '--window-size=1280,1000', 'about:blank'], { stdio: 'ignore' });
const memFile = join(out, `${tag}.mem.json`); rmSync(memFile, { force: true });
const mem = spawn('powershell', ['-NoProfile', '-File', join(import.meta.dirname, 'memwatch.ps1'), '-RootPid', String(proc.pid), '-Out', memFile], { stdio: 'ignore' });

let pageWs = ''; let browserWs = '';
for (let i = 0; i < 80 && !pageWs; i++) {
  await sleep(250);
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as any[];
    pageWs = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? '';
    browserWs = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json() as any).webSocketDebuggerUrl;
  } catch { /* starting */ }
}
if (!pageWs) throw new Error('browser did not start');
const cdp = (url: string) => {
  const ws = new WebSocket(url); let id = 0; const pend = new Map<number, (m: any) => void>();
  const ready = new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  ws.addEventListener('message', (e) => { const m = JSON.parse(String(e.data)); if (m.id && pend.has(m.id)) { pend.get(m.id)!(m); pend.delete(m.id); } });
  const send = async (method: string, params: Record<string, unknown> = {}) => { await ready; const i = ++id; return new Promise<any>((ok, fail) => { pend.set(i, (m) => (m.error ? fail(new Error(`${method}: ${m.error.message}`)) : ok(m.result))); ws.send(JSON.stringify({ id: i, method, params })); }); };
  return { send, close: () => ws.close() };
};
const browser = cdp(browserWs); const page = cdp(pageWs);
await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, eventsEnabled: true });
const ev = async (expr: string) => (await page.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;
const version = (await browser.send('Browser.getVersion')).product;
const url = `${base}${arg('--page', '/spike/local-render/index.html')}?auto=1${query ? `&${query}` : ''}`;
console.log(`${version}: ${url}`);
// --eval "<expression>": only open the page (not started) and print the expression's value
if (process.argv.includes('--eval')) {
  await page.send('Page.navigate', { url: url.replace('auto=1', 'probe=1') }); await sleep(2500);
  console.log(JSON.stringify(await ev(arg('--eval')), null, 1));
  await browser.send('Browser.close').catch(() => undefined); setTimeout(() => process.exit(0), 1500);
  await sleep(1e9);
}
const t0 = Date.now();
await page.send('Page.navigate', { url });
let last = '';
for (;;) {
  await sleep(2000);
  const done = await ev('window.__spikeDone===true').catch(() => false);
  const line = await ev("(document.getElementById('log')?.textContent||'').trim().split('\\n').pop()").catch(() => '');
  if (line && line !== last) { console.log(`  ${line}`); last = line; }
  if (done) break;
  if (Date.now() - t0 > 45 * 60_000) { console.log('timed out'); break; }
}
const R = await ev('JSON.stringify(window.__spike)').then((s: string) => JSON.parse(s)).catch(() => ({}));
// wait for the download to finish
let file = '';
for (let i = 0; i < 120 && R.ok; i++) {
  const f = readdirSync(dl).find((x) => x.endsWith('.mp4'));
  if (f && !readdirSync(dl).some((x) => x.endsWith('.crdownload'))) { file = join(dl, f); if (statSync(file).size === R.bytes) break; }
  await sleep(500);
}
await browser.send('Browser.close').catch(() => undefined);
await new Promise((r) => { mem.on('exit', r); setTimeout(r, 15000); });
const memRes = existsSync(memFile) ? JSON.parse(readFileSync(memFile, 'utf8').replace(/^\uFEFF/, '')) : null;
const res = { tag, browser: version, wallSec: Math.round((Date.now() - t0) / 100) / 10, file, memory: memRes, spike: R };
writeFileSync(join(out, `${tag}.json`), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ok: R.ok, error: R.error, sec: R.sec, secPerVideoSec: R.secPerVideoSec, bytes: R.bytes, encoder: R.encoder, support: R.support, heapMaxMb: R.heapMaxMb, memory: memRes, file }, null, 1));
setTimeout(() => { try { rmSync(prof, { recursive: true, force: true }); } catch { /* locked */ } process.exit(0); }, 1500);
