/**
 * Video editor (step 6): a Canva/PowerPoint-style canvas with a Hyperframes-style timeline.
 * Left: slides. Centre: the canvas exactly as the video will look, plus the timeline.
 * Right: Slide · Presenter · Look · Assistant.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookMarked, Captions, Check, CircleAlert, CircleDollarSign, Clapperboard, Eye, EyeOff, Film, Image as ImageIcon, LayoutTemplate, Loader2, Palette, Plus, Sparkles, User, Volume2, VolumeX, Wand2 } from 'lucide-react';
import type { CourseDoc, OverlayItem, Slide, VideoDoc, VideoStyle } from '../../../../shared/course.ts';
import { LEAD, currentStyle, lipSyncOn, lipSyncWaitMin, lipSyncWarning, presenterNote, recommendedStyle, videoUnits } from '../../../../shared/video.ts';
import { buildCues, firstCueText } from '../../../../shared/subtitles.ts';
import { Empty, Modal } from '../../../components/ui';
import { Assistant } from '../../../components/copilot/Copilot';
import { useCourse, useCourseBase } from '../../../components/guide/StepGuide';
import { isBusy, runningJobs, useApp } from '../../../store/app';
import { useLibrary, type Library } from '../../../store/library';
import { fmtTime } from '../../../domain/pipeline';
import { CheckList, ErrorNote } from '../common';
import { LookPanel, PresenterPanel, SlidePanel } from './Inspector';
import { CaseSimModal, FrameworkRegister } from './Design';
import { MiniSlide, Stage, type Sel } from './Stage';
import { StartVideo } from './Start';
import { PlanCheckBar } from './Review';
import { CostTable, costRows, usePrices } from './cost';
import '../../../styles/video-r4.css';
import { JobProgress } from '../../../components/progress/JobProgress';
import { Timeline, timeline } from './Timeline';

type Tab = 'slide' | 'presenter' | 'look' | 'ask';

export function VideoEditor() {
  const { videoId = '' } = useParams();
  const doc = useCourse(); const base = useCourseBase();
  const { act, setScope } = useApp();
  const { lib, load: loadLib } = useLibrary();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>('slide');
  const [sel, setSel] = useState<Sel>({ kind: 'slide' });
  const [safe, setSafe] = useState(false);
  const [watch, setWatch] = useState(false);
  const [makeOpen, setMakeOpen] = useState(false);
  const [freeVoice, setFreeVoice] = useState(true);
  const [regOpen, setRegOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  useEffect(() => { loadLib(); }, [loadLib]);
  // Poll the library while presenter clips are still being prepared.
  useEffect(() => {
    if (!lib?.presenters.some((p) => p.poses.some((x) => x.state === 'working'))) return;
    const t = window.setInterval(loadLib, 4000); return () => window.clearInterval(t);
  }, [lib, loadLib]);

  const v = doc?.videos.find((x) => x.id === videoId);
  const style: VideoStyle = currentStyle(v?.style ?? doc?.videoStyle ?? recommendedStyle());
  const n = Math.max(1, Math.min(v?.slides.length ?? 1, Number(params.get('slide') ?? 1)));
  const slide = v?.slides.find((s) => s.n === n);
  const segs = useMemo(() => timeline(v?.slides ?? []), [v?.slides]);
  const play = usePreview(segs, style, n, (m) => setParams({ slide: String(m) }, { replace: true }), freeVoice);
  const pick = useCallback((m: number) => { play.stop(); setParams({ slide: String(m) }, { replace: true }); setSel({ kind: 'slide' }); setWatch(false); }, [play, setParams]);

  // Tell the assistant what is selected.
  useEffect(() => {
    if (!v) return;
    if (sel.kind === 'video') setScope(`video/${v.id}`, `Video ${v.id.slice(1)} · whole video`);
    else if (slide) setScope(`video/${v.id}/slide/${slide.n}`, `Video ${v.id.slice(1)} › slide ${slide.n}: ${slide.title}`);
  }, [v?.id, slide?.n, slide?.title, sel.kind, setScope]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!doc) return null;
  if (!v) return <main id="main" className="page"><Empty icon={<Clapperboard />} title="This video is not in the outline" body="It may have been removed in step 3." action={<Link to={`${base}/videos`} className="btn">All videos</Link>} /></main>;
  const busy = isBusy(doc, `video-${v.id}`);
  const job = runningJobs(doc).find((j) => j.kind === `video-${v.id}`);
  const others = runningJobs(doc).filter((j) => j.kind !== `video-${v.id}`);
  const assets = [...(lib?.assets ?? []), ...(doc.assets ?? [])];
  const patchStyle = (patch: Partial<VideoStyle>) => act(doc.id, 'PATCH', '/video-style', { style: patch, videoId: v.style ? v.id : undefined });
  const onOverlay = (id: string, p: Partial<OverlayItem>) => patchStyle({ overlays: style.overlays.map((o) => (o.id === id ? { ...o, ...p } : o)) });
  const onSelect = (s: Sel) => { setSel(s); setWatch(false); if (s.kind === 'avatar') setTab('presenter'); else if (s.kind === 'logo' || s.kind === 'subs') setTab('look'); else if (s.kind === 'slide') setTab((t) => (t === 'ask' ? t : 'slide')); };
  const askVideo = (q: string) => { setScope(`video/${v.id}`, `Video ${v.id.slice(1)} · whole video`); setSel({ kind: 'video' }); setTab('ask'); act(doc.id, 'POST', '/assistant', { scope: `video/${v.id}`, scopeLabel: `Video ${v.id.slice(1)} · whole video`, text: q }); };
  const ask = (q: string) => { if (slide) setScope(`video/${v.id}/slide/${slide.n}`, `Video ${v.id.slice(1)} › slide ${slide.n}: ${slide.title}`); setTab('ask'); act(doc.id, 'POST', '/assistant', { scope: `video/${v.id}/slide/${n}`, scopeLabel: `Video ${v.id.slice(1)} › slide ${n}: ${slide?.title ?? ''}`, text: q }); };
  const total = segs.reduce((s, x) => s + x.dur, 0);
  const stale = !!v.videoUrl && v.steps.assemble !== 'DONE';
  const flagged = flaggedScenes(v);
  const unrecorded = v.slides.some((s) => !s.audioUrl || s.voiceId !== style.voice.id);

  return (
    <main id="main" className="ved">
      {/* ---------- top bar ---------- */}
      <header className="ved-top">
        <Link to={`${base}/videos`} className="btn btn--ghost btn--sm"><ArrowLeft />All videos</Link>
        <div className="ved-title">
          <div className="row-wrap" style={{ gap: 6 }}><span className="chip" data-tone="navy">Video {v.id.slice(1)}</span><span className="chip">Week {v.week}</span>{v.slides.length > 0 && <span className="chip tabular">~{fmtTime(total)}</span>}
            {v.slides.length > 0 && <span className="chip">{style.mode === 'html' ? <><LayoutTemplate />Text slides</> : <><ImageIcon />AI-drawn pictures</>}</span>}</div>
          <h1 title={v.title}>{v.title}</h1>
        </div>
        <Steps v={v} />
        <div className="ved-actions">
          {job && <span className="ved-job"><span className="row" style={{ gap: 6 }}><Loader2 className="spin" />{job.steps.find((x) => x.state === 'running')?.label ?? job.label}</span><JobProgress job={job} compact /></span>}
          {others.length > 0 && <span className="chip" title={others.map((o) => o.label).join(' · ')}><Loader2 className="spin" />{others.length} other task{others.length > 1 ? 's' : ''} running</span>}
          {v.videoUrl && <button className={`btn${watch ? ' btn--primary' : ''}`} onClick={() => { play.stop(); setWatch(!watch); }}><Film />{watch ? 'Back to editing' : 'Watch the video'}</button>}
          <Primary doc={doc} v={v} busy={busy} onMake={() => setMakeOpen(true)} />
        </div>
      </header>
      <ErrorNote text={v.error} />

      {!v.slides.length ? (
        <div className="ved-startwrap"><StartVideo doc={doc} v={v} lib={lib} /></div>
      ) : (
        <>
        {v.steps.check === 'WAITING' && <PlanCheckBar doc={doc} v={v} style={style} lib={lib} onOpen={pick} />}
        <div className="ved-main">
          {/* ---------- slides ---------- */}
          <nav className="ved-strip" aria-label="Slides">
            <ol>
              {v.slides.map((s) => (
                <li key={s.n}>
                  {s.block === 'case' && v.slides[s.n - 2]?.block !== 'case' && <div className="case-flag"><Clapperboard aria-hidden="true" />Worked example</div>}
                  <button className={`thumb${s.block === 'case' ? ' thumb--case' : ''}`} aria-current={s.n === n ? 'true' : undefined} onClick={() => pick(s.n)} title={flagged.get(s.n)}>
                    <span className="thumb-n tabular">{s.n}</span>
                    {flagged.has(s.n) && <span className="thumb-flag" aria-label={flagged.get(s.n)}><CircleAlert /></span>}
                    <Thumb s={s} style={style} lib={lib} />
                    <span className="thumb-t clamp-1">{s.title}</span>
                  </button>
                </li>
              ))}
            </ol>
            <button className="btn btn--sm btn--ghost btn--block" onClick={async () => { await act(doc.id, 'POST', `/videos/${v.id}/slides`, { after: n }); pick(n + 1); }}><Plus />Add a slide</button>
            <button className="btn btn--sm btn--block" disabled={busy} title={busy ? 'Wait until the current task has finished' : undefined} onClick={() => setCaseOpen(true)}><Clapperboard />Add a worked example</button>
            <button className="btn btn--sm btn--ghost btn--block" onClick={() => setRegOpen(true)}><BookMarked />Models from books</button>
          </nav>

          {/* ---------- canvas + timeline ---------- */}
          <section className="ved-center">
            <div className="stage-ctx">
              <Ctx sel={sel} v={v} slide={slide} style={style} doc={doc} />
              <span className="spacer" />
              {unrecorded && <button className="btn btn--sm btn--ghost" onClick={() => { play.stop(); setFreeVoice(!freeVoice); }} aria-pressed={freeVoice} title="Before the real voice is recorded, the preview can read the narration with this computer’s own voice. Free.">{freeVoice ? <Volume2 /> : <VolumeX />}{freeVoice ? 'Preview voice: computer (free)' : 'Preview without voice'}</button>}
              <button className="btn btn--sm btn--ghost" onClick={() => setSafe(!safe)} aria-pressed={safe}>{safe ? <EyeOff /> : <Eye />}{safe ? 'Hide text area' : 'Show text area'}</button>
            </div>
            <Stage slide={slide} style={style} lib={lib} assets={assets} sel={sel} onSelect={onSelect} onOverlay={onOverlay}
              onSubsY={(y) => act(doc.id, 'PATCH', '/video-style', { style: { subtitles: { y } }, videoId: v.style ? v.id : undefined })}
              t={play.playing ? play.local : null} live={play.playing ? play.live : undefined} playing={play.playing} cue={play.cue || (slide ? firstCueText(slide) : '')} safe={safe}
              final={watch && v.videoUrl ? { url: v.videoUrl, vtt: v.vttUrl } : undefined} />
            {stale && !watch && <p className="stale-note">You changed something after the video was made. Press “Make the video” to update it; only what changed is redone.</p>}
            <Timeline segs={segs} style={style} current={n} t={play.t} playing={play.playing} onPlay={play.toggle} onSeek={play.seek} onSelect={pick} />
          </section>

          {/* ---------- inspector ---------- */}
          <aside className="ved-insp" aria-label="Settings">
            <div className="insp-tabs" role="tablist">
              {([['slide', 'Slide', <Clapperboard key="i" />], ['presenter', 'Presenter', <User key="i" />], ['look', 'Look', <Palette key="i" />], ['ask', 'Assistant', <Sparkles key="i" />]] as const).map(([id, label, icon]) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{icon}<span>{label}</span></button>
              ))}
            </div>
            <div className="insp-scroll">
              {tab === 'slide' && slide && <SlidePanel doc={doc} v={v} s={slide} style={style} onAsk={ask} onMoved={(m) => pick(m)} onRegister={() => setRegOpen(true)} flag={flagged.get(slide.n)} />}
              {tab === 'presenter' && slide && <PresenterPanel doc={doc} v={v} s={slide} style={style} lib={lib} onLook={() => setTab('look')} />}
              {tab === 'look' && <LookPanel doc={doc} v={v} style={style} lib={lib} onAskVideo={askVideo} />}
              {tab === 'ask' && <Assistant doc={doc} embedded />}
            </div>
          </aside>
        </div>
        </>
      )}

      <MakeModal open={makeOpen} onClose={() => setMakeOpen(false)} doc={doc} v={v} style={style} onGo={() => { setMakeOpen(false); setWatch(false); act(doc.id, 'POST', `/videos/${v.id}/make`); }} />
      <FrameworkRegister open={regOpen} onClose={() => setRegOpen(false)} doc={doc} />
      <CaseSimModal open={caseOpen} onClose={() => setCaseOpen(false)} doc={doc} v={v} style={style} />
    </main>
  );
}

/* ------------------------------ pieces ------------------------------ */

function Steps({ v }: { v: VideoDoc }) {
  const st = v.steps;
  const items: [string, string][] = [
    ['Set up', v.slides.length || st.storyboard !== 'NOT_STARTED' ? 'DONE' : 'WAITING'],
    ['Plan', st.storyboard], ['Your check', st.check],
    ['Video made', st.assemble === 'DONE' ? 'DONE' : st.slides === 'RUNNING' || st.voice === 'RUNNING' || st.assemble === 'RUNNING' ? 'RUNNING' : st.assemble === 'FAILED' || st.slides === 'FAILED' || st.voice === 'FAILED' ? 'FAILED' : 'NOT_STARTED'],
    ['Your approval', st.approve],
  ];
  return (
    <ol className="ved-steps r4" aria-label="Progress">
      {items.map(([l, s], i) => <li key={l} data-state={s} data-n={i + 1} title={`${l}: ${s === 'DONE' ? 'done' : s === 'WAITING' ? 'waiting for you' : s === 'RUNNING' ? 'in progress' : s === 'FAILED' ? 'did not finish' : 'not started'}`}><span className="vs-dot">{s === 'DONE' ? <Check aria-hidden="true" /> : s === 'RUNNING' ? <Loader2 className="spin" aria-hidden="true" /> : null}</span><span className="vs-l">{l}</span></li>)}
    </ol>
  );
}

function Primary({ doc, v, busy, onMake }: { doc: CourseDoc; v: VideoDoc; busy: boolean; onMake: () => void }) {
  const act = useApp((s) => s.act);
  if (!v.slides.length) return null;
  if (v.steps.check === 'WAITING') return null; // approving happens in the plan check bar under the header
  if (v.steps.approve === 'WAITING' && v.steps.assemble === 'DONE') return <><button className="btn" disabled={busy} onClick={onMake}><Wand2 />Make again</button><button className="btn btn--accent" onClick={() => act(doc.id, 'POST', `/videos/${v.id}/approve/approve`, undefined, 'Video approved')}><Check />Approve the video</button></>;
  if (v.steps.approve === 'DONE') return <span className="chip chip--lg" data-tone="success"><Check />Approved</span>;
  return <button className="btn btn--accent" disabled={busy || v.steps.check !== 'DONE'} title={busy ? 'Wait until the current task has finished' : v.steps.check !== 'DONE' ? 'Approve the plan first' : undefined} onClick={onMake}><Clapperboard />Make the video</button>;
}

/** Context bar above the canvas: what is selected and the quickest actions for it. */
function Ctx({ sel, v, slide, style, doc }: { sel: Sel; v: VideoDoc; slide?: Slide; style: VideoStyle; doc: CourseDoc }) {
  const act = useApp((s) => s.act);
  if (sel.kind === 'avatar' && slide?.avatar) {
    const a = slide.avatar;
    const set = (p: Partial<typeof a>) => act(doc.id, 'PATCH', `/videos/${v.id}/slide/${slide.n}`, { avatar: { ...a, ...p } });
    return (
      <div className="ctx-group"><b>Presenter</b>
        <div className="ctx-seg">{(['left', 'right', 'none'] as const).map((s) => <button key={s} data-on={a.side === s || undefined} onClick={() => set({ side: s })}>{s === 'none' ? 'Hide' : s === 'left' ? 'Left' : 'Right'}</button>)}</div>
        <div className="ctx-seg">{(['waist', 'bust'] as const).map((f) => <button key={f} data-on={a.frame === f || undefined} onClick={() => set({ frame: f })}>{f === 'waist' ? 'Waist-up' : 'Close-up'}</button>)}</div>
      </div>
    );
  }
  if (sel.kind === 'subs') return <div className="ctx-group"><Captions aria-hidden="true" /><b>Subtitles</b><span className="muted">Drag up or down. Size and background are in Look.</span></div>;
  if (sel.kind === 'logo') return <div className="ctx-group"><ImageIcon aria-hidden="true" /><b>Logo</b><span className="muted">Drag to move; drag the corner to resize.</span></div>;
  if (sel.kind === 'video') return <div className="ctx-group"><Film aria-hidden="true" /><b>Whole video</b><span className="muted">The assistant now looks at all slides.</span></div>;
  return <div className="ctx-group"><b>Slide {slide?.n}</b><span className="muted clamp-1">{style.presenter !== 'none' ? 'Click the presenter, a logo or the subtitles to change them.' : 'Click a logo or the subtitles to change them.'}</span></div>;
}

function Thumb({ s, style, lib }: { s: Slide; style: VideoStyle; lib: Library | null }) {
  const side = style.presenter === 'none' ? 'none' : s.avatar?.side ?? 'none';
  const still = lib?.presenters.find((p) => p.id === style.presenter)?.poses.find((p) => p.id === s.avatar?.pose)?.still;
  return (
    <span className="thumb-img">
      {style.mode === 'image' && s.block !== 'case' && s.imageUrl ? <img src={s.imageUrl} alt="" />
        : (style.mode === 'html' || s.block === 'case') && s.htmlUrl ? <MiniSlide url={s.htmlUrl} title={`Slide ${s.n}`} />
          : <span className="thumb-draft"><b className="clamp-2">{s.title}</b>{s.bullets.slice(0, 2).map((b) => <i key={b} />)}</span>}
      {side !== 'none' && still && <img className={`thumb-av ${side}`} src={still} alt="" />}
    </span>
  );
}

/* ------------------------------ preview playback ------------------------------ */

/** Plays the slides in the editor: recorded voice when it matches the chosen voice, else a silent timer. */
/** Current time inside the playing slide, read every animation frame by the canvas (no React re-render). */
const live = { local: 0 };

function usePreview(segs: ReturnType<typeof timeline>, style: VideoStyle, n: number, onSlide: (n: number) => void, freeVoice = false) {
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const raf = useRef(0); const t0 = useRef(0); const at = useRef(0); const cur = useRef(-1); const lastUi = useRef(0);
  const total = segs.reduce((s, x) => s + x.dur, 0);
  useEffect(() => { if (!playing) { const sg = segs.find((x) => x.s.n === n); if (sg) setT(sg.start); } }, [n, playing, segs]);

  const stop = useCallback(() => { setPlaying(false); cancelAnimationFrame(raf.current); audio.current?.pause(); audio.current = null; cur.current = -1; window.speechSynthesis?.cancel(); }, []);
  useEffect(() => stop, [stop]);
  const startAt = useCallback((time: number) => {
    cancelAnimationFrame(raf.current); audio.current?.pause(); audio.current = null; cur.current = -1;
    at.current = time; t0.current = performance.now(); setPlaying(true);
    const tick = () => {
      const now = at.current + (performance.now() - t0.current) / 1000;
      if (now >= total) { stop(); setT(0); return; }
      const i = segs.findIndex((x) => now >= x.start && now < x.start + x.dur);
      if (i !== cur.current) {
        cur.current = i; const sg = segs[i]; onSlide(sg.s.n);
        audio.current?.pause(); audio.current = null; window.speechSynthesis?.cancel();
        if (sg.s.audioUrl && sg.s.voiceId === style.voice.id) {
          // the voice starts LEAD seconds after the slide appears, as in the rendered video
          const into = now - sg.start - LEAD; const a = new Audio(sg.s.audioUrl); audio.current = a;
          if (into >= 0) { a.currentTime = into; a.play().catch(() => undefined); }
          else window.setTimeout(() => { if (audio.current === a) a.play().catch(() => undefined); }, -into * 1000);
        } else if (freeVoice && window.speechSynthesis && now - sg.start < 1) {
          // free preview: the browser's own English voice at the planning pace (115 words a minute is about 0.9x)
          const u = new SpeechSynthesisUtterance(sg.s.narration); u.lang = 'en-US'; u.rate = 0.92;
          window.speechSynthesis.speak(u);
        }
      }
      // the slide animates every frame on its own (live.local); React only updates ~10 times a second
      live.local = now - segs[i].start;
      if (now - lastUi.current > 0.1 || i !== cur.current) { lastUi.current = now; setT(now); }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [segs, total, style.voice.id, onSlide, stop, freeVoice]);

  const sg = segs.find((x) => t >= x.start && t < x.start + x.dur) ?? segs[0];
  const local = sg ? t - sg.start : 0;
  const text = sg?.s.subtitle ?? '';
  const parts = text.match(/[^.!?]+[.!?]*/g) ?? (text ? [text] : []);
  const speak = sg ? (sg.s.audioSec || sg.dur - LEAD) : 1;
  // timed slides show the same cues as the rendered video; older ones keep the even-pace estimate
  const timed = sg && sg.s.lines?.length && sg.s.times?.length === sg.s.lines.length ? buildCues(sg.s.lines, sg.s.times, LEAD, { end: sg.dur, silences: sg.s.sound?.silences }) : null;
  let cue = '';
  if (playing && timed) cue = timed.find((c) => local >= c.a && local < c.b)?.text ?? '';
  else if (playing && parts.length) { const len = parts.reduce((s, p) => s + p.length, 0); let acc = 0; for (const p of parts) { acc += p.length; if (local - LEAD <= (acc / len) * speak) { cue = p.trim(); break; } } }
  return {
    playing, t, local, cue, live,
    toggle: () => (playing ? stop() : startAt(t >= total - 0.1 ? 0 : t)),
    seek: (time: number) => { if (playing) startAt(time); else { setT(time); const s = segs.find((x) => time >= x.start && time < x.start + x.dur); if (s) onSlide(s.s.n); } },
    stop,
  };
}

/* ------------------------------ make dialog ------------------------------ */

function MakeModal({ open, onClose, doc, v, style, onGo }: { open: boolean; onClose: () => void; doc: CourseDoc; v: VideoDoc; style: VideoStyle; onGo: () => void }) {
  const prices = usePrices(doc.id); const { lib } = useLibrary();
  const u = videoUnits(v, style, lib?.lipSync?.engine);
  const rows = costRows({ prices, planned: true, textCalls: 0, caseLook: 'none', voiceClips: u.voiceClips, voiceChars: u.voiceChars, voiceLabel: style.voice.label, pictures: u.pictures, subtitles: u.subtitleCalls > 0, mode: style.mode, presenter: style.presenter, lipSyncClips: u.lipSyncClips, lipSyncSec: u.lipSyncSec, lipSyncTest: lib?.lipSync?.test });
  const lipMin = lib?.lipSync?.test ? 0 : lipSyncWaitMin(u.lipSyncClips);
  const mins = Math.max(2, Math.round(v.slides.length * (style.mode === 'html' ? 0.35 : 0.2) + (u.pictures ? 2 : 0) + (u.voiceClips ? 1 : 0) + 1.5) + lipMin);
  const paidLips = lipSyncWarning(u.lipSyncClips, u.lipSyncSec, { test: lib?.lipSync?.test });
  return (
    <Modal open={open} onClose={onClose} title="Make the video" width={640}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--accent" onClick={onGo}><Clapperboard />Make the video</button></>}>
      <div className="stack" style={{ gap: 12 }}>
        <p className="secondary">Only what changed is made again; recorded voice clips and pictures are reused. Up to about {mins} minutes{lipMin ? ', most of it waiting for the lip-sync clips' : ''}; you can keep editing other videos meanwhile.</p>
        {paidLips && <p className="callout" data-tone="warning" role="alert" style={{ margin: 0 }}><CircleDollarSign aria-hidden="true" /><span>{paidLips}</span></p>}
        <CostTable rows={rows} split={false} />
        {v.checks?.some((c) => c.level !== 'ok') && <><div className="eyebrow">Plan checks</div><CheckList checks={v.checks} /></>}
        {style.presenter !== 'none' && <p className="muted" style={{ fontSize: 12 }}>{presenterNote(lipSyncOn(style, lib?.lipSync?.engine ?? 'none'))}</p>}
      </div>
    </Modal>
  );
}

/** Scenes with a warning from the plan checks (numbers not found, empty charts), with the reason. */
function flaggedScenes(v: VideoDoc) {
  const out = new Map<number, string>();
  for (const c of v.checks ?? []) {
    if (c.level === 'ok' || !['numbers', 'zeros', 'frameworks'].includes(c.id)) continue;
    const m = c.detail.match(/scenes? ([\d, ]+)/i)?.[1] ?? '';
    for (const x of m.split(',').map((y) => Number(y.trim())).filter(Boolean)) out.set(x, c.id === 'numbers' ? 'Some numbers are not in your files' : c.id === 'zeros' ? 'This scene shows no numbers yet' : 'Uses a model you have not checked');
  }
  return out;
}
