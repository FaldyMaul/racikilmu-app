/**
 * A copy of every course this browser has opened, kept in the browser (IndexedDB).
 * If the server loses a course (a host that wipes its disk on restart), the course can be put back from
 * this copy: all texts, plans and settings return; files only the server had are marked as missing there.
 */
import type { CourseDoc } from '../../shared/course.ts';

const DB = 'racikilmu-backup'; const STORE = 'courses';
let dbp: Promise<IDBDatabase> | null = null;
const db = () => (dbp ??= new Promise((ok, fail) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
}));
const tx = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
  const d = await db();
  return new Promise<T>((ok, fail) => { const r = fn(d.transaction(STORE, mode).objectStore(STORE)); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
};

export interface Backup { id: string; title: string; savedAt: string; updatedAt: string; doc: CourseDoc }

const lastSaved = new Map<string, string>();
/** Keep the newest copy of a course (skipped when nothing changed since the last copy). */
export async function keep(doc: CourseDoc) {
  if (!doc?.id || lastSaved.get(doc.id) === doc.updatedAt) return;
  lastSaved.set(doc.id, doc.updatedAt);
  try { await tx('readwrite', (s) => s.put({ id: doc.id, title: doc.title, savedAt: new Date().toISOString(), updatedAt: doc.updatedAt, doc } satisfies Backup)); } catch { /* private mode or full: not critical */ }
}
export const getBackup = async (id: string) => { try { return (await tx<Backup | undefined>('readonly', (s) => s.get(id))) ?? null; } catch { return null; } };
export const listBackups = async () => { try { return (await tx<Backup[]>('readonly', (s) => s.getAll())).map(({ doc, ...b }) => ({ ...b, weeks: doc.weeksCount })); } catch { return []; } };
export const dropBackup = async (id: string) => { lastSaved.delete(id); try { await tx('readwrite', (s) => s.delete(id)); } catch { /* gone */ } };
