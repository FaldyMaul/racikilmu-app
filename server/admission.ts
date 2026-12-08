/**
 * Step 1: list every file under the course folders, read its text, and record
 * web links as "file needed". Links are never fetched.
 */
import { sameFileWarnings } from '../shared/qc.ts';
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { extname, join, relative, basename } from 'node:path';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { extractText, getDocumentProxy } from 'unpdf';
import type { CourseDoc, FileCategory, GapDoc, SourceDoc, SourceRole } from '../shared/course.ts';
import { courseDir } from './store.ts';
import { sha256, uid, words } from './util.ts';

const SKIP_DIRS = new Set(['node_modules', '.git', '__pycache__']);
const TEXT_EXT = new Set(['.md', '.txt', '.csv', '.json']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.svg', '.webp']);
const APP_EXT = new Set(['.html', '.htm', '.ipynb']);
/** Folders starting with "_" are internal (old versions in "_arsip", developer files in "_referensi-bersama", "_to_delete"):
 * never read as course inputs, as framework packs already did. They are listed so the lecturer can see what was left out (8 December 2026). */
export const internalFolder = (name: string) => name.startsWith('_') && name !== '__pycache__';

function walk(dir: string, out: string[] = [], empty: string[] = [], skipped: string[] = []): string[] {
  const names = readdirSync(dir).filter((n) => !n.startsWith('~$') && !n.startsWith('.'));
  if (!names.length) empty.push(dir);
  for (const name of names) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { if (internalFolder(name)) skipped.push(p); else if (!SKIP_DIRS.has(name)) walk(p, out, empty, skipped); }
    else out.push(p);
  }
  return out;
}

/** Where the lecturer's category for a file is kept: its path inside the uploads, or its full path for a folder on this
 * computer. Before 8 December 2026 only uploaded files kept it, so reading a local folder again undid the lecturer's choice. */
export const hintKey = (doc: Pick<CourseDoc, 'uploadRoot'>, root: string, rel: string) =>
  (root === doc.uploadRoot ? rel : join(root, rel)).replace(/\\/g, '/');

/** Files whose own name says nothing (README, about, …): show them with their folder name. */
const GENERIC = /^(readme|about|petunjuk|index|notes?|catatan|sumber.*|style ?guide.*|notebook style guide.*)$/i;
const ANSWER_KEY = /\b(kunci|jawaban|answers?|answer key|solutions?|solusi|pembahasan)\b/i;
const folderLabel = (rel: string) => { const parts = rel.split(/[\\/]/); return parts.length > 1 ? parts[parts.length - 2].replace(/^\d+\s*-\s*/, '') : ''; };

function roleFor(rel: string, ext: string): SourceRole {
  const r = rel.toLowerCase();
  const inApp = r.includes('interaktif') || r.includes('interactive');
  // an app's about/README are notes; its index.html is the app itself (before 8 December 2026 "index" made it notes too)
  if (inApp && GENERIC.test(basename(rel, extname(rel))) && !APP_EXT.has(ext)) return 'notes';
  if (inApp || APP_EXT.has(ext)) return 'app';
  if (r.includes('dataset') || ext === '.csv' || ext === '.xlsx') return r.includes('interaktif') ? 'app' : 'dataset';
  if (IMAGE_EXT.has(ext)) return 'figure';
  if (r.includes('referensi') || r.includes('reference')) return r.includes('article') || r.includes('paper') ? 'article' : 'book';
  if (r.includes('ikhtisar') || r.includes('overview') || basename(r).startsWith('readme') || basename(r) === 'about.md') return 'notes';
  if (ext === '.docx' || ext === '.pdf') return 'curriculum';
  return 'other';
}

async function readText(file: string, ext: string): Promise<{ text: string; pages?: number }> {
  if (TEXT_EXT.has(ext)) return { text: readFileSync(file, 'utf8') };
  if (ext === '.docx') return { text: (await mammoth.extractRawText({ path: file })).value };
  if (ext === '.ipynb') {
    const nb = JSON.parse(readFileSync(file, 'utf8'));
    return { text: (nb.cells ?? []).map((c: any) => `${c.cell_type === 'code' ? '[code]\n' : ''}${[].concat(c.source ?? []).join('')}`).join('\n\n') };
  }
  if (ext === '.xlsx') {
    const wb = XLSX.read(readFileSync(file));
    return { text: wb.SheetNames.map((n) => `## Sheet: ${n}\n${XLSX.utils.sheet_to_csv(wb.Sheets[n]).split('\n').slice(0, 60).join('\n')}`).join('\n\n') };
  }
  if (ext === '.pdf') {
    const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    return { text: (text as string[]).map((t, i) => `[page ${i + 1}]\n${t}`).join('\n\n'), pages: totalPages };
  }
  if (ext === '.html' || ext === '.htm') return { text: readFileSync(file, 'utf8').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') };
  return { text: '' };
}

/** Markdown tables or lines like "| Title | Buku | … | https://… |" become link-only sources. */
function linksIn(text: string, folderRole: SourceRole): { title: string; url: string; role: SourceRole }[] {
  const out: { title: string; url: string; role: SourceRole }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const url = line.match(/https?:\/\/[^\s|)>\]]+/)?.[0];
    if (!url || /drive\.google\.com\/drive\/folders/.test(url)) continue;
    const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
    const title = (cells.length > 1 ? cells[0] : line.replace(url, '').replace(/[[\]()#*-]/g, ' ')).trim().slice(0, 140);
    const kind = (cells[1] ?? '').toLowerCase();
    out.push({ title: title || url, url, role: folderRole === 'dataset' ? 'dataset' : kind.includes('paper') || kind.includes('artikel') || kind.includes('article') ? 'article' : 'book' });
  }
  return out;
}

export const sourceTextPath = (doc: CourseDoc, id: string) => join(courseDir(doc.id), 'sources', `${id}.txt`);
export function sourceText(doc: CourseDoc, id: string): string {
  const p = sourceTextPath(doc, id);
  return existsSync(p) ? readFileSync(p, 'utf8') : '';
}

export async function scanSources(doc: CourseDoc, onFile?: (name: string) => void) {
  mkdirSync(join(courseDir(doc.id), 'sources'), { recursive: true });
  const sources: SourceDoc[] = [];
  const gaps: GapDoc[] = [];
  for (const root of doc.roots) {
    if (!existsSync(root)) { gaps.push({ id: uid(4), severity: 'must', title: 'A folder cannot be found', detail: root, status: 'open' }); continue; }
    const empty: string[] = []; const skipped: string[] = [];
    const files = walk(root, [], empty, skipped);
    for (const dir of empty) gaps.push({ id: uid(4), severity: 'check', title: `Empty folder: ${basename(dir)}`, detail: `“${relative(root, dir)}” has no files. If something should be there (for example an interactive app), add it and scan again.`, status: 'open' });
    for (const dir of skipped) gaps.push({ id: uid(4), severity: 'check', title: `Folder left out: ${basename(dir)}`, detail: `“${relative(root, dir)}” starts with “_”, so it is treated as internal (old versions, developer files) and not read. Rename it without the “_” if the assistant should use its files.`, status: 'open' });
    for (const file of files) {
      const rel = relative(root, file);
      const ext = extname(file).toLowerCase();
      onFile?.(basename(file));
      const buf = readFileSync(file);
      const base = basename(file, ext);
      const title = GENERIC.test(base) && folderLabel(rel) ? `${folderLabel(rel)}: ${base}` : base;
      // the lecturer's own category wins over the guess from the folder and file name
      const hint = doc.roleHints?.[hintKey(doc, root, rel)];
      const s: SourceDoc = { id: `S${String(sources.length + 1).padStart(2, '0')}`, title, role: hint ? (hint === 'answer_key' ? 'notes' : hint) : roleFor(rel, ext), kind: 'file', status: 'ready', relPath: rel, root, ext, bytes: buf.length, sha256: sha256(buf) };
      if (hint === 'answer_key' || (!hint && ANSWER_KEY.test(base))) s.lecturerOnly = true;
      if (hint) s.roleSet = true;
      if (IMAGE_EXT.has(ext)) { sources.push(s); continue; }
      let text = '';
      try { const r = await readText(file, ext); text = r.text; s.pages = r.pages; }
      catch (e) { s.status = 'unsupported'; gaps.push({ id: uid(4), severity: 'minor', title: `Could not read “${basename(file)}”`, detail: (e as Error).message.slice(0, 160), status: 'open' }); }
      if (s.status === 'ready' && !text.trim()) {
        s.status = ['.rar', '.zip', '.7z'].includes(ext) ? 'unsupported' : 'empty';
        if (s.status === 'unsupported') gaps.push({ id: uid(4), severity: 'minor', title: `“${basename(file)}” is a compressed file`, detail: 'Compressed files are not opened. Unpack it into the folder if the assistant should use its contents.', status: 'open' });
      }
      s.words = words(text);
      s.excerpt = text.replace(/\s+/g, ' ').trim().slice(0, 280);
      if (text) writeFileSync(sourceTextPath(doc, s.id), text);
      const links = ext === '.md' ? linksIn(text, s.role) : [];
      // A file that is mostly a list of web links is an index, not a book: it is never quoted or cited.
      if (links.length >= 3 && (s.words ?? 0) / links.length < 60 && !hint) s.role = 'index';
      if (s.lecturerOnly) gaps.push({ id: uid(4), severity: 'check', title: `Lecturer only: ${s.title}`, detail: 'This looks like an answer key or solution. It is never quoted to students and stays out of the student package.', status: 'open' });
      sources.push(s);
      for (const l of links) {
        const id = `L${String(sources.filter((x) => x.kind === 'link').length + 1).padStart(2, '0')}`;
        sources.push({ id, title: l.title, role: l.role, kind: 'link', status: 'link_only', url: l.url, relPath: rel });
        gaps.push({ id: uid(4), severity: 'important', title: `File needed: ${l.title}`, detail: `Listed in “${basename(file)}” only as a web link. Save the file into the references folder and scan again if the assistant should quote it.`, status: 'open' });
      }
    }
  }
  // files with the same bytes, above all an answer key that equals its practice file (brief 08, Module 6 lesson)
  for (const w of sameFileWarnings(sources.filter((x) => x.kind === 'file'))) gaps.push({ id: uid(4), severity: w.keyAndPractice ? 'important' : 'check', title: w.title, detail: w.detail, status: 'open' });
  // web pages the lecturer ticked live in the course folder, not under the roots: keep them (same ids, same text)
  sources.push(...(doc.sources ?? []).filter((x) => x.web));
  doc.sources = sources;
  doc.gaps = gaps;
  roleGaps(doc);
}

const NO_CURRICULUM = 'No curriculum document found';
const NO_BOOKS = 'No book or article files';
/** The two issues that depend on the categories; recomputed when the lecturer changes a category. */
export function roleGaps(doc: CourseDoc) {
  doc.gaps = doc.gaps.filter((g) => g.title !== NO_CURRICULUM && g.title !== NO_BOOKS);
  if (!doc.sources.some((s) => s.role === 'curriculum' && s.status === 'ready')) {
    doc.gaps.unshift({ id: uid(4), severity: 'must', title: NO_CURRICULUM, detail: 'Mark the module document, syllabus or RPS as “Curriculum document” (click the file), or add it. The course design is drafted mainly from it.', status: 'open' });
  }
  if (!doc.sources.some((s) => (s.role === 'book' || s.role === 'article') && s.status === 'ready')) {
    doc.gaps.push({ id: uid(4), severity: 'important', title: NO_BOOKS, detail: 'Only the curriculum document can be quoted. Readings will rely on it. Mark books and articles as such, or add them.', status: 'open' });
  }
}

/** The lecturer sets a file's category: it is used from now on and kept when the files are read again. */
export function setCategory(doc: CourseDoc, id: string, cat: FileCategory) {
  const s = doc.sources.find((x) => x.id === id && x.kind === 'file'); if (!s) throw new Error('Unknown file.');
  s.role = cat === 'answer_key' ? 'notes' : cat; s.lecturerOnly = cat === 'answer_key' || undefined; s.roleSet = true;
  if (s.relPath && s.root) doc.roleHints = { ...(doc.roleHints ?? {}), [hintKey(doc, s.root, s.relPath)]: cat };
  doc.gaps = doc.gaps.filter((g) => !(g.title.startsWith('Lecturer only:') && g.title.endsWith(s.title)));
  if (s.lecturerOnly) doc.gaps.push({ id: uid(4), severity: 'check', title: `Lecturer only: ${s.title}`, detail: 'Marked as an answer key. It is never quoted to students and stays out of the student package.', status: 'open' });
  roleGaps(doc);
  return s;
}
