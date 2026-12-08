// Web search for real cases (2026-12-07): no real request is made; a fake fetch answers like each service.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CourseDoc } from '../shared/course.ts';
import { citeable } from '../shared/course.ts';
import { _testHooks, caseQueries, decodeEntities, htmlToText, searchWeb, webStatus } from './websearch.ts';
import { admitWebPages, findWebCases, mentionsOf } from './webcases.ts';
import { scanSources, sourceText } from './admission.ts';
import { courseDir } from './store.ts';

const PAGE = `<html><head><script>track()</script><style>p{}</style></head><body><nav>Menu Home</nav><article><h1>Kedai kopi memangkas biaya</h1>
<p>PT Kopi Kenangan mencatat penjualan naik 30 persen setelah membuka gerai baru pada 2023, menurut laporan perusahaan.</p>
<p>${'Perusahaan itu menata ulang arus kasnya dan menunda belanja modal selama enam bulan. '.repeat(20)}</p></article><footer>Hak cipta</footer></body></html>`;

function fakeWeb(log: { url: string; body?: any; headers?: any }[]) {
  return (async (url: string | URL, init?: RequestInit) => {
    const u = String(url); log.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : undefined, headers: init?.headers });
    const json = (j: unknown) => new Response(JSON.stringify(j), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.startsWith('https://api.tavily.com/search')) return json({ results: [
      { url: 'https://www.kompas.com/a', title: 'Kedai kopi memangkas biaya', content: 'Penjualan naik 30 persen', raw_content: htmlToText(PAGE), published_date: '2024-05-02T00:00:00Z' },
      { url: 'https://www.instagram.com/p/x', title: 'Post', content: 'foto', raw_content: 'x' },
      { url: 'https://tavily.com/knowledge/company/abc', title: 'Burn Rate Podcast', content: 'Company directory', raw_content: 'Industry: media' },
      { url: 'https://www.kompas.com/a', title: 'Duplicate', content: '', raw_content: '' },
      { url: 'https://example.org/b', title: 'Contoh tanpa teks', content: 'snippet only', raw_content: '' },
    ] });
    if (u.startsWith('https://openrouter.ai/')) return json({ choices: [{ message: { content: 'Cases…', annotations: [{ type: 'url_citation', url_citation: { url: 'https://katadata.co.id/c', title: 'Katadata case' } }] } }] });
    if (u === 'https://katadata.co.id/c' || u === 'https://example.org/b') return new Response(PAGE, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
}

test('web search is off until its key is set, and stops at the monthly cap', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ws-'));
  _testHooks({ dir, env: {} });
  assert.equal(webStatus().provider, 'tavily');
  assert.equal(webStatus().ready, false);
  assert.match(webStatus().why ?? '', /TAVILY_API_KEY/);
  _testHooks({ env: { RACIKILMU_WEBSEARCH: 'off', TAVILY_API_KEY: 'k' } });
  assert.equal(webStatus().ready, false);
  _testHooks({ env: { RACIKILMU_WEBSEARCH: 'nonsense', TAVILY_API_KEY: 'k' } });
  assert.equal(webStatus().provider, 'off');
  _testHooks({ env: { TAVILY_API_KEY: 'k', RACIKILMU_WEBSEARCH_MONTHLY: '1' } });
  assert.equal(webStatus().ready, true);
  writeFileSync(join(dir, 'usage.json'), JSON.stringify({ [`${new Date().toISOString().slice(0, 7)}:tavily`]: 1 }));
  assert.equal(webStatus().ready, false);
  assert.match(webStatus().why ?? '', /used up/);
  rmSync(dir, { recursive: true, force: true });
});

test('Tavily: one basic search with page text; social media, duplicates and empty pages handled; cached', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ws-')); const log: any[] = [];
  _testHooks({ dir, env: { TAVILY_API_KEY: 'tvly-test' }, fetch: fakeWeb(log) });
  const r = await searchWeb('studi kasus arus kas kedai kopi');
  const call = log.find((x) => x.url.startsWith('https://api.tavily.com'));
  assert.equal(call.headers.Authorization, 'Bearer tvly-test');
  assert.equal(call.body.search_depth, 'basic');            // 1 credit, never the 2-credit "advanced"
  assert.equal(call.body.include_raw_content, 'text');
  assert.ok(call.body.exclude_domains.includes('instagram.com'));
  assert.deepEqual(r.map((x) => x.site), ['kompas.com', 'example.org']); // instagram and the search service's own directory dropped, duplicate dropped
  assert.equal(r[0].published, '2024-05-02');
  assert.ok((r[0].words ?? 0) > 100);
  assert.ok(log.some((x) => x.url === 'https://example.org/b'), 'a result without text is fetched');
  assert.ok(existsSync(join(dir, 'pages', `${r[0].id}.txt`)));
  const usage = JSON.parse(readFileSync(join(dir, 'usage.json'), 'utf8'));
  assert.equal(Object.values(usage)[0], 1);
  const again = await searchWeb('studi kasus arus kas kedai kopi');
  assert.deepEqual(again, r);
  assert.equal(log.filter((x) => x.url.startsWith('https://api.tavily.com')).length, 1, 'the second search comes from the cache');
  rmSync(dir, { recursive: true, force: true });
});

test('Perplexity through OpenRouter: the cited pages become the results and are fetched', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ws-')); const log: any[] = [];
  _testHooks({ dir, env: { RACIKILMU_WEBSEARCH: 'perplexity', OPENROUTER_KEY: 'or-test' }, fetch: fakeWeb(log) });
  assert.equal(webStatus().free, false);
  const r = await searchWeb('cash flow case');
  assert.equal(log[0].body.model, 'perplexity/sonar');
  assert.deepEqual(r.map((x) => x.url), ['https://katadata.co.id/c']);
  assert.equal(r[0].title, 'Katadata case');
  assert.ok((r[0].words ?? 0) > 100);
  rmSync(dir, { recursive: true, force: true });
});

test('entities become characters, so quotes can be checked word for word', () => {
  assert.equal(decodeEntities('selama 2017 &ndash; 2019, &#8220;bakar uang&#8221; &amp; PHK&hellip; &#x2014; &unknown;'), 'selama 2017 – 2019, “bakar uang” & PHK… — &unknown;');
  assert.match(htmlToText('<p>Rp&nbsp;9,8 triliun &ndash; per kuartal</p>'), /^Rp 9,8 triliun – per kuartal$/);
});

test('page text: scripts, menus and footers are dropped; paragraphs stay apart', () => {
  const t = htmlToText(PAGE);
  assert.doesNotMatch(t, /track\(\)|Menu Home|Hak cipta|p\{\}/);
  assert.match(t, /PT Kopi Kenangan mencatat penjualan naik 30 persen/);
  assert.match(t, /\n\n/);
});

test('case searches: named published cases first, then one Indonesian topic search; without names, Indonesian and English', () => {
  const ideas = [{ org: 'Garuda Indonesia', query: 'Garuda Indonesia laporan keuangan 2018' }, { org: 'eFishery', query: 'eFishery laporan keuangan' }, { org: 'Zenius', query: '' }, { org: 'Fourth', query: 'never searched' }];
  assert.deepEqual(caseQueries('Mengapa Laba Tidak Sama dengan "Kas"?', ideas), ['Garuda Indonesia laporan keuangan 2018', 'eFishery laporan keuangan', 'Zenius', 'studi kasus Mengapa Laba Tidak Sama dengan Kas perusahaan Indonesia']);
  assert.deepEqual(caseQueries('Arus kas dan runway'), ['studi kasus Arus kas dan runway perusahaan Indonesia', 'Arus kas dan runway case study company']);
});

test('a page counts as naming a case when it names the organisation, also without PT, Tbk or (Persero)', () => {
  const ideas = [{ org: 'PT Garuda Indonesia (Persero) Tbk', query: 'q' }, { org: 'eFishery', query: 'q' }, { org: 'X', query: 'q' }];
  assert.deepEqual(mentionsOf('Pada 2018 Garuda Indonesia melaporkan laba bersih', ideas), ['PT Garuda Indonesia (Persero) Tbk']);
  assert.deepEqual(mentionsOf('Startup Y punya Rp 2 miliar di bank', ideas), []);
  assert.deepEqual(mentionsOf('EFISHERY dan investornya', ideas), ['eFishery']);
  const more = [{ org: 'GoTo Gojek Tokopedia', query: 'q' }, { org: 'AirAsia Indonesia', query: 'q' }];
  assert.deepEqual(mentionsOf('Gojek memangkas biaya pemasaran', more), ['GoTo Gojek Tokopedia']);
  assert.deepEqual(mentionsOf('Ekonomi Indonesia tumbuh 5 persen', more), [], 'a common word alone names no one');
  assert.deepEqual(mentionsOf('PT AirAsia Indonesia Tbk (CMPP)', more), ['AirAsia Indonesia']);
  assert.deepEqual(mentionsOf('Saham gojekindo naik', more), [], 'whole words only');
});

test('ticked pages become citeable references with link and date, and survive reading the files again', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ws-')); const log: any[] = [];
  _testHooks({ dir, env: { TAVILY_API_KEY: 'tvly-test' }, fetch: fakeWeb(log) });
  const root = mkdtempSync(join(tmpdir(), 'refs-')); mkdirSync(join(root, 'Referensi'));
  writeFileSync(join(root, 'Referensi', 'Buku arus kas.txt'), 'Arus kas adalah uang yang masuk dan keluar. '.repeat(40));
  const doc = { id: 'scratch-websearch-test', title: 'T', roots: [root], sources: [], gaps: [] } as unknown as CourseDoc;
  await scanSources(doc);
  assert.deepEqual(doc.sources.map((s) => s.id), ['S01']);
  let named = 0;
  const find = await findWebCases(doc, 'week:1', 'arus kas kedai kopi', [], { name: async () => { named++; return [{ org: 'Kopi Kenangan', event: 'cash flow', query: 'Kopi Kenangan arus kas' }]; } });
  assert.equal(named, 1);
  assert.deepEqual(find.queries, ['Kopi Kenangan arus kas', 'studi kasus arus kas kedai kopi perusahaan Indonesia']);
  assert.deepEqual(find.ideas?.map((i) => i.org), ['Kopi Kenangan']);
  assert.deepEqual(find.results[0].mentions, ['Kopi Kenangan']);
  assert.equal(find.results[0].site, 'kompas.com');          // an Indonesian site with text comes first
  const { added } = await admitWebPages(doc, 'week:1', [find.results[0].id]);
  assert.equal(added.length, 1);
  const w = doc.sources.find((s) => s.id === 'W01')!;
  assert.ok(citeable(w));
  assert.equal(w.role, 'article');
  assert.equal(w.web?.url, 'https://www.kompas.com/a');
  assert.match(w.web?.retrieved ?? '', /^\d{4}-\d{2}-\d{2}$/);
  assert.match(sourceText(doc, 'W01'), /PT Kopi Kenangan/);
  assert.deepEqual(doc.webFinds?.['week:1'].admitted, [find.results[0].id]);
  // ticking it again adds nothing; a second search no longer lists it
  assert.equal((await admitWebPages(doc, 'week:1', [find.results[0].id])).added.length, 0);
  assert.ok(!(await findWebCases(doc, 'week:1', 'arus kas kedai kopi', [{ org: 'Kopi Kenangan', query: 'Kopi Kenangan arus kas' }])).results.some((r) => r.url === 'https://www.kompas.com/a'));
  assert.equal(named, 1, 'names already given: no AI call');
  await scanSources(doc);
  assert.deepEqual(doc.sources.map((s) => s.id), ['S01', 'W01']);
  assert.match(sourceText(doc, 'W01'), /PT Kopi Kenangan/);
  rmSync(courseDir(doc.id), { recursive: true, force: true }); rmSync(root, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true });
});
