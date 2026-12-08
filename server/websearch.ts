/**
 * Web search for real cases (2026-12-07, the user: "do web search first to find some real same case").
 * The order a case comes from: the lecturer's own files, then the web, then a practice situation.
 *
 * Nothing from the web reaches students on its own. A search only lists pages; the lecturer ticks the pages to use;
 * a ticked page is saved as a reference (its text, link, date and fingerprint) and then goes through the same
 * word-for-word fact check as any file (cases.ts). This keeps the product rule "only admitted inputs".
 *
 * Services (RACIKILMU_WEBSEARCH; default tavily):
 * - tavily: free 1,000 credits a month, no card (TAVILY_API_KEY). A basic search costs 1 credit and returns page text.
 * - exa: free credits each month (EXA_API_KEY); returns page text.
 * - perplexity: Perplexity Sonar through OpenRouter (OPENROUTER_KEY). Paid per search, so it is used only when chosen.
 * - searxng: a SearXNG server on this computer (SEARXNG_URL, JSON format on); free, pages are fetched afterwards.
 * - off: no web search.
 * Searches are cached for 30 days and counted per month; RACIKILMU_WEBSEARCH_MONTHLY caps them (default 900 for tavily,
 * below the free 1,000).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractText, getDocumentProxy } from 'unpdf';
import type { CaseIdea } from '../shared/course.ts';
import { DATA_DIR, ENV, sha256 } from './util.ts';

export type WebProvider = 'tavily' | 'exa' | 'perplexity' | 'searxng' | 'off';
export interface WebResult { id: string; url: string; title: string; site: string; published?: string; snippet: string; query: string; provider: WebProvider; words?: number }
export interface WebStatus { provider: WebProvider; ready: boolean; free: boolean; why?: string; used: number; limit: number; month: string }

const PROVIDERS: WebProvider[] = ['tavily', 'exa', 'perplexity', 'searxng', 'off'];
const KEYS: Partial<Record<WebProvider, string>> = { tavily: 'TAVILY_API_KEY', exa: 'EXA_API_KEY', perplexity: 'OPENROUTER_KEY', searxng: 'SEARXNG_URL' };
/** Social media, video, question sites and pages behind a login: no checkable text for a case. */
export const BLOCKED_SITES = ['facebook.com', 'instagram.com', 'tiktok.com', 'twitter.com', 'x.com', 'threads.net', 'pinterest.com', 'youtube.com', 'quora.com', 'reddit.com', 'linkedin.com', 'scribd.com', 'brainly.co.id', 'brainly.com', 'studocu.com', 'coursehero.com', 'tavily.com'];
const TIMEOUT_MS = 25_000;
const CACHE_DAYS = 30;
const MAX_PAGE_CHARS = 60_000;

/* hooks for tests: a fake fetch and a scratch folder */
let http: typeof fetch = (...a) => fetch(...a);
let env: Record<string, string | undefined> = ENV;
let dir = join(DATA_DIR, 'websearch');
export function _testHooks(h: { fetch?: typeof fetch; env?: Record<string, string | undefined>; dir?: string }) {
  if (h.fetch) http = h.fetch; if (h.env) env = h.env; if (h.dir) dir = h.dir;
}

export function webProvider(): WebProvider {
  const p = String(env.RACIKILMU_WEBSEARCH ?? 'tavily').trim().toLowerCase() as WebProvider;
  return PROVIDERS.includes(p) ? p : 'off';
}
const month = () => new Date().toISOString().slice(0, 7);
const usagePath = () => join(dir, 'usage.json');
function readUsage(): Record<string, number> { try { return JSON.parse(readFileSync(usagePath(), 'utf8')); } catch { return {}; } }
function countSearch(p: WebProvider) {
  mkdirSync(dir, { recursive: true });
  const u = readUsage(); const k = `${month()}:${p}`; u[k] = (u[k] ?? 0) + 1; writeFileSync(usagePath(), JSON.stringify(u));
}
function monthlyLimit(p: WebProvider) {
  const set = Number(env.RACIKILMU_WEBSEARCH_MONTHLY);
  if (Number.isFinite(set) && set > 0) return set;
  return p === 'tavily' ? 900 : p === 'perplexity' ? 200 : p === 'exa' ? 500 : 10_000;
}

/** What the screens show: which service, whether it can run, and how many searches this month. */
export function webStatus(): WebStatus {
  const provider = webProvider(); const used = readUsage()[`${month()}:${provider}`] ?? 0; const limit = monthlyLimit(provider);
  const base = { provider, used, limit, month: month(), free: provider !== 'perplexity' };
  if (provider === 'off') return { ...base, ready: false, why: 'Web search is off (RACIKILMU_WEBSEARCH=off).' };
  const key = KEYS[provider]!;
  if (!env[key]) return { ...base, ready: false, why: `Add ${key} to the .env file to turn on web search (${provider}).` };
  if (used >= limit) return { ...base, ready: false, why: `This month's ${limit} web searches are used up (RACIKILMU_WEBSEARCH_MONTHLY).` };
  return { ...base, ready: true };
}

export const siteOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const blocked = (url: string) => { const s = siteOf(url); return !s || BLOCKED_SITES.some((b) => s === b || s.endsWith(`.${b}`)); };
const idOf = (url: string) => sha256(url).slice(0, 10);

async function call(url: string, init: RequestInit): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await http(url, { ...init, signal: ctl.signal });
    const text = await res.text();
    if (!res.ok) throw new Error(`The web search service answered ${res.status}: ${text.slice(0, 160)}`);
    return JSON.parse(text);
  } finally { clearTimeout(t); }
}

/** Page text kept until the lecturer ticks the page (then it is saved as a reference). */
const pagePath = (id: string) => join(dir, 'pages', `${id}.txt`);
export function cachedPage(id: string): string { const p = pagePath(id); return existsSync(p) ? readFileSync(p, 'utf8') : ''; }
function keepPage(id: string, text: string) { mkdirSync(join(dir, 'pages'), { recursive: true }); writeFileSync(pagePath(id), text.slice(0, MAX_PAGE_CHARS)); }

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»', bull: '•', middot: '·', times: '×', divide: '÷', deg: '°', euro: '€', pound: '£', yen: '¥', copy: '©', reg: '®', trade: '™', minus: '−', plusmn: '±', frac12: '½', frac14: '¼', frac34: '¾', shy: '' };
/**
 * Entities to characters (`&ndash;` → "–", `&#8217;` → "’"). Search services can return page text with entities
 * left in, and a quote is checked word for word against this text (live run 2026-12-07: "2017 &ndash; 2019").
 */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e: string) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** HTML to readable text: scripts, menus and footers out; paragraphs kept apart. */
export function htmlToText(html: string): string {
  return decodeEntities(html
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|blockquote)>|<br\s*\/?>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t\r\f\v ]+/g, ' ').replace(/\n\s*\n\s*(\n\s*)+/g, '\n\n').replace(/ ?\n ?/g, '\n').trim();
}

/** Fetch one page as text (for services that return links only). PDF pages keep their page numbers. */
export async function fetchPageText(url: string): Promise<string> {
  if (blocked(url)) return '';
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await http(url, { signal: ctl.signal, headers: { 'User-Agent': 'RacikIlmu/1.0 (course research; reads one page)', Accept: 'text/html,application/pdf;q=0.9,*/*;q=0.5' } });
    if (!res.ok) return '';
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('pdf')) {
      const pdf = await getDocumentProxy(new Uint8Array(await res.arrayBuffer()));
      const { text } = await extractText(pdf, { mergePages: false });
      return (text as string[]).map((p, i) => `[page ${i + 1}]\n${p}`).join('\n\n').slice(0, MAX_PAGE_CHARS);
    }
    if (!/html|text\/plain/.test(type)) return '';
    return htmlToText(await res.text()).slice(0, MAX_PAGE_CHARS);
  } catch { return ''; } finally { clearTimeout(t); }
}

interface Raw { url: string; title: string; published?: string; snippet: string; text?: string }

async function tavily(query: string, max: number): Promise<Raw[]> {
  const j = await call('https://api.tavily.com/search', {
    method: 'POST', headers: { Authorization: `Bearer ${env.TAVILY_API_KEY}`, 'Content-Type': 'application/json' },
    // basic depth set by hand (1 credit); raw content in text form is the page the fact check reads
    body: JSON.stringify({ query, search_depth: 'basic', topic: 'general', max_results: max, include_raw_content: 'text', include_answer: false, include_images: false, country: 'indonesia', exclude_domains: BLOCKED_SITES }),
  });
  return (j.results ?? []).map((r: any) => ({ url: r.url, title: r.title ?? '', published: r.published_date, snippet: String(r.content ?? '').slice(0, 400), text: r.raw_content ?? undefined }));
}

async function exa(query: string, max: number): Promise<Raw[]> {
  const j = await call('https://api.exa.ai/search', {
    method: 'POST', headers: { 'x-api-key': String(env.EXA_API_KEY), 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, type: 'auto', numResults: max, excludeDomains: BLOCKED_SITES, contents: { text: { maxCharacters: MAX_PAGE_CHARS } } }),
  });
  return (j.results ?? []).map((r: any) => ({ url: r.url, title: r.title ?? '', published: r.publishedDate, snippet: String(r.text ?? '').replace(/\s+/g, ' ').slice(0, 400), text: r.text }));
}

async function searxng(query: string, max: number): Promise<Raw[]> {
  const base = String(env.SEARXNG_URL).replace(/\/+$/, '');
  const j = await call(`${base}/search?q=${encodeURIComponent(query)}&format=json&language=id-ID&safesearch=1`, { headers: { Accept: 'application/json' } });
  return (j.results ?? []).slice(0, max).map((r: any) => ({ url: r.url, title: r.title ?? '', published: r.publishedDate ?? undefined, snippet: String(r.content ?? '').slice(0, 400) }));
}

/** Perplexity answers with a short text and its sources; the sources are the results (their pages are fetched). */
async function perplexity(query: string, max: number): Promise<Raw[]> {
  const j = await call('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${env.OPENROUTER_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'perplexity/sonar', max_tokens: 400, messages: [{ role: 'user', content: `List real, documented cases (named organisations, with where they were published) for: ${query}. Prefer Indonesian sources.` }] }),
  });
  const msg = j.choices?.[0]?.message ?? {};
  const urls: string[] = [
    ...((msg.annotations ?? []).filter((a: any) => a.type === 'url_citation').map((a: any) => a.url_citation?.url)),
    ...(j.citations ?? []),
  ].filter(Boolean);
  const titles = new Map<string, string>((msg.annotations ?? []).map((a: any) => [a.url_citation?.url, a.url_citation?.title ?? '']));
  return [...new Set(urls)].slice(0, max).map((url) => ({ url, title: titles.get(url) || siteOf(url), snippet: '' }));
}

/**
 * One web search, cached for 30 days. Results keep only checkable pages (no social media or login walls);
 * each result's page text is kept on this computer until the lecturer ticks it or the cache expires.
 */
export async function searchWeb(query: string, max = 6): Promise<WebResult[]> {
  const st = webStatus(); if (!st.ready) throw new Error(st.why);
  const p = st.provider; const q = query.replace(/\s+/g, ' ').trim().slice(0, 380);
  const cacheFile = join(dir, 'cache', `${sha256(`${p}|${max}|${q}`).slice(0, 24)}.json`);
  if (existsSync(cacheFile)) {
    const c = JSON.parse(readFileSync(cacheFile, 'utf8'));
    if (Date.now() - Date.parse(c.at) < CACHE_DAYS * 86_400_000) return c.results;
  }
  const raw = p === 'tavily' ? await tavily(q, max) : p === 'exa' ? await exa(q, max) : p === 'searxng' ? await searxng(q, max) : await perplexity(q, max);
  countSearch(p);
  const out: WebResult[] = [];
  for (const r of raw) {
    if (!r.url || blocked(r.url) || out.some((o) => o.url === r.url)) continue;
    const id = idOf(r.url);
    const text = r.text && r.text.trim().length > 200 ? decodeEntities(r.text) : await fetchPageText(r.url);
    if (text) keepPage(id, text);
    out.push({ id, url: r.url, title: decodeEntities(r.title).replace(/\s+/g, ' ').trim().slice(0, 200) || siteOf(r.url), site: siteOf(r.url), ...(r.published ? { published: r.published.slice(0, 10) } : {}), snippet: decodeEntities(r.snippet || text.slice(0, 400)).replace(/\s+/g, ' ').trim(), query: q, provider: p, words: text ? text.split(/\s+/).length : 0 });
  }
  mkdirSync(join(dir, 'cache'), { recursive: true });
  writeFileSync(cacheFile, JSON.stringify({ at: new Date().toISOString(), results: out }));
  return out;
}

/**
 * Search words for real cases on a topic. With published cases named by the AI (search words only): one search per
 * case (up to 3), then one Indonesian topic search. Without: an Indonesian and an English topic search. A topic alone
 * mostly finds how-to pages with made-up examples (first live run, 2026-12-07: 6 of 8 pages). At most 4 searches.
 */
export function caseQueries(topic: string, ideas: CaseIdea[] = []): string[] {
  const clean = (x: string) => x.replace(/["“”?]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const t = clean(topic);
  const named = ideas.slice(0, 3).map((i) => clean(i.query || i.org)).filter(Boolean);
  const qs = named.length ? [...named, `studi kasus ${t} perusahaan Indonesia`] : [`studi kasus ${t} perusahaan Indonesia`, `${t} case study company`];
  return [...new Set(qs)].slice(0, 4);
}
