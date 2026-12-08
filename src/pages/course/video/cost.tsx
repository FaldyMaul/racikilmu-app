/**
 * What making a video uses and costs. Free steps run on this computer; paid steps are AI calls through fal.ai.
 * Money is shown only when it is known: text calls use what this course actually paid per call so far;
 * voice clips and AI pictures use the rates the lecturer put in .env (no guessed prices); lip-sync uses fal's
 * published price unless .env gives another.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Captions, Clapperboard, Cpu, Film, Image as ImageIcon, LayoutTemplate, Mic, ScanFace, Sparkles } from 'lucide-react';
import { LIPSYNC_PRICE, lipSyncUsd, lipSyncWaitText } from '../../../../shared/video.ts';
import { api } from '../../../store/app';

export interface Prices { textPerCall: number | null; voicePer1kChars: number | null; imageEach: number | null; lipSyncPerMin?: number | null }

export function usePrices(courseId: string) {
  const [p, setP] = useState<Prices | null>(null);
  useEffect(() => { api<Prices>('GET', `/courses/${courseId}/video-prices`).then(setP).catch(() => setP({ textPerCall: null, voicePer1kChars: null, imageEach: null, lipSyncPerMin: null })); }, [courseId]);
  return p;
}

export const money = (x: number | null | undefined) => (x == null ? null : x < 0.005 ? 'under $0.01' : `about $${x < 1 ? x.toFixed(2) : x.toFixed(1)}`);

export type When = 'now' | 'after';
export interface CostRow { icon: ReactNode; what: string; detail: string; paid: boolean; usd: number | null; when: When }

/** The steps of one video with what each uses. `units` come from shared/video.ts (plannedUnits or videoUnits). */
export function costRows(o: {
  prices: Prices | null; planned: boolean; textCalls: number; caseLook: string; voiceClips: number; voiceChars: number; voiceLabel: string;
  pictures: number; subtitles: boolean; mode: 'html' | 'image'; presenter: string;
  /** presenter slides that get a lip-synced clip, and the seconds of video LatentSync makes for them */
  lipSyncClips?: number; lipSyncSec?: number; lipSyncTest?: boolean;
}): CostRow[] {
  const p = o.prices;
  const rows: CostRow[] = [];
  if (!o.planned) {
    rows.push({ icon: <Sparkles />, what: 'Plan the scenes and what the lecturer says', detail: `AI text, about ${o.textCalls} call${o.textCalls > 1 ? 's' : ''}`, paid: true, usd: p?.textPerCall != null ? p.textPerCall * o.textCalls : null, when: 'now' });
    if (o.caseLook !== 'none') rows.push({ icon: <Clapperboard />, what: 'Find a real case in your references and plan the worked example', detail: 'AI text, 2 calls', paid: true, usd: p?.textPerCall != null ? p.textPerCall * 2 : null, when: 'now' });
    rows.push({ icon: <LayoutTemplate />, what: o.mode === 'html' ? 'Lay out the slides and preview them' : 'Lay out the worked example and the preview', detail: 'On this computer', paid: false, usd: 0, when: 'now' });
  }
  if (o.mode === 'image' && o.pictures) rows.push({ icon: <ImageIcon />, what: `Draw ${o.pictures} AI picture${o.pictures > 1 ? 's' : ''}`, detail: `${o.pictures} picture call${o.pictures > 1 ? 's' : ''}`, paid: true, usd: p?.imageEach != null ? p.imageEach * o.pictures : null, when: 'after' });
  if (o.voiceClips) rows.push({ icon: <Mic />, what: `Record ${o.voiceClips} voice clip${o.voiceClips > 1 ? 's' : ''} (${o.voiceLabel})`, detail: `about ${Math.round(o.voiceChars / 100) / 10}k characters of speech`, paid: true, usd: p?.voicePer1kChars != null ? (p.voicePer1kChars * o.voiceChars) / 1000 : null, when: 'after' });
  if (o.lipSyncClips) {
    const n = o.lipSyncClips; const min = Math.max(1, Math.round((o.lipSyncSec ?? 0) / 6) / 10);
    rows.push(o.lipSyncTest
      ? { icon: <ScanFace />, what: `Make ${n} stand-in presenter clip${n > 1 ? 's' : ''} (lip-sync test mode)`, detail: 'On this computer. The lips do not move in test mode.', paid: false, usd: 0, when: 'after' }
      : { icon: <ScanFace />, what: `Move the presenter’s lips with the voice (${n} clip${n > 1 ? 's' : ''})`, detail: `LatentSync lip-sync, about ${min} min of presenter video; $${LIPSYNC_PRICE.clip.toFixed(2)} a clip up to ${LIPSYNC_PRICE.upToSec} seconds (fal list price)`, paid: true, usd: p?.lipSyncPerMin != null ? (p.lipSyncPerMin * (o.lipSyncSec ?? 0)) / 60 : lipSyncUsd(n, o.lipSyncSec ?? 0), when: 'after' });
  }
  if (o.subtitles) rows.push({ icon: <Captions />, what: 'Translate the Indonesian subtitles', detail: 'AI text, 1 call', paid: true, usd: p?.textPerCall ?? null, when: 'after' });
  rows.push({ icon: <Film />, what: `Put the video together${o.presenter !== 'none' ? ' with the presenter' : ''}`, detail: o.lipSyncClips && !o.lipSyncTest ? `On this computer; allow ${lipSyncWaitText(o.lipSyncClips)} while the lip-sync clips are made (two at a time)` : 'On this computer, a few minutes', paid: false, usd: 0, when: 'after' });
  return rows;
}

/** The cost table: free steps, paid steps and the total that is known. */
export function CostTable({ rows, split = true }: { rows: CostRow[]; split?: boolean }) {
  const groups: [When | 'all', string][] = split ? [['now', 'Runs now'], ['after', 'After you approve the plan']] : [['all', '']];
  const known = rows.filter((r) => r.paid).every((r) => r.usd != null);
  const total = rows.reduce((a, r) => a + (r.usd ?? 0), 0);
  return (
    <div className="cost">
      {groups.map(([g, label]) => {
        const rs = rows.filter((r) => g === 'all' || r.when === g); if (!rs.length) return null;
        return (
          <div key={g} className="cost-group">
            {label && <div className="cost-when">{label}</div>}
            <ul>
              {rs.map((r, i) => (
                <li key={i}>
                  <span className="cost-ic" aria-hidden="true">{r.icon}</span>
                  <span className="grow"><b>{r.what}</b><span>{r.detail}</span></span>
                  {r.paid ? <span className="cost-tag paid">{money(r.usd) ?? 'Paid'}</span> : <span className="cost-tag free"><Cpu aria-hidden="true" />Free</span>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <p className="cost-total">
        {known ? <><b>{money(total) ?? '$0'}</b> in AI costs for this video.</> : <>Paid steps are AI calls through fal.ai. Prices for voice and pictures are not set; add <code>RACIKILMU_PRICE_VOICE_PER_1K_CHARS</code> and <code>RACIKILMU_PRICE_IMAGE</code> to <code>.env</code> to see them in dollars.</>}
      </p>
    </div>
  );
}
