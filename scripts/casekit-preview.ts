#!/usr/bin/env node
/**
 * Preview worked-example beats without the app or any AI call: writes the pages of a fixture and photographs each at
 * a few moments with the same headless browser the video maker uses, then joins the stills into one contact sheet.
 *
 *   node scripts/casekit-preview.ts [fixture.json] [out-dir] [--at 0.25,0.6,0.97]
 *
 * fixture.json: { "title": "...", "theme"?: {...}, "slides": [ Slide, ... ] } with block "case", caseLook "scene",
 * a layout (evidence | scene | trap | ledger | formula | table) and audioSec for the length. Default:
 * scripts/fixtures/casekit-sample.json. Open <out-dir>/html/slide_NN.html in a browser to scrub (?t=seconds).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpegStatic from 'ffmpeg-static';
import type { CourseDoc, Slide, VideoDoc } from '../shared/course.ts';
import { slideDur } from '../shared/video.ts';
import { cleanScene } from '../shared/casekit.ts';
import { Capture, ensureFonts, ensureVendor, slidePage } from '../server/slides_html.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const fixture = resolve(args[0] ?? join(here, 'fixtures', 'casekit-sample.json'));
const out = resolve(args[1] ?? join(here, '..', 'server-data', 'casekit-preview'));
const atArg = process.argv.find((a) => a.startsWith('--at'));
const shares = (atArg ? (atArg.split('=')[1] ?? process.argv[process.argv.indexOf(atArg) + 1]) : '0.3,0.62,0.97').split(',').map(Number).filter((x) => x >= 0 && x <= 1);

const fx = JSON.parse(readFileSync(fixture, 'utf8'));
const slides: Slide[] = fx.slides.map((s: Slide, i: number) => ({ ...s, n: i + 1, kind: 'case', block: 'case', caseLook: 'scene', bullets: s.bullets ?? [], teachingJob: '', scene: s.scene ? cleanScene(s.scene) ?? undefined : undefined }));
const doc = { id: 'preview', title: fx.title ?? 'Preview', frameworks: [] } as unknown as CourseDoc;
const v = { id: 'V0', week: 1, slides } as unknown as VideoDoc;
const subs = { burnIn: true, y: 995, size: 'm', box: 'dark' } as const;
mkdirSync(join(out, 'html'), { recursive: true });
ensureFonts(join(out, 'fonts')); ensureVendor(join(out, 'vendor'));
for (const s of slides) {
  writeFileSync(join(out, 'html', `slide_${String(s.n).padStart(2, '0')}.html`), slidePage({ doc, v, s, dur: slideDur(s), side: 'none', subs: subs as never, fontsRel: '../fonts', vendorRel: '../vendor', theme: fx.theme, pageNo: s.n, pages: slides.length }));
}

const cap = new Capture({ webgl: true }); await cap.open();
const shots: string[] = [];
try {
  for (const s of slides) {
    const page = join(out, 'html', `slide_${String(s.n).padStart(2, '0')}.html`); const d = slideDur(s);
    await cap.load(`file:///${page.replace(/\\/g, '/')}`);
    const errors = await cap.eval('JSON.stringify(window.__errs||[])');
    for (const k of shares) {
      const f = join(out, `s${String(s.n).padStart(2, '0')}_${Math.round(k * 100)}.jpg`);
      writeFileSync(f, await cap.shot(Math.round(k * d * 100) / 100)); shots.push(f);
    }
    console.log(`slide ${s.n} (${s.layout}, ${d.toFixed(1)} s) ${errors !== '[]' ? `errors: ${errors}` : 'ok'}`);
  }
} finally { await cap.shut(); }

// contact sheet: one row per slide, one column per moment
const cols = shares.length; const ff = ffmpegStatic as unknown as string;
const inputs = shots.flatMap((f) => ['-i', f]);
const filt = shots.map((_, i) => `[${i}:v]scale=640:360[v${i}]`).join(';') + ';' + shots.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${shots.length}:layout=${shots.map((_, i) => `${(i % cols) * 640}_${Math.floor(i / cols) * 360}`).join('|')}`;
execFileSync(ff, ['-y', '-v', 'error', ...inputs, '-filter_complex', filt, '-frames:v', '1', join(out, 'sheet.jpg')]);
console.log(`stills and sheet in ${out}`);
process.exit(0);
