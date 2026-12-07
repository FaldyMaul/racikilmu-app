import { useState } from 'react';
import { Check, Compass, Pencil, RefreshCw, Save, Wand2 } from 'lucide-react';
import { StateChip } from '../../components/ui';
import type { CourseDoc } from '../../../shared/course.ts';
import { isBusy, useApp } from '../../store/app';
import { CheckList, ErrorNote, Md, Working, withoutTitle } from './common';

/**
 * The course start page "Mulai di sini" (brief 07 §3.5). Students open it first: what the module is for, the map of the
 * weeks, how each kind of item works, the video language, the final assessment and the study time. One AI text call writes
 * the opening; the rest is built from the approved outline. The lecturer reads it, may edit it, and approves it.
 */
export function CourseStart({ doc }: { doc: CourseDoc }) {
  const act = useApp((s) => s.act);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const co = doc.courseOverview;
  const busy = isBusy(doc, 'course-overview');
  const stale = !!co?.markdown && !!doc.outline?.approved && co.outlineVersion !== undefined && co.outlineVersion !== doc.outline.approved.version;
  const fix = co?.checks?.some((c) => c.level === 'fix');
  const write = () => act(doc.id, 'POST', '/course-overview/generate', undefined, 'Writing the start page. It takes a few seconds.');
  return (
    <details className="card" style={{ padding: '12px 16px', margin: '0 0 16px' }} open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="row" style={{ gap: 10, cursor: 'pointer' }}>
        <Compass aria-hidden="true" />
        <span className="grow"><strong>Course start page</strong> <span className="muted">(“Mulai di sini”): what students read before week 1</span></span>
        {co ? <StateChip state={co.state} /> : <span className="chip">Not written</span>}
      </summary>
      <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
        <Working doc={doc} kind="course-overview" title="Writing the course start page" />
        <ErrorNote text={co?.error} />
        {stale && <p className="callout" style={{ margin: 0 }}><RefreshCw aria-hidden="true" /><span>The outline changed after this page was written. Write it again so the week map matches.</span></p>}
        {!co?.markdown ? (
          !busy && (
            <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
              <p className="muted grow" style={{ margin: 0, fontSize: 13 }}>It holds what the module is for, the map of the weeks, how each kind of item works, the language of the videos and subtitles, the final assessment and the study time. 1 AI text call writes the opening sentences; everything else comes from the approved outline.</p>
              <button className="btn btn--accent" onClick={write}><Wand2 />Write the start page</button>
            </div>
          )
        ) : (
          <>
            <div className="row" style={{ gap: 8 }}>
              <span className="chip">{co.words} words</span><span className="spacer" />
              {editing
                ? <button className="btn btn--primary" onClick={async () => { const r = await act(doc.id, 'PATCH', '/course-overview', { markdown: draft }, 'Saved'); if (r) setEditing(false); }}><Save />Save</button>
                : <button className="btn" onClick={() => { setDraft(co.markdown); setEditing(true); }}><Pencil />Edit text</button>}
              {!editing && <button className="btn btn--ghost" disabled={busy} onClick={write} title="Write it again from the approved outline (1 AI text call)"><RefreshCw />Write again</button>}
              {!editing && co.state !== 'APPROVED' && <button className="btn btn--accent" disabled={fix || busy} onClick={() => act(doc.id, 'POST', '/course-overview/approve', undefined, 'Start page approved')}><Check />Approve</button>}
            </div>
            {editing
              ? <textarea className="textarea md-edit" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Edit the start page (Markdown)" />
              : <div className="doc-body"><h2 className="doc-title" style={{ marginTop: 0 }}>{co.markdown.match(/^#\s+(.+)$/m)?.[1] ?? 'Mulai di sini'}</h2><Md text={withoutTitle(co.markdown)} /></div>}
            {!!co.checks?.some((c) => c.level !== 'ok') && <div><h3 className="sub-h">Language checks</h3><CheckList checks={co.checks.filter((c) => c.level !== 'ok')} /></div>}
            {co.state === 'APPROVED' && <p className="muted" style={{ fontSize: 12, margin: 0 }}>Approved. Editing it sends it back for your review.</p>}
          </>
        )}
      </div>
    </details>
  );
}
