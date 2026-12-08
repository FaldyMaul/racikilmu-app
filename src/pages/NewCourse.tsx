import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, FolderOpen, Loader2, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { Page, PageHead, Segmented, ease } from '../components/ui';
import { api, useApp } from '../store/app';
import type { CourseSummary } from '../../shared/course.ts';
import { FilePicker, UploadBar, UploadIncomplete, UploadOutcome, fmtBytes, rolesOf, uploadAll, useUploadConfig, type Picked, type UploadProgress, type UploadSession } from '../components/upload/Upload';
import { CATEGORY_USE, FILE_CATEGORIES, weeklyQuizShare } from '../../shared/course.ts';

const STEPS = ['About the course', 'Reference files', 'Video and grading', 'Check and create'] as const;

export function NewCourse() {
  const nav = useNavigate();
  const toast = useApp((s) => s.toast);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [creating, setCreating] = useState(false);
  const [f, setF] = useState({ title: '', code: '', sks: '3', weeks: '8', language: 'id-ID', audience: '' });
  const [roots, setRoots] = useState<string[]>(['']);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [up, setUp] = useState<UploadProgress | null>(null);
  const [session, setSession] = useState<UploadSession | null>(null);
  const [failed, setFailed] = useState<{ path: string; error: string }[]>([]);
  const cfg = useUploadConfig();
  const [p, setP] = useState({ videosPerWeek: '2', minMinutes: '3', maxMinutes: '7', subtitleLanguage: 'id-ID', weeklyQuizPct: '70', maxWeekWords: '2800' });
  const go = (n: number) => { setDir(n > step ? 1 : -1); setStep(n); };
  const cleanRoots = roots.map((r) => r.trim().replace(/^"|"$/g, '')).filter(Boolean);
  // weekly quizzes may be 0% (practice only); the final assessment gets the rest
  const quizPct = weeklyQuizShare(p.weeklyQuizPct);
  const finalPct = quizPct === null ? null : Math.round((100 - quizPct) * 10) / 10;
  const problem = step === 0 && !f.title.trim() ? 'Give the course a title.' : step === 1 && !cleanRoots.length && !picked.length ? 'Choose your reference files.'
    : step === 2 && quizPct === null ? 'Weekly quizzes must be a number from 0 to 100.' : null;

  /** Send the files (only those not sent yet), then create the course. skipFailed: go on with the files that arrived. */
  const create = async (skipFailed = false) => {
    setCreating(true);
    try {
      let s: UploadSession | null = session;
      if (picked.length && !(skipFailed && s)) {
        try { s = await uploadAll(picked, cfg?.maxFileMb ?? 300, setUp, session ?? undefined); setFailed([]); }
        catch (e) { if (e instanceof UploadIncomplete) { setSession(e.session); setFailed(e.failed); setCreating(false); return; } throw e; }
      }
      const arrived = picked.filter((x) => !s || s.sent.includes(x.path));
      const c = await api<CourseSummary>('POST', '/courses', { ...f, roots: cleanRoots, upload: s?.id, roles: rolesOf(arrived), ...p });
      toast(arrived.length ? `Course created. ${arrived.length} file${arrived.length === 1 ? '' : 's'} arrived; the assistant is reading them now.` : 'Course created. The assistant is reading your folders.', 'success');
      nav(`/c/${c.id}/sources`);
    } catch (e) { toast((e as Error).message, 'error'); setCreating(false); setUp(null); }
  };
  const byCat = FILE_CATEGORIES.map((c) => ({ c, n: picked.filter((x) => x.category === c).length })).filter((x) => x.n);

  return (
    <Page>
      <PageHead eyebrow="New course" title="Start a new course" mark="new course" lead="Four short questions. Nothing from your files is sent to the AI until you have checked and approved the list of references." />
      <ol className="wizard-steps" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} data-state={i < step ? 'done' : i === step ? 'current' : 'todo'}>
            <button onClick={() => (i < step ? go(i) : undefined)} aria-current={i === step ? 'step' : undefined} disabled={i > step}><span className="wz-num">{i < step ? <Check aria-hidden="true" /> : i + 1}</span>{s}</button>
          </li>
        ))}
      </ol>

      <div className="wizard-card card">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div key={step} initial={{ opacity: 0, x: 16 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 * dir, transition: { duration: 0.15 } }} transition={{ duration: 0.3, ease }}>
            {step === 0 && (
              <div className="wz-body">
                <h2 className="wz-title">About the course</h2>
                <div className="form-grid">
                  <div className="field span-2"><label htmlFor="t">Course title</label><input id="t" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Startup Finance Intelligence" autoFocus /></div>
                  <div className="field"><label htmlFor="c">Course code (optional)</label><input id="c" className="input" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="MODUL-06" /></div>
                  <div className="field"><label htmlFor="s">Credits (SKS)</label><input id="s" className="input tabular" inputMode="numeric" value={f.sks} onChange={(e) => setF({ ...f, sks: e.target.value })} /></div>
                  <div className="field"><label htmlFor="w">Weeks</label><input id="w" className="input tabular" inputMode="numeric" value={f.weeks} onChange={(e) => setF({ ...f, weeks: e.target.value })} /><span className="field-hint">The last week holds only the final assessment.</span></div>
                  <div className="field"><label htmlFor="l">Language students read</label><select id="l" className="select" value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}><option value="id-ID">Bahasa Indonesia</option><option value="en-US">English</option></select></div>
                  <div className="field span-2"><label htmlFor="a">Who are the students?</label><textarea id="a" className="textarea" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} placeholder="Undergraduate entrepreneurship students with little accounting background" /></div>
                </div>
              </div>
            )}
            {step === 1 && (
              <div className="wz-body">
                <h2 className="wz-title">Your reference files</h2>
                <p className="secondary">Choose your curriculum document, books, articles, datasets and apps. Then check the category of each file: it tells the AI how to read and use the file. The assistant only uses what you add here, and you check the list again before anything is sent to the AI.</p>
                <FilePicker value={picked} onChange={(v) => { setPicked(v); setSession(null); setFailed([]); }} maxFileMb={cfg?.maxFileMb ?? 300} status={up?.perFile} locked={creating} />
                {cfg?.localFolders && (
                  <details className="local-paths" open={roots.some((r) => r.trim()) || undefined}>
                    <summary>Or read a folder on this computer (only when RacikIlmu runs on your own computer)</summary>
                    <div className="stack" style={{ marginTop: 10 }}>
                      {roots.map((r, i) => (
                        <div key={i} className="row" style={{ gap: 8 }}>
                          <FolderOpen aria-hidden="true" style={{ width: 18, color: 'var(--c-accent-text)', flex: 'none' }} />
                          <label htmlFor={`r${i}`} className="sr-only">Folder {i + 1}</label>
                          <input id={`r${i}`} className="input mono-input" value={r} onChange={(e) => setRoots(roots.map((x, k) => (k === i ? e.target.value : x)))} placeholder="D:\Courses\Modul 06 - Startup Finance Intelligence" />
                          {roots.length > 1 && <button className="icon-btn" aria-label="Remove this folder" onClick={() => setRoots(roots.filter((_, k) => k !== i))}><Trash2 /></button>}
                        </div>
                      ))}
                      <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => setRoots([...roots, ''])}><Plus />Add another folder</button>
                    </div>
                  </details>
                )}
                <div className="callout" style={{ marginTop: 8 }}><ShieldCheck aria-hidden="true" /><span>Web links inside your files are listed but never opened. To use a book or article, add the file itself.</span></div>
              </div>
            )}
            {step === 2 && (
              <div className="wz-body">
                <h2 className="wz-title">Video and grading</h2>
                <div className="profile-grid">
                  <fieldset className="pf"><legend>Videos</legend>
                    <div className="field"><span className="field-label">Videos per week</span><Segmented label="Videos per week" value={p.videosPerWeek} onChange={(v) => setP({ ...p, videosPerWeek: v })} items={[{ id: '1', label: '1' }, { id: '2', label: '2' }, { id: '3', label: '3' }]} /></div>
                    <div className="row" style={{ gap: 12 }}>
                      <div className="field"><label htmlFor="mn">Shortest (min)</label><input id="mn" className="input tabular" value={p.minMinutes} onChange={(e) => setP({ ...p, minMinutes: e.target.value })} /></div>
                      <div className="field"><label htmlFor="mx">Longest (min)</label><input id="mx" className="input tabular" value={p.maxMinutes} onChange={(e) => setP({ ...p, maxMinutes: e.target.value })} /></div>
                    </div>
                    <span className="field-hint">English voice with slides, presented by Prof. Arman. Each video can change the presenter or switch lip-sync off.</span>
                  </fieldset>
                  <fieldset className="pf"><legend>Subtitles</legend>
                    <div className="field"><label htmlFor="sl">Subtitle language</label><select id="sl" className="select" value={p.subtitleLanguage} onChange={(e) => setP({ ...p, subtitleLanguage: e.target.value })}><option value="id-ID">Bahasa Indonesia</option><option value="en-US">English</option></select></div>
                  </fieldset>
                  <fieldset className="pf"><legend>Reading load</legend>
                    <div className="field"><label htmlFor="ww">Most words students read in one week</label><input id="ww" className="input tabular" inputMode="numeric" value={p.maxWeekWords} onChange={(e) => setP({ ...p, maxWeekWords: e.target.value })} /></div>
                    <span className="field-hint">All text items of a week together, without the "Pendalaman" part and the lecturer notes. The quality check marks a week above this. The pilot weeks of Module 6 had 3,100 to 3,700 words; the default is 2,800.</span>
                  </fieldset>
                  <fieldset className="pf"><legend>Grading</legend>
                    <div className="row" style={{ gap: 12 }}>
                      <div className="field"><label htmlFor="wq">Weekly quizzes (%)</label><input id="wq" className="input tabular" value={p.weeklyQuizPct} onChange={(e) => setP({ ...p, weeklyQuizPct: e.target.value })} /></div>
                      <div className="field"><span className="field-label">Final assessment (%)</span><span className="input tabular" aria-readonly="true">{finalPct ?? '–'}</span></div>
                    </div>
                    <span className="field-hint">Type 0 if the weekly quizzes are practice only: they are still written, but they do not count, and the final assessment is worth 100%.</span>
                  </fieldset>
                </div>
              </div>
            )}
            {step === 3 && (
              <div className="wz-body">
                <h2 className="wz-title">Check and create</h2>
                <dl className="review-list">
                  <div><dt>Course</dt><dd>{f.title} <span className="muted">{f.code && `· ${f.code} `}· {f.sks} credits · {f.weeks} weeks · {f.language === 'id-ID' ? 'Bahasa Indonesia' : 'English'}</span></dd></div>
                  <div><dt>Students</dt><dd>{f.audience || <span className="muted">Not described</span>}</dd></div>
                  <div><dt>Reference files</dt><dd>{picked.length > 0 && <span style={{ display: 'block' }}>{picked.length} files to send ({fmtBytes(picked.reduce((a, x) => a + x.file.size, 0))}): {byCat.map((x) => `${x.n} ${CATEGORY_USE[x.c].label.toLowerCase()}`).join(', ')}</span>}{picked.length > 0 && !picked.some((x) => x.category === 'curriculum') && <span className="field-error" style={{ display: 'block' }}>No file is marked as the curriculum document (go back to step 2 to choose it).</span>}{cleanRoots.map((r) => <span key={r} className="mono" style={{ display: 'block' }}>{r}</span>)}</dd></div>
                  {up && !failed.length && <div className="span-all"><UploadBar p={up} /></div>}
                  {failed.length > 0 && session && <div className="span-all"><UploadOutcome sent={session.sent.length} failed={failed} onRetry={() => create()} onSkip={() => create(true)} /></div>}
                  <div><dt>Videos</dt><dd>{p.videosPerWeek} per week, {p.minMinutes}–{p.maxMinutes} minutes, {p.subtitleLanguage === 'id-ID' ? 'Indonesian' : 'English'} subtitles</dd></div>
                  <div><dt>Reading load</dt><dd>At most {Number(p.maxWeekWords || 2800).toLocaleString('en-US')} words per week</dd></div>
                  <div><dt>Grading</dt><dd>{quizPct === 0 ? 'Weekly quizzes are practice only (not graded)' : `${quizPct}% weekly quizzes`}, {finalPct}% final assessment</dd></div>
                </dl>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
        <div className="wz-foot">
          <button className="btn btn--ghost" onClick={() => (step ? go(step - 1) : nav('/'))}><ArrowLeft />{step ? 'Back' : 'Cancel'}</button>
          {problem && <span className="field-error">{problem}</span>}
          <span className="spacer" />
          {step < STEPS.length - 1
            ? <button className="btn btn--primary" disabled={!!problem} onClick={() => go(step + 1)}>Continue<ArrowRight /></button>
            : <button className="btn btn--accent" disabled={creating} onClick={() => create()}>{creating ? <Loader2 className="spin" /> : null}{creating && up ? 'Sending your files…' : 'Create the course'}<ArrowRight /></button>}
        </div>
      </div>
    </Page>
  );
}
