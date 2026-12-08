import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, CircleDashed, Lock } from 'lucide-react';
import { Page, Ring, stagger } from '../../components/ui';
import { STATE_CHIP, useCourse, useCourseBase } from '../../components/guide/StepGuide';
import { STEPS, journey, nextStep } from '../../../shared/journey.ts';
import { STEP_ICON, fmtDate } from '../../domain/pipeline';
import { useScope } from './common';
import { DownloadCopy } from '../../components/shell/CourseCopy';

const GATES = [
  { gate: 'sources', label: 'References approved', step: 'sources' },
  { gate: 'outline', label: 'Outline approved', step: 'approve' },
  { gate: 'sample_week', label: 'Example week approved', step: 'content' },
  { gate: 'review', label: 'Sent for quality review', step: 'deliver' },
] as const;

export function Overview() {
  useScope('course', 'The whole course');
  const doc = useCourse(); const base = useCourseBase();
  if (!doc) return null;
  const j = journey(doc); const next = nextStep(doc);
  const done = STEPS.filter((s) => j[s.id].state === 'done').length;

  return (
    <Page>
      <section className="ov-hero ov-hero--slim">
        <div className="ov-hero-text">
          <div className="row-wrap" style={{ gap: 6 }}>
            {doc.code && <span className="chip" data-tone="navy">{doc.code}</span>}
            <span className="chip">{doc.sks} credits</span><span className="chip">{doc.weeksCount} weeks</span><span className="chip">{doc.language === 'id-ID' ? 'Bahasa Indonesia' : 'English'}</span>
          </div>
          <h1 className="page-title" style={{ marginTop: 10 }}>{doc.title}</h1>
          {doc.design?.summary && <p className="page-lead clamp-3">{doc.design.summary}</p>}
          <div className="row-wrap" style={{ marginTop: 16, gap: 16 }}>
            <Link to={`${base}/${next.path}`} className="btn btn--accent btn--lg">Continue: {next.title}<ArrowRight /></Link>
            <span className="row" style={{ gap: 8 }}><Ring value={done / 8} size={44} label="Steps done" /><span className="secondary">{done} of 8 steps done</span></span>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="journey-h">
        <div className="section-head"><h2 id="journey-h">Your course journey</h2></div>
        <motion.ol className="journey" variants={stagger.container} initial="hidden" animate="show">
          {STEPS.map((s) => {
            const st = j[s.id]; const Icon = STEP_ICON[s.id]; const chip = STATE_CHIP[st.state];
            return (
              <motion.li key={s.id} variants={stagger.item}>
                <Link to={`${base}/${s.path}`} className="journey-card card card--interactive" data-state={st.state} data-next={s.id === next.id || undefined} title={s.what}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="journey-icon" data-state={st.state}><Icon aria-hidden="true" /></span>
                    <span className="chip" data-tone={chip.tone}>{st.state === 'done' ? <Check /> : st.state === 'locked' ? <Lock /> : null}{chip.label}</span>
                  </div>
                  <span className="step-badge" style={{ marginTop: 10 }}>Step {s.n}</span>
                  <h3 className="journey-title">{s.title}</h3>
                  <span className="journey-note" data-state={st.state}>{st.note}</span>
                </Link>
              </motion.li>
            );
          })}
        </motion.ol>
      </section>

      <div className="ov-grid section">
        <section className="card card--pad" aria-labelledby="gates-h">
          <div className="panel-title"><h3 id="gates-h">Your approvals</h3></div>
          <ol className="gate-line">
            {GATES.map((g) => {
              const d = doc.decisions.filter((x) => x.gate === g.gate).at(-1);
              return (
                <li key={g.gate} data-done={d ? true : undefined}>
                  <span className="gate-dot">{d ? <Check aria-hidden="true" /> : <CircleDashed aria-hidden="true" />}</span>
                  <Link to={`${base}/${g.step}`} className="gate-link"><strong>{g.label}</strong><span className="gate-meta">{d ? `${fmtDate(d.at)} · ${d.note}` : 'Not yet'}</span></Link>
                </li>
              );
            })}
          </ol>
        </section>
        <section className="card card--pad" aria-labelledby="dom-h">
          <div className="panel-title"><h3 id="dom-h">Competency areas</h3></div>
          {doc.design ? (
            <ul className="barlist">
              {doc.design.competencies.map((c) => (
                <li key={c.id}><span className="barlist-label">{c.title}</span><span className="barlist-track"><motion.span initial={{ width: 0 }} animate={{ width: `${Math.min(100, c.weight * 3)}%` }} /></span><span className="barlist-val tabular">{c.weight}%</span></li>
              ))}
            </ul>
          ) : <p className="secondary">Drafted in step 2.</p>}
        </section>
      </div>
      <DownloadCopy doc={doc} />
    </Page>
  );
}
