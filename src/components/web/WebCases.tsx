/**
 * Real cases from the web (2026-12-07). The order a case comes from: the lecturer's files, then the web, then a
 * practice situation. A search only lists pages; the lecturer ticks the ones to use. Ticked pages are saved as
 * references (text, link, the day they were read) and every quote and number is then checked word for word.
 */
import { useEffect, useState } from 'react';
import { Check, ExternalLink, Globe, Loader2 } from 'lucide-react';
import type { CourseDoc } from '../../../shared/course.ts';
import { api, isBusy, runningJobs, useApp } from '../../store/app';

interface WebStatus { provider: string; ready: boolean; free: boolean; why?: string; used: number; limit: number }
const NAMES: Record<string, string> = { tavily: 'Tavily', exa: 'Exa', perplexity: 'Perplexity', searxng: 'SearXNG', off: 'off' };

/** where: { video: "V1A" } or { week: 2 }. */
export function WebCases({ doc, where, focus = '', title = 'Real cases on the web' }: { doc: CourseDoc; where: { video: string } | { week: number }; focus?: string; title?: string }) {
  const act = useApp((s) => s.act);
  const key = 'video' in where ? `video:${where.video}` : `week:${where.week}`;
  const find = doc.webFinds?.[key];
  const [status, setStatus] = useState<WebStatus | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const searching = runningJobs(doc).some((j) => j.kind === 'web' && /Searching the web/.test(j.label));
  const busy = isBusy(doc, 'web') || ('video' in where && isBusy(doc, `video-${where.video}`));
  useEffect(() => { api<WebStatus>('GET', '/websearch').then(setStatus).catch(() => setStatus(null)); }, [find?.at]);
  const admitted = new Set(find?.admitted ?? []);
  const search = () => act(doc.id, 'POST', '/web-cases', { ...where, focus });
  const use = async () => { const d = await act(doc.id, 'POST', '/web-sources', { key, ids: ticked, focus }); if (d) setTicked([]); };
  const toggle = (id: string) => setTicked((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  return (
    <div className="webcases">
      <div className="wc-head"><Globe aria-hidden="true" /><b>{title}</b>
        {status && <span className="muted">{status.ready ? `${NAMES[status.provider] ?? status.provider} · ${status.used} of ${status.limit} ${status.free ? 'free ' : ''}searches used this month` : status.why}</span>}
      </div>
      <p className="muted wc-note">Used when your files have no real case. The search only lists pages. Tick the pages to use: they are saved as references with their link and today’s date, and every quote and number is checked word for word before students see it.</p>
      <div className="cp-foot">
        <button className="btn btn--sm" disabled={busy || !status?.ready} onClick={search}>
          {searching ? <><Loader2 className="spin" />Searching the web…</> : <><Globe />{find ? 'Search again' : 'Search the web'}</>}
        </button>
        <span className="muted">{find ? `Last search: ${find.queries.length} searches, ${find.results.length} pages with text to check.` : 'Up to 4 searches and one AI text call.'}</span>
      </div>
      {find?.ideas?.length ? <p className="muted wc-note" title={find.ideas.map((i) => `${i.org}: ${i.event ?? ''}`).join('\n')}>Looked for: {find.ideas.map((i) => i.org).join(' · ')}. The AI named these from its general knowledge; only a page you tick counts as a source.</p> : null}
      {find?.error && <div className="cp-none">{find.error}</div>}
      {find && !find.results.length && !find.error && <div className="cp-none"><b>No usable page was found.</b> The example will be a practice situation written as a short everyday story.</div>}
      {find && find.results.length > 0 && (
        <ul className="wc-list" aria-label="Pages found">
          {find.results.map((r) => {
            const done = admitted.has(r.id);
            return (
              <li key={r.id} data-on={ticked.includes(r.id) || done || undefined}>
                <label>
                  <input type="checkbox" disabled={done || busy} checked={done || ticked.includes(r.id)} onChange={() => toggle(r.id)} />
                  <span>
                    <b>{r.title}</b>
                    <small>{r.site}{r.published ? ` · ${r.published}` : ''}{r.words ? ` · ${r.words.toLocaleString()} words` : ' · no readable text'}{done ? ' · added to your references' : ''}</small>
                    {r.mentions?.length ? <small className="wc-names">Names: {r.mentions.join(', ')}</small> : null}
                    <em>{r.snippet}</em>
                  </span>
                </label>
                <a href={r.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${r.title} in a new tab`}><ExternalLink /></a>
              </li>
            );
          })}
        </ul>
      )}
      {find && find.results.length > 0 && (
        <div className="cp-foot">
          <button className="btn btn--sm btn--primary" disabled={!ticked.length || busy} onClick={use}><Check />Use the ticked pages{ticked.length ? ` (${ticked.length})` : ''}</button>
          <span className="muted">{'video' in where ? 'Then the AI looks for a real case in them, as in your files.' : 'They join your references; rewrite an item of this week to use them.'}</span>
        </div>
      )}
    </div>
  );
}
