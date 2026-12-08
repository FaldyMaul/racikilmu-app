/**
 * Design tools of the video editor: theme (design system, palette, motion), layout picker,
 * data editors (chart, table, formula, trap), framework and figure pickers, framework register,
 * and the case-simulation dialog.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, BookMarked, Box, ChartColumn, ChartLine, Check, ChevronRight, CircleAlert, Clapperboard, Columns3, Divide, GitFork, Image as ImageIcon, Layers3, ListOrdered, Loader2, Network, Plus, ScanSearch, Sigma, Table2, Trash2, TriangleAlert, Trophy, Wand2, Workflow, X } from 'lucide-react';
import type { CaseLook, ChartData, CourseDoc, Datum, Diagram, FrameworkDoc, Slide, SlideLayout, Theme, VideoDoc, VideoStyle } from '../../../../shared/course.ts';
import { CASE_LOOKS, DEFAULT_THEME, LAYOUT_GROUPS, MOTIONS, PALETTES, SYSTEMS } from '../../../../shared/themes.ts';
import { LookArt } from './LookArt';
import { CasePicker } from './CasePicker';
import { Modal } from '../../../components/ui';
import { isBusy, useApp } from '../../../store/app';
import { parseAmount } from '../../../../shared/numbers.ts';

/* =============================== theme =============================== */

export function ThemePicker({ theme, onChange }: { theme?: Theme; onChange: (t: Theme) => void }) {
  const t = theme ?? DEFAULT_THEME;
  const pal = PALETTES.find((p) => p.id === t.palette) ?? PALETTES[0];
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="sys-grid" role="radiogroup" aria-label="Slide style">
        {SYSTEMS.map((s) => (
          <button key={s.id} role="radio" aria-checked={t.system === s.id} className="sys" data-on={t.system === s.id || undefined} onClick={() => onChange({ ...t, system: s.id })}>
            {s.id === 'atelier' && <span className="pick-rec">Recommended</span>}
            <SystemPreview system={s.id} pal={pal} />
            <b>{s.label}</b><span>{s.what}</span>
          </button>
        ))}
      </div>
      <div className="pal-row" role="radiogroup" aria-label="Colours">
        {PALETTES.map((p) => (
          <button key={p.id} role="radio" aria-checked={t.palette === p.id} className="pal" data-on={t.palette === p.id || undefined} onClick={() => onChange({ ...t, palette: p.id })} title={p.label}>
            <span className="pal-sw"><i style={{ background: p.ink }} /><i style={{ background: p.primary }} /><i style={{ background: p.secondary }} /><i style={{ background: p.accent }} /></span>
            <span>{p.label}</span>
          </button>
        ))}
      </div>
      <div className="seg-line"><span>Movement</span>{MOTIONS.map((m) => <button key={m.id} title={m.what} data-on={t.motion === m.id || undefined} onClick={() => onChange({ ...t, motion: m.id })}>{m.label}</button>)}</div>
    </div>
  );
}

/** Tiny live preview of a design system in the chosen palette. */
function SystemPreview({ system, pal }: { system: Theme['system']; pal: (typeof PALETTES)[number] }) {
  const dark = system === 'midnight';
  const bg = dark ? '#0B1220' : system === 'editorial' ? '#fff' : pal.bg;
  return (
    <span className={`sp sp-${system}`} style={{ background: bg }} aria-hidden="true">
      {system !== 'atelier' && <i className="sp-kick" style={{ background: pal.accent }} />}
      <i className="sp-h" style={{ background: dark ? '#fff' : pal.ink }} />
      {system === 'atelier' && <i className="sp-bar" style={{ background: pal.accent }} />}
      <span className="sp-cards">{[0, 1, 2].map((i) => <i key={i} style={{ background: dark ? 'rgba(255,255,255,.08)' : '#fff', borderTop: system === 'atelier' ? `3px solid ${[pal.primary, pal.accent, pal.secondary][i]}` : `1px solid ${dark ? 'rgba(255,255,255,.15)' : pal.soft}` }}><b style={{ background: i === 1 ? pal.accent : pal.primary }} /></i>)}</span>
      {dark && <i className="sp-glow" style={{ background: `radial-gradient(circle, ${pal.accent}66, transparent 70%)` }} />}
    </span>
  );
}

/* =============================== layouts =============================== */

const LAYOUT_ICON: Partial<Record<SlideLayout, ReactNode>> = {
  chart: <ChartColumn />, statgrid: <Sigma />, flow: <GitFork style={{ rotate: '90deg' }} />, diagram: <Workflow />, hub: <Network />, matrix: <Columns3 />, timeline: <ChartLine />, before_after: <ChevronRight />,
  framework: <BookMarked />, figure: <ImageIcon />, evidence: <ScanSearch />, trap: <TriangleAlert />, race: <Trophy />, world3d: <Box />, formula: <Divide />, table: <Table2 />,
  title: <Layers3 />, bullets: <ListOrdered />, cards: <Columns3 />, compare: <Columns3 />, steps: <ListOrdered />, stat: <Sigma />, quote: <BookMarked />, summary: <Check />,
};

export function LayoutPicker({ value, onPick, caseBlock }: { value: SlideLayout; onPick: (l: SlideLayout) => void; caseBlock: boolean }) {
  const groups = caseBlock ? LAYOUT_GROUPS.filter((g) => g.id === 'case') : LAYOUT_GROUPS.filter((g) => g.id !== 'case');
  return (
    <div className="lay-groups">
      {groups.map((g) => (
        <div key={g.group}>
          <div className="voice-group">{g.group}</div>
          <div className="lay-grid" role="radiogroup" aria-label={g.group}>
            {g.items.map((l) => (
              <button key={l.id} role="radio" aria-checked={value === l.id} className="lay" data-on={value === l.id || undefined} onClick={() => onPick(l.id)} title={l.use}>
                <span className="lay-ic">{LAYOUT_ICON[l.id]}</span><span>{l.label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Starter data when a lecturer switches to a data layout, built only from what the slide already says. */
export function starterFor(layout: SlideLayout, s: Slide): Record<string, unknown> {
  const items = s.items?.length ? s.items : s.bullets.map((b) => ({ icon: 'lightbulb', title: b, text: '' }));
  const needItems = ['bullets', 'cards', 'compare', 'steps', 'summary', 'flow', 'hub', 'matrix', 'timeline', 'before_after'].includes(layout);
  const needChart = ['chart', 'statgrid', 'race', 'world3d', 'evidence'].includes(layout);
  return {
    layout,
    ...(needItems && !s.items?.length ? { items: items.length ? items : [{ icon: 'lightbulb', title: 'First part', text: '' }, { icon: 'target', title: 'Second part', text: '' }] } : {}),
    ...(needChart && !s.chart?.series.length ? { chart: { type: 'bar', unit: '', series: [{ label: 'Value A', value: 0 }, { label: 'Value B', value: 0 }], source: '' } } : {}),
    ...(layout === 'table' && !s.table ? { table: { head: ['Check', 'Question', 'Sign to watch'], rows: [['', '', '']] } } : {}),
    ...(layout === 'formula' && !s.formula ? { formula: { parts: [{ label: 'First value', value: 0 }, { label: 'Second value', value: 0 }], op: '/', result: { label: 'Result', value: 0 } } } : {}),
    ...(layout === 'trap' && !s.trap ? { trap: { myth: 'The tempting wrong idea', reality: 'What the numbers show' } } : {}),
    // connections: the slide's own parts, joined in order (the lecturer then labels or changes the arrows)
    ...(layout === 'diagram' && !s.diagram ? { diagram: { nodes: (items.length >= 2 ? items : [{ icon: 'lightbulb', title: 'First idea', text: '' }, { icon: 'target', title: 'Second idea', text: '' }]).slice(0, 6).map((x, i) => ({ id: `n${i + 1}`, label: x.title, icon: x.icon, ...(x.text ? { note: x.text } : {}) })), edges: (items.length >= 2 ? items : [0, 1]).slice(1, 6).map((_, i) => ({ from: `n${i + 1}`, to: `n${i + 2}` })) } } : {}),
  };
}

/** The look of a worked example (motion graphics, 3D world, block world, whiteboard). */
export function CaseLookPicker({ value, onPick, compact }: { value: CaseLook; onPick: (l: CaseLook) => void; compact?: boolean }) {
  return (
    <div className={`look-grid${compact ? ' compact' : ''}`} role="radiogroup" aria-label="Look of the worked example">
      {CASE_LOOKS.map((l) => (
        <button key={l.id} role="radio" aria-checked={value === l.id} className="look-pick" data-on={value === l.id || undefined} onClick={() => onPick(l.id)} title={`${l.what} ${l.best}`}>
          <LookArt look={l.id} /><b>{l.label}</b>{!compact && <span>{l.what}</span>}
        </button>
      ))}
    </div>
  );
}

/** Ideas (boxes) and arrows between them, for the Connections look. */
export function DiagramEditor({ diagram, onSave }: { diagram?: Diagram; onSave: (d: Diagram) => void }) {
  const [d, setD] = useState<Diagram>(diagram ?? { nodes: [], edges: [] });
  useEffect(() => { setD(diagram ?? { nodes: [], edges: [] }); }, [diagram]);
  const save = (next: Diagram) => { setD(next); onSave(next); };
  const nextId = () => { let i = d.nodes.length + 1; while (d.nodes.some((x) => x.id === `n${i}`)) i++; return `n${i}`; };
  const name = (id: string) => d.nodes.find((x) => x.id === id)?.label || id;
  return (
    <div className="diag-ed">
      <div className="fld-l">Ideas (boxes)</div>
      {d.nodes.map((nd, i) => (
        <div key={nd.id} className="diag-row">
          <span className="diag-n tabular">{i + 1}</span>
          <div className="grow stack" style={{ gap: 4 }}>
            <input className="input input--sm" aria-label={`Idea ${i + 1}`} value={nd.label} onChange={(e) => setD({ ...d, nodes: d.nodes.map((x) => (x.id === nd.id ? { ...x, label: e.target.value } : x)) })} onBlur={() => onSave(d)} />
            <input className="input input--sm muted-in" aria-label={`Idea ${i + 1} note`} placeholder="Short note (optional)" value={nd.note ?? ''} onChange={(e) => setD({ ...d, nodes: d.nodes.map((x) => (x.id === nd.id ? { ...x, note: e.target.value || undefined } : x)) })} onBlur={() => onSave(d)} />
          </div>
          <button className="icon-btn icon-btn--sm" aria-label={`Remove idea ${i + 1}`} disabled={d.nodes.length <= 2} onClick={() => save({ nodes: d.nodes.filter((x) => x.id !== nd.id), edges: d.edges.filter((e) => e.from !== nd.id && e.to !== nd.id) })}><X /></button>
        </div>
      ))}
      {d.nodes.length < 6 && <button className="btn btn--sm btn--ghost" onClick={() => save({ ...d, nodes: [...d.nodes, { id: nextId(), label: 'New idea' }] })}><Plus />Add an idea</button>}
      <div className="fld-l">Arrows</div>
      {d.edges.map((e, i) => (
        <div key={i} className="diag-row">
          <select className="select select--sm" aria-label={`Arrow ${i + 1} from`} value={e.from} onChange={(x) => save({ ...d, edges: d.edges.map((y, k) => (k === i ? { ...y, from: x.target.value } : y)) })}>{d.nodes.map((nd) => <option key={nd.id} value={nd.id}>{name(nd.id)}</option>)}</select>
          <ArrowRight aria-hidden="true" className="diag-arrow" />
          <select className="select select--sm" aria-label={`Arrow ${i + 1} to`} value={e.to} onChange={(x) => save({ ...d, edges: d.edges.map((y, k) => (k === i ? { ...y, to: x.target.value } : y)) })}>{d.nodes.map((nd) => <option key={nd.id} value={nd.id}>{name(nd.id)}</option>)}</select>
          <input className="input input--sm" style={{ width: '7rem' }} placeholder="label" aria-label={`Arrow ${i + 1} label`} value={e.label ?? ''} onChange={(x) => setD({ ...d, edges: d.edges.map((y, k) => (k === i ? { ...y, label: x.target.value || undefined } : y)) })} onBlur={() => onSave(d)} />
          <button className="icon-btn icon-btn--sm" aria-label={`Remove arrow ${i + 1}`} onClick={() => save({ ...d, edges: d.edges.filter((_, k) => k !== i) })}><X /></button>
        </div>
      ))}
      {d.nodes.length >= 2 && d.edges.length < 8 && <button className="btn btn--sm btn--ghost" onClick={() => save({ ...d, edges: [...d.edges, { from: d.nodes[0].id, to: d.nodes[1].id }] })}><Plus />Add an arrow</button>}
    </div>
  );
}

/* =============================== data editors =============================== */

/** A number box that keeps what you type ("50.000.000", "Rp1,5 juta", "-15000000") and reads it when you leave it. */
function NumberInput({ value, label, onCommit }: { value: number; label: string; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => { if (draft === null) return; const n = parseAmount(draft); setDraft(null); if (n !== value) onCommit(n); };
  return <input className="input input--sm tabular" aria-label={label} inputMode="text" value={draft ?? (Math.abs(value) >= 1000 ? value.toLocaleString('en-US') : String(value))}
    onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />;
}

export function ChartEditor({ chart, layout, onSave }: { chart?: ChartData; layout: SlideLayout; onSave: (c: ChartData) => void }) {
  const [c, setC] = useState<ChartData>(chart ?? { type: 'bar', series: [] });
  useEffect(() => setC(chart ?? { type: 'bar', series: [] }), [chart]);
  const set = (next: ChartData) => { setC(next); };
  const row = (d: Datum, i: number) => (
    <div key={i} className="d-row">
      <input className="input input--sm" aria-label={`Label ${i + 1}`} value={d.label} onChange={(e) => set({ ...c, series: c.series.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} onBlur={() => onSave(c)} />
      <NumberInput label={`Value ${i + 1}`} value={d.value} onCommit={(n) => { const nc = { ...c, series: c.series.map((x, k) => (k === i ? { ...x, value: n } : x)) }; set(nc); onSave(nc); }} />
      {(layout === 'race' || layout === 'world3d') && <button className={`chip ${/best/.test(d.note ?? '') ? 'chip--on' : ''}`} onClick={() => { const next = { ...c, series: c.series.map((x, k) => ({ ...x, note: k === i ? 'best' : undefined })) }; set(next); onSave(next); }} title="Mark as the winner">★</button>}
      <button className="icon-btn icon-btn--sm" aria-label={`Remove ${d.label}`} onClick={() => { const next = { ...c, series: c.series.filter((_, k) => k !== i) }; set(next); onSave(next); }}><X /></button>
    </div>
  );
  return (
    <div className="stack" style={{ gap: 8 }}>
      {layout === 'chart' && <div className="seg-line"><span>Chart</span>{(['bar', 'line', 'donut'] as const).map((t) => <button key={t} data-on={c.type === t || undefined} onClick={() => { const next = { ...c, type: t }; set(next); onSave(next); }}>{{ bar: 'Bars', line: 'Line', donut: 'Donut' }[t]}</button>)}</div>}
      <label className="fld"><span>Unit (e.g. %, Rp juta, days)</span><input className="input input--sm" value={c.unit ?? ''} onChange={(e) => set({ ...c, unit: e.target.value })} onBlur={() => onSave(c)} /></label>
      <div className="d-head"><span>Label</span><span>Value</span></div>
      {c.series.map(row)}
      {c.series.length < 12 && <button className="btn btn--sm btn--ghost" onClick={() => { const next = { ...c, series: [...c.series, { label: 'New', value: 0 }] }; set(next); onSave(next); }}><Plus />Add a value</button>}
      <label className="fld"><span>Where the numbers come from</span><input className="input input--sm" value={c.source ?? ''} onChange={(e) => set({ ...c, source: e.target.value })} onBlur={() => onSave(c)} placeholder="e.g. Week 1 reading" /></label>
      <p className="insp-hint">Use only numbers from your files. The plan check marks any number it cannot find in this week’s reading.</p>
    </div>
  );
}

export function TableEditor({ table, onSave }: { table?: Slide['table']; onSave: (t: NonNullable<Slide['table']>) => void }) {
  const toText = (t?: Slide['table']) => [t?.head.join(' | ') ?? '', ...(t?.rows ?? []).map((r) => r.join(' | '))].join('\n');
  const [v, setV] = useState(toText(table));
  useEffect(() => setV(toText(table)), [table]);
  return (
    <label className="fld"><span>Table: first line = column names; one row per line; separate cells with |</span>
      <textarea className="textarea mono-input" rows={6} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { const [h, ...rows] = v.split('\n').filter((x) => x.trim()); onSave({ head: (h ?? '').split('|').map((x) => x.trim()).slice(0, 4), rows: rows.slice(0, 6).map((r) => r.split('|').map((x) => x.trim()).slice(0, 4)) }); }} />
    </label>
  );
}

export function FormulaEditor({ formula, onSave }: { formula?: Slide['formula']; onSave: (f: NonNullable<Slide['formula']>) => void }) {
  const [f, setF] = useState(formula ?? { parts: [{ label: '', value: 0 }, { label: '', value: 0 }], op: '/' as const, result: { label: '', value: 0 } });
  useEffect(() => { if (formula) setF(formula); }, [formula]);
  const calc = (x: typeof f) => { const vs = x.parts.map((p) => p.value); const r = vs.slice(1).reduce((a, b) => (x.op === '+' ? a + b : x.op === '-' ? a - b : x.op === 'x' ? a * b : b ? a / b : a), vs[0] ?? 0); return { ...x, result: { ...x.result, value: Math.round(r * 100) / 100 } }; };
  const save = (x: typeof f) => { const y = calc(x); setF(y); onSave(y); };
  return (
    <div className="stack" style={{ gap: 8 }}>
      {f.parts.map((p, i) => (
        <div key={i} className="d-row">
          <input className="input input--sm" aria-label={`Part ${i + 1} name`} value={p.label} onChange={(e) => setF({ ...f, parts: f.parts.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} onBlur={() => save(f)} />
          <NumberInput label={`Part ${i + 1} value`} value={p.value} onCommit={(n) => save({ ...f, parts: f.parts.map((x, k) => (k === i ? { ...x, value: n } : x)) })} />
        </div>
      ))}
      <div className="seg-line"><span>Operation</span>{(['+', '-', 'x', '/'] as const).map((o) => <button key={o} data-on={f.op === o || undefined} onClick={() => save({ ...f, op: o })}>{{ '+': '+', '-': '−', x: '×', '/': '÷' }[o]}</button>)}</div>
      <div className="d-row"><input className="input input--sm" aria-label="Result name" value={f.result.label} onChange={(e) => setF({ ...f, result: { ...f.result, label: e.target.value } })} onBlur={() => save(f)} /><span className="chip tabular">= {f.result.value}</span></div>
      <p className="insp-hint">The result is calculated, so it is always correct. To take an amount away in a sum (costs, salaries, tax), type it with a minus: -15000000.</p>
    </div>
  );
}

export function TrapEditor({ trap, onSave }: { trap?: Slide['trap']; onSave: (t: NonNullable<Slide['trap']>) => void }) {
  const [t, setT] = useState(trap ?? { myth: '', reality: '' });
  useEffect(() => { if (trap) setT(trap); }, [trap]);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <label className="fld"><span>Common belief (gets crossed out)</span><textarea className="textarea" rows={2} value={t.myth} onChange={(e) => setT({ ...t, myth: e.target.value })} onBlur={() => onSave(t)} /></label>
      <label className="fld"><span>What the evidence shows</span><textarea className="textarea" rows={2} value={t.reality} onChange={(e) => setT({ ...t, reality: e.target.value })} onBlur={() => onSave(t)} /></label>
    </div>
  );
}

export function FrameworkPick({ doc, value, onPick, onOpenRegister }: { doc: CourseDoc; value?: string; onPick: (id: string) => void; onOpenRegister: () => void }) {
  const list = (doc.frameworks ?? []).filter((f) => f.display !== 'NARRATION_ONLY');
  const cur = list.find((f) => f.id === value);
  return (
    <div className="stack" style={{ gap: 8 }}>
      {!list.length && <p className="insp-hint">No models yet. Open “Models from books” to find the ones your curriculum document teaches.</p>}
      <div className="fw-pick">
        {list.map((f) => (
          <button key={f.id} className="fw-opt" data-on={value === f.id || undefined} onClick={() => onPick(f.id)}>
            <b>{f.name}</b><span>{f.elements.length} parts · {f.layout}</span>
            {f.verified ? <span className="chip" data-tone="success"><Check />Checked</span> : <span className="chip" data-tone="warning"><CircleAlert />Not checked</span>}
          </button>
        ))}
      </div>
      {cur && <p className="insp-hint">Drawn exactly from its {cur.elements.length} parts, with the line “{cur.display === 'MODULE_OWN' ? '' : 'Redrawn from '}{cur.source}”.{cur.display === 'INTERNAL_ONLY' ? ' The original figure is never shown.' : ''}</p>}
      <button className="btn btn--sm" onClick={onOpenRegister}><BookMarked />Models from books</button>
    </div>
  );
}

export function FigurePick({ doc, value, onPick }: { doc: CourseDoc; value?: string; onPick: (id: string) => void }) {
  const figs = doc.sources.filter((s) => s.role === 'figure' && s.kind === 'file' && !s.lecturerOnly);
  return (
    <div className="stack" style={{ gap: 6 }}>
      {!figs.length && <p className="insp-hint">Your reference folders have no pictures. Add PNG or JPG figures you may show (your own, redrawn, or public) and scan again in step 1.</p>}
      {figs.map((f) => <button key={f.id} className="fw-opt" data-on={value === f.id || undefined} onClick={() => onPick(f.id)}><b>{f.title}</b><span className="mono">{f.relPath}</span></button>)}
      <p className="insp-hint">Only show a publisher’s original figure if you have the right to. Otherwise use a Framework slide, which redraws it.</p>
    </div>
  );
}

/* =============================== framework register =============================== */

export function FrameworkRegister({ open, onClose, doc }: { open: boolean; onClose: () => void; doc: CourseDoc }) {
  const act = useApp((s) => s.act);
  const busy = isBusy(doc, 'frameworks');
  const list = doc.frameworks ?? [];
  const [edit, setEdit] = useState<FrameworkDoc | null>(null);
  return (
    <Modal open={open} onClose={onClose} title="Models from books" width={860}
      footer={<><button className="btn" disabled={busy} onClick={() => act(doc.id, 'POST', '/frameworks/extract')}>{busy ? <Loader2 className="spin" /> : <Wand2 />}{list.length ? 'Look again' : 'Find the models'}</button><span className="spacer" /><button className="btn btn--primary" onClick={onClose}>Close</button></>}>
      <div className="stack" style={{ gap: 12 }}>
        <p className="secondary">Models and frameworks your course teaches (for example the three financial statements), with their parts in the exact order and the book they come from. Slides draw them from this list, so the AI never changes them. If your team prepared a framework list for this module (folder “05 - Framework Fidelity Pack”), it is used as it is. Otherwise they are found in your curriculum document, and you tick each one after checking it against the book.</p>
        {busy && <p className="chip chip--lg" data-tone="info"><Loader2 className="spin" />Reading your curriculum document…</p>}
        {!list.length && !busy && <p className="insp-hint">Nothing yet. Press “Find the frameworks”.</p>}
        <ul className="fw-list">
          {list.map((f) => (
            <li key={f.id} className="fw-item">
              <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                <div className="grow"><b>{f.name}</b><div className="muted" style={{ fontSize: 12 }}>{f.source} · {f.layout}{f.weeks.length ? ` · week ${f.weeks.join(', ')}` : ''} · {f.origin === 'pack' ? 'from your team’s framework list' : 'found in the curriculum document'}</div></div>
                <label className="switch-row small"><input type="checkbox" checked={f.verified} onChange={(e) => act(doc.id, 'PATCH', `/frameworks/${f.id}`, { verified: e.target.checked }, e.target.checked ? 'Marked as checked' : undefined)} /><span>Checked against the source</span></label>
                <button className="btn btn--sm btn--ghost" onClick={() => setEdit(f)}>Edit</button>
                <button className="icon-btn icon-btn--sm" aria-label={`Remove ${f.name}`} onClick={() => act(doc.id, 'DELETE', `/frameworks/${f.id}`)}><Trash2 /></button>
              </div>
              <ol className="fw-els">{f.elements.map((e, i) => <li key={i}><span className="tabular">{i + 1}</span>{e.label}{e.en && e.en !== e.label ? <em> · {e.en}</em> : null}{e.group ? <span className="chip">{e.group}</span> : null}</li>)}</ol>
              {f.rules.length > 0 && <ul className="fw-rules">{f.rules.map((r) => <li key={r}>{r}</li>)}</ul>}
            </li>
          ))}
        </ul>
      </div>
      <FrameworkEdit fw={edit} onClose={() => setEdit(null)} doc={doc} />
    </Modal>
  );
}

function FrameworkEdit({ fw, onClose, doc }: { fw: FrameworkDoc | null; onClose: () => void; doc: CourseDoc }) {
  const act = useApp((s) => s.act);
  const [txt, setTxt] = useState(''); const [name, setName] = useState(''); const [src, setSrc] = useState(''); const [lay, setLay] = useState<FrameworkDoc['layout']>('groups');
  useEffect(() => { if (fw) { setTxt(fw.elements.map((e) => [e.label, e.en ?? '', e.group ?? ''].join(' | ')).join('\n')); setName(fw.name); setSrc(fw.source); setLay(fw.layout); } }, [fw]);
  if (!fw) return null;
  return (
    <Modal open onClose={onClose} title={`Edit: ${fw.name}`} width={640} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" onClick={async () => {
      await act(doc.id, 'PATCH', `/frameworks/${fw.id}`, { name, source: src, layout: lay, elements: txt.split('\n').filter((x) => x.trim()).map((l) => { const [label, en, group] = l.split('|').map((x) => x.trim()); return { label, en: en || undefined, group: group || undefined }; }) }, 'Framework saved. Check it again against the source.'); onClose(); }}>Save</button></>}>
      <div className="stack" style={{ gap: 10 }}>
        <label className="fld"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="fld"><span>Source (as cited)</span><input className="input" value={src} onChange={(e) => setSrc(e.target.value)} /></label>
        <label className="fld"><span>Drawn as</span><select className="select" value={lay} onChange={(e) => setLay(e.target.value as FrameworkDoc['layout'])}>{['hub', 'chain', 'cycle', 'groups', 'list', 'lanes', 'matrix', 'pyramid', 'formula', 'diamond', 'grid'].map((l) => <option key={l}>{l}</option>)}</select></label>
        <label className="fld"><span>Parts, in order: name | English term | group</span><textarea className="textarea mono-input" rows={8} value={txt} onChange={(e) => setTxt(e.target.value)} /></label>
      </div>
    </Modal>
  );
}

/* =============================== case simulation =============================== */

export function CaseSimModal({ open, onClose, doc, v, style }: { open: boolean; onClose: () => void; doc: CourseDoc; v: VideoDoc; style: VideoStyle }) {
  const act = useApp((s) => s.act);
  const [after, setAfter] = useState(Math.ceil(v.slides.length * 0.6));
  const [focus, setFocus] = useState('');
  const [look, setLook] = useState<CaseLook>(v.setup?.caseLook && v.setup.caseLook !== 'none' ? v.setup.caseLook : 'scene');
  const [caseId, setCaseId] = useState<string | undefined>(v.setup?.caseId);
  const has = v.slides.some((s) => s.block === 'case');
  return (
    <Modal open={open} onClose={onClose} title="Add a worked example" width={620}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--accent" onClick={() => { act(doc.id, 'POST', `/videos/${v.id}/casesim`, { after, focus, look, caseId }); onClose(); }}><Clapperboard />Plan the worked example</button></>}>
      <div className="stack" style={{ gap: 12 }}>
        <p className="secondary">A worked example shows one real case from your references on the full screen in about 1.5 minutes: the source first, then the case as a living scene, the mistake people often make, the numbers with their pages, and how students apply it to their own decision. No presenter; everything moves with the voice.{style.mode === 'html' ? '' : ' It always uses text slides, even in a video with AI-drawn pictures.'}</p>
        <ul className="case-beats">
          {(look === 'scene' ? [['The real source', <ScanSearch key="i" />], ['What happens', <Trophy key="i" />], ['Common mistake', <TriangleAlert key="i" />], ['Numbers and pages', <Divide key="i" />], ['Your turn', <Table2 key="i" />]] : [['Key result', <ScanSearch key="i" />], ['Common mistake', <TriangleAlert key="i" />], ['Comparison or 3D chart', <Trophy key="i" />], ['Calculation', <Divide key="i" />], ['Apply it', <Table2 key="i" />]]).map(([l, i]) => <li key={l as string}>{i}<span>{l}</span></li>)}
        </ul>
        <div className="fld-l">How it looks</div>
        <CaseLookPicker value={look} onPick={setLook} />
        <label className="fld"><span>Put it after scene</span><select className="select" value={after} onChange={(e) => setAfter(Number(e.target.value))}>{v.slides.map((s) => <option key={s.n} value={s.n}>{s.n}. {s.title}</option>)}</select></label>
        <label className="fld"><span>What should the example show? (optional)</span><textarea className="textarea" rows={2} value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. how credit sales make a profitable month run out of cash" /></label>
        <CasePicker doc={doc} v={v} value={caseId} onChange={setCaseId} focus={focus} />
        <p className="muted" style={{ fontSize: 12 }}>Every number is checked against your references (files and ticked web pages); any number that cannot be found there is marked in the plan check. Planning it takes about 30 seconds; the voice for each part is recorded when you make the video.{has ? ' This video already has a worked example; this adds a second one.' : ''}</p>
      </div>
    </Modal>
  );
}
