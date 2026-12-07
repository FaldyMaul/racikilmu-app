/**
 * The plan check, on the canvas page itself (round 4 replaces the separate Plan page):
 * a bar above the canvas with the planner's review, the checks, the recommendations for the whole video,
 * what approving will start (and cost), and "Approve the plan".
 */
import { useState } from 'react';
import { BookOpen, Check, ChevronDown, ChevronUp, CircleAlert, Clapperboard, Mic, Palette, Sparkles, Wand2, Zap } from 'lucide-react';
import type { CourseDoc, VideoDoc, VideoStyle } from '../../../../shared/course.ts';
import { videoUnits } from '../../../../shared/video.ts';
import { CASE_LOOKS, MOTIONS, PALETTES, SYSTEMS } from '../../../../shared/themes.ts';
import { isBusy, useApp } from '../../../store/app';
import type { Library } from '../../../store/library';
import { CheckList } from '../common';
import { CostTable, costRows, usePrices } from './cost';
import { LAYOUT_NAME } from './words';

const themeName = (t?: VideoStyle['theme']) => (t ? `${SYSTEMS.find((x) => x.id === t.system)?.label} style · ${PALETTES.find((x) => x.id === t.palette)?.label} · ${MOTIONS.find((x) => x.id === t.motion)?.label.toLowerCase()} movement` : '');

export function PlanCheckBar({ doc, v, style, lib, onOpen }: { doc: CourseDoc; v: VideoDoc; style: VideoStyle; lib: Library | null; onOpen: (n: number) => void }) {
  const act = useApp((s) => s.act);
  const [open, setOpen] = useState(true);
  const [costOpen, setCostOpen] = useState(false);
  const prices = usePrices(doc.id);
  const busy = isBusy(doc, `video-${v.id}`);
  const plan = v.plan;
  const issues = (v.checks ?? []).filter((c) => c.level !== 'ok');
  const fixes = issues.filter((c) => c.level === 'fix');
  const presenter = lib?.presenters.find((p) => p.id === style.presenter);
  const hasCase = v.slides.some((s) => s.block === 'case');
  const better = v.slides.filter((s) => s.suggest && s.block !== 'case');
  const autoMake = !!v.setup?.autoMake;
  const u = videoUnits(v, style, lib?.lipSync?.engine);
  const rows = costRows({ prices, planned: true, textCalls: 0, caseLook: 'none', voiceClips: u.voiceClips, voiceChars: u.voiceChars, voiceLabel: style.voice.label, pictures: u.pictures, subtitles: u.subtitleCalls > 0, mode: style.mode, presenter: style.presenter, lipSyncClips: u.lipSyncClips, lipSyncSec: u.lipSyncSec, lipSyncTest: lib?.lipSync?.test });
  const paid = [u.voiceClips ? `${u.voiceClips} voice clips` : '', u.pictures ? `${u.pictures} AI pictures` : '', u.lipSyncClips && !lib?.lipSync?.test ? `${u.lipSyncClips} lip-sync clips` : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const patchStyle = (p: Partial<VideoStyle>, done: string) => act(doc.id, 'PATCH', '/video-style', { style: p, videoId: v.style ? v.id : undefined }, done);
  const approve = () => act(doc.id, 'POST', `/videos/${v.id}/approve/check`, undefined, autoMake ? 'Plan approved. Making the video now.' : 'Plan approved. You can make the video now.');

  const recs: { key: string; icon: React.ReactNode; text: React.ReactNode; action?: React.ReactNode }[] = [];
  if (style.mode === 'html' && plan?.theme && JSON.stringify(plan.theme) !== JSON.stringify(style.theme)) {
    recs.push({ key: 'look', icon: <Palette />, text: <>Slide style: <b>{themeName(plan.theme)}</b>. {plan.themeWhy}</>, action: <button className="btn btn--sm" onClick={() => patchStyle({ theme: plan.theme }, 'Style applied')}>Use this style</button> });
  }
  if (!hasCase && plan?.caseAfter) {
    const look = v.setup?.caseLook && v.setup.caseLook !== 'none' ? v.setup.caseLook : 'scene';
    recs.push({ key: 'case', icon: <Clapperboard />, text: <>A worked example after scene {plan.caseAfter}: {plan.caseWhy}</>, action: <button className="btn btn--sm" disabled={busy} onClick={() => act(doc.id, 'POST', `/videos/${v.id}/casesim`, { after: plan.caseAfter, focus: plan.caseFocus, look })}><Wand2 />Add it ({CASE_LOOKS.find((x) => x.id === look)?.label.toLowerCase()})</button> });
  }
  // a worked example that had to be a practice situation: say which real published case would make it stronger
  const practice = v.slides.find((s) => s.block === 'case' && s.caseSource?.kind === 'scenario');
  if (practice) {
    const sug = v.cases?.suggestions ?? [];
    recs.push({ key: 'real', icon: <BookOpen />, text: <>The worked example (scene {practice.n}) is a practice situation: your files have no real case for it.{sug.length ? <> Ideas from the AI’s general knowledge (check them first); add an article about one of them to your references, then remake it: {sug.map((x, i) => <span key={x.name}>{i ? '; ' : ' '}<b>{x.name}</b> ({x.where})</span>)}.</> : ' Add an article or book chapter with a real case, then remake it.'}</> });
  }
  if (presenter && style.voice.id !== presenter.voiceId) {
    recs.push({ key: 'voice', icon: <Mic />, text: <>{presenter.name} appears on screen, but the voice is “{style.voice.label}”.</>, action: <button className="btn btn--sm" onClick={() => patchStyle({ voice: { kind: 'preset', id: presenter.voiceId, label: `${presenter.name} voice` } }, 'Voice changed')}>Use {presenter.name}’s voice</button> });
  }
  if (better.length) {
    recs.push({ key: 'better', icon: <Sparkles />, text: <>A clearer look is suggested for scene{better.length > 1 ? 's' : ''} {better.map((s) => s.n).join(', ')}.</>, action: <span className="row-wrap" style={{ gap: 4 }}>{better.slice(0, 4).map((s) => <button key={s.n} className="chip chip--link" onClick={() => onOpen(s.n)}>{s.n}: {LAYOUT_NAME[s.suggest!.layout]}</button>)}</span> });
  }

  return (
    <section className="pcheck" data-open={open || undefined} aria-label="Check the plan">
      <div className="pcheck-top">
        <span className="pcheck-badge"><CircleAlert aria-hidden="true" />Check the plan</span>
        <p className="grow pcheck-lead">Click through the {v.slides.length} scenes on the left, play them, and edit anything. {fixes.length ? <b className="pcheck-fix">{fixes.length} thing{fixes.length > 1 ? 's' : ''} must be fixed first.</b> : issues.length ? <>{issues.length} thing{issues.length > 1 ? 's' : ''} to look at.</> : <>All checks passed.</>}</p>
        <label className="pcheck-auto" title="You chose this when you set up the video; you can change it until you approve.">
          <input type="checkbox" checked={autoMake} onChange={(e) => act(doc.id, 'PATCH', `/videos/${v.id}/setup`, { autoMake: e.target.checked })} />
          <Zap aria-hidden="true" /><span>Make the video right after I approve{paid ? <> <span className="muted">({paid}, paid)</span></> : ''}</span>
        </label>
        <button className="btn btn--accent" disabled={busy || fixes.length > 0} title={fixes.length ? 'Fix the items marked “Fix this” first' : busy ? 'Wait until the current task has finished' : undefined} onClick={approve}><Check />{autoMake ? 'Approve and make the video' : 'Approve the plan'}</button>
        <button className="icon-btn" aria-label={open ? 'Hide the plan check' : 'Show the plan check'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <ChevronUp /> : <ChevronDown />}</button>
      </div>
      {open && (
        <div className="pcheck-body">
          <div className="pcheck-col">
            {plan?.summary && <p className="pcheck-sum"><Sparkles aria-hidden="true" />{plan.summary}</p>}
            {recs.length > 0 && (
              <ul className="pcheck-recs">{recs.map((r) => <li key={r.key}><span className="pcheck-ic" aria-hidden="true">{r.icon}</span><span className="grow">{r.text}</span>{r.action}</li>)}</ul>
            )}
            <button className="link-btn" onClick={() => setCostOpen(!costOpen)}>{costOpen ? 'Hide' : 'Show'} what approving starts and what it costs</button>
            {costOpen && <CostTable rows={rows} split={false} />}
          </div>
          <div className="pcheck-col pcheck-checks">{v.checks && <CheckList checks={v.checks} />}</div>
        </div>
      )}
    </section>
  );
}
