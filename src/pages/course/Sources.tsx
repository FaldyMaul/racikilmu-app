import { useMemo, useState } from 'react';
import { Check, ChevronRight, CloudUpload, FolderOpen, Info, Link2, RefreshCw, Trash2, TriangleAlert, X } from 'lucide-react';
import { CATEGORY_ICON, CategoryGuide, FilePicker, UploadBar, UploadIncomplete, UploadOutcome, rolesOf, uploadAll, useUploadConfig, type Picked, type UploadProgress, type UploadSession } from '../../components/upload/Upload';
import { Modal, Page } from '../../components/ui';
import { StepFooter, StepHead, useCourse } from '../../components/guide/StepGuide';
import { CATEGORY_USE, FILE_CATEGORIES, type FileCategory, type SourceDoc, type SourceRole } from '../../../shared/course.ts';
import { isBusy, useApp } from '../../store/app';
import { SOURCE_ROLE, fmtDate } from '../../domain/pipeline';
import { Working, useScope } from './common';

const STATUS: Record<SourceDoc['status'], { label: string; tone?: string; help: string }> = {
  ready: { label: 'Ready', tone: 'success', help: 'The file was read. The assistant may quote it.' },
  link_only: { label: 'File needed', tone: 'warning', help: 'Only a web link. It is never downloaded. Save the file into your folder and press “Scan again” to use it.' },
  unsupported: { label: 'Cannot read', tone: 'danger', help: 'This file type cannot be read (for example a compressed .rar). Unpack it into the folder if it matters.' },
  empty: { label: 'No text', help: 'The file has no readable text.' },
};
const SEV = { must: { label: 'Must fix', tone: 'danger' }, important: { label: 'Important', tone: 'warning' }, check: { label: 'Check', tone: 'info' }, minor: { label: 'Minor', tone: undefined } } as const;
const ORDER: SourceRole[] = ['curriculum', 'book', 'article', 'app', 'dataset', 'notes', 'index', 'figure', 'other'];

export function Sources() {
  useScope('sources', 'Step 1 · References');
  const doc = useCourse(); const act = useApp((s) => s.act);
  const [open, setOpen] = useState<SourceDoc | null>(null);
  const [showIssues, setShowIssues] = useState(false);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [up, setUp] = useState<UploadProgress | null>(null);
  const [session, setSession] = useState<UploadSession | null>(null);
  const [failed, setFailed] = useState<{ path: string; error: string }[]>([]);
  const [added, setAdded] = useState<string[] | null>(null);
  const [guide, setGuide] = useState(false);
  const [sending, setSending] = useState(false);
  const cfg = useUploadConfig();
  const toast = useApp((s) => s.toast);
  // Unknown kinds fall into "Other" so no file is ever hidden.
  const groups = useMemo(() => ORDER.map((r) => ({ role: r, items: (doc?.sources ?? []).filter((s) => (ORDER.includes(s.role) ? s.role : 'other') === r) })).filter((g) => g.items.length), [doc?.sources]);
  if (!doc) return null;
  const closeAdd = () => { setAdding(false); setPicked([]); setSession(null); setFailed([]); setUp(null); };
  /** Send the chosen files (only those not sent yet) and add them to the course. skipFailed: go on with what arrived. */
  const send = async (skipFailed = false) => {
    setSending(true);
    try {
      let s = session;
      if (!(skipFailed && s)) {
        try { s = await uploadAll(picked, cfg?.maxFileMb ?? 300, setUp, session ?? undefined); }
        catch (e) { if (e instanceof UploadIncomplete) { setSession(e.session); setFailed(e.failed); return; } throw e; }
      }
      const arrived = picked.filter((x) => s!.sent.includes(x.path));
      const d = await act(doc.id, 'POST', '/references', { upload: s!.id, roles: rolesOf(arrived) });
      if (d) { setAdded(arrived.map((x) => x.file.name)); closeAdd(); }
    } catch (e) { toast((e as Error).message, 'error'); setUp(null); } finally { setSending(false); }
  };
  const approved = doc.decisions.filter((d) => d.gate === 'sources').at(-1);
  const scanning = isBusy(doc, 'scan');
  const ready = doc.sources.filter((s) => s.status === 'ready').length;
  const links = doc.sources.filter((s) => s.kind === 'link').length;
  const openGaps = doc.gaps.filter((g) => g.status === 'open');
  const issueGroups = (['must', 'important', 'check', 'minor'] as const).map((s) => ({ s, items: openGaps.filter((g) => g.severity === s) })).filter((g) => g.items.length);

  return (
    <Page>
      <StepHead stepId="sources" mark="references" actions={<>
        <button className="btn" disabled={scanning} title={scanning ? 'Wait until the files have been read' : undefined} onClick={() => setAdding(true)}><CloudUpload />Add files</button>
        <button className="btn" disabled={scanning} title={scanning ? 'Wait until the files have been read' : 'Read every file again (after you changed files)'} onClick={() => act(doc.id, 'POST', '/scan')}><RefreshCw className={scanning ? 'spin' : undefined} />Read again</button>
        {approved ? <span className="chip chip--lg" data-tone="success"><Check />Approved {fmtDate(approved.at)}</span>
          : <button className="btn btn--accent" disabled={scanning || !ready} onClick={() => act(doc.id, 'POST', '/sources/approve', undefined, 'Reference list approved')}><Check />Approve this list</button>}
      </>} />

      <Working doc={doc} kind="scan" title="Reading your files" />
      {added && <div className="up-done" role="status" style={{ marginBottom: 16 }}><Check aria-hidden="true" /><span className="grow"><strong>{added.length} file{added.length === 1 ? '' : 's'} added{scanning ? '. The assistant is reading them now.' : ' and read.'}</strong> {added.slice(0, 8).join(', ')}{added.length > 8 ? ` and ${added.length - 8} more` : ''}. Check their categories below, then approve the list again.</span><button className="icon-btn icon-btn--sm" aria-label="Hide this note" onClick={() => setAdded(null)}><X /></button></div>}

      <div className="stat-row">
        <div className="stat card"><Check aria-hidden="true" /><span className="stat-value tabular">{ready}</span><span className="stat-label">files ready</span></div>
        <div className="stat card"><Link2 aria-hidden="true" /><span className="stat-value tabular">{links}</span><span className="stat-label">web links (file needed)</span></div>
        <button className="stat card card--interactive" onClick={() => setShowIssues(true)}><TriangleAlert aria-hidden="true" /><span className="stat-value tabular">{openGaps.length}</span><span className="stat-label">issues to read →</span></button>
      </div>

      <section className="section">
        <div className="section-head"><h2>Where your files come from</h2></div>
        <ul className="roots">{doc.roots.map((r) => <li key={r}>{r === doc.uploadRoot ? <><CloudUpload aria-hidden="true" /><span>Files you uploaded ({doc.sources.filter((s) => s.root === r && s.kind === 'file').length})</span></> : <><FolderOpen aria-hidden="true" /><span className="mono">{r}</span></>}</li>)}</ul>
      </section>

      <section className="section">
        <div className="section-head"><h2>What was found, by category</h2><p>The category tells the AI how to use a file. Click a file to change it.</p><span className="spacer" /><button className="btn btn--sm btn--ghost" aria-expanded={guide} onClick={() => setGuide((g) => !g)}><Info />{guide ? 'Hide the guide' : 'What do the categories mean?'}</button></div>
        {guide && <div style={{ marginBottom: 14 }}><CategoryGuide /></div>}
        <div className="src-groups">
          {groups.map((g) => {
            const R = SOURCE_ROLE[g.role]; const Icon = R.icon;
            return (
              <div key={g.role} className="src-group card">
                <div className="src-group-head"><span className="src-icon"><Icon aria-hidden="true" /></span><strong>{R.label}</strong><span className="chip">{g.items.length}</span></div>
                <ul className="src-mini">
                  {g.items.map((s) => {
                    const st = STATUS[s.status];
                    return (
                      <li key={s.id}>
                        <button className="src-mini-row" onClick={() => setOpen(s)}>
                          {s.kind === 'link' ? <Link2 aria-hidden="true" className="src-mini-ico" /> : <span className="dot" data-tone={st.tone} aria-hidden="true" />}
                          <span className="grow clamp-2">{s.title}</span>
                          {s.status !== 'ready' && <span className="chip" data-tone={st.tone}>{st.label}</span>}
                          {s.lecturerOnly && <span className="chip" data-tone="navy">Lecturer only</span>}
                          <ChevronRight aria-hidden="true" className="src-chev" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <StepFooter stepId="sources" />

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title ?? ''} width={640} footer={<button className="btn btn--primary" onClick={() => setOpen(null)}>Close</button>}>
        {open && (
          <div className="stack" style={{ gap: 12 }}>
            <div className="row-wrap"><span className="chip chip--lg" data-tone={STATUS[open.status].tone}>{STATUS[open.status].label}</span><span className="chip chip--lg">{CATEGORY_USE[open.lecturerOnly && open.role === 'notes' ? 'answer_key' : open.role].label}</span>{open.words ? <span className="chip chip--lg">{open.words.toLocaleString()} words</span> : null}{open.pages ? <span className="chip chip--lg">{open.pages} pages</span> : null}{open.lecturerOnly && <span className="chip chip--lg" data-tone="navy">Lecturer only</span>}</div>
            {open.lecturerOnly && <p className="callout" style={{ margin: 0 }}>This looks like an answer key or solution. It is never quoted to students and stays out of the student package.</p>}
            {open.role === 'index' && <p className="callout" style={{ margin: 0 }}>This file is mainly a list of web links. The books it names were not read, so it is never quoted or listed as a reference.</p>}
            <p>{STATUS[open.status].help}</p>
            {open.relPath && <p className="mono muted" style={{ wordBreak: 'break-all' }}>{open.relPath}</p>}
            {open.kind === 'file' && <CategoryPick doc={doc} s={open} disabled={scanning} onDone={() => setOpen(null)} />}
            {open.kind === 'file' && open.root && open.root === doc.uploadRoot && open.relPath && (
              <button className="btn btn--sm btn--danger-ghost" style={{ alignSelf: 'flex-start' }} disabled={scanning} onClick={async () => { const rel = open.relPath!; setOpen(null); await act(doc.id, 'DELETE', `/references?path=${encodeURIComponent(rel)}`, undefined, 'File removed. Reading the list again.'); }}><Trash2 />Remove this file</button>
            )}
            {open.url && <p className="mono muted" style={{ wordBreak: 'break-all' }}>{open.url}</p>}
            {open.excerpt && <blockquote className="excerpt">{open.excerpt}…</blockquote>}
          </div>
        )}
      </Modal>
      <Modal open={adding} onClose={() => { if (!sending) closeAdd(); }} title="Add files" width={760}
        footer={<><button className="btn btn--ghost" disabled={sending} onClick={closeAdd}>Cancel</button>
          <button className="btn btn--accent" disabled={!picked.length || sending} onClick={() => send()}><CloudUpload />{sending ? 'Sending…' : failed.length ? 'Send again' : `Add ${picked.length || ''} file${picked.length === 1 ? '' : 's'}`}</button></>}>
        <div className="stack" style={{ gap: 12 }}>
          <p className="secondary" style={{ margin: 0 }}>New files join the files you already gave. A file with the same name in the same folder replaces the old one. You check the list again afterwards.</p>
          <FilePicker value={picked} onChange={(v) => { setPicked(v); setSession(null); setFailed([]); }} maxFileMb={cfg?.maxFileMb ?? 300} compact status={up?.perFile} locked={sending} />
          {up && sending && <UploadBar p={up} />}
          {failed.length > 0 && session && <UploadOutcome sent={session.sent.length} failed={failed} onRetry={() => send()} onSkip={() => send(true)} />}
        </div>
      </Modal>
      <Modal open={showIssues} onClose={() => setShowIssues(false)} title="Issues to read" width={680} footer={<button className="btn btn--primary" onClick={() => setShowIssues(false)}>Close</button>}>
        <div className="stack" style={{ gap: 14 }}>
          {!issueGroups.length && <p className="secondary">No open issues.</p>}
          {issueGroups.map((g) => (
            <div key={g.s}>
              <div className="row" style={{ gap: 8, marginBottom: 6 }}><span className="chip" data-tone={SEV[g.s].tone}>{SEV[g.s].label}</span><span className="muted">{g.items.length}</span></div>
              <ul className="issue-list">{g.items.map((x) => <li key={x.id}><strong>{x.title}</strong><span>{x.detail}</span></li>)}</ul>
            </div>
          ))}
        </div>
      </Modal>
    </Page>
  );
}

/** Change what the AI does with one file. */
function CategoryPick({ doc, s, disabled, onDone }: { doc: { id: string }; s: SourceDoc; disabled: boolean; onDone: () => void }) {
  const act = useApp((x) => x.act);
  const now: FileCategory = s.lecturerOnly && s.role === 'notes' ? 'answer_key' : s.role;
  return (
    <fieldset className="pf" style={{ padding: 12 }} disabled={disabled}>
      <legend>Category {s.roleSet ? '(chosen by you)' : '(guessed from the name)'}</legend>
      <div className="cat-pick" role="radiogroup" aria-label="Category">
        {FILE_CATEGORIES.map((c) => {
          const I = CATEGORY_ICON[c];
          return (
            <label key={c} data-on={c === now || undefined}>
              <input type="radio" name="cat" checked={c === now} onChange={async () => { if (c !== now && (await act(doc.id, 'PATCH', `/sources/${s.id}`, { category: c }, `Now used as: ${CATEGORY_USE[c].label.toLowerCase()}. Approve the list again.`))) onDone(); }} />
              <I aria-hidden="true" style={{ width: 16, flex: 'none', marginTop: 2 }} />
              <span><strong>{CATEGORY_USE[c].label}</strong><small>{CATEGORY_USE[c].use}</small></span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
