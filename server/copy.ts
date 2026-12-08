/**
 * A full copy of one course in one file (8 December 2026, for Module 12). A course built on the lecturer's own computer
 * can be shown on the hosted app (for a colleague to check), and sent again after more work there.
 *
 * The copy carries the course (course.json), the text read from every reference (sources/), web pages the lecturer
 * ticked (web/), the uploaded reference files if any (references/) and everything made (files/: pictures, slides, voice,
 * videos). It leaves out the download packages, temporary build folders and half-written files. Reference files read
 * from a folder on the lecturer's computer stay there: only their texts travel, so the course reads as it does at home.
 *
 * Both ends stream, so a copy with videos never has to fit in memory (the hosted app has little).
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { Unzip, UnzipInflate, Zip, ZipDeflate, ZipPassThrough, strFromU8, strToU8 } from 'fflate';
import type { CourseDoc } from '../shared/course.ts';
import { courseDir, filesDir, fileUrl } from './store.ts';
import { now } from './util.ts';

export const COPY_KIND = 'racikilmu-course-copy';
const DIRS = new Set(['sources', 'web', 'files', 'references']);
/** Already compressed: stored as they are (faster, and deflate would not make them smaller). */
const PACKED = /\.(mp4|webm|mp3|m4a|wav|png|jpe?g|webp|gif|zip|pdf|docx|xlsx|pptx)$/i;

/** Whether a path inside a course folder (with "/") goes into a copy, and may come out of one. */
export function travels(rel: string): boolean {
  const p = rel.split('/');
  if (p.some((x) => !x || x === '.' || x === '..' || x.startsWith('.') || /[\u0000-\u001f<>:"|?*\\]/.test(x))) return false;
  if (p.length === 1) return p[0] === 'course.json' || p[0] === 'copy.json';
  if (!DIRS.has(p[0])) return false;
  if (p[0] === 'files' && (p[1] === 'exports' || p[1] === 'copy')) return false;
  if (p.includes('build') || /\.(tmp|part)$/i.test(rel) || /\.part\.\w+$/i.test(rel)) return false;
  return true;
}

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) { const p = join(dir, name); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); }
  return out;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'course';

/** Write the copy to files/copy/<title>-copy-<date>.zip (the previous copy is replaced). */
export async function writeCopy(doc: CourseDoc): Promise<{ url: string; name: string; bytes: number; files: number }> {
  const base = courseDir(doc.id);
  const rels = walk(base).map((abs) => relative(base, abs).split(sep).join('/')).filter((rel) => travels(rel) && rel !== 'course.json' && rel !== 'copy.json');
  const outDir = join(filesDir(doc.id), 'copy');
  rmSync(outDir, { recursive: true, force: true }); mkdirSync(outDir, { recursive: true });
  const name = `${slug(doc.title)}-copy-${now().slice(0, 10)}.zip`;
  const target = join(outDir, name);
  const out = createWriteStream(target);
  const finished = new Promise<void>((ok, fail) => { out.on('finish', ok); out.on('error', fail); });
  const zip = new Zip((err, chunk, final) => { if (err) { out.destroy(err); return; } out.write(chunk); if (final) out.end(); });
  const entry = (rel: string) => { const f = PACKED.test(rel) ? new ZipPassThrough(rel) : new ZipDeflate(rel, { level: 6 }); zip.add(f); return f; };
  const add = (rel: string, data: Uint8Array) => entry(rel).push(data, true);
  // one file at a time, in pieces, waiting for the disk: a video never sits in memory whole
  const stream = (rel: string) => new Promise<void>((ok, fail) => {
    const f = entry(rel);
    const rs = createReadStream(join(base, ...rel.split('/')));
    rs.on('data', (c) => { f.push(c as Uint8Array); if (out.writableNeedDrain) { rs.pause(); out.once('drain', () => rs.resume()); } });
    rs.on('end', () => { f.push(new Uint8Array(0), true); ok(); });
    rs.on('error', fail);
  });
  add('copy.json', strToU8(JSON.stringify({ kind: COPY_KIND, version: 1, id: doc.id, title: doc.title, madeAt: now(), files: rels.length + 1 }, null, 1)));
  try { for (const rel of rels) await stream(rel); }
  catch (e) { out.destroy(); rmSync(outDir, { recursive: true, force: true }); throw e; }
  // the course itself as it is now (the file on disk may be a moment behind), last
  add('course.json', strToU8(JSON.stringify(doc, null, 1)));
  zip.end();
  await finished;
  return { url: `${fileUrl(doc.id, `copy/${name}`)}?t=${Date.now()}`, name, bytes: statSync(target).size, files: rels.length + 1 };
}

export class CopyError extends Error {}

/** The same checks as putting a course back from the browser's copy. */
function checkDoc(d: unknown): CourseDoc {
  const doc = d as CourseDoc;
  if (!doc || typeof doc.id !== 'string' || !/^[a-z0-9]{6,16}$/.test(doc.id) || typeof doc.title !== 'string' || !Array.isArray(doc.sources) || !Array.isArray(doc.videos) || !Array.isArray(doc.jobs)) {
    throw new CopyError('This file is not a RacikIlmu course copy.');
  }
  return doc;
}

/**
 * Unpack a copy into `into` (a new, empty folder) and return its course. Only the paths a copy carries are written,
 * never outside `into`; at most `maxBytes` in all.
 */
export async function unpackCopy(zipFile: string, into: string, maxBytes: number): Promise<{ doc: CourseDoc; files: number; madeAt?: string }> {
  mkdirSync(into, { recursive: true });
  const root = resolve(into) + sep;
  let files = 0; let total = 0; let manifest: { kind?: string; madeAt?: string } | null = null;
  await new Promise<void>((ok, fail) => {
    let pending = 0; let ended = false; let failed = false;
    const stop = (e: Error) => { if (!failed) { failed = true; fail(e); } };
    const settle = () => { if (ended && pending === 0 && !failed) ok(); };
    const uz = new Unzip((f) => {
      if (failed || f.name.endsWith('/') || !travels(f.name)) return; // not started: its data is skipped
      const target = resolve(into, ...f.name.split('/'));
      if (!target.startsWith(root)) { stop(new CopyError('This copy holds a file path that is not allowed.')); return; }
      mkdirSync(dirname(target), { recursive: true });
      const out = createWriteStream(target); pending++;
      const parts: Uint8Array[] = []; const small = f.name === 'copy.json';
      f.ondata = (err, chunk, final) => {
        if (failed) return;
        if (err) { stop(new CopyError(`This copy is damaged (${err.message}).`)); return; }
        total += chunk.length;
        if (total > maxBytes) { stop(new CopyError(`This copy is larger than ${Math.round(maxBytes / 1e6)} MB when unpacked.`)); return; }
        if (small) parts.push(chunk);
        out.write(chunk);
        if (final) out.end(() => {
          if (small) { try { manifest = JSON.parse(strFromU8(Buffer.concat(parts))); } catch { /* checked below */ } }
          files++; pending--; settle();
        });
      };
      f.start();
    });
    uz.register(UnzipInflate);
    const rs = createReadStream(zipFile);
    rs.on('data', (c) => { if (failed) return; try { uz.push(c as Uint8Array); } catch (e) { stop(new CopyError(`This copy is damaged (${(e as Error).message}).`)); } });
    rs.on('end', () => { if (failed) return; try { uz.push(new Uint8Array(0), true); } catch (e) { stop(new CopyError(`This copy is damaged (${(e as Error).message}).`)); return; } ended = true; settle(); });
    rs.on('error', (e) => stop(e));
  });
  const m = manifest as { kind?: string; madeAt?: string } | null;
  if (!m || m.kind !== COPY_KIND) throw new CopyError('This file is not a RacikIlmu course copy (it has no copy.json). Make the copy with "Download a full copy".');
  const file = join(into, 'course.json');
  if (!existsSync(file)) throw new CopyError('This copy has no course in it.');
  let doc: CourseDoc;
  try { doc = checkDoc(JSON.parse(readFileSync(file, 'utf8'))); } catch (e) { throw e instanceof CopyError ? e : new CopyError('The course in this copy cannot be read.'); }
  return { doc, files, madeAt: m.madeAt };
}

/**
 * Make an unpacked copy ready to live on this server: work that was running is marked as stopped, the download packages
 * are made again here, and uploaded reference files point to this server's folder. Folders on the other computer stay in
 * `roots` (they say where the files are), and reading them again is refused while they are missing (see missingRoots).
 */
export function settleCopy(doc: CourseDoc, madeAt: string | undefined) {
  for (const j of doc.jobs) if (j.state === 'running') { j.state = 'failed'; j.error = 'This was still running when the copy was made. Start it again.'; }
  doc.exports = undefined;
  if (doc.uploadRoot) {
    const here = join(courseDir(doc.id), 'references');
    doc.roots = doc.roots.map((r) => (r === doc.uploadRoot ? here : r));
    doc.uploadRoot = here;
  }
  doc.copiedFrom = { madeAt: madeAt ?? '', at: now() };
}

/** Put the unpacked course in place of `courseDir(id)` (replacing an older copy of it). */
export function placeCopy(unpacked: string, id: string) {
  const dir = courseDir(id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dirname(dir), { recursive: true });
  renameSync(unpacked, dir);
}

/** Folders the course reads that are not on this computer (a course copied from another one). */
export const missingRoots = (doc: Pick<CourseDoc, 'roots' | 'uploadRoot'>) => doc.roots.filter((r) => r !== doc.uploadRoot && !existsSync(r));
