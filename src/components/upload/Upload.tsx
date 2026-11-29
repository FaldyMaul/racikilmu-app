/**
 * Choosing reference files in the browser (the website cannot read a path on the lecturer's computer).
 * A whole folder can be chosen or dropped; its sub-folders are kept, because folder names help the
 * assistant tell books, apps and datasets apart. Files are sent one by one with their relative path.
 */
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { File as FileIcon, FolderOpen, FolderUp, Trash2, Upload as UploadIcon } from 'lucide-react';
import { api } from '../../store/app';

export interface Picked { file: File; path: string }
export interface UploadConfig { localFolders: boolean; maxFileMb: number; maxUploadMb: number; durable?: boolean; bucket?: boolean }

const SKIP_DIRS = new Set(['node_modules', '.git', '__pycache__', '_to_delete']);
const skip = (path: string) => path.split('/').some((p, i, a) => p.startsWith('.') || p.startsWith('~$') || (i < a.length - 1 && SKIP_DIRS.has(p)));
export const fmtBytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

let config: Promise<UploadConfig> | null = null;
export const uploadConfig = () => (config ??= api<UploadConfig>('GET', '/config').catch(() => ({ localFolders: false, maxFileMb: 300, maxUploadMb: 3000, durable: true })));
export function useUploadConfig() {
  const [c, setC] = useState<UploadConfig | null>(null);
  useEffect(() => { uploadConfig().then(setC); }, []);
  return c;
}

/** Files of a drop, walking dropped folders. */
async function fromDrop(dt: DataTransfer): Promise<Picked[]> {
  const out: Picked[] = [];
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
const fromInput = (files: FileList | null): Picked[] => [...(files ?? [])].map((f) => ({ file: f, path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name }));

/** The chooser: a drop area with "Choose a folder" and "Choose files", and the list of what was chosen. */
export function FilePicker({ value, onChange, maxFileMb, compact }: { value: Picked[]; onChange: (p: Picked[]) => void; maxFileMb: number; compact?: boolean }) {
  const folderRef = useRef<HTMLInputElement>(null); const filesRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  useEffect(() => { folderRef.current?.setAttribute('webkitdirectory', ''); folderRef.current?.setAttribute('directory', ''); }, []);
  const add = (xs: Picked[]) => {
    // the same file chosen twice is added once; two different files with the same name both stay ("name (2).md")
    const seen = new Map(value.map((p) => [p.path, p.file] as const));
    const out = [...value];
    for (const p of xs.filter((x) => !skip(x.path))) {
      const same = seen.get(p.path);
      if (same && same.size === p.file.size && same.lastModified === p.file.lastModified) continue;
      let path = p.path;
      for (let k = 2; seen.has(path); k++) path = p.path.replace(/(\.[^./]+)?$/, (ext) => ` (${k})${ext}`);
      seen.set(path, p.file); out.push({ ...p, path });
    }
    onChange(out);
  };
  const drop = async (e: DragEvent) => { e.preventDefault(); setOver(false); add(await fromDrop(e.dataTransfer)); };
  const total = value.reduce((s, p) => s + p.file.size, 0);
  const tooBig = value.filter((p) => p.file.size > maxFileMb * 1e6);
  // grouped by first folder, so a dropped course folder reads as one line with its count
  const groups = [...value.reduce((m, p) => { const top = p.path.includes('/') ? p.path.split('/')[0] : ''; const g = m.get(top) ?? []; g.push(p); m.set(top, g); return m; }, new Map<string, Picked[]>())];

  return (
    <div className="picker">
      <div className="picker-drop" data-over={over || undefined} data-compact={compact || undefined}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <span className="picker-ic" aria-hidden="true"><UploadIcon /></span>
        <div className="grow">
          <strong>Drag your course folder here</strong>
          <span>Or choose it. Sub-folders are kept. Word, PDF, Excel, CSV, Markdown, notebooks, HTML apps and pictures can be read.</span>
        </div>
        <div className="picker-btns">
          <button type="button" className="btn btn--primary" onClick={() => folderRef.current?.click()}><FolderUp />Choose a folder</button>
          <button type="button" className="btn" onClick={() => filesRef.current?.click()}><FileIcon />Choose files</button>
        </div>
        <input ref={folderRef} type="file" multiple hidden onChange={(e) => { add(fromInput(e.target.files)); e.target.value = ''; }} />
        <input ref={filesRef} type="file" multiple hidden onChange={(e) => { add(fromInput(e.target.files)); e.target.value = ''; }} />
      </div>
      {value.length > 0 && (
        <div className="picker-list">
          <div className="picker-sum"><strong>{value.length} file{value.length > 1 ? 's' : ''}</strong><span className="muted">{fmtBytes(total)}</span><span className="spacer" /><button type="button" className="btn btn--sm btn--ghost" onClick={() => onChange([])}>Clear all</button></div>
          <ul>
            {groups.map(([top, xs]) => (
              <li key={top || '(files)'}>
                {top ? <FolderOpen aria-hidden="true" /> : <FileIcon aria-hidden="true" />}
                <span className="grow clamp-1">{top || (xs.length === 1 ? xs[0].path : 'Single files')}</span>
                <span className="muted tabular">{xs.length} file{xs.length > 1 ? 's' : ''} · {fmtBytes(xs.reduce((s, p) => s + p.file.size, 0))}</span>
                <button type="button" className="icon-btn icon-btn--sm" aria-label={`Remove ${top || 'these files'}`} onClick={() => onChange(value.filter((p) => !xs.includes(p)))}><Trash2 /></button>
              </li>
            ))}
          </ul>
          {tooBig.length > 0 && <p className="field-error">Too large (over {maxFileMb} MB), will be left out: {tooBig.map((p) => p.file.name).join(', ')}</p>}
        </div>
      )}
    </div>
  );
}

export interface UploadProgress { files: number; totalFiles: number; bytes: number; totalBytes: number }

/** Send the chosen files to the server; resolves with the upload id to hand to the course. */
export async function uploadAll(picked: Picked[], maxFileMb: number, onProgress: (p: UploadProgress) => void): Promise<string> {
  const list = picked.filter((p) => p.file.size <= maxFileMb * 1e6);
  if (!list.length) throw new Error('Choose at least one file.');
  const { id } = await api<{ id: string }>('POST', '/uploads');
  const totalBytes = list.reduce((s, p) => s + p.file.size, 0);
  const sent = new Map<number, number>(); let files = 0;
  const report = () => onProgress({ files, totalFiles: list.length, bytes: [...sent.values()].reduce((a, b) => a + b, 0), totalBytes });
  const one = (p: Picked, k: number) => new Promise<void>((ok, fail) => {
    const x = new XMLHttpRequest();
    x.open('PUT', `/api/uploads/${id}/file?path=${encodeURIComponent(p.path)}`);
    x.upload.onprogress = (e) => { sent.set(k, e.loaded); report(); };
    x.onload = () => { if (x.status >= 200 && x.status < 300) { sent.set(k, p.file.size); files += 1; report(); ok(); } else { let m = `Could not send “${p.file.name}”.`; try { m = JSON.parse(x.responseText).error ?? m; } catch { /* keep */ } fail(new Error(m)); } };
    x.onerror = () => fail(new Error(`The connection broke while sending “${p.file.name}”. Try again.`));
    x.send(p.file);
  });
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, list.length) }, async () => { while (next < list.length) { const k = next++; await one(list[k], k); } }));
  return id;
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
