import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, Download, GraduationCap, Lock, Package, Send, Users, Wrench } from 'lucide-react';
import { Page } from '../../components/ui';
import { LockedStep, StepFooter, StepHead, useCourse, useCourseBase } from '../../components/guide/StepGuide';
import { STEPS, journey } from '../../../shared/journey.ts';
import { useApp } from '../../store/app';
import { STEP_ICON, fmtDate } from '../../domain/pipeline';
import { useScope } from './common';
import { QcTable, type QcCounts } from './Qc';

const PKG = {
  student: { icon: GraduationCap, what: 'Web pages that open without internet: one start page, each week with its readings, activities, polls, forums and quiz (no answers), videos with subtitles in the picture, final briefs and rubrics.' },
  lecturer: { icon: Users, what: 'Everything students see, plus quiz answer keys with feedback, what each poll shows after the vote, marking guides and lecturer notes, as text to copy into the LMS.' },
  production: { icon: Wrench, what: 'The full course file, video storyboards, caption files and the check report, to edit or rebuild later.' },
} as const;

export function Deliver() {
  useScope('deliver', 'Step 8 · Package and deliver');
  const doc = useCourse(); const base = useCourseBase(); const act = useApp((s) => s.act);
  const [qc, setQc] = useState<QcCounts>({ fix: 0, open: 0 });
  const fixes = qc.fix;
  if (!doc) return null;
  const j = journey(doc);
  if (j.deliver.state === 'locked') return <Page><StepHead stepId="deliver" /><LockedStep stepId="deliver" /></Page>;
  const todo = STEPS.filter((s) => s.id !== 'deliver' && j[s.id].state !== 'done');
  const sent = doc.decisions.find((d) => d.gate === 'review');

  return (
    <Page>
      <StepHead stepId="deliver" mark="deliver" actions={<button className="btn btn--primary" disabled={fixes > 0} title={fixes > 0 ? 'Fix the rows marked “Fix this” first' : undefined} onClick={() => act(doc.id, 'POST', '/export', undefined, 'Packages prepared')}><Package />{doc.exports ? 'Prepare again' : 'Prepare the packages'}</button>} />

      <section className="card card--pad">
        <div className="panel-title"><h3>Is the course complete?</h3>{todo.length ? <span className="chip" data-tone="accent">{todo.length} step{todo.length > 1 ? 's' : ''} to finish</span> : <span className="chip" data-tone="success"><Check />Everything done</span>}</div>
        <ul className="ready-list">
          {STEPS.filter((s) => s.id !== 'deliver').map((s) => {
            const st = j[s.id]; const Icon = STEP_ICON[s.id];
            return <li key={s.id}><Link to={`${base}/${s.path}`} className="ready-row" data-done={st.state === 'done' || undefined}><span className="ready-ico"><Icon aria-hidden="true" /></span><span className="grow"><strong>{s.title}</strong><span className="muted"> · {st.note}</span></span>{st.state === 'done' ? <Check aria-hidden="true" className="ok" /> : <ChevronRight aria-hidden="true" />}</Link></li>;
          })}
        </ul>
      </section>

      <QcTable doc={doc} onCounts={setQc} />

      <section className="section">
        <div className="section-head"><h2>Packages</h2><p>{doc.exports ? `Prepared ${fmtDate(doc.exports.at)}` : 'Prepare them any time; they include whatever is finished.'}</p></div>
        <div className="export-grid export-grid--3">
          {(['student', 'lecturer', 'production'] as const).map((id) => {
            const p = doc.exports?.packages.find((x) => x.id === id); const Icon = PKG[id].icon;
            return (
              <article key={id} className="export card card--pad">
                <span className="export-icon"><Icon aria-hidden="true" /></span>
                <strong className="export-title">{p?.label ?? (id === 'student' ? 'Student package' : id === 'lecturer' ? 'Lecturer package' : 'Production files')}</strong>
                <p className="secondary" style={{ fontSize: 'var(--t-caption)' }}>{PKG[id].what}</p>
                {p ? <a className="btn btn--sm" href={p.url} download style={{ marginTop: 'auto' }}><Download />Download ({p.files} files)</a> : <span className="chip" style={{ marginTop: 'auto' }}>Not prepared</span>}
              </article>
            );
          })}
        </div>
        {!fixes && qc.open ? <p className="callout" data-tone="warning" style={{ marginTop: 8 }}><span>{qc.open} “Look at this” row{qc.open > 1 ? 's are' : ' is'} not ticked yet. You can still prepare the packages; the check report in the production files lists them as not looked at.</span></p> : null}
        <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>Before the student package is saved it is checked for answer keys and lecturer notes; if any are found it is not created.</p>
      </section>

      <section className="section card card--pad">
        <div className="panel-title"><h3>Send for quality review</h3></div>
        {sent ? <p><Check aria-hidden="true" className="ok" /> Sent on {fmtDate(sent.at)}.</p> : (
          <>
            <p className="secondary" style={{ fontSize: 'var(--t-ui)' }}>When every step is done, send the course to the quality review team. Their comments come back as changes you approve.</p>
            <button className="btn btn--accent" disabled={!!todo.length} onClick={() => act(doc.id, 'POST', '/send', undefined, 'Sent for quality review')}>{todo.length ? <Lock /> : <Send />}Send for quality review</button>
          </>
        )}
      </section>
      <StepFooter stepId="deliver" />
    </Page>
  );
}
