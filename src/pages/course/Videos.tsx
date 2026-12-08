import { Link } from 'react-router-dom';
import { Captions, Clapperboard, Clock, Image as ImageIcon, LayoutTemplate, Mic, Play, Stamp, User } from 'lucide-react';
import { Page } from '../../components/ui';
import { LockedStep, StepFooter, StepHead, useCourse, useCourseBase } from '../../components/guide/StepGuide';
import type { StepState, VideoDoc, VideoStep, VideoStyle } from '../../../shared/course.ts';
import { journey } from '../../../shared/journey.ts';
import { liveVideoKeys, videoHasWork } from '../../../shared/outline.ts';
import { currentStyle, recommendedStyle } from '../../../shared/video.ts';
import { useApp } from '../../store/app';
import { fmtTime } from '../../domain/pipeline';
import { useScope } from './common';
import { MiniSlide } from './video/Stage';

const STEP_LABEL: Record<VideoStep, string> = { storyboard: 'Plan', check: 'Your check of the plan', slides: 'Slides', voice: 'Voice & subtitles', assemble: 'Video', approve: 'Your approval' };
const STEP_ORDER: VideoStep[] = ['storyboard', 'check', 'slides', 'voice', 'assemble', 'approve'];
const stateWord = (s: StepState) => ({ NOT_STARTED: 'To do', RUNNING: 'Working', WAITING: 'Waiting for you', DONE: 'Done', FAILED: 'Failed' })[s];
const presenterName = (p: VideoStyle['presenter']) => (p === 'arman' ? 'Prof. Arman' : p === 'hermawan' ? 'Hermawan Kartajaya' : 'No presenter');

/** One line describing a video style, as chips. */
function StyleChips({ st }: { st: VideoStyle }) {
  return (
    <>
      <span>{st.mode === 'html' ? <LayoutTemplate aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}{st.mode === 'html' ? 'Slides built from text' : 'AI-drawn pictures'}</span>
      <span><User aria-hidden="true" />{presenterName(st.presenter)}</span>
      <span><Mic aria-hidden="true" />{st.voice.label}</span>
      <span><Captions aria-hidden="true" />{st.subtitles.burnIn ? 'Indonesian subtitles in the picture' : 'Subtitles as a file only'}</span>
      <span><Stamp aria-hidden="true" />{st.overlays.length ? `${st.overlays.length} logo${st.overlays.length > 1 ? 's' : ''}` : 'No logos'}</span>
    </>
  );
}

export function VideoList() {
  useScope('video', 'Step 6 · Videos');
  const doc = useCourse(); const base = useCourseBase();
  if (!doc) return null;
  if (journey(doc).video.state === 'locked') return <Page><StepHead stepId="video" /><LockedStep stepId="video" /></Page>;
  // an empty record of a video the outline no longer plans is not shown (QA 2026-12-07); one with work stays visible
  const live = doc.outline ? liveVideoKeys(doc.outline.weeks) : null;
  const videos = doc.videos.filter((v) => !live || live.has(v.itemKey) || videoHasWork(v));
  const weeks = [...new Set(videos.map((v) => v.week))];
  const vw = doc.profile.videoWeeks?.length ? doc.profile.videoWeeks : null;
  const act = useApp.getState().act;
  const course = currentStyle(doc.videoStyle ?? recommendedStyle());
  return (
    <Page wide>
      <StepHead stepId="video" mark="videos" />
      <div className="profile-bar card">
        <StyleChips st={course} />
        <span><Clock aria-hidden="true" />{doc.profile.minMinutes}–{doc.profile.maxMinutes} min each</span>
        <span className="muted">{doc.videoStyle?.setupDone ? 'Change these under “Look” in any video.' : 'Open a video to set these up (recommendations are ready).'}</span>
      </div>
      <div className="scope-bar card">
        <div className="grow"><strong>Which videos do you need now?</strong><span className="muted"> Step 6 is done when these are approved. You can add the other weeks later.</span></div>
        <div className="seg" role="radiogroup" aria-label="Videos needed">
          <button role="radio" aria-checked={!vw} className="seg-btn" data-on={!vw || undefined} onClick={() => act(doc.id, 'PATCH', '/profile', { videoWeeks: [] })}>All {weeks.length} weeks</button>
          <button role="radio" aria-checked={!!vw && vw.length === 1 && vw[0] === weeks[0]} className="seg-btn" data-on={(!!vw && vw.length === 1 && vw[0] === weeks[0]) || undefined} onClick={() => act(doc.id, 'PATCH', '/profile', { videoWeeks: [weeks[0]] })}>Week {weeks[0]} only (sample)</button>
        </div>
      </div>
      <div className="video-weeks">
        {weeks.map((w) => (
          <section key={w} className="video-week" data-later={(vw && !vw.includes(w)) || undefined}>
            <div className="video-week-head"><h2>Week {w}</h2>{w === weeks[0] && <span className="chip" data-tone="accent">Start here</span>}{vw && !vw.includes(w) && <span className="chip">Later</span>}</div>
            <div className="video-row">
              {videos.filter((v) => v.week === w).map((v) => <VideoCard key={v.id} v={v} base={base} st={v.style ?? course} />)}
            </div>
          </section>
        ))}
      </div>
      <StepFooter stepId="video" />
    </Page>
  );
}

function VideoCard({ v, base, st }: { v: VideoDoc; base: string; st: VideoStyle }) {
  const done = STEP_ORDER.filter((s) => v.steps[s] === 'DONE').length;
  const waiting = STEP_ORDER.find((s) => v.steps[s] === 'WAITING');
  const first = v.slides[0];
  const outdated = !!v.videoUrl && v.steps.assemble !== 'DONE';
  return (
    <Link to={`${base}/videos/${v.id}`} className="video-card card card--interactive">
      <div className="video-thumb">
        {st.mode === 'html' && first?.htmlUrl ? <MiniSlide url={first.htmlUrl} title="" />
          : first?.imageUrl ? <img src={first.imageUrl} alt="" /> : <span className="thumb-ph"><Clapperboard aria-hidden="true" /></span>}
        <span className="video-code">Video {v.id.slice(1)}</span>
        {v.durationSec && <span className="video-dur tabular"><Clock aria-hidden="true" />{fmtTime(v.durationSec)}</span>}
        {v.videoUrl && <span className="video-play" aria-hidden="true"><Play /></span>}
      </div>
      <div className="video-body">
        <strong className="video-title clamp-2">{v.title}</strong>
        <div className="video-steps" aria-label={`${done} of 6 steps done`}>{STEP_ORDER.map((s) => <span key={s} className="vstep" data-state={v.steps[s] === 'WAITING' ? 'HITL_REVIEW' : v.steps[s]} title={`${STEP_LABEL[s]}: ${stateWord(v.steps[s])}`} />)}</div>
        <div className="row-wrap" style={{ gap: 6 }}>
          {outdated ? <span className="chip" data-tone="warning">Changed: make it again</span> : waiting ? <span className="chip" data-tone="accent">{STEP_LABEL[waiting]}: waiting for you</span> : !v.slides.length ? <span className="chip">Set up and plan</span> : <span className="muted" style={{ fontSize: 12 }}>{done} of 6 steps done</span>}
          {v.style && <span className="chip">Own settings</span>}
        </div>
      </div>
    </Link>
  );
}
