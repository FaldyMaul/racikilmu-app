import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { CourseCover } from '../components/brand';
import { Empty, Modal, Page, PageHead, Ring, stagger } from '../components/ui';
import { api, useApp } from '../store/app';
import { STEPS } from '../../shared/journey.ts';
import { STEP_ICON, fmtDate } from '../domain/pipeline';
import type { CourseSummary } from '../../shared/course.ts';
import { BrowserCopies } from '../components/shell/Recover';
import { dropBackup } from '../store/backup';
import { AddCopy } from '../components/shell/CourseCopy';

export function Home() {
  const { courses, loadCourses, toast } = useApp();
  const [del, setDel] = useState<CourseSummary | null>(null);
  useEffect(() => { loadCourses(); }, [loadCourses]);

  return (
    <Page>
      <PageHead eyebrow="Your workspace" title="Your courses, one recipe at a time" mark="one recipe"
        lead="Build an eight-week course in eight guided steps. The assistant drafts; you check and approve each step."
        actions={<div className="row-wrap" style={{ gap: 12 }}><AddCopy onAdded={loadCourses} /><Link to="/new" className="btn btn--accent btn--lg"><Plus />Start a new course</Link></div>} />

      <BrowserCopies serverIds={courses ? courses.map((c) => c.id) : null} onRestored={loadCourses} />
      <section aria-labelledby="courses-h">
        <div className="section-head"><h2 id="courses-h">My courses</h2>{courses && <p>{courses.length} course{courses.length === 1 ? '' : 's'}</p>}</div>
        {courses === null ? <div className="route-loading" style={{ minHeight: 200 }} aria-busy="true" /> : courses.length === 0 ? (
          <div className="card"><Empty icon={<FolderOpen />} title="No courses yet" body="Start a course by pointing RacikIlmu at the folder that holds your curriculum document, books, articles and apps." action={<Link to="/new" className="btn btn--primary"><Plus />Start a new course</Link>} /></div>
        ) : (
          <motion.div className="course-grid" variants={stagger.container} initial="hidden" animate="show">
            {courses.map((c) => (
              <motion.div key={c.id} variants={stagger.item} className="course-card-wrap">
                <Link to={`/c/${c.id}`} className="course-card card card--interactive">
                  <CourseCover seed={c.id.split('').reduce((s, x) => s + x.charCodeAt(0), 0)} label={c.code || undefined} height={104} />
                  <div className="course-card-body">
                    <h3 className="course-card-title clamp-2">{c.title}</h3>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <span className="chip">{c.sks} credits</span><span className="chip">{c.weeksCount} weeks</span><span className="chip">{c.language === 'id-ID' ? 'Bahasa Indonesia' : 'English'}</span>
                    </div>
                    <div className="row" style={{ gap: 12 }}>
                      <Ring value={c.stepsDone / 8} size={40} label="Steps done" />
                      <span className="grow"><span className="course-next">{c.stepsDone} of 8 steps done</span><span className="muted" style={{ display: 'block', fontSize: 12 }}>Next: {c.nextStep}</span></span>
                      <ArrowRight className="course-arrow" aria-hidden="true" />
                    </div>
                    <span className="muted" style={{ fontSize: 12 }}>Updated {fmtDate(c.updatedAt)}</span>
                  </div>
                </Link>
                <button className="icon-btn icon-btn--sm course-del" aria-label={`Delete ${c.title}`} title="Delete course" onClick={() => setDel(c)}><Trash2 /></button>
              </motion.div>
            ))}
            <motion.div variants={stagger.item}>
              <Link to="/new" className="course-card course-card--new">
                <span className="new-plus"><Plus aria-hidden="true" /></span>
                <strong>Start a new course</strong>
                <span>Point to your reference folder. Nothing is used until you approve it.</span>
              </Link>
            </motion.div>
          </motion.div>
        )}
      </section>

      <section className="section" aria-labelledby="how-h">
        <div className="section-head"><h2 id="how-h">The eight steps</h2><p>Every course follows the same path.</p></div>
        <ol className="step-icons">
          {STEPS.map((s) => {
            const Icon = STEP_ICON[s.id];
            return <li key={s.id} title={s.what}><span className="step-icon"><Icon aria-hidden="true" /></span><span className="step-badge">Step {s.n}</span><strong>{s.title}</strong></li>;
          })}
        </ol>
      </section>

      <Modal open={!!del} onClose={() => setDel(null)} title={`Delete “${del?.title}”?`}
        footer={<><button className="btn btn--ghost" onClick={() => setDel(null)}>Keep it</button><button className="btn btn--danger" onClick={async () => { if (!del) return; try { await api('DELETE', `/courses/${del.id}`); await dropBackup(del.id); toast('Course deleted', 'success'); loadCourses(); } catch (e) { toast((e as Error).message, 'error'); } setDel(null); }}><Trash2 />Delete course</button></>}>
        <p className="secondary">Everything the assistant made for this course (texts, slides, voice, videos) is removed. Your original reference folders are not touched.</p>
      </Modal>
    </Page>
  );
}
