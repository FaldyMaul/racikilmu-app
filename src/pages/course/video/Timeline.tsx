/**
 * Timeline under the canvas (Hyperframes-style tracks): slides, presenter, voice and subtitles,
 * each block as long as the slide is on screen. Click to jump; the playhead follows the preview.
 */
import { useRef } from 'react';
import { ArrowLeftToLine, ArrowRightToLine, Captions, Clapperboard, Mic, Pause, Play, User, UserX } from 'lucide-react';
import type { Slide, VideoStyle } from '../../../../shared/course.ts';
import { slideDur } from '../../../../shared/video.ts';
import { fmtTime } from '../../../domain/pipeline';

export interface Seg { s: Slide; start: number; dur: number }
export const timeline = (slides: Slide[]): Seg[] => { let t = 0; return slides.map((s) => { const seg = { s, start: t, dur: slideDur(s) }; t += seg.dur; return seg; }); };

export function Timeline({ segs, style, current, t, playing, onPlay, onSeek, onSelect }: {
  segs: Seg[]; style: VideoStyle; current: number; t: number; playing: boolean;
  onPlay: () => void; onSeek: (t: number) => void; onSelect: (n: number) => void;
}) {
  const total = segs.reduce((s, x) => s + x.dur, 0) || 1;
  const area = useRef<HTMLDivElement>(null);
  const seekAt = (clientX: number) => { const r = area.current!.getBoundingClientRect(); onSeek(Math.max(0, Math.min(total - 0.05, ((clientX - r.left) / r.width) * total))); };
  const recorded = (s: Slide) => !!s.audioUrl && s.voiceId === style.voice.id;
  const ticks = Array.from({ length: Math.floor(total / 30) + 1 }, (_, i) => i * 30);
  return (
    <section className="tl" aria-label="Timeline">
      <div className="tl-bar">
        <button className="icon-btn" onClick={() => onSeek(segs.find((x) => x.s.n === current - 1)?.start ?? 0)} aria-label="Previous slide"><ArrowLeftToLine /></button>
        <button className="tl-play" onClick={onPlay} aria-label={playing ? 'Pause the preview' : 'Play the preview'}>{playing ? <Pause /> : <Play />}</button>
        <button className="icon-btn" onClick={() => { const nx = segs.find((x) => x.s.n === current + 1); if (nx) onSeek(nx.start); }} aria-label="Next slide"><ArrowRightToLine /></button>
        <span className="tl-time tabular">{fmtTime(t) === '–' ? '0:00' : fmtTime(t)} <span className="muted">/ {fmtTime(total)}</span></span>
        <span className="spacer" />
        <span className="tl-legend"><i className="lg-rec" />recorded voice<i className="lg-todo" />still to record</span>
      </div>
      <div className="tl-grid">
        <div className="tl-labels">
          <span aria-hidden="true" />
          <span><Clapperboard aria-hidden="true" />Slides</span><span><User aria-hidden="true" />Presenter</span><span><Mic aria-hidden="true" />Voice</span><span><Captions aria-hidden="true" />Subtitles</span>
        </div>
        <div className="tl-area" ref={area} onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; seekAt(e.clientX); }}>
          <div className="tl-ruler">{ticks.map((x) => <span key={x} style={{ left: `${(x / total) * 100}%` }}>{fmtTime(x) === '–' ? '0:00' : fmtTime(x)}</span>)}</div>
          <div className="tl-track">
            {segs.map(({ s, dur }) => (
              <button key={s.n} className="tl-clip" data-on={s.n === current || undefined} style={{ flexGrow: dur }} onClick={() => onSelect(s.n)} title={`Slide ${s.n}: ${s.title}`}>
                <b className="tabular">{s.n}</b><span className="clamp-1">{s.title}</span>
              </button>
            ))}
          </div>
          <div className="tl-track">
            {segs.map(({ s, dur }) => {
              const side = style.presenter === 'none' ? 'none' : s.avatar?.side ?? 'none';
              return <button key={s.n} className="tl-chip" data-side={side} style={{ flexGrow: dur }} onClick={() => onSelect(s.n)} title={side === 'none' ? 'No presenter' : `Presenter on the ${side}`}>
                {side === 'none' ? <UserX aria-hidden="true" /> : <span className="tabular">{side === 'left' ? '◧ Left' : 'Right ◨'}</span>}
              </button>;
            })}
          </div>
          <div className="tl-track">
            {segs.map(({ s, dur }) => <span key={s.n} className="tl-wave" data-rec={recorded(s) || undefined} style={{ flexGrow: dur }} title={recorded(s) ? 'Recorded' : 'Recorded when you make the video'} />)}
          </div>
          <div className="tl-track">
            {segs.map(({ s, dur }) => <span key={s.n} className="tl-sub" data-ok={!!s.subtitle || undefined} style={{ flexGrow: dur }}>{s.subtitle ? '' : '·'}</span>)}
          </div>
          <div className="tl-head" style={{ left: `${(t / total) * 100}%` }} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
