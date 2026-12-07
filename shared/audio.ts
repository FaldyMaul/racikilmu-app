/**
 * Sound checks for the narration (pilot-feedback brief 03, §3.5 item 6): silences and loudness read from ffmpeg's own
 * reports (`silencedetect`, `loudnorm`), so no new tool is needed. Pure functions; the server runs ffmpeg and passes the log.
 */
export interface Silence { from: number; to: number }
export interface Loudness { i: number; tp: number; lra: number; thresh: number; offset: number }

export const TARGET_LUFS = -16;
export const MAX_PEAK_DB = -1;

/** Silences from the log of `silencedetect`; a silence still open at the end runs to `dur`. */
export function parseSilences(log: string, dur?: number): Silence[] {
  const out: Silence[] = []; let open: number | null = null;
  for (const line of log.split(/\r?\n/)) {
    const s = line.match(/silence_start:\s*(-?[\d.]+)/); if (s) open = Math.max(0, Number(s[1]));
    const e = line.match(/silence_end:\s*([\d.]+)/);
    if (e && open !== null) { out.push({ from: open, to: Number(e[1]) }); open = null; }
  }
  if (open !== null && dur !== undefined) out.push({ from: open, to: dur });
  return out;
}
/** The measured values printed by `loudnorm=print_format=json`. */
export function parseLoudnorm(log: string): Loudness | null {
  const m = log.match(/\{[^{}]*"input_i"[^{}]*\}/); if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, string>;
    const n = (k: string) => Number(j[k]);
    const r = { i: n('input_i'), tp: n('input_tp'), lra: n('input_lra'), thresh: n('input_thresh'), offset: n('target_offset') };
    return Object.values(r).every(Number.isFinite) ? r : null;
  } catch { return null; }
}
/** The second pass of loudnorm: the measured values go in, so the gain is linear and lands within ±1 LUFS of the target. */
export const loudnormFilter = (m: Loudness) => `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11:measured_I=${m.i}:measured_TP=${m.tp}:measured_LRA=${m.lra}:measured_thresh=${m.thresh}:offset=${m.offset}:linear=true`;

/** The stretches of sound between the silences. */
export function soundSegments(silences: Silence[], dur: number): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = []; let at = 0;
  for (const s of [...silences].sort((a, b) => a.from - b.from)) { if (s.from > at + 0.001) out.push({ from: at, to: s.from }); at = Math.max(at, s.to); }
  if (dur > at + 0.001) out.push({ from: at, to: dur });
  return out;
}
export interface ClipInfo { n: number; dur: number; silences: Silence[]; tp?: number }
const at = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
/** What the lecturer should listen to: a pause over 1.5 s inside speech, a short lone sound (a breath burst) and a peak above −1 dBFS. */
export function audioProblems(clips: ClipInfo[]): string[] {
  const out: string[] = [];
  for (const c of clips) {
    for (const s of c.silences) if (s.from > 0.3 && s.to < c.dur - 0.3 && s.to - s.from > 1.5) out.push(`Slide ${c.n} at ${at(s.from)}: a pause of ${(s.to - s.from).toFixed(1)} s inside the speech`);
    const seg = soundSegments(c.silences, c.dur);
    seg.forEach((g, i) => { if (i > 0 && i < seg.length - 1 && g.to - g.from < 0.25) out.push(`Slide ${c.n} at ${at(g.from)}: a short sound of ${(g.to - g.from).toFixed(2)} s between two pauses (a breath or a click?)`); });
    if (c.tp !== undefined && c.tp > MAX_PEAK_DB) out.push(`Slide ${c.n}: the peak is ${c.tp.toFixed(1)} dBFS (clipping risk, −1 at most)`);
  }
  return out;
}
