/**
 * The canvas: the slide as it will appear in the video, drawn in 1920x1080 coordinates and
 * scaled to fit. Layers (bottom to top): slide, presenter, logos, subtitle. Logos can be dragged
 * and resized; the subtitle bar can be dragged up and down; clicking selects a layer.
 */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import { ImageIcon } from 'lucide-react';
import type { AssetDoc, OverlayItem, Slide, VideoStyle } from '../../../../shared/course.ts';
import { AVATAR_BOX, BUST_CROP, H, SUB_PRESETS, SUB_SIZE, W, contentBox, mirrorPresenter, pictureBox, subtitleCentre, subtitlePreview } from '../../../../shared/video.ts';
import { breakLines } from '../../../../shared/subtitles.ts';
import type { Library } from '../../../store/library';

export type Sel = { kind: 'slide' } | { kind: 'avatar' } | { kind: 'subs' } | { kind: 'logo'; id: string } | { kind: 'video' };

export function Stage({ slide, style, lib, assets, sel, onSelect, onOverlay, onSubsY, t, live, playing, cue, safe, final }: {
  slide?: Slide; style: VideoStyle; lib: Library | null; assets: AssetDoc[]; sel: Sel; onSelect: (s: Sel) => void;
  onOverlay: (id: string, patch: Partial<OverlayItem>) => void; onSubsY: (y: number) => void;
  t: number | null; live?: { local: number }; playing: boolean; cue: string; safe: boolean; final?: { url: string; vtt?: string };
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  useLayoutEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setK(Math.min(r.width / W, r.height / H)); });
    ro.observe(el); return () => ro.disconnect();
  }, []);

  if (final) {
    return (
      <div className="stage-wrap" ref={wrap}>
        <div className="stage-frame" style={{ width: W * k, height: H * k }}>
          <video className="stage-video" controls autoPlay src={final.url} crossOrigin="anonymous">{final.vtt && <track kind="subtitles" srcLang="id" label="Bahasa Indonesia" src={final.vtt} />}</video>
        </div>
      </div>
    );
  }

  const side = style.presenter === 'none' || !slide ? 'none' : slide.avatar?.side ?? 'none';
  const presenter = lib?.presenters.find((p) => p.id === style.presenter);
  const pose = presenter?.poses.find((p) => p.id === slide?.avatar?.pose) ?? presenter?.poses[0];
  const frame = slide?.avatar?.frame ?? 'waist';
  const box = contentBox(side, style.subtitles);
  const isTitle = slide?.kind === 'title';

  return (
    <div className="stage-wrap" ref={wrap}>
      <div className="stage-frame" style={{ width: W * k, height: H * k }} onPointerDown={(e) => { if (e.target === e.currentTarget) onSelect({ kind: 'video' }); }}>
        <div className="stage-canvas" style={{ transform: `scale(${k})` }}>
          {/* 1. slide */}
          <div className={`layer layer-slide${sel.kind === 'slide' ? ' is-sel' : ''}`} onPointerDown={() => onSelect({ kind: 'slide' })}>
            {slide && (style.mode === 'html' || slide.block === 'case') && slide.htmlUrl ? <HtmlSlide url={slide.htmlUrl} t={t} live={live} ring={playing} />
              : slide && style.mode === 'image' && slide.imageUrl ? <img className="stage-pic" src={slide.imageUrl} alt="" style={place(pictureBox(side, style.subtitles))} />
                : slide ? <Draft slide={slide} box={box} mode={style.mode} /> : null}
          </div>
          {safe && <div className="safe-area" style={place(box)} aria-hidden="true"><span>Slide text stays inside this area</span></div>}

          {/* 2. presenter */}
          {side !== 'none' && pose && (
            <button className={`layer-avatar${sel.kind === 'avatar' ? ' is-sel' : ''}`} aria-label="Presenter: click to change position"
              style={place({ ...AVATAR_BOX[frame][side], w: AVATAR_BOX[frame].w, h: AVATAR_BOX[frame].h })}
              onPointerDown={(e) => { e.stopPropagation(); onSelect({ kind: 'avatar' }); }}>
              <Presenter pose={pose} frame={frame} playing={playing} mirror={mirrorPresenter(style.presenter, pose.id, side)} />
            </button>
          )}

          {/* 3. logos and pictures */}
          {style.overlays.map((o) => {
            const a = assets.find((x) => x.id === o.assetId); if (!a || (o.hideOnTitle && isTitle)) return null;
            return <Overlay key={o.id} o={o} a={a} k={k} selected={sel.kind === 'logo' && sel.id === o.id} onSelect={() => onSelect({ kind: 'logo', id: o.id })} onChange={(p) => onOverlay(o.id, p)} />;
          })}

          {/* 4. subtitle */}
          {style.subtitles.burnIn && <Subtitle st={style.subtitles} text={cue} k={k} selected={sel.kind === 'subs'} onSelect={() => onSelect({ kind: 'subs' })} onY={onSubsY} side={side} />}
        </div>
      </div>
    </div>
  );
}

const place = (b: { x: number; y: number; w: number; h: number }) => ({ left: b.x, top: b.y, width: b.w, height: b.h });

/** The designed slide page itself, driven by time during the preview. */
function HtmlSlide({ url, t, live, ring }: { url: string; t: number | null; live?: { local: number }; ring: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const apply = () => {
    const w = ref.current?.contentWindow as (Window & { setTime?: (t: number) => void; __ring?: boolean; RENDER_CONFIG?: { durationSec: number } }) | null;
    if (!w?.setTime) return;
    w.__ring = ring;
    w.setTime(t ?? w.RENDER_CONFIG?.durationSec ?? 999);
  };
  useEffect(() => { if (!live) apply(); }, [t, ring]); // eslint-disable-line react-hooks/exhaustive-deps
  // while playing, drive the slide every animation frame from the live clock (smooth, no React work)
  useEffect(() => {
    if (!live) return;
    let raf = 0;
    const tick = () => {
      const w = ref.current?.contentWindow as (Window & { setTime?: (t: number) => void; __ring?: boolean }) | null;
      if (w?.setTime) { w.__ring = true; w.setTime(live.local); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [live]);
  return <iframe ref={ref} className="stage-iframe" src={url} title="Slide" tabIndex={-1} onLoad={apply} />;
}

/** Placeholder before the picture is made (illustrated look) or while the page is written. */
function Draft({ slide, box, mode }: { slide: Slide; box: { x: number; y: number; w: number; h: number }; mode: VideoStyle['mode'] }) {
  return (
    <div className="draft" style={place(box)}>
      <div className="draft-title">{slide.title}</div>
      <ul>{slide.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
      <div className="draft-note"><ImageIcon aria-hidden="true" />{mode === 'image' ? 'The AI picture for this slide is made when you press “Make the video”.' : 'Preparing the slide…'}</div>
    </div>
  );
}

/** Presenter loop (transparent clip) in waist-up or close-up framing. */
function Presenter({ pose, frame, playing, mirror }: { pose: Library['presenters'][number]['poses'][number]; frame: 'waist' | 'bust'; playing: boolean; mirror: boolean }) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (!v.current) return; if (playing) v.current.play().catch(() => undefined); else v.current.pause(); }, [playing, pose.clip]);
  const media = pose.clip ? <video ref={v} src={pose.clip} muted loop playsInline poster={pose.still} /> : pose.still ? <img src={pose.still} alt="" /> : <span className="avatar-wait">Preparing…</span>;
  const flip = mirror && (pose.clip || pose.still) ? ' is-mirrored' : ''; // as the final video does it
  if (frame === 'waist') return <span className={`avatar-fill${flip}`}>{media}</span>;
  const s = AVATAR_BOX.bust.w / BUST_CROP.size; // close-up: the square crop of the waist-up loop
  return <span className={`avatar-crop${flip}`}><span style={{ width: BUST_CROP.src.w * s, height: BUST_CROP.src.h * s, left: -BUST_CROP.x * s, top: -BUST_CROP.y * s }}>{media}</span></span>;
}

function useDrag(k: number, onMove: (dx: number, dy: number) => void, onEnd: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (e: RPE) => { e.stopPropagation(); (e.target as Element).setPointerCapture(e.pointerId); start.current = { x: e.clientX, y: e.clientY }; },
    onPointerMove: (e: RPE) => { if (!start.current) return; onMove((e.clientX - start.current.x) / k, (e.clientY - start.current.y) / k); },
    onPointerUp: () => { if (start.current) { start.current = null; onEnd(); } },
  };
}

function Overlay({ o, a, k, selected, onSelect, onChange }: { o: OverlayItem; a: AssetDoc; k: number; selected: boolean; onSelect: () => void; onChange: (p: Partial<OverlayItem>) => void }) {
  const [live, setLive] = useState(o);
  useEffect(() => setLive(o), [o]);
  const h = (live.w * a.h) / (a.w || 1);
  const clampXY = (x: number, y: number) => ({ x: Math.round(Math.max(-live.w / 2, Math.min(W - live.w / 2, x))), y: Math.round(Math.max(-h / 2, Math.min(H - h / 2, y))) });
  const move = useDrag(k, (dx, dy) => setLive({ ...o, ...clampXY(o.x + dx, o.y + dy) }), () => onChange({ x: live.x, y: live.y }));
  const size = useDrag(k, (dx) => setLive({ ...o, w: Math.round(Math.max(40, Math.min(1200, o.w + dx))) }), () => onChange({ w: live.w }));
  return (
    <div className={`layer-logo${selected ? ' is-sel' : ''}`} style={{ left: live.x, top: live.y, width: live.w, height: h, opacity: live.opacity }}
      onPointerDown={(e) => { onSelect(); move.onPointerDown(e); }} onPointerMove={move.onPointerMove} onPointerUp={move.onPointerUp}
      role="button" aria-label={`${a.label}: drag to move`} tabIndex={0}>
      <img src={a.url} alt="" draggable={false} />
      {selected && <span className="resize-handle" aria-label="Drag to resize" {...size} />}
    </div>
  );
}

function Subtitle({ st, text, k, selected, onSelect, onY, side }: { st: VideoStyle['subtitles']; text: string; k: number; selected: boolean; onSelect: () => void; onY: (y: number) => void; side: 'left' | 'right' | 'none' }) {
  const [y, setY] = useState(st.y);
  useEffect(() => setY(st.y), [st.y]);
  const snap = (v: number) => (Math.abs(v - SUB_PRESETS.bottom) < 40 ? SUB_PRESETS.bottom : Math.abs(v - SUB_PRESETS.top) < 40 ? SUB_PRESETS.top : Math.round(v));
  const drag = useDrag(k, (_dx, dy) => setY(snap(Math.max(40, Math.min(1040, st.y + dy)))), () => onY(y));
  const lines = text ? breakLines(text) ?? [text] : ['Subtitles appear here'];
  // two lines grow away from the nearer edge, exactly as in the finished video (assFile)
  const shift = lines.length > 1 ? Math.round(SUB_SIZE[st.size] * 0.62) * (y >= 540 ? -1 : 1) : 0;
  return (
    <div className={`layer-subs box-${st.box}${selected ? ' is-sel' : ''}`} style={{ top: y + shift, left: subtitleCentre(side, y, Math.max(...lines.map((l) => l.length)), SUB_SIZE[st.size]), ...subtitlePreview(SUB_SIZE[st.size]) }}
      onPointerDown={(e) => { onSelect(); drag.onPointerDown(e); }} onPointerMove={drag.onPointerMove} onPointerUp={drag.onPointerUp}
      role="button" aria-label="Subtitles: drag up or down" tabIndex={0}>
      <span>{lines.join('\n')}</span>
    </div>
  );
}

/** A designed slide page shrunk to fit its box (thumbnails); scale is measured, not guessed. */
export function MiniSlide({ url, title }: { url: string; title: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [k, setK] = useState(0.08);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setK(el.getBoundingClientRect().width / W));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return <span className="thumb-frame" ref={box}><iframe src={url} title={title} tabIndex={-1} loading="lazy" style={{ transform: `scale(${k})` }} /></span>;
}
