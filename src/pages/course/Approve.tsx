import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, ChevronRight, GitCompareArrows, RefreshCw, Stamp } from 'lucide-react';
import { Page } from '../../components/ui';
import { LockedStep, StepFooter, StepHead, useCourse, useCourseBase } from '../../components/guide/StepGuide';
import type { Check as CheckT } from '../../../shared/course.ts';
import { journey } from '../../../shared/journey.ts';
import { api, useApp } from '../../store/app';
import { fmtDate } from '../../domain/pipeline';
import { CheckList, useScope } from './common';

export function Approve() {
  useScope('approve', 'Step 4 · Approve the outline');
  const doc = useCourse(); const base = useCourseBase(); const nav = useNavigate();
  const act = useApp((s) => s.act);
  const [checks, setChecks] = useState<CheckT[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [stamp, setStamp] = useState(false);
  const stamp_ = doc?.outline ? JSON.stringify(doc.outline.weeks).length + (doc.outline.changes.length) : 0;
  useEffect(() => { if (doc?.outline) api<CheckT[]>('GET', `/courses/${doc.id}/outline/checks`).then(setChecks).catch(() => setChecks([])); }, [doc?.id, stamp_]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!doc) return null;
  if (journey(doc).approve.state === 'locked') return <Page><StepHead stepId="approve" /><LockedStep stepId="approve" /></Page>;
  const o = doc.outline!;
  const blocking = (checks ?? []).some((c) => c.level === 'fix');
  const pending = !o.approved || o.changes.length > 0;
  const fixes = (checks ?? []).filter((c) => c.level === 'fix');
  const suggestions = (checks ?? []).filter((c) => c.level === 'check');
  const why = !checks ? 'Checking the outline…' : blocking ? `Fix ${fixes.length === 1 ? 'the problem' : `the ${fixes.length} problems`} marked “Fix this” first.` : !confirm ? 'Tick the box above to approve.' : '';
  const titleOf = (k: string) => o.weeks.flatMap((w) => w.items).find((i) => i.key === k)?.title ?? k;

  const approve = async () => {
    const d = await act(doc.id, 'POST', '/outline/approve', undefined, 'Outline approved. Steps 5 to 7 are open.');
    if (d) { setStamp(true); setConfirm(false); window.setTimeout(() => setStamp(false), 2400); }
  };

  return (
    <Page>
      <StepHead stepId="approve" mark="Approve" />
      <div className="review-grid">
        <div className="stack" style={{ gap: 20 }}>
          <section className="card card--pad">
            <div className="panel-title" style={{ justifyContent: 'space-between' }}><span className="row"><Check aria-hidden="true" /><h3>Automatic checks</h3></span><button className="btn btn--sm btn--ghost" onClick={() => api<CheckT[]>('GET', `/courses/${doc.id}/outline/checks`).then(setChecks)}><RefreshCw />Check again</button></div>
            {checks ? <CheckList checks={checks} label={titleOf} onItem={(k) => nav(`${base}/outline?item=${encodeURIComponent(k)}`)} /> : <p className="muted">Checking…</p>}
          </section>
          {o.approved && (
            <section className="card card--pad">
              <div className="panel-title"><GitCompareArrows aria-hidden="true" /><h3>Your changes since version {o.approved.version}</h3><span className="chip">{o.changes.length}</span></div>
              {o.changes.length ? (
                <ol className="changes">{o.changes.map((c) => <li key={c.id}>{c.itemKey ? <Link to={`${base}/outline?item=${encodeURIComponent(c.itemKey)}`} className="change-row"><span className="grow">{c.text}</span><ChevronRight aria-hidden="true" /></Link> : <span className="change-row">{c.text}</span>}</li>)}</ol>
              ) : <p className="secondary">No changes. Edits you make in step 3 collect here.</p>}
            </section>
          )}
        </div>
        <aside className="approve card card--pad">
          <AnimatePresence>{stamp && <motion.div className="stamp" initial={{ scale: 1.6, rotate: -18, opacity: 0 }} animate={{ scale: 1, rotate: -8, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', duration: 0.45, bounce: 0.25 }} aria-hidden="true"><span>✓</span><small>Approved</small></motion.div>}</AnimatePresence>
          <div className="eyebrow">Your decision</div>
          {pending ? (
            <>
              <h3 style={{ marginTop: 6 }}>{o.approved ? `Approve your ${o.changes.length} change${o.changes.length === 1 ? '' : 's'}` : 'Approve the outline'}</h3>
              <p className="secondary" style={{ fontSize: 'var(--t-ui)', marginTop: 4 }}>Approving makes these {o.weeks.length} weeks and {o.weeks.reduce((s, w) => s + w.items.length, 0)} items the plan that the materials, videos and quizzes are built from{o.approved ? ` (version ${o.approved.version + 1})` : ''}. You can still change things later; changes then need approving again.</p>
              <ol className="approve-steps">
                <li data-ok="true"><span className="as-n">1</span><span className="grow"><strong>Look through the weeks</strong><Link to={`${base}/outline`}>Open the weeks →</Link></span></li>
                <li data-ok={checks ? !blocking : undefined}><span className="as-n">{checks && !blocking ? <Check aria-hidden="true" /> : 2}</span><span className="grow"><strong>{!checks ? 'Checking…' : blocking ? `Fix ${fixes.length} problem${fixes.length === 1 ? '' : 's'}` : 'No problems to fix'}</strong><span>{blocking ? 'Listed on the left in red. Click an item to fix it.' : suggestions.length ? `${suggestions.length} suggestion${suggestions.length === 1 ? '' : 's'} on the left (yellow). They do not stop approval.` : 'All checks passed.'}</span></span></li>
                <li data-ok={confirm || undefined}><span className="as-n">{confirm ? <Check aria-hidden="true" /> : 3}</span><span className="grow">
                  <label className="confirm confirm--big"><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} /><span>I have looked through the weeks and the checks.</span></label>
                </span></li>
              </ol>
              <button className="btn btn--accent btn--block btn--lg" disabled={!confirm || blocking || !checks} onClick={approve}><Stamp />{o.approved ? 'Approve the changes' : 'Approve the outline'}</button>
              {why && <p className="approve-why">{why}</p>}
            </>
          ) : (
            <>
              <h3 style={{ marginTop: 6 }}>Version {o.approved!.version} is approved</h3>
              <p className="secondary" style={{ fontSize: 'var(--t-ui)' }}>Approved on {fmtDate(o.approved!.at)}.</p>
              <Link to={`${base}/content`} className="btn btn--primary btn--block">Continue to step 5<ArrowRight /></Link>
            </>
          )}
          <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>Only this button approves. Working on, or leaving the page, never counts as approval.</p>
        </aside>
      </div>
      <StepFooter stepId="approve" />
    </Page>
  );
}
