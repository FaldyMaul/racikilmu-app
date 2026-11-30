/**
 * Durable storage for hosts whose disk is wiped on every restart (Render free, Hugging Face, most containers).
 *
 * When a bucket is configured (any S3-compatible service: Cloudflare R2, AWS S3, Backblaze B2, MinIO),
 * everything under server-data/courses (course.json, reference texts, uploaded files, slides, voice, videos)
 * is mirrored to it after every save, and restored from it when the server starts. The local disk stays the
 * working copy; the bucket is the copy that survives.
 *
 *   RACIKILMU_S3_BUCKET, RACIKILMU_S3_ACCESS_KEY_ID, RACIKILMU_S3_SECRET_ACCESS_KEY   (required)
 *   RACIKILMU_S3_ENDPOINT   e.g. https://<account>.r2.cloudflarestorage.com (leave empty for AWS S3)
 *   RACIKILMU_S3_REGION     default "auto" (R2); e.g. "ap-southeast-1" for AWS
 *   RACIKILMU_S3_PREFIX     default "racikilmu/" (lets several copies share one bucket)
 *
 * A host disk that survives restarts (a Render persistent disk mounted at RACIKILMU_DATA) also counts as durable:
 * set RACIKILMU_DURABLE_DISK=1 there. Without either, the app says so on screen.
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import { DeleteObjectsCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { DATA_DIR, ENV } from './util.ts';

const BUCKET = ENV.RACIKILMU_S3_BUCKET ?? '';
const PREFIX = (ENV.RACIKILMU_S3_PREFIX ?? 'racikilmu/').replace(/^\/+/, '');
export const bucketOn = Boolean(BUCKET && ENV.RACIKILMU_S3_ACCESS_KEY_ID && ENV.RACIKILMU_S3_SECRET_ACCESS_KEY);
export const durable = bucketOn || ENV.RACIKILMU_DURABLE_DISK === '1' || ENV.NODE_ENV !== 'production';

const s3 = bucketOn ? new S3Client({
  region: ENV.RACIKILMU_S3_REGION ?? 'auto',
  endpoint: ENV.RACIKILMU_S3_ENDPOINT || undefined,
  forcePathStyle: Boolean(ENV.RACIKILMU_S3_ENDPOINT),
  credentials: { accessKeyId: ENV.RACIKILMU_S3_ACCESS_KEY_ID!, secretAccessKey: ENV.RACIKILMU_S3_SECRET_ACCESS_KEY! },
  // S3-compatible services differ in the newer optional checksums; only send them when required
  requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
}) : null;

/** What the bucket is known to hold: relative path -> "size:mtime" of the local file it was made from. */
const known = new Map<string, string>();
export const status = { restoredCourses: 0, mediaPending: 0, lastError: '', lastSync: '' };

const toKey = (rel: string) => PREFIX + rel.split(sep).join('/');
const sig = (abs: string) => { const s = statSync(abs); return `${s.size}:${Math.round(s.mtimeMs)}`; };
/**
 * Mirrored: everything under courses/ except temporary build folders and half-written files; job_times.json;
 * and the studio library that the lecturer builds up: presenter clips prepared for videos (library/presenters,
 * put there once from the lecturer's own computer; real people's likeness, so never in the code repository),
 * the voice list (voices.json, with cloned voices), voice previews (library/voices), and the built-in logos and
 * closing logo clip (library/assets: other organisations' marks, also put there from the lecturer's own computer).
 */
const LIB_KEEP = /^library[\\/](presenters[\\/][^\\/]+\.(mp4|webm|png)|voices\.json|voices[\\/][^\\/]+\.mp3|assets[\\/][a-z0-9_]+\.(png|mp4))$/;
const mirrored = (rel: string) => {
  const p = rel.split(/[\\/]/);
  if (rel === 'job_times.json') return true;
  if (/\.(tmp|part)$/.test(rel) || /\.part\.\w+$/.test(rel) || p.some((x) => x.startsWith('.'))) return false;
  if (p[0] === 'library') return LIB_KEEP.test(rel);
  return p[0] === 'courses' && !p.includes('build');
};
/** Media (slides, voice, video, presenter clips) can come back after the server is already answering. */
const isMedia = (rel: string) => { const p = rel.split(/[\\/]/); return (p[0] === 'courses' && p[2] === 'files') || (p[0] === 'library' && p[1] !== 'voices.json'); };

function walk(abs: string, out: string[] = []) {
  if (!existsSync(abs)) return out;
  for (const n of readdirSync(abs)) { const p = join(abs, n); const s = statSync(p); if (s.isDirectory()) walk(p, out); else out.push(p); }
  return out;
}

async function listAll(prefix: string) {
  const out: { key: string; size: number }[] = []; let token: string | undefined;
  do {
    const r = await s3!.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix, ContinuationToken: token }));
    for (const o of r.Contents ?? []) if (o.Key) out.push({ key: o.Key, size: o.Size ?? 0 });
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  return out;
}

async function download(key: string, rel: string) {
  const abs = join(DATA_DIR, rel);
  mkdirSync(dirname(abs), { recursive: true });
  const r = await s3!.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
  const part = `${abs}.part`;
  await pipeline(r.Body as Readable, createWriteStream(part));
  renameSync(part, abs);
  known.set(rel, sig(abs));
}

async function pool<T>(xs: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) { const x = xs[i++]; try { await fn(x); } catch (e) { status.lastError = (e as Error).message; console.error('[storage]', (e as Error).message); } } }));
}

let mediaDone: Promise<void> = Promise.resolve();
/** Resolves when every file of the bucket is back on the local disk (video making waits for it). */
export const mediaReady = () => mediaDone;
/** Files that are in the bucket and still on their way back to this server after a restart (paths with "/"). */
const coming = new Set<string>();
export const comingBack = (rel: string) => coming.has(rel.split(sep).join('/'));

/**
 * Bring the bucket's copy back before the server starts answering: course documents, reference texts and
 * uploaded files first (small); slides, voice and videos continue in the background.
 */
export async function restore() {
  if (!s3) return;
  const t0 = Date.now();
  const all = (await listAll(PREFIX)).map((o) => ({ ...o, rel: o.key.slice(PREFIX.length).split('/').join(sep) })).filter((o) => o.rel && mirrored(o.rel));
  // a file already on disk with the same size is kept (a host disk that survived, or a quick restart)
  const need = all.filter((o) => { const abs = join(DATA_DIR, o.rel); if (existsSync(abs) && statSync(abs).size === o.size) { known.set(o.rel, sig(abs)); return false; } return true; });
  const core = need.filter((o) => !isMedia(o.rel)); const media = need.filter((o) => isMedia(o.rel));
  await pool(core, 6, (o) => download(o.key, o.rel));
  status.restoredCourses = new Set(all.filter((o) => o.rel.endsWith(`${sep}course.json`)).map((o) => o.rel)).size;
  status.mediaPending = media.length;
  console.log(`[storage] restored ${core.length} files (${status.restoredCourses} courses) from the bucket in ${((Date.now() - t0) / 1000).toFixed(1)} s; ${media.length} media files continue in the background`);
  for (const o of media) coming.add(o.rel.split(sep).join('/'));
  // presenter clips first: the video studio shows the presenters as soon as their clips are back
  media.sort((a, b) => Number(b.rel.startsWith('library')) - Number(a.rel.startsWith('library')));
  mediaDone = pool(media, 4, async (o) => { try { await download(o.key, o.rel); } finally { coming.delete(o.rel.split(sep).join('/')); status.mediaPending--; } }).then(() => { status.mediaPending = 0; coming.clear(); });
}

/** A file that is asked for before the background restore reached it: fetch it now. */
export async function fetchIfMissing(abs: string) {
  if (!s3 || existsSync(abs)) return existsSync(abs);
  const rel = relative(DATA_DIR, abs);
  if (rel.startsWith('..') || !mirrored(rel)) return false;
  try { await download(toKey(rel), rel); return true; } catch { return false; }
}

const timers = new Map<string, NodeJS.Timeout>();
const running = new Map<string, Promise<void>>();
/** Courses deleted on this server: a sync that was already on its way must not upload them again. */
const removed = new Set<string>();
const LIBRARY = '@library';

/** Upload what changed in one course (debounced). Removes from the bucket only files this server knew and that are now gone. */
export function syncCourse(id: string, delayMs = 2500) {
  if (!s3 || removed.has(id)) return;
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => { void runSync(id); }, delayMs));
}
/** A course created (or put back) on this server is stored again, even if a course with its id was deleted earlier. */
export const allowCourse = (id: string) => { removed.delete(id); };
/** Upload what changed in the studio library (voice list, voice previews, presenter clips). */
export const syncLibrary = (delayMs = 2500) => syncCourse(LIBRARY, delayMs);

async function runSync(id: string): Promise<void> {
  const prev = running.get(id);
  if (prev) { await prev; return runSync(id); }
  if (removed.has(id)) return;
  const job = (async () => {
    const lib = id === LIBRARY;
    const base = lib ? join(DATA_DIR, 'library') : join(DATA_DIR, 'courses', id);
    const files = walk(base).map((abs) => relative(DATA_DIR, abs)).filter(mirrored);
    if (!lib) files.push(...(existsSync(join(DATA_DIR, 'job_times.json')) ? ['job_times.json'] : []));
    const changed = files.filter((rel) => { try { return !removed.has(id) && known.get(rel) !== sig(join(DATA_DIR, rel)); } catch { return false; } });
    // course.json last, so a restore never finds a document that points to files not uploaded yet
    changed.sort((a, b) => Number(a.endsWith('course.json')) - Number(b.endsWith('course.json')));
    await pool(changed, 4, async (rel) => {
      if (removed.has(id)) return;
      const abs = join(DATA_DIR, rel); const s = sig(abs);
      await s3!.send(new PutObjectCommand({ Bucket: BUCKET, Key: toKey(rel), Body: createReadStream(abs), ContentLength: statSync(abs).size }));
      known.set(rel, s);
    });
    if (removed.has(id)) return;
    const here = new Set(files);
    // the library is only added to: a presenter clip missing on this server is never deleted from the bucket
    const gone = lib ? [] : [...known.keys()].filter((rel) => rel.startsWith(`courses${sep}${id}${sep}`) && !here.has(rel));
    for (let i = 0; i < gone.length; i += 500) {
      const part = gone.slice(i, i + 500);
      await s3!.send(new DeleteObjectsCommand({ Bucket: BUCKET, Delete: { Objects: part.map((rel) => ({ Key: toKey(rel) })) } }));
      part.forEach((rel) => known.delete(rel));
    }
    status.lastSync = new Date().toISOString();
  })().catch((e) => { status.lastError = (e as Error).message; console.error('[storage] sync failed:', (e as Error).message); });
  running.set(id, job);
  await job; running.delete(id);
}

/** Wait for pending uploads (used before a planned shutdown and in tests). */
export async function flush() {
  const ids = [...timers.keys()];
  for (const id of ids) { clearTimeout(timers.get(id)); timers.delete(id); }
  await Promise.all(ids.map((id) => runSync(id)));
}

/** A deleted course leaves the bucket too. */
export async function removeCourse(id: string) {
  if (!s3) return;
  removed.add(id);
  clearTimeout(timers.get(id)); timers.delete(id);
  // an upload of this course that is already under way finishes first, then everything is deleted
  await running.get(id)?.catch(() => undefined);
  try {
    const keys = (await listAll(`${PREFIX}courses/${id}/`)).map((o) => o.key);
    for (let i = 0; i < keys.length; i += 500) await s3.send(new DeleteObjectsCommand({ Bucket: BUCKET, Delete: { Objects: keys.slice(i, i + 500).map((Key) => ({ Key })) } }));
    for (const rel of [...known.keys()]) if (rel.startsWith(`courses${sep}${id}${sep}`)) known.delete(rel);
  } catch (e) { status.lastError = (e as Error).message; }
}

