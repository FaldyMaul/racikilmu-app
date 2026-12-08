/**
 * Step 6: short lecture videos, built like the Module 10/11 videos:
 *   storyboard (LLM) → lecturer check → visuals (AI images or designed HTML/CSS pages)
 *   → voice per slide (MiniMax, chosen voice) + Indonesian subtitles (LLM)
 *   → master render with ffmpeg: presenter (keyed green screen; with lip-sync on, a LatentSync clip per presenter
 *     slide), logos, burned subtitles, closing outro.
 */
import { caseNames, caseNumbers, sameCase } from '../shared/narration.ts';
import { keepVideos } from '../shared/outline.ts';
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';
import type { AvatarSide, Check, CourseDoc, Slide, SlideLayout, SubtitleStyle, VideoDoc, VideoStep, VideoStyle } from '../shared/course.ts';
import { image, lipSync, llmJson, speech } from './fal.ts';
import { sharpLoop } from './upscale.ts';
import { filesDir, fileUrl } from './store.ts';
import { findItem, system, termsFor, weekSection } from './pipeline.ts';
import { splitForPolish } from '../shared/style.ts';
import { NARRATION_EN, hasPurposeSentence, narrationLevel, overlapShare, sentencesOf, speakable, watchQuestions } from '../shared/narration.ts';
import { breakLines, buildCues, cueProblems, mixedNumbers, normalizeNumbers, sentenceTimes, splitLong, wordSentenceTimes, srtOf, vttOf, type Cue } from '../shared/subtitles.ts';
import { findWhisper, heardWords } from './whisper.ts';
import { audioProblems, loudnormFilter, parseLoudnorm, parseSilences } from '../shared/audio.ts';
import { SPEECH_EN, SUBTITLES_ID, SUBTITLE_TERMS_RULE, languageChecks, styleSummary, subtitleTerms } from '../shared/style.ts';
import { CASE_LAYOUTS, LAYOUT_GROUPS, PALETTES, SYSTEMS } from '../shared/themes.ts';
import type { CaseLook, CaseSource, RealCase, Theme } from '../shared/course.ts';
import { cleanScene, kitGuide, sceneNumbers } from '../shared/casekit.ts';
import { findRealCases, looksLikeFile, numbersIn } from './cases.ts';
import { SCENE_LAYOUTS } from './case_scene.ts';
import { ENV, SETTINGS, sha256, words } from './util.ts';
import type { JobCtl } from './store.ts';
import { FRAMES, LIB_DIR, PRESENTERS, builtInAssets, ensurePose, keyFilter, outroFile, voiceSpec } from './library.ts';
import { commonWords } from './wordlists.ts';
import { Capture, ICONS, captureSlide, ensureFonts, ensureVendor, needsWebgl, slidePage, treeRssMb } from './slides_html.ts';
import { LEAD, LIPSYNC_TAIL, SUB_SIZE, currentStyle, WPM, clearOfLogos, subtitleCentre, calmPoses, defaultLayout, presenterGaps, estSec, lipSyncOn, lipSyncOverlay, lipSyncPose, mirrorPresenter, pictureBox, recommendedStyle, slideDur } from '../shared/video.ts';
import { parseAmount } from '../shared/numbers.ts';
export { parseAmount };
export { recommendedStyle };
export { WPM };

const ffmpegPath = ffmpegStatic as unknown as string | null;
const run = promisify(execFile);
const FPS = 25;
const STEPS: VideoStep[] = ['storyboard', 'check', 'slides', 'voice', 'assemble', 'approve'];
const LAYOUTS: SlideLayout[] = LAYOUT_GROUPS.flatMap((g) => g.items.map((i) => i.id));
/** Layouts that need the whole width: no presenter (Module 10/11: 0 % avatar on fidelity slides and case simulations). */
const FULL_WIDTH: SlideLayout[] = ['framework', 'figure', 'hub', ...CASE_LAYOUTS];

/* ------------------------------- video style ------------------------------- */

/** The style a video uses (its own, else the course's), with earlier default subtitle places read as today's (`currentStyle`). */
export const styleOf = (doc: CourseDoc, v?: VideoDoc): VideoStyle => currentStyle(v?.style ?? doc.videoStyle ?? recommendedStyle());

export function ensureVideos(doc: CourseDoc) {
  for (const w of doc.outline?.weeks ?? []) {
    for (const it of w.items.filter((i) => i.type === 'video_lecture')) {
      const id = `V${it.key.replace('.2', '').replace('.', '')}`;   // 1.2A -> V1A
      if (!doc.videos.some((v) => v.id === id)) {
        doc.videos.push({ id, week: w.week, itemKey: it.key, title: it.title, steps: Object.fromEntries(STEPS.map((s) => [s, 'NOT_STARTED'])) as VideoDoc['steps'], slides: [] });
      } else {
        const v = doc.videos.find((x) => x.id === id)!; v.title = it.title; v.itemKey = it.key; v.week = w.week;
      }
    }
  }
  // a video the outline no longer plans goes when nothing was made for it yet (QA 2026-12-07); work is never deleted
  if (doc.outline) doc.videos = keepVideos(doc.videos, doc.outline.weeks);
  doc.videos.sort((a, b) => a.week - b.week || a.id.localeCompare(b.id));
  // Audio made before voices were selectable was recorded with the course voice.
  for (const v of doc.videos) for (const s of v.slides) if (s.audioUrl && !s.voiceId) s.voiceId = doc.profile.voiceId;
}

const dirOf = (doc: CourseDoc, v: VideoDoc) => join(filesDir(doc.id), 'videos', v.id);
const nn = (n: number) => String(n).padStart(2, '0');

/** Reset this step and everything after it (a redo makes later results stale). */
export function resetFrom(v: VideoDoc, step: VideoStep) {
  const i = STEPS.indexOf(step);
  STEPS.slice(i).forEach((s) => { v.steps[s] = 'NOT_STARTED'; });
  if (i <= STEPS.indexOf('slides')) v.slides.forEach((s) => { s.imageUrl = undefined; });
  if (i <= STEPS.indexOf('voice')) v.slides.forEach((s) => { s.audioUrl = undefined; s.audioSec = undefined; s.subtitle = undefined; s.voiceId = undefined; });
  if (i <= STEPS.indexOf('assemble')) { v.videoUrl = undefined; v.vttUrl = undefined; v.durationSec = undefined; }
}
/**
 * Any change to a slide or the style makes the finished video out of date: it must be made
 * again and approved again. The old file stays watchable until then.
 */
export function invalidateRender(v: VideoDoc) {
  v.steps.assemble = 'NOT_STARTED';
  if (v.steps.approve !== 'NOT_STARTED') v.steps.approve = 'NOT_STARTED';
}

/**
 * Fill in what older videos lack when a course is opened (cheap; no AI calls): links, presenter places, slide pages.
 * Nothing the lecturer wrote or chose changes here; an old subtitle place is read as today's (`styleOf`) and old labels
 * come off when the video is made again (`unlabelCaseSlides`).
 */
export function prepareVideoDocs(doc: CourseDoc) {
  for (const v of doc.videos) {
    if (!v.slides.length) continue;
    for (const s of v.slides) if (s.audioUrl && !s.voiceId) s.voiceId = doc.profile.voiceId;
    // a made video whose link was cleared stays watchable while it is remade
    if (!v.videoUrl && existsSync(join(dirOf(doc, v), `${v.id}.mp4`))) { v.videoUrl = fileUrl(doc.id, `videos/${v.id}/${v.id}.mp4`); v.vttUrl = fileUrl(doc.id, `videos/${v.id}/${v.id}.vtt`); }
    if (v.slides.some((s) => !s.avatar)) recommendAvatars(v, styleOf(doc, v));
    if (styleOf(doc, v).mode === 'html' && v.slides.some((s) => !s.htmlUrl)) writeHtml(doc, v);
  }
}

/**
 * Worked examples made before round 8 said "fictional teaching case" on screen. The label comes off when the video is
 * made again (voice or assembly), not when the course is opened (until 8 December 2026 it was done on opening, which
 * changed approved courses nobody had touched). The narration changes only while no voice was recorded for it.
 * Returns whether anything changed; the slide pages are written again then.
 */
export function unlabelCaseSlides(doc: CourseDoc, v: VideoDoc): boolean {
  let relabel = false;
  for (const s of v.slides) if (s.block === 'case') {
    const fix = (t?: string) => { if (!t) return t; const u = unlabel(t.replace(/\s*·\s*fictional teaching case/gi, '')); if (u !== t) relabel = true; return u; };
    s.caseTitle = fix(s.caseTitle); s.eyebrow = fix(s.eyebrow);
    if (s.chart?.source) s.chart.source = fix(s.chart.source);
    if (s.table) s.table.head = s.table.head.map((h) => fix(h.replace(/\s*\((fictional|fiktif)\)/gi, '')) ?? h);
    if (!s.audioUrl) s.narration = fix(s.narration) ?? s.narration;
  }
  if (relabel && v.slides.some((s) => s.htmlUrl)) writeHtml(doc, v);
  return relabel;
}

/* ---------------------------- presenter placement ---------------------------- */

/**
 * The app's first recommendation for where the presenter stands (Module 10/11 rules):
 * none on the title and summary slides, otherwise alternate right and left, starting right;
 * the close "bust" framing for one big number or quote; the pose follows what the slide does.
 */
export function recommendAvatars(v: VideoDoc, style: VideoStyle, force = false) {
  const p = style.presenter === 'none' ? null : PRESENTERS[style.presenter];
  let side: AvatarSide = 'left';
  for (const s of v.slides) {
    if (!force && s.avatar && !s.avatar.recommended) continue;
    const layout = s.layout ?? defaultLayout(s);
    if (!p || s.kind === 'title' || s.kind === 'summary' || s.block === 'case' || FULL_WIDTH.includes(layout)) { s.avatar = { side: 'none', frame: 'waist', pose: p?.poses[0].id ?? 'explain_one', recommended: true }; continue; }
    side = side === 'right' ? 'left' : 'right';
    const frame = layout === 'stat' || layout === 'quote' ? 'bust' : 'waist';
    const has = (id: string) => p.poses.some((x) => x.id === id);
    const pose = /\?\s*$/.test(s.narration.trim()) && has('thinking') ? 'thinking'
      : (layout === 'stat' || layout === 'quote') && has('point_up') ? 'point_up'
        : ['cards', 'compare', 'steps'].includes(layout) || s.kind === 'case' ? 'explain_both' : 'explain_one';
    s.avatar = { side, frame, pose: has(pose) ? pose : p.poses[0].id, recommended: true };
  }
  // calm movement (brief 03): the one-hand loop by default, another gesture only now and then, never on two slides in a row
  if (p) {
    const shown = v.slides.filter((s) => s.avatar && s.avatar.side !== 'none' && s.avatar.recommended);
    calmPoses(shown.map((s) => s.avatar!.pose), p.poses.some((x) => x.id === 'explain_one') ? 'explain_one' : p.poses[0].id).forEach((pose, i) => { shown[i].avatar!.pose = pose; });
  }
}

/* ------------------------------ storyboard ------------------------------ */

const LAYOUT_GUIDE = `"layout" is one of: ${LAYOUT_GROUPS.filter((g) => g.id !== 'case').flatMap((g) => g.items.map((i) => `${i.id} (${i.use})`)).join(', ')}.
"eyebrow": optional 1-3 word label above the title (e.g. "Key idea", "The data").
"items" (bullets, cards, compare, steps, summary, flow, hub, matrix [4 quadrants], timeline, before_after [items[0] = before, items[1] = after]): [{"icon": one of ${ICONS.join(', ')}, "title": "max 6 words", "text": "max 14 words"}]. For matrix put the x-axis name in bullets[0] and the y-axis name in bullets[1]; for hub put the core idea in "stat.label".
"stat" (stat): {"value": "e.g. 3x or Rp1.500.000", "label": "max 6 words"}.
"chart" (chart, statgrid): {"type": "bar" | "line" | "donut", "unit": "%" or "Rp" or "jars" etc., "series": [{"label": "...", "value": 12.5, "note": "optional"}], "source": "where the numbers come from"}.
"diagram" (diagram): {"nodes": [3-6 {"id": "a", "label": "max 4 words", "icon": one of the icons, "note": "optional, max 6 words"}], "edges": [{"from": "a", "to": "b", "label": "max 3 words: what passes along"}]} — drawn as boxes joined by labelled SVG arrows; give 2-7 edges.
"frameworkId" (framework): the id of one framework from the list below; the slide redraws it exactly.
NUMBERS: facts and statistics (about real companies, markets, laws or data) use only numbers that appear in the SOURCES; never invent statistics. A practice situation (a short everyday story, not opened with "Imagine…") may use simple round numbers of its own, different from the reading's example; they belong to the story and are never said as facts about the real world. If the sources have no numbers for a chart of real data, choose a non-data layout.`;
const CASE_GUIDE = `Each beat: "layout" (evidence | trap | race | world3d | formula | table), "title" (max 8 words), "narration" (25-50 spoken words), "bullets" (0-1 short line shown under the visual), plus:
evidence: "chart": {"unit": "...", "series": [2-4 {"label","value","note"}], "source": "..."} = the headline result of the case;
trap: "trap": {"myth": "the tempting wrong idea, one sentence", "reality": "what the numbers show, one sentence"};
race: "chart": {"unit": "...", "series": [3-5 options with values; mark the winner with "note": "best"], "source": "..."};
world3d: "chart": {"unit": "...", "series": [4-12 values over time or across items], "source": "..."};
formula: "formula": {"parts": [2-3 {"label","value"}], "op": "+" | "-" | "x" | "/", "result": {"label","value"}} — the result must be the correct arithmetic. When some parts are added and others taken away (cash in and cash out, revenue and costs), use "op": "+" and give every part that is taken away as a NEGATIVE value (for example {"label": "Salary paid", "value": -15000000});
table: "table": {"head": [3-4 column names], "rows": [3-5 rows of short cells]} = transfer the case to the student's own decision.`;

/** A case number as a person reads it: "30000000" → "30.000.000", "15%" stays. */
const showNumber = (n: string) => (n.endsWith('%') ? n : Number(n).toLocaleString('id-ID'));
/** What the students have just read, for the video writer: the video shows the ideas in action instead of repeating them (brief 03 §3.3). */
function readingBlock(doc: CourseDoc, week: { week: number; items: { key: string; type: string }[]; coreConcepts?: { id: string; name: string; en?: string }[] }, w: number, conceptIds?: string[]) {
  const key = week.items.find((i) => i.type === 'reading_material')?.key;
  const md = key ? doc.content[w]?.items[key]?.markdown ?? '' : '';
  if (!md) return 'WHAT STUDENTS HAVE JUST READ: (the reading is not written yet)';
  const concepts = (week.coreConcepts ?? []).filter((c) => !conceptIds?.length || conceptIds.includes(c.id)).map((c) => `${c.name}${c.en ? ` (${c.en})` : ''}`);
  const qs = watchQuestions(md);
  // QA 2026-12-07: a video re-told the reading's opening case in other words; name its numbers so the video picks its own
  const nums = caseNumbers(splitForPolish(md).body).slice(0, 10).map(showNumber); const names = caseNames(splitForPolish(md).body).slice(0, 8);
  return `WHAT STUDENTS HAVE JUST READ (in Indonesian): they know these concepts and terms. Do not explain them again from the start; show them in action and answer the questions the reading asked them to watch for.
${concepts.length ? `Core concepts of this video: ${concepts.join('; ')}\n` : ''}${qs.length ? `Questions the reading asked them to watch for in this video:\n${qs.map((q) => `- ${q}`).join('\n')}\n` : ''}${nums.length || names.length ? `The reading's own examples use ${[names.length ? `these names: ${names.join(', ')}` : '', nums.length ? `these numbers: ${nums.join(', ')}` : ''].filter(Boolean).join(' and ')}. Your example or case is a different one: another kind of business in another place, other people, other numbers. Never retell the reading's example, even in other words.\n` : ''}The reading:
${splitForPolish(md).body.slice(0, 6000)}`;
}

export async function makeStoryboard(doc: CourseDoc, v: VideoDoc, ctl: JobCtl) {
  const f = findItem(doc, v.itemKey);
  if (!f) throw new Error('This video is no longer in the outline.');
  const partB = v.id.endsWith('B');
  const { minMinutes, maxMinutes } = doc.profile;
  const target = Math.round(((minMinutes + maxMinutes) / 2) * WPM * 0.85);
  ctl.step(0);
  const j = await llmJson<{ slides: (Omit<Slide, 'n'>)[] }>(doc, {
    system: `${system(doc, 'the video producer (Sinema)', 'en')}
${SPEECH_EN}`,
    prompt: `Write the storyboard for a short lecture video: "${f.item.title}" (week ${v.week}, "${f.week.title}").
${partB ? 'This is part B (job: worked case): apply the ideas to ONE worked case that is different from the small example in the reading. Spend 3 or 4 slides walking through the case step by step with numbers; prefer a real case from the sources and say where it comes from; if the sources have none, tell a practice situation as a short everyday story (a person, a small business, what happened), not opened with "Imagine…" and never called fictional.' : `This is part A (job: ${f.item.job === 'demonstration' ? 'demonstration, show how the method is done' : 'visual explainer, draw the hardest core concept as a picture that moves'}): show the idea in action, with one short example. It is not a summary of the reading.`}
What it must cover: ${f.item.description}
Outcomes: ${f.item.outcomes.join(' / ')}

The narration is spoken in English by the lecturer. ALL slide text (titles, bullets, items, including the title slide) is English: translate the video title above if it is in another language. Students get Indonesian subtitles, written together with the narration: every English sentence has its Indonesian pair.
${NARRATION_EN}
FIRST SLIDE: its first sentences say what the student will see and why ("In this video you will see how …").
${termsFor(doc, v.week, 'en')}
${SUBTITLES_ID}
${readingBlock(doc, f.week, v.week, f.item.concepts)}
Make 7 to 9 slides. First slide kind "title", last slide kind "summary" with the key takeaways and what to do next. Others "concept" or "case".
Each slide: "kind", "title" (max 7 words), "bullets" (0-3 bullets, max 9 words each), "narration" (a list of pairs, one per English sentence: {"en": "one sentence of 8 to 18 words", "id": "its Indonesian subtitle, under 100 characters, numbers the Indonesian way: Rp12,5 juta, 35%, 0,4"}; 45-65 English words in all, natural speech, no bullet reading, no internal codes), "teachingJob" (why this slide is here, one sentence), "layout", "eyebrow", "items", "stat", "chart", "diagram", "frameworkId".
${LAYOUT_GUIDE}
${DESIGN_GUIDE}
FRAMEWORKS you may draw with layout "framework" (use the exact element names in the narration):
${frameworkList(doc, v.week)}
Use a variety of layouts. Total narration about ${target} words so the video lasts ${minMinutes}-${maxMinutes} minutes.
Return JSON: {"slides": [{"kind": "title", "title": "...", "bullets": [], "narration": [{"en": "...", "id": "..."}], "teachingJob": "...", "layout": "title", "items": [], "stat": null}]}`,
    maxTokens: 7000, temperature: 0.5,
  }, (x) => (!Array.isArray(x?.slides) || x.slides.length < 5 ? 'need 7-9 slides' : null));
  v.slides = j.slides.slice(0, 10).map((s, i) => cleanSlide(s, i + 1));
  recommendAvatars(v, styleOf(doc, v), true);
  v.checks = storyboardChecks(doc, v);
}

function cleanSlide(s: any, n: number): Slide {
  const kind = (['title', 'concept', 'case', 'summary'].includes(s.kind) ? s.kind : 'concept') as Slide['kind'];
  const out: Slide = {
    n, kind, title: String(s.title ?? '').slice(0, 80), bullets: (s.bullets ?? []).slice(0, 3).map(String), narration: String(s.narration ?? ''), teachingJob: String(s.teachingJob ?? ''),
  };
  // brief 03: the narration comes as English/Indonesian pairs, one per sentence; the plain texts are these joined
  if (Array.isArray(s.narration)) {
    const lines = s.narration.map((p: any) => ({ en: String(p?.en ?? '').trim(), id: normalizeNumbers(String(p?.id ?? '').trim()) })).filter((p: { en: string }) => p.en);
    out.lines = lines; out.narration = lines.map((p: { en: string }) => p.en).join(' ');
    if (lines.every((p: { id: string }) => p.id)) out.subtitle = lines.map((p: { id: string }) => p.id).join(' ');
  }
  applyDesign(out, s);
  return out;
}
export function applyDesign(out: Slide, s: any) {
  const layout = LAYOUTS.includes(s?.layout) ? (s.layout as SlideLayout) : undefined;
  if (layout) out.layout = layout;
  if (Array.isArray(s?.items) && s.items.length) {
    out.items = s.items.slice(0, 4).map((it: any) => ({ icon: ICONS.includes(it?.icon) ? it.icon : 'lightbulb', title: String(it?.title ?? '').slice(0, 60), text: String(it?.text ?? '').slice(0, 140) }));
  }
  if (s?.stat?.value || s?.stat?.label) out.stat = { value: String(s.stat.value ?? '').slice(0, 18), label: String(s.stat.label ?? '').slice(0, 60) };
  if (s?.eyebrow) out.eyebrow = String(s.eyebrow).slice(0, 40);
  const datum = (d: any) => ({ label: String(d?.label ?? '').slice(0, 60), value: parseAmount(d?.value), ...(d?.note ? { note: String(d.note).slice(0, 40) } : {}) });
  if (Array.isArray(s?.diagram?.nodes) && s.diagram.nodes.length >= 2) {
    const nodes = s.diagram.nodes.slice(0, 6).map((x: any, i: number) => ({ id: String(x?.id ?? `n${i}`).slice(0, 20), label: String(x?.label ?? '').slice(0, 40), ...(ICONS.includes(x?.icon) ? { icon: x.icon } : {}), ...(x?.note ? { note: String(x.note).slice(0, 60) } : {}) }));
    const ids = new Set(nodes.map((x: { id: string }) => x.id));
    const edges = (Array.isArray(s.diagram.edges) ? s.diagram.edges : []).map((e: any) => ({ from: String(e?.from ?? ''), to: String(e?.to ?? ''), ...(e?.label ? { label: String(e.label).slice(0, 28) } : {}) }))
      .filter((e: { from: string; to: string }) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to).slice(0, 10);
    out.diagram = { nodes, edges };
  }
  if (Array.isArray(s?.chart?.series) && s.chart.series.length) {
    out.chart = { type: ['bar', 'line', 'donut'].includes(s.chart.type) ? s.chart.type : 'bar', unit: s.chart.unit ? String(s.chart.unit).slice(0, 12) : undefined, series: s.chart.series.slice(0, 12).map(datum), ...(s.chart.source ? { source: String(s.chart.source).slice(0, 160) } : {}) };
  }
  if (Array.isArray(s?.table?.rows)) out.table = { head: (s.table.head ?? []).slice(0, 4).map(String), rows: s.table.rows.slice(0, 6).map((r: unknown[]) => (Array.isArray(r) ? r : []).slice(0, 4).map(String)) };
  if (Array.isArray(s?.formula?.parts)) out.formula = { parts: s.formula.parts.slice(0, 3).map(datum), op: ['+', '-', 'x', '/'].includes(s.formula.op) ? s.formula.op : 'x', result: datum(s.formula.result) };
  if (s?.trap?.myth) out.trap = { myth: String(s.trap.myth).slice(0, 200), reality: String(s.trap.reality ?? '').slice(0, 200) };
  if (s?.frameworkId) out.frameworkId = String(s.frameworkId);
}

/**
 * Design rules the planner follows (Module 10/11 motion and HTML guides, Hyperframes and Remotion patterns).
 * The app draws every page from this data; the AI never writes HTML itself.
 */
const DESIGN_GUIDE = `DESIGN RULES (the app turns your data into animated 1920x1080 HTML/SVG pages; parts appear in sync with the voice):
- Pick each layout by what students must SEE to understand the slide: a process in order -> steps or flow; how ideas feed each other -> diagram; numbers -> stat, statgrid or chart; two options -> compare or before_after; a model from a book -> framework; two dimensions -> matrix; dates -> timeline; one idea to remember -> quote.
- Variety: use at least 5 different layouts in the video; never the same layout on two slides in a row; "cards" at most twice. Use at least one visual (chart, flow, diagram, timeline, matrix or hub) in every video.
- Reading order = speaking order: list items in the order the narration mentions them, and use the item's key word in the narration so the part appears when it is said.
- Short on-screen text: item titles 2-6 words, item text at most 12 words; never full sentences on cards; the narration carries the explanation.
- Numbers: write values as plain numbers in JSON (50000000, not "Rp50,000,000"); put the unit in "unit" ("Rp", "%", "cups").
- One message per slide. No decorative charts: a chart must show numbers the narration talks about.`;

/** Frameworks the storyboard may draw (exact element lists; the lecturer's register). */
const frameworkList = (doc: CourseDoc, week: number) => (doc.frameworks ?? []).filter((f) => f.display !== 'NARRATION_ONLY' && (!f.weeks.length || f.weeks.includes(week)))
  .map((f) => `- ${f.id}: ${f.name} (${f.layout}; elements: ${f.elements.map((e) => e.label).join(' / ')}; source: ${f.source})`).join('\n') || '- none';

/** Give slides written before the designed look a layout, icons and short texts (one LLM call). */
export async function designSlides(doc: CourseDoc, v: VideoDoc, onlyMissing = true, feedback = '') {
  const todo = v.slides.filter((s) => !onlyMissing || !s.layout);
  if (!todo.length) return;
  const j = await llmJson<{ slides: { n: number; layout: string; items?: unknown[]; stat?: unknown }[] }>(doc, {
    system: system(doc, 'the slide designer', 'en'),
    prompt: `Design these lecture slides for an HTML/CSS layout. Keep the meaning; do not add facts or numbers that are not in the slide or narration. All text in English.
${LAYOUT_GUIDE}
${DESIGN_GUIDE}
Return JSON: {"slides": [{"n": 1, "layout": "...", "eyebrow": "...", "items": [...], "stat": null, "chart": null, "diagram": null, "frameworkId": null}]} for every slide below.
FRAMEWORKS you may draw with layout "framework":
${frameworkList(doc, v.week)}

${todo.map((s) => `Slide ${s.n} (${s.kind}): title "${s.title}"; bullets: ${JSON.stringify(s.bullets)}; narration: ${s.narration}`).join('\n\n')}${feedback ? `\n\n${feedback}` : ''}`,
    maxTokens: 5000, temperature: 0.3,
  }, (x) => (!Array.isArray(x?.slides) ? 'slides missing' : null));
  for (const d of j.slides ?? []) { const s = v.slides.find((x) => x.n === Number(d.n)); if (s) applyDesign(s, d); }
  for (const s of todo) if (!s.layout) s.layout = defaultLayout(s);
}

export function storyboardChecks(doc: CourseDoc, v: VideoDoc): Check[] {
  const total = v.slides.reduce((s, x) => s + words(x.narration), 0);
  const minutes = total / WPM;
  const longSlides = v.slides.filter((s) => words(s.narration) > 80);
  const busy = v.slides.filter((s) => s.bullets.length > 3 || s.bullets.some((b) => words(b) > 12) || words(s.title) > 9);
  const codes = v.slides.filter((s) => /\b(ITEM-|CPMK|CLO-|C\d\.\d|W\d\b)/.test(`${s.title} ${s.narration} ${s.bullets.join(' ')}`));
  const { minMinutes, maxMinutes } = doc.profile;
  // Numbers on screen must come from the course files (number registry rule).
  const corpus = sourceCorpus(doc, v.week);
  for (const s of v.slides) {
    const page = s.caseSource?.caseId ? v.cases?.found.find((c) => c.id === s.caseSource!.caseId)?.excerpt ?? '' : '';
    for (const q of [...(s.caseSource?.quotes ?? []), page]) for (const m of q.match(/\d[\d.,]*/g) ?? []) for (const k of normNum(m)) corpus.add(k);
  }
  const unsourced = v.slides.filter((s) => screenNumbers(s).some((x) => !corpus.has(x)));
  const fwUnchecked = v.slides.filter((s) => s.layout === 'framework' && !(doc.frameworks ?? []).find((f) => f.id === s.frameworkId)?.verified);
  // a calculation, chart or key result that shows no numbers at all (usually numbers the app could not read)
  // (a worked-example evidence card without a chart is fine: not every real case has numbers)
  const empty = v.slides.filter((s) => !(s.block === 'case' && s.layout === 'evidence' && !s.chart?.series.length) && ((s.layout === 'formula' && (s.formula?.parts ?? []).every((p) => !p.value))
    || (['chart', 'statgrid', 'evidence', 'race', 'world3d'].includes(s.layout ?? '') && (s.chart?.series ?? []).every((d) => !d.value))));
  // a sum that adds money going out ("Salary paid", "Biaya") is almost always a sign error
  const OUT = /\b(paid|pay|payment|salar|wage|cost|expense|spend|spent|tax|loss|withdraw|refund|out(flow)?|bayar|gaji|upah|biaya|beban|pengeluaran|pajak|rugi|keluar)/i;
  // ...and a difference that takes away money coming in ("Beginning cash − Cash inflows") is one too
  const IN = /\b(inflow|income|revenue|collect|receiv|sales|deposit|masuk|pendapatan|penerimaan|penjualan|omzet)/i;
  const signHit = (s: Slide) => (s.formula?.op === '+' ? s.formula.parts.find((p) => p.value > 0 && OUT.test(p.label) && !IN.test(p.label)) : s.formula?.op === '-' ? s.formula.parts.slice(1).find((p) => IN.test(p.label) && !OUT.test(p.label)) : undefined);
  const signErr = v.slides.filter((s) => s.layout === 'formula' && signHit(s));
  // variety: the same look on many slides, or twice in a row (worked-example scenes excluded)
  const own = v.slides.filter((s) => s.block !== 'case');
  const counts = new Map<string, number>(); for (const s of own) { const l = s.layout ?? defaultLayout(s); counts.set(l, (counts.get(l) ?? 0) + 1); }
  const overused = [...counts].filter(([l, c]) => !['title', 'summary'].includes(l) && c > Math.max(2, Math.ceil(own.length / 4))).map(([l]) => LOOK_NAME[l] ?? l);
  const twins = own.filter((s, i) => i && !['title', 'summary'].includes(s.layout ?? '') && (s.layout ?? defaultLayout(s)) === (own[i - 1].layout ?? defaultLayout(own[i - 1]))).map((s) => s.n);
  return [
    { id: 'numbers', name: 'Numbers come from your files', what: 'Every number on screen appears in this week’s reading, the curriculum document or your team’s list of checked facts.', ok: !unsourced.length, level: unsourced.length ? 'check' : 'ok', detail: unsourced.length ? `Check scene${unsourced.length > 1 ? 's' : ''} ${unsourced.map((s) => s.n).join(', ')}: these numbers are not in your files (${[...new Set(unsourced.flatMap((s) => screenNumbers(s).filter((x) => !corpus.has(x))))].slice(0, 6).join(', ')})${v.slides.some((s) => /\b(imagine|bayangkan)\b/i.test(`${s.narration ?? ''} ${s.subtitle ?? ''}`)) ? '. Numbers of the situation the video asks students to imagine are fine; check none is said as a fact' : ''}` : 'All numbers found' },
    { id: 'frameworks', name: 'Models from books are checked', what: 'Models drawn on slides were checked by you against the book.', ok: !fwUnchecked.length, level: fwUnchecked.length ? 'check' : 'ok', detail: fwUnchecked.length ? `Scenes ${fwUnchecked.map((s) => s.n).join(', ')} use a model you have not checked yet` : 'All checked or none used' },
    { id: 'zeros', name: 'Calculations and charts show numbers', what: 'Every calculation, chart and key result has its values filled in.', ok: !empty.length, level: empty.length ? 'fix' : 'ok', detail: empty.length ? `Scene${empty.length > 1 ? 's' : ''} ${empty.map((s) => s.n).join(', ')} show${empty.length > 1 ? '' : 's'} no numbers. Fill in the values on the slide.` : 'All filled in' },
    { id: 'signs', name: 'Money in is added, money out is taken away', what: 'In a calculation, amounts paid out (salaries, costs, tax) are taken away and amounts coming in are added.', ok: !signErr.length, level: signErr.length ? 'check' : 'ok', detail: signErr.length ? signErr.map((s) => s.formula!.op === '+' ? `Scene ${s.n} adds “${signHit(s)!.label}”. If it is money going out, enter it as a negative number on the slide.` : `Scene ${s.n} takes away “${signHit(s)!.label}”. If it is money coming in, use + and enter money going out as negative numbers.`).join(' ') : 'All calculations look right' },
    { id: 'variety', name: 'Slides look varied', what: 'Different looks keep students watching: no look on more than a quarter of the slides, none twice in a row.', ok: !overused.length && !twins.length, level: overused.length || twins.length ? 'check' : 'ok', detail: overused.length || twins.length ? [overused.length ? `${overused.join(', ')} used often` : '', twins.length ? `scene${twins.length > 1 ? 's' : ''} ${twins.join(', ')} look${twins.length > 1 ? '' : 's'} like the scene before` : ''].filter(Boolean).join('; ') + '. The assistant can suggest another look.' : 'Varied' },
    { id: 'length', name: `Video length within ${minMinutes}-${maxMinutes} minutes`, what: `Estimated from the narration at ${WPM} words per minute.`, ok: minutes >= minMinutes && minutes <= maxMinutes, level: minutes >= minMinutes && minutes <= maxMinutes ? 'ok' : 'check', detail: `About ${minutes.toFixed(1)} minutes (${total} words)` },
    { id: 'pace', name: 'No slide talks too long', what: 'At most 80 spoken words per slide.', ok: !longSlides.length, level: longSlides.length ? 'check' : 'ok', detail: longSlides.length ? `Slides ${longSlides.map((s) => s.n).join(', ')} are long` : 'All slides fine' },
    { id: 'busy', name: 'Slides are not crowded', what: 'Short title, at most 3 short bullets.', ok: !busy.length, level: busy.length ? 'check' : 'ok', detail: busy.length ? `Slides ${busy.map((s) => s.n).join(', ')} have too much text` : 'All slides are clean' },
    { id: 'codes', name: 'No internal codes', what: 'Nothing like item numbers or outcome codes.', ok: !codes.length, level: codes.length ? 'fix' : 'ok', detail: codes.length ? `Slides ${codes.map((s) => s.n).join(', ')}` : 'None found' },
    // brief 01: the language checks of the materials, reused for what students hear and read in the video
    ...styleRows(doc, v),
    // brief 03: easy English, the video's own job, subtitle cues, numbers and sound
    ...videoRows(doc, v),
  ];
}

/** The narration (English) and the Indonesian subtitles against the shared style checks (shared/style.ts). */
function styleRows(doc: CourseDoc, v: VideoDoc): Check[] {
  const terms = doc.terms ?? [];
  const rows = (xs: Slide[], text: (s: Slide) => string) => xs.map((s) => ({ key: String(s.n), type: 'video_lecture' as const, md: text(s), label: `Slide ${s.n}` }));
  const said = v.slides.filter((s) => s.narration?.trim());
  const out = said.length ? [styleSummary('narration_style', 'Narration is plain English', 'Short sentences, no stock phrases or dashes, calm emphasis, the course terms said in English.',
    languageChecks(rows(said, (s) => s.narration), { lang: 'en', terms, short: true }))] : [];
  const subs = doc.profile.subtitleLanguage === 'id-ID' ? v.slides.filter((s) => s.subtitle?.trim()) : [];
  if (subs.length) out.push(styleSummary('subtitle_style', 'Subtitles follow the course style', 'Students are called “Anda”, each idea uses the course term, short sentences, no dashes.',
    languageChecks(rows(subs, (s) => s.subtitle!), { lang: 'id', terms, short: true })));
  return out;
}

/** The cues of one slide (its sentence pairs timed from its audio); the old character-share cues for slides made before brief 03. */
export function slideCues(s: Slide, start: number): Cue[] {
  // `start` is when the slide appears; its voice starts LEAD seconds later
  if (s.lines?.length && s.times?.length === s.lines.length) return buildCues(s.lines, s.times, start + LEAD, { end: start + slideDur(s), silences: s.sound?.silences });
  return cues(s.subtitle ?? s.narration, start + LEAD + 0.1, Math.max(0.5, (s.audioSec || estSec(s)) - 0.1)).map((c) => ({ ...c, sentence: 0 }));
}

const row = (id: string, name: string, what: string, level: 'check' | 'fix', bad: string[], ok: string, keys: string[] = []): Check =>
  ({ id, name, what, ok: !bad.length, level: bad.length ? level : 'ok', detail: bad.length ? bad.slice(0, 5).join('. ') + (bad.length > 5 ? `. And ${bad.length - 5} more` : '') : ok, itemKeys: keys });

/** Brief 03 checks: easy English, a first slide with a purpose, no repeat of the reading, subtitle cues and numbers, clean sound. */
function videoRows(doc: CourseDoc, v: VideoDoc): Check[] {
  const out: Check[] = []; const said = v.slides.filter((s) => s.narration?.trim());
  if (said.length) {
    const termsEn = (doc.terms ?? []).map((t) => t.en ?? t.term).filter(Boolean) as string[];
    const r = narrationLevel(said.map((s) => ({ id: `Slide ${s.n}`, text: s.narration })), { terms: termsEn, common: commonWords() });
    out.push(row('narration_level', 'Narration is easy English', 'Sentences average 16 words or fewer and none has more than 25, no hard word the table replaces, no idiom, and at most 3% of the words outside the common-word lists and the course terms.', 'check',
      [...r.problems, ...(r.vocabulary === 'no-list' ? [] : [])], r.vocabulary === 'no-list'
        ? `Average ${r.avg.toFixed(1)} words per sentence, longest ${r.longest}. The vocabulary share was not checked: the common-word lists are not installed yet.`
        : `Average ${r.avg.toFixed(1)} words per sentence, ${(r.unknownShare * 100).toFixed(1)}% of the words outside the lists.`));
    const first = said[0];
    out.push(row('video_purpose', 'The video says what you will see', 'The first slide tells the student what they will see and why.', 'check', first.kind === 'title' && !hasPurposeSentence(first.narration) ? ['The first slide does not say what the student will see (“In this video you will see how …”)'] : [], 'The first slide states its purpose', [String(first.n)]));
  }
  const f = findItem(doc, v.itemKey);
  const readKey = f?.week.items.find((i) => i.type === 'reading_material')?.key; const reading = readKey ? doc.content[v.week]?.items[readKey]?.markdown ?? '' : '';
  const subs = v.slides.map((s) => s.subtitle ?? '').filter(Boolean);
  if (reading && subs.length && doc.profile.subtitleLanguage === 'id-ID') {
    const o = overlapShare(subs, splitForPolish(reading).body);
    const sc = sameCase(`${subs.join(' ')} ${v.slides.map((x) => x.narration ?? '').join(' ')}`, splitForPolish(reading).body);
    out.push(row('same_case', 'The video has its own case', 'The video does not tell the reading’s example again: not two of its distinctive numbers, and not one of its numbers with one of its names.', 'check', sc.same ? [`The video uses the reading’s ${[sc.names.length ? `names (${sc.names.join(', ')})` : '', `numbers (${sc.numbers.slice(0, 5).map(showNumber).join(', ')})`].filter(Boolean).join(' and ')}: give it its own case, with another kind of business, other names and other numbers`] : [], 'The video’s example is its own'));
    out.push(row('overlap', 'The video does not repeat the reading', 'At most 10% of the subtitles’ five-word runs are also in the reading.', 'check', o.share > 0.1 ? [`${Math.round(o.share * 100)}% repeats the reading: “${o.parts[0]}”`] : [], `${Math.round(o.share * 100)}% of the subtitles repeat the reading`));
  }
  const paired = v.slides.some((s) => s.lines?.length);
  if (paired && doc.profile.subtitleLanguage === 'id-ID') {
    const miss = said.filter((s) => !s.lines?.length || s.lines.some((l) => !l.id.trim())).map((s) => s.n);
    out.push(row('sub_pairs', 'Every sentence has its subtitle', 'Each English sentence has an Indonesian line.', 'fix', miss.length ? [`Slide${miss.length > 1 ? 's' : ''} ${miss.join(', ')} ${miss.length > 1 ? 'have' : 'has'} sentences without a subtitle`] : [], 'Every sentence has its pair'));
    const all = v.slides.map((s) => s.subtitle ?? '').filter(Boolean);
    const mix = mixedNumbers(all);
    out.push(row('sub_numbers', 'Numbers are written one way', 'Indonesian form: 0,4 and 35% and Rp12,5 juta, the same in every subtitle.', 'check', mix.length ? [`Written the English way or mixed: ${mix.slice(0, 5).join(', ')}`] : [], 'One number format'));
    const timed = v.slides.every((s) => !s.lines?.length || s.times?.length === s.lines.length);
    if (timed) {
      let t = 0; const cs: Cue[] = [];
      for (const s of v.slides) { cs.push(...slideCues(s, t)); t += slideDur(s); }
      const probs = cueProblems(cs);
      for (const [id, name, what, level] of [
        ['sub_overlap', 'Subtitles never overlap', 'No subtitle starts before the previous one ends.', 'fix'],
        ['sub_duration', 'Subtitles stay long enough', 'Each subtitle shows 1.2 to 10 seconds.', 'check'],
        ['sub_speed', 'Subtitles can be read in time', 'At most 17 characters per second.', 'check'],
        ['sub_lines', 'Subtitles fit two lines', 'At most 2 lines of 50 characters.', 'check'],
      ] as const) out.push(row(id, name, what, level, probs.filter((p) => p.id === id).map((p) => p.note), 'All subtitles fit'));
      const share = v.slides.filter((s) => s.timing === 'share').map((s) => s.n);
      out.push(row('sub_timing', 'Subtitles are timed from the audio', 'Sentence times come from the words heard in the voice (or its pauses), not from guessing by length.', 'check', share.length ? [`Slide${share.length > 1 ? 's' : ''} ${share.join(', ')} timed by length only (no pause found); listen to ${share.length > 1 ? 'them' : 'it'}`] : [], `Timed from the pauses in the audio (${v.slides.filter((s) => s.timing === 'silence').length} of ${v.slides.length} slides)`));
    }
  }
  const style = styleOf(doc, v); const pres = style.presenter === 'none' ? null : PRESENTERS[style.presenter];
  if (pres && v.slides.length) {
    const gaps = presenterGaps(v.slides, pres.poses.map((x) => x.id), style.presenter);
    out.push(row('presenter_track', 'The presenter stays on screen', 'Every slide that shows the presenter has a place and a pose that exists, so the presenter does not disappear (PT-0040).', 'fix', gaps.map((g) => `Slide ${g.n}: ${g.why}`), 'Every planned slide has its presenter', gaps.map((g) => String(g.n))));
  }
  const sound = v.slides.filter((s) => s.sound && s.audioSec);
  if (sound.length) out.push(row('audio_clean', 'The voice sounds clean', 'No pause over 1.5 seconds inside speech, no lone short sound, no peak above −1 dBFS.', 'check', audioProblems(sound.map((s) => ({ n: s.n, dur: s.audioSec!, silences: s.sound!.silences, tp: s.sound!.tp }))), 'Nothing to listen for'));
  return out;
}

/** Every number written in the week's sources, normalised (1.500.000 / 1,500,000 → 1500000; 8,5 → 8.5). */
function sourceCorpus(doc: CourseDoc, week: number) {
  const w = doc.outline?.weeks.find((x) => x.week === week);
  const reading = Object.entries(doc.content[week]?.items ?? {}).filter(([k]) => ['reading_material', 'glossary', 'guided_activity'].includes(w?.items.find((i) => i.key === k)?.type ?? '')).map(([, x]) => x.markdown).join('\n');
  const text = `${reading}\n${weekSection(doc, week, 40_000)}\n${(doc.facts ?? []).map((f) => f.claim).join('\n')}`;
  const set = new Set<string>();
  for (const m of text.match(/\d[\d.,]*/g) ?? []) for (const k of normNum(m)) set.add(k);
  // "Rp500 juta", "1,2 miliar", "45 ribu", "3 million": add the full value as well
  const mult: Record<string, number> = { ribu: 1e3, rb: 1e3, thousand: 1e3, juta: 1e6, jt: 1e6, million: 1e6, miliar: 1e9, milyar: 1e9, billion: 1e9, triliun: 1e12, trillion: 1e12 };
  for (const m of text.matchAll(/(\d[\d.,]*)\s*(ribu|rb|thousand|juta|jt|million|miliar|milyar|billion|triliun|trillion)\b/gi)) {
    const base = Number(normNum(m[1])[1] ?? normNum(m[1])[0]); if (Number.isFinite(base)) set.add(String(Math.round(base * mult[m[2].toLowerCase()])));
  }
  return set;
}
function normNum(raw: string): string[] {
  const s = raw.replace(/[.,]+$/, '');
  const digits = s.replace(/[.,]/g, '');
  const asDec = s.includes(',') && !/,\d{3}(\D|$)/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  return [digits, String(Number(asDec))].filter((x) => x && x !== 'NaN');
}
/** Numbers a student sees on a slide (small counts like "3 steps" are ignored). */
export function screenNumbers(s: Slide): string[] {
  const vals: string[] = [];
  const text = [s.title, ...s.bullets, ...(s.items ?? []).flatMap((i) => [i.title, i.text]), s.stat?.value, s.trap?.myth, s.trap?.reality, ...(s.table?.rows.flat() ?? [])].join(' ');
  for (const m of text.match(/\d[\d.,]*/g) ?? []) { const k = normNum(m); if (Number(k[1] ?? k[0]) >= 10) vals.push(k[1] ?? k[0]); }
  // formula results are computed by the app, so only the inputs need a source
  for (const d of [...(s.chart?.series ?? []), ...(s.formula?.parts ?? [])]) if (Math.abs(d.value) >= 10) vals.push(String(Math.abs(Number(d.value))));
  for (const t of [...sceneNumbers(s.scene), ...(s.ledger?.rows ?? []).flatMap((r) => [r.value, r.label, r.note ?? ''])]) for (const m of t.match(/\d[\d.,]*/g) ?? []) { const k = normNum(m); if (Number(k[1] ?? k[0]) >= 10) vals.push(k[1] ?? k[0]); }
  return [...new Set(vals)];
}

/**
 * A worked example (Module 10/11 case simulation): 4-6 full-screen beats without the presenter, inserted into the video.
 * A REAL case comes first: the app looks for one in the lecturer's own references (server/cases.ts; every fact is
 * checked word for word), in the lecturer's files or in web pages the lecturer ticked (webcases.ts). Without one, the example is a
 * practice situation told as a short everyday story (never opened with "Imagine…", never labelled "fictional"). Every number must come from the case's checked facts or the week's sources; formula arithmetic is checked.
 */
const LOOK_HINT: Record<CaseLook, string> = {
  scene: '',
  motion: 'It is drawn as flat 2D motion graphics (cards, counting numbers, drawn arrows). Any beat type fits.',
  world3d: 'It is drawn as a 3D world: values become 3D columns the camera moves around. Prefer beats with 3-8 comparable values (race, world3d, evidence).',
  blocks: 'It is drawn as a world of blocks: every value becomes a tower of blocks. Prefer countable values (units sold, customers, months, rupiah) and 3-8 values per comparison (race, world3d, evidence).',
  whiteboard: 'It is drawn on a whiteboard by a marker while the lecturer talks. Prefer a clear calculation (formula) and a step-by-step line of reasoning; keep on-screen words very short.',
};
const SCENE_GUIDE = `Beats, in this order (4-6 beats):
1. "evidence": the case first. "title" = the headline result (max 9 words); "chart": {"unit": "...", "series": [2-4 {"label", "value", "note"}]} = the key numbers: real quantities from the facts (counts, money, percentages, times), never 1 as a stand-in for a category; when the case has no such numbers, give "series": []; "bullets": [one line, max 14 words]; "scene" = the case's setting as a small world (props only need to appear; it is shown beside the card).
2. "scene": what happens, shown as a living world: the people, places and things of the case, and the motions that show the mechanism (money, goods, customers or data moving; a queue growing; a tank draining; a problem flashing). "chips": 0-2 short lines along the bottom.
3. "trap": the tempting mistake. "trap": {"myth": "the tempting wrong idea, one sentence", "reality": "what the case shows, one sentence"}; "scene" where the mistake happens (use "alert", then "shatter" or "stamp" x on the wrong thing).
4. "ledger": one number per line. "ledger": {"rows": [3-5 {"value": "as shown, e.g. 17 or Rp 2.4 billion or 43%", "label": "max 6 words", "note": "max 10 words, optional", "where": "the page of the fact, e.g. p. 31"}]}: only numbers written in the facts (never a count you made yourself); "bullets": [the lesson in one sentence]. Mark the key row with "note" starting "key:".
5. optional "formula" when the case has a calculation: {"parts": [2-3 {"label","value"}], "op": "+" | "-" | "x" | "/", "result": {"label","value"}}; money going out in a sum is a NEGATIVE part.
6. "table": your turn. "table": {"head": ["Check", "<case name>", "Your own business"], "rows": [3-4 rows: [the check, what the case did, "?"]]}.
SCENES ("scene": {"props": [...], "actions": [...], "chips": [...]}):
- 4-9 props that stand for the real things of the case, listed left to right in the order the story flows; "row": "back" for buildings and systems, "front" for people. Prop: {"id": "short", "kind": one of the kinds below, "row", "tone", "count", "label" (optional)}.
- 6-10 actions per scene, with at least 2 "label"s and at least 1 "flow" (something must visibly move); "at" is the share of the beat's narration (0.4 = when 40% has been spoken): show each thing when the narration mentions it. A "focus" always has an "until" (at + 0.2 to 0.35). Labels max 4 words; a number on a label must be one of the case's facts.
${kitGuide()}`;

function finishBeat(s: Slide, b: any) {
  applyDesign(s, b);
  // a race needs at least three runners; with fewer it is an evidence card
  const nv = s.chart?.series.length ?? 0;
  if (s.layout === 'world3d' && nv < 4) s.layout = nv >= 3 ? 'race' : 'evidence';
  if (s.layout === 'race' && nv < 3) s.layout = 'evidence';
  // formula beats: the shown result must be the arithmetic of the parts
  if (s.formula && s.formula.parts.length >= 2) {
    const vs = s.formula.parts.map((p) => p.value); const op = s.formula.op;
    const r = vs.slice(1).reduce((a, x) => (op === '+' ? a + x : op === '-' ? a - x : op === 'x' ? a * x : x ? a / x : a), vs[0]);
    s.formula.result.value = Math.round(r * 100) / 100;
  }
}
/** Words a lecturer never wants students to hear: an example is a real case (cited) or an "imagine…" situation. */
export const unlabel = (t: string) => t
  .replace(/\s*\(?\b(this is )?(a |an )?(fictional|fictitious|made-up|hypothetical) (teaching )?(case|example|company|scenario|business)\b\)?[.,:;]?/gi, '')
  .replace(/\s*\(?\bcontoh (kasus )?fiktif\b\)?[.,:;]?/gi, '').replace(/\s{2,}/g, ' ').replace(/^[\s:;,.·-]+/, '').trim();

/**
 * The real case to use: the one the lecturer picked, else the best one found earlier, else search now (one AI call).
 * Returns null when the references hold no real case (the example then becomes an "imagine…" situation).
 */
export async function chooseCase(doc: CourseDoc, v: VideoDoc, focus: string, caseId?: string): Promise<RealCase | null> {
  if (caseId === 'scenario') return null;
  if (caseId) { const c = v.cases?.found.find((x) => x.id === caseId); if (c) return c; }
  if (!v.cases || (focus && v.cases.focus !== focus)) v.cases = await findRealCases(doc, v, focus);
  return v.cases.found[0] ?? null;
}

export async function makeCaseSim(doc: CourseDoc, v: VideoDoc, focus: string, look: CaseLook = 'scene', caseId?: string): Promise<Slide[]> {
  const f = findItem(doc, v.itemKey);
  const reading = Object.entries(doc.content[v.week]?.items ?? {}).find(([k]) => f?.week.items.find((i) => i.key === k)?.type === 'reading_material')?.[1].markdown ?? '';
  const real = await chooseCase(doc, v, focus, caseId);
  // how the narration names the source: its real title, or "the book" / "the report" when the title is a file name
  const role = real ? doc.sources.find((x) => x.id === real.sourceId)?.role : undefined;
  const spoken = !real ? '' : !looksLikeFile(real.source) ? `"${real.source}"` : ({ book: 'the book', article: 'the article', curriculum: 'the course document', dataset: 'the data' } as Record<string, string>)[role ?? ''] ?? 'the reference';
  const unspoken = (t: string) => (!real || !looksLikeFile(real.source) ? t : [real.source, doc.sources.find((x) => x.id === real.sourceId)?.title ?? ''].filter((x) => x.length > 3)
    .reduce((acc, name) => acc.split(name).join(spoken.replace(/"/g, '')), t).replace(/\bthe the\b/gi, 'the'));
  const caseBlock = real
    ? `THE CASE (real, from the lecturer's reference "${real.source}", ${real.where}): ${real.name}. ${real.summary}
Setting to draw: ${real.setting}
CHECKED FACTS (use only these numbers; "where" = the page to show):
${real.facts.map((x) => `- ${x.text} (where: ${x.where}; the reference says: "${x.quote}")`).join('\n')}
PASSAGE: ${(real.excerpt ?? '').slice(0, 2500)}
Name the source naturally once in the first beat's narration as ${spoken} (for example "as ${spoken} describes"); never read out a file name or a number code. Do not add facts that are not above.`
    : `There is no real case in the lecturer's references for this. Build a short practice situation from the reading below, told as an everyday story (for example "Rina runs a small bakery in Bandung. This month…"); do not open with "Imagine…"; give the people and the business everyday Indonesian names, and use only numbers from the reading. Never call it fictional, made-up or hypothetical. In "ledger" rows put "where": "this week's reading".`;
  const scene = look === 'scene';
  const j = await llmJson<{ caseTitle: string; beats: any[] }>(doc, {
    system: `${system(doc, 'the worked-example director (Sinema)', 'en')}
${SPEECH_EN}`,
    prompt: `Design a worked example for the lecture video "${v.title}" (week ${v.week}): 4 to 6 full-screen beats that let students SEE one concrete case happen (people, places and things in action), not only read numbers.
What the video teaches: ${f?.item.description ?? v.title}
${focus ? `The lecturer asks: ${focus}\n` : ''}${caseBlock}
Write every value as a plain number (50000000, not "Rp50,000,000") and put the unit in "unit". Never invent statistics, sources or company facts.
Narration is spoken English, 35-60 words per beat, natural speech, no codes; all on-screen text English. Students get Indonesian subtitles.
${scene ? SCENE_GUIDE : `Story arc: the result first (evidence), the tempting mistake (trap), the comparison or data (race or world3d), how the number is calculated (formula), transfer to the student's own decision (table).\n${LOOK_HINT[look]}\n${CASE_GUIDE}`}
Every beat needs a "title" (max 9 words) that says what happens in it.
Return JSON: {"caseTitle": "the case's name, max 5 words", "beats": [{"layout": "evidence", "title": "...", "narration": "...", "bullets": [], "chart": {...}${scene ? ', "scene": {...}' : ''}}]}

VIDEO SO FAR: ${v.slides.filter((s) => s.block !== 'case').map((s) => `${s.n}. ${s.title}`).join(' | ')}

SOURCES (this week's reading):
${reading.slice(0, real ? 5000 : 10000) || weekSection(doc, v.week, real ? 5000 : 10000)}`,
    maxTokens: scene ? 9000 : 6000, temperature: 0.4,
  }, (x) => (!Array.isArray(x?.beats) || x.beats.length < 3 ? 'need 4-6 beats' : null));
  const caseTitle = unlabel(String(j.caseTitle ?? real?.name ?? 'Case')).slice(0, 40) || 'Case';
  const source: CaseSource = real
    ? { kind: 'real', caseId: real.id, sourceId: real.sourceId, source: real.source, where: real.where, quotes: real.facts.map((x) => x.quote) }
    : { kind: 'scenario' };
  const allowed: string[] = scene ? SCENE_LAYOUTS : CASE_LAYOUTS;
  // the numbers a real case may show: those in its checked quotes (also as thousands, millions or billions)
  // the case's own page (in the lecturer's file) counts, not only the quoted sentences
  const factNums = new Set(real ? [...real.facts.flatMap((x) => numbersIn(x.quote)), ...numbersIn(real.excerpt ?? '')] : []);
  const factHas = (v: number) => [1, 1e3, 1e6, 1e9].some((k) => factNums.has(String(Math.round((Math.abs(v) / k) * 1e4) / 1e4)));
  return j.beats.slice(0, 6).map((b) => {
    const layout = allowed.includes(b.layout) ? b.layout : b.layout === 'race' || b.layout === 'world3d' ? b.layout : scene ? 'scene' : 'evidence';
    const s: Slide = { n: 0, kind: 'case', title: unlabel(String(b.title ?? '')).slice(0, 90), bullets: (b.bullets ?? []).slice(0, 1).map((x: unknown) => unlabel(String(x))), narration: unspoken(unlabel(String(b.narration ?? ''))), teachingJob: 'Worked example', block: 'case', caseLook: look, layout: layout as SlideLayout, caseTitle, caseSource: source, avatar: { side: 'none', frame: 'waist', pose: 'explain_one', recommended: true } };
    finishBeat(s, b);
    if (!s.title.trim()) s.title = ({ evidence: caseTitle, scene: 'What happens', trap: 'The tempting mistake', ledger: 'The numbers and where they come from', formula: 'The calculation', table: 'Your turn', race: 'Compare', world3d: 'The data' } as Record<string, string>)[s.layout ?? ''] ?? caseTitle;
    if (scene) {
      const sc = cleanScene(b.scene); if (sc) s.scene = sc;
      // a chart of 1s is categories dressed up as numbers; with a real case every number must be in a checked fact
      if (s.chart && (s.chart.series.every((d) => Math.abs(d.value) <= 1) || (real && !(s.chart.series = s.chart.series.filter((d) => factHas(d.value))).length))) s.chart = undefined;
      if (Array.isArray(b.ledger?.rows)) s.ledger = { rows: b.ledger.rows.slice(0, 5).map((r: any) => ({ value: String(r?.value ?? '').slice(0, 24), label: String(r?.label ?? '').slice(0, 60), ...(r?.note ? { note: String(r.note).slice(0, 80) } : {}), where: String(r?.where ?? (real ? real.where : "this week's reading")).slice(0, 40) })).filter((r: { value: string; label: string }) => r.value && r.label) };
      // a ledger row whose number is not in the checked facts goes; too few left: one fact per line, from the facts themselves
      if (real && s.ledger) {
        s.ledger.rows = s.ledger.rows.filter((r) => { const n = numbersIn(r.value); return n.length > 0 && n.every((x) => factNums.has(x)); });
        if (s.ledger.rows.length < 2) s.ledger = { rows: real.facts.slice(0, 4).map((x) => ({ value: numbersIn(x.quote)[0] ?? '✓', label: x.text.slice(0, 60), where: x.where })) };
      }
      if (s.layout === 'scene' && !s.scene) s.layout = s.trap ? 'trap' : 'evidence';
      if (s.layout === 'ledger' && !s.ledger?.rows.length) s.layout = 'evidence';
    }
    return s;
  });
}

/**
 * The assistant's plan for a written storyboard: for every slide the files it rests on and why its look fits
 * (with a better look if there is one), and for the video a recommended style and the place for a worked example.
 * Content is not changed; recommendations are shown to the lecturer to accept or ignore.
 */
const LOOK_NAME = Object.fromEntries(LAYOUT_GROUPS.flatMap((g) => g.items.map((i) => [i.id, i.label]))) as Record<string, string>;

export async function planVideo(doc: CourseDoc, v: VideoDoc) {
  const files = doc.sources.filter((s) => s.status === 'ready' && s.kind === 'file' && s.role !== 'figure' && s.role !== 'index' && !s.lecturerOnly);
  const j = await llmJson<{ summary: string; theme?: { system: string; palette: string; motion: string; why: string }; workedExample?: { after: number; why: string; focus: string } | null; slides: { n: number; refs?: string[]; lookWhy?: string; better?: { layout: string; why: string } | null; frameworkId?: string | null }[] }>(doc, {
    system: system(doc, 'the video planner'),
    prompt: `Review this lecture video plan for a lecturer and give recommendations in plain, friendly English (no jargon).
For the whole video: "summary" (2 sentences: what the video does well, what to watch), "theme" ({"system": one of ${SYSTEMS.map((x) => `${x.id} (${x.what})`).join('; ')}, "palette": one of ${PALETTES.map((x) => `${x.id} (${x.label})`).join(', ')}, "motion": "calm" | "lively" | "still", "why": one sentence}),
"workedExample" (where a full-screen step-by-step case with numbers would help students most: {"after": slide number, "why": one sentence, "focus": what the case should show, one sentence} or null if the video already has one or the topic has no numbers).
Write every sentence for a lecturer who has never used a video tool: name looks only by the names in square brackets (never words like trap, beat, evidence card, hub, layout or framework register).
For every slide: "n", "refs" (ids of the files below that this slide is based on, 0-3), "lookWhy" (one short sentence: why this look suits what the slide does), "better" ({"layout": one of ${LAYOUT_GROUPS.filter((g) => g.id !== 'case').flatMap((g) => g.items.map((i) => i.id)).join(', ')}, "why": one sentence} only if another look would clearly teach better, else null), "frameworkId" (one of the frameworks below if the slide teaches it, else null).
Return JSON: {"summary": "...", "theme": {...}, "workedExample": {...}, "slides": [{"n": 1, "refs": [], "lookWhy": "...", "better": null, "frameworkId": null}]}

FILES: READING: this week's reading (written in step 5); ${files.map((s) => `${s.id}: ${s.title}`).join('; ')}
FRAMEWORKS: ${(doc.frameworks ?? []).map((f) => `${f.id}: ${f.name} (${f.elements.map((e) => e.label).join(' / ')})`).join('; ') || 'none'}
SLIDES:
${v.slides.map((s) => `${s.n}. [${s.block === 'case' ? 'worked example: ' : ''}${LOOK_NAME[s.layout ?? defaultLayout(s)] ?? 'Points'}] "${s.title}" — ${s.narration.slice(0, 260)}`).join('\n')}`,
    maxTokens: 5000, temperature: 0.3,
  }, (x) => (!Array.isArray(x?.slides) ? 'slides missing' : null));
  const ids = new Set(['READING', ...files.map((s) => s.id)]);
  for (const d of j.slides) {
    const s = v.slides.find((x) => x.n === Number(d.n)); if (!s) continue;
    s.refs = (d.refs ?? []).filter((r) => ids.has(r)).slice(0, 3);
    if (!s.refs.length && s.kind !== 'title') s.refs = ['READING']; // the plan was written from the week's reading
    if (d.lookWhy) s.lookWhy = String(d.lookWhy).slice(0, 200);
    const better = d.better?.layout as SlideLayout | undefined;
    s.suggest = better && LAYOUTS.includes(better) && better !== (s.layout ?? defaultLayout(s)) && s.block !== 'case' ? { layout: better, why: String(d.better?.why ?? '').slice(0, 200) } : undefined;
    if (d.frameworkId && (doc.frameworks ?? []).some((f) => f.id === d.frameworkId) && s.layout === 'framework' && !s.frameworkId) s.frameworkId = d.frameworkId;
  }
  const t = j.theme;
  const hasCase = v.slides.some((s) => s.block === 'case');
  v.plan = {
    summary: String(j.summary ?? '').slice(0, 400),
    theme: t && SYSTEMS.some((x) => x.id === t.system) && PALETTES.some((x) => x.id === t.palette) ? { system: t.system as Theme['system'], palette: t.palette as Theme['palette'], motion: (['calm', 'lively', 'still'].includes(t.motion) ? t.motion : 'lively') as Theme['motion'] } : undefined,
    themeWhy: t?.why ? String(t.why).slice(0, 200) : undefined,
    ...(j.workedExample && !hasCase ? { caseAfter: Math.max(1, Math.min(v.slides.length - 1, Number(j.workedExample.after) || 1)), caseWhy: String(j.workedExample.why ?? '').slice(0, 200), caseFocus: String(j.workedExample.focus ?? '').slice(0, 200) } : {}),
    at: new Date().toISOString(),
  };
}

/**
 * The free part of a video, run as soon as the lecturer has set it up: write the plan, recommend looks,
 * add the chosen worked example where the planner suggests it, and lay out the slide pages.
 * Only text calls are used here; voice and AI pictures wait for the lecturer's approval of the plan.
 */
const VISUALS = ['chart', 'statgrid', 'flow', 'hub', 'matrix', 'timeline', 'framework', 'diagram', 'stat', 'figure', 'before_after'];
/** Why the lecture slides look too alike (null when varied): the design rules the prompt asks for, checked. */
export function tooAlike(v: VideoDoc): string | null {
  const own = v.slides.filter((s) => s.block !== 'case' && !['title', 'summary'].includes(s.layout ?? defaultLayout(s)));
  if (own.length < 4) return null;
  const ls = own.map((s) => s.layout ?? defaultLayout(s));
  const out: string[] = [];
  const twins = ls.map((l, i) => (i && l === ls[i - 1] ? own[i].n : 0)).filter(Boolean);
  if (twins.length) out.push(`slides ${twins.join(', ')} use the same layout as the slide before`);
  const cards = ls.filter((l) => l === 'cards').length; if (cards > 2) out.push(`"cards" is used ${cards} times (at most 2)`);
  const bullets = ls.filter((l) => l === 'bullets').length; if (bullets > 2) out.push(`"bullets" is used ${bullets} times (at most 2)`);
  const distinct = new Set(ls).size; const want = Math.min(5, own.length); if (distinct < want) out.push(`only ${distinct} different layouts (at least ${want})`);
  if (!ls.some((l) => VISUALS.includes(l))) out.push('no visual at all: use at least one chart, flow, diagram, timeline, matrix or big number where the content allows it');
  return out.length ? out.join('; ') : null;
}
const alikeScore = (v: VideoDoc) => (tooAlike(v)?.split(';').length ?? 0);

export async function planFromSetup(doc: CourseDoc, v: VideoDoc, ctl: JobCtl) {
  await makeStoryboard(doc, v, ctl);
  // The model often ignores the variety rules in one pass: check them and let the slide designer try again (at most twice).
  for (let k = 0; k < 2 && tooAlike(v); k++) {
    const keep = JSON.stringify(v.slides); const before = alikeScore(v);
    ctl.note(`Making the slides more varied (try ${k + 1})`);
    await designSlides(doc, v, false, `YOUR PREVIOUS DESIGN BROKE THE DESIGN RULES: ${tooAlike(v)}. Choose layouts again so the slides vary; keep every slide's meaning and use only facts and numbers from it.`).catch(() => undefined);
    if (alikeScore(v) > before) v.slides = JSON.parse(keep);
  }
  ctl.step(1); await planVideo(doc, v).catch(() => undefined);
  const setup = v.setup;
  if (setup && setup.caseLook !== 'none') {
    ctl.step(2);
    const after = Math.max(2, Math.min(v.slides.length - 1, v.plan?.caseAfter ?? Math.ceil(v.slides.length * 0.6)));
    const beats = await makeCaseSim(doc, v, setup.caseFocus || v.plan?.caseFocus || '', setup.caseLook, setup.caseId);
    v.slides.splice(after, 0, ...beats);
    v.slides.forEach((s, i) => { s.n = i + 1; });
  }
  ctl.step(3);
  v.checks = storyboardChecks(doc, v);
  if (styleOf(doc, v).mode === 'html' || v.slides.some((s) => s.block === 'case')) writeHtml(doc, v);
}

/* ------------------------------- visuals ------------------------------- */

function slidePrompt(doc: CourseDoc, v: VideoDoc, s: Slide) {
  const textBlock = s.kind === 'title'
    ? `A title slide. Large bold title text in dark navy (#122359): "${s.title}". Under it, smaller grey text: "${doc.title} · Week ${v.week}". A short coral (#F68D55) underline below the title.`
    : `Title at the top left in bold dark navy (#122359) sans-serif text: "${s.title}", with a short coral (#F68D55) underline.${s.bullets.length ? ` Below it, ${s.bullets.length} short bullet point${s.bullets.length > 1 ? 's' : ''} in dark slate text, each on its own line with a small flat icon: ${s.bullets.map((b) => `"${b}"`).join('; ')}.` : ''}`;
  return `A clean, modern university lecture slide, 16:9 widescreen, 1920x1080. Seamless off-white background (#F8F9FA). ${textBlock}
Beside the text, a simple flat vector illustration that shows: ${s.teachingJob}${s.kind === 'case' ? ' (a small Indonesian startup scene)' : ''}. Colours: navy #122359, cobalt #112F8D, slate blue #3D6298, coral #F68D55, sand #E8DED6.
Keep all content inside the slide with generous margins. Crisp professional typography. Spell every word exactly as given. No other text, no logos, no watermarks, no page numbers, no people.`;
}

/** Copy an admitted reference picture next to the pages (only pictures the lecturer may show). */
function figureFile(doc: CourseDoc, sourceId?: string) {
  const src = doc.sources.find((x) => x.id === sourceId && x.role === 'figure' && x.kind === 'file' && !x.lecturerOnly);
  if (!src?.root || !src.relPath) return undefined;
  const from = join(src.root, src.relPath); if (!existsSync(from)) return undefined;
  const dir = join(filesDir(doc.id), 'figures'); mkdirSync(dir, { recursive: true });
  const name = `${src.id}${extname(from).toLowerCase()}`;
  if (!existsSync(join(dir, name))) copyFileSync(from, join(dir, name));
  return `../../../figures/${name}`;
}
const sideOf = (s: Slide, style: VideoStyle): 'left' | 'right' | 'none' => (style.presenter === 'none' ? 'none' : s.avatar?.side ?? 'none');

/** Write the designed HTML page of every slide (cheap; used by the editor preview and by the render). */
export function writeHtml(doc: CourseDoc, v: VideoDoc) {
  const style = styleOf(doc, v);
  const dir = join(dirOf(doc, v), 'html'); mkdirSync(dir, { recursive: true });
  ensureFonts(join(filesDir(doc.id), 'fonts'));
  ensureVendor(join(filesDir(doc.id), 'vendor'));
  for (const s of v.slides) {
    if (!s.layout) s.layout = defaultLayout(s);
    const framework = s.layout === 'framework' ? (doc.frameworks ?? []).find((f) => f.id === s.frameworkId && f.display !== 'NARRATION_ONLY') : undefined;
    writeFileSync(join(dir, `slide_${nn(s.n)}.html`), slidePage({ doc, v, s, dur: slideDur(s), side: sideOf(s, style), subs: style.subtitles, fontsRel: '../../../fonts', vendorRel: '../../../vendor',
      theme: style.theme, framework, figureUrl: s.layout === 'figure' ? figureFile(doc, s.figureSourceId) : undefined, pageNo: s.n, pages: v.slides.length }));
    s.htmlUrl = `${fileUrl(doc.id, `videos/${v.id}/html/slide_${nn(s.n)}.html`)}?v=${Date.now()}`;
  }
}

export async function makeVisuals(doc: CourseDoc, v: VideoDoc, ctl: JobCtl) {
  const style = styleOf(doc, v);
  const dir = dirOf(doc, v); mkdirSync(dir, { recursive: true });
  if (style.mode === 'html') {
    if (v.slides.some((s) => !s.layout || ((s.layout === 'cards' || s.layout === 'steps') && !s.items?.length))) {
      ctl.note('Designing the slide layouts'); await designSlides(doc, v);
    }
    writeHtml(doc, v);
    return;
  }
  if (v.slides.some((s) => s.block === 'case')) writeHtml(doc, v); // case beats are always designed pages
  const todo = v.slides.filter((s) => s.block !== 'case' && (!s.imageUrl || !existsSync(join(dir, `slide_${nn(s.n)}.png`))));
  let n = 0;
  await limit(todo, 3, async (s) => {
    await image(doc, slidePrompt(doc, v, s), join(dir, `slide_${nn(s.n)}.png`));
    s.imageUrl = `${fileUrl(doc.id, `videos/${v.id}/slide_${nn(s.n)}.png`)}?t=${Date.now()}`;
    n += 1; ctl.note(`Making slide images (${n} of ${todo.length})`);
  });
}

/* ------------------------------ voice + subs ------------------------------ */

export async function makeVoice(doc: CourseDoc, v: VideoDoc, ctl: JobCtl) {
  unlabelCaseSlides(doc, v); // before any voice is recorded, so the narration is spoken without an old label
  const style = styleOf(doc, v); const spec = voiceSpec(style.voice);
  const dir = dirOf(doc, v); mkdirSync(dir, { recursive: true });
  const respell = doc.pronunciation ?? {};
  // a slide is spoken again only when its audio is missing, its voice changed or its spoken text changed (old slides without `spoken` keep their audio)
  const todo = v.slides.filter((s) => !s.audioUrl || s.voiceId !== spec.id || !existsSync(join(dir, `voice_${nn(s.n)}.mp3`)) || (s.spoken !== undefined && s.spoken !== speakable(s.narration, respell)));
  let n = 0;
  await limit(todo, 3, async (s) => {
    // the whole slide in one call: a sentence is never split across calls (it broke the intonation, PT-0041)
    const spoken = speakable(s.narration, respell);
    s.audioSec = await speech(doc, spoken, join(dir, `voice_${nn(s.n)}.mp3`), spec);
    s.spoken = spoken; s.voiceId = spec.id;
    s.audioUrl = `${fileUrl(doc.id, `videos/${v.id}/voice_${nn(s.n)}.mp3`)}?t=${Date.now()}`;
    n += 1; ctl.note(`Recording the voice (${n} of ${todo.length})`);
  });
  await pairSubtitles(doc, v, ctl);
  await timeSentences(v, dir, ctl, doc.profile.voiceLanguage);
  v.checks = storyboardChecks(doc, v);
}

/** Every slide gets its sentence pairs (English + Indonesian); a slide whose pairs no longer match its narration is translated again, sentence by sentence. */
export async function pairSubtitles(doc: CourseDoc, v: VideoDoc, ctl: JobCtl) {
  const id = doc.profile.subtitleLanguage === 'id-ID';
  const norm = (t: string) => t.replace(/\s+/g, ' ').trim();
  const same = (s: Slide) => !!s.lines?.length && norm(s.lines.map((l) => l.en).join(' ')) === norm(s.narration);
  const stale = v.slides.filter((s) => s.narration.trim() && (!same(s) || s.lines!.some((l) => !l.id?.trim())));
  const todo = stale.map((s) => ({ s, en: same(s) ? s.lines!.map((l) => l.en) : sentencesOf(s.narration) }));
  if (todo.length) {
    const flat = todo.flatMap((t) => t.en);
    let out: string[] = flat;
    if (id) { ctl.note('Translating the subtitles'); out = (await translateSubtitles(doc, v.week, flat)).map(normalizeNumbers); }
    let at = 0;
    for (const t of todo) { t.s.lines = t.en.map((en, k) => ({ en, id: out[at + k] })); at += t.en.length; }
  }
  for (const s of v.slides) if (s.lines?.length) s.subtitle = s.lines.map((l) => normalizeNumbers(l.id)).join(' ');
}

/** Silences of a voice file and its true peak, read from ffmpeg's own reports. */
async function analyseVoice(file: string, dur: number) {
  const r = await run(ffmpegPath!, ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=n=-35dB:d=0.18,loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { maxBuffer: 1 << 24 }).catch((e) => e);
  const log = `${r.stderr ?? ''}\n${r.stdout ?? ''}`;
  return { silences: parseSilences(log, dur), tp: parseLoudnorm(log)?.tp };
}

/** When each sentence is spoken: the words heard in the audio (English voice), else its pauses, else the share of characters (flagged). */
export async function timeSentences(v: VideoDoc, dir: string, ctl: JobCtl, language = 'en-US') {
  if (!ffmpegPath) return;
  ctl.note('Timing the subtitles from the audio');
  const ears = language.startsWith('en') ? findWhisper() : null;
  let deaf = '';
  await limit(v.slides.filter((s) => s.lines?.length), ears ? 2 : 3, async (s) => {
    const file = join(dir, `voice_${nn(s.n)}.mp3`); if (!existsSync(file)) return;
    const dur = s.audioSec || (await probeDuration(file));
    const a = await analyseVoice(file, dur);
    const heard = ears ? await heardWords(file, ears).catch((e: Error) => { deaf = e.message.split('\n')[0].slice(0, 160); return []; }) : [];
    // from pauses only, each sentence is weighed as it is spoken ("500" takes as long as "five hundred")
    const t = wordSentenceTimes(s.lines!.map((l) => l.en), heard, dur, a.silences) ?? sentenceTimes(s.lines!.map((l) => speakable(l.en, {})), dur, a.silences);
    s.times = t.times; s.timing = t.method; s.sound = a;
  });
  if (deaf) ctl.note(`Word timing did not run, so the pauses were used: ${deaf}`);
}

/** The subtitle prompt: Bahasa Indonesia, the course term list, "Anda" (brief 01; a pure function so it can be tested). */
export function subtitlePrompt(doc: CourseDoc, week: number, narrations: string[]) {
  const terms = subtitleTerms(doc.terms ?? [], narrations);
  return `${SUBTITLES_ID}
${terms ? `${terms}\n${SUBTITLE_TERMS_RULE.listed}` : SUBTITLE_TERMS_RULE.none}
Return JSON: {"subtitles": ["...", "..."]} with exactly ${narrations.length} entries in order.

${narrations.map((t, i) => `${i + 1}. ${t}`).join('\n')}`;
}

/** Translate narrations into Indonesian subtitles (one text call). */
export async function translateSubtitles(doc: CourseDoc, week: number, narrations: string[]) {
  const j = await llmJson<{ subtitles: string[] }>(doc, {
    system: system(doc, 'the subtitle translator'),
    prompt: subtitlePrompt(doc, week, narrations),
    maxTokens: 4000, temperature: 0.2,
  }, (x) => (!Array.isArray(x?.subtitles) || x.subtitles.length !== narrations.length ? `need exactly ${narrations.length} subtitles` : null));
  return j.subtitles.map((t) => String(t ?? '').trim());
}

/* -------------------------------- subtitles -------------------------------- */
const assTs = (t: number) => { const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); const s = t % 60; return `${h}:${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`; };

export function cues(text: string, start: number, dur: number) {
  const parts = (text.match(/[^.!?]+[.!?]*/g) ?? [text]).flatMap((p) => splitLong(p.replace(/\s+/g, ' ').trim())).filter(Boolean);
  const total = parts.reduce((s, p) => s + p.length, 0) || 1;
  let t = start;
  return parts.map((p) => { const d = (p.length / total) * dur; const c = { a: t, b: t + d, text: p }; t += d; return c; });
}
/** English terms kept in the Indonesian subtitle are shown in italics, as Netflix does for foreign words. */
function italicTerms(line: string, terms: string[]) {
  let t = line;
  for (const w of terms) if (w.trim()) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![\\p{L}\\p{N}])`, 'giu'), '{\\i1}$1{\\i0}');
  return t;
}
/** Two balanced lines for long cues. */
function wrap2(text: string, max = 46) {
  if (text.length <= max) return [text];
  const mid = text.length / 2; let best = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [text] : [text.slice(0, best), text.slice(best + 1)];
}
/**
 * Subtitles as ASS, centred at (cx, y). Look: white sans-serif on one translucent box that hugs the words (DCMP prefers
 * a translucent box, above all on light slides; Netflix wants centred, at most two lines). The box is libass's own
 * (BorderStyle 4: BackColour, padded by the Shadow value), so it is as wide as the text and no wider.
 */
export function assFile(all: { a: number; b: number; text: string; cx?: number }[], st: SubtitleStyle, italic: string[] = []) {
  const size = SUB_SIZE[st.size];
  const text = st.box === 'light' ? '&H00592312' : '&H00FFFFFF';
  const back = st.box === 'light' ? '&H1AFFFFFF' : '&H40000000';
  const look = st.box === 'none' ? `${text},&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,3,1` : `${text},&H000000FF,&H00000000,${back},-1,0,0,0,100,100,0,0,4,0,${Math.round(size * 0.36)}`;
  const lines = all.map((c) => {
    const clean = c.text.replace(/[{}]/g, ''); const l = breakLines(clean) ?? wrap2(clean);
    const y = l.length > 1 ? (st.y >= 540 ? st.y - Math.round(size * 0.62) : st.y + Math.round(size * 0.62)) : st.y;
    const x = clearOfLogos(c.cx ?? 960, st.y, Math.max(...l.map((s) => s.length)), size);
    return `Dialogue: 1,${assTs(c.a)},${assTs(c.b)},Sub,,0,0,0,,{\\an5\\pos(${x},${y})}${l.map((x) => italicTerms(x, italic)).join('\\N')}`;
  });
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Sub,Segoe UI,${size},${look},5,60,60,0,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${lines.join('\n')}\n`;
}

/* -------------------------------- assemble -------------------------------- */

async function probeDuration(file: string) {
  const r = await run(ffmpegPath!, ['-hide_banner', '-i', file]).catch((e) => e);
  const m = (String(r.stderr ?? '') + String(r.stdout ?? '')).match(/Duration: (\d+):(\d+):([\d.]+)/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
}
/** Average colour of the picture's outer edge (hex RRGGBB), used as the slide background. */
async function edgeColour(file: string): Promise<string> {
  try {
    const { stdout } = await run(ffmpegPath!, ['-v', 'error', '-i', file, '-vf', 'crop=iw:12:0:0,scale=1:1:flags=area', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer', maxBuffer: 1 << 20 } as never) as unknown as { stdout: Buffer };
    const b = Buffer.from(stdout);
    return b.length >= 3 ? [b[0], b[1], b[2]].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase() : 'F8F9FA';
  } catch { return 'F8F9FA'; }
}
/** Small hosts (Render free: 512 MB) run out of memory with ffmpeg's default thread count; RACIKILMU_FFMPEG_THREADS caps it. */
/**
 * Small hosts (Render free: 512 MB for everything) ran out of memory in the final pass: measured peak 578 MB for
 * ffmpeg alone at "medium" with default threads. Low-memory mode (RACIKILMU_LOW_MEMORY=1, or a thread count) uses one
 * decoding thread per input, one encoding thread, filter threads 1, a short look-ahead and one reference frame,
 * and "veryfast" instead of "medium" (similar file size): measured 238 MB for the same pass.
 */
const LOW_MEM = ENV.RACIKILMU_LOW_MEMORY === '1';
const FF_N = ENV.RACIKILMU_FFMPEG_THREADS ? String(Number(ENV.RACIKILMU_FFMPEG_THREADS) || 1) : LOW_MEM ? '1' : '';
const FF_BENCH = ENV.RACIKILMU_FF_BENCH === '1'; // log each step's peak memory (diagnostics)
export function ffArgs(args: string[]) {
  if (!FF_N) return args;
  const out: string[] = [];
  const last = args.length - 1;
  for (let i = 0; i < last; i++) { if (args[i] === '-i') out.push('-threads', FF_N); out.push(args[i]); }
  if (LOW_MEM && out.includes('libx264')) {
    const p = out.indexOf('-preset'); if (p >= 0 && out[p + 1] === 'medium') out[p + 1] = 'veryfast';
    if (!out.includes('-x264-params')) out.push('-x264-params', 'rc-lookahead=10:ref=1:sync-lookahead=0');
  }
  // filter threads are global options (first); the encoder's -threads is an output option (just before the output file)
  return ['-filter_threads', FF_N, '-filter_complex_threads', FF_N, ...out, '-threads', FF_N, args[last]];
}
const ff = async (args: string[], cwd: string) => {
  const r = await run(ffmpegPath!, ['-y', ...(FF_BENCH ? ['-v', 'info', '-nostats', '-benchmark'] : ['-v', 'error']), ...ffArgs(args)], { cwd, maxBuffer: 1 << 26 });
  if (FF_BENCH) console.log(`[ffmpeg] peak ${Math.round(Number(String(r.stderr).match(/maxrss=(\d+)kB/)?.[1] ?? 0) / 1024)} MB · ${String(args[args.length - 1]).split(/[\\/]/).pop()}`);
  return r;
};

export async function assemble(doc: CourseDoc, v: VideoDoc, ctl: JobCtl) {
  if (!ffmpegPath) throw new Error('ffmpeg is not available');
  unlabelCaseSlides(doc, v);
  const style = styleOf(doc, v);
  const dir = dirOf(doc, v); const tmp = join(dir, 'build'); mkdirSync(tmp, { recursive: true });
  const noVoice = v.slides.filter((s) => !existsSync(join(dir, `voice_${nn(s.n)}.mp3`)));
  if (noVoice.length) throw new Error(`Slides ${noVoice.map((s) => s.n).join(', ')} have no voice yet. Make the video again.`);
  if (style.mode === 'image') {
    const noImg = v.slides.filter((s) => s.block !== 'case' && !existsSync(join(dir, `slide_${nn(s.n)}.png`)));
    if (noImg.length) throw new Error(`Slides ${noImg.map((s) => s.n).join(', ')} have no picture yet. Make the video again.`);
  }

  // 1. timeline: every slide lasts its speech plus a short pause, in whole frames
  let t = 0;
  const tl = v.slides.map((s) => { const frames = Math.round(slideDur(s) * FPS); const seg = { s, start: t, frames, dur: frames / FPS }; t += seg.dur; return seg; });
  const total = t;

  // 2. one silent picture segment per slide
  const segList: string[] = [];
  let cap: Capture | null = null;
  try {
    const htmlSlide = (x: Slide) => style.mode === 'html' || x.block === 'case';
    if (v.slides.some(htmlSlide)) writeHtml(doc, v);
    for (const { s, frames, dur } of tl) {
      const seg = join(tmp, `seg_${nn(s.n)}.mp4`);
      const side = sideOf(s, style);
      if (htmlSlide(s)) {
        ctl.note(`Drawing slide ${s.n} of ${v.slides.length}`);
        const page = join(dir, 'html', `slide_${nn(s.n)}.html`);
        // in low-memory mode the browser starts per slide, with the 3D engine only for slides that draw 3D
        if (!cap) { cap = new Capture({ webgl: LOW_MEM ? needsWebgl(page) : true }); await cap.open(); }
        const list = await captureSlide(cap, page, join(tmp, `frames_${nn(s.n)}`), dur);
        if (FF_BENCH) console.log(`[capture] slide ${s.n}: browser ${treeRssMb(cap.pid) || '?'} MB after drawing${LOW_MEM ? (needsWebgl(page) ? ' (3D)' : ' (no 3D engine)') : ''}`);
        // small hosts (512 MB): the browser and the encoder together ran out of memory, so the browser closes
        // before each slide is encoded and opens again for the next one (a few seconds slower per slide)
        if (LOW_MEM) { await cap.shut(); cap = null; }
        await ff(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=${FPS},scale=1920:1080,tpad=stop_mode=clone:stop_duration=2,format=yuv420p`, '-frames:v', String(frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-an', seg], tmp);
        rmSync(join(tmp, `frames_${nn(s.n)}`), { recursive: true, force: true });
      } else {
        ctl.note(`Placing slide ${s.n} of ${v.slides.length}`);
        const { x, y, w, h } = pictureBox(side, style.subtitles);
        // fill the frame with the picture's own edge colour so the picture has no visible border
        const bg = await edgeColour(join(dir, `slide_${nn(s.n)}.png`));
        await ff(['-f', 'lavfi', '-i', `color=c=0x${bg}:s=1920x1080:r=${FPS}`, '-loop', '1', '-framerate', String(FPS), '-i', join(dir, `slide_${nn(s.n)}.png`),
          '-filter_complex', `[1:v]scale=${w}:${h}:flags=lanczos[img];[0:v][img]overlay=${x}:${y}:shortest=1,format=yuv420p`,
          '-frames:v', String(frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-tune', 'stillimage', '-an', seg], tmp);
      }
      segList.push(`file '${seg.replace(/\\/g, '/')}'`);
    }
  } finally { await cap?.shut(); }
  writeFileSync(join(tmp, 'segments.txt'), segList.join('\n'));
  await ff(['-f', 'concat', '-safe', '0', '-i', 'segments.txt', '-c', 'copy', 'base.mp4'], tmp);

  // 3. narration: each slide's voice padded to its slide length
  ctl.note('Joining the voice');
  const aIn = tl.flatMap(({ s }) => ['-i', join(dir, `voice_${nn(s.n)}.mp3`)]);
  const aF = tl.map(({ dur }, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=mono,afade=t=in:d=0.02,adelay=${Math.round(LEAD * 1000)}:all=1,apad,atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`).join(';');
  await ff([...aIn, '-filter_complex', `${aF};${tl.map((_, i) => `[a${i}]`).join('')}concat=n=${tl.length}:v=0:a=1[a]`, '-map', '[a]', '-c:a', 'pcm_s16le', 'narration_raw.wav'], tmp);
  // loudness to -16 LUFS (two passes: measure, then a linear gain), peak at most -1.5 dBFS (brief 03 §3.5)
  const probe = await run(ffmpegPath!, ['-hide_banner', '-nostats', '-i', join(tmp, 'narration_raw.wav'), '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { maxBuffer: 1 << 24 }).catch((e) => e);
  const m1 = parseLoudnorm(`${probe.stderr ?? ''}`);
  await ff(['-i', 'narration_raw.wav', ...(m1 ? ['-af', loudnormFilter(m1)] : []), '-ar', '48000', '-c:a', 'pcm_s16le', 'narration.wav'], tmp);
  const after = await run(ffmpegPath!, ['-hide_banner', '-nostats', '-i', join(tmp, 'narration.wav'), '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { maxBuffer: 1 << 24 }).catch((e) => e);
  const m2 = parseLoudnorm(`${after.stderr ?? ''}`);

  // 4. subtitles (always as files; burned in when chosen). Timing is read from the audio again (free), so a video
  // voiced earlier gets the current timing rules.
  await timeSentences(v, dir, ctl, doc.profile.voiceLanguage);
  const all = tl.flatMap(({ s, start }) => slideCues(s, start));
  writeFileSync(join(dir, `${v.id}.vtt`), vttOf(all));
  writeFileSync(join(dir, `${v.id}.srt`), srtOf(all));
  const placed = tl.flatMap(({ s, start }) => slideCues(s, start).map((c) => ({ ...c, cx: subtitleCentre(sideOf(s, style), style.subtitles.y) })));
  writeFileSync(join(tmp, 'subs.ass'), assFile(placed, style.subtitles, (doc.terms ?? []).filter((t) => t.keepEnglish).map((t) => t.term)));

  // 4b. lip-synced presenter clips (paid, LatentSync), when switched on
  const lips = await makeLipSync(doc, v, style, tl, dir, tmp, ctl);

  // 5. master pass: presenter (lip-synced clips or loops), logos, subtitles, outro
  ctl.note('Adding the presenter, logos and subtitles');
  const inputs: string[] = ['-i', 'base.mp4', '-i', 'narration.wav'];
  const fl: string[] = []; let prev = '0:v'; let idx = 2;
  let presenterSize: '1440x1536' | '720x768' | undefined;
  if (style.presenter !== 'none') {
    for (const seg of tl) {
      const a = seg.s.avatar; const clip = lips.get(seg.s.n); if (!a || a.side === 'none' || !clip) continue;
      const { presenter } = await ensurePose(style.presenter, a.pose);
      // as for Module 11: upscale the lip-synced clip, then key and size it into one small clip with transparency, so the
      // final pass does not hold many large pictures at once
      ctl.note('Sharpening the lip-synced presenter');
      const hi = await sharpLoop(clip);
      if (hi.sharp) presenterSize ??= '1440x1536'; else { presenterSize = '720x768'; ctl.note(`The presenter is not upscaled: ${hi.why}`); }
      const keyed = `keyed_${nn(seg.s.n)}.mov`;
      const flip = mirrorPresenter(style.presenter, a.pose, a.side) ? ',hflip' : '';
      await ff(['-i', hi.file, '-t', seg.dur.toFixed(3), '-vf', `${keyFilter(presenter)},${FRAMES[a.frame].filter}${flip},format=yuva444p10le`, '-c:v', 'prores_ks', '-profile:v', '4', '-qscale:v', '12', '-an', keyed], tmp);
      inputs.push('-i', keyed);
      const out = lipSyncOverlay({ idx, prev, key: 'null', frame: 'null', pos: FRAMES[a.frame][a.side as 'left' | 'right'], start: seg.start, dur: seg.dur, tag: `ls${seg.s.n}` });
      fl.push(...out.lines); prev = out.prev; idx += 1;
    }
    const groups = new Map<string, typeof tl>();
    for (const seg of tl) { const a = seg.s.avatar; if (!a || a.side === 'none' || lips.has(seg.s.n)) continue; const k = `${a.pose}|${a.frame}|${mirrorPresenter(style.presenter, a.pose, a.side) ? 'mirror' : ''}`; groups.set(k, [...(groups.get(k) ?? []), seg]); }
    let g = 0;
    for (const [k, segs] of groups) {
      const [pose, frame, flip] = k.split('|') as [string, 'waist' | 'bust', '' | 'mirror'];
      const { presenter, loop } = await ensurePose(style.presenter, pose);
      // upscaled before keying (server/upscale.ts); made once per pose, then reused
      ctl.note('Sharpening the presenter (once for each gesture)');
      const hi = await sharpLoop(loop);
      if (hi.sharp) presenterSize ??= '1440x1536'; else { presenterSize = '720x768'; ctl.note(`The presenter is not upscaled: ${hi.why}`); }
      inputs.push('-stream_loop', '-1', '-i', hi.file);
      const fr = FRAMES[frame];
      fl.push(`[${idx}:v]${keyFilter(presenter)},${fr.filter}${flip ? ',hflip' : ''},format=yuva420p,split=${segs.length}${segs.map((_, i) => `[p${g}_${i}]`).join('')}`);
      segs.forEach((seg, i) => {
        const pos = fr[seg.s.avatar!.side as 'left' | 'right'];
        fl.push(`[${prev}][p${g}_${i}]overlay=x=${pos.x}:y=${pos.y}:shortest=1:enable='between(t,${seg.start.toFixed(3)},${(seg.start + seg.dur - 0.001).toFixed(3)})'[o${g}_${i}]`);
        prev = `o${g}_${i}`;
      });
      idx += 1; g += 1;
    }
  }
  const assets = [...(await builtInAssets()), ...(doc.assets ?? [])];
  const titles = tl.filter((x) => x.s.kind === 'title');
  for (const [i, o] of style.overlays.entries()) {
    const a = assets.find((x) => x.id === o.assetId); if (!a) continue;
    const file = a.builtIn ? join(LIB_DIR, 'assets', `${a.id}.png`) : join(filesDir(doc.id), 'assets', a.url.split('/').pop()!.split('?')[0]);
    if (!existsSync(file)) continue;
    inputs.push('-loop', '1', '-i', file);
    const en = o.hideOnTitle && titles.length ? `:enable='not(${titles.map((x) => `between(t,${x.start.toFixed(3)},${(x.start + x.dur).toFixed(3)})`).join('+')})'` : '';
    fl.push(`[${idx}:v]scale=${Math.round(o.w / 2) * 2}:-2:flags=lanczos,format=rgba,colorchannelmixer=aa=${Math.max(0, Math.min(1, o.opacity)).toFixed(2)}[lg${i}]`);
    fl.push(`[${prev}][lg${i}]overlay=x=${Math.round(o.x)}:y=${Math.round(o.y)}:shortest=1${en}[ol${i}]`);
    prev = `ol${i}`; idx += 1;
  }
  const fontsDir = process.platform === 'win32' ? ":fontsdir='C\\:/Windows/Fonts'" : '';
  fl.push(`[${prev}]trim=0:${total.toFixed(3)},setpts=PTS-STARTPTS${style.subtitles.burnIn ? `,ass=subs.ass${fontsDir}` : ''},format=yuv420p,setsar=1[lv]`);
  fl.push(`[1:a]aresample=48000,pan=stereo|c0=c0|c1=c0,atrim=0:${total.toFixed(3)},asetpts=PTS-STARTPTS[la]`);
  let outro = 0;
  const outroSrc = style.outro ? outroFile() : null; // the original here, or the copy from the storage bucket on a hosted copy
  if (outroSrc) {
    outro = await probeDuration(outroSrc);
    inputs.push('-i', outroSrc, '-f', 'lavfi', '-t', outro.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo');
    fl.push(`[${idx}:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0xF8F9FA,fps=${FPS},format=yuv420p,setsar=1[ov]`);
    fl.push(`[${idx + 1}:a]asetpts=PTS-STARTPTS[oa]`);
    fl.push('[lv][la][ov][oa]concat=n=2:v=1:a=1[v][a]');
  } else fl.push('[lv]null[v];[la]anull[a]');
  writeFileSync(join(tmp, 'filter.txt'), fl.join(';\n'));
  await ff([...inputs, '-filter_complex_script', 'filter.txt', '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', join(dir, `${v.id}.mp4`)], tmp);

  for (const { s } of tl) { rmSync(join(tmp, `seg_${nn(s.n)}.mp4`), { force: true }); rmSync(join(tmp, `keyed_${nn(s.n)}.mov`), { force: true }); }
  v.durationSec = Math.round((total + outro) * 10) / 10;
  v.videoUrl = `${fileUrl(doc.id, `videos/${v.id}/${v.id}.mp4`)}?t=${Date.now()}`;
  v.vttUrl = `${fileUrl(doc.id, `videos/${v.id}/${v.id}.vtt`)}?t=${Date.now()}`;
  v.built = { mode: style.mode, voiceId: voiceSpec(style.voice).id, presenter: style.presenter, lipSync: lips.size ? (SETTINGS.lipSyncTest ? 'test' : 'latentsync') : 'off', ...(presenterSize ? { presenterSize } : {}), ...(m2 ? { audio: { lufs: m2.i, tp: m2.tp } } : {}), at: new Date().toISOString() };
}

/* ------------------------------ lip-sync ------------------------------ */

const lipFile = (dir: string, s: Slide) => join(dir, `lipsync_${nn(s.n)}.mp4`);

/**
 * Lip-synced presenter clips, when switched on (LIPSYNC_ENGINE=latentsync and the video's "Lips follow the voice").
 * For every slide that shows the presenter: the slide's pose loop and its voice with 1.5 s of silence after it
 * (LatentSync cuts the last syllable without it, guide 03_5) go to fal-ai/latentsync; the clip is kept as
 * lipsync_NN.mp4 and made again only when the pose or the audio changes. Paid: one call per clip, two at a time.
 * RACIKILMU_LIPSYNC_TEST=1 makes a free stand-in on this computer instead (the loop cut to the speech; lips do not move).
 * A failed clip stops the build with the reason (no silent switch back to the plain loop).
 */
async function makeLipSync(doc: CourseDoc, v: VideoDoc, style: VideoStyle, tl: { s: Slide }[], dir: string, tmp: string, ctl: JobCtl) {
  const out = new Map<number, string>();
  if (!lipSyncOn(style, SETTINGS.lipSyncEngine)) return out;
  const mode = SETTINGS.lipSyncTest ? 'test' as const : 'latentsync' as const;
  const shown = tl.map(({ s }) => s).filter((s) => s.avatar && s.avatar.side !== 'none');
  const keyOf = (s: Slide) => sha256(`${mode}|${lipSyncPose(style, s)}|${LEAD}|${LIPSYNC_TAIL}|${sha256(readFileSync(join(dir, `voice_${nn(s.n)}.mp3`)))}`).slice(0, 16);
  const todo = shown.filter((s) => !(s.lipSync?.mode === mode && s.lipSync.key === keyOf(s) && existsSync(lipFile(dir, s))));
  let n = 0;
  if (todo.length) ctl.note(mode === 'test' ? `Lip-sync test mode: making ${todo.length} stand-in clips on this computer` : `Moving the presenter's lips with the voice (0 of ${todo.length})`);
  await limit(todo, 2, async (s) => {
    const { loop } = await ensurePose(style.presenter as Exclude<VideoStyle['presenter'], 'none'>, s.avatar!.pose);
    const wav = `lipsync_in_${nn(s.n)}.wav`;
    await ff(['-i', join(dir, `voice_${nn(s.n)}.mp3`), '-af', `adelay=${Math.round(LEAD * 1000)}:all=1,apad=pad_dur=${LIPSYNC_TAIL}`, '-ar', '44100', '-ac', '1', wav], tmp);
    const file = lipFile(dir, s);
    if (mode === 'test') {
      await ff(['-stream_loop', '-1', '-i', loop, '-i', wav, '-map', '0:v', '-map', '1:a', '-shortest', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', file], tmp);
    } else {
      try { await lipSync(doc, loop, join(tmp, wav), file); } catch (e) { throw new Error(`Lip-sync failed on slide ${s.n}: ${(e as Error).message}. Switch off "Lips follow the voice" for this video to build it without lip-sync.`); }
    }
    rmSync(join(tmp, wav), { force: true });
    s.lipSync = { key: keyOf(s), pose: lipSyncPose(style, s), audio: s.audioUrl ?? '', mode, at: new Date().toISOString() };
    n += 1; if (mode === 'latentsync') ctl.note(`Moving the presenter's lips with the voice (${n} of ${todo.length})`);
  });
  for (const s of shown) out.set(s.n, lipFile(dir, s));
  return out;
}

async function limit<T>(xs: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) await fn(xs[i++]); }));
}
