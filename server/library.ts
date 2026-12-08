/**
 * Shared studio library: presenters (avatar loops), voices and built-in pictures.
 *
 * Benchmark: Module 10/11 video builders (projects/module-1x/.../render_video_*_master.py):
 *   green-screen loop 720x1280 → crop 720x768 (upper body) → ping-pong loop → colour key + despill
 *   → 750x800 waist-up at x=1260 (right) / x=-60 (left), y=280; bust 640x640 standing on the bottom edge (x=1280 / 0).
 * Lip-sync (LatentSync on fal) is on when LIPSYNC_ENGINE=latentsync: each presenter slide gets a clip whose lips follow
 * the voice (server/video.ts makeLipSync); with it off, or for "No presenter", the loop plays as it is.
 *
 * Source files stay where they are (projects/assets); prepared copies go to server-data/library.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';
import type { AssetDoc, CustomVoice, PresenterId, VoiceChoice } from '../shared/course.ts';
import { speech, type VoiceSpec } from './fal.ts';
import { APP_DIR, DATA_DIR, ENV, SETTINGS, now } from './util.ts';
import { comingBack, syncLibrary } from './storage.ts';
import { AVATAR_BOX } from '../shared/video.ts';

const ffmpeg = ffmpegStatic as unknown as string;
const run = promisify(execFile);

export const ASSET_SRC = resolve(ENV.RACIKILMU_ASSETS ?? join(APP_DIR, '..', 'projects', 'assets'));
export const LIB_DIR = join(DATA_DIR, 'library');
export const libUrl = (rel: string) => `/library/${rel.split('/').map(encodeURIComponent).join('/')}`;

/* ================================ presenters ================================ */

export interface Pose { id: string; label: string; file: string }
export interface Presenter {
  id: PresenterId; name: string; title: string;
  voice: VoiceSpec & { label: string };
  key: string;                // green-screen colour sampled from the loops
  norm: string;               // brings the loop to 720x1280 with the same body size and head height for every presenter
  poses: Pose[];
}

export const PRESENTERS: Record<PresenterId, Presenter> = {
  arman: {
    id: 'arman', name: 'Prof. Arman', title: 'Lead lecturer',
    voice: { id: 'Voiceb2cbdef81790612411', speed: 0.92, label: 'Prof. Arman voice' },
    key: '0x19A54A',
    norm: 'scale=720:1280:flags=lanczos',
    poses: [
      { id: 'explain_one', label: 'Explaining', file: 'Arman_Explain One Hand.mp4' },
      { id: 'explain_both', label: 'Explaining, both hands', file: 'Arman_Explain Both hand.mp4' },
      { id: 'point_up', label: 'Making a point', file: 'Arman_Point Up.mp4' },
      { id: 'thinking', label: 'Thinking', file: 'Arman_Thinking.mp4' },
    ],
  },
  hermawan: {
    id: 'hermawan', name: 'Hermawan Kartajaya', title: 'Guest lecturer',
    // Module 9 tuning of the cloned voice: slightly slower, brighter timbre.
    voice: { id: 'Voice121a46c21790779388', speed: 0.9, modify: { pitch: 5, intensity: 10, timbre: 25 }, label: 'Hermawan Kartajaya voice' },
    key: '0x0CAA53',
    // filmed closer than Prof. Arman: shrink to 72% on matching green so both look the same size
    norm: 'scale=518:922:flags=lanczos,pad=720:1280:101:17:color=0x0CAA53',
    poses: [
      { id: 'explain_one', label: 'Explaining', file: 'Hermawan_Explain One Hand.mp4' },
      { id: 'explain_both', label: 'Explaining, both hands', file: 'Hermawan_Explain Both hand.mp4' },
      { id: 'thinking', label: 'Thinking', file: 'Hermawan_Thinking.mp4' },
    ],
  },
};

/** Waist-up and bust framings (overlay box in the 1920x1080 frame). */
export const FRAMES = {
  waist: { ...AVATAR_BOX.waist, filter: 'scale=750:800:flags=lanczos' },
  // as fractions of the width, so the same framing works on the 720×768 loop and its 1440×1536 upscale
  bust: { ...AVATAR_BOX.bust, filter: `crop=iw*540/720:iw*540/720:iw*90/720:iw*30/720,scale=${AVATAR_BOX.bust.w}:${AVATAR_BOX.bust.h}:flags=lanczos` },
} as const;

/**
 * Chroma key tuned on these loops: Module 10's colorkey (0.25) was made for upscaled lip-sync clips and eats
 * into Prof. Arman's shiny blue suit; chromakey with a tight radius keeps the suit and gives smoother hair edges.
 */
export const keyFilter = (p: Presenter) => `chromakey=${p.key}:0.11:0.05,despill=type=green:mix=0.25`;
/** Bump when the loop recipe changes, so prepared files are rebuilt (v2: smooth 25 fps ping-pong). */
const LOOP_VERSION = 'v2';
const poseBase = (p: Presenter, pose: string) => join(LIB_DIR, 'presenters', `${p.id}_${pose}_${LOOP_VERSION}`);
/** Green ping-pong loop, 720x768 @ 25 fps (input for the final render). */
export const loopFile = (p: Presenter, pose: string) => `${poseBase(p, pose)}_loop.mp4`;

type PrepState = 'ready' | 'working' | 'failed' | 'missing';
const prep = new Map<string, Promise<void>>();
const prepError = new Map<string, string>();

function poseState(p: Presenter, pose: Pose): PrepState {
  const b = poseBase(p, pose.id);
  if (existsSync(`${b}.webm`) && existsSync(`${b}.png`) && existsSync(`${b}_loop.mp4`)) return 'ready';
  if (!existsSync(join(ASSET_SRC, 'avatar_loop', pose.file))) return 'missing';
  if (prep.has(`${p.id}/${pose.id}`)) return 'working';
  return prepError.has(`${p.id}/${pose.id}`) ? 'failed' : 'working';
}

/** Make the loop, a transparent still and a transparent preview clip for one pose (once). */
function preparePose(p: Presenter, pose: Pose): Promise<void> {
  const k = `${p.id}/${pose.id}`;
  if (prep.has(k)) return prep.get(k)!;
  const job = (async () => {
    const b = poseBase(p, pose.id);
    // clips prepared earlier (on this server, or restored from storage) are used as they are
    if (prepared(p, pose.id)) return;
    const src = join(ASSET_SRC, 'avatar_loop', pose.file);
    if (!existsSync(src)) throw new Error(`Avatar loop not found: ${pose.file}`);
    mkdirSync(join(LIB_DIR, 'presenters'), { recursive: true });
    // Each file is written under a temporary name and renamed when complete, so an interrupted
    // run (server restart) never leaves a half-written file that looks finished.
    const make = async (out: string, args: string[]) => {
      if (existsSync(out)) return;
      const tmp = out.replace(/(\.\w+)$/, '.part$1');
      await run(ffmpeg, ['-y', '-v', 'error', ...args, tmp], { maxBuffer: 1 << 24 });
      renameSync(tmp, out);
    };
    // Smooth loop: the 24 fps source is re-timed to 25 fps frame for frame (4 % faster, no repeated
    // frames), and the ping-pong drops the two turnaround frames so no frame is shown twice.
    const k = await frameCount(src);
    const T = 'setpts=N/(25*TB)';
    await make(`${b}_loop.mp4`, ['-i', src, '-filter_complex',
      `[0:v]${p.norm},crop=720:768:0:16,${T},split[f][r0];[f]trim=end_frame=${k - 1},${T}[f1];[r0]reverse,trim=end_frame=${k - 1},${T}[r1];[f1][r1]concat=n=2:v=1:a=0,${T}[v]`,
      '-map', '[v]', '-r', '25', '-an', '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-pix_fmt', 'yuv420p']);
    await make(`${b}.png`, ['-ss', '1', '-i', `${b}_loop.mp4`, '-frames:v', '1', '-vf', `${keyFilter(p)},format=rgba,scale=375:400:flags=lanczos`]);
    await make(`${b}.webm`, ['-i', `${b}_loop.mp4`, '-vf', `${keyFilter(p)},scale=375:400:flags=lanczos,format=yuva420p`,
      '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '700k', '-auto-alt-ref', '0', '-deadline', 'realtime', '-cpu-used', '8', '-an']);
    syncLibrary();
  })();
  prep.set(k, job);
  job.then(() => prep.delete(k), (e) => { prep.delete(k); prepError.set(k, (e as Error).message); });
  return job;
}

/** Number of video frames in a file (decoded count). */
async function frameCount(file: string): Promise<number> {
  const r = await run(ffmpeg, ['-hide_banner', '-i', file, '-map', '0:v:0', '-c', 'copy', '-f', 'null', '-']).catch((e) => e);
  const all = String(r.stderr ?? '') + String(r.stdout ?? '');
  const m = [...all.matchAll(/frame=\s*(\d+)/g)].at(-1);
  return m ? Number(m[1]) : 240;
}

/** The three prepared files of one pose (loop for the render, transparent still and preview clip). */
const prepared = (p: Presenter, pose: string) => { const b = poseBase(p, pose); return existsSync(`${b}_loop.mp4`) && existsSync(`${b}.png`) && existsSync(`${b}.webm`); };
/** The prepared files are on their way back from the storage bucket (the first seconds after a restart). */
const arriving = (p: Presenter, pose: string) => ['_loop.mp4', '.png', '.webm'].every((x) => { const f = `${poseBase(p, pose)}${x}`; return existsSync(f) || comingBack(relative(DATA_DIR, f)); });

/**
 * Whether this server can show the presenter: every pose either prepared already (a hosted copy gets the prepared
 * clips from its private storage bucket; they are never in the code repository: real people's likeness) or
 * preparable from the original recordings on this computer.
 */
export function presenterAvailable(id: string) {
  const p = PRESENTERS[id as PresenterId];
  return !!p && p.poses.every((ps) => prepared(p, ps.id) || arriving(p, ps.id) || existsSync(join(ASSET_SRC, 'avatar_loop', ps.file)));
}

/** Prepare every pose of every presenter in the background (a few minutes on first start). */
export function warmPresenters() {
  (async () => {
    for (const p of Object.values(PRESENTERS)) for (const pose of p.poses) {
      try { await preparePose(p, pose); } catch { /* reported through poseState */ }
    }
  })();
}
export async function ensurePose(id: PresenterId, pose: string) {
  const p = PRESENTERS[id]; const ps = p.poses.find((x) => x.id === pose) ?? p.poses[0];
  await preparePose(p, ps);
  return { presenter: p, pose: ps, loop: loopFile(p, ps.id) };
}

/* ================================== voices ================================== */

/**
 * Generic MiniMax voices offered to lecturers. Only voices that produced a preview
 * are listed (see verifyGenericVoices); the rest are hidden.
 */
export const GENERIC_CANDIDATES: { id: string; label: string; tone: string }[] = [
  { id: 'English_expressive_narrator', label: 'Expressive narrator', tone: 'Warm, storytelling' },
  { id: 'English_Trustworth_Man', label: 'Trustworthy man', tone: 'Calm, credible' },
  { id: 'English_CalmWoman', label: 'Calm woman', tone: 'Clear, steady' },
  { id: 'English_Graceful_Lady', label: 'Graceful lady', tone: 'Polished, friendly' },
  { id: 'English_Steadymentor', label: 'Steady mentor', tone: 'Patient, mentoring' },
  { id: 'English_WiseScholar', label: 'Wise scholar', tone: 'Academic, measured' },
  { id: 'English_ConfidentWoman', label: 'Confident woman', tone: 'Energetic, assured' },
  { id: 'English_Diligent_Man', label: 'Diligent man', tone: 'Neutral, precise' },
  { id: 'Wise_Woman', label: 'Wise woman', tone: 'Soft, reflective' },
  { id: 'Deep_Voice_Man', label: 'Deep-voiced man', tone: 'Low, authoritative' },
  { id: 'Friendly_Person', label: 'Friendly person', tone: 'Light, approachable' },
  { id: 'Patient_Man', label: 'Patient man', tone: 'Slow, reassuring' },
];
export const PREVIEW_TEXT = 'Welcome. In this short lesson, I will walk you through the main idea step by step, with one clear example.';

const VOICE_DIR = join(LIB_DIR, 'voices');
const voicesFile = join(LIB_DIR, 'voices.json');
interface VoiceStore { generic: Record<string, 'ok' | 'failed'>; custom: CustomVoice[] }
function readVoices(): VoiceStore {
  try { return JSON.parse(readFileSync(voicesFile, 'utf8')); } catch { return { generic: {}, custom: [] }; }
}
function writeVoices(v: VoiceStore) { mkdirSync(LIB_DIR, { recursive: true }); writeFileSync(voicesFile, JSON.stringify(v, null, 1)); syncLibrary(); }
const previewFile = (id: string) => join(VOICE_DIR, `${id}.mp3`);

/** The MiniMax settings for a voice the lecturer picked. */
export function voiceSpec(choice: VoiceChoice): VoiceSpec {
  if (choice.kind === 'preset') {
    const p = Object.values(PRESENTERS).find((x) => x.voice.id === choice.id);
    if (p) return { id: p.voice.id, speed: p.voice.speed, modify: p.voice.modify };
  }
  return { id: choice.id, speed: 1 };
}

export function listVoices() {
  const store = readVoices();
  const preview = (id: string) => (existsSync(previewFile(id)) ? libUrl(`voices/${id}.mp3`) : undefined);
  return {
    presets: Object.values(PRESENTERS).map((p) => ({ kind: 'preset' as const, id: p.voice.id, label: p.voice.label, presenter: p.id, tone: p.id === 'arman' ? 'Warm, academic' : 'Measured, senior', previewUrl: preview(p.voice.id) })),
    generic: GENERIC_CANDIDATES.filter((g) => store.generic[g.id] !== 'failed').map((g) => ({ kind: 'generic' as const, ...g, previewUrl: preview(g.id), verified: store.generic[g.id] === 'ok' })),
    custom: store.custom.map((c) => ({ kind: 'custom' as const, id: c.id, label: c.label, tone: `Your voice · made ${c.createdAt.slice(0, 10)}`, previewUrl: preview(c.id) })),
  };
}

/** Make (once) and return the preview clip of a voice. Generic voices that fail are hidden for good. */
export async function voicePreview(choice: VoiceChoice): Promise<string> {
  const f = previewFile(choice.id);
  if (existsSync(f) && statSync(f).size > 1000) return libUrl(`voices/${choice.id}.mp3`);
  mkdirSync(VOICE_DIR, { recursive: true });
  try {
    await speech(null, PREVIEW_TEXT, f, voiceSpec(choice));
    syncLibrary(); // the paid preview is kept through restarts
    if (choice.kind === 'generic') { const s = readVoices(); s.generic[choice.id] = 'ok'; writeVoices(s); }
  } catch (e) {
    if (choice.kind === 'generic') { const s = readVoices(); s.generic[choice.id] = 'failed'; writeVoices(s); }
    throw e;
  }
  return libUrl(`voices/${choice.id}.mp3`);
}

export function addCustomVoice(v: CustomVoice) { const s = readVoices(); s.custom = [...s.custom.filter((x) => x.id !== v.id), v]; writeVoices(s); }
export function customVoices() { return readVoices().custom; }
export const voicePreviewPath = previewFile;

/** Turn an uploaded recording into a small mono MP3 (max 90 s) and return it as a data URI for the clone call. */
export async function prepareCloneAudio(raw: Buffer, ext: string): Promise<string> {
  const dir = join(LIB_DIR, 'clone_tmp'); mkdirSync(dir, { recursive: true });
  const id = `${Date.now()}`;
  const src = join(dir, `${id}.${ext.replace(/[^a-z0-9]/gi, '') || 'bin'}`); const out = join(dir, `${id}.mp3`);
  writeFileSync(src, raw);
  await run(ffmpeg, ['-y', '-v', 'error', '-i', src, '-t', '90', '-ac', '1', '-ar', '32000', '-b:a', '96k', out]);
  const { stdout, stderr } = await run(ffmpeg, ['-hide_banner', '-i', out], { maxBuffer: 1 << 20 }).catch((e) => e);
  const d = String(stdout ?? '') + String(stderr ?? '');
  const m = d.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const sec = m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
  if (sec && sec < 10) throw new Error(`The recording is ${sec.toFixed(0)} seconds long. Use at least 10 seconds of clear speech.`);
  return `data:audio/mpeg;base64,${readFileSync(out).toString('base64')}`;
}

/* ============================== built-in pictures ============================== */

const BUILT_IN: { id: string; file: string; label: string }[] = [
  { id: 'brand_strip', file: 'brand_logo_v4.png', label: 'Partner logo strip' },
  { id: 'brand_top_left', file: 'brand_logo_top_left.png', label: 'Logo block (top left)' },
  { id: 'brand_top_right', file: 'brand_logo_top_right.png', label: 'Logo block (top right)' },
  { id: 'its', file: 'Logo ITS.png', label: 'ITS' },
  { id: 'mb_its', file: 'Logo MB ITS.png', label: 'MB ITS' },
  { id: 'pspi', file: 'Logo PSPI-KP ITS.png', label: 'PSPI-KP ITS' },
  { id: 'markplus', file: 'Logo Markplus Inc.png', label: 'MarkPlus Inc.' },
];
export const OUTRO_SRC = () => join(ASSET_SRC, 'logo', 'closing_logo_v4.mp4');
const OUTRO_COPY = () => join(LIB_DIR, 'assets', 'outro.mp4');
/**
 * The closing logo clip: the original on this computer, or (hosted copy) the copy that came back from the private
 * storage bucket. null when neither is here, so the video simply ends without it.
 */
export function outroFile(): string | null {
  if (existsSync(OUTRO_SRC())) return OUTRO_SRC();
  return existsSync(OUTRO_COPY()) ? OUTRO_COPY() : null;
}
/** Write under a temporary name and rename when complete (a restart never leaves a half-written file that looks finished). */
const partName = (out: string) => out.replace(/(\.\w+)$/, '.part$1');

async function size(file: string) {
  const r = await run(ffmpeg, ['-hide_banner', '-i', file]).catch((e) => e);
  const m = (String(r.stderr ?? '') + String(r.stdout ?? '')).match(/, (\d{2,5})x(\d{2,5})/);
  return m ? { w: Number(m[1]), h: Number(m[2]) } : { w: 0, h: 0 };
}

let builtInCache: AssetDoc[] | null = null;
/**
 * Built-in logos as web-sized PNGs (max 1600 px wide) in library/assets, plus the closing logo clip.
 * Made once from the originals on this computer; a hosted copy has no originals and gets the same files back
 * from its private storage bucket (put there with scripts/push-presenters.mjs). While some are still on their
 * way back after a restart, the list is not cached, so they appear as soon as they arrive.
 */
export async function builtInAssets(): Promise<AssetDoc[]> {
  if (builtInCache) return builtInCache;
  const dir = join(LIB_DIR, 'assets'); mkdirSync(dir, { recursive: true });
  const out: AssetDoc[] = [];
  let waiting = false; let made = false;
  const arrivingFile = (f: string) => comingBack(relative(DATA_DIR, f));
  for (const a of BUILT_IN) {
    const src = join(ASSET_SRC, 'logo', a.file);
    const dst = join(dir, `${a.id}.png`);
    if (!existsSync(dst)) {
      if (existsSync(src)) {
        await run(ffmpeg, ['-y', '-v', 'error', '-i', src, '-vf', "scale='min(1600,iw)':-2:flags=lanczos", partName(dst)]);
        renameSync(partName(dst), dst); made = true;
      } else { if (arrivingFile(dst)) waiting = true; continue; }
    }
    const s = await size(dst);
    out.push({ id: a.id, label: a.label, url: libUrl(`assets/${a.id}.png`), w: s.w, h: s.h, builtIn: true });
  }
  if (!existsSync(OUTRO_COPY())) {
    if (existsSync(OUTRO_SRC())) { copyFileSync(OUTRO_SRC(), partName(OUTRO_COPY())); renameSync(partName(OUTRO_COPY()), OUTRO_COPY()); made = true; }
    else if (arrivingFile(OUTRO_COPY())) waiting = true;
  }
  if (made) syncLibrary(); // a copy with a storage bucket keeps them for its next start
  if (!waiting) builtInCache = out;
  return out;
}
export const assetSize = size;

/** Everything the studio needs to show choices. */
export async function libraryInfo() {
  const assets = await builtInAssets();
  return {
    presenters: Object.values(PRESENTERS).map((p) => ({
      id: p.id, name: p.name, title: p.title, voiceId: p.voice.id, available: presenterAvailable(p.id),
      poses: p.poses.map((ps) => {
        const st = poseState(p, ps);
        return { id: ps.id, label: ps.label, state: st, still: st === 'ready' ? libUrl(`presenters/${p.id}_${ps.id}_${LOOP_VERSION}.png`) : undefined, clip: st === 'ready' ? libUrl(`presenters/${p.id}_${ps.id}_${LOOP_VERSION}.webm`) : undefined };
      }),
    })),
    voices: listVoices(),
    assets,
    outroUrl: existsSync(OUTRO_COPY()) ? libUrl('assets/outro.mp4') : undefined,
    frames: FRAMES,
    /** The lip-sync the server offers; "test" = stand-in clips made on this computer (no AI call, lips do not move). */
    lipSync: { engine: SETTINGS.lipSyncEngine, test: SETTINGS.lipSyncTest },
    at: now(),
  };
}
