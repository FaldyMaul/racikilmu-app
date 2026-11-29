import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router-dom';
import { BookOpen, Check, ChevronDown, CircleAlert, CircleCheck, Cpu, LayoutDashboard, Library, Loader2, Lock, Sparkles, X } from 'lucide-react';
import { CourseCover, Logo } from '../brand';
import { Assistant } from '../copilot/Copilot';
import { runningJobs, useApp, useDoc } from '../../store/app';
import { STEPS, journey } from '../../../shared/journey.ts';
import type { CourseDoc } from '../../../shared/course.ts';
import { ease } from '../ui';
import { LostCourse, StorageNote } from './Recover';
import { Mascot } from '../copilot/Mascot';
import { JobProgress } from '../progress/JobProgress';

/* ================= App shell ================= */
export function AppShell() {
  return (
    <div className="app">
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="topbar">
        <Link to="/" className="topbar-brand" aria-label="RacikIlmu home"><Logo /></Link>
        <span className="topbar-ws">Course studio for lecturers</span>
        <nav className="topbar-nav" aria-label="Main">
          <NavLink to="/" end><LayoutDashboard aria-hidden="true" />My courses</NavLink>
          <NavLink to="/prompts"><Library aria-hidden="true" />AI instructions</NavLink>
        </nav>
        <div className="spacer" />
        <span className="avatar" title="Lecturer">L</span>
      </header>
      <StorageNote />
      <Outlet />
      <Toasts />
    </div>
  );
}

function Toasts() {
  const { toasts, dismiss } = useApp();
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} className="toast" data-tone={t.tone} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }} transition={{ duration: 0.3, ease }}>
            {t.tone === 'error' ? <CircleAlert aria-hidden="true" /> : t.tone === 'success' ? <CircleCheck aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
            <span>{t.text}</span>
            <button className="icon-btn icon-btn--sm" style={{ color: '#C9D2E6' }} aria-label="Dismiss" onClick={() => dismiss(t.id)}><X /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function JobTray({ doc }: { doc: CourseDoc }) {
  const [open, setOpen] = useState(true);
  const onPage = useApp((s) => s.onPage);
  // work the page already shows in full is not repeated here
  const recent = doc.jobs.filter((j) => (j.state === 'running' && !onPage.includes(j.kind)) || (j.state !== 'running' && j.finishedAt && Date.now() - Date.parse(j.finishedAt) < 30_000));
  if (!recent.length) return null;
  const running = recent.filter((j) => j.state === 'running').length;
  return (
    <motion.section className="jobtray" aria-label="Work in progress" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }}>
      <button className="jobtray-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {running ? <Loader2 className="spin" aria-hidden="true" /> : <CircleCheck aria-hidden="true" style={{ color: 'var(--c-success)' }} />}
        <strong>{running ? `The assistant is working (${running})` : 'Finished'}</strong>
        <span className="spacer" />
        <ChevronDown aria-hidden="true" style={{ rotate: open ? '0deg' : '180deg', transition: 'rotate 200ms' }} />
      </button>
      {open && (
        <ul className="jobtray-list">
          {recent.slice(0, 3).map((j) => (
            <li key={j.id}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span className="job-label">{j.label}</span>{j.state === 'failed' && <span className="chip" data-tone="danger">Did not finish</span>}</div>
              {j.state === 'running' && <JobProgress job={j} compact />}
              <ol className="job-steps">
                {j.steps.map((s, i) => (
                  <li key={i} data-state={s.state.toUpperCase()}>
                    {s.state === 'done' ? <Check aria-hidden="true" /> : s.state === 'running' ? <Loader2 className="spin" aria-hidden="true" /> : s.state === 'failed' ? <X aria-hidden="true" /> : <span className="dot" aria-hidden="true" />}
                    {s.label}
                  </li>
                ))}
              </ol>
              {j.error && <p className="job-error">{j.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </motion.section>
  );
}

/* ================= Course shell ================= */
export function CourseShell() {
  const { courseId = '' } = useParams();
  const loc = useLocation();
  const doc = useDoc(courseId);
  const { load, assistantOpen, setAssistantOpen } = useApp();
  const lost = useApp((s) => s.lost[courseId]);
  const busy = runningJobs(doc).length > 0;

  useEffect(() => { load(courseId); }, [courseId, load]);
  // refresh while the assistant works; slower otherwise (another tab may change things)
  useEffect(() => {
    const t = window.setInterval(() => load(courseId), busy ? 2000 : 15000);
    return () => window.clearInterval(t);
  }, [courseId, busy, load]);

  if (!doc && lost) return <LostCourse id={courseId} message={lost} />;
  if (!doc) return <main id="main" className="route-loading" aria-busy="true" />;
  const j = journey(doc);
  const base = `/c/${doc.id}`;
  const phases = ['Plan the course', 'Build the materials', 'Finish'] as const;
  // The video editor uses the whole screen and has its own assistant panel.
  const focus = /\/videos\/[^/]+\/?$/.test(loc.pathname);
  const u = doc.usage;

  return (
    <div className={`course-layout${focus ? ' course-layout--focus' : ''}`}>
      <nav className="rail" aria-label="Course steps">
        <Link to={base} className="rail-course">
          <CourseCover seed={doc.id.split('').reduce((s, c) => s + c.charCodeAt(0), 0)} height={52} label={doc.code || undefined} />
          <div className="rail-course-title clamp-2">{doc.title}</div>
        </Link>
        <NavLink to={base} end className="rail-link"><BookOpen aria-hidden="true" /><span className="grow">Course overview</span></NavLink>
        {phases.map((ph) => (
          <div key={ph} className="rail-phase">
            <div className="rail-phase-title">{ph}</div>
            <ol className="rail-steps">
              {STEPS.filter((s) => s.phase === ph).map((s) => {
                const st = j[s.id];
                return (
                  <li key={s.id}>
                    <NavLink to={`${base}/${s.path}`} className="rail-link rail-stage" data-locked={st.state === 'locked' || undefined}>
                      <span className="step-num" data-state={st.state}>{st.state === 'done' ? <Check aria-hidden="true" /> : st.state === 'locked' ? <Lock aria-hidden="true" /> : st.state === 'progress' && runningJobs(doc).length ? <Loader2 className="spin" aria-hidden="true" /> : s.n}</span>
                      <span className="grow">
                        <span className="rail-stage-label">{s.title}</span>
                        <span className="rail-stage-meta" data-state={st.state}>{st.note}</span>
                      </span>
                    </NavLink>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
        <div className="spacer" />
        {/* work in progress and the assistant live in the rail, so they never cover the page */}
        <JobTray doc={doc} />
        <div className="rail-run" title="AI services used for this course so far">
          <div className="row" style={{ gap: 6 }}><Cpu aria-hidden="true" style={{ width: 14 }} /><span className="eyebrow">AI used so far</span></div>
          <div className="usage-grid">
            <span><strong>{u.llmCalls}</strong> text calls</span><span><strong>${u.llmCostUsd.toFixed(2)}</strong> text cost</span>
            <span><strong>{u.images}</strong> images</span><span><strong>{u.speechClips}</strong> voice clips</span>
          </div>
        </div>
      </nav>

      <div className="course-main"><Outlet /></div>

      {/* the assistant: a character in the bottom-right corner that opens a chat window (the video editor has its own) */}
      {!focus && <AssistantLauncher doc={doc} open={assistantOpen} setOpen={setAssistantOpen} />}
    </div>
  );
}

function AssistantLauncher({ doc, open, setOpen }: { doc: CourseDoc; open: boolean; setOpen: (o: boolean) => void }) {
  // a reply that arrived while the window was closed shows a dot on the character
  const last = doc.assistant.filter((m) => m.role === 'assistant').at(-1)?.id ?? '';
  const [seen, setSeen] = useState(last);
  useEffect(() => { if (open) setSeen(last); }, [open, last]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, setOpen]);
  const unread = !open && last && last !== seen;
  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div className="assist-pop" role="dialog" aria-label="Assistant" initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98, transition: { duration: 0.15 } }} transition={{ duration: 0.25, ease }}>
            <Assistant doc={doc} />
          </motion.div>
        )}
      </AnimatePresence>
      <button className="assist-fab" aria-expanded={open} aria-label={open ? 'Close the assistant' : 'Open the assistant'} title={open ? 'Close the assistant' : 'Ask the assistant'} onClick={() => setOpen(!open)}>
        <Mascot size={52} talking={open} />
        {open ? <span className="assist-fab-x" aria-hidden="true"><X /></span> : <span className="assist-fab-tip">Ask me</span>}
        {unread && <span className="assist-fab-dot" aria-label="New reply" />}
      </button>
    </>
  );
}
