/**
 * Spike only (docs/LOCAL_RENDER_SPEC.md phase 2): add a short test video "VX" to a COPY of server-data, built from
 * slides and voice clips that already exist (no paid calls):
 *   1. a bar-chart race (V1B slide 9), 2. a whiteboard calculation (V1B slide 11, whiteboard look),
 *   3. a 3D world (V2B slide 9, 3D look, voice of V1B slide 7), 4. cards with the presenter (V1A slide 2).
 * Also makes the keyed presenter clip (<id>_<pose>_v2_alpha.webm, 720x768 VP9 with transparency) from the green loop
 * with the server's own key filter, for the browser to draw.
 *
 *   RACIKILMU_DATA=<copy> node scripts/render/spike-video.ts [courseId]
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

if (!process.env.RACIKILMU_DATA) { console.error('Set RACIKILMU_DATA to a copy of server-data.'); process.exit(2); }
const courseId = process.argv[2] ?? '4c1cde5967';
const { loadDocs, getDoc, filesDir, save } = await import('../../server/store.ts');
const { writeHtml } = await import('../../server/video.ts');
const { PRESENTERS, loopFile } = await import('../../server/library.ts');
const { keyFilterOf } = await import('../../shared/render.ts');
loadDocs();
const doc = getDoc(courseId); if (!doc) throw new Error('no course');
const vid = (id: string) => doc.videos.find((v) => v.id === id)!;
const src: [string, number, string, number, Record<string, unknown>][] = [
  ['V1B', 9, 'V1B', 9, {}],
  ['V1B', 11, 'V1B', 11, { caseLook: 'whiteboard' }],
  ['V2B', 9, 'V1B', 7, { caseLook: 'world3d' }],
  ['V1A', 2, 'V1A', 2, {}],
];
const dir = join(filesDir(doc.id), 'videos', 'VX'); mkdirSync(dir, { recursive: true });
const slides = src.map(([v, n, av, an, extra], i) => {
  const s = JSON.parse(JSON.stringify(vid(v).slides.find((x) => x.n === n)));
  const a = vid(av).slides.find((x) => x.n === an)!;
  copyFileSync(join(filesDir(doc.id), 'videos', av, `voice_${String(an).padStart(2, '0')}.mp3`), join(dir, `voice_${String(i + 1).padStart(2, '0')}.mp3`));
  return { ...s, ...extra, n: i + 1, audioSec: a.audioSec, voiceId: a.voiceId, subtitle: v === av ? (s.subtitle ?? a.subtitle) : s.narration, audioUrl: `/files/${doc.id}/videos/VX/voice_${String(i + 1).padStart(2, '0')}.mp3` };
});
slides[3].avatar = { side: 'right', frame: 'waist', pose: 'explain_both', recommended: true };
doc.videos = doc.videos.filter((v) => v.id !== 'VX');
doc.videos.push({
  id: 'VX', week: 1, itemKey: vid('V1A').itemKey, title: 'Local render spike', slides,
  steps: { storyboard: 'DONE', check: 'DONE', slides: 'DONE', voice: 'DONE', assemble: 'NOT_STARTED', approve: 'NOT_STARTED' },
  style: { ...JSON.parse(JSON.stringify(doc.videoStyle)), presenter: 'arman', outro: false, overlays: [{ id: 'logo1', assetId: 'brand_strip', x: 1442, y: 1007, w: 478, opacity: 1, hideOnTitle: false }] },
});
writeHtml(doc, doc.videos.find((v) => v.id === 'VX')!);
save(doc);

// the keyed presenter loops (every pose of Prof. Arman), full size, with transparency
const p = PRESENTERS.arman;
for (const pose of p.poses) {
  const loop = loopFile(p, pose.id); const alpha = loop.replace(/_loop\.mp4$/, '_alpha.webm');
  if (!existsSync(loop) || existsSync(alpha)) continue;
  const part = alpha.replace(/\.webm$/, '.part.webm');
  execFileSync(ffmpegStatic as unknown as string, ['-y', '-v', 'error', '-i', loop, '-vf', `${keyFilterOf(p.key)},format=yuva420p`, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '20', '-b:v', '0', '-row-mt', '1', '-auto-alt-ref', '0', '-an', part]);
  renameSync(part, alpha);
  console.log('alpha clip', alpha);
}
console.log('VX written with', slides.length, 'slides');
setTimeout(() => process.exit(0), 600); // let the debounced save finish
