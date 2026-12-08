/** A full course copy (server/copy.ts, 8 December 2026): made at home, added on the hosted app, sent again later. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Zip, ZipDeflate, strToU8 } from 'fflate';
import type { CourseDoc } from '../shared/course.ts';

// a data folder of its own: the real courses are never touched
process.env.RACIKILMU_DATA = mkdtempSync(join(tmpdir(), 'copy-test-'));
const { travels, writeCopy, unpackCopy, settleCopy, placeCopy, missingRoots, CopyError } = await import('./copy.ts');
const { courseDir, filesDir } = await import('./store.ts');

const ID = 'copytest01';
const put = (rel: string, data: string | Uint8Array) => { const p = join(courseDir(ID), ...rel.split('/')); mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, data); };
const video = new Uint8Array(200_000).map((_, i) => (i * 7) % 251);

function course(): CourseDoc {
  return {
    id: ID, title: 'Tech Marketing & AI for Business', roots: ['D:/somewhere/at/home/snapshot-2026-12-08'], sources: [{ id: 'S01', title: 'Prediction Machines', role: 'book', kind: 'file', status: 'ready' }],
    videos: [], jobs: [{ id: 'j1', kind: 'content-3', label: 'Writing week 3', state: 'running', steps: [], step: 0 }], decisions: [{ id: 'd1', gate: 'sources', at: '2026-12-08' }],
    content: { 1: { state: 'APPROVED' } }, exports: { at: 'x', packages: [] },
  } as unknown as CourseDoc;
}

function homeCourse() {
  put('course.json', '{"old": "the file on disk is a moment behind"}');
  put('sources/S01.txt', 'Prediction becomes cheap; judgement stays with the owner.');
  put('web/pbs.org - AI stories.txt', 'A web page the lecturer ticked.');
  put('files/content/figures/1_1-1.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  put('files/videos/V1A.mp4', video);
  put('files/exports/tech-marketing-student.zip', 'a download package');
  put('files/build/slide-1.html', 'temporary');
  put('files/videos/V1B.mp4.part', 'half written');
}

test('a copy carries the course, reference texts, web pages and made files; never packages, builds or half-written files', () => {
  for (const ok of ['course.json', 'copy.json', 'sources/S01.txt', 'web/a.txt', 'files/content/figures/1_1-1.svg', 'files/videos/V1A.mp4', 'references/Buku/a.pdf']) assert.equal(travels(ok), true, ok);
  for (const no of ['files/exports/x.zip', 'files/copy/x.zip', 'files/build/a.html', 'files/v.mp4.part', 'course.json.tmp', '../evil.txt', 'sources/../../evil.txt', 'other/x.txt', '.git/config', 'C:/x.txt', 'files/a\\..\\b.txt']) assert.equal(travels(no), false, no);
});

test('made at home, added on another server: everything comes back as it was, ready to be checked there', async () => {
  homeCourse();
  const doc = course();
  const made = await writeCopy(doc);
  assert.match(made.name, /^tech-marketing-ai-for-business-copy-\d{4}-\d{2}-\d{2}\.zip$/);
  assert.equal(made.files, 5, 'copy.json is not counted twice; course.json + 4 files');
  const zip = join(filesDir(ID), 'copy', made.name);

  // the other server: an older copy of the course is already there
  const there = mkdtempSync(join(tmpdir(), 'copy-unpacked-'));
  const { doc: got, files, madeAt } = await unpackCopy(zip, join(there, 'u'), 1e9);
  assert.equal(files, 6);
  assert.ok(madeAt);
  assert.equal(got.title, doc.title, 'the course as it was in memory, not the stale file on disk');
  assert.equal(readFileSync(join(there, 'u', 'sources', 'S01.txt'), 'utf8'), 'Prediction becomes cheap; judgement stays with the owner.');
  assert.deepEqual(new Uint8Array(readFileSync(join(there, 'u', 'files', 'videos', 'V1A.mp4'))), video);
  assert.ok(existsSync(join(there, 'u', 'files', 'content', 'figures', '1_1-1.svg')));
  assert.ok(existsSync(join(there, 'u', 'web', 'pbs.org - AI stories.txt')));
  for (const gone of ['files/exports', 'files/build', 'files/copy']) assert.equal(existsSync(join(there, 'u', ...gone.split('/'))), false, gone);
  assert.deepEqual(readdirSync(join(there, 'u', 'files', 'videos')), ['V1A.mp4']);

  settleCopy(got, madeAt);
  assert.equal(got.jobs[0].state, 'failed', 'work that was running is not shown as running');
  assert.equal(got.exports, undefined, 'download packages are made again on this server');
  assert.equal(got.copiedFrom?.madeAt, madeAt);
  assert.equal(got.decisions.length, 1, 'approvals are kept: the copy shows the course as approved at home');
  assert.deepEqual(missingRoots(got), ['D:/somewhere/at/home/snapshot-2026-12-08'], 'the home folder is not here, so reading again is refused');

  // replacing: the older copy's files do not linger
  put('files/old-only.txt', 'from the older copy');
  placeCopy(join(there, 'u'), ID);
  assert.equal(existsSync(join(courseDir(ID), 'files', 'old-only.txt')), false);
  assert.ok(existsSync(join(courseDir(ID), 'files', 'videos', 'V1A.mp4')));
});

test('uploaded reference files travel and point to the new server', () => {
  const doc = { ...course(), uploadRoot: 'D:/home/data/courses/copytest01/references', roots: ['D:/home/data/courses/copytest01/references'] } as CourseDoc;
  settleCopy(doc, '2026-12-08');
  assert.equal(doc.uploadRoot, join(courseDir(ID), 'references'));
  assert.deepEqual(doc.roots, [join(courseDir(ID), 'references')]);
  assert.deepEqual(missingRoots(doc), []);
});

const zipOf = (entries: Record<string, string>) => new Promise<string>((ok) => {
  const chunks: Uint8Array[] = [];
  const z = new Zip((_e, c, final) => { chunks.push(c); if (final) { const p = join(mkdtempSync(join(tmpdir(), 'copy-zip-')), 'x.zip'); writeFileSync(p, Buffer.concat(chunks)); ok(p); } });
  for (const [n, d] of Object.entries(entries)) { const f = new ZipDeflate(n); z.add(f); f.push(strToU8(d), true); }
  z.end();
});
const good = JSON.stringify({ id: 'copytest02', title: 'T', sources: [], videos: [], jobs: [] });
const manifest = JSON.stringify({ kind: 'racikilmu-course-copy', version: 1 });

test('anything that is not a RacikIlmu course copy is refused, and nothing is written outside the folder', async () => {
  const into = () => join(mkdtempSync(join(tmpdir(), 'copy-bad-')), 'u');
  await assert.rejects(unpackCopy(await zipOf({ 'course.json': good }), into(), 1e9), CopyError, 'no copy.json');
  await assert.rejects(unpackCopy(await zipOf({ 'copy.json': manifest, 'course.json': '{"id":"../x","title":"T"}' }), into(), 1e9), CopyError, 'not a course');
  await assert.rejects(unpackCopy(await zipOf({ 'copy.json': manifest, 'course.json': good, 'sources/S01.txt': 'x'.repeat(5000) }), into(), 1000), /larger than/);
  const dir = into();
  const { doc } = await unpackCopy(await zipOf({ 'copy.json': manifest, 'course.json': good, '../evil.txt': 'x', 'sources/../../evil2.txt': 'x', 'notes/x.txt': 'x' }), dir, 1e9);
  assert.equal(doc.id, 'copytest02');
  assert.equal(existsSync(join(dir, '..', 'evil.txt')), false);
  assert.equal(existsSync(join(dir, '..', '..', 'evil2.txt')), false);
  assert.equal(existsSync(join(dir, 'notes')), false);
});
