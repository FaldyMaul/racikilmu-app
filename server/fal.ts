/**
 * fal.ai client: LLM through openrouter/router (DeepSeek), images, speech, presenter lip-sync (LatentSync).
 * The key is read from .env on the server and never sent to the browser.
 */
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import type { CourseDoc } from '../shared/course.ts';
import { ENV, SETTINGS, extractJson, sleep } from './util.ts';

const KEY = ENV.FAL_KEY;
const headers = () => {
  if (!KEY) throw new Error('FAL_KEY is missing in racikilmu-app/.env');
  return { Authorization: `Key ${KEY}`, 'Content-Type': 'application/json' };
};

export class AiError extends Error {}

async function postJson(url: string, body: unknown, timeoutMs: number): Promise<any> {
  let last: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
      const text = await r.text();
      if (r.ok) return JSON.parse(text);
      // 4xx other than rate limits will not get better on retry
      if (r.status < 500 && r.status !== 429) throw new AiError(`AI service refused the request (${r.status}): ${text.slice(0, 300)}`);
      last = new AiError(`AI service error ${r.status}: ${text.slice(0, 200)}`);
    } catch (e) {
      if (e instanceof AiError && !/error 5\d\d|429/.test(e.message)) throw e;
      last = e;
    }
    await sleep(1500 * attempt * attempt);
  }
  throw last instanceof Error ? last : new AiError(String(last));
}

/* ------------------------------- LLM ------------------------------- */

export interface LlmOptions { system: string; prompt: string; maxTokens?: number; temperature?: number }

export async function llm(doc: CourseDoc | null, o: LlmOptions): Promise<string> {
  const body: Record<string, unknown> = { model: SETTINGS.llmModel, system_prompt: o.system, prompt: o.prompt };
  if (o.maxTokens) body.max_tokens = o.maxTokens;
  if (o.temperature !== undefined) body.temperature = o.temperature;
  const res = await postJson(`https://fal.run/${SETTINGS.llmEndpoint}`, body, 240_000);
  if (res.error) throw new AiError(`The language model returned an error: ${String(res.error).slice(0, 200)}`);
  if (doc) { doc.usage.llmCalls += 1; doc.usage.llmCostUsd += Number(res.usage?.cost ?? 0); }
  const out = String(res.output ?? '').trim();
  if (!out) throw new AiError('The language model returned an empty answer');
  return out;
}

/** Ask for JSON; retry once with the parse error if the reply is not valid JSON. */
export async function llmJson<T>(doc: CourseDoc | null, o: LlmOptions, validate?: (v: any) => string | null): Promise<T> {
  let prompt = o.prompt;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const text = await llm(doc, { ...o, prompt });
    try {
      const value = extractJson(text) as T;
      const problem = validate?.(value);
      if (problem) throw new Error(problem);
      return value;
    } catch (e) {
      if (attempt === 3) throw new AiError(`The AI answer could not be used: ${(e as Error).message}`);
      prompt = `${o.prompt}\n\nYour previous answer could not be used (${(e as Error).message}). Reply again with ONLY valid JSON in the requested shape.`;
    }
  }
  throw new AiError('unreachable');
}

/* ------------------------- queue (image, speech) ------------------------- */

async function queueRun(model: string, input: unknown, timeoutMs = 300_000): Promise<any> {
  const sub = await postJson(`https://queue.fal.run/${model}`, input, 60_000);
  const statusUrl: string = sub.status_url; const responseUrl: string = sub.response_url;
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await sleep(2500);
    const s: any = await fetch(statusUrl, { headers: headers(), signal: AbortSignal.timeout(30_000) }).then((r) => r.json()).catch(() => null);
    if (!s) continue;
    if (s.status === 'COMPLETED') {
      const r = await fetch(responseUrl, { headers: headers(), signal: AbortSignal.timeout(60_000) });
      const j = await r.json();
      if (!r.ok) throw new AiError(`The ${model} job failed: ${JSON.stringify(j).slice(0, 200)}`);
      return j;
    }
    if (s.status === 'FAILED' || s.error) throw new AiError(`The ${model} job failed: ${JSON.stringify(s).slice(0, 200)}`);
  }
  throw new AiError(`The ${model} job took longer than ${Math.round(timeoutMs / 60000)} minutes`);
}

export async function download(url: string, file: string) {
  await mkdir(dirname(file), { recursive: true });
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!r.ok) throw new Error(`download ${r.status}`);
      await writeFile(file, Buffer.from(await r.arrayBuffer()));
      return;
    } catch (e) { if (attempt === 3) throw e; await sleep(2000 * attempt); }
  }
}

export async function image(doc: CourseDoc, prompt: string, file: string) {
  const res = await queueRun(SETTINGS.imageModel, { prompt, image_size: { width: 1920, height: 1080 }, quality: 'high', output_format: 'png', background: 'auto' }, 420_000);
  const url = res.images?.[0]?.url;
  if (!url) throw new AiError('The image service returned no image');
  await download(url, file);
  doc.usage.images += 1;
}

/** A voice as MiniMax needs it: id, speed and optional timbre settings. */
export interface VoiceSpec { id: string; speed?: number; modify?: { pitch: number; intensity: number; timbre: number } }

/**
 * The speech request, with the settings of the Module 11 videos (storyboard guide, agent 4): breath tags, a leading
 * pause mark and a leading "um" are removed first, because the voice acts them out. The final video is levelled again
 * to the app's own loudness, so `normalization_setting` only evens the clips.
 */
export function speechInput(text: string, voice: VoiceSpec): Record<string, unknown> {
  const prompt = text
    .replace(/\((?:breath|sighs?|gasps?|clear-throat|cough|laughs?)\)/gi, ' ')
    .replace(/^(\s*<#[0-9.]+#>\s*)+/, '')
    .replace(/^(?:a+h+|u+h+|u+m+|er+)\b[,\s]*/i, '')
    .replace(/\s{2,}/g, ' ').trim();
  return {
    prompt,
    voice_setting: { voice_id: voice.id, speed: voice.speed ?? 1, vol: 1, pitch: 0 },
    audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 256000, channel: 1 },
    normalization_setting: { enabled: true, target_loudness: -18, target_range: 8, target_peak: -0.5 },
    language_boost: 'English',
    ...(voice.modify ? { voice_modify: voice.modify } : {}),
  };
}

/** The lip-sync request: guidance 1.5 and a ping-pong loop, as for Module 11; a fixed seed so a retry looks the same. */
export const lipSyncInput = (videoUrl: string, audioUrl: string) => ({ video_url: videoUrl, audio_url: audioUrl, guidance_scale: 1.5, loop_mode: 'pingpong', seed: 42 });

/**
 * Speak a text with the chosen voice. No silent fallback: if the chosen voice fails,
 * the error is shown, because a different voice would change the lecturer's identity.
 */
export async function speech(doc: CourseDoc | null, text: string, file: string, voice: VoiceSpec): Promise<number> {
  const res = await queueRun(SETTINGS.speechModel, speechInput(text, voice), 240_000);
  const url = res.audio?.url;
  if (!url) throw new AiError('The speech service returned no audio');
  await download(url, file);
  if (doc) doc.usage.speechClips += 1;
  return Number(res.duration_ms ?? 0) / 1000;
}

/* ------------------------- files and lip-sync ------------------------- */

const REST = 'https://rest.alpha.fal.ai';

/**
 * Put a local file on fal's file storage and return its address (the same two calls the official fal clients make:
 * ask for an upload address, then PUT the bytes). Used for inputs that are too big for a JSON request.
 */
export async function uploadFile(file: string, contentType: string): Promise<string> {
  const bytes = await readFile(file);
  const init = await fetch(`${REST}/storage/upload/initiate?storage_type=fal-cdn-v3`, {
    method: 'POST', headers: headers(), body: JSON.stringify({ content_type: contentType, file_name: basename(file) }), signal: AbortSignal.timeout(60_000),
  });
  if (!init.ok) throw new AiError(`fal did not accept the file upload (${init.status}): ${(await init.text()).slice(0, 200)}`);
  const j = await init.json() as { upload_url?: string; file_url?: string };
  if (!j.upload_url || !j.file_url) throw new AiError('fal gave no upload address for the file');
  const put = await fetch(j.upload_url, { method: 'PUT', headers: { 'Content-Type': contentType }, body: bytes, signal: AbortSignal.timeout(300_000) });
  if (!put.ok) throw new AiError(`The file upload to fal failed (${put.status})`);
  return j.file_url;
}

/**
 * Make the presenter's lips follow the speech: fal-ai/latentsync with the presenter loop and the slide's voice
 * (input format from guide 03_5, used for the Module 10/11 videos). Paid: one call per clip. Writes outFile.
 */
export async function lipSync(doc: CourseDoc | null, video: string, audio: string, outFile: string) {
  const [videoUrl, audioUrl] = await Promise.all([uploadFile(video, 'video/mp4'), uploadFile(audio, 'audio/wav')]);
  // 30 minutes: a 32 s clip took 7 (8 December 2026), and giving up early would pay for a clip that is then thrown away
  const res = await queueRun(SETTINGS.lipSyncModel, lipSyncInput(videoUrl, audioUrl), 1_800_000);
  const url = res.video?.url;
  if (!url) throw new AiError('The lip-sync service returned no video');
  await download(url, outFile);
  if (doc) doc.usage.lipSyncClips = (doc.usage.lipSyncClips ?? 0) + 1;
}

/** Clone a voice from a short recording (sent as a data URI; nothing is stored on fal beyond the job). */
export async function cloneVoice(audioDataUri: string, previewText: string): Promise<{ voiceId: string; previewUrl?: string }> {
  const res = await queueRun('fal-ai/minimax/voice-clone', {
    audio_url: audioDataUri, noise_reduction: true, need_volume_normalization: true, accuracy: 0.7, text: previewText, model: 'speech-02-turbo',
  }, 300_000);
  const voiceId = res.custom_voice_id ?? res.voice_id ?? res.voiceId;
  if (!voiceId) throw new AiError(`The voice service did not return a voice id (${Object.keys(res ?? {}).join(', ')})`);
  return { voiceId: String(voiceId), previewUrl: res.audio?.url };
}
