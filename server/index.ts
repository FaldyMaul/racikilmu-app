/**
 * RacikIlmu local server. Runs on http://localhost:5180; the Vite dev server
 * proxies /api and /files to it. Start with `npm run dev` (both) or `npm run server`.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { checkAccess } from './access.ts';
import { createReadStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, normalize, resolve } from 'node:path';
import type { MaterialRef } from '../shared/quiz.ts';
import type { CourseDoc, CustomVoice, FinalKind, Item, ItemType, Week, PresenterId, Slide, VideoDoc, VideoStyle } from '../shared/course.ts';
import { journey, nextStep, STEPS } from '../shared/journey.ts';
import { createDoc, deleteDoc, estimateSec, filesDir, fileUrl, getDoc, isRunning, listDocs, loadDocs, runJob, save, courseDir } from './store.ts';
import { bucketOn, durable, fetchIfMissing, flush, mediaReady, restore, status as storageStatus } from './storage.ts';
import { scanSources, setCategory } from './admission.ts';
import { cleanGradingEdit, renderGuide } from '../shared/marking.ts';
import { testMarking } from './marking.ts';
import { applyItemSuggestion, suggestItem, assistantReply, designPart, findItem, isContentItem, fitBudget, generateDesign, finalChecks, generateFinalBranch, generateOutline, generateQuiz, generateWeekContent, contentChecks, outlineChecks, outlineHash, rewriteItem, syncFinalWeek, FINAL_DEFAULTS, addGlossaryTerms, fixWeekDashes, simplifyItem, removeFigure, redrawFigures, generateCourseOverview, courseOverviewChecks } from './pipeline.ts';
import { cleanTerms, textStyle } from '../shared/style.ts';
import { JOBS, insertIndex } from '../shared/outline.ts';
import { FILE_CATEGORIES, citeable, weeklyQuizShare, type FileCategory } from '../shared/course.ts';
import { DEFAULT_THEME } from '../shared/themes.ts';
import { planFromSetup, planVideo } from './video.ts';
import { applyDesign, assemble, designSlides, ensureVideos, prepareVideoDocs, invalidateRender, makeStoryboard, makeVisuals, makeVoice, recommendAvatars, resetFrom, storyboardChecks, styleOf, writeHtml } from './video.ts';
import { presenterAvailable } from './library.ts';
import { LIB_DIR, PRESENTERS, PREVIEW_TEXT, addCustomVoice, assetSize, customVoices, libraryInfo, prepareCloneAudio, voicePreview, warmPresenters } from './library.ts';
import { cloneVoice } from './fal.ts';
import { extractFrameworks, importPacks } from './frameworks.ts';
import { makeCaseSim } from './video.ts';
import { findRealCases } from './cases.ts';
import { admitWebPages, findWebCases } from './webcases.ts';
import { webStatus } from './websearch.ts';
import { QUIZ_DEFAULTS, type Question } from '../shared/course.ts';
import { balanceKeys, bestLetter, cleanSettings, flagsOf, matchRef, placeKey, quizChecksFor, quizContext } from '../shared/quiz.ts';
import { courseMaterial, refineQuestions, reviewQuestions, rewriteQuestion, weekMaterial, weekRefs, writeQuestions } from './quiz.ts';
import { DESIGN_SYSTEMS_IDS, PALETTE_IDS } from './theme_ids.ts';
import { buildExports } from './export.ts';
import { ackKey, runQc, stampExamples } from './qc.ts';
import { currentReplyPrompt, pollDocFromMarkdown } from '../shared/activities.ts';
import { addCompetency, addPart, normaliseWeights, removeCompetency, removePart, setCompetencies, suggestParts, useParts } from './blueprint.ts';
import { APP_DIR, ENV, SETTINGS, now, uid } from './util.ts';
import { LOCAL_FOLDERS, MAX_FILE_MB, MAX_UPLOAD_MB, UPLOAD_DIR, UploadError, adoptUpload, newUpload, receiveFile, referencesDir, removeReference, safeRel, uploadDir } from './uploads.ts';
import { CopyError, missingRoots, placeCopy, settleCopy, unpackCopy, writeCopy } from './copy.ts';

class HttpError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }
const bad = (msg: string) => new HttpError(400, msg);

/* ------------------------------ helpers ------------------------------ */

async function body(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const t = Buffer.concat(chunks).toString('utf8');
  if (!t) return {};
  try { return JSON.parse(t); } catch { throw bad('The request was not valid JSON.'); }
}
const send = (res: ServerResponse, status: number, data: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };

function course(id: string): CourseDoc {
  const d = getDoc(id);
  if (!d) throw new HttpError(404, durable ? 'This course does not exist.' : 'This course is not on the server any more. This server forgets everything when it restarts, so its copy was lost. You can put it back from the copy kept in this browser.');
  return d;
}
function week(doc: CourseDoc, n: string) {
  const w = doc.outline?.weeks.find((x) => x.week === Number(n));
  if (!w) throw bad(`Week ${n} is not in the outline.`);
  return w;
}
function requireApprovedOutline(doc: CourseDoc) { if (!doc.outline?.approved) throw bad('Approve the outline first (step 4).'); }
function busy(doc: CourseDoc, kind: string) { if (isRunning(doc, kind)) throw bad('This is already running. Wait for it to finish.'); }

/** Outline edits: remember the previous state for undo and record the change. */
function editOutline(doc: CourseDoc, text: string, itemKey: string | undefined, fn: () => void) {
  const o = doc.outline; if (!o) throw bad('There is no outline yet.');
  o.history = [...o.history.slice(-19), JSON.stringify(o.weeks)];
  fn();
  if (o.approved) { o.changes.push({ id: uid(4), at: now(), text, itemKey }); o.draft += 1; }
  save(doc);
}

const clampInt = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || lo)));
/** The lecturer's optional notes for one AI step: kept on the course (so they show again next time) and passed to the prompt. */
function notesOf(doc: CourseDoc, step: string, raw: unknown): string | undefined {
  if (raw === undefined) return doc.aiNotes?.[step] || undefined;
  const t = String(raw ?? '').trim().slice(0, 1500);
  doc.aiNotes = { ...(doc.aiNotes ?? {}), [step]: t };
  return t || undefined;
}

const summary = (d: CourseDoc) => {
  const j = journey(d);
  return { id: d.id, title: d.title, code: d.code, sks: d.sks, weeksCount: d.weeksCount, language: d.language, updatedAt: d.updatedAt, stepsDone: STEPS.filter((s) => j[s.id].state === 'done').length, nextStep: nextStep(d).title };
};


/**
 * Give slides new numbers after adding, removing or moving one. Files are named by number
 * (slide_03.png, voice_03.mp3), so they are renamed in two passes to avoid clashes.
 */
function renumber(doc: CourseDoc, v: VideoDoc, order: Slide[]) {
  const dir = join(filesDir(doc.id), 'videos', v.id);
  const pad = (n: number) => String(n).padStart(2, '0');
  const kinds = [['slide_', '.png'], ['voice_', '.mp3']] as const;
  // files of removed slides go first, so their numbers can be reused
  const kept = new Set(order);
  for (const r of v.slides.filter((x) => !kept.has(x))) for (const [pre, ext] of kinds) rmSync(join(dir, `${pre}${pad(r.n)}${ext}`), { force: true });
  const moves: [string, string][] = [];
  order.forEach((s, i) => { if (s.n && s.n !== i + 1) for (const [pre, ext] of kinds) moves.push([join(dir, `${pre}${pad(s.n)}${ext}`), join(dir, `${pre}${pad(i + 1)}${ext}`)]); });
  const live = moves.filter(([a]) => existsSync(a));
  live.forEach(([a], k) => renameSync(a, `${a}.mv${k}`));
  live.forEach(([a, b], k) => renameSync(`${a}.mv${k}`, b));
  order.forEach((s, i) => {
    const old = s.n; s.n = i + 1;
    if (old && old !== s.n) {
      if (s.imageUrl) s.imageUrl = `${fileUrl(doc.id, `videos/${v.id}/slide_${pad(s.n)}.png`)}?t=${Date.now()}`;
      if (s.audioUrl) s.audioUrl = `${fileUrl(doc.id, `videos/${v.id}/voice_${pad(s.n)}.mp3`)}?t=${Date.now()}`;
    }
  });
  v.slides = order;
}

/* ------------------------------- routes ------------------------------- */

type Handler = (p: Record<string, string>, req: IncomingMessage) => Promise<unknown>;
const routes: { method: string; re: RegExp; keys: string[]; fn: Handler }[] = [];
function on(method: string, path: string, fn: Handler) {
  const keys: string[] = [];
  const re = new RegExp(`^${path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`);
  routes.push({ method, re, keys, fn });
}

on('GET', '/api/health', async () => ({ ok: true, llm: SETTINGS.llmModel, falKey: Boolean(ENV.FAL_KEY) }));
on('GET', '/api/courses', async () => listDocs().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(summary));

/* uploads: the website way to give the assistant your files */
on('GET', '/api/config', async () => ({ localFolders: LOCAL_FOLDERS, maxFileMb: MAX_FILE_MB, maxUploadMb: MAX_UPLOAD_MB, durable, bucket: bucketOn, storage: { ...storageStatus } }));

/**
 * Put a course back from the copy the browser keeps (for servers whose disk was wiped).
 * The texts come back as they were; files that only the server had (reference texts, slides, voice, videos)
 * are marked as missing, so nothing is used or shown that is not there.
 */
on('POST', '/api/courses/restore', async (_, req) => {
  const b = await body(req); const d = b?.doc as CourseDoc | undefined;
  if (!d || typeof d.id !== 'string' || !/^[a-z0-9]{6,16}$/.test(d.id) || typeof d.title !== 'string' || !Array.isArray(d.sources) || !Array.isArray(d.videos) || !Array.isArray(d.jobs)) throw bad('This is not a RacikIlmu course.');
  if (getDoc(d.id)) throw bad('This course is already on the server.');
  const has = (url?: string) => { if (!url) return false; const rel = url.split('?')[0].replace(/^\/files\/[^/]+\//, ''); return existsSync(join(filesDir(d.id), decodeURIComponent(rel))); };
  // reference texts the AI quotes: without the file a source cannot be used
  let lostRefs = 0;
  for (const s of d.sources) if (s.kind === 'file' && s.status === 'ready' && !existsSync(join(courseDir(d.id), 'sources', `${s.id}.txt`)) && !['figure'].includes(s.role)) { s.status = 'empty'; lostRefs++; }
  if (lostRefs) d.gaps = [{ id: uid(4), severity: 'must', title: 'Your reference files need to be added again', detail: `The server lost ${lostRefs} reference file${lostRefs > 1 ? 's' : ''} when it restarted. Press “Add files” and add the same folder again; then approve the list again.`, status: 'open' }, ...(d.gaps ?? [])];
  // made media that is not on this server any more
  for (const v of d.videos) {
    for (const s of v.slides ?? []) { if (!has(s.imageUrl)) s.imageUrl = undefined; if (!has(s.audioUrl)) { s.audioUrl = undefined; s.audioSec = undefined; s.subtitle = undefined; } s.htmlUrl = undefined; }
    if (v.videoUrl && !has(v.videoUrl)) { v.videoUrl = undefined; if (v.steps.assemble === 'DONE') v.steps.assemble = 'NOT_STARTED'; if (v.steps.approve !== 'NOT_STARTED') v.steps.approve = 'NOT_STARTED'; }
    if (v.slides?.some((s) => !s.audioUrl) && v.steps.voice === 'DONE') v.steps.voice = 'NOT_STARTED';
  }
  if (d.exports) d.exports = undefined;
  for (const j of d.jobs) if (j.state === 'running') { j.state = 'failed'; j.error = 'The server restarted while this was running. Start it again.'; }
  d.uploadRoot = d.uploadRoot ? referencesDir(d.id) : undefined;
  d.roots = d.uploadRoot ? [d.uploadRoot] : d.roots.filter((r) => existsSync(r));
  createDoc(d);
  for (const v of d.videos) if (v.slides?.length) refreshHtml(d, v);
  save(d);
  return { ...summary(d), lostRefs };
});
/**
 * A full copy of a course in one file (server/copy.ts, 8 December 2026): made on one computer, added on another, for
 * example on the hosted app so a colleague can check a course built at home. A newer copy of the same course replaces
 * the older one only when the lecturer says so ({ replace: true } after the first answer { exists: true }).
 */
on('POST', '/api/courses/:id/copy', async (p) => {
  const doc = course(p.id);
  if (doc.jobs.some((j) => j.state === 'running')) throw bad('Wait until the work in progress has finished, then make the copy.');
  return writeCopy(doc);
});
on('POST', '/api/courses/import', async (_, req) => {
  const b = await body(req);
  let base: string;
  try { base = uploadDir(String(b.upload ?? '')); } catch (e) { if (e instanceof UploadError) throw bad(e.message); throw e; }
  const zips = readdirSync(base).filter((n) => n.toLowerCase().endsWith('.zip'));
  if (zips.length !== 1) throw bad('Choose one course copy: the .zip file made with "Download a full copy".');
  const tmp = join(UPLOAD_DIR, `${basename(base)}-unpacked-${uid(4).toLowerCase()}`);
  try {
    const { doc, files, madeAt } = await unpackCopy(join(base, zips[0]), tmp, MAX_UPLOAD_MB * 1e6);
    const old = getDoc(doc.id);
    // the same course is already here: ask first (the upload is kept for the second call)
    if (old && b.replace !== true) return { exists: true, id: doc.id, title: old.title, updatedAt: old.updatedAt, copyMadeAt: madeAt ?? '' };
    if (old?.jobs.some((j) => j.state === 'running')) throw bad('Work is still running on this course here. Wait until it has finished, then add the copy again.');
    settleCopy(doc, madeAt);
    placeCopy(tmp, doc.id);
    createDoc(doc);
    rmSync(base, { recursive: true, force: true });
    return { ...summary(doc), files, replaced: Boolean(old) };
  } catch (e) { if (e instanceof CopyError) throw bad(e.message); throw e; }
  finally { rmSync(tmp, { recursive: true, force: true }); }
});
on('POST', '/api/uploads', async () => ({ id: newUpload() }));
on('PUT', '/api/uploads/:id/file', async (p, req) => {
  const rel = new URL(req.url ?? '/', 'http://x').searchParams.get('path') ?? '';
  try { return await receiveFile(p.id, rel, req); } catch (e) { if (e instanceof UploadError) throw bad(e.message); throw e; }
});
/** The categories the lecturer chose in the upload list: { "folder/file.pdf": "book" } (paths as stored on the server, with "/"). */
function takeRoles(raw: unknown): Record<string, FileCategory> {
  const out: Record<string, FileCategory> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 2000)) {
    if (typeof v !== 'string' || !FILE_CATEGORIES.includes(v as FileCategory) || k.length > 500) continue;
    try { out[safeRel(k).split(/[\\/]/).join('/')] = v as FileCategory; } catch { /* not a file name */ }
  }
  return out;
}
/** Change the category of one file (what the AI does with it). The reference list must be approved again. */
on('PATCH', '/api/courses/:id/sources/:sid', async (p, req) => {
  const doc = course(p.id); const b = await body(req); busy(doc, 'scan');
  const cat = String(b.category ?? '') as FileCategory;
  if (!FILE_CATEGORIES.includes(cat)) throw bad('Choose one of the categories.');
  try { setCategory(doc, p.sid, cat); } catch (e) { throw bad((e as Error).message); }
  doc.decisions = doc.decisions.filter((d) => d.gate !== 'sources');
  save(doc); return doc;
});
/**
 * Reading the files again would drop every file of a folder that is not on this computer, and the approval with them
 * (a course copied from another computer reads folders that stay there). Refused, with what to do instead (8 December 2026).
 */
function keepFolders(doc: CourseDoc) {
  const gone = missingRoots(doc);
  if (!gone.length) return;
  throw bad(doc.copiedFrom
    ? 'This course is a copy from another computer: its reference folders are there, so reading the files again here would drop them. Change the references on that computer, then send a new copy.'
    : `${gone.length === 1 ? 'A reference folder' : `${gone.length} reference folders`} of this course cannot be found (${gone[0]}). Reading the files again would drop ${gone.length === 1 ? 'its' : 'their'} files: put the folder back first.`);
}
/** Add uploaded files to a course (they join its own "Uploaded files" folder), then read everything again. */
on('POST', '/api/courses/:id/references', async (p, req) => {
  const doc = course(p.id); const b = await body(req); busy(doc, 'scan'); keepFolders(doc);
  const dest = referencesDir(doc.id);
  doc.roleHints = { ...(doc.roleHints ?? {}), ...takeRoles(b.roles) };
  let n = 0; try { n = adoptUpload(String(b.upload ?? ''), dest); } catch (e) { if (e instanceof UploadError) throw bad(e.message); throw e; }
  if (!doc.roots.includes(dest)) doc.roots.push(dest);
  doc.uploadRoot = dest;
  doc.decisions = doc.decisions.filter((d) => d.gate !== 'sources');
  runJob(doc, { kind: 'scan', label: `Reading your files (${n} added)`, steps: ['List the files', 'Read each file', 'Look for missing items'] }, async (ctl) => {
    ctl.step(1); await scanSources(doc, (name) => ctl.note(`Reading “${name}”`)); importPacks(doc); ctl.step(2);
  });
  return doc;
});
on('DELETE', '/api/courses/:id/references', async (p, req) => {
  const doc = course(p.id); busy(doc, 'scan'); keepFolders(doc);
  const rel = new URL(req.url ?? '/', 'http://x').searchParams.get('path') ?? '';
  try { removeReference(doc.id, rel); } catch (e) { if (e instanceof UploadError) throw bad(e.message); throw e; }
  doc.decisions = doc.decisions.filter((d) => d.gate !== 'sources');
  runJob(doc, { kind: 'scan', label: 'Reading your files again', steps: ['List the files', 'Read each file', 'Look for missing items'] }, async (ctl) => {
    ctl.step(1); await scanSources(doc, (name) => ctl.note(`Reading “${name}”`)); importPacks(doc); ctl.step(2);
  });
  return doc;
});

on('POST', '/api/courses', async (_, req) => {
  const b = await body(req);
  const roots: string[] = LOCAL_FOLDERS ? (b.roots ?? []).map((r: string) => String(r).trim()).filter(Boolean) : [];
  const upload = b.upload ? String(b.upload) : '';
  if (!String(b.title ?? '').trim()) throw bad('Give the course a title.');
  if (!roots.length && !upload) throw bad('Add your reference files first.');
  for (const r of roots) if (!existsSync(r) || !statSync(r).isDirectory()) throw bad(`This folder cannot be found: ${r}`);
  // 0 is allowed (quizzes as practice only); before 8 December 2026 a 0 silently became 70
  const quizPct = weeklyQuizShare(b.weeklyQuizPct);
  if (quizPct === null) throw bad('Weekly quizzes must be a number from 0 to 100 (0 = practice only, not graded).');
  const id = uid(5);
  if (upload) {
    const dest = referencesDir(id);
    try { adoptUpload(upload, dest); } catch (e) { if (e instanceof UploadError) throw bad(e.message); throw e; }
    roots.unshift(dest);
  }
  const doc: CourseDoc = {
    id, uploadRoot: upload ? roots[0] : undefined, roleHints: upload ? takeRoles(b.roles) : undefined, title: String(b.title).trim(), code: String(b.code ?? '').trim(), sks: Number(b.sks) || 3, weeksCount: Math.max(4, Math.min(16, Number(b.weeks) || 8)),
    language: b.language === 'en-US' ? 'en-US' : 'id-ID', audience: String(b.audience ?? ''), createdAt: now(), updatedAt: now(),
    profile: { videosPerWeek: Math.max(1, Math.min(3, Number(b.videosPerWeek) || 2)), minMinutes: Number(b.minMinutes) || 3, maxMinutes: Number(b.maxMinutes) || 7, voiceLanguage: 'en-US', subtitleLanguage: b.subtitleLanguage === 'en-US' ? 'en-US' : 'id-ID', presenter: true, weeklyQuizPct: quizPct, finalPct: Math.round((100 - quizPct) * 10) / 10, voiceId: SETTINGS.defaultVoiceId, maxWeekWords: b.maxWeekWords ? clampInt(b.maxWeekWords, 1000, 6000) : undefined },
    roots, sources: [], gaps: [], content: {}, videos: [], quizzes: {}, final: { branches: [] }, decisions: [], jobs: [], assistant: [],
    usage: { llmCalls: 0, llmCostUsd: 0, images: 0, speechClips: 0 },
  };
  // brief 05 (D5): no final part is chosen for a new course; the lecturer picks one main part, which carries the whole final weight
  doc.final.branches = FINAL_DEFAULTS.map((f) => ({ ...f, selected: false, state: 'NOT_STARTED' as const }));
  createDoc(doc);
  runJob(doc, { kind: 'scan', label: 'Reading your files', steps: ['List the files', 'Read each file', 'Look for missing items'] }, async (ctl) => {
    ctl.step(1); await scanSources(doc, (name) => ctl.note(`Reading “${name}”`)); importPacks(doc); ctl.step(2);
  });
  return summary(doc);
});

on('GET', '/api/courses/:id', async (p) => { const doc = course(p.id); prepareVideoDocs(doc); return doc; });
on('DELETE', '/api/courses/:id', async (p) => { course(p.id); deleteDoc(p.id); return { ok: true }; });

/* step 1 */
on('POST', '/api/courses/:id/scan', async (p) => {
  const doc = course(p.id); busy(doc, 'scan'); keepFolders(doc);
  doc.decisions = doc.decisions.filter((d) => d.gate !== 'sources');
  runJob(doc, { kind: 'scan', label: 'Reading your files again', steps: ['List the files', 'Read each file', 'Look for missing items'] }, async (ctl) => {
    ctl.step(1); await scanSources(doc, (name) => ctl.note(`Reading “${name}”`)); importPacks(doc); ctl.step(2);
  });
  return doc;
});
on('POST', '/api/courses/:id/sources/approve', async (p) => {
  const doc = course(p.id);
  if (!doc.sources.some((s) => s.status === 'ready')) throw bad('There are no readable files to approve yet.');
  doc.decisions = doc.decisions.filter((d) => d.gate !== 'sources');
  doc.decisions.push({ id: uid(4), gate: 'sources', at: now(), note: `${doc.sources.filter((s) => s.status === 'ready').length} files approved` });
  save(doc); return doc;
});

/* step 2 */
on('POST', '/api/courses/:id/design/generate', async (p, req) => {
  const doc = course(p.id); busy(doc, 'design'); const b = await body(req).catch(() => ({}));
  if (!doc.decisions.some((d) => d.gate === 'sources')) throw bad('Approve your references first (step 1).');
  const opts = { count: b?.count ? clampInt(b.count, 2, 10) : undefined, parts: b?.parts ? clampInt(b.parts, 2, 6) : undefined, notes: notesOf(doc, 'design', b?.notes) };
  runJob(doc, { kind: 'design', label: 'Drafting the course blueprint', steps: ['Read your curriculum document', 'Check the competency weights'] }, (ctl) => generateDesign(doc, ctl, opts));
  return doc;
});
const ITEM_TYPE_IDS: ItemType[] = ['week_overview', 'reading_material', 'glossary', 'video_lecture', 'interactive_quiz', 'guided_activity', 'interactive_poll', 'discussion_forum', 'embedded_interactive_app'];
/** A video item's key gives its video id ("3.2B" is video V3B): the next letter that no video of the week uses yet. */
function videoKey(doc: CourseDoc, w: Week) {
  for (let i = 0; i < 26; i++) {
    const L = String.fromCharCode(65 + i); const key = `${w.week}.2${L}`;
    if (!doc.videos.some((v) => v.id === `V${w.week}${L}`) && !doc.outline?.weeks.some((x) => x.items.some((it) => it.key === key))) return key;
  }
  return `${w.week}.2${uid(2)}`;
}
/** One week's plan change (title, question, remove, add, edit items). The reading and the quiz always stay. */
function applyWeekPlan(doc: CourseDoc, w: Week, pl: { title?: string; question?: string; remove?: string[]; add?: { type: string; title?: string; description?: string; why?: string }[]; edit?: { key: string; title?: string; description?: string }[] }) {
  const OK_TYPES = ['reading_material', 'glossary', 'video_lecture', 'guided_activity', 'interactive_poll', 'discussion_forum'];
  if (pl.title) w.title = String(pl.title); if (pl.question) w.question = String(pl.question);
  const gone = new Set<string>((pl.remove ?? []).filter((k) => { const it = w.items.find((i) => i.key === k); return it && !['reading_material', 'interactive_quiz'].includes(it.type); }));
  w.items = w.items.filter((i) => !gone.has(i.key));
  doc.videos = doc.videos.filter((v) => !gone.has(v.itemKey));
  for (const e of pl.edit ?? []) { const it = w.items.find((i) => i.key === e.key); if (!it) continue; if (e.title) it.title = String(e.title); if (e.description) it.description = String(e.description); }
  for (const a of pl.add ?? []) {
    if (!OK_TYPES.includes(a.type)) continue;
    const videos = w.items.filter((i) => i.type === 'video_lecture').length;
    if (a.type === 'video_lecture' && videos >= doc.profile.videosPerWeek) continue;
    if (a.type !== 'video_lecture' && w.items.some((i) => i.type === a.type)) continue;
    const key = a.type === 'video_lecture' ? videoKey(doc, w) : `${w.week}.${w.items.length + 1}x${uid(2)}`;
    const it: Item = { key, type: a.type as ItemType, title: String(a.title ?? 'New item'), minutes: 30, points: 0, bloom: 'Understand', cpmk: doc.design?.cpmk[0]?.id ?? '', mainCompetency: w.competencies[0] ?? '', alsoCompetencies: [], outcomes: [], description: String(a.description ?? ''), why: a.why ? String(a.why) : undefined, sources: [] };
    w.items.splice(insertIndex(w.items, it), 0, it); // brief 07: a new item takes its place in the fixed order
  }
  fitBudget(w.items, w.budget);
}

/** A course-wide plan in plain lines for the suggestion card. */
function describeCoursePlan(doc: CourseDoc, pl: any): string[] {
  const out: string[] = [];
  for (const x of Array.isArray(pl?.weeks) ? pl.weeks : []) {
    const w = doc.outline?.weeks.find((y) => y.week === Number(x.week)); if (!w || w.finalWeek) continue;
    const t = (k: string) => w.items.find((i) => i.key === k)?.title ?? k;
    const bits = [x.title && `title “${x.title}”`, x.question && 'new question', ...(x.remove ?? []).map((k: string) => `remove “${t(k)}”`), ...(x.add ?? []).map((a: { type: string; title: string }) => `add ${String(a.type).replace(/_/g, ' ')} “${a.title}”`), ...(x.edit ?? []).map((e: { key: string; title?: string }) => `change “${t(e.key)}”${e.title ? ` → “${e.title}”` : ''}`)].filter(Boolean);
    if (bits.length) out.push(`Week ${w.week}: ${bits.join('; ')}`);
  }
  for (const e of Array.isArray(pl?.blueprint) ? pl.blueprint : []) { const part = designPart(doc, String(e.target), String(e.id ?? '')); if (part) out.push(`Blueprint · ${part.label}: new ${e.field}`); }
  if (pl?.rewrite?.instruction && Array.isArray(pl.rewrite.weeks) && pl.rewrite.weeks.length) out.push(`Rewrite the materials of week${pl.rewrite.weeks.length > 1 ? 's' : ''} ${pl.rewrite.weeks.join(', ')}: ${pl.rewrite.instruction}`);
  return out;
}

/** Which weeks a "write several weeks" run would write, and which it skips (and why). */
function writePlan(doc: CourseDoc, weeks: number[] | null, includeWritten: boolean) {
  const teaching = (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek);
  const first = Math.min(...teaching.map((w) => w.week));
  const sampleOk = doc.content[first]?.state === 'APPROVED';
  const chosen = teaching.filter((w) => !weeks || weeks.includes(w.week));
  const out = chosen.map((w) => {
    const cw = doc.content[w.week];
    const skip = isRunning(doc, `content-${w.week}`) ? 'being written right now'
      : cw?.state === 'APPROVED' && !includeWritten ? 'already approved'
      : cw && Object.keys(cw.items).length && !includeWritten ? 'already written'
      : w.week !== first && !sampleOk ? `week ${first} must be approved first (it is the example the other weeks follow)` : '';
    return { week: w.week, title: w.title, items: w.items.filter((i) => isContentItem(i.type) && i.type !== 'week_overview').length, written: !!(cw && Object.keys(cw.items).length), skip };
  });
  return { first, sampleOk, weeks: out };
}

/** Write (or rewrite) several weeks one after another, in one run the lecturer can follow. */
function startWriteWeeks(doc: CourseDoc, weeks: number[], instruction: string | undefined, includeWritten: boolean, tips?: string) {
  requireApprovedOutline(doc);
  if (doc.jobs.some((j) => j.state === 'running' && j.kind.startsWith('content'))) throw bad('Materials are being written right now. Wait until that has finished.');
  const plan = writePlan(doc, weeks, includeWritten);
  const todo = plan.weeks.filter((w) => !w.skip).map((w) => w.week);
  if (!todo.length) throw bad(plan.weeks.map((w) => `Week ${w.week}: ${w.skip}`).join('. ') || 'There is no week to write.');
  for (const n of todo) doc.content[n] = { ...(doc.content[n] ?? { items: {}, state: 'NOT_STARTED' }), queued: true, error: undefined };
  const job = runJob(doc, { kind: 'content-all', label: `${instruction ? 'Rewriting' : 'Writing'} the materials of ${todo.length} week${todo.length > 1 ? 's' : ''}`, steps: todo.map((n) => `Week ${n}`) }, async (ctl) => {
    const failed: string[] = [];
    for (const [i, n] of todo.entries()) {
      ctl.step(i);
      doc.content[n].queued = false;
      const sub = { step: () => undefined, note: (l: string) => ctl.note(`Week ${n}: ${l.charAt(0).toLowerCase()}${l.slice(1)}`) };
      try { sub.note('Writing the items (0 of 1)'); await generateWeekContent(doc, n, sub, instruction, tips); }
      catch (e) { doc.content[n].state = 'FAILED'; doc.content[n].error = (e as Error).message; failed.push(`week ${n}`); }
      save(doc);
    }
    if (failed.length) throw new Error(`These weeks could not be written: ${failed.join(', ')}. The others are done; write the missing weeks again.`);
  }, () => { for (const n of todo) if (doc.content[n]?.queued) doc.content[n].queued = false; });
  // one week's usual time, times the number of weeks
  job.estimateSec = Math.round(estimateSec('content-1', 'Writing week # materials') * todo.length);
  save(doc);
}
on('GET', '/api/courses/:id/content/write-all', async (p, req) => {
  const doc = course(p.id); const q = new URL(req.url ?? '/', 'http://x').searchParams;
  const plan = writePlan(doc, null, q.get('rewrite') === '1');
  const n = plan.weeks.filter((w) => !w.skip);
  const calls = n.reduce((s, w) => s + 2 * w.items + 1, 0); // write + polish each item, then one review (brief 01)
  const avg = doc.usage.llmCalls ? doc.usage.llmCostUsd / doc.usage.llmCalls : 0.002;
  return { ...plan, perWeekSec: estimateSec('content-1', 'Writing week # materials'), textCalls: calls, costUsd: Math.round(calls * avg * 1000) / 1000 };
});
on('POST', '/api/courses/:id/content/write-all', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  startWriteWeeks(doc, Array.isArray(b.weeks) ? b.weeks.map(Number) : (doc.outline?.weeks ?? []).map((w) => w.week), b.instruction ? String(b.instruction).slice(0, 600) : undefined, b.rewrite === true, notesOf(doc, 'content', b.tips));
  return doc;
});

/** Edit any text of the blueprint directly (the lecturer's own words win; no AI call). */
function applyDesignEdit(doc: CourseDoc, target: string, id: string, field: string, value: unknown) {
  const d = doc.design; if (!d) throw bad('There is no blueprint yet.');
  const text = String(value ?? '').trim();
  const num = (v: unknown) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  if (target === 'summary') { d.summary = text; }
  else if (target === 'competency') {
    const c = d.competencies.find((x) => x.id === id); if (!c) throw bad('Unknown competency.');
    if (field === 'weight') c.weight = num(value);
    else if (field === 'title' || field === 'description') {
      if (!text) throw bad('This text cannot be empty.');
      // a new name or meaning: its parts may still describe the old one, so the page offers new parts
      if (c[field] !== text && field === 'title') c.renamedFrom = c.renamedFrom ?? c.title;
      if (c[field] !== text && field === 'description' && !c.renamedFrom) c.renamedFrom = c.title;
      c[field] = text;
    } else throw bad('Unknown field.');
  }
  else if (target === 'sub') { const s = d.competencies.flatMap((c) => c.subs).find((x) => x.id === id); if (!s) throw bad('Unknown competency part.'); if (field === 'weight') s.weight = num(value); else if (field === 'bloom') s.bloom = String(value) as typeof s.bloom; else if (field === 'title' || field === 'indicator' || field === 'struggling') { if (!text && field !== 'struggling') throw bad('This text cannot be empty.'); s[field] = text; } else throw bad('Unknown field.'); }
  else if (target === 'clo') { const c = d.clo.find((x) => x.id === id); if (!c || field !== 'text' || !text) throw bad('Unknown outcome or empty text.'); c.text = text; }
  else if (target === 'cpmk') { const c = d.cpmk.find((x) => x.id === id); if (!c || !['text', 'passing'].includes(field)) throw bad('Unknown outcome.'); (c as unknown as Record<string, string>)[field] = text; }
  else if (target === 'rule') { const r = d.rules[Number(id)]; if (!r || field !== 'text') throw bad('Unknown rule.'); if (text) r.text = text; else d.rules.splice(Number(id), 1); }
  else throw bad('Unknown part of the blueprint.');
  if (doc.outline?.approved) doc.outline.changes.push({ id: uid(4), at: now(), text: `Changed the blueprint (${target === 'sub' ? 'competency part' : target})` });
}
on('PATCH', '/api/courses/:id/design', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  applyDesignEdit(doc, String(b.target ?? ''), String(b.id ?? ''), String(b.field ?? ''), b.value);
  save(doc); return doc;
});
/* the shape of the blueprint: competencies and parts added or removed, weights evened out, new parts after a rename */
function designShape(doc: CourseDoc, text: string, fn: () => void) {
  if (!doc.design) throw bad('There is no blueprint yet.');
  try { fn(); } catch (e) { throw bad((e as Error).message); }
  if (doc.outline?.approved) doc.outline.changes.push({ id: uid(4), at: now(), text });
  save(doc); return doc;
}
on('POST', '/api/courses/:id/design/competency', async (p) => { const doc = course(p.id); return designShape(doc, 'Added a competency to the blueprint', () => addCompetency(doc)); });
on('DELETE', '/api/courses/:id/design/competency/:cid', async (p) => { const doc = course(p.id); const t = doc.design?.competencies.find((c) => c.id === p.cid)?.title ?? p.cid; return designShape(doc, `Removed the competency “${t}”`, () => removeCompetency(doc, p.cid)); });
on('POST', '/api/courses/:id/design/competency/:cid/part', async (p) => { const doc = course(p.id); return designShape(doc, 'Added a competency part', () => addPart(doc, p.cid)); });
on('DELETE', '/api/courses/:id/design/part/:sid', async (p) => { const doc = course(p.id); return designShape(doc, 'Removed a competency part', () => removePart(doc, p.sid)); });
on('POST', '/api/courses/:id/design/balance', async (p) => { const doc = course(p.id); return designShape(doc, 'Evened out the competency weights', () => normaliseWeights(doc.design!.competencies, true)); });
on('POST', '/api/courses/:id/design/competency/:cid/suggest-parts', async (p) => {
  const doc = course(p.id); if (!doc.design) throw bad('There is no blueprint yet.');
  try { await suggestParts(doc, p.cid); } catch (e) { throw bad((e as Error).message); }
  save(doc); return doc;
});
on('POST', '/api/courses/:id/design/competency/:cid/use-parts', async (p) => {
  const doc = course(p.id); const c = doc.design?.competencies.find((x) => x.id === p.cid);
  if (!c?.partsSuggestion) throw bad('There are no suggested parts to use.');
  const parts = c.partsSuggestion.parts;
  return designShape(doc, `New parts for the competency “${c.title}”`, () => useParts(doc, p.cid, parts));
});
on('POST', '/api/courses/:id/design/competency/:cid/parts-ok', async (p) => {
  const doc = course(p.id); const c = doc.design?.competencies.find((x) => x.id === p.cid); if (!c) throw bad('Unknown competency.');
  c.renamedFrom = undefined; c.partsSuggestion = undefined; save(doc); return doc;
});
on('POST', '/api/courses/:id/design/choice', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const c = doc.design?.choices.find((x) => x.id === b.choiceId); if (!c) throw bad('Unknown choice.');
  c.decided = b.option === 'curriculum' ? 'curriculum' : 'standard';
  save(doc); return doc;
});

/* step 3 */
on('POST', '/api/courses/:id/outline/generate', async (p, req) => {
  const doc = course(p.id); busy(doc, 'outline'); const b = await body(req);
  const notes = notesOf(doc, 'outline', b.notes);
  if (!doc.design) throw bad('Draft the blueprint first (step 2).');
  if (doc.design.choices.some((c) => !c.decided)) throw bad('Answer the open choices in step 2 first.');
  if (!doc.final.branches.some((x) => x.selected)) throw bad(`Pick the final assessment part first. Modules 7 to 11 each used one main part worth all ${doc.profile.finalPct} points.`);
  runJob(doc, { kind: 'outline', label: 'Planning the weeks', steps: ['Plan the topic of each week', 'Plan the items of each week', 'Add the final assessment week'] }, async (ctl) => { await generateOutline(doc, ctl, notes); ensureVideos(doc); });
  return doc;
});
on('POST', '/api/courses/:id/outline/move', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const f = findItem(doc, b.key); if (!f) throw bad('Unknown item.');
  const to = week(doc, String(b.week));
  editOutline(doc, f.week.week === to.week ? `Changed the order in week ${to.week}: “${f.item.title}”` : `Moved “${f.item.title}” from week ${f.week.week} to week ${to.week}`, f.item.key, () => {
    f.week.items = f.week.items.filter((i) => i.key !== f.item.key);
    // dropped at a place on the board: that place; sent to another week without a place (the week list): its place in the fixed order
    const at = Number(b.index);
    to.items.splice(Number.isFinite(at) && at < to.items.length ? Math.max(0, at) : insertIndex(to.items, f.item), 0, f.item);
  });
  return doc;
});
on('PATCH', '/api/courses/:id/outline/item/:key', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const f = findItem(doc, decodeURIComponent(p.key)); if (!f) throw bad('Unknown item.');
  const allowed: (keyof Item)[] = ['title', 'description', 'minutes', 'points', 'bloom', 'outcomes', 'mainCompetency', 'alsoCompetencies', 'cpmk', 'sources', 'job', 'concepts', 'position', 'followsPoll'];
  const patch: Partial<Item> = Object.fromEntries(Object.entries(b).filter(([k]) => allowed.includes(k as keyof Item)));
  // brief 07: a job from the item's own list, concepts of its week, a position only for a poll, "follows the poll" only for a forum
  if (patch.job !== undefined && !(JOBS[f.item.type] ?? []).includes(patch.job)) throw bad('This kind of item cannot do that job.');
  if (patch.concepts !== undefined) { const ids = (f.week.coreConcepts ?? []).map((c) => c.id); patch.concepts = (Array.isArray(patch.concepts) ? patch.concepts : []).map(String).filter((c) => ids.includes(c)); }
  if (patch.position !== undefined) { if (f.item.type !== 'interactive_poll') throw bad('Only a poll comes before or after.'); patch.position = patch.position === 'before' ? 'before' : 'after'; }
  if (patch.followsPoll !== undefined) { if (f.item.type !== 'discussion_forum') throw bad('Only a forum can build on the poll.'); patch.followsPoll = patch.followsPoll === true; }
  if (!Object.keys(patch).length) throw bad('Nothing to change.');
  editOutline(doc, `Edited “${f.item.title}” (${Object.keys(patch).join(', ')})`, f.item.key, () => { Object.assign(f.item, patch); });
  return doc;
});
/** A week's core concepts and what to know first (brief 07); the lecturer may also change the title and the question. */
on('PATCH', '/api/courses/:id/outline/week/:week', async (p, req) => {
  const doc = course(p.id); const w = week(doc, p.week); const b = await body(req);
  if (w.finalWeek) throw bad('The final week has no core concepts.');
  const changed: string[] = [];
  const next: Partial<Week> = {};
  if (typeof b.title === 'string' && b.title.trim()) { next.title = b.title.trim().slice(0, 140); changed.push('title'); }
  if (typeof b.question === 'string' && b.question.trim()) { next.question = b.question.trim().slice(0, 300); changed.push('question'); }
  if (Array.isArray(b.coreConcepts)) {
    const cs = b.coreConcepts.map((c: any) => ({ id: String(c?.id ?? ''), name: String(c?.name ?? '').trim().slice(0, 80), en: String(c?.en ?? '').trim().slice(0, 80), oneLine: String(c?.oneLine ?? '').trim().slice(0, 240) })).filter((c: { name: string }) => c.name).slice(0, 3);
    if (cs.length < 2) throw bad('A week has 2 or 3 core concepts.');
    // keep the ids items already point to; new rows get the next free id
    const used = new Set(cs.map((c: { id: string }) => c.id).filter((id: string) => /^K\d+$/.test(id)));
    let n = 1; for (const c of cs) if (!/^K\d+$/.test(c.id)) { while (used.has(`K${n}`)) n++; c.id = `K${n}`; used.add(c.id); }
    next.coreConcepts = cs.map((c: { id: string; name: string; en: string; oneLine: string }) => ({ id: c.id, name: c.name, ...(c.en ? { en: c.en } : {}), oneLine: c.oneLine }));
    changed.push('core concepts');
  }
  if (Array.isArray(b.prerequisites)) { next.prerequisites = b.prerequisites.map((x: unknown) => String(x ?? '').trim().slice(0, 200)).filter(Boolean).slice(0, 3); changed.push('what to know first'); }
  if (!changed.length) throw bad('Nothing to change.');
  editOutline(doc, `Week ${w.week}: changed the ${changed.join(', ')}`, undefined, () => {
    Object.assign(w, next);
    // items keep only concepts that still exist
    if (next.coreConcepts) { const ids = next.coreConcepts.map((c) => c.id); for (const it of w.items) if (it.concepts) it.concepts = it.concepts.filter((c) => ids.includes(c)); }
  });
  return doc;
});
on('POST', '/api/courses/:id/outline/item', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const w = week(doc, String(b.week));
  if (w.finalWeek) throw bad('The last week holds only the final assessment. Choose its parts with “Final assessment parts” in that week.');
  const type = b.type as ItemType;
  if (!ITEM_TYPE_IDS.includes(type)) throw bad('Unknown kind of item.');
  if (type === 'week_overview' && w.items.some((i) => i.type === 'week_overview')) throw bad('This week already has an overview.');
  const key = type === 'video_lecture' ? videoKey(doc, w) : type === 'week_overview' ? `${w.week}.0` : `${w.week}.${w.items.length + 1}x${uid(2)}`;
  const label = type === 'video_lecture' ? 'New video' : type === 'week_overview' ? (doc.language === 'id-ID' ? `Pengantar minggu ${w.week}` : `Week ${w.week} overview`) : 'New item';
  editOutline(doc, `Added a new item to week ${w.week}`, key, () => {
    const it: Item = { key, type, title: String(b.title ?? '').trim().slice(0, 140) || label, minutes: type === 'week_overview' ? 5 : 30, points: 0, bloom: type === 'week_overview' ? 'Remember' : 'Understand', cpmk: doc.design?.cpmk[0]?.id ?? '', mainCompetency: w.competencies[0] ?? '', alsoCompetencies: [],
      outcomes: type === 'week_overview' ? [doc.language === 'id-ID' ? 'Menyebutkan pertanyaan, konsep inti dan kegiatan minggu ini' : 'Name the question, core concepts and activities of this week'] : [], description: '', sources: [], ...(type === 'week_overview' ? { job: 'overview' as const } : {}) };
    w.items.splice(insertIndex(w.items, it), 0, it); // brief 07: in its place in the fixed order
    fitBudget(w.items, w.budget);
  });
  ensureVideos(doc);
  return { doc, key };
});
/** What a new item could be: the AI suggests its title, text, outcomes, level, time, competencies and sources. */
on('POST', '/api/courses/:id/outline/item/:key/suggest', async (p) => {
  const doc = course(p.id); const f = findItem(doc, decodeURIComponent(p.key)); if (!f) throw bad('Unknown item.');
  if (f.week.finalWeek) throw bad('Final-assessment parts are set up in step 7.');
  try { await suggestItem(doc, f.week.week, f.item.key); } catch (e) { throw bad(`The suggestion could not be made: ${(e as Error).message}`); }
  save(doc); return doc;
});
on('POST', '/api/courses/:id/outline/item/:key/use-suggestion', async (p) => {
  const doc = course(p.id); const f = findItem(doc, decodeURIComponent(p.key)); if (!f) throw bad('Unknown item.');
  editOutline(doc, `Used the suggestion for “${doc.outline?.itemSuggestions?.[f.item.key]?.title ?? f.item.title}”`, f.item.key, () => { try { applyItemSuggestion(doc, f.item); } catch (e) { throw bad((e as Error).message); } fitBudget(f.week.items, f.week.budget); });
  ensureVideos(doc);
  return doc;
});
on('POST', '/api/courses/:id/outline/item/:key/drop-suggestion', async (p) => {
  const doc = course(p.id); const k = decodeURIComponent(p.key);
  if (doc.outline?.itemSuggestions) delete doc.outline.itemSuggestions[k];
  save(doc); return doc;
});
on('DELETE', '/api/courses/:id/outline/item/:key', async (p) => {
  const doc = course(p.id); const f = findItem(doc, decodeURIComponent(p.key)); if (!f) throw bad('Unknown item.');
  editOutline(doc, `Removed “${f.item.title}”`, undefined, () => { f.week.items = f.week.items.filter((i) => i.key !== f.item.key); });
  doc.videos = doc.videos.filter((v) => v.itemKey !== f.item.key);
  return doc;
});
on('POST', '/api/courses/:id/outline/undo', async (p) => {
  const doc = course(p.id); const o = doc.outline; const prev = o?.history.pop();
  if (!o || !prev) throw bad('Nothing to undo.');
  o.weeks = JSON.parse(prev); o.changes.pop(); if (o.draft > 0) o.draft -= 1;
  // Final-assessment parts follow the restored week 8 (which parts are on, and their points).
  const w8 = o.weeks.find((w) => w.finalWeek);
  if (w8) for (const br of doc.final.branches) { const it = w8.items.find((i) => i.type === br.kind); br.selected = Boolean(it); if (it) br.points = it.points; }
  save(doc); return doc;
});
on('GET', '/api/courses/:id/outline/checks', async (p) => outlineChecks(course(p.id)));
on('POST', '/api/courses/:id/outline/approve', async (p) => {
  const doc = course(p.id); const o = doc.outline; if (!o) throw bad('There is no outline yet.');
  const blocking = outlineChecks(doc).filter((c) => c.level === 'fix');
  if (blocking.length) throw bad(`Fix these first: ${blocking.map((c) => c.name).join('; ')}.`);
  const version = (o.approved?.version ?? 0) + 1;
  o.approved = { version, at: now(), hash: outlineHash(doc), weeksJson: JSON.stringify(o.weeks) };
  o.changes = []; o.draft = 0;
  doc.decisions.push({ id: uid(4), gate: 'outline', at: now(), note: `Outline version ${version} approved`, version });
  ensureVideos(doc);
  save(doc); return doc;
});

/* step 5 */
on('POST', '/api/courses/:id/content/:week/generate', async (p, req) => {
  const doc = course(p.id); requireApprovedOutline(doc); const w = week(doc, p.week); const b = await body(req);
  const tips = notesOf(doc, 'content', b.tips);
  if (w.finalWeek) throw bad('The final week has no materials to write.');
  busy(doc, `content-${w.week}`);
  if (isRunning(doc, 'content-all')) throw bad('All weeks are being written right now, one after another. Wait until that run has finished.');
  const first = Math.min(...(doc.outline!.weeks.filter((x) => !x.finalWeek).map((x) => x.week)));
  if (w.week !== first && doc.content[first]?.state !== 'APPROVED') throw bad(`Approve week ${first} first. It is the example the other weeks follow.`);
  doc.content[w.week] = { ...(doc.content[w.week] ?? { items: {} }), state: 'GENERATING', error: undefined };
  runJob(doc, { kind: `content-${w.week}`, label: `Writing week ${w.week} materials`, steps: ['Read the approved outline for this week', 'Write each item', 'Run the automatic checks', 'Second review by the assistant'] },
    (ctl) => generateWeekContent(doc, w.week, ctl, undefined, tips),
    (msg) => { doc.content[w.week].state = 'FAILED'; doc.content[w.week].error = msg; });
  return doc;
});
on('POST', '/api/courses/:id/content/:week/approve', async (p) => {
  const doc = course(p.id); const cw = doc.content[p.week]; if (!cw || !Object.keys(cw.items).length) throw bad('This week has nothing written yet.');
  cw.checks = contentChecks(doc, Number(p.week));
  const blocking = cw.checks.filter((c) => c.level === 'fix');
  if (blocking.length) { save(doc); throw bad(`Fix these first: ${blocking.map((c) => c.name).join('; ')}. Edit or rewrite the items named in the quality check.`); }
  cw.state = 'APPROVED'; cw.approvedAt = now();
  // the week's glossary terms join the course term list, so later weeks, quizzes and subtitles use the same words
  addGlossaryTerms(doc, Number(p.week));
  const first = Math.min(...(doc.outline!.weeks.filter((x) => !x.finalWeek).map((x) => x.week)));
  if (Number(p.week) === first && !doc.decisions.some((d) => d.gate === 'sample_week')) doc.decisions.push({ id: uid(4), gate: 'sample_week', at: now(), note: `Week ${first} approved as the example week` });
  save(doc); return doc;
});
on('POST', '/api/courses/:id/content/:week/check', async (p) => {
  const doc = course(p.id); const cw = doc.content[p.week]; if (!cw) throw bad('Nothing written yet.');
  cw.checks = contentChecks(doc, Number(p.week)); save(doc); return doc;
});
on('POST', '/api/courses/:id/content/:week/changes', async (p) => {
  const doc = course(p.id); const cw = doc.content[p.week]; if (!cw) throw bad('Nothing written yet.');
  cw.state = 'CHANGES_REQUESTED'; save(doc); return doc;
});
on('POST', '/api/courses/:id/content/:week/item/:key/rewrite', async (p) => {
  const doc = course(p.id); requireApprovedOutline(doc); const w = week(doc, p.week); const key = decodeURIComponent(p.key);
  busy(doc, `content-${w.week}`);
  if (!doc.content[w.week]?.items[key]) throw bad('Write the week first.');
  const title = w.items.find((i) => i.key === key)?.title ?? key;
  runJob(doc, { kind: `content-${w.week}`, label: `Rewriting “${title}”`, steps: ['Write the item again', 'Run the checks and the second review'] },
    (ctl) => rewriteItem(doc, w.week, key, ctl));
  return doc;
});
/** "Make the language simpler": polish the wording again with the sentences the second review found hard (brief 01). */
on('POST', '/api/courses/:id/content/:week/item/:key/simplify', async (p) => {
  const doc = course(p.id); requireApprovedOutline(doc); const w = week(doc, p.week); const key = decodeURIComponent(p.key);
  busy(doc, `content-${w.week}`);
  if (!doc.content[w.week]?.items[key]) throw bad('Write the week first.');
  const title = w.items.find((i) => i.key === key)?.title ?? key;
  runJob(doc, { kind: `content-${w.week}`, label: `Making “${title}” simpler to read`, steps: ['Edit the wording', 'Check that every fact is unchanged'] },
    async (ctl) => { await simplifyItem(doc, w.week, key, ctl); });
  return doc;
});
/** Remove one picture of a reading (brief 02 §3.6). */
on('DELETE', '/api/courses/:id/content/:week/item/:key/figure/:n', async (p) => {
  const doc = course(p.id); const w = week(doc, p.week); busy(doc, `content-${w.week}`);
  try { removeFigure(doc, w.week, decodeURIComponent(p.key), Number(p.n)); } catch (e) { throw bad((e as Error).message); }
  save(doc); return doc;
});
/** Draw the pictures of a reading again: one text call, no image AI (brief 02 §3.6). */
on('POST', '/api/courses/:id/content/:week/item/:key/figures', async (p) => {
  const doc = course(p.id); requireApprovedOutline(doc); const w = week(doc, p.week); const key = decodeURIComponent(p.key);
  busy(doc, `content-${w.week}`);
  if (!doc.content[w.week]?.items[key]) throw bad('Write the week first.');
  runJob(doc, { kind: `content-${w.week}`, label: 'Drawing the pictures of the reading again', steps: ['Choose and draw the pictures', 'Run the checks'] },
    (ctl) => redrawFigures(doc, w.week, key, ctl));
  return doc;
});
/** Replace long dashes with commas in one item (body.key) or in the whole week. No AI. */
on('POST', '/api/courses/:id/content/:week/fix-dashes', async (p, req) => {
  const doc = course(p.id); const w = week(doc, p.week); const b = await body(req);
  if (!doc.content[w.week]) throw bad('Nothing written yet.');
  busy(doc, `content-${w.week}`);
  fixWeekDashes(doc, w.week, b.key ? String(b.key) : undefined);
  save(doc); return doc;
});
/** The course term list (brief 01): one term per concept, used by every writer, the quizzes and the subtitles. */
on('PUT', '/api/courses/:id/terms', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  doc.terms = cleanTerms(b.terms, doc.weeksCount);
  for (const [wk, cw] of Object.entries(doc.content)) if (cw && Object.keys(cw.items).length) cw.checks = contentChecks(doc, Number(wk));
  save(doc); return doc;
});
/** The most student words in one week (brief 07): the "week_words" check uses it. */
on('PUT', '/api/courses/:id/max-week-words', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  doc.profile.maxWeekWords = clampInt(b.words, 1000, 6000);
  for (const [wk, cw] of Object.entries(doc.content)) if (cw && Object.keys(cw.items).length) cw.checks = contentChecks(doc, Number(wk));
  save(doc); return doc;
});
/** The course start page "Mulai di sini" (brief 07): written after the outline is approved, read and approved by the lecturer. */
on('POST', '/api/courses/:id/course-overview/generate', async (p) => {
  const doc = course(p.id); requireApprovedOutline(doc); busy(doc, 'course-overview');
  doc.courseOverview = { ...(doc.courseOverview ?? { markdown: '', words: 0, generatedAt: now() }), state: 'GENERATING', error: undefined, approvedAt: undefined };
  runJob(doc, { kind: 'course-overview', label: 'Writing the course start page', steps: ['Write what the module is for', 'Add the week map, how each part works, the final and the time'] },
    (ctl) => generateCourseOverview(doc, ctl),
    (msg) => { doc.courseOverview = { ...(doc.courseOverview ?? { markdown: '', words: 0, generatedAt: now() }), state: 'FAILED', error: msg }; });
  return doc;
});
on('PATCH', '/api/courses/:id/course-overview', async (p, req) => {
  const doc = course(p.id); const b = await body(req); const co = doc.courseOverview;
  if (!co?.markdown) throw bad('The start page has not been written yet.');
  co.markdown = String(b.markdown ?? co.markdown); co.words = co.markdown.split(/\s+/).filter(Boolean).length; co.generatedAt = now();
  co.checks = courseOverviewChecks(doc, co.markdown); co.state = 'IN_REVIEW'; co.approvedAt = undefined;
  save(doc); return doc;
});
on('POST', '/api/courses/:id/course-overview/approve', async (p) => {
  const doc = course(p.id); const co = doc.courseOverview;
  if (!co?.markdown) throw bad('The start page has not been written yet.');
  co.checks = courseOverviewChecks(doc, co.markdown);
  const fix = co.checks.filter((c) => c.level === 'fix');
  if (fix.length) { save(doc); throw bad(`Fix these first: ${fix.map((c) => `${c.name} (${c.detail})`).join('; ')}`); }
  co.state = 'APPROVED'; co.approvedAt = now();
  save(doc); return doc;
});
on('PATCH', '/api/courses/:id/content/:week/item/:key', async (p, req) => {
  const doc = course(p.id); const cw = doc.content[p.week]; const b = await body(req);
  const it = cw?.items[decodeURIComponent(p.key)]; if (!it) throw bad('This item has not been written yet.');
  it.markdown = String(b.markdown ?? it.markdown); it.words = it.markdown.split(/\s+/).length; it.generatedAt = now();
  it.polish = undefined; // the lecturer's own text now (the last polish no longer applies)
  const type = findItem(doc, decodeURIComponent(p.key))?.item.type;
  if (type === 'interactive_poll') it.poll = pollDocFromMarkdown(it.markdown, it.poll); // the poll data follows the lecturer's edit (brief 06)
  if (type === 'discussion_forum') it.replyPrompt = currentReplyPrompt(it.markdown);
  cw.checks = contentChecks(doc, Number(p.week));
  if (cw.state === 'APPROVED') cw.state = 'IN_REVIEW';
  save(doc); return doc;
});

/* step 6 */
/* step 6: videos */
const CASE_LOOK_IDS = ['scene', 'motion', 'world3d', 'blocks', 'whiteboard'];
const video = (doc: CourseDoc, vid: string) => { const v = doc.videos.find((x) => x.id === vid); if (!v) throw bad('Unknown video.'); return v; };
const slideOf = (v: VideoDoc, n: string | number) => { const s = v.slides.find((x) => x.n === Number(n)); if (!s) throw bad('Unknown slide.'); return s; };
/** Keep the editor preview pages current after any change (designed look only; cheap). */
const refreshHtml = (doc: CourseDoc, v: VideoDoc) => { if ((styleOf(doc, v).mode === 'html' || v.slides.some((s) => s.block === 'case')) && v.slides.length) writeHtml(doc, v); };

on('POST', '/api/courses/:id/videos/:vid/storyboard', async (p) => {
  const doc = course(p.id); requireApprovedOutline(doc); const v = video(doc, p.vid);
  busy(doc, `video-${v.id}`);
  resetFrom(v, 'storyboard'); v.steps.storyboard = 'RUNNING'; v.error = undefined;
  runJob(doc, { kind: `video-${v.id}`, label: `Video ${v.id.slice(1)}: planning the video`, steps: ['Write the slides and what the lecturer says', 'Check the plan', 'Recommend looks, files and a worked example'] },
    async (ctl) => { await makeStoryboard(doc, v, ctl); ctl.step(1); refreshHtml(doc, v); save(doc); ctl.step(2); await planVideo(doc, v).catch(() => undefined); v.steps.storyboard = 'DONE'; v.steps.check = 'WAITING'; },
    (msg) => { v.steps.storyboard = 'FAILED'; v.error = msg; });
  return doc;
});

on('PATCH', '/api/courses/:id/videos/:vid/slide/:n', async (p, req) => {
  const doc = course(p.id); const v = video(doc, p.vid); const s = slideOf(v, p.n); const b = await body(req);
  const style = styleOf(doc, v);
  const textChanged = (typeof b.title === 'string' && b.title !== s.title) || (b.bullets !== undefined && JSON.stringify(b.bullets) !== JSON.stringify(s.bullets));
  const spoken = typeof b.narration === 'string' && b.narration !== s.narration;
  if (typeof b.title === 'string') s.title = b.title.slice(0, 120);
  if (Array.isArray(b.bullets)) s.bullets = b.bullets.map(String).map((x: string) => x.trim()).filter(Boolean).slice(0, 4);
  if (typeof b.narration === 'string') s.narration = b.narration;
  if (b.layout !== undefined) s.layout = b.layout;
  if (Array.isArray(b.items)) s.items = b.items.slice(0, 4).map((it: any) => ({ icon: String(it?.icon ?? 'lightbulb'), title: String(it?.title ?? ''), text: String(it?.text ?? '') }));
  if (b.stat !== undefined) s.stat = b.stat?.value || b.stat?.label ? { value: String(b.stat.value ?? ''), label: String(b.stat.label ?? '') } : undefined;
  for (const k of ['chart', 'table', 'formula', 'trap', 'eyebrow', 'frameworkId', 'figureSourceId'] as const) if (b[k] !== undefined) (s as unknown as Record<string, unknown>)[k] = b[k] ?? undefined;
  if (b.diagram !== undefined) { if (b.diagram) applyDesign(s, { diagram: b.diagram }); else s.diagram = undefined; }
  // the look of a worked example applies to all of its scenes
  if (CASE_LOOK_IDS.includes(b.caseLook) && s.block === 'case') {
    let a = v.slides.indexOf(s); let z = a;
    while (a > 0 && v.slides[a - 1].block === 'case') a--;
    while (z < v.slides.length - 1 && v.slides[z + 1].block === 'case') z++;
    for (const x of v.slides.slice(a, z + 1)) x.caseLook = b.caseLook;
  }
  if (b.layout !== undefined && ['framework', 'figure', 'hub', 'evidence', 'trap', 'race', 'world3d', 'formula', 'table'].includes(b.layout) && s.avatar?.recommended) s.avatar = { ...s.avatar, side: 'none' };
  if (b.avatar) {
    const cur = s.avatar ?? { side: 'none', frame: 'waist', pose: 'explain_one', recommended: true };
    s.avatar = { side: ['left', 'right', 'none'].includes(b.avatar.side) ? b.avatar.side : cur.side, frame: b.avatar.frame === 'bust' ? 'bust' : b.avatar.frame === 'waist' ? 'waist' : cur.frame, pose: String(b.avatar.pose ?? cur.pose), recommended: false };
  }
  // Pictures only need remaking in the illustrated look, and only when their words changed.
  if (textChanged && style.mode === 'image') { s.imageUrl = undefined; if (v.steps.slides === 'DONE') v.steps.slides = 'NOT_STARTED'; }
  if (spoken) { s.audioUrl = undefined; s.audioSec = undefined; s.subtitle = undefined; s.voiceId = undefined; s.times = undefined; s.sound = undefined; s.spoken = undefined; if (v.steps.voice === 'DONE') v.steps.voice = 'NOT_STARTED'; }
  if (v.videoUrl) invalidateRender(v);
  v.checks = storyboardChecks(doc, v);
  refreshHtml(doc, v);
  save(doc); return doc;
});

/** Add a slide after slide n (empty concept slide) or duplicate it. */
on('POST', '/api/courses/:id/videos/:vid/slides', async (p, req) => {
  const doc = course(p.id); const v = video(doc, p.vid); const b = await body(req);
  const after = Number(b.after ?? v.slides.length);
  const src = b.duplicate ? slideOf(v, after) : null;
  const fresh: Slide = src ? { ...structuredClone(src), imageUrl: undefined, audioUrl: undefined, audioSec: undefined, subtitle: undefined, voiceId: undefined, times: undefined, sound: undefined, spoken: undefined, htmlUrl: undefined }
    : { n: 0, kind: 'concept', title: 'New slide', bullets: ['First point'], narration: 'Write what the lecturer says on this slide.', teachingJob: 'Added by the lecturer.', layout: 'bullets', avatar: { side: 'right', frame: 'waist', pose: 'explain_one', recommended: false } };
  const order = [...v.slides]; order.splice(after, 0, fresh);
  renumber(doc, v, order);
  if (v.videoUrl) invalidateRender(v);
  v.checks = storyboardChecks(doc, v); refreshHtml(doc, v);
  save(doc); return doc;
});
on('DELETE', '/api/courses/:id/videos/:vid/slide/:n', async (p) => {
  const doc = course(p.id); const v = video(doc, p.vid); const s = slideOf(v, p.n);
  if (v.slides.length <= 2) throw bad('A video needs at least two slides.');
  renumber(doc, v, v.slides.filter((x) => x !== s));
  if (v.videoUrl) invalidateRender(v);
  v.checks = storyboardChecks(doc, v); refreshHtml(doc, v);
  save(doc); return doc;
});
on('POST', '/api/courses/:id/videos/:vid/move', async (p, req) => {
  const doc = course(p.id); const v = video(doc, p.vid); const b = await body(req);
  const s = slideOf(v, b.n); const to = Math.max(0, Math.min(v.slides.length - 1, Number(b.to) - 1));
  const order = v.slides.filter((x) => x !== s); order.splice(to, 0, s);
  renumber(doc, v, order);
  if (v.videoUrl) invalidateRender(v);
  refreshHtml(doc, v); save(doc); return doc;
});

/** Ask the assistant for (new) recommendations on the plan: files per slide, looks, style, worked example. */
on('POST', '/api/courses/:id/videos/:vid/plan', async (p) => {
  const doc = course(p.id); const v = video(doc, p.vid);
  if (!v.slides.length) throw bad('Write the video plan first.');
  busy(doc, `video-${v.id}`);
  runJob(doc, { kind: `video-${v.id}`, label: `Video ${v.id.slice(1)}: recommending looks, files and a worked example`, steps: ['Read the plan and your files'] }, async () => { await planVideo(doc, v); });
  return doc;
});
/**
 * Set up a video and run the free part at once: plan, recommendations, the chosen worked example and the slide pages.
 * The look, presenter and voice are saved before this through /video-style. Voice clips and AI pictures cost money
 * and wait for the lecturer's approval of the plan; with autoMake they start right after that approval.
 */
on('POST', '/api/courses/:id/videos/:vid/start', async (p, req) => {
  const doc = course(p.id); requireApprovedOutline(doc); const v = video(doc, p.vid); const b = await body(req);
  busy(doc, `video-${v.id}`);
  const caseLook = b.caseLook === 'none' ? 'none' : CASE_LOOK_IDS.includes(b.caseLook) ? b.caseLook : 'none';
  v.setup = { caseLook, caseFocus: typeof b.caseFocus === 'string' ? b.caseFocus.slice(0, 300) : undefined, caseId: typeof b.caseId === 'string' ? b.caseId.slice(0, 20) : undefined, autoMake: b.autoMake === true, at: now() };
  if (doc.videoStyle) doc.videoStyle.setupDone = true; else doc.videoStyle = { ...styleOf(doc), setupDone: true };
  resetFrom(v, 'storyboard'); v.steps.storyboard = 'RUNNING'; v.error = undefined;
  const steps = ['Write the scenes and what the lecturer says', 'Recommend looks and the files behind each scene', caseLook === 'none' ? 'No worked example' : 'Add the worked example', 'Lay out the slides'];
  runJob(doc, { kind: `video-${v.id}`, label: `Video ${v.id.slice(1)}: planning the video`, steps },
    async (ctl) => { await planFromSetup(doc, v, ctl); v.steps.storyboard = 'DONE'; v.steps.check = 'WAITING'; },
    (msg) => { v.steps.storyboard = 'FAILED'; v.error = msg; });
  save(doc); return doc;
});
/** Choose whether the video is made right after the plan is approved (it can be switched until then). */
on('PATCH', '/api/courses/:id/videos/:vid/setup', async (p, req) => {
  const doc = course(p.id); const v = video(doc, p.vid); const b = await body(req);
  v.setup = { caseLook: v.setup?.caseLook ?? 'none', caseFocus: v.setup?.caseFocus, caseId: v.setup?.caseId, autoMake: b.autoMake === true, at: v.setup?.at ?? now() };
  save(doc); return doc;
});
/**
 * Prices for the cost estimate. Text calls use what this course actually paid per call so far.
 * Voice, pictures and lip-sync are priced only when the lecturer has put the fal.ai rates in .env (no guessed prices).
 */
on('GET', '/api/courses/:id/video-prices', async (p) => {
  const doc = course(p.id);
  const rate = (k: string) => { const x = Number(ENV[k]); return Number.isFinite(x) && x > 0 ? x : null; };
  return {
    textPerCall: doc.usage.llmCalls ? doc.usage.llmCostUsd / doc.usage.llmCalls : null,
    voicePer1kChars: rate('RACIKILMU_PRICE_VOICE_PER_1K_CHARS'),
    imageEach: rate('RACIKILMU_PRICE_IMAGE'),
    lipSyncPerMin: rate('RACIKILMU_PRICE_LIPSYNC_PER_MIN'),
    spent: doc.usage,
  };
});
/** Use the assistant's recommended look for one slide. */
on('POST', '/api/courses/:id/videos/:vid/slide/:n/use-suggestion', async (p) => {
  const doc = course(p.id); const v = video(doc, p.vid); const s = slideOf(v, p.n);
  if (!s.suggest) throw bad('There is no recommendation for this slide.');
  const layout = s.suggest.layout; s.suggest = undefined; s.layout = layout;
  if (['framework', 'figure', 'hub'].includes(layout) && s.avatar?.recommended) s.avatar = { ...s.avatar, side: 'none' };
  if (v.videoUrl) invalidateRender(v);
  refreshHtml(doc, v); save(doc); return doc;
});

/** Insert a worked example (4-6 full-screen beats) after slide n. */
on('POST', '/api/courses/:id/videos/:vid/casesim', async (p, req) => {
  const doc = course(p.id); const v = video(doc, p.vid); const b = await body(req);
  if (!v.slides.length) throw bad('Plan the video first.');
  busy(doc, `video-${v.id}`);
  const after = Math.max(1, Math.min(v.slides.length, Number(b.after) || Math.ceil(v.slides.length * 0.6)));
  runJob(doc, { kind: `video-${v.id}`, label: `Video ${v.id.slice(1)}: adding a worked example`, steps: ['Find a real case in your references and plan the worked example', 'Check the numbers and add it'] }, async (ctl) => {
    const beats = await makeCaseSim(doc, v, String(b.focus ?? ''), CASE_LOOK_IDS.includes(b.look) ? b.look : 'scene', typeof b.caseId === 'string' ? b.caseId : undefined);
    ctl.step(1);
    const order = [...v.slides]; order.splice(after, 0, ...beats);
    renumber(doc, v, order);
    if (v.videoUrl) invalidateRender(v);
    v.checks = storyboardChecks(doc, v); refreshHtml(doc, v);
  });
  return doc;
});
/**
 * Look for real cases in the lecturer's own references for this video's worked example (one AI text call).
 * Every fact is checked word for word against the file; the result is listed for the lecturer to choose from.
 */
on('POST', '/api/courses/:id/videos/:vid/find-cases', async (p, req) => {
  const doc = course(p.id); const v = video(doc, p.vid); const b = await body(req);
  if (!doc.sources.some(citeable)) throw bad('Add your references first (your files, or web pages you tick after a web search): the real cases are looked for in them.');
  busy(doc, `video-${v.id}`);
  const focus = typeof b.focus === 'string' ? b.focus.slice(0, 300) : '';
  runJob(doc, { kind: `video-${v.id}`, label: `Video ${v.id.slice(1)}: looking for real cases in your references`, steps: ['Read your references and check every quote'] }, async () => {
    v.cases = await findRealCases(doc, v, focus);
  });
  return doc;
});
/** Which web search service is on and how many searches were made this month (shown next to the search buttons). */
on('GET', '/api/websearch', async () => webStatus());
/**
 * Search the web for real cases (2026-12-07): for a video's worked example (video: "V1A") or a week (week: 2).
 * Up to 4 searches; the pages are only listed for the lecturer. Nothing is used until the lecturer ticks it.
 */
on('POST', '/api/courses/:id/web-cases', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const st = webStatus(); if (!st.ready) throw bad(st.why ?? 'Web search is off.');
  const v = typeof b.video === 'string' && b.video ? video(doc, b.video) : undefined;
  const wk = v ? v.week : Number(b.week);
  const w = doc.outline?.weeks.find((x) => x.week === wk); if (!v && !w) throw bad('Unknown week.');
  const focus = typeof b.focus === 'string' ? b.focus.slice(0, 200).trim() : '';
  const topic = [v ? v.title : w!.title, focus].filter(Boolean).join(' ');
  const key = v ? `video:${v.id}` : `week:${wk}`;
  // what the video or week teaches helps the AI name fitting published cases (names are search words only)
  const item = v ? doc.outline?.weeks.flatMap((x) => x.items).find((i) => i.key === v.itemKey) : undefined;
  const about = (item ? [item.description, ...(item.outcomes ?? [])] : (w?.items ?? []).flatMap((i) => i.outcomes ?? [])).filter(Boolean).slice(0, 6).join(' / ').slice(0, 600);
  const named = (v?.cases?.suggestions ?? []).map((x) => ({ org: x.name, event: x.why, query: x.name }));
  busy(doc, 'web');
  runJob(doc, { kind: 'web', label: `Searching the web for real cases (${v ? `video ${v.id.slice(1)}` : `week ${wk}`})`, steps: ['Name published cases to look for, search the web and read the pages'] }, async () => {
    await findWebCases(doc, key, topic, named, { about });
  });
  return doc;
});
/**
 * The pages the lecturer ticked become references (text, link, date). For a video, the real-case finder then
 * reads them like any file and checks every quote and number word for word.
 */
on('POST', '/api/courses/:id/web-sources', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const key = String(b.key ?? ''); const ids: string[] = Array.isArray(b.ids) ? b.ids.map(String).slice(0, 10) : [];
  if (!doc.webFinds?.[key]) throw bad('Search the web first.');
  if (!ids.length) throw bad('Tick at least one page.');
  const v = key.startsWith('video:') ? video(doc, key.slice(6)) : undefined;
  busy(doc, 'web'); if (v) busy(doc, `video-${v.id}`);
  const focus = typeof b.focus === 'string' ? b.focus.slice(0, 300) : '';
  runJob(doc, { kind: v ? `video-${v.id}` : 'web', label: v ? `Video ${v.id.slice(1)}: looking for real cases in your references and ticked web pages` : 'Adding the ticked web pages to your references',
    steps: v ? ['Save the ticked pages as references', 'Read them and check every quote'] : ['Save the ticked pages as references'] }, async (ctl) => {
    const r = await admitWebPages(doc, key, ids);
    if (!r.added.length && r.skipped.length) throw new Error(`These pages have too little readable text to check: ${r.skipped.join('; ')}.`);
    if (v) { ctl.step(1); v.cases = await findRealCases(doc, v, focus); }
  });
  return doc;
});
/** Remove a whole case simulation block (all its beats). */
on('DELETE', '/api/courses/:id/videos/:vid/casesim/:n', async (p) => {
  const doc = course(p.id); const v = video(doc, p.vid); const s = slideOf(v, p.n);
  if (s.block !== 'case') throw bad('This scene is not part of a worked example.');
  let a = v.slides.indexOf(s); let z = a;
  while (a > 0 && v.slides[a - 1].block === 'case') a--;
  while (z < v.slides.length - 1 && v.slides[z + 1].block === 'case') z++;
  renumber(doc, v, v.slides.filter((_, i) => i < a || i > z));
  if (v.videoUrl) invalidateRender(v);
  v.checks = storyboardChecks(doc, v); refreshHtml(doc, v); save(doc); return doc;
});

/* framework register */
on('POST', '/api/courses/:id/frameworks/extract', async (p) => {
  const doc = course(p.id); busy(doc, 'frameworks');
  runJob(doc, { kind: 'frameworks', label: 'Finding the models your curriculum document teaches', steps: ['Look for your team’s framework list', 'Read the curriculum document'] }, async (ctl) => {
    const packs = importPacks(doc);
    ctl.step(1);
    if (!packs) await extractFrameworks(doc);
  });
  return doc;
});
on('PATCH', '/api/courses/:id/frameworks/:fw', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const f = (doc.frameworks ?? []).find((x) => x.id === p.fw); if (!f) throw bad('Unknown framework.');
  if (typeof b.verified === 'boolean') f.verified = b.verified;
  if (typeof b.name === 'string') f.name = b.name.slice(0, 90);
  if (typeof b.source === 'string') f.source = b.source.slice(0, 200);
  if (typeof b.layout === 'string') f.layout = b.layout;
  if (Array.isArray(b.elements)) { f.elements = b.elements.map((e: any) => ({ label: String(e.label ?? ''), en: e.en ? String(e.en) : undefined, group: e.group ? String(e.group) : undefined })).filter((e: { label: string }) => e.label); f.verified = typeof b.verified === 'boolean' ? b.verified : false; }
  for (const v of doc.videos) if (v.slides.some((s) => s.frameworkId === f.id)) { v.checks = storyboardChecks(doc, v); refreshHtml(doc, v); if (v.videoUrl) invalidateRender(v); }
  save(doc); return doc;
});
on('DELETE', '/api/courses/:id/frameworks/:fw', async (p) => {
  const doc = course(p.id);
  if ((doc.videos ?? []).some((v) => v.slides.some((s) => s.frameworkId === p.fw))) throw bad('A slide still uses this framework. Change that slide first.');
  doc.frameworks = (doc.frameworks ?? []).filter((x) => x.id !== p.fw); save(doc); return doc;
});

/** Put the presenter back where the app recommends (all slides). */
on('POST', '/api/courses/:id/videos/:vid/recommend', async (p) => {
  const doc = course(p.id); const v = video(doc, p.vid);
  recommendAvatars(v, styleOf(doc, v), true);
  if (v.videoUrl) invalidateRender(v);
  refreshHtml(doc, v); save(doc); return doc;
});
/** Let the assistant pick layouts and icons for every slide (designed look). */
on('POST', '/api/courses/:id/videos/:vid/design', async (p) => {
  const doc = course(p.id); const v = video(doc, p.vid); busy(doc, `video-${v.id}`);
  runJob(doc, { kind: `video-${v.id}`, label: `Video ${v.id.slice(1)}: designing the slides`, steps: ['Choose a layout and icons for each slide'] },
    async () => { await designSlides(doc, v, false); recommendAvatars(v, styleOf(doc, v)); refreshHtml(doc, v); if (v.videoUrl) invalidateRender(v); });
  return doc;
});

on('POST', '/api/courses/:id/videos/:vid/approve/:step', async (p) => {
  const doc = course(p.id); const v = video(doc, p.vid);
  if (p.step !== 'check' && p.step !== 'approve') throw bad('Only the plan and the finished video are approved by you.');
  if (v.steps[p.step] !== 'WAITING') throw bad('This step is not waiting for your approval.');
  if (p.step === 'check') {
    v.checks = storyboardChecks(doc, v);
    const fix = v.checks.filter((c) => c.level === 'fix');
    if (fix.length) { save(doc); throw bad(`Fix these first: ${fix.map((c) => `${c.name} (${c.detail})`).join('; ')}`); }
  }
  v.steps[p.step] = 'DONE';
  if (p.step === 'check') refreshHtml(doc, v);
  save(doc);
  // "Make it as soon as I approve" was chosen at set-up: this approval is the go-ahead for the paid steps
  if (p.step === 'check' && v.setup?.autoMake && !isRunning(doc, `video-${v.id}`)) { try { startMake(doc, v); } catch (e) { v.error = (e as Error).message; save(doc); } }
  return doc;
});
on('POST', '/api/courses/:id/videos/:vid/make', async (p) => {
  const doc = course(p.id); const v = video(doc, p.vid);
  if (v.steps.check !== 'DONE') throw bad('Approve the video plan first.');
  busy(doc, `video-${v.id}`);
  startMake(doc, v);
  return doc;
});
/** Make (or remake) a video whose plan is approved: slides, voice and subtitles, then the render. */
function startMake(doc: CourseDoc, v: VideoDoc) {
  v.error = undefined;
  const style = styleOf(doc, v);
  // check before anything paid runs: a presenter whose clips are not on this server would fail at the very end
  if (style.presenter !== 'none' && !presenterAvailable(style.presenter)) throw bad(`${PRESENTERS[style.presenter]?.name ?? 'The presenter'} cannot appear in videos made on this server (the presenter's video clips are not here). Open the Presenter tab and choose “No presenter”, then make the video again. Nothing was paid for.`);
  if (style.voice.kind === 'custom' && !customVoices().some((c) => c.id === style.voice.id)) throw bad('The chosen voice is not in the voice library any more. Choose another voice.');
  const labels = { slides: style.mode === 'html' ? 'Lay out the designed slides' : 'Make the slide pictures', voice: 'Record the voice and subtitles', assemble: 'Draw and put the video together' };
  const todo = ['slides', 'voice', 'assemble'] as const;
  runJob(doc, { kind: `video-${v.id}`, label: `Video ${v.id.slice(1)}: making the video`, steps: todo.map((t) => labels[t]) }, async (ctl) => {
    await mediaReady(); // after a restart, earlier slides and voice may still be coming back from storage
    for (const [i, s] of todo.entries()) {
      ctl.step(i); v.steps[s] = 'RUNNING'; save(doc);
      if (s === 'slides') await makeVisuals(doc, v, ctl);
      if (s === 'voice') await makeVoice(doc, v, ctl);
      if (s === 'assemble') await assemble(doc, v, ctl);
      v.steps[s] = 'DONE'; save(doc);
    }
    v.steps.approve = 'WAITING';
  }, (msg) => { for (const s of todo) if (v.steps[s] === 'RUNNING') v.steps[s] = 'FAILED'; v.error = msg; });
}
on('POST', '/api/courses/:id/videos/:vid/redo/:step', async (p) => {
  const doc = course(p.id); const v = video(doc, p.vid);
  busy(doc, `video-${v.id}`);
  if (!['slides', 'voice', 'assemble'].includes(p.step)) throw bad('Unknown step.');
  resetFrom(v, p.step as 'slides'); refreshHtml(doc, v); save(doc); return doc;
});

/* how the voice says a name (brief 03 §3.1): used in the spoken text only; slides and subtitles keep the true spelling */
on('PUT', '/api/courses/:id/pronunciation', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries((b.pronunciation ?? {}) as Record<string, unknown>)) { const a = k.trim().slice(0, 60); const t = String(v ?? '').trim().slice(0, 80); if (a && t) next[a] = t; }
  doc.pronunciation = next; save(doc); return doc;
});

/* video look: course-wide or for one video */
on('PATCH', '/api/courses/:id/video-style', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const target = b.videoId ? video(doc, b.videoId) : null;
  const before = styleOf(doc, target ?? undefined);
  const next: VideoStyle = { ...before, ...pickStyle(b.style ?? {}), subtitles: { ...before.subtitles, ...(b.style?.subtitles ?? {}) } };
  if (b.style?.overlays) next.overlays = b.style.overlays;
  next.setupDone = b.style?.setupDone ?? before.setupDone;
  if (target) target.style = b.resetToCourse ? undefined : next; else doc.videoStyle = next;
  const affected = target ? [target] : doc.videos.filter((v) => !v.style);
  for (const v of affected) {
    if (!v.slides.length) continue;
    if (before.presenter !== next.presenter) recommendAvatars(v, styleOf(doc, v));
    const look = (s: VideoStyle) => JSON.stringify({ ...s, setupDone: undefined });
    if (v.videoUrl && look(before) !== look(styleOf(doc, v))) invalidateRender(v);
    refreshHtml(doc, v);
  }
  save(doc); return doc;
});
function pickStyle(s: any): Partial<VideoStyle> {
  const o: Partial<VideoStyle> = {};
  if (s.mode === 'html' || s.mode === 'image') o.mode = s.mode;
  if (s.presenter === 'none' || PRESENTERS[s.presenter as PresenterId]) o.presenter = s.presenter;
  if (s.voice?.id && ['preset', 'generic', 'custom'].includes(s.voice.kind)) o.voice = { kind: s.voice.kind, id: String(s.voice.id), label: String(s.voice.label ?? s.voice.id) };
  if (typeof s.outro === 'boolean') o.outro = s.outro;
  if (typeof s.lipSync === 'boolean') o.lipSync = s.lipSync;
  if (s.theme && DESIGN_SYSTEMS_IDS.includes(s.theme.system) && PALETTE_IDS.includes(s.theme.palette) && ['calm', 'lively', 'still'].includes(s.theme.motion)) o.theme = { system: s.theme.system, palette: s.theme.palette, motion: s.theme.motion };
  return o;
}

/* pictures the lecturer adds (logos, badges) */
on('POST', '/api/courses/:id/assets', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const ext = String(b.ext ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) throw bad('Use a PNG, JPG or WebP picture.');
  const buf = Buffer.from(String(b.dataBase64 ?? ''), 'base64');
  if (!buf.length || buf.length > 8 * 1024 * 1024) throw bad('The picture must be smaller than 8 MB.');
  const id = `a${uid(4)}`; const dir = join(filesDir(doc.id), 'assets'); mkdirSync(dir, { recursive: true });
  const file = join(dir, `${id}.${ext}`); writeFileSync(file, buf);
  const sz = await assetSize(file);
  if (!sz.w) { rmSync(file, { force: true }); throw bad('This file could not be read as a picture.'); }
  doc.assets = [...(doc.assets ?? []), { id, label: String(b.label ?? 'My picture').slice(0, 60), url: fileUrl(doc.id, `assets/${id}.${ext}`), w: sz.w, h: sz.h, builtIn: false }];
  save(doc); return doc;
});
on('DELETE', '/api/courses/:id/assets/:asset', async (p) => {
  const doc = course(p.id);
  doc.assets = (doc.assets ?? []).filter((a) => a.id !== p.asset);
  const strip = (st?: VideoStyle) => { if (st) st.overlays = st.overlays.filter((o) => o.assetId !== p.asset); };
  strip(doc.videoStyle); doc.videos.forEach((v) => strip(v.style));
  save(doc); return doc;
});

/* studio library: presenters, voices, built-in logos (shared by all courses) */
on('GET', '/api/library', async () => libraryInfo());
on('POST', '/api/library/voices/preview', async (_, req) => {
  const b = await body(req);
  if (!b.id || !['preset', 'generic', 'custom'].includes(b.kind)) throw bad('Choose a voice.');
  try { return { url: await voicePreview({ kind: b.kind, id: String(b.id), label: String(b.label ?? b.id) }) }; }
  catch (e) { throw bad(b.kind === 'generic' ? 'This voice is not available right now. It was removed from the list.' : `The voice sample could not be made: ${(e as Error).message.slice(0, 160)}`); }
});
on('POST', '/api/library/voices/clone', async (_, req) => {
  const b = await body(req);
  if (b.consent !== true) throw bad('Confirm that you have the speaker’s permission to copy this voice.');
  const label = String(b.label ?? '').trim().slice(0, 50); if (!label) throw bad('Give the voice a name.');
  const raw = Buffer.from(String(b.audioBase64 ?? ''), 'base64');
  if (!raw.length || raw.length > 25 * 1024 * 1024) throw bad('Upload a recording smaller than 25 MB.');
  const dataUri = await prepareCloneAudio(raw, String(b.ext ?? 'mp3'));
  const r = await cloneVoice(dataUri, PREVIEW_TEXT);
  const cv: CustomVoice = { id: r.voiceId, label, createdAt: now() };
  addCustomVoice(cv);
  // Using the new voice once right away keeps it (MiniMax drops clones that are never used).
  try { await voicePreview({ kind: 'custom', id: cv.id, label }); } catch { /* the clone still exists; the preview can be retried */ }
  return libraryInfo();
});

/* step 7: weekly quizzes (round 9: settings and notes before writing, every question editable) */
on('POST', '/api/courses/:id/quizzes/:week/generate', async (p, req) => {
  const doc = course(p.id); requireApprovedOutline(doc); const w = week(doc, p.week); const b = await body(req);
  if (w.finalWeek) throw bad('The final week uses the final assessment, not a quiz.');
  busy(doc, `quiz-${w.week}`);
  const cs = doc.content[w.week]?.state;
  if (cs !== 'APPROVED' && cs !== 'IN_REVIEW') throw bad(`Write week ${w.week}'s materials first (step 5). The quiz is based on them.`);
  const settings = cleanSettings(b.settings ?? doc.quizzes[w.week]?.settings ?? doc.quizDefaults);
  if (b.allWeeks === true) doc.quizDefaults = settings;
  const notes = notesOf(doc, 'quiz', b.notes);
  doc.quizzes[w.week] = { ...(doc.quizzes[w.week] ?? { questions: [] }), state: 'GENERATING', error: undefined, settings };
  runJob(doc, { kind: `quiz-${w.week}`, label: `Writing the week ${w.week} quiz`, steps: ['Read the week materials', `Write ${settings.count} questions`, 'Check every answer independently'] },
    (ctl) => generateQuiz(doc, w.week, ctl, settings, notes), (msg) => { doc.quizzes[w.week].state = 'FAILED'; doc.quizzes[w.week].error = msg; });
  return doc;
});
on('POST', '/api/courses/:id/quizzes/:week/approve', async (p) => {
  const doc = course(p.id); const q = doc.quizzes[p.week]; if (!q?.questions.length) throw bad('This quiz is not written yet.');
  q.checks = quizChecksFor(doc, q.questions, { week: Number(p.week) }, q.settings, textStyle(doc));
  if (q.checks.some((c) => c.level === 'fix')) throw bad('Fix the questions marked "Fix this" first.');
  q.state = 'APPROVED'; q.approvedAt = now(); save(doc); return doc;
});

/** A set of questions: a week's quiz ("w3") or a final part that is an online quiz ("final-enrichment_assessment"). */
function bankOf(doc: CourseDoc, ref: string) {
  const m = ref.match(/^w(\d+)$/);
  if (m) {
    const w = week(doc, m[1]); const q = doc.quizzes[w.week]; if (!q?.questions) throw bad('This quiz is not written yet.');
    const settings = cleanSettings(q.settings ?? doc.quizDefaults);
    return { qs: q.questions, set: (x: Question[]) => { q.questions = x; }, job: `quiz-${w.week}`,
      bank: { title: `the week ${w.week} quiz ("${w.title}")`, material: weekMaterial(doc, w.week), competencies: w.competencies, idPrefix: `Q${w.week}.`, settings, week: w.week, refs: weekRefs(doc, w.week) },
      seed: () => { q.keyVersion = (q.keyVersion ?? 0) + 1; return `${doc.id}|w${w.week}|v${q.keyVersion}`; }, others: () => (quizContext(doc, { week: w.week }).others ?? []).map((o) => o.seq),
      check: () => quizChecksFor(doc, q.questions, { week: w.week }, q.settings, textStyle(doc)),
      changed: () => { if (q.state === 'APPROVED') { q.state = 'IN_REVIEW'; q.approvedAt = undefined; } q.checks = quizChecksFor(doc, q.questions, { week: w.week }, q.settings, textStyle(doc)); } };
  }
  const fm = ref.match(/^final-(\w+)$/);
  const br = fm ? doc.final.branches.find((x) => x.kind === fm[1]) : undefined;
  if (br?.questions) {
    const comps = doc.design?.competencies ?? []; const parts = comps.flatMap((c) => c.subs.map((s) => s.id));
    const settings = cleanSettings(br.quizSettings ?? { ...QUIZ_DEFAULTS, count: 20 });
    return { qs: br.questions, set: (x: Question[]) => { br.questions = x; }, job: 'final',
      bank: { title: `the final online quiz of the course "${doc.title}"`, material: courseMaterial(doc), competencies: parts.length ? parts : comps.map((c) => c.id), idPrefix: 'F.', settings, refs: weekRefs(doc) },
      seed: () => { br.keyVersion = (br.keyVersion ?? 0) + 1; return `${doc.id}|final-${br.kind}|v${br.keyVersion}`; }, others: () => (quizContext(doc, { finalKind: br.kind }).others ?? []).map((o) => o.seq),
      check: () => quizChecksFor(doc, br.questions ?? [], { finalKind: br.kind }, br.quizSettings, textStyle(doc)),
      changed: () => { if (br.state === 'APPROVED') br.state = 'IN_REVIEW'; br.edited = true; br.checks = finalChecks(br, textStyle(doc), doc); } };
  }
  throw bad('Unknown quiz.');
}
const nextQid = (qs: Question[], prefix: string) => `${prefix}${Math.max(0, ...qs.map((q) => Number(q.id.slice(prefix.length)) || 0)) + 1}`;
/** A question as the lecturer edited it, checked for shape (the content checks then flag what to look at). */
function editedQuestion(old: Question, b: any, competencies: string[], refs: MaterialRef[] = []): Question {
  const type: Question['type'] = ['mc', 'tf', 'multi'].includes(b.type) ? b.type : old.type;
  const opts = Array.isArray(b.options) ? b.options : old.options;
  const options = opts.slice(0, type === 'tf' ? 2 : 6).map((o: any, k: number) => ({ id: String.fromCharCode(65 + k), text: String(o?.text ?? '').slice(0, 400), correct: Boolean(o?.correct), ...(o?.why ? { why: String(o.why).slice(0, 400) } : {}), ...(o?.feedback ? { feedback: String(o.feedback).slice(0, 400) } : {}) }));
  const ref = typeof b.materialRef === 'string' ? matchRef(b.materialRef, refs) : undefined;
  return { ...old, type, options,
    ...(typeof b.materialRef === 'string' ? { materialRef: ref?.heading ?? '', materialWeek: ref?.week } : {}),
    text: typeof b.text === 'string' ? b.text.slice(0, 1500) : old.text,
    explanation: typeof b.explanation === 'string' ? b.explanation.slice(0, 1200) : old.explanation,
    difficulty: ['easy', 'medium', 'hard'].includes(b.difficulty) ? b.difficulty : old.difficulty,
    competency: competencies.includes(b.competency) ? b.competency : old.competency,
    edited: true, review: undefined };
}
on('PATCH', '/api/courses/:id/questions/:bank/:qid', async (p, req) => {
  const doc = course(p.id); const B = bankOf(doc, p.bank); busy(doc, B.job); const b = await body(req);
  const i = B.qs.findIndex((q) => q.id === p.qid); if (i < 0) throw bad('Unknown question.');
  B.qs[i] = editedQuestion(B.qs[i], b, B.bank.competencies, B.bank.refs);
  B.changed(); save(doc); return doc;
});
on('DELETE', '/api/courses/:id/questions/:bank/:qid', async (p) => {
  const doc = course(p.id); const B = bankOf(doc, p.bank); busy(doc, B.job);
  if (B.qs.length <= 1) throw bad('A quiz needs at least one question.');
  B.set(B.qs.filter((q) => q.id !== p.qid)); B.changed(); save(doc); return doc;
});
/** Add a question: an empty one to fill in, or one written by the AI (with the lecturer's note). */
on('POST', '/api/courses/:id/questions/:bank', async (p, req) => {
  const doc = course(p.id); const B = bankOf(doc, p.bank); busy(doc, B.job); const b = await body(req);
  const type: Question['type'] = ['mc', 'tf', 'multi'].includes(b.type) ? b.type : 'mc';
  const difficulty: Question['difficulty'] = ['easy', 'medium', 'hard'].includes(b.difficulty) ? b.difficulty : 'medium';
  if (b.mode !== 'ai') {
    const tf = doc.language === 'id-ID' ? ['Benar', 'Salah'] : ['True', 'False'];
    const options = type === 'tf' ? tf.map((t, k) => ({ id: String.fromCharCode(65 + k), text: t, correct: k === 0 })) : ['A', 'B', 'C', 'D'].map((id, k) => ({ id, text: '', correct: k === 0 }));
    B.qs.push({ id: nextQid(B.qs, B.bank.idPrefix), type, difficulty, bloom: 'Apply', competency: B.bank.competencies[0] ?? '', text: '', options, explanation: '', edited: true });
    B.changed(); save(doc); return doc;
  }
  const note = String(b.note ?? '').slice(0, 600);
  runJob(doc, { kind: B.job, label: 'Writing one more question', steps: ['Write the question', 'Check it independently'] }, async (ctl) => {
    const [q] = await writeQuestions(doc, B.bank, note, { count: 1, difficulty, type }, B.qs);
    q.id = nextQid(B.qs, B.bank.idPrefix); placeKey(q, bestLetter(B.qs));
    ctl.step(1); await reviewQuestions(doc, [q], B.bank.material).catch(() => undefined);
    B.qs.push(q); B.changed();
  });
  return doc;
});
on('POST', '/api/courses/:id/questions/:bank/:qid/rewrite', async (p, req) => {
  const doc = course(p.id); const B = bankOf(doc, p.bank); busy(doc, B.job); const b = await body(req);
  const q = B.qs.find((x) => x.id === p.qid); if (!q) throw bad('Unknown question.');
  const note = String(b.note ?? '').slice(0, 600);
  runJob(doc, { kind: B.job, label: `Rewriting question ${B.qs.indexOf(q) + 1}`, steps: ['Rewrite the question', 'Check it independently'] }, async (ctl) => {
    const flags = flagsOf(B.check(), q.id);
    const nq = await rewriteQuestion(doc, B.bank, q, note, [...flags, ...(q.review?.notes ?? [])]);
    ctl.step(1); await reviewQuestions(doc, [nq], B.bank.material).catch(() => undefined);
    const i = B.qs.findIndex((x) => x.id === q.id); if (i >= 0) B.qs[i] = nq; B.changed();
  });
  return doc;
});
/** Improve every question a check or the independent review flagged (questions the lecturer edited are kept). */
on('POST', '/api/courses/:id/questions/:bank/refine', async (p) => {
  const doc = course(p.id); const B = bankOf(doc, p.bank); busy(doc, B.job);
  const checks = B.check();
  // all true/false statements with the same answer: the last one is turned around (its correct answer becomes the other one)
  const tfs = B.qs.filter((q) => q.type === 'tf'); const tfSame = tfs.length >= 2 && tfs.every((q) => q.options[0]?.correct === tfs[0].options[0]?.correct);
  const turn = tfSame ? tfs.filter((q) => !q.edited).at(-1)?.id : undefined;
  const flagged = (q: Question) => [...flagsOf(checks, q.id).filter((n) => !/spread|mixed|as you asked/i.test(n)), ...(q.review?.notes ?? []), ...(q.review && !q.review.agrees ? ['the independent check chose another answer'] : []),
    ...(q.id === turn ? [`all true/false statements are ${tfs[0].options[0]?.correct ? 'true' : 'false'}: rewrite this statement so that its correct answer is "${tfs[0].options[0]?.correct ? q.options[1]?.text ?? 'false' : q.options[0]?.text ?? 'true'}"`] : [])];
  if (!B.qs.some((q) => !q.edited && flagged(q).length)) throw bad('No question needs improving. Questions you edited yourself are kept as they are.');
  runJob(doc, { kind: B.job, label: 'Improving the flagged questions', steps: ['Rewrite the flagged questions', 'Check them independently'] }, async (ctl) => {
    const changed = await refineQuestions(doc, B.bank, B.qs, flagged);
    ctl.step(1); await reviewQuestions(doc, B.qs.filter((q) => changed.includes(q.id)), B.bank.material).catch(() => undefined);
    B.changed();
  });
  return doc;
});
/** Move the correct answers to a new balanced sequence of their own (questions the lecturer edited stay where they are). */
on('POST', '/api/courses/:id/questions/:bank/shuffle', async (p) => {
  const doc = course(p.id); const B = bankOf(doc, p.bank); busy(doc, B.job);
  balanceKeys(B.qs, B.seed(), B.others()); B.changed(); save(doc); return doc;
});
/** Check every question again with the independent reviewer (after the lecturer's edits). */
on('POST', '/api/courses/:id/questions/:bank/review', async (p) => {
  const doc = course(p.id); const B = bankOf(doc, p.bank); busy(doc, B.job);
  runJob(doc, { kind: B.job, label: 'Checking every answer independently', steps: ['Solve every question without the key'] }, async () => {
    await reviewQuestions(doc, B.qs, B.bank.material); B.changed();
  });
  return doc;
});

/* step 7: the final assessment (round 9: every part shown, editable, created with notes) */
on('PATCH', '/api/courses/:id/final/:kind', async (p, req) => {
  const doc = course(p.id); const b = await body(req); const br = doc.final.branches.find((x) => x.kind === p.kind as FinalKind); if (!br) throw bad('Unknown part.');
  const was = `${br.selected}/${br.points}`;
  // what the part looks like and the lecturer's notes: used when the part is created (no outline change)
  if (typeof b.format === 'string') br.format = b.format.trim().slice(0, 160) || undefined;
  if (typeof b.notes === 'string') br.notes = b.notes.trim().slice(0, 1500) || undefined;
  if (b.quizSettings) br.quizSettings = cleanSettings(b.quizSettings, { ...QUIZ_DEFAULTS, count: 20 });
  // the lecturer's own edits of a created part
  let edited = false;
  if (typeof b.markdown === 'string') { br.markdown = b.markdown.slice(0, 60_000); edited = true; }
  if (typeof b.guide === 'string') { br.guide = b.guide.slice(0, 60_000); edited = true; }
  if (Array.isArray(b.rubric)) { br.rubric = b.rubric.slice(0, 10).map((r: any) => ({ criterion: String(r?.criterion ?? '').slice(0, 160), weight: Math.max(0, Number(r?.weight) || 0), levels: (Array.isArray(r?.levels) ? r.levels : []).slice(0, 5).map((l: unknown) => String(l ?? '').slice(0, 400)) })); edited = true; }
  if (typeof b.fileHandIn === 'boolean') br.fileHandIn = b.fileHandIn || undefined;
  if (b.timeAllowed !== undefined) br.timeAllowed = Number(b.timeAllowed) > 0 ? Math.min(300, Math.round(Number(b.timeAllowed))) : undefined;
  if (typeof b.guideNotes === 'string') { br.guideNotes = b.guideNotes.slice(0, 30_000); edited = true; }
  // the lecturer's edits of the marking spec: the guide is rendered from it again, and the marking test is out of date until it is run again
  if (Array.isArray(b.grading)) {
    const clean = cleanGradingEdit(b.grading, br.grading ?? []); if (clean) { br.grading = clean; br.guide = renderGuide(br, doc.language); edited = true; }
  }
  if (Array.isArray(b.outcomes)) { br.outcomes = b.outcomes.map((o: unknown) => String(o ?? '').trim()).filter(Boolean).slice(0, 5); edited = true; }
  if (edited) { br.edited = true; if (br.state === 'APPROVED') br.state = 'IN_REVIEW'; br.checks = finalChecks(br, textStyle(doc), doc); }
  const apply = () => {
    if (typeof b.selected === 'boolean') br.selected = b.selected;
    if (b.points !== undefined) br.points = Math.max(0, Number(b.points) || 0);
    // the first part chosen carries the whole final weight; a second one takes what is left
    else if (b.selected === true && !br.points) { const rest = Math.round((doc.profile.finalPct - doc.final.branches.filter((x) => x.selected && x !== br).reduce((s, x) => s + x.points, 0)) * 10) / 10; br.points = rest > 0 ? rest : 0; }
    if (b.selected === false) br.points = 0;
    syncFinalWeek(doc);
  };
  // After the outline is approved, a different set of parts or points changes week 8: record it so it is approved again.
  if (doc.outline?.approved && was !== `${typeof b.selected === 'boolean' ? b.selected : br.selected}/${b.points !== undefined ? Math.max(0, Number(b.points) || 0) : br.points}`) {
    editOutline(doc, `Final assessment: ${br.label} ${typeof b.selected === 'boolean' ? (b.selected ? 'switched on' : 'switched off') : `set to ${Number(b.points) || 0} points`}`, undefined, apply);
  } else apply();
  save(doc); return doc;
});
on('POST', '/api/courses/:id/final/generate', async (p, req) => {
  const doc = course(p.id); requireApprovedOutline(doc); busy(doc, 'final');
  const b0 = await body(req);
  const sel = doc.final.branches.filter((b) => b.selected);
  const total = sel.reduce((s, b) => s + b.points, 0);
  if (Math.abs(total - doc.profile.finalPct) > 0.01) throw bad(`The parts add up to ${total} points; they must add up to ${doc.profile.finalPct}.`);
  // notes, format and quiz settings from the "create" window, per part
  for (const [kind, o] of Object.entries((b0.parts ?? {}) as Record<string, any>)) {
    const br = sel.find((x) => x.kind === kind); if (!br || !o) continue;
    if (typeof o.notes === 'string') br.notes = o.notes.trim().slice(0, 1500) || undefined;
    if (typeof o.format === 'string') br.format = o.format.trim().slice(0, 160) || undefined;
    if (typeof o.fileHandIn === 'boolean') br.fileHandIn = o.fileHandIn || undefined;
    if (o.quizSettings) br.quizSettings = cleanSettings(o.quizSettings, { ...QUIZ_DEFAULTS, count: 20 });
  }
  // Default: only parts that do not exist yet. { kinds } (or { kind }) creates those parts again (unless approved).
  const want: string[] = Array.isArray(b0.kinds) ? b0.kinds : b0.kind ? [b0.kind] : [];
  const todo = want.length ? sel.filter((b) => want.includes(b.kind) && b.state !== 'APPROVED') : sel.filter((b) => !b.markdown);
  if (!todo.length) throw bad(want.length ? 'These parts are approved. They are kept as they are.' : 'Every chosen part is already created.');
  todo.forEach((b) => { b.state = 'GENERATING'; b.error = undefined; });
  runJob(doc, { kind: 'final', label: todo.length > 1 ? `Creating ${todo.length} final assessment parts` : `Creating the ${todo[0].label.toLowerCase()}`, steps: todo.map((b) => `Create the ${b.label.toLowerCase()}`) }, async (ctl) => {
    // one part failing does not stop the others
    const failed: string[] = [];
    for (const [i, b] of todo.entries()) {
      ctl.step(i);
      try { await generateFinalBranch(doc, b); } catch (e) { b.state = 'FAILED'; b.error = (e as Error).message; failed.push(b.label); }
      save(doc);
    }
    if (failed.length) throw new Error(`${failed.join(' and ')} could not be created. Try ${failed.length > 1 ? 'them' : 'it'} again.`);
  });
  return doc;
});
on('POST', '/api/courses/:id/final/:kind/test-marking', async (p) => {
  const doc = course(p.id); busy(doc, 'final'); const b = doc.final.branches.find((x) => x.kind === p.kind);
  if (!b?.markdown || !b.grading?.length) throw bad('Create this part first: it has no marking yet.');
  const spec = b.grading;
  runJob(doc, { kind: 'final', label: `Testing the marking of the ${b.label.toLowerCase()}`, steps: ['Write test answers', 'Mark them with this marking'] }, async (ctl) => {
    ctl.step(1); b.markingTest = await testMarking(doc, { ...b, grading: spec }); b.checks = finalChecks(b, textStyle(doc), doc); save(doc);
  });
  return doc;
});
on('POST', '/api/courses/:id/final/:kind/approve', async (p) => {
  const doc = course(p.id); const b = doc.final.branches.find((x) => x.kind === p.kind); if (!b?.markdown) throw bad('This part is not created yet.');
  b.checks = finalChecks(b, textStyle(doc), doc);
  if (b.checks.some((c) => c.level === 'fix')) throw bad('Fix the items marked "Fix this" first.');
  b.state = 'APPROVED'; save(doc); return doc;
});

/* assistant */
on('POST', '/api/courses/:id/assistant', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  const text = String(b.text ?? '').trim(); if (!text) throw bad('Type a question.');
  const scope = String(b.scope ?? 'course'); const scopeLabel = String(b.scopeLabel ?? 'The whole course');
  doc.assistant.push({ id: uid(4), role: 'user', text, scope, scopeLabel, at: now() });
  save(doc);
  const r = await assistantReply(doc, scope, text);
  // the question named a week: the answer is about that week
  const eff = r.scope; const effLabel = eff === scope ? scopeLabel : (() => { const w = doc.outline?.weeks.find((x) => `outline/week/${x.week}` === eff); return w ? `Week ${w.week} · ${w.title}` : scopeLabel; })();
  const msg: CourseDoc['assistant'][number] = { id: uid(4), role: 'assistant', text: r.reply, scope: eff, scopeLabel: effLabel, at: now() };
  const s = r.suggestion;
  const itemM = eff.match(/item\/([^/]+)/); const slideM = eff.match(/^video\/(\w+)\/slide\/(\d+)/);
  const weekM = eff.match(/^(?:outline|content)\/week\/(\d+)$/) ?? eff.match(/^quiz\/(\d+)$/);
  const bpM = eff.match(/^blueprint(?:\/(\w+)\/?(.*))?$/);
  const asText = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
  if (s?.value && s.field === 'course' && !itemM && !slideM && !weekM && !bpM) {
    try {
      const pl = typeof s.value === 'string' ? JSON.parse(s.value) : s.value;
      const lines = describeCoursePlan(doc, pl);
      if (lines.length) { msg.suggestion = { field: 'Course-wide change', before: `${doc.outline?.weeks.length ?? 0} weeks`, after: lines.join('\n'), why: s.why ?? '', status: 'proposed', patch: { kind: 'course' } }; (msg as { planJson?: string }).planJson = JSON.stringify(pl); }
    } catch { /* not a usable plan */ }
  } else if (s?.value && itemM && s.field === 'rewrite') {
    const f = findItem(doc, itemM[1]);
    if (f && doc.content[f.week.week]?.items[f.item.key]) msg.suggestion = { field: `Rewrite “${f.item.title}”`, before: 'The material as it is now', after: asText(s.value), why: s.why ?? '', status: 'proposed', patch: { kind: 'item_rewrite', key: f.item.key } };
  } else if (s?.value && weekM && (s.field === 'rewrite' || s.field === 'plan')) {
    const n = Number(weekM[1]); const w = doc.outline?.weeks.find((x) => x.week === n);
    if (w && s.field === 'rewrite') msg.suggestion = { field: `Rewrite all week ${n} materials`, before: doc.content[n] ? `${Object.keys(doc.content[n].items).length} written items` : 'Not written yet', after: asText(s.value), why: s.why ?? '', status: 'proposed', patch: { kind: 'week', week: n, field: 'rewrite' } };
    if (w && s.field === 'plan') {
      try {
        const pl = typeof s.value === 'string' ? JSON.parse(s.value) : s.value;
        const lines = [pl.title && `Title: ${pl.title}`, pl.question && `Question: ${pl.question}`, ...(pl.remove ?? []).map((k: string) => `Remove: ${w.items.find((i) => i.key === k)?.title ?? k}`), ...(pl.add ?? []).map((a: { type: string; title: string }) => `Add (${a.type.replace(/_/g, ' ')}): ${a.title}`), ...(pl.edit ?? []).map((e: { key: string; title?: string }) => `Change: ${w.items.find((i) => i.key === e.key)?.title ?? e.key}${e.title ? ` → ${e.title}` : ' (what it covers)'}`)].filter(Boolean);
        if (lines.length) msg.suggestion = { field: `Week ${n} plan`, before: `${w.title}: ${w.items.map((i) => i.title).join('; ')}`, after: lines.join('\n'), why: s.why ?? '', status: 'proposed', patch: { kind: 'week', week: n, field: 'plan' } };
        if (lines.length) (msg as { planJson?: string }).planJson = JSON.stringify(pl);
      } catch { /* not a usable plan */ }
    }
  } else if (s?.value && bpM && doc.design && (s.field === 'competencies' || s.field === 'parts')) {
    // a new shape for the blueprint: all competencies, or all parts of the selected one
    const target = bpM[1] ?? 'summary'; const id = bpM[2] ?? ''; const d = doc.design;
    try {
      const list = (typeof s.value === 'string' ? JSON.parse(s.value) : s.value) as { title?: string; weight?: number; subs?: { title?: string }[] }[];
      const ok = Array.isArray(list) && list.length > 0 && list.every((x) => x && typeof x.title === 'string');
      if (ok && s.field === 'competencies') {
        msg.suggestion = { field: `Competencies (${d.competencies.length} → ${list.length})`, before: d.competencies.map((c) => `${c.title} (${c.weight}%): ${c.subs.map((x) => x.title).join(', ')}`).join('\n'), after: list.map((c) => `${c.title}${c.weight ? ` (${c.weight}%)` : ''}: ${(c.subs ?? []).map((x) => x.title).join(', ')}`).join('\n'), why: s.why ?? '', status: 'proposed', patch: { kind: 'structure', what: 'competencies' } };
        (msg as { planJson?: string }).planJson = JSON.stringify(list);
      }
      const c = d.competencies.find((x) => x.id === id);
      if (ok && s.field === 'parts' && target === 'competency' && c) {
        msg.suggestion = { field: `Parts of “${c.title}”`, before: c.subs.map((x) => x.title).join('\n'), after: list.map((x) => x.title).join('\n'), why: s.why ?? '', status: 'proposed', patch: { kind: 'structure', what: 'parts', id } };
        (msg as { planJson?: string }).planJson = JSON.stringify(list);
      }
    } catch { /* not a usable list */ }
  } else if (s?.value && bpM && doc.design) {
    const target = bpM[1] ?? 'summary'; const id = bpM[2] ?? '';
    const part = designPart(doc, target, id);
    if (part && s.field in part.fields) msg.suggestion = { field: `${part.label}: ${s.field}`, before: part.fields[s.field], after: asText(s.value), why: s.why ?? '', status: 'proposed', patch: { kind: 'design', target: target as 'summary', id, field: s.field } };
  } else if (s?.value && itemM) {
    const f = findItem(doc, itemM[1]);
    const field = s.field === 'outcome' || s.field === 'outcomes' ? 'outcome' : s.field === 'title' ? 'title' : 'description';
    const index = field === 'outcome' ? Math.max(0, Math.min(Number(s.index) || 0, (f?.item.outcomes.length ?? 1) - 1)) : undefined;
    const before = !f ? '' : field === 'outcome' ? f.item.outcomes[index!] ?? '' : field === 'title' ? f.item.title : f.item.description;
    if (f) msg.suggestion = { field: field === 'outcome' ? `Outcome ${index! + 1}` : field === 'title' ? 'Title' : 'What it covers', before, after: s.value, why: s.why ?? '', status: 'proposed', patch: { kind: 'item', key: f.item.key, field, index } };
  } else if (s?.value && slideM) {
    const sl = doc.videos.find((v) => v.id === slideM[1])?.slides.find((x) => x.n === Number(slideM[2]));
    const field = s.field === 'title' ? 'title' : s.field === 'bullets' ? 'bullets' : s.field === 'design' || s.field === 'layout' ? 'design' : 'narration';
    let after = typeof s.value === 'string' ? s.value : JSON.stringify(s.value);
    if (field === 'design') { try { const d = JSON.parse(after); if (!d?.layout) throw new Error(); after = JSON.stringify(d); } catch { after = ''; } }
    const before = !sl ? '' : field === 'title' ? sl.title : field === 'bullets' ? sl.bullets.join('\n') : field === 'design' ? JSON.stringify({ layout: sl.layout, items: sl.items, chart: sl.chart, stat: sl.stat }) : sl.narration;
    if (sl && after) msg.suggestion = { field: `Slide ${sl.n} ${field === 'bullets' ? 'points' : field === 'design' ? 'layout' : field}`, before, after, why: s.why ?? '', status: 'proposed', patch: { kind: 'slide', video: slideM[1], n: sl.n, field } };
  } else if (s?.value && /^video\/\w+$/.test(scope) && s.field === 'theme') {
    const vid = scope.split('/')[1]; const v = doc.videos.find((x) => x.id === vid);
    try {
      const t = typeof s.value === 'string' ? JSON.parse(s.value) : s.value;
      if (v && DESIGN_SYSTEMS_IDS.includes(t.system) && PALETTE_IDS.includes(t.palette)) {
        const theme = { system: t.system, palette: t.palette, motion: ['calm', 'lively', 'still'].includes(t.motion) ? t.motion : 'lively' };
        msg.suggestion = { field: 'Video look (theme)', before: JSON.stringify(styleOf(doc, v).theme ?? DEFAULT_THEME), after: JSON.stringify(theme), why: s.why ?? '', status: 'proposed', patch: { kind: 'video', video: vid, field: 'theme' } };
      }
    } catch { /* not a usable theme */ }
  }
  doc.assistant.push(msg); doc.assistant = doc.assistant.slice(-80);
  save(doc); return doc;
});
on('POST', '/api/courses/:id/assistant/:msg/:action', async (p) => {
  const doc = course(p.id); const m = doc.assistant.find((x) => x.id === p.msg); if (!m?.suggestion) throw bad('Unknown suggestion.');
  if (p.action === 'dismiss') { m.suggestion.status = 'dismissed'; save(doc); return doc; }
  const pt = m.suggestion.patch;
  if (pt.kind === 'item_rewrite') {
    const f = findItem(doc, pt.key); if (!f) throw bad('That item no longer exists.');
    requireApprovedOutline(doc); busy(doc, `content-${f.week.week}`);
    if (!doc.content[f.week.week]?.items[f.item.key]) throw bad('Write the week first.');
    const instruction = m.suggestion.after;
    runJob(doc, { kind: `content-${f.week.week}`, label: `Rewriting “${f.item.title}”`, steps: ['Write the item again', 'Run the checks and the second review'] }, (ctl) => rewriteItem(doc, f.week.week, f.item.key, ctl, instruction));
  } else if (pt.kind === 'week' && pt.field === 'rewrite') {
    requireApprovedOutline(doc); const w = week(doc, String(pt.week)); busy(doc, `content-${w.week}`);
    const first = Math.min(...(doc.outline!.weeks.filter((x) => !x.finalWeek).map((x) => x.week)));
    if (!doc.content[w.week] && w.week !== first && doc.content[first]?.state !== 'APPROVED') throw bad(`Approve week ${first} first. It is the example the other weeks follow.`);
    const instruction = m.suggestion.after;
    doc.content[w.week] = { ...(doc.content[w.week] ?? { items: {} }), state: 'GENERATING', error: undefined };
    runJob(doc, { kind: `content-${w.week}`, label: `Rewriting week ${w.week} materials as you asked`, steps: ['Read the approved outline for this week', 'Write each item', 'Run the automatic checks', 'Second review by the assistant'] },
      (ctl) => generateWeekContent(doc, w.week, ctl, instruction),
      (msg2) => { doc.content[w.week].state = 'FAILED'; doc.content[w.week].error = msg2; });
  } else if (pt.kind === 'week') {
    const w = week(doc, String(pt.week)); const pl = JSON.parse((m as { planJson?: string }).planJson ?? '{}');
    editOutline(doc, `Applied the assistant's plan for week ${w.week}`, undefined, () => applyWeekPlan(doc, w, pl));
    ensureVideos(doc);
  } else if (pt.kind === 'course') {
    const pl = JSON.parse((m as { planJson?: string }).planJson ?? '{}');
    const plans = (Array.isArray(pl.weeks) ? pl.weeks : []).map((x: { week: number }) => ({ w: doc.outline?.weeks.find((y) => y.week === Number(x.week) && !y.finalWeek), x })).filter((p: { w?: unknown }) => p.w);
    if (plans.length) { editOutline(doc, `Applied the assistant's course-wide change (${plans.length} week${plans.length > 1 ? 's' : ''})`, undefined, () => { for (const p of plans) applyWeekPlan(doc, p.w, p.x); }); ensureVideos(doc); }
    for (const e of Array.isArray(pl.blueprint) ? pl.blueprint : []) { try { applyDesignEdit(doc, String(e.target), String(e.id ?? ''), String(e.field), e.value); } catch { /* a part that no longer exists is skipped */ } }
    const rw = pl.rewrite && Array.isArray(pl.rewrite.weeks) && pl.rewrite.instruction ? pl.rewrite : null;
    if (rw) startWriteWeeks(doc, rw.weeks.map(Number), String(rw.instruction), true);
  } else if (pt.kind === 'design') {
    applyDesignEdit(doc, pt.target, pt.id, pt.field, m.suggestion.after);
  } else if (pt.kind === 'structure') {
    const list = JSON.parse((m as { planJson?: string }).planJson ?? '[]');
    try { if (pt.what === 'competencies') setCompetencies(doc, list); else useParts(doc, pt.id ?? '', list); } catch (e) { throw bad((e as Error).message); }
    if (doc.outline?.approved) doc.outline.changes.push({ id: uid(4), at: now(), text: pt.what === 'competencies' ? 'Applied the assistant’s new competency list' : 'Applied the assistant’s new competency parts' });
  } else if (pt.kind === 'item') {
    const f = findItem(doc, pt.key); if (!f) throw bad('That item no longer exists.');
    editOutline(doc, `Applied the assistant's suggestion to “${f.item.title}”`, f.item.key, () => {
      if (pt.field === 'outcome') f.item.outcomes[pt.index ?? 0] = m.suggestion!.after;
      else if (pt.field === 'title') f.item.title = m.suggestion!.after;
      else f.item.description = m.suggestion!.after;
    });
  } else if (pt.kind === 'video') {
    const v = doc.videos.find((x) => x.id === pt.video); if (!v) throw bad('That video no longer exists.');
    const theme = JSON.parse(m.suggestion.after);
    if (v.style) v.style.theme = theme; else doc.videoStyle = { ...styleOf(doc, v), theme };
    for (const x of v.style ? [v] : doc.videos.filter((y) => !y.style)) { if (x.slides.length) writeHtml(doc, x); if (x.videoUrl) invalidateRender(x); }
  } else {
    const v = doc.videos.find((x) => x.id === pt.video); const s = v?.slides.find((x) => x.n === pt.n); if (!v || !s) throw bad('That slide no longer exists.');
    if (pt.field === 'design') { applyDesign(s, JSON.parse(m.suggestion.after)); if (s.avatar?.recommended) recommendAvatars(v, styleOf(doc, v)); }
    else if (pt.field === 'title') s.title = m.suggestion.after;
    else if (pt.field === 'bullets') s.bullets = m.suggestion.after.split(/\n+/).map((x) => x.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean).slice(0, 4);
    else { s.narration = m.suggestion.after; s.audioUrl = undefined; s.audioSec = undefined; s.subtitle = undefined; s.voiceId = undefined; s.times = undefined; s.sound = undefined; s.spoken = undefined; if (v.steps.voice === 'DONE') v.steps.voice = 'NOT_STARTED'; }
    if (pt.field !== 'narration' && pt.field !== 'design' && styleOf(doc, v).mode === 'image') { s.imageUrl = undefined; if (v.steps.slides === 'DONE') v.steps.slides = 'NOT_STARTED'; }
    if (v.videoUrl) invalidateRender(v);
    v.checks = storyboardChecks(doc, v);
    if (styleOf(doc, v).mode === 'html') writeHtml(doc, v);
  }
  m.suggestion.status = 'applied'; save(doc); return doc;
});

/* step 8 */
/* course settings the lecturer can change later */
on('PATCH', '/api/courses/:id/profile', async (p, req) => {
  const doc = course(p.id); const b = await body(req);
  if (Array.isArray(b.videoWeeks)) doc.profile.videoWeeks = b.videoWeeks.map(Number).filter((n: number) => n >= 1 && n < doc.weeksCount);
  save(doc); return doc;
});

/**
 * One-off repair for courses planned before the QA-1 fixes: tidy item titles and minutes,
 * drop reference ids that may not be cited, rebuild the week-8 items. Recorded as outline changes,
 * so the lecturer must approve the outline again.
 */
on('POST', '/api/courses/:id/repair', async (p, req) => {
  const doc = course(p.id); const b = await body(req); const o = doc.outline; if (!o) throw bad('There is no outline yet.');
  const ok = new Set(doc.sources.filter(citeable).map((s) => s.id));
  const keepApps: string[] = Array.isArray(b.keepApps) ? b.keepApps : [];
  editOutline(doc, 'Tidied the outline: titles, study minutes, citeable sources, interactive apps only where they fit, final-week items', undefined, () => {
    for (const w of o.weeks.filter((x) => !x.finalWeek)) {
      w.items = w.items.filter((i) => i.type !== 'embedded_interactive_app' || keepApps.includes(i.key));
      for (const i of w.items) {
        i.title = i.title.replace(/^\s*(video(\s+(pembelajaran|lecture))?|bagian|part)\s*[A-Z0-9]?\s*[:\u2013\u2014-]\s*/i, '').trim();
        i.sources = i.sources.filter((s) => ok.has(s));
      }
      fitBudget(w.items, w.budget);
    }
    syncFinalWeek(doc);
  });
  for (const v of doc.videos) { const it = findItem(doc, v.itemKey)?.item; if (it) v.title = it.title; }
  doc.videos = doc.videos.filter((v) => findItem(doc, v.itemKey));
  save(doc); return doc;
});

// brief 08: the pre-publish table, and the lecturer's "Looked at" ticks (name and time are stored with each tick)
on('GET', '/api/courses/:id/qc', async (p) => {
  const doc = course(p.id); const t0 = Date.now();
  if (stampExamples(doc)) save(doc); // where the examples come from, as machine metadata (brief 08)
  const rows = runQc(doc, listDocs()).map((r) => ({ ...r, key: ackKey(r), looked: r.level === 'check' ? doc.qcAck?.[ackKey(r)] ?? null : null }));
  return { at: new Date().toISOString(), ms: Date.now() - t0, rows };
});
on('POST', '/api/courses/:id/qc/ack', async (p, req) => {
  const doc = course(p.id); const b = await body(req) as { key?: string; by?: string; undo?: boolean };
  if (!b.key) throw bad('Which row?');
  const rows = runQc(doc, listDocs());
  const row = rows.find((r) => ackKey(r) === b.key);
  if (!row) throw bad('That row is not in the checks any more.');
  if (row.level === 'fix') throw bad('A “Fix this” row cannot be ticked. Fix the content instead.');
  doc.qcAck = { ...(doc.qcAck ?? {}) };
  if (b.undo) delete doc.qcAck[b.key];
  else { const by = String(b.by ?? '').trim().slice(0, 80); if (!by) throw bad('Write your name so the tick shows who looked.'); doc.qcAck[b.key] = { at: new Date().toISOString(), by }; }
  save(doc); return doc;
});
on('POST', '/api/courses/:id/export', async (p) => { const doc = course(p.id); buildExports(doc); save(doc); return doc; });
on('POST', '/api/courses/:id/send', async (p) => {
  const doc = course(p.id); const j = journey(doc);
  const missing = STEPS.filter((s) => s.id !== 'deliver' && j[s.id].state !== 'done');
  if (missing.length) throw bad(`Finish these steps first: ${missing.map((s) => `${s.n}. ${s.title}`).join('; ')}.`);
  doc.decisions.push({ id: uid(4), gate: 'review', at: now(), note: 'Sent for quality review' }); save(doc); return doc;
});

/* ------------------------------- server ------------------------------- */

const MIME: Record<string, string> = { '.png': 'image/png', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8', '.srt': 'text/plain; charset=utf-8', '.zip': 'application/zip', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.webm': 'video/webm', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.wav': 'audio/wav' };

function serveFile(req: IncomingMessage, res: ServerResponse, file: string) {
  const st = statSync(file); const type = MIME[extname(file).toLowerCase()] ?? 'application/octet-stream';
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0; const end = range[2] ? Number(range[2]) : st.size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    createReadStream(file, { start, end }).pipe(res); return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
  createReadStream(file).pipe(res);
}

const DIST = join(APP_DIR, 'dist');
const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  try {
    if (!(await checkAccess(req, res, url))) return;
    if (url.pathname.startsWith('/library/')) {
      const base = resolve(LIB_DIR);
      const file = resolve(normalize(join(base, decodeURIComponent(url.pathname.slice('/library/'.length)))));
      if (!file.startsWith(base) || !existsSync(file) || !statSync(file).isFile()) throw new HttpError(404, 'File not found.');
      return serveFile(req, res, file);
    }
    if (url.pathname.startsWith('/files/')) {
      const [, , id, ...rest] = url.pathname.split('/');
      const base = resolve(filesDir(id));
      const file = resolve(normalize(join(base, decodeURIComponent(rest.join('/')))));
      if (file.startsWith(base) && !existsSync(file)) await fetchIfMissing(file); // still coming back from storage
      if (!file.startsWith(base) || !existsSync(file) || !statSync(file).isFile()) throw new HttpError(404, 'File not found.');
      return serveFile(req, res, file);
    }
    if (url.pathname.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = url.pathname.match(r.re); if (!m) continue;
        const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        return send(res, 200, await r.fn(params, req));
      }
      throw new HttpError(404, 'Unknown address.');
    }
    // production: serve the built app
    if (existsSync(DIST)) {
      const f = resolve(join(DIST, url.pathname));
      return serveFile(req, res, f.startsWith(DIST) && existsSync(f) && statSync(f).isFile() ? f : join(DIST, 'index.html'));
    }
    throw new HttpError(404, 'Not found.');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    send(res, status, { error: e instanceof Error ? e.message : String(e) });
  }
});

// Durable storage first: a host that wiped its disk gets the courses back before the first request.
try { await restore(); } catch (e) { console.error('[storage] restore failed; starting with what is on disk:', (e as Error).message); storageStatus.lastError = (e as Error).message; }
console.log(`[storage] ${loadDocs()} course(s) loaded · ${bucketOn ? 'mirrored to the storage bucket' : durable ? 'local disk' : 'TEMPORARY disk: courses are lost when the server restarts (set RACIKILMU_S3_* or a persistent disk)'}`);
warmPresenters();
// paid lip-sync is on unless LIPSYNC_ENGINE=none (the user, 8 December 2026: keep it on, with a warning)
if (SETTINGS.lipSyncEngine === 'latentsync' && !SETTINGS.lipSyncTest) console.warn(`[lip-sync] ON${ENV.LIPSYNC_ENGINE ? '' : ' (default)'}: each presenter slide of a video that is made costs a paid fal LatentSync call ($0.20 a clip up to 40 s). The studio warns before each video. Set LIPSYNC_ENGINE=none to switch it off.`);
// a host restart or deploy sends SIGTERM: finish uploading the last changes to storage first (at most 20 s)
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.once(sig, () => { console.log(`[storage] ${sig}: saving the last changes`); Promise.race([flush(), new Promise((r) => setTimeout(r, 20_000))]).finally(() => process.exit(0)); });
server.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`\nPort ${SETTINGS.port} is already in use: RacikIlmu is probably already running in another window.\nClose that window (or press Ctrl+C there) and start again, or set RACIKILMU_PORT to a free port.\n`);
  process.exit(1);
});
server.listen(SETTINGS.port, ENV.RACIKILMU_HOST ?? '127.0.0.1', () => {
  console.log(`RacikIlmu server on http://localhost:${SETTINGS.port} · LLM ${SETTINGS.llmModel} via fal · data in ${courseDir('')}`);
  if (!ENV.FAL_KEY) console.warn('FAL_KEY is missing in .env — AI steps will fail.');
});
