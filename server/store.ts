/** Course documents: kept in memory, written to server-data/courses/<id>/course.json. */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CourseDoc, JobDoc } from '../shared/course.ts';
import { DATA_DIR, now, uid } from './util.ts';
import { removeCourse, syncCourse } from './storage.ts';

const COURSES = join(DATA_DIR, 'courses');
mkdirSync(COURSES, { recursive: true });

const docs = new Map<string, CourseDoc>();
const timers = new Map<string, NodeJS.Timeout>();

/** Read every course from disk. Called at start-up, after durable storage has put its copy back (storage.restore). */
export function loadDocs() {
  docs.clear();
  for (const id of readdirSync(COURSES)) {
    const f = join(COURSES, id, 'course.json');
    if (!existsSync(f)) continue;
    try {
      const doc = JSON.parse(readFileSync(f, 'utf8')) as CourseDoc;
      // jobs that were running when the server stopped cannot resume
      for (const j of doc.jobs) if (j.state === 'running') { j.state = 'failed'; j.error = 'The server restarted while this was running. Start it again.'; }
      docs.set(id, doc);
    } catch { /* skip unreadable */ }
  }
  try { times = JSON.parse(readFileSync(TIMES_FILE, 'utf8')); } catch { /* first run */ }
  return docs.size;
}

export const courseDir = (id: string) => join(COURSES, id);
export const filesDir = (id: string) => join(COURSES, id, 'files');
export const fileUrl = (id: string, rel: string) => `/files/${id}/${rel.replace(/\\/g, '/')}`;

export const listDocs = () => [...docs.values()];
export const getDoc = (id: string) => docs.get(id);

export function createDoc(doc: CourseDoc) {
  mkdirSync(filesDir(doc.id), { recursive: true });
  docs.set(doc.id, doc);
  saveNow(doc);
}

export function deleteDoc(id: string) {
  docs.delete(id);
  rmSync(courseDir(id), { recursive: true, force: true });
  void removeCourse(id);
}

function saveNow(doc: CourseDoc) {
  const dir = courseDir(doc.id);
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, 'course.json.tmp');
  const data = JSON.stringify(doc, null, 1);
  writeFileSync(tmp, data);
  // Windows: the target can be held for a moment by a virus scanner or indexer (EPERM/EBUSY). Retry, then write in place.
  let moved = false;
  for (let i = 0; i < 6 && !moved; i++) {
    try { renameSync(tmp, join(dir, 'course.json')); moved = true; }
    catch (e) { if (!['EPERM', 'EBUSY', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40 * (i + 1)); }
  }
  if (!moved) { writeFileSync(join(dir, 'course.json'), data); rmSync(tmp, { force: true }); }
  // copy what changed to durable storage (no-op without a bucket)
  syncCourse(doc.id);
}

/** Debounced save; every mutation calls this. */
export function save(doc: CourseDoc) {
  doc.updatedAt = now();
  clearTimeout(timers.get(doc.id));
  timers.set(doc.id, setTimeout(() => { try { saveNow(doc); } catch (e) { console.error(`[save ${doc.id}]`, e); } }, 250));
}

/* ------------------------------- jobs ------------------------------- */

export interface JobCtl { step: (i: number) => void; note: (label: string) => void }

/**
 * Runs work in the background and records progress on the course, so the app
 * can show it. `onFail` lets the caller put the related item into a FAILED state.
 */
/* ---------- how long work usually takes (learned from earlier runs, for the progress bar) ---------- */
const TIMES_FILE = join(DATA_DIR, 'job_times.json');
let times: Record<string, number[]> = {};
try { times = JSON.parse(readFileSync(TIMES_FILE, 'utf8')); } catch { /* first run */ }
/** Same kind of work, whatever the week, video or file: "content-3|Writing week 3 materials" -> "content|Writing week # materials". */
const jobKey = (kind: string, label: string) => `${kind.replace(/-[A-Za-z0-9]+$/, '')}|${label.replace(/“[^”]*”/g, '…').replace(/\(\d+ added\)/, '').replace(/\b[A-Z]?\d+[A-Z]?\b/g, '#')}`;
const FIRST_GUESS: [RegExp, number][] = [
  [/^scan/, 45], [/^design/, 80], [/^outline/, 150], [/^content/, 210], [/^quiz/, 70], [/^final/, 70], [/^frameworks/, 45], [/^export/, 30], [/^assistant/, 25],
  [/^video.*(planning|storyboard)/i, 70], [/^video.*recommend/i, 30], [/^video.*worked example/i, 45], [/^video.*(text slides|designing|layouts)/i, 60], [/^video/, 540],
];
export function estimateSec(kind: string, label: string) {
  const past = times[jobKey(kind, label)];
  if (past?.length) { const s = [...past].sort((a, b) => a - b); return Math.round(s[Math.floor(s.length / 2)]); }
  const k = `${kind}|${label}`;
  return FIRST_GUESS.find(([re]) => re.test(k))?.[1] ?? 60;
}
function learn(kind: string, label: string, sec: number) {
  const k = jobKey(kind, label);
  times[k] = [...(times[k] ?? []), Math.round(sec)].slice(-5);
  try { writeFileSync(TIMES_FILE, JSON.stringify(times, null, 1)); } catch { /* not important */ }
}

export function runJob(doc: CourseDoc, spec: { kind: string; label: string; steps: string[] }, work: (ctl: JobCtl) => Promise<void>, onFail?: (msg: string) => void): JobDoc {
  const job: JobDoc = { id: uid(), kind: spec.kind, label: spec.label, state: 'running', progress: 0, steps: spec.steps.map((l, i) => ({ label: l, state: i === 0 ? 'running' : 'pending' })), startedAt: now(), estimateSec: estimateSec(spec.kind, spec.label) };
  doc.jobs = [job, ...doc.jobs].slice(0, 40);
  save(doc);
  const ctl: JobCtl = {
    step: (i) => {
      job.steps.forEach((s, k) => { s.state = k < i ? 'done' : k === i ? 'running' : 'pending'; });
      job.progress = i / job.steps.length;
      save(doc);
    },
    note: (label) => { const cur = job.steps.find((s) => s.state === 'running'); if (cur) cur.label = label; save(doc); },
  };
  work(ctl).then(() => {
    job.steps.forEach((s) => { s.state = 'done'; });
    job.state = 'done'; job.progress = 1; job.finishedAt = now();
    learn(spec.kind, spec.label, (Date.parse(job.finishedAt) - Date.parse(job.startedAt)) / 1000);
    save(doc);
  }).catch((e: Error) => {
    console.error(`[job ${spec.kind}]`, e);
    const cur = job.steps.find((s) => s.state === 'running'); if (cur) cur.state = 'failed';
    job.state = 'failed'; job.error = e.message; job.finishedAt = now();
    onFail?.(e.message);
    save(doc);
  });
  return job;
}

export const isRunning = (doc: CourseDoc, kind: string) => doc.jobs.some((j) => j.kind === kind && j.state === 'running');
