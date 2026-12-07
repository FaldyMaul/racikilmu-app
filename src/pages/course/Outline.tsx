import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useDroppable, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type DragStartEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowRight, Clock, Filter, GripVertical, LayoutGrid, Plus, Quote, RefreshCw, SlidersHorizontal, Sparkles, Stamp, Table2, TriangleAlert, Undo2, Wand2 } from 'lucide-react';
import { Empty, Modal, Page, Segmented, Tip, TypeBadge, ease } from '../../components/ui';
import { LockedStep, StepFooter, StepHead, useCourse, useCourseBase } from '../../components/guide/StepGuide';
import type { Check, CoreConcept, CourseDoc, Item, ItemType, Week } from '../../../shared/course.ts';
import { JOB_LABEL, jobOf, plannedWithConcepts, pollPosition } from '../../../shared/outline.ts';
import { journey } from '../../../shared/journey.ts';
import { api, isBusy, useApp } from '../../store/app';
import { NotesForAI } from '../../components/guide/NotesForAI';
import { FinalPartsModal } from './FinalParts';
import { ITEM_TYPES } from '../../domain/pipeline';
import { ErrorNote, Working, lastError, useScope } from './common';
import { ItemEditor, subTitle } from './ItemEditor';
import { WeekMapChips, WeekMapPanel } from './WeekMap';

type View = 'board' | 'matrix';

export function Outline() {
  useScope('outline', 'Step 3 · All weeks');
  const doc = useCourse(); const base = useCourseBase();
  const { act, setScope, setAssistantOpen } = useApp();
  const [view, setView] = useState<View>('board');
  const [params, setParams] = useSearchParams();
  const openKey = params.get('item');
  const setOpenKey = useCallback((k: string | null) => setParams((p) => { const n = new URLSearchParams(p); if (k) n.set('item', k); else n.delete('item'); return n; }, { replace: true }), [setParams]);
  const [weekInfo, setWeekInfo] = useState<Week | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [finalOpen, setFinalOpen] = useState(false);
  const [reviewOnly, setReviewOnly] = useState(false);
  const flags = useFlags(doc);
  if (!doc) return null;
  const st = journey(doc).outline;
  if (st.state === 'locked') return <Page><StepHead stepId="outline" /><LockedStep stepId="outline" /></Page>;
  const o = doc.outline; const busy = isBusy(doc, 'outline');
  /** Planning first shows what will happen and takes the lecturer's notes (optional). */
  const plan = () => { setNotes(doc.aiNotes?.outline ?? ''); setPlanOpen(true); };
  const runPlan = async () => { setPlanOpen(false); await act(doc.id, 'POST', '/outline/generate', { notes }); };
  const changed = new Set(o?.changes.map((c) => c.itemKey).filter(Boolean));
  const picked = doc.final.branches.filter((b) => b.selected);
  const planModal = (
    <Modal open={planOpen} onClose={() => setPlanOpen(false)} title={o ? 'Plan the weeks again' : 'Plan the weeks'} width={680}
      footer={<><button className="btn btn--ghost" onClick={() => setPlanOpen(false)}>Cancel</button><button className="btn btn--accent" onClick={runPlan} disabled={!picked.length} title={picked.length ? undefined : 'Pick the final assessment part first'}><Wand2 />{o ? 'Plan again' : 'Plan the weeks'}</button></>}>
      <div className="stack" style={{ gap: 16 }}>
        <div><strong>What happens</strong>
          <ul className="what-list">
            <li>The assistant gives each week a topic and the question it answers, from your blueprint and curriculum document.</li>
            <li>It chooses the items each week needs: every week has a reading and a quiz; videos, activities, polls and forums only where they help.</li>
            <li>The last week holds only the final assessment. Takes 1 to 2 minutes ({doc.weeksCount} AI text calls).{o ? ' It replaces the current plan; use Undo to go back.' : ''}</li>
          </ul>
        </div>
        <section className="card card--pad" data-tone={picked.length ? undefined : 'warning'} aria-label="Final assessment part">
          <strong>The final assessment: {picked.length ? picked.map((b) => `${b.label} (${b.points} points)`).join(' + ') : 'pick a part first'}</strong>
          <p className="secondary" style={{ margin: '4px 0 8px' }}>Modules 7 to 11 each used one main part worth all {doc.profile.finalPct} points. Week {doc.weeksCount} is planned around the part you pick.</p>
          <button className="btn" type="button" onClick={() => setFinalOpen(true)}>{picked.length ? 'Change the part' : 'Pick the part'}…</button>
        </section>
        <NotesForAI step="outline" value={notes} onChange={setNotes} />
      </div>
    </Modal>
  );

  if (!o) return (
    <Page>
      <StepHead stepId="outline" />
      <Working doc={doc} kind="outline" title="Planning the weeks, one week at a time (1 to 2 minutes)" />
      <ErrorNote text={lastError(doc, 'outline')} />
      {!busy && <div className="card"><Empty icon={<Wand2 />} title="Ready to plan the weeks" body="The assistant plans the topic of each week and recommends the items that week needs. Every week has a reading and a quiz; videos, glossary, activities, polls and forums are added only where they help, so weeks differ. You can add notes and tips for the AI first." action={<button className="btn btn--accent btn--lg" onClick={plan}><Wand2 />Plan the weeks</button>} /></div>}
      {planModal}
      <FinalPartsModal doc={doc} open={finalOpen} onClose={() => setFinalOpen(false)} />
    </Page>
  );
  const flagged = [...flags.byKey.entries()];
  const fixN = flagged.filter(([, f]) => f.some((x) => x.level === 'fix')).length;

  return (
    <main id="main" className="board-page">
      <div className="board-toolbar">
        <StepHead stepId="outline" compact actions={<>
          <button className="btn" disabled={busy} onClick={plan} title="Replace the plan with a new one"><RefreshCw className={busy ? 'spin' : undefined} />Plan again</button>
          <Link to={`${base}/approve`} className={`btn ${o.changes.length || !o.approved ? 'btn--accent' : ''}`}><Stamp />{o.approved ? (o.changes.length ? `Approve ${o.changes.length} change${o.changes.length > 1 ? 's' : ''}` : 'Approved') : 'Go to approval'}</Link>
        </>} />
        <div className="board-toolbar-row">
          <Segmented label="View" value={view} onChange={setView} items={[{ id: 'board', label: 'Weeks', icon: <LayoutGrid aria-hidden="true" /> }, { id: 'matrix', label: 'Competency coverage', icon: <Table2 aria-hidden="true" /> }]} />
          <Tip label="Undo my last change"><button className="icon-btn" aria-label="Undo my last change" onClick={() => act(doc.id, 'POST', '/outline/undo')} disabled={!o.history.length}><Undo2 /></button></Tip>
          <span className="spacer" />
          <span className="board-hint">{view === 'board' ? 'Drag the handle to move a card. Click a card to edit it.' : 'Darker cells: the main focus of an item.'}</span>
        </div>
        <Working doc={doc} kind="outline" title="Planning the weeks again" />
        {flagged.length > 0 && view === 'board' && (
          <div className="review-bar" data-tone={fixN ? 'danger' : undefined} role="status">
            <TriangleAlert aria-hidden="true" />
            <span className="grow"><strong>{flagged.length} item{flagged.length === 1 ? '' : 's'} need{flagged.length === 1 ? 's' : ''} a look before you approve</strong>{fixN ? ` (${fixN} must be fixed)` : ''}: {flags.summary}. They have a coloured border; click one to see why.</span>
            <button className="btn btn--sm" aria-pressed={reviewOnly} onClick={() => setReviewOnly((x) => !x)}><Filter />{reviewOnly ? 'Show all items' : 'Show only these'}</button>
          </div>
        )}
      </div>

      {view === 'board' ? (
        <div className="board-scroll">
          <Board doc={doc} changed={changed} flags={flags.byKey} reviewOnly={reviewOnly} onFinal={() => setFinalOpen(true)}
            onOpen={(it, w) => { setOpenKey(it.key); setScope(`outline/item/${it.key}`, `Week ${w} › ${it.title}`); }}
            onAsk={(it, w) => { setScope(`outline/item/${it.key}`, `Week ${w} › ${it.title}`); setAssistantOpen(true); }}
            onWeek={(w) => { setWeekInfo(w); setScope(`outline/week/${w.week}`, `Week ${w.week} · ${w.title}`); }}
            onAdd={async (w, t) => {
              // a new item takes its place in the week's order (brief 07), so find it by its new key
              const before = new Set(o.weeks.find((x) => x.week === w)?.items.map((i) => i.key));
              const r = await act(doc.id, 'POST', '/outline/item', { week: w, type: t }, `${ITEM_TYPES[t].label} added. Fill it in yourself, or let the AI suggest what it could be.`);
              const added = r?.outline?.weeks.find((x) => x.week === w)?.items.find((i) => !before.has(i.key)); if (added) setOpenKey(added.key);
            }} />
        </div>
      ) : <div className="matrix-wrap"><Coverage doc={doc} onOpen={setOpenKey} /></div>}

      <div style={{ padding: '0 24px' }}><StepFooter stepId="outline" /></div>
      <ItemEditor doc={doc} itemKey={openKey} onClose={() => setOpenKey(null)} flags={openKey ? flags.byKey.get(openKey) : undefined} onFinal={() => setFinalOpen(true)} />
      {planModal}
      <FinalPartsModal doc={doc} open={finalOpen} onClose={() => setFinalOpen(false)} />
      {/* the week as it is now (an edit in the modal shows at once) */}
      <WeekModal doc={doc} w={weekInfo ? o.weeks.find((x) => x.week === weekInfo.week) ?? weekInfo : null} onClose={() => setWeekInfo(null)}
        onItem={(k) => { setWeekInfo(null); setOpenKey(k); }} onAsk={() => { setAssistantOpen(true); setWeekInfo(null); }} />
    </main>
  );
}

function WeekModal({ doc, w, onClose, onItem, onAsk }: { doc: CourseDoc; w: Week | null; onClose: () => void; onItem: (k: string) => void; onAsk: () => void }) {
  return (
    <Modal open={!!w} onClose={onClose} title={w ? `Week ${w.week}: ${w.title}` : ''} width={720}
      footer={<><button className="btn" onClick={onAsk}><Sparkles />Ask or change this week with the assistant</button><button className="btn btn--primary" onClick={onClose}>Close</button></>}>
      {w && (
        <div className="stack" style={{ gap: 14 }}>
          <div className="row-wrap"><span className="chip chip--lg" data-tone="warm">{w.phase}</span><span className="chip chip--lg" title={budgetHelp(doc, w)}>Student time: {w.items.reduce((s, i) => s + i.minutes, 0)} of {w.budget} minutes</span></div>
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>{budgetHelp(doc, w)}</p>
          {w.question && <div className="callout" data-tone="accent"><Quote aria-hidden="true" /><span><strong>This week answers:</strong> {w.question}</span></div>}
          {w.mixWhy && <div className="callout"><Sparkles aria-hidden="true" /><span><strong>Why these items:</strong> {w.mixWhy}</span></div>}
          {!w.finalWeek && <WeekRoles doc={doc} w={w} onItem={onItem} />}
          {!plannedWithConcepts(w) && (
            <div><div className="eyebrow">Items ({w.items.length})</div>
            <ul className="teach-list" style={{ marginTop: 6 }}>{w.items.map((i) => <li key={i.key}><button className="teach-row" onClick={() => onItem(i.key)}><TypeBadge type={i.type} compact /><span className="grow"><span className="clamp-2">{i.title}</span>{i.why && <span className="teach-why">{i.why}</span>}</span><span className="muted tabular" style={{ fontSize: 12 }}>{i.minutes} min</span><ArrowRight aria-hidden="true" /></button></li>)}</ul></div>
          )}
          <WeekMapPanel doc={doc} w={w} onItem={onItem} />
        </div>
      )}
    </Modal>
  );
}

/**
 * The week's role map (brief 07): its 2-3 core concepts, what students should know first, and per item its job and the
 * concepts it serves. A week planned before core concepts existed gets a button to add them.
 */
function WeekRoles({ doc, w, onItem }: { doc: CourseDoc; w: Week; onItem: (k: string) => void }) {
  const act = useApp((s) => s.act);
  const [edit, setEdit] = useState(false);
  const [cs, setCs] = useState<CoreConcept[]>([]);
  const [pre, setPre] = useState('');
  const start = () => {
    setCs(w.coreConcepts?.length ? w.coreConcepts.map((c) => ({ ...c })) : [{ id: '', name: '', oneLine: '' }, { id: '', name: '', oneLine: '' }]);
    setPre((w.prerequisites ?? []).join('\n')); setEdit(true);
  };
  const save = async () => {
    const r = await act(doc.id, 'PATCH', `/outline/week/${w.week}`, { coreConcepts: cs.filter((c) => c.name.trim()), prerequisites: pre.split('\n').map((x) => x.trim()).filter(Boolean) }, 'Week changed. The change waits for approval in step 4.');
    if (r) setEdit(false);
  };
  const setC = (i: number, k: keyof CoreConcept, v: string) => setCs((a) => a.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const concepts = w.coreConcepts ?? [];
  const name = (id: string) => concepts.find((c) => c.id === id)?.name ?? id;
  const ALL: ItemType[] = ['week_overview', 'reading_material', 'glossary', 'interactive_quiz'];
  if (edit) return (
    <fieldset className="pf stack" style={{ padding: 14, gap: 10 }}><legend>Core concepts of the week (2 or 3)</legend>
      {cs.map((c, i) => (
        <div key={i} className="form-grid" style={{ alignItems: 'end' }}>
          <div className="field"><label htmlFor={`kc-n${i}`}>Concept {i + 1}</label><input id={`kc-n${i}`} className="input" value={c.name} onChange={(e) => setC(i, 'name', e.target.value)} /></div>
          <div className="field"><label htmlFor={`kc-e${i}`}>English term (as the video says it)</label><input id={`kc-e${i}`} className="input" value={c.en ?? ''} onChange={(e) => setC(i, 'en', e.target.value)} /></div>
          <div className="field span-2"><label htmlFor={`kc-l${i}`}>In one sentence</label><input id={`kc-l${i}`} className="input" value={c.oneLine} onChange={(e) => setC(i, 'oneLine', e.target.value)} /></div>
        </div>
      ))}
      <div className="row" style={{ gap: 8 }}>
        {cs.length < 3 && <button className="btn btn--sm" onClick={() => setCs((a) => [...a, { id: '', name: '', oneLine: '' }])}><Plus />Add a concept</button>}
        {cs.length > 2 && <button className="btn btn--sm btn--ghost" onClick={() => setCs((a) => a.slice(0, -1))}>Remove the last</button>}
      </div>
      <div className="field"><label htmlFor="kc-pre">What students should know first (one per line, at most 3)</label><textarea id="kc-pre" className="textarea" rows={3} value={pre} onChange={(e) => setPre(e.target.value)} /></div>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn btn--ghost" onClick={() => setEdit(false)}>Cancel</button><button className="btn btn--primary" onClick={save}>Save</button></div>
    </fieldset>
  );
  if (!concepts.length) return (
    <div className="callout"><TriangleAlert aria-hidden="true" /><span className="grow">This week was planned before weeks had core concepts, so its items show their usual job. Add 2 or 3 core concepts to check that every item has its own job.</span><button className="btn btn--sm" onClick={start}><Plus />Add core concepts</button></div>
  );
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><div className="eyebrow">Core concepts</div><button className="btn btn--sm btn--ghost" onClick={start}><SlidersHorizontal />Edit</button></div>
      <ul className="what-list" style={{ margin: 0 }}>{concepts.map((c) => <li key={c.id}><strong>{c.name}</strong>{c.en ? <em> ({c.en})</em> : null}: {c.oneLine}</li>)}</ul>
      {w.prerequisites?.length ? <p className="muted" style={{ margin: 0, fontSize: 13 }}><strong>Know first:</strong> {w.prerequisites.join('; ')}</p> : null}
      <div className="eyebrow">Each item's job ({w.items.length} items)</div>
      <ul className="teach-list" style={{ marginTop: 0 }}>
        {w.items.map((i) => {
          const job = jobOf(i);
          const mine = i.concepts?.length ? i.concepts : ALL.includes(i.type) ? concepts.map((c) => c.id) : [];
          return (
            <li key={i.key}><button className="teach-row" onClick={() => onItem(i.key)}>
              <TypeBadge type={i.type} compact />
              <span className="grow"><span className="clamp-2">{i.title}</span><span className="teach-why">{job ? JOB_LABEL[job] : 'No job'}{mine.length ? ` · ${mine.map(name).join(', ')}` : ''}{i.type === 'interactive_poll' ? ` · ${pollPosition(i) === 'before' ? 'before the reading' : 'after the videos'}` : ''}{i.followsPoll ? ' · builds on the poll' : ''}</span></span>
              <span className="muted tabular" style={{ fontSize: 12 }}>{i.minutes} min</span><ArrowRight aria-hidden="true" />
            </button></li>
          );
        })}
      </ul>
    </div>
  );
}

/** The kinds of item the "Add" menu offers, in the order of a week. */
const ADD_TYPES: ItemType[] = ['week_overview', 'reading_material', 'glossary', 'video_lecture', 'embedded_interactive_app', 'guided_activity', 'discussion_forum', 'interactive_poll', 'interactive_quiz'];

/* ======================= what needs a look (the automatic checks, per item) ======================= */

export interface Flag { level: 'fix' | 'check'; text: string }
const FLAG_TEXT: Record<string, (n: number) => string> = {
  outcomes: () => 'No learning outcomes yet: add what students can do afterwards.',
  bloom: () => 'An outcome’s verb is far above or below the item’s Bloom level: change the verb or the level.',
  sources: () => 'Points to none of your files: tick its sources so the AI writes from them.',
  week8: () => 'A lesson in the final week: move it to an earlier week.',
  // brief 07
  roles: () => 'Does the same job as another item for one core concept, or repeats the app or the poll. Click the week title to see each item’s job.',
  order: () => 'Comes earlier than the usual order of a week (overview, reading, glossary, videos, practice, quiz last). Drag it back if that was not on purpose.',
  forum_weeks: () => 'The course has forums in too many or too few weeks. Keep forums for the weeks with a real trade-off to argue.',
};
const FLAG_SUMMARY: Record<string, string> = {
  bloom: 'with an outcome that does not match their level', sources: 'without a source', outcomes: 'without outcomes', week8: 'lessons in the final week',
  roles: 'doing the same job as another item', order: 'out of the usual order', forum_weeks: 'forums to look at',
};
/** The outline checks (the same ones as step 4), read again whenever the outline changes. */
function useFlags(doc: CourseDoc | undefined) {
  const [checks, setChecks] = useState<Check[]>([]);
  const stamp = doc?.outline ? `${doc.outline.weeks.length}:${doc.updatedAt}` : '';
  useEffect(() => {
    if (!doc?.outline) return;
    const t = window.setTimeout(() => { api<Check[]>('GET', `/courses/${doc.id}/outline/checks`).then(setChecks).catch(() => undefined); }, 400);
    return () => window.clearTimeout(t);
  }, [doc?.id, stamp]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    const byKey = new Map<string, Flag[]>(); const parts: string[] = [];
    for (const c of checks) {
      if (c.level === 'ok' || !c.itemKeys?.length || !FLAG_TEXT[c.id]) continue;
      parts.push(`${c.itemKeys.length} ${FLAG_SUMMARY[c.id] ?? c.name.toLowerCase()}`);
      for (const k of c.itemKeys) byKey.set(k, [...(byKey.get(k) ?? []), { level: c.level as Flag['level'], text: FLAG_TEXT[c.id](c.itemKeys.length) }]);
    }
    return { byKey, summary: parts.join(', ') };
  }, [checks]);
}

/** What the week's minutes mean (the lecturer asked what "/1020 min" is). */
function budgetHelp(doc: CourseDoc, w: Week) {
  const h = Math.round((w.budget / 60) * 10) / 10;
  return w.finalWeek
    ? `The time students spend on the final assessment this week: ${w.budget} minutes (about ${h} hours).`
    : `Student study time for this week: up to ${w.budget} minutes (about ${h} hours) for a ${doc.sks}-credit course over ${doc.weeksCount} weeks, everything included (reading, videos, activities, quiz). The bar shows how much of it the items use; the rest is free for independent study.`;
}

/* ================================ Board ================================ */

function Board({ doc, changed, flags, reviewOnly, onFinal, onOpen, onAsk, onWeek, onAdd }: {
  doc: CourseDoc; changed: Set<string | undefined>; flags: Map<string, Flag[]>; reviewOnly: boolean; onFinal: () => void;
  onOpen: (it: Item, w: number) => void; onAsk: (it: Item, w: number) => void; onWeek: (w: Week) => void; onAdd: (w: number, t: ItemType) => void;
}) {
  const act = useApp((s) => s.act);
  const weeks = doc.outline!.weeks;
  const fromDoc = useMemo(() => Object.fromEntries(weeks.map((w) => [w.week, w.items.map((i) => i.key)])) as Record<number, string[]>, [weeks]);
  const byKey = useMemo(() => { const m = new Map<string, Item>(); weeks.forEach((w) => w.items.forEach((i) => m.set(i.key, i))); return m; }, [weeks]);
  const [cols, setCols] = useState(fromDoc);
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => { if (!active) setCols(fromDoc); }, [fromDoc, active]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const weekOf = (id: string) => (id.startsWith('week-') ? Number(id.slice(5)) : Number(Object.entries(cols).find(([, k]) => k.includes(id))?.[0]));

  const onStart = (e: DragStartEvent) => setActive(String(e.active.id));
  const onOver = (e: DragOverEvent) => {
    const a = String(e.active.id); const ov = e.over ? String(e.over.id) : null; if (!ov) return;
    const from = weekOf(a); const to = weekOf(ov); if (!from || !to || from === to) return;
    setCols((c) => { const dst = [...c[to]]; dst.splice(ov.startsWith('week-') ? dst.length : Math.max(0, dst.indexOf(ov)), 0, a); return { ...c, [from]: c[from].filter((k) => k !== a), [to]: dst }; });
  };
  const onEnd = (e: DragEndEvent) => {
    const a = String(e.active.id); const ov = e.over ? String(e.over.id) : null; const w = weekOf(a);
    if (w && ov) {
      const list = [...cols[w]]; const oldI = list.indexOf(a);
      let newI = ov.startsWith('week-') ? list.length - 1 : list.indexOf(ov); if (newI < 0) newI = oldI;
      if (fromDoc[w]?.indexOf(a) !== newI || !fromDoc[w]?.includes(a)) act(doc.id, 'POST', '/outline/move', { key: a, week: w, index: newI });
    }
    setActive(null);
  };
  const activeItem = active ? byKey.get(active) : undefined;

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onStart} onDragOver={onOver} onDragEnd={onEnd} onDragCancel={() => { setActive(null); setCols(fromDoc); }}>
      <div className="board">
        {weeks.map((w, wi) => <Column key={w.week} doc={doc} week={w} index={wi} keys={cols[w.week] ?? []} byKey={byKey} changed={changed} flags={flags} reviewOnly={reviewOnly} onFinal={onFinal} onOpen={onOpen} onAsk={onAsk} onWeek={onWeek} onAdd={onAdd} />)}
      </div>
      <DragOverlay>{activeItem && <Card item={activeItem} overlay />}</DragOverlay>
    </DndContext>
  );
}

function Column({ doc, week, index, keys, byKey, changed, flags, reviewOnly, onFinal, onOpen, onAsk, onWeek, onAdd }: {
  doc: CourseDoc; week: Week; index: number; keys: string[]; byKey: Map<string, Item>; changed: Set<string | undefined>; flags: Map<string, Flag[]>; reviewOnly: boolean; onFinal: () => void;
  onOpen: (it: Item, w: number) => void; onAsk: (it: Item, w: number) => void; onWeek: (w: Week) => void; onAdd: (w: number, t: ItemType) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `week-${week.week}` });
  const [menu, setMenu] = useState(false);
  const items = keys.map((k) => byKey.get(k)).filter(Boolean) as Item[];
  const used = items.reduce((s, i) => s + i.minutes, 0);
  const ratio = used / (week.budget || 1);
  const tone = week.finalWeek ? 'info' : ratio > 1.02 ? 'danger' : ratio < 0.5 ? 'warning' : 'success';
  const free = week.budget - used;
  const sel = doc.final.branches.filter((b) => b.selected);
  return (
    <motion.section className="col" data-over={isOver || undefined} data-final={week.finalWeek || undefined} aria-label={`Week ${week.week}`} initial={index < 10 ? { opacity: 0, y: 14 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: index * 0.03, ease }}>
      <button className="col-head" onClick={() => onWeek(week)}>
        <div className="row" style={{ justifyContent: 'space-between' }}><span className="col-week">Week {week.week}</span><span className="chip" data-tone={week.finalWeek ? 'navy' : 'warm'}>{week.finalWeek ? 'Final assessment' : week.phase}</span></div>
        <span className="col-title clamp-3">{week.title}</span>
        <div className="col-load" title={budgetHelp(doc, week)}><div className="meter" data-tone={tone} style={{ height: 6 }} aria-hidden="true"><span style={{ width: `${Math.min(100, ratio * 100)}%` }} /></div><span className="tabular col-time">{used}<span className="muted"> of {week.budget} min</span><span className="info-dot" aria-hidden="true">?</span></span></div>
        <span className="sr-only">{budgetHelp(doc, week)}</span>
        {!week.finalWeek && <span className="col-free" style={{ color: 'var(--c-text-3)' }}>Student study time this week</span>}
        {ratio > 1.02 && !week.finalWeek && <span className="col-warn">{used - week.budget} minutes too many</span>}
        {free > 0 && !week.finalWeek && <span className="col-free">{free} min left for independent study</span>}
        {!week.finalWeek && <WeekMapChips doc={doc} w={week} />}
      </button>
      <div ref={setNodeRef} className="col-body">
        <SortableContext items={keys} strategy={verticalListSortingStrategy}>
          {items.map((it) => <Sortable key={it.key} item={it} edited={changed.has(it.key)} flags={flags.get(it.key)} dim={reviewOnly && !flags.has(it.key)} onOpen={() => onOpen(it, week.week)} onAsk={() => onAsk(it, week.week)} />)}
        </SortableContext>
        {!items.length && <div className="col-empty">{week.finalWeek ? 'No final-assessment part is switched on' : 'Drop an item here'}</div>}
      </div>
      {week.finalWeek && (
        <div className="final-parts">
          <button className="btn btn--sm btn--block" onClick={onFinal}><SlidersHorizontal />Final assessment parts ({sel.length})</button>
          <span className="muted" style={{ fontSize: 11.5, textAlign: 'center' }}>Switch parts on or off, set points and choose what each looks like.</span>
        </div>
      )}
      {!week.finalWeek && (
        <div className="col-foot" style={{ position: 'relative' }}>
          <button className="btn btn--sm btn--ghost btn--block" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Plus />Add an item</button>
          <AnimatePresence>{menu && (
            <motion.div role="menu" className="popover" style={{ bottom: 40, left: 0, right: 0 }} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {ADD_TYPES.filter((t) => t !== 'week_overview' || !week.items.some((i) => i.type === 'week_overview')).map((t) => { const d = ITEM_TYPES[t]; const Icon = d.icon; return <button key={t} role="menuitem" className="menu-item" onClick={() => { onAdd(week.week, t); setMenu(false); }}><Icon />{d.label}</button>; })}
            </motion.div>)}</AnimatePresence>
        </div>
      )}
    </motion.section>
  );
}

function Sortable({ item, edited, flags, dim, onOpen, onAsk }: { item: Item; edited: boolean; flags?: Flag[]; dim?: boolean; onOpen: () => void; onAsk: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.key });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} data-dragging={isDragging || undefined} className="sortable">
      <Card item={item} edited={edited} flags={flags} dim={dim} onOpen={onOpen} onAsk={onAsk} handle={<button ref={setActivatorNodeRef} className="drag-handle" aria-label={`Move “${item.title}”`} {...attributes} {...listeners}><GripVertical /></button>} />
    </div>
  );
}

function Card({ item, edited, flags, dim, overlay, handle, onOpen, onAsk }: { item: Item; edited?: boolean; flags?: Flag[]; dim?: boolean; overlay?: boolean; handle?: ReactNode; onOpen?: () => void; onAsk?: () => void }) {
  const fix = flags?.some((f) => f.level === 'fix');
  return (
    <article className="item-card" data-overlay={overlay || undefined} data-flag={flags?.length ? (fix ? 'fix' : 'check') : undefined} data-dim={dim || undefined}>
      <div className="item-top"><TypeBadge type={item.type} /><span className="spacer" />
        {flags?.length ? <Tip label={flags.map((f) => f.text).join(' ')}><span className="flag-chip" data-tone={fix ? 'fix' : undefined}><TriangleAlert aria-hidden="true" />{fix ? 'Fix' : 'Review'}</span></Tip> : null}
        {edited && <Tip label="Changed since the last approval"><span className="edited-dot" /></Tip>}{handle}</div>
      <button className="item-title stretched" onClick={onOpen} disabled={!onOpen}><span className="clamp-3">{item.title}</span></button>
      <div className="item-meta">
        <span className="row tabular" style={{ gap: 4 }}><Clock aria-hidden="true" />{item.minutes} min</span>
        {item.points > 0 && <span className="tabular">{item.points} pts</span>}
        <span className="chip" style={{ height: 20, padding: '0 7px' }} title="Bloom level">{item.bloom}</span>
        <span className="spacer" />
        {onAsk && <Tip label="Ask the assistant"><button className="icon-btn icon-btn--sm item-ask" aria-label={`Ask the assistant about “${item.title}”`} onClick={onAsk}><Sparkles /></button></Tip>}
      </div>
    </article>
  );
}

function Coverage({ doc, onOpen }: { doc: CourseDoc; onOpen: (k: string) => void }) {
  const weeks = doc.outline!.weeks.filter((w) => !w.finalWeek);
  const [cell, setCell] = useState<{ sub: string; week: number; items: Item[] } | null>(null);
  return (
    <>
      {doc.design!.competencies.map((c) => (
        <div key={c.id} className="table-wrap matrix" style={{ marginBottom: 14 }}>
          <table className="table">
            <thead><tr><th style={{ minWidth: 240 }}>{c.title}</th>{weeks.map((w) => <th key={w.week} style={{ textAlign: 'center' }}>W{w.week}</th>)}</tr></thead>
            <tbody>{c.subs.map((s) => (
              <tr key={s.id}><td>{s.title}</td>{weeks.map((w) => {
                const its = w.items.filter((i) => i.mainCompetency === s.id || i.alsoCompetencies.includes(s.id));
                const main = its.some((i) => i.mainCompetency === s.id);
                return <td key={w.week} style={{ textAlign: 'center', padding: 6 }}>{its.length ? <button className="mx-cell" data-main={main || undefined} aria-label={`${s.title}, week ${w.week}: ${its.length} items`} onClick={() => setCell({ sub: s.id, week: w.week, items: its })}>{its.length}</button> : <span className="muted">–</span>}</td>;
              })}</tr>
            ))}</tbody>
          </table>
        </div>
      ))}
      <Modal open={!!cell} onClose={() => setCell(null)} title={cell ? `${subTitle(doc, cell.sub)} · week ${cell.week}` : ''} footer={<button className="btn btn--primary" onClick={() => setCell(null)}>Close</button>}>
        {cell && <ul className="teach-list">{cell.items.map((i) => <li key={i.key}><button className="teach-row" onClick={() => { setCell(null); onOpen(i.key); }}><TypeBadge type={i.type} compact /><span className="grow">{i.title}</span><ArrowRight aria-hidden="true" /></button></li>)}</ul>}
      </Modal>
    </>
  );
}

