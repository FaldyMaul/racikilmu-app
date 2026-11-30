/**
 * Golden check for the render-plan refactor (docs/LOCAL_RENDER_SPEC.md 5.1).
 *
 * Runs assemble() of an app copy for several video kinds with ffmpeg's writing calls recorded instead of run
 * (probes still run), and the slide photographs replaced by a placeholder (the pages are still loaded in the
 * headless browser, so reveal times are read from the real pages). Records, in order: every ffmpeg argument list,
 * the content of every list or filter script it reads (frame lists, segments.txt, filter.txt), the .ass/.vtt/.srt
 * files and the video length. Run it for the old code and the new code, then compare the two JSON files.
 *
 *   node scripts/render/golden.ts --app <app folder> --data <copy of server-data> --out old.json [--course 4c1cde5967]
 *   node scripts/render/golden.ts --compare old.json new.json
 */
import cp from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };

if (process.argv.includes('--compare')) {
  const [a, b] = process.argv.slice(process.argv.indexOf('--compare') + 1).map((f) => JSON.parse(readFileSync(f, 'utf8')));
  let bad = 0; let checked = 0;
  for (const name of Object.keys(a.variants)) {
    const x = a.variants[name]; const y = b.variants[name];
    if (!y) { console.log(`✗ ${name}: missing in the second run`); bad++; continue; }
    for (const k of ['calls', 'files', 'durationSec', 'notes', 'error'] as const) {
      checked++;
      const sx = JSON.stringify(x[k]); const sy = JSON.stringify(y[k]);
      if (sx !== sy) {
        bad++;
        console.log(`✗ ${name}.${k} differs`);
        if (k === 'calls') {
          const n = Math.max(x.calls.length, y.calls.length);
          for (let i = 0; i < n; i++) if (JSON.stringify(x.calls[i]) !== JSON.stringify(y.calls[i])) { console.log(`  call ${i}:\n   old ${JSON.stringify(x.calls[i])?.slice(0, 600)}\n   new ${JSON.stringify(y.calls[i])?.slice(0, 600)}`); break; }
        } else console.log(`   old ${sx?.slice(0, 400)}\n   new ${sy?.slice(0, 400)}`);
      }
    }
    if (x.calls) console.log(`${JSON.stringify(x) === JSON.stringify(y) ? '✓' : '✗'} ${name}: ${x.calls.length} ffmpeg calls, ${x.calls.reduce((s: number, c: { lists: Record<string, string> }) => s + Object.values(c.lists).join('').length, 0)} characters of lists and filters`);
  }
  for (const name of Object.keys(b.variants)) if (!a.variants[name]) console.log(`(new only) ${name}`);
  console.log(bad ? `\n${bad} of ${checked} comparisons differ` : `\nall ${checked} comparisons identical`);
  process.exit(bad ? 1 : 0);
}

const app = resolve(arg('--app') ?? '.');
const data = resolve(arg('--data') ?? '');
const out = resolve(arg('--out') ?? 'golden.json');
const courseId = arg('--course') ?? '4c1cde5967';
if (!existsSync(join(data, 'courses'))) { console.error('--data must be a copy of server-data'); process.exit(2); }
process.env.RACIKILMU_DATA = data;

/* ffmpeg: writing calls ("-y" first) are recorded, not run; probes (duration, edge colour, picture size) run */
type Call = { args: string[]; lists: Record<string, string> };
let calls: Call[] = [];
const realExecFile = cp.execFile;
const fake = function (file: string, args: string[], opts: any, cb?: any) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  if (!/ffmpeg/i.test(file) || args[0] !== '-y') return (realExecFile as any)(file, args, opts, cb);
  const cwd = opts?.cwd ?? process.cwd();
  const lists: Record<string, string> = {};
  let from = 0;
  for (let i = 0; i < args.length - 1; i++) {
    // an input read with "-f concat" (options between the previous input and this one), or the filter script
    const concat = args[i] === '-i' && args.slice(from, i).some((x, k, a) => x === '-f' && a[k + 1] === 'concat');
    if (args[i] === '-i') from = i + 2;
    const isList = concat || args[i] === '-filter_complex_script';
    if (isList) { const f = isAbsolute(args[i + 1]) ? args[i + 1] : join(cwd, args[i + 1]); lists[args[i + 1]] = existsSync(f) ? readFileSync(f, 'utf8') : '(missing)'; }
  }
  calls.push({ args: [...args], lists });
  queueMicrotask(() => cb?.(null, { stdout: '', stderr: '' }));
  return { pid: 0 } as any;
};
// promisify(execFile) uses this (the real one resolves { stdout, stderr } and attaches them to errors)
const realAsync = promisify(realExecFile);
(fake as any)[promisify.custom] = (file: string, args: string[], opts: any) => {
  if (!/ffmpeg/i.test(file) || args[0] !== '-y') return realAsync(file, args, opts);
  return new Promise((ok) => fake(file, args, opts, (_e: unknown, r: unknown) => ok(r)));
};
(cp as any).execFile = fake;
syncBuiltinESMExports();

const imp = (rel: string) => import(pathToFileURL(join(app, rel)).href);
const store = await imp('server/store.ts');
const video = await imp('server/video.ts');
const html = await imp('server/slides_html.ts');
const PLACEHOLDER = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
html.Capture.prototype.shot = async function () { return PLACEHOLDER; };
store.loadDocs();
const base = store.getDoc(courseId);
if (!base) throw new Error(`no course ${courseId}`);

type Variant = { video: string; change: (doc: any, v: any) => void };
const style = (doc: any, v: any) => { v.style = JSON.parse(JSON.stringify(v.style ?? doc.videoStyle)); return v.style; };
const VARIANTS: Record<string, Variant> = {
  'V1A designed, presenter, logo, subtitles': { video: 'V1A', change: () => undefined },
  'V1A designed, no presenter, no logo, no subtitles, no outro': { video: 'V1A', change: (d, v) => { const s = style(d, v); s.presenter = 'none'; s.overlays = []; s.subtitles.burnIn = false; s.outro = false; } },
  'V1A designed, top subtitles large no box, three logos (one missing), bust + point_up': {
    video: 'V1A', change: (d, v) => {
      const s = style(d, v); s.subtitles = { burnIn: true, y: 85, size: 'l', box: 'none' };
      s.overlays = [{ id: 'l1', assetId: 'brand_strip', x: 1442, y: 1007, w: 479, opacity: 1, hideOnTitle: true }, { id: 'l2', assetId: 'nope', x: 10, y: 10, w: 100, opacity: 1, hideOnTitle: false }, { id: 'l3', assetId: 'its', x: 40.6, y: 30.2, w: 160, opacity: 0.55, hideOnTitle: true }];
      v.slides[3].avatar = { side: 'right', frame: 'bust', pose: 'point_up', recommended: false };
      v.slides[4].avatar = { side: 'left', frame: 'bust', pose: 'point_up', recommended: false };
    },
  },
  'V1A designed, light box subtitles, small': { video: 'V1A', change: (d, v) => { const s = style(d, v); s.subtitles = { burnIn: true, y: 995, size: 's', box: 'light' }; } },
  'V1B pictures + worked example, presenter, logo, subtitles': { video: 'V1B', change: () => undefined },
  'V1B pictures, no presenter, no logo, no subtitles': { video: 'V1B', change: (d, v) => { const s = style(d, v); s.presenter = 'none'; s.overlays = []; s.subtitles.burnIn = false; } },
};

const res: Record<string, unknown> = {};
for (const [name, va] of Object.entries(VARIANTS)) {
  const doc = JSON.parse(JSON.stringify(base));
  const v = doc.videos.find((x: any) => x.id === va.video);
  va.change(doc, v);
  calls = [];
  const notes: string[] = [];
  let error: string | undefined;
  try { await video.assemble(doc, v, { step: () => undefined, note: (n: string) => notes.push(n) }); } catch (e) { error = (e as Error).message; }
  const dir = join(store.filesDir(doc.id), 'videos', v.id);
  const read = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8') : null);
  res[name] = { calls, notes, error, durationSec: v.durationSec, files: { ass: read(join(dir, 'build', 'subs.ass')), vtt: read(join(dir, `${v.id}.vtt`)), srt: read(join(dir, `${v.id}.srt`)) } };
  console.log(`${name}: ${calls.length} ffmpeg calls${error ? `, error: ${error}` : ''}`);
}

/* new code only: the plan's reveal times must equal what the live pages report */
let motion: unknown = 'not checked (old code has no render plan)';
if (existsSync(join(app, 'server', 'render.ts')) && html.pageMotion) {
  const render = await imp('server/render.ts');
  const out: string[] = []; let same = 0; let total = 0;
  for (const vid of ['V1A', 'V1B', 'VX']) {
    const doc = JSON.parse(JSON.stringify(base)); const v = doc.videos.find((x: any) => x.id === vid);
    if (!v) continue; // VX (spike test video) exists only in a copy prepared by spike-video.ts
    const st = video.styleOf(doc, v);
    if (v.slides.some((x: any) => st.mode === 'html' || x.block === 'case')) video.writeHtml(doc, v);
    const { plan, local } = await render.planRender(doc, v, st);
    const cap = new html.Capture(); await cap.open();
    try {
      for (const s of plan.slides.filter((x: any) => x.kind === 'html')) {
        await cap.load(`file:///${local.get(s.page.name).replace(/\\/g, '/')}`);
        const live = await html.pageMotion(cap); total++;
        if (JSON.stringify(live) === JSON.stringify({ reveals: s.reveals, continuous: s.continuous })) same++;
        else out.push(`${vid} slide ${s.n}: plan ${JSON.stringify({ reveals: s.reveals, continuous: s.continuous })} page ${JSON.stringify(live)}`);
      }
    } finally { await cap.shut(); }
  }
  motion = { same, total, differences: out };
  console.log(`plan reveal times vs live pages: ${same} of ${total} identical`); for (const o of out) console.log(`  ${o}`);
}
writeFileSync(out, JSON.stringify({ app, data, at: new Date().toISOString(), lowMemory: process.env.RACIKILMU_LOW_MEMORY === '1', variants: res, motion }, null, 1));
console.log(`written ${out}`);
process.exit(0);
