import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useDroppable, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type DragStartEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowRight, Clock, GripVertical, LayoutGrid, Plus, Quote, RefreshCw, Sparkles, Stamp, Table2, Undo2, Wand2 } from 'lucide-react';
import { Empty, Modal, Page, Segmented, Tip, TypeBadge, ease } from '../../components/ui';
import { LockedStep, StepFooter, StepHead, useCourse, useCourseBase } from '../../components/guide/StepGuide';
import type { CourseDoc, Item, ItemType, Week } from '../../../shared/course.ts';
import { journey } from '../../../shared/journey.ts';
import { isBusy, useApp } from '../../store/app';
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
  if (!doc) return null;
  const st = journey(doc).outline;
  if (st.state === 'locked') return <Page><StepHead stepId="outline" /><LockedStep stepId="outline" /></Page>;
  const o = doc.outline; const busy = isBusy(doc, 'outline');
  const plan = () => act(doc.id, 'POST', '/outline/generate');
  const changed = new Set(o?.changes.map((c) => c.itemKey).filter(Boolean));

  if (!o) return (
    <Page>
      <StepHead stepId="outline" />
      <Working doc={doc} kind="outline" title="Planning the weeks, one week at a time (1 to 2 minutes)" />
      <ErrorNote text={lastError(doc, 'outline')} />
      {!busy && <div className="card"><Empty icon={<Wand2 />} title="Ready to plan the weeks" body="The assistant plans the topic of each week and recommends the items that week needs. Every week has a reading and a quiz; videos, glossary, activities, polls and forums are added only where they help, so weeks differ." action={<button className="btn btn--accent btn--lg" onClick={plan}><Wand2 />Plan the weeks</button>} /></div>}
    </Page>
  );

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
      </div>

      {view === 'board' ? (
        <div className="board-scroll">
          <Board doc={doc} changed={changed}
            onOpen={(it, w) => { setOpenKey(it.key); setScope(`outline/item/${it.key}`, `Week ${w} › ${it.title}`); }}
            onAsk={(it, w) => { setScope(`outline/item/${it.key}`, `Week ${w} › ${it.title}`); setAssistantOpen(true); }}
            onWeek={(w) => { setWeekInfo(w); setScope(`outline/week/${w.week}`, `Week ${w.week} · ${w.title}`); }}
            onAdd={async (w, t) => { const r = await act(doc.id, 'POST', '/outline/item', { week: w, type: t }); const added = r?.outline?.weeks.find((x) => x.week === w)?.items.at(-1); if (added) setOpenKey(added.key); }} />
        </div>
      ) : <div className="matrix-wrap"><Coverage doc={doc} onOpen={setOpenKey} /></div>}

      <div style={{ padding: '0 24px' }}><StepFooter stepId="outline" /></div>
      <ItemEditor doc={doc} itemKey={openKey} onClose={() => setOpenKey(null)} />
      <Modal open={!!weekInfo} onClose={() => setWeekInfo(null)} title={weekInfo ? `Week ${weekInfo.week}: ${weekInfo.title}` : ''} width={660}
        footer={<><button className="btn" onClick={() => { setAssistantOpen(true); setWeekInfo(null); }}><Sparkles />Ask or change this week with the assistant</button><button className="btn btn--primary" onClick={() => setWeekInfo(null)}>Close</button></>}>
        {weekInfo && (
          <div className="stack" style={{ gap: 14 }}>
            <div className="row-wrap"><span className="chip chip--lg" data-tone="warm">{weekInfo.phase}</span><span className="chip chip--lg">{weekInfo.items.reduce((s, i) => s + i.minutes, 0)} of {weekInfo.budget} minutes</span></div>
            {weekInfo.question && <div className="callout" data-tone="accent"><Quote aria-hidden="true" /><span><strong>This week answers:</strong> {weekInfo.question}</span></div>}
            {weekInfo.mixWhy && <div className="callout"><Sparkles aria-hidden="true" /><span><strong>Why these items:</strong> {weekInfo.mixWhy}</span></div>}
            <div><div className="eyebrow">Items ({weekInfo.items.length})</div>
            <ul className="teach-list" style={{ marginTop: 6 }}>{weekInfo.items.map((i) => <li key={i.key}><button className="teach-row" onClick={() => { setWeekInfo(null); setOpenKey(i.key); }}><TypeBadge type={i.type} compact /><span className="grow"><span className="clamp-2">{i.title}</span>{i.why && <span className="teach-why">{i.why}</span>}</span><span className="muted tabular" style={{ fontSize: 12 }}>{i.minutes} min</span><ArrowRight aria-hidden="true" /></button></li>)}</ul></div>
            <WeekMapPanel doc={doc} w={weekInfo} onItem={(k) => { setWeekInfo(null); setOpenKey(k); }} />
          </div>
        )}
      </Modal>
    </main>
  );
}

/* ================================ Board ================================ */

function Board({ doc, changed, onOpen, onAsk, onWeek, onAdd }: {
  doc: CourseDoc; changed: Set<string | undefined>; onOpen: (it: Item, w: number) => void; onAsk: (it: Item, w: number) => void; onWeek: (w: Week) => void; onAdd: (w: number, t: ItemType) => void;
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
        {weeks.map((w, wi) => <Column key={w.week} doc={doc} week={w} index={wi} keys={cols[w.week] ?? []} byKey={byKey} changed={changed} onOpen={onOpen} onAsk={onAsk} onWeek={onWeek} onAdd={onAdd} />)}
      </div>
      <DragOverlay>{activeItem && <Card item={activeItem} overlay />}</DragOverlay>
    </DndContext>
  );
}

function Column({ doc, week, index, keys, byKey, changed, onOpen, onAsk, onWeek, onAdd }: {
  doc: CourseDoc; week: Week; index: number; keys: string[]; byKey: Map<string, Item>; changed: Set<string | undefined>;
  onOpen: (it: Item, w: number) => void; onAsk: (it: Item, w: number) => void; onWeek: (w: Week) => void; onAdd: (w: number, t: ItemType) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `week-${week.week}` });
  const [menu, setMenu] = useState(false);
  const items = keys.map((k) => byKey.get(k)).filter(Boolean) as Item[];
  const used = items.reduce((s, i) => s + i.minutes, 0);
  const ratio = used / (week.budget || 1);
  const tone = week.finalWeek ? 'info' : ratio > 1.02 ? 'danger' : ratio < 0.5 ? 'warning' : 'success';
  const free = week.budget - used;
  return (
    <motion.section className="col" data-over={isOver || undefined} data-final={week.finalWeek || undefined} aria-label={`Week ${week.week}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: index * 0.04, ease }}>
      <button className="col-head" onClick={() => onWeek(week)}>
        <div className="row" style={{ justifyContent: 'space-between' }}><span className="col-week">Week {week.week}</span><span className="chip" data-tone={week.finalWeek ? 'navy' : 'warm'}>{week.finalWeek ? 'Final assessment' : week.phase}</span></div>
        <span className="col-title clamp-3">{week.title}</span>
        <div className="col-load"><div className="meter" data-tone={tone} style={{ height: 6 }} aria-hidden="true"><span style={{ width: `${Math.min(100, ratio * 100)}%` }} /></div><span className="tabular">{used}<span className="muted"> / {week.budget} min</span></span></div>
        {ratio > 1.02 && !week.finalWeek && <span className="col-warn">{used - week.budget} minutes too many</span>}
        {free > 0 && !week.finalWeek && <span className="col-free">{free} min left for independent study</span>}
        {!week.finalWeek && <WeekMapChips doc={doc} w={week} />}
      </button>
      <div ref={setNodeRef} className="col-body">
        <SortableContext items={keys} strategy={verticalListSortingStrategy}>
          {items.map((it) => <Sortable key={it.key} item={it} edited={changed.has(it.key)} onOpen={() => onOpen(it, week.week)} onAsk={() => onAsk(it, week.week)} />)}
        </SortableContext>
        {!items.length && <div className="col-empty">Drop an item here</div>}
      </div>
      {!week.finalWeek && (
        <div className="col-foot" style={{ position: 'relative' }}>
          <button className="btn btn--sm btn--ghost btn--block" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Plus />Add an item</button>
          <AnimatePresence>{menu && (
            <motion.div role="menu" className="popover" style={{ bottom: 40, left: 0, right: 0 }} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {(Object.keys(ITEM_TYPES) as ItemType[]).slice(0, 8).map((t) => { const d = ITEM_TYPES[t]; const Icon = d.icon; return <button key={t} role="menuitem" className="menu-item" onClick={() => { onAdd(week.week, t); setMenu(false); }}><Icon />{d.label}</button>; })}
            </motion.div>)}</AnimatePresence>
        </div>
      )}
    </motion.section>
  );
}

function Sortable({ item, edited, onOpen, onAsk }: { item: Item; edited: boolean; onOpen: () => void; onAsk: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.key });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} data-dragging={isDragging || undefined} className="sortable">
      <Card item={item} edited={edited} onOpen={onOpen} onAsk={onAsk} handle={<button ref={setActivatorNodeRef} className="drag-handle" aria-label={`Move “${item.title}”`} {...attributes} {...listeners}><GripVertical /></button>} />
    </div>
  );
}

function Card({ item, edited, overlay, handle, onOpen, onAsk }: { item: Item; edited?: boolean; overlay?: boolean; handle?: ReactNode; onOpen?: () => void; onAsk?: () => void }) {
  return (
    <article className="item-card" data-overlay={overlay || undefined}>
      <div className="item-top"><TypeBadge type={item.type} /><span className="spacer" />{edited && <Tip label="Changed since the last approval"><span className="edited-dot" /></Tip>}{handle}</div>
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

