/**
 * Make one video on this computer with the server's own code (no paid calls) and report time and size.
 * Memory is measured from outside by memwatch.ps1 (Windows) because the browser and ffmpeg are child processes.
 *
 *   RACIKILMU_DATA=<copy of server-data> node scripts/render/bench.ts <courseId> <videoId> [out.json]
 *
 * Never run against the live server-data while the app is running: it writes the video's build folder.
 */
import { statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [course, video, out] = process.argv.slice(2);
if (!course || !video) { console.error('usage: node scripts/render/bench.ts <courseId> <videoId> [out.json]'); process.exit(2); }
if (!process.env.RACIKILMU_DATA) { console.error('Set RACIKILMU_DATA to a copy of server-data first.'); process.exit(2); }

const { loadDocs, getDoc, filesDir } = await import('../../server/store.ts');
loadDocs();
const doc = getDoc(course); if (!doc) throw new Error(`no course ${course}`);
const v = doc.videos.find((x) => x.id === video); if (!v) throw new Error(`no video ${video}`);
const { assemble } = await import('../../server/video.ts');

const t0 = performance.now();
const marks: { at: number; note: string }[] = [];
await assemble(doc, v, { step: () => undefined, note: (note) => { const at = Math.round((performance.now() - t0) / 100) / 10; marks.push({ at, note }); console.log(`${at.toFixed(1)} s  ${note}`); } });
const sec = Math.round((performance.now() - t0) / 100) / 10;
const file = join(filesDir(doc.id), 'videos', v.id, `${v.id}.mp4`);
const res = { course, video, sec, durationSec: v.durationSec, bytes: statSync(file).size, file, lowMemory: process.env.RACIKILMU_LOW_MEMORY === '1', marks };
console.log(JSON.stringify({ ...res, marks: undefined }));
if (out) writeFileSync(out, JSON.stringify(res, null, 1));
process.exit(0);
