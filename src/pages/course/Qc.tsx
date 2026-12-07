import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, Eye, RefreshCw } from 'lucide-react';
import { api, useApp } from '../../store/app';
import { useCourseBase } from '../../components/guide/StepGuide';
import type { CourseDoc } from '../../../shared/course.ts';

interface Row { week: number | null; itemKey: string; label: string; check: string; name: string; level: 'fix' | 'check'; detail: string; place?: string; key: string; looked: { at: string; by: string } | null }
interface Report { at: string; ms: number; rows: Row[] }
export interface QcCounts { fix: number; open: number }
const NAME_KEY = 'racikilmu.lecturerName';
type Show = 'all' | 'fix' | 'open';

/**
 * Brief 08: every check in one table, grouped by week, each row linking to the place where it is fixed.
 * "Fix this" rows block the packages; "Look at this" rows get a "Looked at" tick with name and time.
 */
export function QcTable({ doc, onCounts }: { doc: CourseDoc; onCounts?: (c: QcCounts) => void }) {
  const [rep, setRep] = useState<Report>(); const [err, setErr] = useState<string>(); const [busy, setBusy] = useState(false);
  const [name, setName] = useState(() => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } });
  const [show, setShow] = useState<Show>('all');
  const act = useApp((s) => s.act); const base = useCourseBase();
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const r = await api<Report>('GET', `/courses/${doc.id}/qc`); setRep(r); setErr(undefined);
      onCounts?.({ fix: r.rows.filter((x) => x.level === 'fix').length, open: r.rows.filter((x) => x.level === 'check' && !x.looked).length });
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }, [doc.id, onCounts]);
  useEffect(() => { void load(); }, [load, doc.updatedAt, doc.qcAck]);

  const tick = async (r: Row, undo: boolean) => {
    if (!undo && !name.trim()) { setErr('Write your name first, so the tick shows who looked.'); return; }
    try { localStorage.setItem(NAME_KEY, name.trim()); } catch { /* the name is only a convenience */ }
    await act(doc.id, 'POST', '/qc/ack', { key: r.key, by: name.trim(), undo });
  };

  const rows = useMemo(() => rep?.rows ?? [], [rep]);
  const fixes = rows.filter((r) => r.level === 'fix'); const looks = rows.filter((r) => r.level === 'check'); const open = looks.filter((r) => !r.looked);
  const shown = rows.filter((r) => show === 'all' || (show === 'fix' ? r.level === 'fix' : r.level === 'check' && !r.looked));
  // whole-course rows first (outline, sources, start page), then each week; "Fix this" before "Look at this"
  const groups = useMemo(() => {
    const m = new Map<number, Row[]>();
    for (const r of shown) { const k = r.week ?? 0; m.set(k, [...(m.get(k) ?? []), r]); }
    return [...m].sort((a, b) => a[0] - b[0]).map(([week, rs]) => ({ week, rows: rs.sort((a, b) => (a.level === b.level ? 0 : a.level === 'fix' ? -1 : 1)) }));
  }, [shown]);

  return (
    <section className="section card card--pad">
      <div className="panel-title">
        <h3>Checks before you publish</h3>
        {rep ? <span className="chip" data-tone={fixes.length ? 'danger' : open.length ? 'accent' : 'ok'}>{fixes.length ? `${fixes.length} to fix` : open.length ? `${open.length} to look at` : 'All clear'}</span> : null}
        <button className="btn btn--sm" onClick={() => void load()} disabled={busy}><RefreshCw aria-hidden="true" />Check again</button>
      </div>
      <p className="secondary" style={{ fontSize: 'var(--t-caption)' }}>“Fix this” rows stop the packages from being made. “Look at this” rows need you to read them and tick “Looked at”. Click an item to open the place where you change it. These are technical checks, not an academic or release approval.{rep ? ` Checked in ${(rep.ms / 1000).toFixed(1)} s.` : ''}</p>
      {err ? <p role="alert" className="muted">{err}</p> : null}
      {rep && !rows.length ? <p><Check aria-hidden="true" className="ok" /> Nothing to fix or look at.</p> : null}
      {rows.length ? (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', margin: '8px 0' }}>
            <label className="muted" style={{ fontSize: 12 }}>Show <select value={show} onChange={(e) => setShow(e.target.value as Show)} style={{ marginLeft: 6 }}>
              <option value="all">Everything ({rows.length})</option>
              <option value="fix">Only “Fix this” ({fixes.length})</option>
              <option value="open">Only not looked at yet ({open.length})</option>
            </select></label>
            {looks.length ? <label className="muted" style={{ fontSize: 12 }}>Your name for the ticks <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} style={{ marginLeft: 6 }} /></label> : null}
          </div>
          {!shown.length ? <p className="muted">Nothing in this view.</p> : null}
          {groups.map((g) => (
            <div key={g.week} className="qc-group">
              <h4 style={{ margin: '14px 0 6px' }}>{g.week ? `Week ${g.week}` : 'Whole course'} <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>· {g.rows.filter((r) => r.level === 'fix').length} to fix, {g.rows.filter((r) => r.level === 'check').length} to look at</span></h4>
              <div style={{ overflowX: 'auto' }}>
                <table className="pairs" style={{ width: '100%' }}>
                  <thead><tr><th>Item</th><th>Check</th><th>What was found</th><th /></tr></thead>
                  <tbody>
                    {g.rows.map((r, i) => (
                      <tr key={`${r.key}-${i}`} data-level={r.level}>
                        <td>{r.place ? <Link to={`${base}/${r.place}`}>{r.label}</Link> : r.label}</td>
                        <td>{r.level === 'fix' ? <AlertTriangle aria-hidden="true" size={14} /> : <Eye aria-hidden="true" size={14} />} <strong>{r.level === 'fix' ? 'Fix this' : 'Look at this'}</strong><br />{r.name}</td>
                        <td>{r.detail}</td>
                        <td>{r.level === 'check' ? (r.looked
                          ? <button className="btn btn--sm" onClick={() => void tick(r, true)} title="Take the tick away"><Check aria-hidden="true" />Looked at by {r.looked.by}, {r.looked.at.slice(0, 16).replace('T', ' ')}</button>
                          : <button className="btn btn--sm" onClick={() => void tick(r, false)}>Looked at</button>) : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </>
      ) : null}
    </section>
  );
}
