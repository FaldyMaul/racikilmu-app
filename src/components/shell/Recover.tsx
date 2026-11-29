/**
 * When the server loses courses (a host that wipes its disk on restart): explain it in plain words and put a
 * course back from the copy this browser keeps. Also the note shown while the server's storage is temporary.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArchiveRestore, CloudOff, Loader2, TriangleAlert, X } from 'lucide-react';
import { api, useApp } from '../../store/app';
import { getBackup, listBackups, type Backup } from '../../store/backup';
import { uploadConfig } from '../upload/Upload';
import { fmtDate } from '../../domain/pipeline';

async function putBack(b: Backup) {
  return api<{ id: string; lostRefs: number }>('POST', '/courses/restore', { doc: b.doc });
}

/** Course page when the server answered "no such course". */
export function LostCourse({ id, message }: { id: string; message: string }) {
  const { load, toast } = useApp();
  const [b, setB] = useState<Backup | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getBackup(id).then(setB); }, [id]);
  const restore = async () => {
    if (!b) return; setBusy(true);
    try {
      const r = await putBack(b);
      toast(r.lostRefs ? `Course put back. Add your ${r.lostRefs} reference files again in step 1.` : 'Course put back.', 'success');
      await load(id);
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <main id="main" className="lost">
      <div className="lost-card card">
        <span className="lost-ic" aria-hidden="true"><CloudOff /></span>
        <h1>This course is not on the server any more</h1>
        <p className="secondary">{message}</p>
        {b === undefined ? <p className="muted"><Loader2 className="spin inline-ic" /> Looking for a copy in this browser…</p> : b ? (
          <div className="lost-copy">
            <div className="grow"><strong>{b.title}</strong><span className="muted">Copy kept in this browser · last changed {fmtDate(b.updatedAt)}</span></div>
            <button className="btn btn--accent" disabled={busy} onClick={restore}>{busy ? <Loader2 className="spin" /> : <ArchiveRestore />}Put it back</button>
          </div>
        ) : <p className="field-error">This browser has no copy of this course. It may have been made in another browser.</p>}
        <p className="muted lost-what">Putting it back restores the blueprint, the weeks, the written materials, the quizzes and the video plans. Reference files, slide pictures, voice and finished videos were only on the server: you add the reference files again, and videos are made again.</p>
        <Link to="/" className="btn btn--ghost">Back to my courses</Link>
      </div>
    </main>
  );
}

/** Home page: courses this browser has a copy of but the server does not. */
export function BrowserCopies({ serverIds, onRestored }: { serverIds: string[] | null; onRestored: () => void }) {
  const toast = useApp((s) => s.toast);
  const [list, setList] = useState<Awaited<ReturnType<typeof listBackups>>>([]);
  const [busy, setBusy] = useState('');
  useEffect(() => { if (serverIds) listBackups().then((xs) => setList(xs.filter((x) => !serverIds.includes(x.id)))); }, [serverIds]);
  if (!serverIds || !list.length) return null;
  return (
    <section className="copies card" aria-labelledby="copies-h">
      <div className="row" style={{ gap: 10 }}><TriangleAlert aria-hidden="true" className="copies-ic" /><h2 id="copies-h">Courses the server lost</h2></div>
      <p className="secondary">This browser kept a copy of {list.length === 1 ? 'a course' : `${list.length} courses`} that the server no longer has (its storage was wiped when it restarted). Put a course back to continue where you left off.</p>
      <ul>
        {list.map((x) => (
          <li key={x.id}>
            <span className="grow"><strong>{x.title}</strong><span className="muted">last changed {fmtDate(x.updatedAt)}</span></span>
            <button className="btn btn--sm btn--accent" disabled={!!busy} onClick={async () => {
              setBusy(x.id);
              try { const b = await getBackup(x.id); if (!b) throw new Error('The copy is gone.'); const r = await putBack(b); toast(r.lostRefs ? `“${x.title}” is back. Add its reference files again in step 1.` : `“${x.title}” is back.`, 'success'); onRestored(); }
              catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(''); }
            }}>{busy === x.id ? <Loader2 className="spin" /> : <ArchiveRestore />}Put it back</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A one-line warning while the server's storage does not survive restarts. */
export function StorageNote() {
  const [show, setShow] = useState(false);
  useEffect(() => { uploadConfig().then((c) => setShow(c.durable === false && sessionStorage.getItem('racik-storage-note') !== 'hidden')); }, []);
  if (!show) return null;
  return (
    <div className="storage-note" role="status">
      <TriangleAlert aria-hidden="true" />
      <span><b>This server keeps courses only until it restarts.</b> This browser keeps a copy of every course you open, so you can put a course back. Reference files and videos are not in that copy; ask your administrator to connect storage (see the README, “Keep courses safe”).</span>
      <button className="icon-btn icon-btn--sm" aria-label="Hide this note" onClick={() => { sessionStorage.setItem('racik-storage-note', 'hidden'); setShow(false); }}><X /></button>
    </div>
  );
}
