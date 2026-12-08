import { asLipSyncEngine } from '../shared/video.ts';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Reads racikilmu-app/.env once. Values never leave the server. */
function loadEnv(): Record<string, string> {
  const p = join(APP_DIR, '.env');
  const out: Record<string, string> = {};
  if (!existsSync(p)) return out;
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}
export const ENV = { ...loadEnv(), ...process.env } as Record<string, string | undefined>;
/** Course data and the presenter library. RACIKILMU_DATA moves it (e.g. a separate test copy). */
export const DATA_DIR = ENV.RACIKILMU_DATA ?? join(APP_DIR, 'server-data');

export const SETTINGS = {
  port: Number(ENV.RACIKILMU_PORT ?? 5180),
  llmModel: ENV.RACIKILMU_LLM_MODEL ?? 'deepseek/deepseek-v4.1-flash',
  llmEndpoint: 'openrouter/router',
  imageModel: 'openai/gpt-image-2.5/flare/text-to-image',
  speechModel: 'fal-ai/minimax/speech-2.8-turbo',
  defaultVoiceId: 'Voiceb2cbdef81790612411',
  /** Lip-sync for the presenter: on unless LIPSYNC_ENGINE=none (a paid fal call per presenter slide; the studio warns first). */
  lipSyncModel: 'fal-ai/latentsync',
  lipSyncEngine: asLipSyncEngine(ENV.LIPSYNC_ENGINE),
  /** RACIKILMU_LIPSYNC_TEST=1: make a stand-in clip on this computer instead of calling fal (free; the lips do not move). */
  lipSyncTest: ENV.RACIKILMU_LIPSYNC_TEST === '1',
};

export const now = () => new Date().toISOString();
export const uid = (n = 6) => randomBytes(n).toString('hex');
export const sha256 = (buf: Buffer | string) => createHash('sha256').update(buf).digest('hex');
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Pull the first JSON object/array out of a model reply (handles ```json fences and stray prose). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.search(/[[{]/);
  if (start < 0) throw new Error('No JSON found in the reply');
  const open = body[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0; let inStr = false; let esc = false;
  for (let i = start; i < body.length; i++) {
    const c = body[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return JSON.parse(body.slice(start, i + 1)); }
  }
  throw new Error('The reply contained unfinished JSON');
}
