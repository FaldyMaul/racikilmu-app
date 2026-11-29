import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CircleHelp, Lock, Sparkles } from 'lucide-react';
import { Marked, Modal } from '../ui';
import { AgentMark } from '../brand';
import { STEPS, journey, type StepId, type StepState } from '../../../shared/journey.ts';
import type { CourseDoc } from '../../../shared/course.ts';
import { useApp, useDoc } from '../../store/app';
import type { AgentRole } from '../../domain/pipeline';

export function useCourseBase() {
  const { courseId = '' } = useParams();
  return `/c/${courseId}`;
}
export function useCourse(): CourseDoc | undefined {
  const { courseId } = useParams();
  return useDoc(courseId);
}

export const STATE_CHIP: Record<StepState, { label: string; tone?: string }> = {
  done: { label: 'Done', tone: 'success' },
  action: { label: 'Waiting for you', tone: 'accent' },
  progress: { label: 'In progress', tone: 'info' },
  todo: { label: 'Not started' },
  locked: { label: 'Locked' },
};

/** Page header for a step: number, status, title, one line of what to do, and a how-to pop-up. */
export function StepHead({ stepId, mark, lead, actions, compact }: { stepId: StepId; mark?: string; lead?: ReactNode; actions?: ReactNode; compact?: boolean }) {
  const doc = useCourse();
  const step = STEPS.find((s) => s.id === stepId)!;
  const status = doc ? journey(doc)[stepId] : null;
  const [how, setHow] = useState(false);
  const parts = mark && step.title.includes(mark) ? step.title.split(mark) : null;
  const chip = status ? STATE_CHIP[status.state] : null;
  return (
    <header className={`page-head step-head${compact ? ' step-head--compact' : ''}`}>
      <div className="grow">
        <div className="row-wrap" style={{ gap: 8, marginBottom: 8 }}>
          <span className="step-badge">Step {step.n} of {STEPS.length}</span>
          {chip && <span className="chip" data-tone={chip.tone}>{status?.state === 'done' && <Check />}{chip.label}</span>}
        </div>
        <h1 className="page-title">{parts ? (<>{parts[0]}<Marked>{mark}</Marked>{parts[1]}</>) : step.title}</h1>
        {!compact && <p className="page-lead">{lead ?? step.what}</p>}
      </div>
      <div className="row-wrap page-actions">
        <button className="btn" onClick={() => setHow(true)}><CircleHelp />How this step works</button>
        {actions}
      </div>
      <HowModal stepId={stepId} open={how} onClose={() => setHow(false)} />
    </header>
  );
}

export function HowModal({ stepId, open, onClose }: { stepId: StepId; open: boolean; onClose: () => void }) {
  const step = STEPS.find((s) => s.id === stepId)!;
  const setAssistantOpen = useApp((s) => s.setAssistantOpen);
  return (
    <Modal open={open} onClose={onClose} title={`Step ${step.n}: ${step.title}`}
      footer={<>
        <button className="btn" onClick={() => { setAssistantOpen(true); onClose(); }}><Sparkles />Open the assistant</button>
        <button className="btn btn--primary" onClick={onClose}>Got it</button>
      </>}>
      <p className="secondary" style={{ marginBottom: 16 }}>{step.what}</p>
      <ol className="how-list">{step.how.map((h, i) => <li key={i}><span className="how-n">{i + 1}</span><span>{h}</span></li>)}</ol>
      <div className="how-done"><Check aria-hidden="true" /><span><strong>Finished when:</strong> {step.doneWhen}</span></div>
      <div className="how-helper">
        <AgentMark agent={step.helper as AgentRole} size={30} />
        <span><strong>{step.helper}</strong>, your {step.helperRole}, helps on this step. Ask in the assistant panel, or use the sparkle buttons.</span>
      </div>
    </Modal>
  );
}

/** Sticky bar at the bottom of each step: back, what finished means, next. */
export function StepFooter({ stepId }: { stepId: StepId }) {
  const base = useCourseBase();
  const doc = useCourse();
  if (!doc) return null;
  const j = journey(doc);
  const i = STEPS.findIndex((s) => s.id === stepId);
  const prev = STEPS[i - 1]; const next = STEPS[i + 1];
  const here = j[stepId];
  const nextLocked = next && j[next.id].state === 'locked';
  return (
    <nav className="step-footer" aria-label="Step navigation">
      {prev ? <Link to={`${base}/${prev.path}`} className="btn btn--ghost"><ArrowLeft />Back: {prev.title}</Link>
        : <Link to={base} className="btn btn--ghost"><ArrowLeft />Course overview</Link>}
      <span className="step-footer-mid">{here.state === 'done' ? <><Check aria-hidden="true" className="ok" />Step {i + 1} is done</> : <>To finish: {STEPS[i].doneWhen}</>}</span>
      {next ? (nextLocked
        ? <span className="btn" aria-disabled="true" title={j[next.id].note}><Lock />Next: {next.title}</span>
        : <Link to={`${base}/${next.path}`} className={`btn ${here.state === 'done' ? 'btn--accent' : ''}`}>Next: {next.title}<ArrowRight /></Link>)
        : <Link to={base} className="btn">Course overview<ArrowRight /></Link>}
    </nav>
  );
}

/** Shown in place of a step page that is not open yet. */
export function LockedStep({ stepId }: { stepId: StepId }) {
  const doc = useCourse(); const base = useCourseBase();
  if (!doc) return null;
  const st = journey(doc)[stepId];
  const blocker = STEPS.find((s) => s.id === st.blockedBy);
  return (
    <div className="card locked-step">
      <span className="empty-icon"><Lock aria-hidden="true" /></span>
      <h2>This step opens later</h2>
      <p className="secondary">{st.note}.</p>
      {blocker && <Link to={`${base}/${blocker.path}`} className="btn btn--primary">Go to step {blocker.n}: {blocker.title}<ArrowRight /></Link>}
    </div>
  );
}
