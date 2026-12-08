/**
 * Set up a video before anything is made (round 4): look, presenter and voice, worked example, subtitles,
 * and when to make it — with what each step costs. "Plan the video" runs only the free and cheap part
 * (plan, worked example, slide pages); voice clips and AI pictures wait for the lecturer's approval of the plan.
 */
import { useEffect, useState } from 'react';
import { CalendarCheck, Check, CircleDollarSign, Clapperboard, LayoutTemplate, Image as ImageIcon, Loader2, Mic, User, Wand2, Zap } from 'lucide-react';
import type { CaseLook, CourseDoc, VideoDoc, VideoStyle } from '../../../../shared/course.ts';
import { currentStyle, lipSyncOn, lipSyncWarning, plannedUnits, presenterNote, recommendedStyle } from '../../../../shared/video.ts';
import { CASE_LOOKS } from '../../../../shared/themes.ts';
import { runningJobs, useApp } from '../../../store/app';
import type { Library } from '../../../store/library';
import { JobProgress } from '../../../components/progress/JobProgress';
import { ThemePicker } from './Design';
import { VoiceList } from './Inspector';
import { CostTable, costRows, usePrices } from './cost';
import { LookArt } from './LookArt';
import { CasePicker } from './CasePicker';

export function StartVideo({ doc, v, lib }: { doc: CourseDoc; v: VideoDoc; lib: Library | null }) {
  const act = useApp((s) => s.act);
  const prices = usePrices(doc.id);
  const effective = currentStyle(v.style ?? doc.videoStyle ?? recommendedStyle());
  const [st, setSt] = useState<VideoStyle>(effective);
  const [scope, setScope] = useState<'course' | 'video'>(v.style ? 'video' : 'course');
  const partB = v.id.endsWith('B');
  const [caseLook, setCaseLook] = useState<CaseLook | 'none'>(v.setup?.caseLook ?? (partB ? 'scene' : 'none'));
  const [caseId, setCaseId] = useState<string | undefined>(v.setup?.caseId);
  const [focus, setFocus] = useState(v.setup?.caseFocus ?? '');
  const [autoMake, setAutoMake] = useState(v.setup?.autoMake ?? false);
  useEffect(() => { setSt(v.style ?? doc.videoStyle ?? recommendedStyle()); }, [v.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // a presenter whose clips are not on this server (hosted copy) cannot be used: switch to slides only
  const unavailable = lib?.presenters.find((p) => p.id === st.presenter)?.available === false;
  useEffect(() => { if (unavailable) setSt((x) => ({ ...x, presenter: 'none' })); }, [unavailable]);
  const job = runningJobs(doc).find((j) => j.kind === `video-${v.id}`);

  if (job) {
    return (
      <div className="vstart"><div className="vstart-work card">
        <span className="vstart-spin" aria-hidden="true"><Loader2 className="spin" /></span>
        <h2>Planning the video</h2>
        <p className="secondary">The AI writes the scenes and what the lecturer says from this week’s reading{v.setup?.caseLook && v.setup.caseLook !== 'none' ? ', adds the worked example' : ''} and lays out the slides. This takes about a minute. Nothing paid for voice or pictures happens yet.</p>
        <JobProgress job={job} />
      </div></div>
    );
  }

  const presenter = lib?.presenters.find((p) => p.id === st.presenter);
  const mismatch = presenter && st.voice.id !== presenter.voiceId;
  // on a hosted copy the presenters' clips are not on the server: such a presenter cannot be chosen
  const mins = (doc.profile.minMinutes + doc.profile.maxMinutes) / 2;
  const u = plannedUnits(mins, st, caseLook !== 'none', lib?.lipSync?.engine);
  const rows = costRows({ prices, planned: false, textCalls: u.textCalls - (caseLook !== 'none' ? 2 : 0), caseLook, voiceClips: u.voiceClips, voiceChars: u.voiceChars, voiceLabel: st.voice.label, pictures: u.pictures, subtitles: doc.profile.subtitleLanguage === 'id-ID', mode: st.mode, presenter: st.presenter, lipSyncClips: u.lipSyncClips, lipSyncSec: u.lipSyncSec, lipSyncTest: lib?.lipSync?.test });

  const go = async () => {
    const style = { ...st, setupDone: true };
    if (scope === 'video') await act(doc.id, 'PATCH', '/video-style', { style, videoId: v.id });
    else {
      await act(doc.id, 'PATCH', '/video-style', { style });
      if (v.style) await act(doc.id, 'PATCH', '/video-style', { videoId: v.id, resetToCourse: true, style: {} });
    }
    await act(doc.id, 'POST', `/videos/${v.id}/start`, { caseLook, caseFocus: focus, caseId, autoMake });
  };

  return (
    <div className="vstart">
      <div className="vstart-head">
        <div className="eyebrow">Set up this video</div>
        <h2>Choose how the video looks and sounds, then let the AI plan it</h2>
        <p className="secondary">The plan, the worked example and the slides are made first, so you can check every scene on the canvas. {['Voice clips', u.lipSyncClips && !lib?.lipSync?.test ? 'lip-sync clips' : '', st.mode === 'image' ? 'AI pictures' : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')} cost money and are made only after you approve the plan.</p>
      </div>
      <div className="vstart-grid">
        <div className="vstart-choices">
          <section className="vs-sec card">
            <h3><span className="vs-n">1</span><LayoutTemplate aria-hidden="true" />Slides</h3>
            <div className="vs-two">
              <button className="vs-pick" data-on={st.mode === 'html' || undefined} aria-pressed={st.mode === 'html'} onClick={() => setSt({ ...st, mode: 'html' })}>
                <span className="vs-tags"><span className="pick-rec static">Recommended</span><span className="cost-tag free">Free</span></span>
                <b>Slides built from text</b><span>Sharp text, icons, charts and diagrams. Parts appear when the lecturer mentions them. Every word stays editable.</span>
              </button>
              <button className="vs-pick" data-on={st.mode === 'image' || undefined} aria-pressed={st.mode === 'image'} onClick={() => setSt({ ...st, mode: 'image' })}>
                <span className="vs-tags"><span className="cost-tag paid">Paid · about 8 pictures</span></span>
                <b>AI-drawn pictures</b><span>The AI draws each slide as a picture. Words cannot be edited afterwards.</span>
              </button>
            </div>
            {st.mode === 'html' && (
              <details className="vs-more"><summary>Slide style and colours</summary><ThemePicker theme={st.theme} onChange={(theme) => setSt({ ...st, theme })} /></details>
            )}
          </section>

          <section className="vs-sec card">
            <h3><span className="vs-n">2</span><User aria-hidden="true" />Presenter and voice</h3>
            <div className="vs-people">
              {lib?.presenters.map((p) => (
                <button key={p.id} className="vs-person" data-on={st.presenter === p.id || undefined} aria-pressed={st.presenter === p.id} disabled={p.available === false} title={p.available === false ? 'This presenter’s video clips are not on this server' : undefined} onClick={() => setSt({ ...st, presenter: p.id, voice: { kind: 'preset', id: p.voiceId, label: `${p.name} voice` } })}>
                  <span className="vs-photo">{p.poses[0]?.still && <img src={p.poses[0].still} alt="" />}</span><b>{p.name}</b><span>{p.available === false ? 'Not on this server' : p.title}</span>
                </button>
              ))}
              <button className="vs-person" data-on={st.presenter === 'none' || undefined} aria-pressed={st.presenter === 'none'} onClick={() => setSt({ ...st, presenter: 'none' })}>
                <span className="vs-photo none"><User aria-hidden="true" /></span><b>No presenter</b><span>Slides only</span>
              </button>
            </div>
            <p className="vs-note">{lib?.presenters.some((p) => p.available === false) ? 'Presenters marked “Not on this server” can only be used where their video clips are installed; their voices can still be chosen below.' : presenterNote(lipSyncOn(st, lib?.lipSync?.engine ?? 'none'))}</p>
            {st.presenter !== 'none' && lib?.lipSync?.engine === 'latentsync' && (
              <label className="switch-row"><input type="checkbox" checked={st.lipSync !== false} onChange={(e) => setSt({ ...st, lipSync: e.target.checked })} /><span>Lips follow the voice (lip-sync, paid)</span></label>
            )}
            {(() => { const w = lipSyncWarning(u.lipSyncClips, u.lipSyncSec, { test: lib?.lipSync?.test, switchHere: true }); return w && <p className="callout" data-tone="warning" role="alert" style={{ margin: 0 }}><CircleDollarSign aria-hidden="true" /><span>{w}</span></p>; })()}
            <div className="vs-voice-head"><Mic aria-hidden="true" /><b>Voice</b><span className="cost-tag paid">Paid · voice clips</span></div>
            {mismatch && (
              <div className="vs-warn">{presenter!.name} appears on screen, but the voice is “{st.voice.label}”.
                <button className="btn btn--sm" onClick={() => setSt({ ...st, voice: { kind: 'preset', id: presenter!.voiceId, label: `${presenter!.name} voice` } })}>Use {presenter!.name}’s own voice</button></div>
            )}
            <div className="vs-voices"><VoiceList lib={lib} value={st.voice} onPick={(voice) => setSt({ ...st, voice })} /></div>
          </section>

          <section className="vs-sec card">
            <h3><span className="vs-n">3</span><Clapperboard aria-hidden="true" />Worked example</h3>
            <p className="secondary vs-p">A full-screen case that students watch happen: the real source first, then the people, money and things of the case in motion, the common mistake, the numbers with their pages, and how students apply it. About 1.5 minutes, no presenter.</p>
            <div className="vs-looks" role="radiogroup" aria-label="Worked example">
              <button role="radio" aria-checked={caseLook === 'none'} className="vs-look" data-on={caseLook === 'none' || undefined} onClick={() => setCaseLook('none')}>
                <span className="vs-art none" aria-hidden="true">—</span><b>No worked example</b><span>Only the lecture slides.</span>
              </button>
              {CASE_LOOKS.map((l) => (
                <button key={l.id} role="radio" aria-checked={caseLook === l.id} className="vs-look" data-on={caseLook === l.id || undefined} onClick={() => setCaseLook(l.id)}>
                  <LookArt look={l.id} />
                  <b>{l.label}{l.id === 'scene' && <span className="pick-rec static">Recommended</span>}</b><span>{l.what}</span><em>{l.best}</em>
                </button>
              ))}
            </div>
            {caseLook !== 'none' && (
              <label className="fld"><span>What should the example show? (optional)</span>
                <textarea className="textarea" rows={2} value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. how credit sales make a profitable month run out of cash" /></label>
            )}
            {caseLook !== 'none' && <CasePicker doc={doc} v={v} value={caseId} onChange={setCaseId} focus={focus} />}
            {caseLook !== 'none' && <p className="vs-note">Every number is checked against your references (files and ticked web pages). All looks are drawn on this computer; no AI pictures.</p>}
          </section>

          <section className="vs-sec card">
            <h3><span className="vs-n">4</span><Check aria-hidden="true" />Subtitles, logos and ending</h3>
            <label className="switch-row"><input type="checkbox" checked={st.subtitles.burnIn} onChange={(e) => setSt({ ...st, subtitles: { ...st.subtitles, burnIn: e.target.checked } })} /><span>Indonesian subtitles in the picture (always also as a file)</span></label>
            <label className="switch-row"><input type="checkbox" checked={st.overlays.some((o) => o.assetId === 'brand_strip')} onChange={(e) => setSt({ ...st, overlays: e.target.checked ? [...st.overlays.filter((o) => o.assetId !== 'brand_strip'), recommendedStyle().overlays[0]] : st.overlays.filter((o) => o.assetId !== 'brand_strip') })} /><span>Partner logos, bottom right</span></label>
            <label className="switch-row"><input type="checkbox" checked={st.outro} onChange={(e) => setSt({ ...st, outro: e.target.checked })} /><span>Closing logo animation at the end</span></label>
          </section>

          <section className="vs-sec card">
            <h3><span className="vs-n">5</span><CalendarCheck aria-hidden="true" />When should the video be made?</h3>
            <div className="vs-two">
              <button className="vs-pick" data-on={!autoMake || undefined} aria-pressed={!autoMake} onClick={() => setAutoMake(false)}>
                <span className="vs-tags"><span className="pick-rec static">Recommended</span></span>
                <b>After I check the plan</b><span>You approve the plan, then press “Make the video” yourself.</span>
              </button>
              <button className="vs-pick" data-on={autoMake || undefined} aria-pressed={autoMake} onClick={() => setAutoMake(true)}>
                <span className="vs-tags"><Zap aria-hidden="true" /></span>
                <b>As soon as I approve the plan</b><span>Approving the plan also starts the voice{st.mode === 'image' ? ', pictures' : ''} and the video. You can still change this before approving.</span>
              </button>
            </div>
          </section>
        </div>

        <aside className="vstart-side">
          <div className="card vstart-sum">
            <h3>What happens and what it costs</h3>
            <CostTable rows={rows} />
            <div className="seg vstart-scope" role="radiogroup" aria-label="Use these settings for">
              <button role="radio" aria-checked={scope === 'course'} className="seg-btn" data-on={scope === 'course' || undefined} onClick={() => setScope('course')}>All videos in the course</button>
              <button role="radio" aria-checked={scope === 'video'} className="seg-btn" data-on={scope === 'video' || undefined} onClick={() => setScope('video')}>Only this video</button>
            </div>
            <button className="btn btn--accent btn--lg btn--block" onClick={go}><Wand2 />Plan the video</button>
            <p className="vs-note">About a minute. You then check the scenes on the canvas and approve the plan.</p>
          </div>
          <div className="vstart-legend">
            <span><LayoutTemplate aria-hidden="true" />{st.mode === 'html' ? 'Slides built from text' : 'AI-drawn pictures'}</span>
            <span><User aria-hidden="true" />{presenter?.name ?? 'No presenter'}</span>
            <span><Mic aria-hidden="true" />{st.voice.label}</span>
            <span>{caseLook === 'none' ? <><ImageIcon aria-hidden="true" />No worked example</> : <><Clapperboard aria-hidden="true" />Worked example: {CASE_LOOKS.find((x) => x.id === caseLook)?.label}</>}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
