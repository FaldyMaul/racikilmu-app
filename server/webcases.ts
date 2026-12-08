/**
 * Real cases from the web, for a video's worked example or a whole week (2026-12-07).
 * 1. caseIdeas: one AI text call names up to 3 well-known published cases for the topic (Indonesian first). They are
 *    search words only: no fact, number or source is taken from the AI. A topic alone mostly finds how-to pages with
 *    made-up examples (first live run, 2026-12-07: 6 of 8 pages), so named cases are searched first.
 * 2. findWebCases: up to 4 searches (one per named case, then one Indonesian topic search). The pages are listed for the
 *    lecturer with their site, date, first lines and the named cases they mention. Nothing is used yet.
 * 3. admitWebPages: the pages the lecturer ticks become references ("W01", …): the page text is saved in the course
 *    folder with its link and the day it was read, and the source counts as an article. From then on the real-case
 *    finder (cases.ts) and every writer treat it like a file: quotes and numbers are checked word for word.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CaseIdea, CourseDoc, SourceDoc, WebCandidate, WebFind } from '../shared/course.ts';
import { sourceTextPath } from './admission.ts';
import { llmJson } from './fal.ts';
import { system } from './pipeline.ts';
import { courseDir } from './store.ts';
import { now, sha256, words } from './util.ts';
import { cachedPage, caseQueries, fetchPageText, searchWeb, webProvider } from './websearch.ts';

const MAX_RESULTS = 10;
/**
 * Readable pages that name a case searched for first, then other readable pages, then pages without text (nothing in
 * them can be checked); Indonesian sites first within each group; otherwise the search's order.
 */
const rank = (r: WebCandidate) => (r.words && r.words >= 150 ? 0 : 6) + (r.mentions?.length ? 0 : 3) + (/\.(id|co\.id|go\.id|ac\.id|or\.id)$/.test(r.site) ? 0 : 1);

/** Words that do not identify an organisation by themselves ("AirAsia Indonesia" is named by "AirAsia", not "Indonesia"). */
const COMMON = new Set(['indonesia', 'indonesian', 'bank', 'group', 'grup', 'company', 'corp', 'corporation', 'perusahaan', 'persero', 'holding', 'holdings', 'international', 'global', 'digital', 'asia', 'nusantara', 'teknologi', 'technology', 'technologies', 'capital', 'finance', 'financial', 'startup', 'airlines', 'the', 'and', 'dan']);
/**
 * The organisations named in a page: the whole name, or one of its distinctive words (4+ letters, not a common word),
 * so "GoTo Gojek Tokopedia" is found in a page that says "Gojek" and "PT Garuda Indonesia (Persero) Tbk" in one that says "Garuda".
 */
export function mentionsOf(text: string, ideas: CaseIdea[]): string[] {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  return [...new Set(ideas.map((i) => i.org).filter((org) => {
    const name = org.replace(/\([^)]*\)/g, ' ').replace(/\b(PT|Tbk|Inc|Ltd|Persero)\b\.?/gi, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (name.length < 3) return false;
    if (t.includes(` ${name} `)) return true;
    return name.split(' ').some((w) => w.length >= 4 && !COMMON.has(w) && t.includes(` ${w} `));
  }))];
}

/** Up to 3 published real cases to look for (names and search words only). Never throws: no ideas means topic searches. */
export async function caseIdeas(doc: CourseDoc, topic: string, about = ''): Promise<CaseIdea[]> {
  try {
    const j = await llmJson<{ cases?: any[] }>(doc, {
      system: system(doc, 'the case researcher'),
      prompt: `Name up to 3 REAL, well-documented cases that teach this topic in the course "${doc.title}": ${topic}
${about ? `What it teaches: ${about}\n` : ''}A case is a named company, organisation or public body and something that happened to it, reported in the news, an annual report, a court or a regulator (for example: a listed company restating its profit, a startup running out of cash and laying off staff).
Prefer Indonesian cases; otherwise well-known international ones. Only cases you are sure were reported publicly; if unsure, return fewer or none.
Return {"cases": [{"org": "the organisation's name only, max 5 words", "event": "what happened, max 12 words, no numbers", "query": "a web search query of max 10 words that finds a news article or report about it, in Indonesian for an Indonesian case"}]}
No numbers, dates or facts beyond the name and the event: facts come only from the pages found.`,
      maxTokens: 600, temperature: 0.2,
    });
    return (j.cases ?? []).slice(0, 3).map((x: any) => ({ org: String(x?.org ?? '').trim().slice(0, 60), event: String(x?.event ?? '').trim().slice(0, 120), query: String(x?.query ?? '').trim().slice(0, 120) })).filter((x: CaseIdea) => x.org && x.query);
  } catch { return []; }
}

/**
 * Search the web for real cases. ideas: published cases already named (the video's suggestions); when there are none,
 * the AI names some (caseIdeas; tests pass their own).
 */
export async function findWebCases(doc: CourseDoc, key: string, topic: string, ideas: CaseIdea[] = [], o: { about?: string; name?: typeof caseIdeas } = {}): Promise<WebFind> {
  if (!ideas.length) ideas = await (o.name ?? caseIdeas)(doc, topic, o.about);
  const queries = caseQueries(topic, ideas);
  const seen = new Set(doc.sources.filter((s) => s.web).map((s) => s.web!.url));
  const results: WebCandidate[] = []; let error: string | undefined;
  for (const q of queries) {
    try {
      for (const r of await searchWeb(q)) {
        if (seen.has(r.url) || results.some((x) => x.url === r.url)) continue;
        const mentions = mentionsOf(`${r.title}\n${r.snippet}\n${cachedPage(r.id)}`, ideas);
        results.push({ id: r.id, url: r.url, title: r.title, site: r.site, published: r.published, snippet: r.snippet.slice(0, 300), words: r.words, query: r.query, ...(mentions.length ? { mentions } : {}) });
      }
    } catch (e) { error = (e as Error).message; break; }
  }
  results.sort((a, b) => rank(a) - rank(b));
  const find: WebFind = { at: now(), key, topic, provider: webProvider(), queries, ideas, results: results.slice(0, MAX_RESULTS), admitted: doc.webFinds?.[key]?.admitted ?? [], error };
  doc.webFinds = { ...(doc.webFinds ?? {}), [key]: find };
  if (error && !results.length) throw new Error(error);
  return find;
}

const nextWebId = (doc: CourseDoc) => `W${String(Math.max(0, ...doc.sources.filter((s) => s.web).map((s) => Number(s.id.slice(1)) || 0)) + 1).padStart(2, '0')}`;
const fileName = (r: WebCandidate) => `${r.site} - ${r.title}`.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);

/** The ticked pages become references. Returns the new sources (pages without readable text are skipped). */
export async function admitWebPages(doc: CourseDoc, key: string, ids: string[]): Promise<{ added: SourceDoc[]; skipped: string[] }> {
  const find = doc.webFinds?.[key]; if (!find) throw new Error('Search the web first.');
  const dir = join(courseDir(doc.id), 'web'); mkdirSync(dir, { recursive: true }); mkdirSync(join(courseDir(doc.id), 'sources'), { recursive: true });
  const added: SourceDoc[] = []; const skipped: string[] = [];
  for (const id of ids) {
    const r = find.results.find((x) => x.id === id); if (!r) continue;
    if (doc.sources.some((s) => s.web?.url === r.url)) { find.admitted = [...new Set([...find.admitted, id])]; continue; }
    const text = cachedPage(id) || await fetchPageText(r.url);
    if (words(text) < 80) { skipped.push(r.title); continue; }
    const retrieved = now().slice(0, 10);
    // the saved file says where it came from, so the reference stands on its own outside the app
    const head = `${r.title}\n${r.url}\nSite: ${r.site}${r.published ? ` · published ${r.published}` : ''} · read on ${retrieved}\n\n`;
    const rel = `${fileName(r)}.txt`;
    writeFileSync(join(dir, rel), head + text);
    const s: SourceDoc = {
      id: nextWebId(doc), title: `${r.title} (${r.site})`, role: 'article', kind: 'file', status: 'ready', relPath: `web/${rel}`, root: courseDir(doc.id), ext: '.txt',
      bytes: Buffer.byteLength(head + text), sha256: sha256(head + text), words: words(text), excerpt: text.replace(/\s+/g, ' ').trim().slice(0, 280), roleSet: true,
      url: r.url, web: { url: r.url, site: r.site, published: r.published, retrieved, provider: find.provider, query: r.query },
    };
    writeFileSync(sourceTextPath(doc, s.id), text);
    doc.sources.push(s); added.push(s);
    find.admitted = [...new Set([...find.admitted, id])];
  }
  return { added, skipped };
}
