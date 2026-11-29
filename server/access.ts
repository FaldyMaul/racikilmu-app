/**
 * Shared test password for a hosted copy. Active only when RACIKILMU_ACCESS_PASSWORD is set
 * (a host secret, never in the repo); local development without it is unchanged.
 * A small sign-in page sets an HttpOnly cookie, so pictures, audio and video load normally after sign-in.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ENV, sleep } from './util.ts';

const PASSWORD = ENV.RACIKILMU_ACCESS_PASSWORD ?? '';
const COOKIE = 'racik_access';
const LOGIN_PATH = '/__signin';
const TOKEN = PASSWORD ? createHmac('sha256', PASSWORD).update('racikilmu-access-v1').digest('hex') : '';

export const accessOn = Boolean(PASSWORD);

function same(a: string, b: string) {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function cookieToken(req: IncomingMessage) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return '';
}

/** Only same-site paths, so the sign-in form can't redirect elsewhere. */
const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : '/');

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(res: ServerResponse, next: string, wrong: boolean) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>RacikIlmu Studio · sign in</title>
<style>
  :root { color-scheme: light dark; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: Canvas; color: CanvasText; }
  form { width: min(22rem, 90vw); display: grid; gap: .75rem; padding: 2rem; border: 1px solid color-mix(in srgb, CanvasText 15%, transparent); border-radius: .75rem; }
  h1 { margin: 0; font-size: 1.25rem; } p { margin: 0; opacity: .75; font-size: .9rem; }
  input, button { font: inherit; padding: .6rem .75rem; border-radius: .5rem; border: 1px solid color-mix(in srgb, CanvasText 25%, transparent); }
  button { cursor: pointer; background: #2563eb; color: #fff; border-color: #2563eb; }
  .err { color: #dc2626; opacity: 1; }
</style></head><body>
<form method="post" action="${LOGIN_PATH}">
  <h1>RacikIlmu Studio</h1>
  <p>This is a test copy. Enter the password you were given.</p>
  ${wrong ? '<p class="err">That password is not right. Try again.</p>' : ''}
  <input type="hidden" name="next" value="${esc(next)}">
  <input type="password" name="password" placeholder="Password" autocomplete="current-password" autofocus required>
  <button type="submit">Sign in</button>
</form></body></html>`;
  // 200, so the host's health check sees a running app
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}

function readForm(req: IncomingMessage): Promise<URLSearchParams> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c: Buffer) => { body += c; if (body.length > 4096) { reject(new Error('too long')); req.destroy(); } });
    req.on('end', () => resolve(new URLSearchParams(body)));
    req.on('error', reject);
  });
}

/** true: the request may continue. false: this function already answered it. */
export async function checkAccess(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  if (!accessOn) return true;
  if (url.pathname === LOGIN_PATH && req.method === 'POST') {
    const form = await readForm(req).catch(() => new URLSearchParams());
    const next = safeNext(form.get('next'));
    if (!same(form.get('password') ?? '', PASSWORD)) { await sleep(800); page(res, next, true); return false; }
    const secure = String(req.headers['x-forwarded-proto'] ?? '').includes('https') ? '; Secure' : '';
    res.writeHead(303, { Location: next, 'Set-Cookie': `${COOKIE}=${TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`, 'Cache-Control': 'no-store' });
    res.end(); return false;
  }
  if (same(cookieToken(req), TOKEN)) return true;
  if (url.pathname.startsWith('/api/')) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Please sign in again (reload the page).' })); return false;
  }
  page(res, safeNext(url.pathname + url.search), false); return false;
}
