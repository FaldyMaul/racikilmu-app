/**
 * A full copy of a course in one file (server/copy.ts, 8 December 2026). "Download a full copy" on the course page makes
 * it; "Add a course from a copy" on the home page of another RacikIlmu (for example the hosted app) adds it, so a colleague
 * can check a course built on the lecturer's computer. A newer copy of the same course replaces the old one only after
 * the lecturer confirms.
 */
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Download, Loader2, Upload as UploadIcon } from 'lucide-react';
import { Modal } from '../ui';
import { api, useApp } from '../../store/app';
import { fmtBytes, uploadAll, useUploadConfig, type Picked } from '../upload/Upload';
import { fmtDate } from '../../domain/pipeline';
import type { CourseDoc } from '../../../shared/course.ts';

export function DownloadCopy({ doc }: { doc: CourseDoc }) {
  const toast = useApp((s) => s.toast);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ url: string; name: string; bytes: number } | null>(null);
  const make = async () => {
    setBusy(true);
    try {
      const r = await api<{ url: string; name: string; bytes: number; files: number }>('POST', `/courses/${doc.id}/copy`);
      setMade(r);
      const a = document.createElement('a'); a.href = r.url; a.download = r.name; document.body.appendChild(a); a.click(); a.remove();
      toast(`Copy made: ${r.files} files, ${fmtBytes(r.bytes)}`, 'success');
    } catch (e) { toast((e as Error).message, 'error'); }
    setBusy(false);
  };
  return (
    <section className="card card--pad section" aria-labelledby="copy-h">
      <div className="panel-title"><h3 id="copy-h">A full copy of this course</h3></div>
      {doc.copiedFrom && (
        <p className="secondary">This course is a copy{doc.copiedFrom.madeAt ? ` made on ${fmtDate(doc.copiedFrom.madeAt)}` : ''}, added here on {fmtDate(doc.copiedFrom.at)}. Its reference files stay on the computer it came from.</p>
      )}
      <p className="secondary">One file with the course, the text of every reference and everything made so far (pictures, slides, voice, videos). On another RacikIlmu, for example the hosted app, add it from the home page with “Add a course from a copy”. Download packages for students are not in it: make them there.</p>
      <div className="row-wrap" style={{ gap: 12 }}>
        <button className="btn" disabled={busy} onClick={make}>{busy ? <Loader2 className="spin" /> : <Copy />}Download a full copy</button>
        {made && <a className="btn btn--ghost" href={made.url} download={made.name}><Download />{made.name} ({fmtBytes(made.bytes)})</a>}
      </div>
    </section>
  );
}

interface ImportAnswer { exists?: boolean; id: string; title?: string; updatedAt?: string; copyMadeAt?: string; replaced?: boolean }

export function AddCopy({ onAdded }: { onAdded: () => void }) {
  const toast = useApp((s) => s.toast);
  const nav = useNavigate();
  const cfg = useUploadConfig();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<(ImportAnswer & { upload: string }) | null>(null);

  const finish = (r: ImportAnswer) => {
    toast(r.replaced ? 'The course was replaced by the copy' : 'Course added from the copy', 'success');
    onAdded(); nav(`/c/${r.id}`);
  };
  const add = async (file: File) => {
    const max = cfg?.maxFileMb ?? 300;
    if (!file.name.toLowerCase().endsWith('.zip')) { toast('Choose the .zip file made with “Download a full copy”.', 'error'); return; }
    if (file.size > max * 1e6) { toast(`This copy is ${fmtBytes(file.size)}; this server takes files up to ${max} MB.`, 'error'); return; }
    try {
      setBusy('Sending the copy…');
      const picked = [{ file, path: file.name, category: 'other', guessed: false }] as Picked[];
      const session = await uploadAll(picked, max, (p) => setBusy(`Sending the copy… ${Math.round((p.bytes / Math.max(1, p.totalBytes)) * 100)}%`));
      setBusy('Unpacking…');
      const r = await api<ImportAnswer>('POST', '/courses/import', { upload: session.id });
      if (r.exists) setAsk({ ...r, upload: session.id }); else finish(r);
    } catch (e) { toast((e as Error).message, 'error'); }
    setBusy(null);
  };
  const replace = async () => {
    if (!ask) return;
    const upload = ask.upload; setAsk(null); setBusy('Replacing…');
    try { finish(await api<ImportAnswer>('POST', '/courses/import', { upload, replace: true })); } catch (e) { toast((e as Error).message, 'error'); }
    setBusy(null);
  };

  return (
    <>
      <input ref={input} type="file" accept=".zip" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f); }} />
      <button className="btn btn--lg" disabled={!!busy} onClick={() => input.current?.click()} title="Add a course made on another computer, from the file made with “Download a full copy”">
        {busy ? <Loader2 className="spin" /> : <UploadIcon />}{busy ?? 'Add a course from a copy'}
      </button>
      <Modal open={!!ask} onClose={() => setAsk(null)} title={`Replace “${ask?.title}” with this copy?`}
        footer={<><button className="btn btn--ghost" onClick={() => setAsk(null)}>Keep the course here</button><button className="btn btn--danger" onClick={replace}>Replace it</button></>}>
        <p className="secondary">This course is already here{ask?.updatedAt ? ` (last changed ${fmtDate(ask.updatedAt)})` : ''}. The copy{ask?.copyMadeAt ? ` made on ${fmtDate(ask.copyMadeAt)}` : ''} replaces it completely: anything changed here since the copy was made is lost.</p>
      </Modal>
    </>
  );
}
