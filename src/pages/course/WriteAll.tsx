/**
 * "Write all weeks": one run that writes the remaining weeks one after another. The pop-up first shows what
 * will happen (which weeks, which are skipped and why, how long, how many AI calls), then the progress.
 */
import { useEffect, useState } from 'react';
import { CircleAlert, Clock, Layers, Loader2, Wand2 } from 'lucide-react';
import type { CourseDoc } from '../../../shared/course.ts';
import { Modal } from '../../components/ui';
import { JobProgress } from '../../components/progress/JobProgress';
import { api, useApp } from '../../store/app';
import { NotesForAI } from '../../components/guide/NotesForAI';

interface Plan { first: number; sampleOk: boolean; weeks: { week: number; title: string; items: number; written: boolean; skip: string }[]; perWeekSec: number; textCalls: number; costUsd: number }

const mins = (s: number) => (s < 90 ? 'about a minute' : `about ${Math.round(s / 60)} minutes`);

export function WriteAllButton({ doc }: { doc: CourseDoc }) {
  const act = useApp((s) => s.act);
  const [open, setOpen] = useState(false);
  const [rewrite, setRewrite] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [err, setErr] = useState('');
  const [tips, setTips] = useState('');
  useEffect(() => { if (open) setTips(doc.aiNotes?.content ?? ''); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const job = doc.jobs.find((j) => j.kind === 'content-all' && j.state === 'running');
  const otherWriting = doc.jobs.some((j) => j.state === 'running' && j.kind.startsWith('content-') && j.kind !== 'content-all');
  useEffect(() => {
    if (!open || job) return;
    setPlan(null); setErr('');
    api<Plan>('GET', `/courses/${doc.id}/content/write-all${rewrite ? '?rewrite=1' : ''}`).then(setPlan).catch((e) => setErr((e as Error).message));
  }, [open, rewrite, doc.id, !!job]); // eslint-disable-line react-hooks/exhaustive-deps
  const todo = plan?.weeks.filter((w) => !w.skip) ?? [];
  const sampleMissing = plan && !plan.sampleOk;

  return (
    <>
      <button className="btn" onClick={() => setOpen(true)} title="Write the materials of all remaining weeks in one run"><Layers />{job ? 'Writing all weeks…' : 'Write all weeks'}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={job ? 'Writing the weeks' : 'Write all weeks'} width={620}
        footer={job
          ? <button className="btn btn--primary" onClick={() => setOpen(false)}>Close (the writing continues)</button>
          : <><button className="btn btn--ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn--accent" disabled={!todo.length || otherWriting} title={otherWriting ? 'Wait until the week being written now has finished' : !todo.length ? 'There is no week to write' : undefined}
              onClick={async () => { const d = await act(doc.id, 'POST', '/content/write-all', { rewrite, tips }, 'Writing started. You can keep working.'); if (!d) setOpen(true); }}>
              <Wand2 />Write {todo.length} week{todo.length === 1 ? '' : 's'}</button></>}>
        {job ? (
          <div className="allweeks">
            <p className="secondary" style={{ margin: 0 }}>The weeks are written one after another. You can close this window, read the weeks already done, or leave the page; the step list shows when it is finished.</p>
            <strong>{job.steps.find((s) => s.state === 'running')?.label ?? job.label}</strong>
            <JobProgress job={job} />
            <ul className="allweeks-list">{job.steps.map((s) => <li key={s.label} data-skip={s.state === 'pending' || undefined}><span className="grow">{s.label.replace(/:.*/, '')}</span><span className="muted">{s.state === 'done' ? 'written' : s.state === 'running' ? 'writing now' : s.state === 'failed' ? 'did not finish' : 'waiting in line'}</span></li>)}</ul>
          </div>
        ) : err ? <p className="field-error">{err}</p> : !plan ? <p className="muted"><Loader2 className="spin inline-ic" /> Checking the weeks…</p> : (
          <div className="allweeks">
            <div><strong>What happens</strong>
              <ul className="what-list">
                <li>The assistant writes the weeks below one after another, each from the approved outline and your files, following week {plan.first} (the example you approved).</li>
                <li>Each week is checked automatically and read a second time for mistakes. You can close this window and keep working.</li>
                <li>Afterwards you read and approve every week yourself; nothing is approved for you.</li>
              </ul>
            </div>
            {sampleMissing && <p className="callout" data-tone="warning"><CircleAlert aria-hidden="true" /><span>Week {plan.first} is the example the other weeks follow. Write and approve week {plan.first} first; then all other weeks can be written in one run.</span></p>}
            <div className="allweeks-sum">
              <span className="chip"><Layers />{todo.length} week{todo.length === 1 ? '' : 's'} to write</span>
              <span className="chip"><Clock />{mins(plan.perWeekSec * todo.length)} in total</span>
              <span className="chip">{plan.textCalls} AI text calls{plan.costUsd ? ` · about $${plan.costUsd.toFixed(2)}` : ''}</span>
            </div>
            <ul className="allweeks-list">
              {plan.weeks.map((w) => <li key={w.week} data-skip={w.skip || undefined}><strong>Week {w.week}</strong><span className="grow clamp-1">{w.title}</span><span className="muted">{w.skip ? `skipped: ${w.skip}` : w.written ? 'written again' : `${w.items} items`}</span></li>)}
            </ul>
            <label className="confirm"><input type="checkbox" checked={rewrite} onChange={(e) => setRewrite(e.target.checked)} /><span>Also write weeks that are already written again (replaces their current text; approved weeks need approving again)</span></label>
            {todo.length > 0 && <NotesForAI step="content" value={tips} onChange={setTips} label="Tips and context for the writer (optional, used for every week)" />}
          </div>
        )}
      </Modal>
    </>
  );
}
