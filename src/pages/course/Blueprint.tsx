import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, ChevronDown, GraduationCap, Loader2, Plus, RefreshCw, Scale, ShieldAlert, Sparkles, Target, Trash2, TriangleAlert, Wand2 } from 'lucide-react';
import { Empty, Modal, Page, Segmented, Tabs, Tip, ease } from '../../components/ui';
import { NotesForAI } from '../../components/guide/NotesForAI';
import { LockedStep, StepFooter, StepHead, useCourse } from '../../components/guide/StepGuide';
import type { CourseDoc } from '../../../shared/course.ts';
import { journey } from '../../../shared/journey.ts';
import { isBusy, useApp } from '../../store/app';
import { EditText, ErrorNote, Working, lastError, useScope } from './common';

type Tab = 'competency' | 'outcomes' | 'choices' | 'rules';
const BLOOMS = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];

/** Weeks of the outline that teach a competency part (main focus or also). */
function weeksOf(doc: CourseDoc, subId: string) {
  return (doc.outline?.weeks ?? []).filter((w) => !w.finalWeek && w.items.some((i) => i.mainCompetency === subId || i.alsoCompetencies.includes(subId))).map((w) => w.week);
}

export function Blueprint() {
  useScope('blueprint', 'Course blueprint');
  const doc = useCourse(); const { act, setScope, setAssistantOpen } = useApp();
  const [params, setParams] = useSearchParams();
  const [openC, setOpenC] = useState<string | null>(null);
  const [draftOpen, setDraftOpen] = useState(false);
  const [opt, setOpt] = useState({ count: 'auto', parts: '3', notes: '' });
  const [thinking, setThinking] = useState<string | null>(null);
  if (!doc) return null;
  const st = journey(doc).blueprint;
  if (st.state === 'locked') return <Page><StepHead stepId="blueprint" /><LockedStep stepId="blueprint" /></Page>;
  const d = doc.design; const busy = isBusy(doc, 'design');
  const open = d?.choices.filter((c) => !c.decided).length ?? 0;
  const tab = (params.get('tab') as Tab) || (open ? 'choices' : 'competency');
  /** Drafting first asks how many competencies and for the lecturer's notes (all optional). */
  const draft = () => { setOpt({ count: d ? String(d.competencies.length) : 'auto', parts: '3', notes: doc.aiNotes?.design ?? '' }); setDraftOpen(true); };
  const runDraft = async () => { setDraftOpen(false); await act(doc.id, 'POST', '/design/generate', { count: opt.count === 'auto' ? undefined : Number(opt.count), parts: Number(opt.parts), notes: opt.notes }); };
  const suggestParts = async (cid: string) => { setThinking(cid); await act(doc.id, 'POST', `/design/competency/${cid}/suggest-parts`); setThinking(null); };
  const save = (target: string, id: string, field: string) => (value: string | number) => act(doc.id, 'PATCH', '/design', { target, id, field, value }, 'Saved');
  /** Hand exactly this part to the assistant (it shows in the chat box). */
  const ask = (scope: string, label: string) => { setScope(scope, label); setAssistantOpen(true); };
  const Ask = ({ scope, label }: { scope: string; label: string }) => (
    <Tip label="Ask the assistant about this"><button className="icon-btn icon-btn--sm bp-ask" aria-label={`Ask the assistant about ${label}`} onClick={(e) => { e.stopPropagation(); ask(scope, label); }}><Sparkles /></button></Tip>
  );
  const weightSum = d?.competencies.reduce((s, c) => s + c.weight, 0) ?? 100;

  return (
    <Page>
      <StepHead stepId="blueprint" mark="blueprint" actions={d && <button className="btn" disabled={busy} title={busy ? 'Wait until the draft is ready' : 'Replace the blueprint with a new draft'} onClick={draft}><RefreshCw className={busy ? 'spin' : undefined} />Draft again</button>} />
      <Working doc={doc} kind="design" title="Drafting the blueprint from your curriculum document" />
      <ErrorNote text={lastError(doc, 'design')} />
      {!d && !busy && (
        <div className="card"><Empty icon={<Wand2 />} title="Ready to draft" body="The assistant reads your curriculum document and other files, then drafts learning outcomes and competency areas with weights." action={<button className="btn btn--accent btn--lg" onClick={draft}><Wand2 />Draft the blueprint</button>} /></div>
      )}
      {d && (
        <>
          <div className="bp-hint"><span>Click any text to change it. Use <Sparkles aria-hidden="true" className="inline-ic" /> to ask the assistant about one part; it then works on exactly that part.</span></div>
          <div className="summary-box bp-summary">
            <EditText value={d.summary} multiline label="Blueprint summary" onSave={save('summary', '', 'text')} />
            <Ask scope="blueprint" label="Blueprint summary" />
          </div>
          <Tabs label="Blueprint sections" value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} items={[
            { id: 'competency', label: 'Competencies', icon: <Target aria-hidden="true" />, count: d.competencies.length },
            { id: 'outcomes', label: 'Outcomes', icon: <GraduationCap aria-hidden="true" />, count: d.clo.length + d.cpmk.length },
            { id: 'choices', label: open ? `Choices (${open} open)` : 'Choices', icon: <Scale aria-hidden="true" /> },
            { id: 'rules', label: 'Facts to get right', icon: <ShieldAlert aria-hidden="true" />, count: d.rules.length },
          ]} />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15, ease }} style={{ marginTop: 20 }}>
              {tab === 'competency' && (
                <div className="comp-grid">
                  <div className="comp-tools">
                    <span className="secondary" style={{ fontSize: 'var(--t-ui)' }}>{d.competencies.length} competencies, {d.competencies.reduce((s, c) => s + c.subs.length, 0)} parts.</span>
                    <span className="spacer" />
                    <button className="btn btn--sm" onClick={() => act(doc.id, 'POST', '/design/competency', undefined, 'Competency added. Give it a name and parts.')}><Plus />Add a competency</button>
                    <button className="btn btn--sm btn--ghost" title="Give every competency the same weight (parts share their competency's weight)" onClick={() => act(doc.id, 'POST', '/design/balance', undefined, 'Weights evened out')}><Scale />Even out the weights</button>
                    <button className="btn btn--sm btn--ghost" onClick={() => { setScope('blueprint', 'Course blueprint'); setAssistantOpen(true); }}><Sparkles />Ask the assistant to change them</button>
                  </div>
                  {Math.abs(weightSum - 100) > 0.5 && <p className="callout" data-tone="warning"><TriangleAlert aria-hidden="true" /><span>The competency weights add up to {Math.round(weightSum * 10) / 10}%, not 100%. Change a weight, or press “Even out the weights”.</span></p>}
                  {d.competencies.map((c) => {
                    const isOpen = openC === c.id;
                    return (
                      <div key={c.id} className="comp card" data-open={isOpen || undefined}>
                        <div className="comp-head">
                          <span className="domain-weight tabular"><EditText value={String(c.weight)} label={`Weight of ${c.title}`} number suffix="%" onSave={(v) => save('competency', c.id, 'weight')(Number(v))} /></span>
                          <span className="grow" style={{ textAlign: 'start', minWidth: 0 }}>
                            <strong className="domain-title"><EditText value={c.title} label="Competency name" onSave={save('competency', c.id, 'title')} /></strong>
                          </span>
                          <Ask scope={`blueprint/competency/${c.id}`} label={`Competency “${c.title}”`} />
                          {d.competencies.length > 1 && <Tip label="Remove this competency"><button className="icon-btn icon-btn--sm" aria-label={`Remove the competency ${c.title}`} onClick={() => { if (window.confirm(`Remove the competency “${c.title}” and its ${c.subs.length} parts? Items that taught them move to another part.`)) act(doc.id, 'DELETE', `/design/competency/${c.id}`, undefined, 'Competency removed'); }}><Trash2 /></button></Tip>}
                          <button className="icon-btn" aria-expanded={isOpen} aria-label={isOpen ? `Hide the parts of ${c.title}` : `Show the ${c.subs.length} parts of ${c.title}`} onClick={() => setOpenC(isOpen ? null : c.id)}>
                            <ChevronDown aria-hidden="true" style={{ rotate: isOpen ? '180deg' : '0deg', transition: 'rotate 200ms' }} />
                          </button>
                        </div>
                        <div className="comp-desc domain-desc"><EditText value={c.description} multiline label="What this competency means" onSave={save('competency', c.id, 'description')} /></div>
                        {c.renamedFrom && !c.partsSuggestion && (
                          <div className="stale-note" role="status"><TriangleAlert aria-hidden="true" /><span className="grow">You changed this competency{c.renamedFrom !== c.title ? <> (it was “{c.renamedFrom}”)</> : ''}. Its {c.subs.length} parts may still describe the old meaning.</span>
                            <button className="btn btn--sm btn--primary" disabled={thinking === c.id} onClick={() => suggestParts(c.id)}>{thinking === c.id ? <Loader2 className="spin" /> : <Wand2 />}{thinking === c.id ? 'Suggesting…' : 'Suggest new parts'}</button>
                            <button className="btn btn--sm btn--ghost" onClick={() => act(doc.id, 'POST', `/design/competency/${c.id}/parts-ok`)}>They still fit</button></div>
                        )}
                        {c.partsSuggestion && (
                          <div className="sugg-box" style={{ marginTop: 8 }}>
                            <strong>Suggested parts for “{c.title}”</strong>
                            <ol style={{ margin: 0, paddingLeft: 18 }}>{c.partsSuggestion.parts.map((p, i) => <li key={i}><strong>{p.title}</strong> <span className="chip" style={{ height: 20 }}>{p.bloom}</span><br /><span className="muted">{p.indicator}</span></li>)}</ol>
                            {c.partsSuggestion.why && <span className="muted">Why: {c.partsSuggestion.why}</span>}
                            <div className="row" style={{ gap: 8 }}><button className="btn btn--sm btn--primary" onClick={() => act(doc.id, 'POST', `/design/competency/${c.id}/use-parts`, undefined, 'New parts in use')}><Check />Use these parts</button><button className="btn btn--sm btn--ghost" onClick={() => act(doc.id, 'POST', `/design/competency/${c.id}/parts-ok`)}>Keep my parts</button></div>
                          </div>
                        )}
                        {!isOpen && <button className="comp-more" onClick={() => setOpenC(c.id)}>{c.subs.length} parts{doc.outline ? ` · taught in weeks ${[...new Set(c.subs.flatMap((s) => weeksOf(doc, s.id)))].sort((a, b) => a - b).join(', ') || '—'}` : ''}</button>}
                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.ul className="subs subs--tight" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                              {c.subs.map((s) => {
                                const wk = weeksOf(doc, s.id);
                                return (
                                  <li key={s.id} className="sub">
                                    <div className="sub-top">
                                      <strong className="grow"><EditText value={s.title} label="Part name" onSave={save('sub', s.id, 'title')} /></strong>
                                      <select className="chip-select" aria-label={`Thinking level of ${s.title}`} value={s.bloom} onChange={(e) => save('sub', s.id, 'bloom')(e.target.value)}>{BLOOMS.map((b) => <option key={b}>{b}</option>)}</select>
                                      <span className="chip tabular"><EditText value={String(s.weight)} number suffix="%" label={`Weight of ${s.title}`} onSave={(v) => save('sub', s.id, 'weight')(Number(v))} /></span>
                                      <Ask scope={`blueprint/sub/${s.id}`} label={`Competency part “${s.title}”`} />
                                      {c.subs.length > 1 && <Tip label="Remove this part"><button className="icon-btn icon-btn--sm" aria-label={`Remove the part ${s.title}`} onClick={() => { if (window.confirm(`Remove the part “${s.title}”? Items that taught it move to another part of “${c.title}”.`)) act(doc.id, 'DELETE', `/design/part/${s.id}`, undefined, 'Part removed'); }}><Trash2 /></button></Tip>}
                                    </div>
                                    <div className="sub-text"><span className="sub-l">Students show it by</span><EditText value={s.indicator} multiline label="How students show it" onSave={save('sub', s.id, 'indicator')} /></div>
                                    <div className="sub-text sub-fail"><ShieldAlert aria-hidden="true" /><span className="sub-l">Where students struggle</span><EditText value={s.struggling ?? ''} multiline placeholder="Add a common difficulty" label="Where students struggle" onSave={save('sub', s.id, 'struggling')} /></div>
                                    {doc.outline && <div className="sub-weeks">{wk.length ? <>Taught in {wk.map((n) => <span key={n} className="chip">Week {n}</span>)}</> : <span className="field-error">Not taught in any week yet</span>}</div>}
                                  </li>
                                );
                              })}
                              <li><div className="row" style={{ gap: 8 }}><button className="btn btn--sm" onClick={() => act(doc.id, 'POST', `/design/competency/${c.id}/part`, undefined, 'Part added. Give it a name.')}><Plus />Add a part</button><button className="btn btn--sm btn--ghost" disabled={thinking === c.id} onClick={() => suggestParts(c.id)}>{thinking === c.id ? <Loader2 className="spin" /> : <Wand2 />}Suggest parts with AI</button></div></li>
                            </motion.ul>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                  {d.notes.length > 0 && <p className="muted" style={{ fontSize: 12 }}>{d.notes.join(' ')}</p>}
                </div>
              )}
              {tab === 'outcomes' && (
                <div className="outcome-grid">
                  <section><h3 className="sub-h">Course outcomes (CLO)</h3><ol className="clo-list">{d.clo.map((c, i) => (
                    <li key={c.id} className="card card--pad">
                      <div className="row" style={{ gap: 8, marginBottom: 6 }}><strong>Outcome {i + 1}</strong><span className="chip">{c.bloom}</span><span className="spacer" /><Ask scope={`blueprint/clo/${c.id}`} label={`Course outcome ${i + 1}`} /></div>
                      <EditText value={c.text} multiline label={`Course outcome ${i + 1}`} onSave={save('clo', c.id, 'text')} />
                    </li>))}</ol></section>
                  <section><h3 className="sub-h">Subject outcomes (CPMK)</h3><div className="stack">{d.cpmk.map((c, i) => (
                    <div key={c.id} className="card card--pad">
                      <div className="row" style={{ gap: 8 }}><strong>Subject outcome {i + 1}</strong>{c.weeks.length > 0 && <span className="chip">Weeks {c.weeks.join(', ')}</span>}<span className="spacer" /><Ask scope={`blueprint/cpmk/${c.id}`} label={`Subject outcome ${i + 1}`} /></div>
                      <div style={{ marginTop: 6 }}><EditText value={c.text} multiline label={`Subject outcome ${i + 1}`} onSave={save('cpmk', c.id, 'text')} /></div>
                      <p className="cpmk-pass"><Check aria-hidden="true" /><span className="grow"><span className="sub-l">To pass</span><EditText value={c.passing} multiline placeholder="Add what passing looks like" label="What passing looks like" onSave={save('cpmk', c.id, 'passing')} /></span></p>
                    </div>))}</div></section>
                </div>
              )}
              {tab === 'choices' && (
                <div className="stack" style={{ gap: 14 }}>
                  {!d.choices.length && <p className="secondary">Your curriculum document and the standard plan agree. Nothing to choose.</p>}
                  {d.choices.map((c) => (
                    <section key={c.id} className="card card--pad">
                      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, gap: 12 }}><h3 style={{ fontSize: 'var(--t-lg)' }}>{c.topic}</h3>{c.decided ? <span className="chip" data-tone="success"><Check />Decided</span> : <span className="chip" data-tone="accent">Your choice</span>}</div>
                      <div className="choice-grid" role="radiogroup" aria-label={c.topic}>
                        {c.options.map((o) => {
                          const on = c.decided === o.id;
                          return (
                            <button key={o.id} role="radio" aria-checked={on} className="choice" data-on={on || undefined} onClick={() => act(doc.id, 'POST', '/design/choice', { choiceId: c.id, option: o.id })}>
                              <span className="choice-radio" aria-hidden="true">{on && <span className="choice-radio-dot" />}</span>
                              <span className="grow" style={{ textAlign: 'start' }}><strong>{o.label}</strong><span className="choice-text">{o.detail}</span></span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
              {tab === 'rules' && (
                <>
                  <p className="secondary" style={{ marginTop: 0 }}>Facts the materials must get right. The writer follows them in the week shown. Clear a text to remove a fact.</p>
                  <ul className="rule-list">{d.rules.map((r, i) => <li key={`${i}-${r.text.slice(0, 20)}`} className="card"><span className="chip">Week {r.week}</span><span className="grow"><EditText value={r.text} multiline label={`Fact for week ${r.week}`} onSave={save('rule', String(i), 'text')} /></span><Ask scope={`blueprint/rule/${i}`} label={`Fact for week ${r.week}`} /></li>)}</ul>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </>
      )}
      <StepFooter stepId="blueprint" />
      <Modal open={draftOpen} onClose={() => setDraftOpen(false)} title={d ? 'Draft the blueprint again' : 'Draft the blueprint'} width={680}
        footer={<><button className="btn btn--ghost" onClick={() => setDraftOpen(false)}>Cancel</button><button className="btn btn--accent" onClick={runDraft}><Wand2 />{d ? 'Draft again' : 'Draft the blueprint'}</button></>}>
        <div className="stack" style={{ gap: 16 }}>
          <div><strong>What happens</strong>
            <ul className="what-list">
              <li>The assistant reads your curriculum document and the other approved files.</li>
              <li>It drafts the summary, course and subject outcomes, the competencies with their parts and weights, and the facts the materials must get right.</li>
              <li>Takes about a minute (one AI text call).{d ? ' It replaces the current blueprint; your edits to it are not kept.' : ''}</li>
            </ul>
          </div>
          <div className="form-grid">
            <div className="field"><span className="field-label">How many competencies?</span>
              <Segmented label="Number of competencies" value={opt.count} onChange={(v) => setOpt({ ...opt, count: v })} items={[{ id: 'auto', label: 'AI decides' }, ...['3', '4', '5', '6', '7', '8'].map((n) => ({ id: n, label: n }))]} />
              <span className="field-hint">“AI decides” keeps close to your curriculum document (usually 4 to 6).</span></div>
            <div className="field"><span className="field-label">Parts per competency</span>
              <Segmented label="Parts per competency" value={opt.parts} onChange={(v) => setOpt({ ...opt, parts: v })} items={['2', '3', '4', '5'].map((n) => ({ id: n, label: n }))} /></div>
          </div>
          <NotesForAI step="design" value={opt.notes} onChange={(v) => setOpt({ ...opt, notes: v })} />
        </div>
      </Modal>
    </Page>
  );
}
