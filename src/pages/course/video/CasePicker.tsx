/**
 * Which case a worked example tells (round 8): a real case found in the lecturer's own references (every fact checked
 * word for word, with its page), then a real case from web pages the lecturer ticks (2026-12-07), and only then a
 * practice situation told as a short everyday story (never labelled made-up, never opened with "Imagine…").
 */
import { BookOpen, Lightbulb, Loader2, Search } from 'lucide-react';
import { citeable, type CourseDoc, type VideoDoc } from '../../../../shared/course.ts';
import { WebCases } from '../../../components/web/WebCases';
import { isBusy, runningJobs, useApp } from '../../../store/app';

/** caseId: undefined = the best real case the AI finds; 'scenario' = a practice situation; else a found case's id. */
export function CasePicker({ doc, v, value, onChange, focus }: { doc: CourseDoc; v: VideoDoc; value?: string; onChange: (id?: string) => void; focus: string }) {
  const act = useApp((s) => s.act);
  const job = runningJobs(doc).find((j) => j.kind === `video-${v.id}` && /real cases/i.test(j.label));
  const busy = isBusy(doc, `video-${v.id}`);
  const found = v.cases?.found ?? [];
  const look = () => act(doc.id, 'POST', `/videos/${v.id}/find-cases`, { focus }, undefined);
  return (
    <div className="casepick" role="radiogroup" aria-label="Which case">
      <div className="fld-l">Which case</div>
      <button role="radio" aria-checked={value === undefined} className="cp-opt" data-on={value === undefined || undefined} onClick={() => onChange(undefined)}>
        <Search aria-hidden="true" /><span><b>The best real case in my references <span className="pick-rec static">Recommended</span></b>
          <em>The AI looks in your files for a named company, organisation or event, and checks every quote and number word for word. The source and page are shown on screen.</em></span>
      </button>
      {found.map((c) => (
        <button key={c.id} role="radio" aria-checked={value === c.id} className="cp-opt" data-on={value === c.id || undefined} onClick={() => onChange(c.id)}>
          <BookOpen aria-hidden="true" /><span><b>{c.name}</b><em>{c.summary}</em>
            <small>{c.source}, {c.where} · {c.facts.length} checked fact{c.facts.length > 1 ? 's' : ''}</small></span>
        </button>
      ))}
      <button role="radio" aria-checked={value === 'scenario'} className="cp-opt" data-on={value === 'scenario' || undefined} onClick={() => onChange('scenario')}>
        <Lightbulb aria-hidden="true" /><span><b>A practice situation</b><em>A short everyday story (a person, a small business, what happened) with numbers from this week’s reading. Use it when neither your files nor the web have a real case.</em></span>
      </button>
      <div className="cp-foot">
        <button className="btn btn--sm" disabled={busy} onClick={look}>{job ? <><Loader2 className="spin" />Looking in your references…</> : <><Search />{v.cases ? 'Look again' : 'See the real cases now'}</>}</button>
        <span className="muted">One AI text call. {v.cases ? `Last search: ${v.cases.searched} passages of your references (files and ticked web pages).` : 'Optional: otherwise the AI looks when it plans the example.'}</span>
      </div>
      {v.cases && !found.length && (
        <div className="cp-none">
          <b>No real case was found in your files for this video.</b> Search the web below, or the worked example will be a practice situation.
          {v.cases.suggestions.length > 0 && <> The web search also looks up these published cases the AI knows of (names only, from its general knowledge: check them before you rely on them).
            <ul>{v.cases.suggestions.map((s) => <li key={s.name}><b>{s.name}</b> — {s.where}{s.why ? `. ${s.why}` : ''}</li>)}</ul></>}
        </div>
      )}
      {((v.cases && !found.length) || !doc.sources.some(citeable)) && <WebCases doc={doc} where={{ video: v.id }} focus={focus} title="Not in your files? Real cases on the web" />}
    </div>
  );
}
