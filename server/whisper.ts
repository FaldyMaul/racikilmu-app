/**
 * Word times for the subtitles: the speech service returns only audio, so whisper.cpp (MIT licence, English model
 * `base.en`) listens to each voice clip on this computer and says when every word starts. The script is already known,
 * so only the times are used (shared/subtitles.ts `wordSentenceTimes`). Free, nothing leaves the computer. Hosts without
 * it time the subtitles from the pauses in the voice. RACIKILMU_WHISPER=0 switches it off; RACIKILMU_WHISPER_DIR points
 * to the folder with `bin/Release/whisper-cli.exe` and `models/ggml-base.en.bin` (default ../tools/whisper).
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';
import type { HeardWord } from '../shared/subtitles.ts';
import { APP_DIR, ENV } from './util.ts';

const run = promisify(execFile);
const ffmpegPath = ffmpegStatic as unknown as string | null;
export interface Whisper { exe: string; model: string }

export function findWhisper(env: Record<string, string | undefined> = ENV): Whisper | null {
  // the model needs a few hundred megabytes while it runs
  if (env.RACIKILMU_WHISPER === '0' || env.RACIKILMU_LOW_MEMORY === '1' || !ffmpegPath) return null;
  const dir = env.RACIKILMU_WHISPER_DIR || join(APP_DIR, '..', 'tools', 'whisper');
  const exe = join(dir, 'bin', 'Release', process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
  const model = join(dir, 'models', 'ggml-base.en.bin');
  return existsSync(exe) && existsSync(model) ? { exe, model } : null;
}

/** The words of an English voice clip and when each one starts (seconds). */
export async function heardWords(audio: string, tool: Whisper): Promise<HeardWord[]> {
  const dir = mkdtempSync(join(tmpdir(), 'rk-whisper-'));
  try {
    const wav = join(dir, 'voice.wav'); const out = join(dir, 'words');
    await run(ffmpegPath!, ['-y', '-v', 'error', '-i', audio, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav]);
    // one segment per word (-ml 1 -sow), written as JSON
    await run(tool.exe, ['-m', tool.model, '-f', wav, '-ml', '1', '-sow', '-oj', '-of', out, '-np'], { timeout: 5 * 60_000, maxBuffer: 1 << 24 });
    const json = JSON.parse(readFileSync(`${out}.json`, 'utf8')) as { transcription?: { text: string; offsets: { from: number } }[] };
    return (json.transcription ?? []).map((t) => ({ text: t.text.trim(), a: t.offsets.from / 1000 })).filter((t) => t.text);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
