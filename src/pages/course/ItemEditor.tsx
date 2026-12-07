import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUp, BookOpen, Check, Loader2, Plus, SlidersHorizontal, Sparkles, Trash2, TriangleAlert, Wand2 } from 'lucide-react';
import { Sheet, Tabs, Tip, TypeBadge } from '../../components/ui';
import { useCourseBase } from '../../components/guide/StepGuide';
import { citeable, type Bloom, type CourseDoc, type Item, type ItemJob } from '../../../shared/course.ts';
import { JOBS, JOB_LABEL, jobOf, pollPosition } from '../../../shared/outline.ts';
import { useApp } from '../../store/app';
import { BLOOM_ORDER, itemBuilderPath, itemTypeDef } from '../../domain/pipeline';
import type { Flag } from './Outline';

export const subTitle = (doc: CourseDoc, id: string) => doc.design?.competencies.flatMap((c) => c.subs).find((s) => s.id === id)?.title ?? id;

const VERBS: [number, RegExp][] = [
  [1, /^(menyebutkan|mengingat|mendaftar|mengenali|mendefinisikan|list|recall|define|name)\b/i],
  [2, /^(menjelaskan|mengidentifikasi|menguraikan|merangkum|menafsirkan|mengklasifikasikan|membedakan|membandingkan|explain|identify|describe|summari[sz]e|classify|compare)\b/i],
  [3, /^(menerapkan|menggunakan|menghitung|memetakan|menentukan|menyusun|mengisi|mencatat|apply|use|calculate|compute|map|complete|prepare)\b/i],
  [4, /^(menganalisis|mendiagnosis|menelaah|menguji|mengurai|analy[sz]e|diagnose|examine)\b/i],
  [5, /^(mengevaluasi|menilai|menolak|mempertahankan|membenarkan|menjustifikasi|memutuskan|merekomendasikan|evaluate|judge|justify|defend|recommend)\b/i],
  [6, /^(merancang|menciptakan|merumuskan|mengembangkan|membangun|design|create|formulate|develop|build)\b/i],
];
const verbLevel = (s: string) => VERBS.find(([, re]) => re.test(s.trim()))?.[0] ?? null;

type Tab = 'brief' | 'outcomes' | 'competency' | 'sources';

export function ItemEditor({ doc, itemKey, onClose, flags, onFinal }: { doc: CourseDoc; itemKey: string | null; onClose: () => void; flags?: Flag[]; onFinal?: () => void }) {
  const [tab, setTab] = useState<Tab>('brief');
  useEffect(() => setTab('brief'), [itemKey]);
  const week = doc.outline?.weeks.find((w) => w.items.some((i) => i.key === itemKey));
  const item = week?.items.find((i) => i.key === itemKey);
  const changed = doc.outline?.changes.some((c) => c.itemKey === itemKey);
  return (
    <Sheet open={!!item} onClose={onClose}
      eyebrow={item && <><TypeBadge type={item.type} /><span className="chip">Week {week?.week}</span>{changed && <span className="chip" data-tone="accent">Changed since approval</span>}</>}
      title={item ? <Title doc={doc} item={item} /> : ''}
      footer={item && week && <Footer doc={doc} item={item} week={week.week} finalWeek={week.finalWeek} onClose={onClose} onFinal={onFinal} />}>
      {item && week && (
        <>
          {flags?.length ? <ul className="flag-list" style={{ marginBottom: 12 }} aria-label="Why this item needs a look">{flags.map((f, i) => <li key={i} data-tone={f.level === 'fix' ? 'fix' : undefined}><TriangleAlert aria-hidden="true" /><span><strong>{f.level === 'fix' ? 'Fix before approving: ' : 'Check: '}</strong>{f.text}</span></li>)}</ul> : null}
          {!week.finalWeek && <Suggest doc={doc} item={item} />}
          <Tabs label="Item sections" value={tab} onChange={setTab} items={[{ id: 'brief', label: 'Description' }, { id: 'outcomes', label: 'Outcomes', count: item.outcomes.length }, { id: 'competency', label: 'Competency' }, { id: 'sources', label: 'Sources', count: item.sources.length }]} />
          <div style={{ paddingTop: 18 }}>
            {tab === 'brief' && <Brief doc={doc} item={item} week={week.week} />}
            {tab === 'outcomes' && <Outcomes doc={doc} item={item} week={week.week} />}
            {tab === 'competency' && <Competency doc={doc} item={item} />}
            {tab === 'sources' && <Sources doc={doc} item={item} />}
          </div>
        </>
      )}
    </Sheet>
  );
}

const usePatch = (doc: CourseDoc, item: Item) => {
  const act = useApp((s) => s.act);
  return (patch: Partial<Item>) => act(doc.id, 'PATCH', `/outline/item/${encodeURIComponent(item.key)}`, patch);
};

function Title({ doc, item }: { doc: CourseDoc; item: Item }) {
  const patch = usePatch(doc, item); const [v, setV] = useState(item.title);
  useEffect(() => setV(item.title), [item.title]);
  return <><label htmlFor="item-title" className="sr-only">Title</label><textarea id="item-title" className="title-input" rows={2} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v.trim() && v !== item.title && patch({ title: v })} /></>;
}

function useAskAbout(doc: CourseDoc, item: Item, week: number) {
  const { setScope, setAssistantOpen } = useApp();
  return (suffix = '', label = '') => { setScope(`outline/item/${item.key}${suffix}`, `Week ${week} › ${item.title}${label ? ` › ${label}` : ''}`); setAssistantOpen(true); void doc; };
}

function Brief({ doc, item, week }: { doc: CourseDoc; item: Item; week: number }) {
  const patch = usePatch(doc, item); const act = useApp((s) => s.act); const ask = useAskAbout(doc, item, week);
  const [d, setD] = useState(item.description); const [m, setM] = useState(String(item.minutes));
  useEffect(() => { setD(item.description); setM(String(item.minutes)); }, [item.description, item.minutes]);
  return (
    <div className="stack" style={{ gap: 16 }}>
      <Role doc={doc} item={item} week={week} />
      <div className="field">
        <div className="row" style={{ justifyContent: 'space-between' }}><label htmlFor="desc">What this item must cover</label><button className="btn btn--sm btn--ghost" onClick={() => ask()}><Sparkles />Ask the assistant</button></div>
        <textarea id="desc" className="textarea" rows={9} value={d} onChange={(e) => setD(e.target.value)} onBlur={() => d !== item.description && patch({ description: d })} />
        <span className="field-hint">The assistant writes the full item later from this, the outcomes and the sources.</span>
      </div>
      <div className="form-grid">
        <div className="field"><label htmlFor="wk">Week</label>
          <select id="wk" className="select" value={week} onChange={(e) => act(doc.id, 'POST', '/outline/move', { key: item.key, week: Number(e.target.value), index: 99 })}>
            {doc.outline!.weeks.filter((w) => !w.finalWeek).map((w) => <option key={w.week} value={w.week}>Week {w.week}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="mn">Student time (minutes)</label><input id="mn" className="input tabular" inputMode="numeric" value={m} onChange={(e) => setM(e.target.value)} onBlur={() => Number(m) !== item.minutes && patch({ minutes: Math.max(5, Number(m) || 5) })} /></div>
      </div>
    </div>
  );
}

/** The item's job in the week and the core concepts it serves (brief 07). Only for weeks planned with core concepts. */
function Role({ doc, item, week }: { doc: CourseDoc; item: Item; week: number }) {
  const patch = usePatch(doc, item);
  const w = doc.outline?.weeks.find((x) => x.week === week);
  const jobs = JOBS[item.type] ?? [];
  if (!w || w.finalWeek || !jobs.length) return null;
  const job = jobOf(item);
  const concepts = w.coreConcepts ?? [];
  const mine = item.concepts?.length ? item.concepts : ['week_overview', 'reading_material', 'glossary', 'interactive_quiz'].includes(item.type) ? concepts.map((c) => c.id) : [];
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="form-grid">
        <div className="field"><label htmlFor="job">Job in the week</label>
          <select id="job" className="select" value={job} disabled={jobs.length < 2} onChange={(e) => patch({ job: e.target.value as ItemJob })}>
            {jobs.map((j) => <option key={j} value={j}>{JOB_LABEL[j]}</option>)}
          </select>
          {!item.job && <span className="field-hint">Planned before items had jobs: this is the usual job of this kind of item.</span>}
        </div>
        {item.type === 'interactive_poll' && (
          <div className="field"><label htmlFor="pos">When students take the poll</label>
            <select id="pos" className="select" value={pollPosition(item)} onChange={(e) => patch({ position: e.target.value as 'before' | 'after' })}>
              <option value="before">Before the reading (warm-up)</option><option value="after">After the videos</option>
            </select>
          </div>
        )}
        {item.type === 'discussion_forum' && (
          <label className="row" style={{ gap: 8, alignSelf: 'end' }}><input type="checkbox" checked={!!item.followsPoll} onChange={(e) => patch({ followsPoll: e.target.checked })} />Builds on this week's poll</label>
        )}
      </div>
      {concepts.length > 0 && (
        <fieldset className="pf" style={{ padding: 14 }}><legend>Core concepts it serves</legend>
          <div className="row-wrap" style={{ gap: 6 }}>
            {concepts.map((c) => {
              const on = mine.includes(c.id);
              return <button key={c.id} className="chip chip--lg toggle-chip" aria-pressed={on} onClick={() => patch({ concepts: on ? mine.filter((x) => x !== c.id) : [...mine, c.id] })}>{c.name}{c.en ? <em style={{ marginLeft: 4 }}>({c.en})</em> : null}</button>;
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}

function Outcomes({ doc, item, week }: { doc: CourseDoc; item: Item; week: number }) {
  const patch = usePatch(doc, item); const ask = useAskAbout(doc, item, week);
  const [g, setG] = useState(item.outcomes);
  useEffect(() => setG(item.outcomes), [item.outcomes]);
  const lvl = BLOOM_ORDER.indexOf(item.bloom) + 1;
  const save = (n: string[]) => { setG(n); patch({ outcomes: n }); };
  return (
    <div className="stack" style={{ gap: 10 }}>
      <p className="secondary" style={{ fontSize: 'var(--t-ui)' }}>After this item, students can… <span className="muted">(item level: {item.bloom})</span></p>
      <ol className="goals">
        {g.map((o, i) => {
          const v = verbLevel(o); const off = v !== null && Math.abs(v - lvl) >= 2;
          return (
            <li key={i} className="goal" data-off={off || undefined}>
              <span className="goal-n tabular">{i + 1}</span>
              <div className="grow">
                <label htmlFor={`o${i}`} className="sr-only">Outcome {i + 1}</label>
                <textarea id={`o${i}`} className="goal-input" rows={2} value={o} onChange={(e) => setG(g.map((x, k) => (k === i ? e.target.value : x)))} onBlur={() => g[i] !== item.outcomes[i] && patch({ outcomes: g })} />
                {off && <div className="row-wrap" style={{ gap: 6, marginTop: 6 }}><span className="chip" data-tone="warning"><TriangleAlert />Verb is “{BLOOM_ORDER[v! - 1]}” level</span><button className="btn btn--sm btn--ghost" onClick={() => ask(`/outcome/${i}`, `outcome ${i + 1}`)}><Sparkles />Ask for a fix</button></div>}
              </div>
              <div className="goal-tools">
                <Tip label="Ask the assistant"><button className="icon-btn icon-btn--sm" aria-label={`Ask about outcome ${i + 1}`} onClick={() => ask(`/outcome/${i}`, `outcome ${i + 1}`)}><Sparkles /></button></Tip>
                <Tip label="Move up"><button className="icon-btn icon-btn--sm" aria-label="Move up" disabled={i === 0} onClick={() => { const n = [...g]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; save(n); }}><ArrowUp /></button></Tip>
                <Tip label="Move down"><button className="icon-btn icon-btn--sm" aria-label="Move down" disabled={i === g.length - 1} onClick={() => { const n = [...g]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; save(n); }}><ArrowDown /></button></Tip>
                <Tip label="Delete"><button className="icon-btn icon-btn--sm" aria-label={`Delete outcome ${i + 1}`} onClick={() => save(g.filter((_, k) => k !== i))}><Trash2 /></button></Tip>
              </div>
            </li>
          );
        })}
      </ol>
      <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => setG([...g, ''])}><Plus />Add an outcome</button>
    </div>
  );
}

function Competency({ doc, item }: { doc: CourseDoc; item: Item }) {
  const patch = usePatch(doc, item); const comps = doc.design?.competencies ?? [];
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="form-grid">
        <div className="field"><label htmlFor="bl">Bloom level</label><select id="bl" className="select" value={item.bloom} onChange={(e) => patch({ bloom: e.target.value as Bloom })}>{BLOOM_ORDER.map((b) => <option key={b}>{b}</option>)}</select></div>
        <div className="field"><label htmlFor="cp">Subject outcome (CPMK)</label><select id="cp" className="select" value={item.cpmk} onChange={(e) => patch({ cpmk: e.target.value })}>{doc.design?.cpmk.map((c) => <option key={c.id} value={c.id}>{c.id.replace('-', ' ')}</option>)}</select></div>
        <div className="field span-2"><label htmlFor="mc">Main competency</label><select id="mc" className="select" value={item.mainCompetency} onChange={(e) => patch({ mainCompetency: e.target.value })}>{comps.map((c) => <optgroup key={c.id} label={c.title}>{c.subs.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</optgroup>)}</select></div>
      </div>
      <fieldset className="pf" style={{ padding: 14 }}><legend>Also practises</legend>
        <div className="row-wrap" style={{ gap: 6 }}>
          {comps.flatMap((c) => c.subs).filter((s) => s.id !== item.mainCompetency).map((s) => {
            const on = item.alsoCompetencies.includes(s.id);
            return <button key={s.id} className="chip chip--lg toggle-chip" aria-pressed={on} onClick={() => patch({ alsoCompetencies: on ? item.alsoCompetencies.filter((x) => x !== s.id) : [...item.alsoCompetencies, s.id] })}>{s.title}</button>;
          })}
        </div>
      </fieldset>
    </div>
  );
}

function Sources({ doc, item }: { doc: CourseDoc; item: Item }) {
  const patch = usePatch(doc, item);
  const usable = doc.sources.filter(citeable);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="secondary" style={{ fontSize: 'var(--t-ui)' }}>Tick the files the assistant should use when it writes this item. Link lists, notes and answer keys are not listed: they are never quoted to students.</p>
      {usable.map((s) => {
        const on = item.sources.includes(s.id);
        return (
          <label key={s.id} className="src-pick" data-on={on || undefined}>
            <input type="checkbox" checked={on} onChange={() => patch({ sources: on ? item.sources.filter((x) => x !== s.id) : [...item.sources, s.id] })} />
            <BookOpen aria-hidden="true" /><span className="grow">{s.title}</span>
          </label>
        );
      })}
    </div>
  );
}

function Footer({ doc, item, week, finalWeek, onClose, onFinal }: { doc: CourseDoc; item: Item; week: number; finalWeek: boolean; onClose: () => void; onFinal?: () => void }) {
  const act = useApp((s) => s.act); const base = useCourseBase();
  const b = itemTypeDef(item.type).builder;
  const where = b === 'videos' ? 'Open the video' : b === 'assessment' ? 'Open the quiz' : 'Open the written item';
  return (
    <>
      {!finalWeek && <button className="btn btn--ghost" style={{ color: 'var(--c-danger)' }} onClick={() => { act(doc.id, 'DELETE', `/outline/item/${encodeURIComponent(item.key)}`, undefined, 'Item removed. Use Undo to bring it back.'); onClose(); }}><Trash2 />Remove</button>}
      {finalWeek && <button className="btn btn--ghost" style={{ color: 'var(--c-danger)' }} onClick={() => { act(doc.id, 'PATCH', `/final/${item.type}`, { selected: false }, 'Part switched off. Give its points to another part (Final assessment parts).'); onClose(); }}><Trash2 />Switch this part off</button>}
      {finalWeek && onFinal && <button className="btn btn--ghost" onClick={() => { onClose(); onFinal(); }}><SlidersHorizontal />All final parts</button>}
      <span className="spacer" />
      {doc.outline?.approved && <Link to={`${base}/${itemBuilderPath(item.key, item.type, week, finalWeek)}`} className="btn">{where}<ArrowRight /></Link>}
      <button className="btn btn--primary" onClick={onClose}>Done</button>
    </>
  );
}

/** For a new (or thin) item: the AI suggests what it could be; nothing changes until the lecturer presses "Use this". */
function Suggest({ doc, item }: { doc: CourseDoc; item: Item }) {
  const act = useApp((s) => s.act);
  const [busy, setBusy] = useState(false);
  const sg = doc.outline?.itemSuggestions?.[item.key];
  const thin = /^new (item|video)$/i.test(item.title.trim()) || !item.description.trim() || !item.outcomes.length;
  const path = `/outline/item/${encodeURIComponent(item.key)}`;
  const ask = async () => { setBusy(true); await act(doc.id, 'POST', `${path}/suggest`); setBusy(false); };
  const sub = (id: string) => subTitle(doc, id);
  if (sg) return (
    <div className="sugg-box" style={{ marginBottom: 14 }} role="status">
      <strong>The AI suggests</strong>
      <dl>
        <dt>Title</dt><dd>{sg.title}</dd>
        <dt>Covers</dt><dd>{sg.description}</dd>
        {sg.look && <><dt>How it looks</dt><dd>{sg.look}</dd></>}
        <dt>Outcomes</dt><dd>{sg.outcomes.join(' · ')}</dd>
        <dt>Level · time</dt><dd>{sg.bloom} · {sg.minutes} min</dd>
        <dt>Competency</dt><dd>{sub(sg.mainCompetency)}{sg.alsoCompetencies.length ? ` (also ${sg.alsoCompetencies.map(sub).join(', ')})` : ''}</dd>
        <dt>Sources</dt><dd>{sg.sources.map((id) => doc.sources.find((x) => x.id === id)?.title ?? id).join('; ') || 'none fitted'}</dd>
        {sg.why && <><dt>Why</dt><dd>{sg.why}</dd></>}
      </dl>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn btn--sm btn--primary" onClick={() => act(doc.id, 'POST', `${path}/use-suggestion`, undefined, 'Suggestion used. You can still change every field.')}><Check />Use this</button>
        <button className="btn btn--sm" disabled={busy} onClick={ask}>{busy ? <Loader2 className="spin" /> : <Wand2 />}Suggest another</button>
        <button className="btn btn--sm btn--ghost" onClick={() => act(doc.id, 'POST', `${path}/drop-suggestion`)}>Dismiss</button>
      </div>
    </div>
  );
  return (
    <div className="row" style={{ gap: 10, marginBottom: 14, padding: '10px 12px', borderRadius: 12, background: thin ? 'var(--c-surface-ice)' : 'var(--c-surface-2)' }}>
      <Wand2 aria-hidden="true" style={{ width: 18, color: 'var(--c-accent-text)', flex: 'none' }} />
      <span className="grow" style={{ fontSize: 13.5 }}>{thin ? <><strong>Not sure what to put here?</strong> The AI can suggest a title, what it covers, outcomes, level, time and sources{item.type === 'video_lecture' ? ', and how the video could look' : ''}, from this week and your files.</> : 'Let the AI suggest a sharper version of this item (you choose whether to use it).'}</span>
      <button className={`btn btn--sm${thin ? ' btn--primary' : ''}`} disabled={busy} onClick={ask}>{busy ? <Loader2 className="spin" /> : <Sparkles />}{busy ? 'Thinking…' : 'Suggest with AI'}</button>
    </div>
  );
}
