import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, ClipboardCheck, GraduationCap, RefreshCw, Settings2, TriangleAlert, Wand2 } from 'lucide-react';
import { Empty, Page, StateChip, Tabs } from '../../components/ui';
import { LockedStep, StepFooter, StepHead, useCourse, useCourseBase } from '../../components/guide/StepGuide';
import { QUIZ_DEFAULTS, type CourseDoc } from '../../../shared/course.ts';
import { cleanSettings, planCounts, quizChecksFor } from '../../../shared/quiz.ts';
import { textStyle } from '../../../shared/style.ts';
import { journey } from '../../../shared/journey.ts';
import { isBusy, useApp } from '../../store/app';
import { CheckList, ErrorNote, Working, useScope } from './common';
import { AddQuestion, QuestionCard, QuizSetupModal, QuizTools } from './QuizEditor';
import { FinalAssessment } from './FinalAssessment';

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
      <div style={{ marginTop: 20 }}>{tab === 'weekly' ? <Weekly doc={doc} week={week} setWeek={(w) => setParams({ week: String(w) })} /> : <FinalAssessment doc={doc} />}</div>
      <StepFooter stepId="assess" />
    </Page>
  );
}

const QSTATE: Record<string, string> = { APPROVED: 'Approved', IN_REVIEW: 'Read & approve', GENERATING: 'Writing', FAILED: 'Failed', NOT_STARTED: 'No quiz yet', DRAFT: 'Draft', CHANGES_REQUESTED: 'Redo' };

function Weekly({ doc, week, setWeek }: { doc: CourseDoc; week: number; setWeek: (w: number) => void }) {
  const base = useCourseBase(); const act = useApp((s) => s.act);
  const [setup, setSetup] = useState(false);
  const teach = doc.outline!.weeks.filter((w) => !w.finalWeek);
  const w = teach.find((x) => x.week === week);
  const q = doc.quizzes[week];
  const content = doc.content[week]?.state;
  const busy = isBusy(doc, `quiz-${week}`);
  const settings = cleanSettings(q?.settings ?? doc.quizDefaults ?? QUIZ_DEFAULTS);
  const c = planCounts(settings);
  const write = (s: typeof settings, notes: string, allWeeks: boolean) => act(doc.id, 'POST', `/quizzes/${week}/generate`, { settings: s, notes, allWeeks });
  const locked = q?.state === 'APPROVED';
  // checked here with the current rules (quizzes approved before round 9 show the new flags too)
  const checks = q?.questions.length ? quizChecksFor(doc, q.questions, { week }, q.settings, textStyle(doc)) : undefined;
  return (
    <div className="stack" style={{ gap: 16 }}>
      <nav className="week-strip" aria-label="Quiz weeks">
        {teach.map((x) => {
          const st = doc.quizzes[x.week]?.state ?? 'NOT_STARTED';
          return (
            <button key={x.week} className="week-pill" aria-current={x.week === week ? 'true' : undefined} onClick={() => setWeek(x.week)}>
              {x.week === week && <span className="week-pill-bg" />}
              <span className="week-pill-in"><strong>Week {x.week}</strong><span className="row" style={{ gap: 4, fontSize: 11, fontWeight: 600 }}><span className="dot" data-tone={st === 'APPROVED' ? 'success' : st === 'IN_REVIEW' ? 'accent' : st === 'FAILED' ? 'danger' : undefined} />{QSTATE[st]}</span></span>
            </button>
          );
        })}
      </nav>
      <section className="stack" style={{ gap: 16, minWidth: 0 }}>
        <Working doc={doc} kind={`quiz-${week}`} title={`Week ${week} quiz`} />
        <ErrorNote text={q?.error} />
        {!q?.questions.length ? (!busy && (
          content === 'APPROVED' || content === 'IN_REVIEW'
            ? <div className="card"><Empty icon={<ClipboardCheck />} title={`Week ${week} has no quiz yet`} body={`You choose how many questions, how hard and which types, and can add notes for the AI. Then every question is checked independently, and you can edit each one. Now set to ${settings.count} questions: ${c.easy} easy, ${c.medium} medium, ${c.hard} hard.`} action={<button className="btn btn--accent btn--lg" onClick={() => setSetup(true)}><Wand2 />Write the quiz…</button>} /></div>
            : <div className="callout" data-tone="warning"><TriangleAlert aria-hidden="true" /><span>Write week {week}'s materials first; the quiz is based on them. <Link to={`${base}/content?week=${week}`}>Go to week {week}</Link></span></div>
        )) : (
          <>
            <div className="card card--pad quiz-head">
              <div className="row-wrap" style={{ justifyContent: 'space-between', gap: 8 }}>
                <div className="row-wrap" style={{ gap: 8 }}>
                  <StateChip state={q.state} />
                  <span className="chip">{q.questions.length} questions</span>
                  <span className="chip"><Settings2 />{settings.easy}% easy · {settings.medium}% medium · {settings.hard}% hard</span>
                </div>
                <div className="row-wrap" style={{ gap: 8 }}>
                  <QuizTools doc={doc} bankRef={`w${week}`} questions={q.questions} checks={checks} busy={busy} />
                  <button className="btn" disabled={busy} onClick={() => setSetup(true)}><RefreshCw />Write again…</button>
                  {!locked && <button className="btn btn--accent" disabled={busy || (checks ?? []).some((x) => x.level === 'fix')} title={(checks ?? []).some((x) => x.level === 'fix') ? 'Fix the questions marked "Fix this" first' : undefined} onClick={() => act(doc.id, 'POST', `/quizzes/${week}/approve`, undefined, `Week ${week} quiz approved`)}><Check />Approve the quiz</button>}
                </div>
              </div>
              {locked && <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>Approved. You can still edit any question; the quiz then goes back to “Read & approve”.</p>}
              {checks && <CheckList checks={checks} />}
            </div>
            <ol className="questions">{q.questions.map((x, i) => <li key={x.id}><QuestionCard doc={doc} bankRef={`w${week}`} q={x} n={i + 1} checks={checks} competencies={w?.competencies ?? []} busy={busy} /></li>)}</ol>
            <AddQuestion doc={doc} bankRef={`w${week}`} busy={busy} />
          </>
        )}
      </section>
      <QuizSetupModal open={setup} onClose={() => setSetup(false)} title={`${q?.questions.length ? 'Write again' : 'Write'}: week ${week} quiz`} initial={settings} notesSaved={doc.aiNotes?.quiz ?? ''} allWeeksOption onWrite={write}
        lead={`The AI writes the questions from week ${week}'s reading and glossary${w ? ` ("${w.title}")` : ''}, spread over the week's competency parts.${q?.questions.length ? ' The current questions are replaced, also the ones you edited.' : ''}`} />
    </div>
  );
}
