import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, Briefcase, Check, ChevronDown, ClipboardCheck, GraduationCap, Mic, RefreshCw, Sparkles, TriangleAlert, Wand2, X } from 'lucide-react';
import { Empty, Page, StateChip, Tabs } from '../../components/ui';
import { LockedStep, StepFooter, StepHead, useCourse, useCourseBase } from '../../components/guide/StepGuide';
import type { CourseDoc, FinalKind, Question } from '../../../shared/course.ts';
import { journey } from '../../../shared/journey.ts';
import { isBusy, useApp } from '../../store/app';
import { CheckList, ErrorNote, Md, Working, useScope } from './common';
import { subTitle } from './ItemEditor';

export function Assessment() {
  const doc = useCourse();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'final' ? 'final' : 'weekly';
  const week = Number(params.get('week') ?? 1);
  useScope(tab === 'final' ? 'final' : `quiz/${week}`, tab === 'final' ? 'Step 7 · Final assessment' : `Step 7 · Week ${week} quiz`);
  if (!doc) return null;
  if (journey(doc).assess.state === 'locked') return <Page><StepHead stepId="assess" /><LockedStep stepId="assess" /></Page>;
  return (
    <Page wide>
      <StepHead stepId="assess" mark="final assessment" />
      <Tabs label="Assessment" value={tab} onChange={(t) => setParams(t === 'final' ? { tab: 'final' } : { week: String(week) })} items={[{ id: 'weekly', label: 'Weekly quizzes', icon: <ClipboardCheck aria-hidden="true" /> }, { id: 'final', label: 'Final assessment', icon: <GraduationCap aria-hidden="true" /> }]} />
      <div style={{ marginTop: 20 }}>{tab === 'weekly' ? <Weekly doc={doc} week={week} setWeek={(w) => setParams({ week: String(w) })} /> : <Final doc={doc} />}</div>
      <StepFooter stepId="assess" />
    </Page>
  );
}

function Weekly({ doc, week, setWeek }: { doc: CourseDoc; week: number; setWeek: (w: number) => void }) {
  const base = useCourseBase(); const act = useApp((s) => s.act);
  const teach = doc.outline!.weeks.filter((w) => !w.finalWeek);
  const q = doc.quizzes[week];
  const content = doc.content[week]?.state;
  const busy = isBusy(doc, `quiz-${week}`);
  const write = () => act(doc.id, 'POST', `/quizzes/${week}/generate`);
  return (
    <div className="stack" style={{ gap: 16 }}>
      <nav className="week-strip" aria-label="Quiz weeks">
        {teach.map((w) => {
          const st = doc.quizzes[w.week]?.state ?? 'NOT_STARTED';
          return (
            <button key={w.week} className="week-pill" aria-current={w.week === week ? 'true' : undefined} onClick={() => setWeek(w.week)}>
              {w.week === week && <span className="week-pill-bg" />}
              <span className="week-pill-in"><strong>Week {w.week}</strong><span className="row" style={{ gap: 4, fontSize: 11, fontWeight: 600 }}><span className="dot" data-tone={st === 'APPROVED' ? 'success' : st === 'IN_REVIEW' ? 'accent' : st === 'FAILED' ? 'danger' : undefined} />{QSTATE[st]}</span></span>
            </button>
          );
        })}
      </nav>
      <section className="stack" style={{ gap: 16, minWidth: 0 }}>
        <Working doc={doc} kind={`quiz-${week}`} title={`Writing the week ${week} quiz`} />
        <ErrorNote text={q?.error} />
        {!q?.questions.length ? (!busy && (
          content === 'APPROVED' || content === 'IN_REVIEW'
            ? <div className="card"><Empty icon={<ClipboardCheck />} title={`Week ${week} has no quiz yet`} body="10 questions marked automatically: easy, medium and hard, with the correct answers spread over A to D and an explanation for each." action={<button className="btn btn--accent btn--lg" onClick={write}><Wand2 />Write the quiz</button>} /></div>
            : <div className="callout" data-tone="warning"><TriangleAlert aria-hidden="true" /><span>Write week {week}'s materials first; the quiz is based on them. <Link to={`${base}/content?week=${week}`}>Go to week {week}</Link></span></div>
        )) : (
          <>
            <div className="card card--pad quiz-head">
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <div className="row" style={{ gap: 8 }}><StateChip state={q.state} /><span className="chip">{q.questions.length} questions</span></div>
                <div className="row-wrap" style={{ gap: 8 }}>
                  <button className="btn" disabled={busy} onClick={write}><RefreshCw />Write again</button>
                  {q.state !== 'APPROVED' && <button className="btn btn--accent" onClick={() => act(doc.id, 'POST', `/quizzes/${week}/approve`, undefined, `Week ${week} quiz approved`)}><Check />Approve the quiz</button>}
                </div>
              </div>
              {q.checks && <CheckList checks={q.checks} />}
            </div>
            <ol className="questions">{q.questions.map((x, i) => <li key={x.id}><QuestionCard doc={doc} q={x} n={i + 1} /></li>)}</ol>
          </>
        )}
      </section>
    </div>
  );
}

const TYPE = { mc: 'One answer', tf: 'True or false', multi: 'Choose all that apply' };
const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;
const QSTATE: Record<string, string> = { APPROVED: 'Approved', IN_REVIEW: 'Read & approve', GENERATING: 'Writing', FAILED: 'Failed', NOT_STARTED: 'No quiz yet', DRAFT: 'Draft', CHANGES_REQUESTED: 'Redo' };
function QuestionCard({ doc, q, n }: { doc: CourseDoc; q: Question; n: number }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="question card">
      <div className="q-top"><span className="q-n tabular">{n}</span><div className="row-wrap" style={{ gap: 6 }}><span className="chip">{TYPE[q.type]}</span><span className="chip" data-tone={q.difficulty === 'hard' ? 'accent' : q.difficulty === 'medium' ? 'warm' : undefined}>{LEVEL[q.difficulty]}</span><span className="chip">{subTitle(doc, q.competency)}</span></div></div>
      <p className="q-text">{q.text}</p>
      <ul className="options">{q.options.map((o) => <li key={o.id} data-correct={o.correct || undefined}><span className="opt-id">{o.id}</span><span className="grow">{o.text}</span>{o.correct ? <span className="chip" data-tone="success"><Check />Correct</span> : <X aria-hidden="true" className="opt-x" />}</li>)}</ul>
      <button className="q-expl-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'} the explanation<ChevronDown aria-hidden="true" style={{ rotate: open ? '180deg' : '0deg' }} /></button>
      {open && <p className="q-expl">{q.explanation}</p>}
    </article>
  );
}

const ICON: Record<FinalKind, typeof Award> = { capstone_project: Award, spoken_interview: Mic, case_study: Briefcase, enrichment_assessment: Sparkles };
const PURPOSE: Record<FinalKind, string> = {
  capstone_project: 'A project that brings the whole course together.',
  spoken_interview: 'Students explain and defend their work in a short interview.',
  case_study: 'Students analyse an unfamiliar case with the course tools.',
  enrichment_assessment: 'A transfer task that stretches one competency further.',
};

function Final({ doc }: { doc: CourseDoc }) {
  const act = useApp((s) => s.act);
  const [view, setView] = useState<FinalKind | null>(null);
  const sel = doc.final.branches.filter((b) => b.selected);
  const total = sel.reduce((s, b) => s + b.points, 0);
  const target = doc.profile.finalPct;
  const busy = isBusy(doc, 'final');
  const covered = new Set(sel.flatMap((b) => b.competencies ?? []));
  const missing = sel.filter((b) => !b.markdown);
  const shown = doc.final.branches.find((b) => b.kind === view) ?? sel.find((b) => b.markdown);
  return (
    <div className="stack" style={{ gap: 22 }}>
      <section>
        <div className="section-head"><h2>1. Choose the parts</h2><p>Only switched-on parts are created.</p></div>
        <div className="branch-grid">
          {doc.final.branches.map((b) => {
            const Icon = ICON[b.kind];
            return (
              <div key={b.kind} className="branch card" data-on={b.selected || undefined}>
                <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}><span className="branch-icon"><Icon aria-hidden="true" /></span><span className="spacer" />{b.selected && <StateChip state={b.state} />}
                  <label className="switch"><input type="checkbox" checked={b.selected} onChange={(e) => act(doc.id, 'PATCH', `/final/${b.kind}`, { selected: e.target.checked })} /><span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span><span className="sr-only">Include {b.label}</span></label></div>
                <strong className="branch-title">{b.label}</strong>
                <p className="secondary" style={{ fontSize: 'var(--t-caption)' }}>{PURPOSE[b.kind]}</p>
                <div className="row" style={{ gap: 8, marginTop: 'auto' }}>
                  <label htmlFor={`p-${b.kind}`} className="field-label">Points</label>
                  <input id={`p-${b.kind}`} key={`${b.kind}-${b.points}`} className="input tabular" style={{ width: 72, minHeight: 34 }} defaultValue={b.points} disabled={!b.selected} onBlur={(e) => Number(e.target.value) !== b.points && act(doc.id, 'PATCH', `/final/${b.kind}`, { points: Number(e.target.value) || 0 })} />
                  <span className="spacer" />{b.markdown && <button className="btn btn--sm" onClick={() => setView(b.kind)}>Read</button>}
                </div>
              </div>
            );
          })}
        </div>
        <div className="total-bar card">
          <div className="grow"><strong className="tabular">{total} of {target} points</strong> {total === target ? <span className="chip" data-tone="success"><Check />Adds up</span> : <span className="chip" data-tone="warning"><TriangleAlert />{total < target ? `${target - total} points missing` : `${total - target} points too many`}</span>}</div>
          {missing.length > 0
            ? <button className="btn btn--accent" disabled={busy || total !== target} onClick={() => act(doc.id, 'POST', '/final/generate')}><Wand2 />{missing.length === sel.length ? `Create ${sel.length} parts` : `Create the ${missing.length} missing part${missing.length > 1 ? 's' : ''}`}</button>
            : sel.length > 0 && <span className="chip chip--lg" data-tone="success"><Check />All {sel.length} parts created</span>}
        </div>
        <Working doc={doc} kind="final" title="Creating the final assessment" />
      </section>

      {sel.some((b) => b.competencies?.length) && (
        <section>
          <div className="section-head"><h2>2. Is every competency assessed?</h2></div>
          <div className="cover-chips">{doc.design!.competencies.map((c) => <span key={c.id} className="chip chip--lg" data-tone={covered.has(c.id) ? 'success' : 'warning'}>{covered.has(c.id) ? <Check /> : <TriangleAlert />}{c.title}</span>)}</div>
        </section>
      )}

      {shown?.markdown && (
        <section>
          <div className="section-head"><h2>3. {shown.label}</h2><p>{shown.points} points</p><span className="spacer" />{shown.state !== 'APPROVED' && <><button className="btn btn--sm" disabled={busy} onClick={() => act(doc.id, 'POST', '/final/generate', { kind: shown.kind })}><RefreshCw />Create again</button><button className="btn btn--sm btn--accent" onClick={() => act(doc.id, 'POST', `/final/${shown.kind}/approve`, undefined, `${shown.label} approved`)}><Check />Approve</button></>}</div>
          <div className="row-wrap" style={{ gap: 6, marginBottom: 12 }}>{sel.filter((b) => b.markdown).map((b) => <button key={b.kind} className="chip chip--lg toggle-chip" aria-pressed={b.kind === shown.kind} onClick={() => setView(b.kind)}>{b.label}</button>)}</div>
          {shown.outcomes?.length ? <ul className="outcome-chips">{shown.outcomes.map((o) => <li key={o}><Check aria-hidden="true" />{o}</li>)}</ul> : null}
          <div className="card card--pad"><Md text={shown.markdown} /></div>
          {shown.rubric?.length ? (
            <div className="table-wrap" style={{ marginTop: 12 }}><table className="table rubric"><thead><tr><th>What is marked</th><th>Weight</th>{shown.rubric[0].levels.map((_, i) => <th key={i}>Level {i + 1}</th>)}</tr></thead>
              <tbody>{shown.rubric.map((r) => <tr key={r.criterion}><td><strong>{r.criterion}</strong></td><td className="tabular">{r.weight}%</td>{r.levels.map((l, i) => <td key={i} className="secondary" style={{ fontSize: 'var(--t-caption)' }}>{l}</td>)}</tr>)}</tbody></table></div>
          ) : null}
        </section>
      )}
      <ErrorNote text={doc.final.branches.find((b) => b.error)?.error} />
    </div>
  );
}
