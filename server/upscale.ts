/**
 * Sharper presenter: the green-screen loop is upscaled to twice its size (720×768 → 1440×1536) with video2x before the
 * green is keyed out, so hair and shoulder edges stay smooth (guide prompts/03_5_1_AVATAR_VIDEO_UPSCALER.md). It runs
 * on this computer, once per loop, and costs nothing. Hosts without video2x use the normal loop and say so.
 *
 * The shader is `anime4k-v4-a+a`, as in the Module 11 videos. In a close-up it draws stronger lines around the eyes and
 * mouth than `anime4k-v4-c`; RACIKILMU_UPSCALE_SHADER changes it, RACIKILMU_VIDEO2X points to another copy of the tool,
 * RACIKILMU_UPSCALE=0 switches the upscale off. Lip-synced clips are upscaled the same way, before keying.
 */
import { execFile } from 'node:child_process';
import { existsSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { APP_DIR, ENV } from './util.ts';

const run = promisify(execFile);
export interface Upscaler { exe: string; shader: string }

export function findUpscaler(env: Record<string, string | undefined> = ENV): Upscaler | null {
  // small hosts run out of memory keying a 1440×1536 picture
  if (env.RACIKILMU_UPSCALE === '0' || env.RACIKILMU_LOW_MEMORY === '1') return null;
  const exe = env.RACIKILMU_VIDEO2X || join(APP_DIR, '..', 'tools', 'video2x', 'video2x.exe');
  return existsSync(exe) ? { exe, shader: env.RACIKILMU_UPSCALE_SHADER || 'anime4k-v4-a+a' } : null;
}

export interface Sharp { file: string; sharp: boolean; why?: string }
const making = new Map<string, Promise<Sharp>>();

/** The upscaled copy of a presenter loop (made once and kept beside it), or the loop itself with the reason. */
export function sharpLoop(loop: string, tool: Upscaler | null = findUpscaler()): Promise<Sharp> {
  if (!tool) return Promise.resolve({ file: loop, sharp: false, why: 'video2x is not set up on this computer' });
  const out = loop.replace(/\.mp4$/, `_2x_${tool.shader.replace(/[^\w.-]/g, '')}.mp4`);
  // a lip-synced clip is made again under the same name: an older copy is not it
  if (existsSync(out) && statSync(out).mtimeMs >= statSync(loop).mtimeMs) return Promise.resolve({ file: out, sharp: true });
  const running = making.get(out); if (running) return running;
  const job = (async (): Promise<Sharp> => {
    const part = out.replace(/\.mp4$/, '.part.mp4');
    try {
      rmSync(part, { force: true });
      await run(tool.exe, ['-i', loop, '-o', part, '-p', 'libplacebo', '--libplacebo-shader', tool.shader, '-w', '1440', '-h', '1536', '-e', 'crf=14', '--no-progress'], { timeout: 20 * 60_000, maxBuffer: 1 << 24 });
      renameSync(part, out);
      return { file: out, sharp: true };
    } catch (e) {
      rmSync(part, { force: true });
      return { file: loop, sharp: false, why: `video2x failed: ${(e as Error).message.split('\n')[0].slice(0, 160)}` };
    } finally { making.delete(out); }
  })();
  making.set(out, job);
  return job;
}
