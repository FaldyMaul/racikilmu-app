/**
 * Uploaded reference files (for the website: the server cannot read the lecturer's own disk).
 * The browser sends each file of a chosen folder with its relative path; the folder structure is kept,
 * because file roles are partly read from folder names ("Referensi", "Interaktif", "05 - Framework Fidelity Pack").
 * An upload is a staging folder; creating a course (or adding files to one) moves it into the course's
 * own `references` folder, which then works like any other reference folder.
 */
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import type { IncomingMessage } from 'node:http';
import { courseDir } from './store.ts';
import { DATA_DIR, ENV, uid } from './util.ts';

export const UPLOAD_DIR = join(DATA_DIR, 'uploads');
export const MAX_FILE_MB = Number(ENV.RACIKILMU_MAX_FILE_MB ?? 300);
export const MAX_UPLOAD_MB = Number(ENV.RACIKILMU_MAX_UPLOAD_MB ?? 3000);
/** Reading folders by their path on the server only makes sense when the app runs on the lecturer's own computer. */
export const LOCAL_FOLDERS = ENV.RACIKILMU_LOCAL_FOLDERS ? ENV.RACIKILMU_LOCAL_FOLDERS === '1' : ENV.NODE_ENV !== 'production';

mkdirSync(UPLOAD_DIR, { recursive: true });
// staging folders older than a day were abandoned
for (const d of readdirSync(UPLOAD_DIR)) { const p = join(UPLOAD_DIR, d); try { if (Date.now() - statSync(p).mtimeMs > 86_400_000) rmSync(p, { recursive: true, force: true }); } catch { /* ignore */ } }

export class UploadError extends Error {}

export const referencesDir = (courseId: string) => join(courseDir(courseId), 'references');

export function newUpload() {
  const id = uid(12).toLowerCase();
  mkdirSync(join(UPLOAD_DIR, id), { recursive: true });
  return id;
}

export function uploadDir(id: string) {
  if (!/^[a-z0-9]{6,32}$/i.test(id)) throw new UploadError('Unknown upload.');
  const d = join(UPLOAD_DIR, id);
  if (!existsSync(d)) throw new UploadError('This upload has expired. Choose the files again.');
  return d;
}

/** "Modul 06/Referensi/../x.pdf" -> "Modul 06/Referensi/x.pdf"; never leaves the target folder. */
export function safeRel(rel: string) {
  const parts = String(rel).replace(/\\/g, '/').split('/')
    .map((p) => p.replace(/[\u0000-\u001f<>:"|?*]/g, '').trim())
    .filter((p) => p && p !== '.' && p !== '..' && !p.startsWith('.'));
  if (!parts.length) throw new UploadError('The file has no name.');
  return parts.join(sep);
}

function usedBytes(dir: string): number {
  let n = 0;
  for (const name of readdirSync(dir)) { const p = join(dir, name); const s = statSync(p); n += s.isDirectory() ? usedBytes(p) : s.size; }
  return n;
}

/** Stream one file of the upload to disk, with size limits. */
export async function receiveFile(id: string, rel: string, req: IncomingMessage) {
  const base = uploadDir(id);
  const target = resolve(base, safeRel(rel));
  if (!target.startsWith(resolve(base) + sep)) throw new UploadError('That file path is not allowed.');
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > MAX_FILE_MB * 1e6) throw new UploadError(`“${rel.split(/[\\/]/).pop()}” is larger than ${MAX_FILE_MB} MB.`);
  if (usedBytes(base) + declared > MAX_UPLOAD_MB * 1e6) throw new UploadError(`All files together may be at most ${MAX_UPLOAD_MB / 1000} GB.`);
  mkdirSync(dirname(target), { recursive: true });
  const part = `${target}.${uid(4)}.part`; // unique, so two uploads of the same name never share a half-written file
  let bytes = 0;
  await new Promise<void>((ok, fail) => {
    const out = createWriteStream(part);
    req.on('data', (c: Buffer) => {
      bytes += c.length;
      if (bytes > MAX_FILE_MB * 1e6) { req.destroy(); out.destroy(); fail(new UploadError(`A file is larger than ${MAX_FILE_MB} MB.`)); }
    });
    req.on('error', fail); out.on('error', fail); out.on('finish', ok);
    req.pipe(out);
  }).catch((e) => { rmSync(part, { force: true }); throw e; });
  renameSync(part, target);
  return { bytes };
}

/** Move every file of an upload into `dest` (keeping sub-folders; a file with the same path is replaced). */
export function adoptUpload(id: string, dest: string) {
  const base = uploadDir(id);
  let files = 0;
  const walk = (from: string, to: string) => {
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from)) {
      const a = join(from, name); const b = join(to, name);
      if (statSync(a).isDirectory()) walk(a, b);
      else if (!name.endsWith('.part')) { rmSync(b, { force: true }); renameSync(a, b); files += 1; }
    }
  };
  walk(base, dest);
  rmSync(base, { recursive: true, force: true });
  if (!files) throw new UploadError('No files arrived. Choose the files again.');
  return files;
}

/** Remove one uploaded reference file (only inside the course's own references folder). */
export function removeReference(courseId: string, rel: string) {
  const base = resolve(referencesDir(courseId));
  const target = resolve(base, safeRel(rel));
  if (!target.startsWith(base + sep) || !existsSync(target)) throw new UploadError('That file is not in your uploaded files.');
  rmSync(target, { force: true });
}
