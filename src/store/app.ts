/**
 * Client state: a cache of course documents from the local server, toasts,
 * and what the assistant is looking at. The server is the source of truth.
 */
import { create } from 'zustand';
import type { CourseDoc, CourseSummary } from '../../shared/course.ts';
import { keep } from './backup';

/** `away`: the server did not answer (restarting, waking up, or the connection dropped): worth trying again shortly. */
export class ApiError extends Error { status: number; away: boolean; constructor(msg: string, status = 0, away = false) { super(msg); this.status = status; this.away = away; } }

const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
export const AWAY_TEXT = local
  ? 'The RacikIlmu server is not answering. If it is not running, start it with “npm run dev”.'
  : 'The server is restarting or waking up. This page reconnects by itself, usually within a minute. Nothing you saved is lost.';

export async function api<T = CourseDoc>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(AWAY_TEXT, 0, true);
  }
  const j = await r.json().catch(() => null);
  // the host answers for the app while it restarts (502/503/504, an HTML page): not an error of the request itself
  if (!r.ok && (!j || [502, 503, 504].includes(r.status))) throw new ApiError(AWAY_TEXT, r.status, true);
  if (!r.ok) throw new ApiError(j?.error ?? `Something went wrong (${r.status}).`, r.status);
  return (j ?? {}) as T;
}

export interface Toast { id: string; text: string; tone?: 'success' | 'error' | 'info' }

interface AppState {
  docs: Record<string, CourseDoc>;
  /** Courses the server no longer has (it answered 404): the shell offers to put them back from this browser. */
  lost: Record<string, string>;
  courses: CourseSummary[] | null;
  /** The server stopped answering (restart, waking up): one calm bar instead of an error every few seconds. */
  away: boolean;
  toasts: Toast[];
  assistantOpen: boolean;
  scope: string;
  scopeLabel: string;
  /** Kinds of work whose progress the current page already shows (the floating tray leaves them out). */
  onPage: string[];
  showOnPage: (kind: string, on: boolean) => void;
  /** What the current page is about (the scope to go back to). */
  home: { scope: string; label: string };
  loadCourses: () => Promise<void>;
  load: (id: string) => Promise<CourseDoc | null>;
  /** Call the server; on success the returned course replaces the cached one. Errors become a toast. */
  act: (id: string, method: string, path: string, body?: unknown, done?: string) => Promise<CourseDoc | null>;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismiss: (id: string) => void;
  setScope: (scope: string, label: string, page?: boolean) => void;
  setAssistantOpen: (open: boolean) => void;
}

const uid = () => Math.random().toString(36).slice(2, 9);

export const useApp = create<AppState>()((set, get) => ({
  docs: {},
  lost: {},
  courses: null,
  away: false,
  toasts: [],
  assistantOpen: window.localStorage.getItem('racik-assistant') === 'open',
  scope: 'course',
  scopeLabel: 'The whole course',
  home: { scope: 'course', label: 'The whole course' },
  onPage: [],
  showOnPage: (kind, on) => set((s) => ({ onPage: on ? [...s.onPage.filter((k) => k !== kind), kind] : s.onPage.filter((k) => k !== kind) })),
  loadCourses: async () => {
    try { set({ courses: await api<CourseSummary[]>('GET', '/courses'), away: false }); }
    catch (e) { if (e instanceof ApiError && e.away) { set({ away: true }); if (get().courses === null) set({ courses: [] }); return; } set({ courses: [] }); get().toast((e as Error).message, 'error'); }
  },
  load: async (id) => {
    try {
      const d = await api('GET', `/courses/${id}`);
      if (get().away) set({ away: false });
      const old = get().docs[id];
      if (get().lost[id]) set((s) => { const l = { ...s.lost }; delete l[id]; return { lost: l }; });
      if (old && old.updatedAt === d.updatedAt && old.jobs.length === d.jobs.length && old.jobs[0]?.state === d.jobs[0]?.state) return old;
      set((s) => ({ docs: { ...s.docs, [id]: d } })); void keep(d); return d;
    }
    catch (e) {
      // a course the server lost: no toast every few seconds; the course page explains and offers to restore
      if (e instanceof ApiError && e.status === 404) { set((s) => { const docs = { ...s.docs }; delete docs[id]; return { docs, lost: { ...s.lost, [id]: e.message } }; }); return null; }
      // the server is away: keep showing what we have, with one bar that says it reconnects by itself
      if (e instanceof ApiError && e.away) { set({ away: true }); return get().docs[id] ?? null; }
      get().toast((e as Error).message, 'error'); return null;
    }
  },
  act: async (id, method, path, body, done) => {
    try {
      const res = await api<CourseDoc | { doc: CourseDoc }>(method, `/courses/${id}${path}`, body);
      const d = 'doc' in res ? res.doc : res;
      set((s) => ({ docs: { ...s.docs, [id]: d } })); void keep(d);
      if (done) get().toast(done, 'success');
      return d;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404 && /course/i.test(e.message)) { set((s) => ({ lost: { ...s.lost, [id]: e.message } })); return null; }
      if (e instanceof ApiError && e.away) { set({ away: true }); get().toast('The server did not answer, so this was not done. Try again when the “Reconnecting” bar is gone.', 'error'); return null; }
      get().toast((e as Error).message, 'error'); return null;
    }
  },
  toast: (text, tone = 'info') => {
    // the same message twice in a row is shown once
    if (get().toasts.some((t) => t.text === text)) return;
    const id = uid();
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
    window.setTimeout(() => get().dismiss(id), tone === 'error' ? 8000 : 4500);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setScope: (scope, label, page) => set((s) => ({ ...(s.scope === scope && s.scopeLabel === label ? {} : { scope, scopeLabel: label }), ...(page ? { home: { scope, label } } : {}) })),
  setAssistantOpen: (open) => { window.localStorage.setItem('racik-assistant', open ? 'open' : 'closed'); set({ assistantOpen: open }); },
}));

/** The course for the current route (cached), or undefined while loading. */
export const useDoc = (id: string | undefined) => useApp((s) => (id ? s.docs[id] : undefined));
export const runningJobs = (d?: CourseDoc) => d?.jobs.filter((j) => j.state === 'running') ?? [];
export const isBusy = (d: CourseDoc | undefined, kindPrefix: string) => !!d?.jobs.some((j) => j.state === 'running' && j.kind.startsWith(kindPrefix));
