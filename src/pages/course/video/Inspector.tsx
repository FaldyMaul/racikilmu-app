/**
 * Right-hand panels of the video editor:
 *   Slide      — layout, words on the slide, what the lecturer says
 *   Presenter  — where the presenter stands on this slide, framing, gesture
 *   Look       — the video style: look, presenter, voice, subtitles, logos, ending
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Banknote, BookOpen, Building2, Calculator, ChartLine, Check, CircleCheck, Clock, Coins, Copy, Flag, Handshake, Image as ImageIcon, Layers, LayoutTemplate, Lightbulb, Mic, Pause, Play, Plus, Receipt, Rocket, RotateCcw, Scale, Search, ShieldCheck, Sparkles, Store, Target, Trash2, TrendingDown, TrendingUp, TriangleAlert, Upload, UserX, Users, Wallet, Wand2, X, type LucideIcon } from 'lucide-react';
import type { AssetDoc, CourseDoc, OverlayItem, PresenterId, Slide, SlideItem, VideoDoc, VideoStyle, VoiceChoice } from '../../../../shared/course.ts';
import { LIPSYNC_PRICE, SUB_PRESETS, WPM, defaultLayout, itemsOf, lipSyncOn, lipSyncUsd, lipSyncWarning, videoUnits } from '../../../../shared/video.ts';
import { Modal } from '../../../components/ui';
import { api, useApp } from '../../../store/app';
import { useLibrary, type Library, type LibVoice } from '../../../store/library';
import { CaseLookPicker, ChartEditor, DiagramEditor, FigurePick, FormulaEditor, FrameworkPick, LayoutPicker, TableEditor, ThemePicker, TrapEditor, starterFor } from './Design';
import { LAYOUT_NAME } from './words';

/* ================================= shared bits ================================= */

export function Section({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="insp-sec">
      <div className="insp-sec-head"><h4>{title}</h4>{action}</div>
      {hint && <p className="insp-hint">{hint}</p>}
      {children}
    </section>
  );
}
function Choice({ on, onClick, children, rec, disabled }: { on: boolean; onClick: () => void; children: ReactNode; rec?: boolean; disabled?: boolean }) {
  return <button className="pick" data-on={on || undefined} aria-pressed={on} onClick={onClick} disabled={disabled}>{rec && <span className="pick-rec">Recommended</span>}{children}</button>;
}
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/* ================================== Slide ================================== */


/** Icons offered for slide parts (same lucide names the server draws on designed slides). */
const ICON_MAP: Record<string, LucideIcon> = {
  lightbulb: Lightbulb, target: Target, 'chart-line': ChartLine, 'circle-check': CircleCheck, wallet: Wallet, banknote: Banknote, coins: Coins, calculator: Calculator,
  receipt: Receipt, scale: Scale, users: Users, store: Store, rocket: Rocket, 'shield-check': ShieldCheck, 'triangle-alert': TriangleAlert, clock: Clock,
  'trending-up': TrendingUp, 'trending-down': TrendingDown, 'building-2': Building2, handshake: Handshake, search: Search, 'book-open': BookOpen, layers: Layers, flag: Flag,
};
const ICON_CHOICES = Object.keys(ICON_MAP);

export function SlidePanel({ doc, v, s, style, onAsk, onMoved, onRegister, flag }: { doc: CourseDoc; v: VideoDoc; s: Slide; style: VideoStyle; onAsk: (q: string) => void; onMoved: (n: number) => void; onRegister: () => void; flag?: string }) {
  const act = useApp((x) => x.act);
  const patch = (body: Record<string, unknown>) => act(doc.id, 'PATCH', `/videos/${v.id}/slide/${s.n}`, body);
  const [title, setTitle] = useState(s.title);
  const [points, setPoints] = useState(s.bullets.join('\n'));
  const [narr, setNarr] = useState(s.narration);
  const [items, setItems] = useState<SlideItem[]>(itemsOf(s));
  const [stat, setStat] = useState(s.stat ?? { value: '', label: '' });
  useEffect(() => { setTitle(s.title); setPoints(s.bullets.join('\n')); setNarr(s.narration); setItems(itemsOf(s)); setStat(s.stat ?? { value: '', label: '' }); }, [s]);
  const layout = s.layout ?? defaultLayout(s);
  const designed = style.mode === 'html' || s.block === 'case';
  const usesItems = designed && ['cards', 'compare', 'steps', 'summary', 'bullets', 'flow', 'hub', 'matrix', 'timeline', 'before_after'].includes(layout);
  const usesChart = designed && ['chart', 'statgrid', 'race', 'world3d', 'evidence'].includes(layout);
  const n = words(narr); const sec = Math.round((n / WPM) * 60);
  const saveItems = (next: SlideItem[]) => { setItems(next); patch({ items: next }); };

  const refs = (s.refs ?? []).map((r) => (r === 'READING' ? 'This week’s reading' : doc.sources.find((x) => x.id === r)?.title ?? r));
  return (
    <div className="insp-body">
      {flag && <div className="scene-flag"><TriangleAlert aria-hidden="true" /><span><b>{flag}.</b> Check the values on this slide against your files.</span></div>}
      {designed && s.suggest && s.block !== 'case' && (
        <div className="scene-rec"><Sparkles aria-hidden="true" /><span className="grow"><b>Suggested look: {LAYOUT_NAME[s.suggest.layout]}.</b> {s.suggest.why}</span>
          <button className="btn btn--sm btn--accent" onClick={() => act(doc.id, 'POST', `/videos/${v.id}/slide/${s.n}/use-suggestion`, undefined, `Scene ${s.n} now uses ${LAYOUT_NAME[s.suggest!.layout]}`)}>Use it</button></div>
      )}
      {(s.lookWhy || refs.length > 0) && (
        <div className="scene-why">{s.lookWhy && <p>{s.lookWhy}</p>}{refs.length > 0 && <p className="tagrow"><span className="muted">Based on</span>{refs.map((r) => <span key={r} className="tag-s">{r}</span>)}</p>}</div>
      )}
      {s.block === 'case' && (
        <Section title="Worked example" hint="Full screen, no presenter. The look applies to all scenes of this worked example.">
          {s.caseSource?.kind === 'real' ? <p className="case-src"><b>Real case</b> from your reference “{s.caseSource.source}”, {s.caseSource.where}. Every number was checked against the file.</p>
            : s.caseSource?.kind === 'scenario' ? <p className="case-src"><b>Practice situation</b>, told as an everyday story: neither your files nor the web pages you ticked had a real case for it. Students do not see this note.</p> : null}
          <CaseLookPicker value={s.caseLook ?? 'motion'} onPick={(caseLook) => patch({ caseLook })} compact />
          {s.scene && <p className="muted" style={{ fontSize: 12 }}>The living scene ({s.scene.props.length} things, {s.scene.actions.length} movements) was planned with the example. Edit the words here; to redraw the scene, remove the worked example and add it again.</p>}
          <button className="link-btn danger-link" onClick={async () => { await act(doc.id, 'DELETE', `/videos/${v.id}/casesim/${s.n}`, undefined, 'Worked example removed'); onMoved(Math.max(1, s.n - 1)); }}>Remove the whole worked example</button>
        </Section>
      )}
      {designed ? (
        <Section title="Look of this slide" hint="How this slide is arranged. Parts appear one by one while the lecturer talks, with a highlight on the part being explained." action={<button className="btn btn--sm btn--ghost" onClick={() => onAsk('Suggest a better layout for this slide')}><Sparkles />Suggest</button>}>
          <LayoutPicker value={layout} caseBlock={s.block === 'case'} onPick={(l) => patch(starterFor(l, s))} />
        </Section>
      ) : (
        <Section title="Picture" hint="The AI draws this slide from its title and points. Changing them makes a new picture next time you make the video.">
          <div className="pic-state">{s.imageUrl ? <><Check aria-hidden="true" />Picture made</> : <><ImageIcon aria-hidden="true" />Picture is made with the video</>}</div>
        </Section>
      )}

      <Section title="On the slide">
        <label className="fld"><span>Title</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title !== s.title && patch({ title })} /></label>
        {layout === 'stat' && style.mode === 'html' && (
          <div className="fld-row">
            <label className="fld"><span>Number</span><input className="input" value={stat.value} onChange={(e) => setStat({ ...stat, value: e.target.value })} onBlur={() => patch({ stat })} /></label>
            <label className="fld grow"><span>What it means</span><input className="input" value={stat.label} onChange={(e) => setStat({ ...stat, label: e.target.value })} onBlur={() => patch({ stat })} /></label>
          </div>
        )}
        {s.layout === 'title' || !designed ? null : <label className="fld"><span>Small label above the title (optional)</span><input className="input input--sm" defaultValue={s.eyebrow ?? ''} key={`eb${s.n}${s.eyebrow}`} onBlur={(e) => e.target.value !== (s.eyebrow ?? '') && patch({ eyebrow: e.target.value || null })} placeholder="e.g. The data" /></label>}
        {usesChart && <ChartEditor chart={s.chart} layout={layout} onSave={(chart) => patch({ chart })} />}
        {designed && layout === 'table' && <TableEditor table={s.table} onSave={(table) => patch({ table })} />}
        {designed && layout === 'formula' && <FormulaEditor formula={s.formula} onSave={(formula) => patch({ formula })} />}
        {designed && layout === 'trap' && <TrapEditor trap={s.trap} onSave={(trap) => patch({ trap })} />}
        {designed && layout === 'diagram' && <DiagramEditor diagram={s.diagram} onSave={(diagram) => patch({ diagram })} />}
        {designed && layout === 'framework' && <FrameworkPick doc={doc} value={s.frameworkId} onPick={(frameworkId) => patch({ frameworkId })} onOpenRegister={onRegister} />}
        {designed && layout === 'figure' && <FigurePick doc={doc} value={s.figureSourceId} onPick={(figureSourceId) => patch({ figureSourceId })} />}
        {designed && layout === 'hub' && <label className="fld"><span>Core idea in the middle</span><input className="input input--sm" defaultValue={s.stat?.label ?? ''} key={`hub${s.n}${s.stat?.label}`} onBlur={(e) => patch({ stat: { value: '', label: e.target.value } })} /></label>}
        {designed && layout === 'matrix' && <div className="fld-row"><label className="fld grow"><span>Across (x-axis)</span><input className="input input--sm" defaultValue={s.bullets[0] ?? ''} key={`mx${s.n}${s.bullets[0]}`} onBlur={(e) => patch({ bullets: [e.target.value, s.bullets[1] ?? ''] })} /></label><label className="fld grow"><span>Up (y-axis)</span><input className="input input--sm" defaultValue={s.bullets[1] ?? ''} key={`my${s.n}${s.bullets[1]}`} onBlur={(e) => patch({ bullets: [s.bullets[0] ?? '', e.target.value] })} /></label></div>}
        {usesItems ? (
          <div className="items-ed">
            {items.map((it, i) => (
              <div key={i} className="item-ed">
                <IconPick value={it.icon} onChange={(icon) => saveItems(items.map((x, k) => (k === i ? { ...x, icon } : x)))} />
                <div className="grow stack" style={{ gap: 4 }}>
                  <input className="input input--sm" aria-label={`Part ${i + 1} heading`} value={it.title} onChange={(e) => setItems(items.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} onBlur={() => patch({ items })} />
                  <input className="input input--sm muted-in" aria-label={`Part ${i + 1} short text`} placeholder="Short text (optional)" value={it.text} onChange={(e) => setItems(items.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)))} onBlur={() => patch({ items })} />
                </div>
                <button className="icon-btn icon-btn--sm" aria-label={`Remove part ${i + 1}`} onClick={() => saveItems(items.filter((_, k) => k !== i))}><X /></button>
              </div>
            ))}
            {items.length < (layout === 'hub' || layout === 'flow' || layout === 'timeline' ? 6 : 4) && <button className="btn btn--sm btn--ghost" onClick={() => saveItems([...items, { icon: 'lightbulb', title: 'New point', text: '' }])}><Plus />Add a part</button>}
          </div>
        ) : !['title', 'framework', 'figure', 'table', 'formula', 'trap', 'world3d', 'race', 'chart', 'statgrid', 'matrix', 'hub', 'diagram'].includes(layout) && (
          <label className="fld"><span>{layout === 'evidence' || layout === 'quote' ? 'Line under the visual' : 'Points (one per line, at most 3)'}</span><textarea className="textarea" rows={3} value={points} onChange={(e) => setPoints(e.target.value)} onBlur={() => points !== s.bullets.join('\n') && patch({ bullets: points.split('\n') })} /></label>
        )}
      </Section>

      <Section title="What the lecturer says" hint="Spoken in English. Students see Indonesian subtitles." action={<span className={`chip${n > 80 ? '' : ''}`} data-tone={n > 80 ? 'warning' : undefined}>{n} words · ~{sec}s</span>}>
        <textarea className="textarea" rows={6} value={narr} onChange={(e) => setNarr(e.target.value)} onBlur={() => narr !== s.narration && patch({ narration: narr })} aria-label="Narration" />
        {n > 80 && <p className="field-error">Long for one slide. Aim for 45 to 65 words, or split the slide.</p>}
        <div className="row-wrap" style={{ gap: 6 }}>
          <button className="chip chip--lg quick" onClick={() => onAsk('Shorten this narration')}><Sparkles />Shorten</button>
          <button className="chip chip--lg quick" onClick={() => onAsk('Make the title clearer')}><Sparkles />Clearer title</button>
          <button className="chip chip--lg quick" onClick={() => onAsk('Fewer, shorter points')}><Sparkles />Shorter points</button>
        </div>
        {s.subtitle && (
          <details className="sub-preview">
            <summary>Indonesian subtitle{s.lines?.length ? `, ${s.lines.length} sentence${s.lines.length > 1 ? 's' : ''}` : ''}</summary>
            {s.lines?.length && s.lines.every((l) => l.id) ? (
              <table className="pairs"><tbody>{s.lines.map((l, i) => (
                <tr key={i}><td lang="en">{l.en}</td><td lang="id">{l.id}</td>{s.times?.[i] && <td className="num">{s.times[i].a.toFixed(1)} s</td>}</tr>
              ))}</tbody></table>
            ) : <p>{s.subtitle}</p>}
            {s.timing && <p className="hint">{s.timing === 'words' ? 'Timed from the words heard in the recorded voice.' : s.timing === 'silence' ? 'Timed from the pauses in the recorded voice.' : 'Timed by sentence length only (no pause found). Listen to this slide with its subtitles.'}</p>}
          </details>
        )}
        <Pronunciation docId={doc.id} value={doc.pronunciation ?? {}} />
        {s.spoken && s.spoken !== s.narration && <details className="sub-preview"><summary>What the voice reads (numbers in words)</summary><p lang="en">{s.spoken}</p></details>}
      </Section>

      <Section title="This slide">
        <div className="row-wrap" style={{ gap: 6 }}>
          <button className="btn btn--sm" disabled={s.n === 1} onClick={async () => { await act(doc.id, 'POST', `/videos/${v.id}/move`, { n: s.n, to: s.n - 1 }); onMoved(s.n - 1); }}><ArrowUp />Earlier</button>
          <button className="btn btn--sm" disabled={s.n === v.slides.length} onClick={async () => { await act(doc.id, 'POST', `/videos/${v.id}/move`, { n: s.n, to: s.n + 1 }); onMoved(s.n + 1); }}><ArrowDown />Later</button>
          <button className="btn btn--sm" onClick={async () => { await act(doc.id, 'POST', `/videos/${v.id}/slides`, { after: s.n, duplicate: true }, 'Slide copied'); onMoved(s.n + 1); }}><Copy />Copy</button>
          <button className="btn btn--sm btn--ghost" style={{ color: 'var(--c-danger)' }} disabled={v.slides.length <= 2} onClick={async () => { await act(doc.id, 'DELETE', `/videos/${v.id}/slide/${s.n}`, undefined, 'Slide removed'); onMoved(Math.max(1, s.n - 1)); }}><Trash2 />Remove</button>
        </div>
      </Section>
    </div>
  );
}

function IconPick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="icon-pick">
      <button className="icon-pick-btn" aria-label="Choose an icon" aria-expanded={open} onClick={() => setOpen(!open)}><LucideByName name={value} /></button>
      {open && <div className="icon-pop" role="listbox">{ICON_CHOICES.map((i) => <button key={i} role="option" aria-selected={i === value} aria-label={i} onClick={() => { onChange(i); setOpen(false); }}><LucideByName name={i} /></button>)}</div>}
    </div>
  );
}
function LucideByName({ name }: { name: string }) {
  const I = ICON_MAP[name] ?? Lightbulb;
  return <I aria-hidden="true" />;
}

/* ================================= Presenter ================================= */

export function PresenterPanel({ doc, v, s, style, lib, onLook }: { doc: CourseDoc; v: VideoDoc; s: Slide; style: VideoStyle; lib: Library | null; onLook: () => void }) {
  const act = useApp((x) => x.act);
  const p = lib?.presenters.find((x) => x.id === style.presenter);
  if (style.presenter === 'none' || !p) {
    return <div className="insp-body"><Section title="No presenter" hint="This video has no on-screen presenter. Choose one in Look."><button className="btn btn--sm" onClick={onLook}><LayoutTemplate />Open Look</button></Section></div>;
  }
  const a = s.avatar ?? { side: 'none', frame: 'waist', pose: p.poses[0].id, recommended: true };
  const set = (patch: Partial<typeof a>) => act(doc.id, 'PATCH', `/videos/${v.id}/slide/${s.n}`, { avatar: { ...a, ...patch } });
  return (
    <div className="insp-body">
      <div className="rec-note" data-rec={a.recommended || undefined}>
        {a.recommended ? <><Sparkles aria-hidden="true" /><span><b>Recommended placement.</b> No presenter on the title and summary; otherwise the presenter switches sides so the slide stays readable.</span></>
          : <><Check aria-hidden="true" /><span><b>Your choice</b> for this slide.</span></>}
      </div>
      <Section title={`Where ${p.name} stands`}>
        <div className="pos-grid" role="radiogroup" aria-label="Presenter position">
          {(['left', 'none', 'right'] as const).map((side) => (
            <button key={side} role="radio" aria-checked={a.side === side} className="pos" data-on={a.side === side || undefined} onClick={() => set({ side })}>
              <span className="pos-mini" data-side={side} aria-hidden="true"><i className="pm-slide" /><i className="pm-person" /></span>
              <span>{side === 'none' ? 'No presenter' : side === 'left' ? 'Left' : 'Right'}</span>
            </button>
          ))}
        </div>
      </Section>
      {a.side !== 'none' && (
        <>
          <Section title="Framing">
            <div className="pick-row">
              <Choice on={a.frame === 'waist'} onClick={() => set({ frame: 'waist' })}><b>Waist-up</b><span>For most slides</span></Choice>
              <Choice on={a.frame === 'bust'} onClick={() => set({ frame: 'bust' })}><b>Close-up</b><span>For one big number or a quote</span></Choice>
            </div>
          </Section>
          <Section title="Gesture" hint={lipSyncOn(style, lib?.lipSync?.engine ?? 'none') ? 'The presenter is a short repeating video clip. When the video is put together, the lips are made to follow the voice.' : 'The presenter is a short repeating video clip. The mouth does not move with the voice.'}>
            <div className="pose-grid">
              {p.poses.map((ps) => (
                <button key={ps.id} className="pose" data-on={a.pose === ps.id || undefined} aria-pressed={a.pose === ps.id} onClick={() => set({ pose: ps.id })}>
                  <span className="pose-img">{ps.still ? <img src={ps.still} alt="" /> : <span className="muted">Preparing…</span>}</span><span>{ps.label}</span>
                </button>
              ))}
            </div>
          </Section>
        </>
      )}
      <Section title="All slides">
        <button className="btn btn--sm" onClick={() => act(doc.id, 'POST', `/videos/${v.id}/recommend`, undefined, 'Presenter placed as recommended on every slide')}><RotateCcw />Use the recommended placement everywhere</button>
      </Section>
    </div>
  );
}

/* =================================== Look =================================== */

/** What lip-sync costs, in the words shown under its switch. */
function lipSyncCost(u: { lipSyncClips: number; lipSyncSec: number }) {
  const rate = `A paid AI step (LatentSync): $${LIPSYNC_PRICE.clip.toFixed(2)} for each slide with the presenter up to ${LIPSYNC_PRICE.upToSec} seconds, then $${LIPSYNC_PRICE.perSec} a second (fal list price).`;
  const now = u.lipSyncClips ? ` This video still needs ${u.lipSyncClips} clip${u.lipSyncClips > 1 ? 's' : ''}, about $${lipSyncUsd(u.lipSyncClips, u.lipSyncSec).toFixed(2)}.` : ' This video needs no new clips.';
  return `${rate}${now} Clips are made when the video is put together and kept; they are only made again when the voice or the gesture changes.`;
}

export function LookPanel({ doc, v, style, lib, onAskVideo }: { doc: CourseDoc; v: VideoDoc; style: VideoStyle; lib: Library | null; onAskVideo?: (q: string) => void }) {
  const act = useApp((x) => x.act);
  const own = !!v.style;
  const setStyle = (patch: Partial<VideoStyle>) => act(doc.id, 'PATCH', '/video-style', { style: patch, videoId: own ? v.id : undefined });
  const [cloneOpen, setCloneOpen] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const assets = [...(lib?.assets ?? []), ...(doc.assets ?? [])];
  const pictures = style.mode === 'image' ? v.slides.filter((s) => !s.imageUrl).length : 0;
  const setOverlay = (id: string, patch: Partial<OverlayItem>) => setStyle({ overlays: style.overlays.map((o) => (o.id === id ? { ...o, ...patch } : o)) });

  return (
    <div className="insp-body">
      <div className="scope-switch" role="radiogroup" aria-label="Apply settings to">
        <span>Settings apply to</span>
        <button role="radio" aria-checked={!own} data-on={!own || undefined} onClick={() => own && act(doc.id, 'PATCH', '/video-style', { videoId: v.id, resetToCourse: true }, 'This video follows the course settings again')}>All videos</button>
        <button role="radio" aria-checked={own} data-on={own || undefined} onClick={() => !own && act(doc.id, 'PATCH', '/video-style', { videoId: v.id, style: {} }, 'This video now has its own settings')}>Only this video</button>
      </div>

      <Section title="Look">
        <div className="pick-row">
          <Choice rec on={style.mode === 'html'} onClick={() => setStyle({ mode: 'html' })}><b>Slides built from text</b><span>Sharp text, icons, charts and a highlight that follows the voice. Every word stays editable. Free.</span></Choice>
          <Choice on={style.mode === 'image'} onClick={() => setStyle({ mode: 'image' })}><b>AI-drawn pictures</b><span>The AI draws each slide as a picture. {pictures ? `${pictures} picture${pictures > 1 ? 's' : ''} to make.` : 'Pictures already made.'}</span></Choice>
        </div>
      </Section>

      {style.mode === 'html' && (
        <Section title="Slide style and colours" hint="How text slides look. Worked examples always use this style." action={<button className="btn btn--sm btn--ghost" onClick={() => onAskVideo?.('Suggest a design theme for this video')}><Sparkles />Suggest</button>}>
          <ThemePicker theme={style.theme} onChange={(theme) => setStyle({ theme })} />
        </Section>
      )}

      <Section title="Presenter" hint="A short repeating video of the presenter. With lip-sync on, the lips follow the voice.">
        <div className="person-grid">
          {lib?.presenters.map((p) => (
            <Choice key={p.id} rec={p.id === 'arman' && p.available !== false} on={style.presenter === p.id} disabled={p.available === false} onClick={() => setStyle({ presenter: p.id, voice: { kind: 'preset', id: p.voiceId, label: `${p.name} voice` } })}>
              <span className="person-img">{p.poses[0]?.still ? <img src={p.poses[0].still} alt="" /> : null}</span><b>{p.name}</b><span>{p.available === false ? 'Not on this server' : p.title}</span>
            </Choice>
          ))}
          <Choice on={style.presenter === 'none'} onClick={() => setStyle({ presenter: 'none' })}><span className="person-img none"><UserX aria-hidden="true" /></span><b>No presenter</b><span>Slides only</span></Choice>
        </div>
        {style.presenter !== 'none' && <p className="insp-hint">Choosing a presenter also picks their voice. You can change the voice below.</p>}
        {style.presenter !== 'none' && (lib?.lipSync?.engine === 'latentsync' ? (
          <>
            <label className="switch-row"><input type="checkbox" checked={style.lipSync !== false} onChange={(e) => setStyle({ lipSync: e.target.checked })} /><span>Lips follow the voice (lip-sync)</span></label>
            {(() => {
              if (lib.lipSync.test) return <p className="insp-hint">Test mode on this computer: stand-in clips are made without AI and the lips do not move.</p>;
              const u = videoUnits(v, style, 'latentsync');
              const w = style.lipSync !== false ? lipSyncWarning(u.lipSyncClips, u.lipSyncSec, { switchHere: true }) : null;
              return w ? <p className="callout" data-tone="warning" role="alert" style={{ margin: 0 }}><span>{w} Clips are kept; they are made again only when the voice or the gesture changes.</span></p> : <p className="insp-hint">{lipSyncCost(u)}</p>;
            })()}
          </>
        ) : <p className="insp-hint">Lip-sync is not set up on this server, so the mouth does not move with the voice.</p>)}
      </Section>

      <Section title="Voice" action={<button className="btn btn--sm btn--ghost" onClick={() => setCloneOpen(true)}><Mic />Make a custom voice</button>}>
        <VoiceList lib={lib} value={style.voice} onPick={(voice) => setStyle({ voice })} />
      </Section>

      <Section title="Subtitles" hint="Always delivered as a subtitle file. You can also draw them into the picture. Drag the subtitle bar on the canvas to move it.">
        <label className="switch-row"><input type="checkbox" checked={style.subtitles.burnIn} onChange={(e) => act(doc.id, 'PATCH', '/video-style', { style: { subtitles: { burnIn: e.target.checked } }, videoId: own ? v.id : undefined })} /><span>Show subtitles in the picture</span></label>
        {style.subtitles.burnIn && (
          <>
            <div className="seg-line"><span>Position</span>
              {([['Bottom', SUB_PRESETS.bottom], ['Top', SUB_PRESETS.top]] as const).map(([l, y]) => <button key={l} data-on={style.subtitles.y === y || undefined} onClick={() => act(doc.id, 'PATCH', '/video-style', { style: { subtitles: { y } }, videoId: own ? v.id : undefined })}>{l}</button>)}
              {style.subtitles.y !== SUB_PRESETS.bottom && style.subtitles.y !== SUB_PRESETS.top && <span className="chip">Custom</span>}
            </div>
            <div className="seg-line"><span>Size</span>{(['s', 'm', 'l'] as const).map((z) => <button key={z} data-on={style.subtitles.size === z || undefined} onClick={() => act(doc.id, 'PATCH', '/video-style', { style: { subtitles: { size: z } }, videoId: own ? v.id : undefined })}>{{ s: 'Small', m: 'Medium', l: 'Large' }[z]}</button>)}</div>
            <div className="seg-line"><span>Background</span>{(['dark', 'light', 'none'] as const).map((b) => <button key={b} data-on={style.subtitles.box === b || undefined} onClick={() => act(doc.id, 'PATCH', '/video-style', { style: { subtitles: { box: b } }, videoId: own ? v.id : undefined })}>{{ dark: 'Dark box', light: 'Light box', none: 'Outline only' }[b]}</button>)}</div>
          </>
        )}
      </Section>

      <Section title="Logos and pictures" hint="Drag them on the canvas to move; drag the corner to resize." action={<button className="btn btn--sm btn--ghost" onClick={() => setPickOpen(true)}><Plus />Add</button>}>
        {!style.overlays.length && <p className="insp-hint">No logos yet.</p>}
        <ul className="ov-list">
          {style.overlays.map((o) => {
            const a = assets.find((x) => x.id === o.assetId);
            const h = a ? (o.w * a.h) / (a.w || 1) : 60;
            return (
              <li key={o.id} className="ov">
                <div className="ov-head"><span className="ov-thumb">{a && <img src={a.url} alt="" />}</span><b className="grow clamp-1">{a?.label ?? 'Missing picture'}</b>
                  <button className="icon-btn icon-btn--sm" aria-label="Remove" onClick={() => setStyle({ overlays: style.overlays.filter((x) => x.id !== o.id) })}><Trash2 /></button></div>
                <div className="corner-row" aria-label="Snap to a corner">
                  {([['Top left', 40, 40], ['Top right', 1880 - o.w, 40], ['Bottom left', 40, 1040 - h], ['Bottom right', 1920 - o.w, 1080 - h]] as const).map(([l, x, y]) => (
                    <button key={l} className="corner" data-c={l} aria-label={l} title={l} onClick={() => setOverlay(o.id, { x: Math.round(x), y: Math.round(y) })}><i /></button>
                  ))}
                </div>
                <label className="range"><span>Size</span><input type="range" min={60} max={1000} value={o.w} onChange={(e) => setOverlay(o.id, { w: Number(e.target.value) })} /></label>
                <label className="range"><span>See-through</span><input type="range" min={20} max={100} value={Math.round(o.opacity * 100)} onChange={(e) => setOverlay(o.id, { opacity: Number(e.target.value) / 100 })} /></label>
                <label className="switch-row small"><input type="checkbox" checked={o.hideOnTitle} onChange={(e) => setOverlay(o.id, { hideOnTitle: e.target.checked })} /><span>Hide on the title slide</span></label>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Ending">
        <label className="switch-row"><input type="checkbox" checked={style.outro} onChange={(e) => setStyle({ outro: e.target.checked })} /><span>Play the closing logo animation (3 s)</span></label>
      </Section>

      <CloneVoice open={cloneOpen} onClose={() => setCloneOpen(false)} onMade={(voice) => setStyle({ voice })} />
      <PicturePicker open={pickOpen} onClose={() => setPickOpen(false)} doc={doc} assets={assets}
        onPick={(a) => { const w = a.w / a.h > 3 ? 478 : 220; setStyle({ overlays: [...style.overlays, { id: `o${Date.now().toString(36)}`, assetId: a.id, x: 1920 - w - 40, y: 40, w, opacity: 1, hideOnTitle: false }] }); setPickOpen(false); }} />
    </div>
  );
}

/* ------------------------------ voices ------------------------------ */

export function VoiceList({ lib, value, onPick }: { lib: Library | null; value: VoiceChoice; onPick: (v: VoiceChoice) => void }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const { load } = useLibrary(); const toast = useApp((s) => s.toast);
  useEffect(() => () => audio.current?.pause(), []);
  const play = async (vc: LibVoice) => {
    if (playing === vc.id) { audio.current?.pause(); setPlaying(null); return; }
    let url = vc.previewUrl;
    if (!url) {
      setLoading(vc.id);
      try { url = (await api<{ url: string }>('POST', '/library/voices/preview', { kind: vc.kind, id: vc.id, label: vc.label })).url; load(); }
      catch (e) { toast((e as Error).message, 'error'); load(); setLoading(null); return; }
      setLoading(null);
    }
    audio.current?.pause();
    audio.current = new Audio(url); audio.current.onended = () => setPlaying(null);
    audio.current.play().catch(() => undefined); setPlaying(vc.id);
  };
  const row = (vc: LibVoice, rec?: boolean) => (
    <div key={`${vc.kind}-${vc.id}`} className="voice" data-on={value.id === vc.id || undefined}>
      <button className="voice-play" aria-label={playing === vc.id ? `Stop ${vc.label}` : `Listen to ${vc.label}`} onClick={() => play(vc)}>
        {loading === vc.id ? <span className="spin-dot" /> : playing === vc.id ? <Pause /> : <Play />}
      </button>
      <button className="voice-main" aria-pressed={value.id === vc.id} onClick={() => onPick({ kind: vc.kind, id: vc.id, label: vc.label })}>
        <b>{vc.label}</b><span>{vc.tone}</span>
      </button>
      {rec && <span className="pick-rec static">Recommended</span>}
      {value.id === vc.id && <Check className="voice-check" aria-label="Chosen" />}
    </div>
  );
  if (!lib) return <p className="insp-hint">Loading voices…</p>;
  return (
    <div className="voices">
      <div className="voice-group">Presenter voices</div>
      {lib.voices.presets.map((x) => row(x, x.presenter === 'arman'))}
      {lib.voices.custom.length > 0 && <><div className="voice-group">Your voices</div>{lib.voices.custom.map((x) => row(x))}</>}
      <div className="voice-group">General AI voices</div>
      {lib.voices.generic.map((x) => row(x))}
    </div>
  );
}

function CloneVoice({ open, onClose, onMade }: { open: boolean; onClose: () => void; onMade: (v: VoiceChoice) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const { set } = useLibrary();
  const make = async () => {
    if (!file) return;
    setBusy(true); setErr('');
    try {
      const b64 = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = rej; r.readAsDataURL(file); });
      const lib = await api<Library>('POST', '/library/voices/clone', { label, audioBase64: b64, ext: file.name.split('.').pop(), consent });
      set(lib);
      const made = lib.voices.custom.find((c) => c.label === label);
      if (made) onMade({ kind: 'custom', id: made.id, label: made.label });
      onClose(); setFile(null); setLabel(''); setConsent(false);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="Make a custom voice" width={560}
      footer={<><button className="btn" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn--accent" disabled={!file || !label.trim() || !consent || busy} onClick={make}>{busy ? <><span className="spin-dot" />Making the voice (about a minute)</> : <><Wand2 />Make the voice</>}</button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <p className="secondary">Upload a clear recording of one person speaking English: 10 seconds to 5 minutes, no music, little background noise. The first 90 seconds are used.</p>
        <label className="drop">
          <input type="file" accept="audio/*,.mp3,.wav,.m4a" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <Upload aria-hidden="true" /><span>{file ? `${file.name} · ${(file.size / 1e6).toFixed(1)} MB` : 'Choose a recording (MP3, WAV or M4A)'}</span>
        </label>
        <label className="fld"><span>Name of the voice</span><input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Dr. Sari" /></label>
        <label className="confirm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>I have this person’s permission to copy their voice for teaching videos.</span></label>
        <p className="muted" style={{ fontSize: 12 }}>The recording is sent to fal.ai (MiniMax) to create the voice. The new voice is kept in this studio’s voice library.</p>
        {err && <p className="field-error">{err}</p>}
      </div>
    </Modal>
  );
}

function PicturePicker({ open, onClose, doc, assets, onPick }: { open: boolean; onClose: () => void; doc: CourseDoc; assets: AssetDoc[]; onPick: (a: AssetDoc) => void }) {
  const act = useApp((s) => s.act);
  const [busy, setBusy] = useState(false);
  const upload = async (f: File) => {
    setBusy(true);
    const b64 = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.readAsDataURL(f); });
    await act(doc.id, 'POST', '/assets', { label: f.name.replace(/\.[^.]+$/, ''), dataBase64: b64, ext: f.name.split('.').pop() }, 'Picture added');
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title="Add a logo or picture" width={720} footer={<button className="btn" onClick={onClose}>Close</button>}>
      <div className="asset-grid">
        <label className="asset asset--upload">
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <Upload aria-hidden="true" /><span>{busy ? 'Uploading…' : 'Upload your own (PNG, JPG)'}</span>
        </label>
        {assets.map((a) => (
          <button key={a.id} className="asset" onClick={() => onPick(a)}>
            <span className="asset-img"><img src={a.url} alt="" /></span><span className="clamp-1">{a.label}</span>{!a.builtIn && <span className="chip">Yours</span>}
          </button>
        ))}
      </div>
    </Modal>
  );
}

export type { PresenterId };

/** How the voice should say a name ("Yogyakarta = Jog-ja-kar-ta"); used for the spoken text only, slides and subtitles keep the true spelling. */
function Pronunciation({ docId, value }: { docId: string; value: Record<string, string> }) {
  const act = useApp((x) => x.act);
  const text = Object.entries(value).map(([k, v]) => `${k} = ${v}`).join(String.fromCharCode(10));
  const [t, setT] = useState(text);
  useEffect(() => setT(text), [text]);
  const save = () => {
    const out: Record<string, string> = {};
    for (const line of t.split(String.fromCharCode(10))) { const [a, ...b] = line.split('='); if (a?.trim() && b.join('=').trim()) out[a.trim()] = b.join('=').trim(); }
    if (JSON.stringify(out) !== JSON.stringify(value)) act(docId, 'PUT', '/pronunciation', { pronunciation: out });
  };
  return (
    <details className="sub-preview">
      <summary>How the voice says a name</summary>
      <p className="hint">One per line: Name = how to say it. Only the voice changes; slides and subtitles keep the true spelling. A slide is recorded again only after you change its text.</p>
      <textarea className="textarea" rows={3} value={t} onChange={(e) => setT(e.target.value)} onBlur={save} aria-label="Name pronunciations" placeholder="Yogyakarta = Jog-ja-kar-ta" />
    </details>
  );
}
