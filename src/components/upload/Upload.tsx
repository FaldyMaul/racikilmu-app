/**
 * Choosing reference files in the browser (the website cannot read a path on the lecturer's computer).
 * Files are chosen several at a time (or dropped, folders included). Every file gets a category, first guessed from
 * its name, which the lecturer confirms or changes: the category tells the AI how to read and use the file.
 * Files are sent one by one with their own status; a file that fails is tried again before it is reported.
 */
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { BookOpen, CircleCheck, CircleX, Database, File as FileIcon, FileQuestion, FileText, Image, KeyRound, Link2, Loader2, Puzzle, RotateCcw, ScrollText, StickyNote, Trash2, Upload as UploadIcon, type LucideIcon } from 'lucide-react';
import { ApiError, api } from '../../store/app';
import { CATEGORY_USE, FILE_CATEGORIES, guessCategory, type FileCategory } from '../../../shared/course.ts';

export interface Picked { file: File; path: string; category: FileCategory; guessed: boolean }
export interface UploadConfig { localFolders: boolean; maxFileMb: number; maxUploadMb: number; durable?: boolean; bucket?: boolean }
export type FileState = { state: 'waiting' | 'sending' | 'sent' | 'failed'; pct: number; error?: string };

const SKIP_DIRS = new Set(['node_modules', '.git', '__pycache__', '_to_delete']);
const skip = (path: string) => path.split('/').some((p, i, a) => p.startsWith('.') || p.startsWith('~$') || (i < a.length - 1 && SKIP_DIRS.has(p)));
export const fmtBytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
export const CATEGORY_ICON: Record<FileCategory, LucideIcon> = { curriculum: ScrollText, book: BookOpen, article: FileText, dataset: Database, app: Puzzle, figure: Image, notes: StickyNote, answer_key: KeyRound, index: Link2, other: FileQuestion };
const ACCEPT = '.pdf,.docx,.md,.txt,.csv,.json,.xlsx,.ipynb,.html,.htm,.png,.jpg,.jpeg,.svg,.webp';

let config: Promise<UploadConfig> | null = null;
export const uploadConfig = () => (config ??= api<UploadConfig>('GET', '/config').catch(() => ({ localFolders: false, maxFileMb: 300, maxUploadMb: 3000, durable: true })));
export function useUploadConfig() {
  const [c, setC] = useState<UploadConfig | null>(null);
  useEffect(() => { uploadConfig().then(setC); }, []);
  return c;
}

/** Files of a drop, walking dropped folders. */
async function fromDrop(dt: DataTransfer): Promise<{ file: File; path: string }[]> {
  const out: { file: File; path: string }[] = [];
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    if (entry.isFile) {
      const f = await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no));
      out.push({ file: f, path: prefix + f.name });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      let batch: FileSystemEntry[];
      do { batch = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no)); for (const e of batch) await walk(e, `${prefix}${entry.name}/`); } while (batch.length);
    }
  };
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
  if (entries.length) { for (const e of entries) await walk(e, ''); return out; }
  return [...dt.files].map((f) => ({ file: f, path: f.name }));
}
const fromInput = (files: FileList | null) => [...(files ?? [])].map((f) => ({ file: f, path: f.name }));

/** The categories the lecturer chose, for the server: { path: category }. */
export const rolesOf = (picked: Picked[]) => Object.fromEntries(picked.map((p) => [p.path, p.category]));

/** The category guide: what the AI does with each kind of file. */
export function CategoryGuide() {
  return (
    <div className="cat-guide">
      {FILE_CATEGORIES.filter((c) => c !== 'other').map((c) => { const I = CATEGORY_ICON[c]; return <div key={c}><I aria-hidden="true" /><strong>{CATEGORY_USE[c].label}</strong><span>{CATEGORY_USE[c].use}</span></div>; })}
    </div>
  );
}

/** The chooser: a drop area with "Choose files", and one row per chosen file with its category and status. */
export function FilePicker({ value, onChange, maxFileMb, compact, status, locked }: {
  value: Picked[]; onChange: (p: Picked[]) => void; maxFileMb: number; compact?: boolean; status?: Record<string, FileState>; locked?: boolean;
}) {
  const filesRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [guide, setGuide] = useState(false);
  const add = (xs: { file: File; path: string }[]) => {
    // the same file chosen twice is added once; two different files with the same name both stay ("name (2).md")
    const seen = new Map(value.map((p) => [p.path, p.file] as const));
    const out = [...value];
    for (const p of xs.filter((x) => !skip(x.path))) {
      const same = seen.get(p.path);
      if (same && same.size === p.file.size && same.lastModified === p.file.lastModified) continue;
      let path = p.path;
      for (let k = 2; seen.has(path); k++) path = p.path.replace(/(\.[^./]+)?$/, (ext) => ` (${k})${ext}`);
      seen.set(path, p.file); out.push({ file: p.file, path, category: guessCategory(path), guessed: true });
    }
    onChange(out);
  };
  const drop = async (e: DragEvent) => { e.preventDefault(); setOver(false); if (!locked) add(await fromDrop(e.dataTransfer)); };
  const total = value.reduce((s, p) => s + p.file.size, 0);
  const tooBig = value.filter((p) => p.file.size > maxFileMb * 1e6);
  const noCurriculum = value.length > 0 && !value.some((p) => p.category === 'curriculum');
  const setCat = (p: Picked, c: FileCategory) => onChange(value.map((x) => (x === p ? { ...x, category: c, guessed: false } : x)));

  return (
    <div className="picker stack" style={{ gap: 10 }}>
      <div className="picker-drop" data-over={over || undefined} data-compact={compact || undefined}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <span className="picker-ic" aria-hidden="true"><UploadIcon /></span>
        <div className="grow">
          <strong>Choose your reference files</strong>
          <span>Pick several files at once (hold Ctrl or Shift), or drag them here. Word, PDF, Excel, CSV, Markdown, notebooks, HTML apps and pictures can be read. Up to {maxFileMb} MB per file.</span>
        </div>
        <div className="picker-btns">
          <button type="button" className="btn btn--primary" disabled={locked} onClick={() => filesRef.current?.click()}><FileIcon />Choose files</button>
        </div>
        <input ref={filesRef} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { add(fromInput(e.target.files)); e.target.value = ''; }} />
      </div>
      {value.length > 0 && (
        <div className="picker-list stack" style={{ gap: 8 }}>
          <div className="up-sum">
            <strong>{value.length} file{value.length > 1 ? 's' : ''}</strong><span className="muted">{fmtBytes(total)}</span>
            <span className="spacer" />
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => setGuide((g) => !g)} aria-expanded={guide}>{guide ? 'Hide' : 'What do the categories mean?'}</button>
            {!locked && <button type="button" className="btn btn--sm btn--ghost" onClick={() => onChange([])}>Clear all</button>}
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Check the category of each file: it tells the AI how to read and use it. Dashed boxes are suggestions from the file name.</p>
          {guide && <CategoryGuide />}
          <ul className="up-list" aria-label="Chosen files">
            {value.map((p) => {
              const st = status?.[p.path]; const s = st?.state ?? (status ? 'waiting' : undefined);
              const folder = p.path.includes('/') ? p.path.slice(0, p.path.lastIndexOf('/')) : '';
              const Ic = s === 'sent' ? CircleCheck : s === 'failed' ? CircleX : s === 'sending' ? Loader2 : CATEGORY_ICON[p.category];
              return (
                <li key={p.path} className="up-row" data-st={s}>
                  <Ic aria-hidden="true" className={s === 'sending' ? 'spin' : undefined} />
                  <span className="up-name">
                    <strong title={p.path}>{p.file.name}</strong>
                    <span>{fmtBytes(p.file.size)}{folder ? ` · ${folder}` : ''}{s === 'sent' ? ' · sent' : s === 'waiting' ? ' · waiting' : ''}{p.file.size > maxFileMb * 1e6 ? ' · too large, left out' : ''}</span>
                    {s === 'sending' && <span className="up-bar" aria-hidden="true"><span style={{ width: `${Math.round((st?.pct ?? 0) * 100)}%` }} /></span>}
                    {s === 'failed' && st?.error && <span className="up-err">{st.error}</span>}
                  </span>
                  <select className="up-cat" aria-label={`Category of ${p.file.name}`} value={p.category} data-guess={p.guessed || undefined} title={CATEGORY_USE[p.category].use} disabled={locked} onChange={(e) => setCat(p, e.target.value as FileCategory)}>
                    {FILE_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_USE[c].label}{p.guessed && c === p.category ? ' (suggested)' : ''}</option>)}
                  </select>
                  {!locked ? <button type="button" className="icon-btn icon-btn--sm" aria-label={`Remove ${p.file.name}`} onClick={() => onChange(value.filter((x) => x !== p))}><Trash2 /></button> : <span />}
                </li>
              );
            })}
          </ul>
          {noCurriculum && <p className="callout" data-tone="warning" style={{ margin: 0 }}><ScrollText aria-hidden="true" /><span>No file is marked as the <strong>curriculum document</strong>. The blueprint and the weekly plan are drafted mainly from it: choose that category for your module document, syllabus or RPS.</span></p>}
          {tooBig.length > 0 && <p className="field-error">Too large (over {maxFileMb} MB), will be left out: {tooBig.map((p) => p.file.name).join(', ')}</p>}
        </div>
      )}
    </div>
  );
}

export interface UploadProgress { files: number; totalFiles: number; bytes: number; totalBytes: number; perFile: Record<string, FileState> }
export interface UploadSession { id: string; sent: string[] }
export class UploadIncomplete extends Error { session: UploadSession; failed: { path: string; error: string }[]; constructor(session: UploadSession, failed: { path: string; error: string }[]) { super(`${failed.length} file${failed.length > 1 ? 's' : ''} could not be sent: ${failed.map((f) => f.path.split('/').pop()).join(', ')}.`); this.session = session; this.failed = failed; } }

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Send the chosen files to the server. Each file is tried up to 3 times when the server does not answer
 * (it may be restarting); a file the server refuses (too large, wrong name) is reported at once.
 * Resolves with the upload session to hand to the course; throws UploadIncomplete (with the session, so the failed
 * files can be sent again into the same upload) when some files did not arrive.
 */
export async function uploadAll(picked: Picked[], maxFileMb: number, onProgress: (p: UploadProgress) => void, prev?: UploadSession): Promise<UploadSession> {
  const list = picked.filter((p) => p.file.size <= maxFileMb * 1e6);
  if (!list.length) throw new Error('Choose at least one file.');
  const id = prev?.id ?? (await api<{ id: string }>('POST', '/uploads')).id;
  const sentBefore = new Set(prev?.sent ?? []);
  const totalBytes = list.reduce((s, p) => s + p.file.size, 0);
  const perFile: Record<string, FileState> = Object.fromEntries(list.map((p) => [p.path, sentBefore.has(p.path) ? { state: 'sent', pct: 1 } : { state: 'waiting', pct: 0 }]));
  const report = () => onProgress({
    files: Object.values(perFile).filter((f) => f.state === 'sent').length, totalFiles: list.length,
    bytes: list.reduce((s, p) => s + p.file.size * (perFile[p.path].state === 'sent' ? 1 : perFile[p.path].pct), 0), totalBytes, perFile: { ...perFile },
  });
  report();
  const once = (p: Picked) => new Promise<void>((ok, fail) => {
    const x = new XMLHttpRequest();
    x.open('PUT', `/api/uploads/${id}/file?path=${encodeURIComponent(p.path)}`);
    x.upload.onprogress = (e) => { perFile[p.path] = { state: 'sending', pct: e.total ? e.loaded / e.total : 0 }; report(); };
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) { ok(); return; }
      let msg = ''; try { msg = JSON.parse(x.responseText).error ?? ''; } catch { /* the host answered, not the app */ }
      // an answer from the app itself (too large, bad name, expired upload) will not change by trying again
      if (msg && ![502, 503, 504].includes(x.status)) fail(new ApiError(msg, x.status));
      else fail(new ApiError(`The server did not answer (${x.status || 'no connection'}). It may be restarting.`, x.status, true));
    };
    x.onerror = () => fail(new ApiError('The connection broke while sending.', 0, true));
    x.send(p.file);
  });
  const one = async (p: Picked) => {
    if (perFile[p.path].state === 'sent') return;
    for (let attempt = 1; ; attempt++) {
      try { perFile[p.path] = { state: 'sending', pct: 0 }; report(); await once(p); perFile[p.path] = { state: 'sent', pct: 1 }; report(); return; }
      catch (e) {
        const away = e instanceof ApiError && e.away;
        if (away && attempt < 3) { perFile[p.path] = { state: 'sending', pct: 0, error: `Trying again (${attempt + 1} of 3)…` }; report(); await pause(attempt * 4000); continue; }
        perFile[p.path] = { state: 'failed', pct: 0, error: `${(e as Error).message}${away ? ' Tried 3 times.' : ''}` }; report(); return;
      }
    }
  };
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, list.length) }, async () => { while (next < list.length) await one(list[next++]); }));
  const session = { id, sent: list.filter((p) => perFile[p.path].state === 'sent').map((p) => p.path) };
  const failed = list.filter((p) => perFile[p.path].state === 'failed').map((p) => ({ path: p.path, error: perFile[p.path].error ?? '' }));
  if (failed.length) throw new UploadIncomplete(session, failed);
  return session;
}

export function UploadBar({ p }: { p: UploadProgress }) {
  const pct = p.totalBytes ? Math.round((p.bytes / p.totalBytes) * 100) : 0;
  return (
    <div className="upbar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Sending your files">
      <div className="row" style={{ justifyContent: 'space-between' }}><strong>Sending your files… {pct}%</strong><span className="muted tabular">{p.files} of {p.totalFiles} files · {fmtBytes(p.bytes)} of {fmtBytes(p.totalBytes)}</span></div>
      <div className="meter"><span style={{ width: `${pct}%`, transition: 'width .3s' }} /></div>
    </div>
  );
}

/** After sending: what arrived (and what did not), in one calm box. */
export function UploadOutcome({ sent, failed, onRetry, onSkip }: { sent: number; failed: { path: string; error: string }[]; onRetry?: () => void; onSkip?: () => void }) {
  if (!failed.length) return <div className="up-done" role="status"><CircleCheck aria-hidden="true" /><span><strong>All {sent} file{sent === 1 ? '' : 's'} arrived.</strong> The assistant reads them next.</span></div>;
  return (
    <div className="callout" data-tone="warning" role="alert" style={{ margin: 0, display: 'grid', gap: 8 }}>
      <span><strong>{sent} file{sent === 1 ? '' : 's'} arrived, {failed.length} did not.</strong> {failed.map((f) => `“${f.path.split('/').pop()}”: ${f.error}`).join(' ')}</span>
      <span className="row" style={{ gap: 8 }}>{onRetry && <button type="button" className="btn btn--sm btn--primary" onClick={onRetry}><RotateCcw />Send the {failed.length} file{failed.length === 1 ? '' : 's'} again</button>}{onSkip && sent > 0 && <button type="button" className="btn btn--sm" onClick={onSkip}>Continue without {failed.length === 1 ? 'it' : 'them'}</button>}</span>
    </div>
  );
}
