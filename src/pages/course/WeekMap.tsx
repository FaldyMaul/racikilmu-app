/**
 * What a week covers: its competency parts (with the items that teach them and the other weeks that
 * work on the same part) and the reference files its items rest on. Used on the board, in the week
 * details and on the materials page.
 */
import { BookOpen, Target } from 'lucide-react';
import type { CourseDoc, Item, Week } from '../../../shared/course.ts';
import { TypeBadge } from '../../components/ui';
import { subTitle } from './ItemEditor';

export function weekMap(doc: CourseDoc, w: Week) {
  const teaching = (doc.outline?.weeks ?? []).filter((x) => !x.finalWeek);
  const ids = [...new Set([...w.competencies, ...w.items.flatMap((i) => [i.mainCompetency, ...i.alsoCompetencies])])].filter(Boolean);
  const comps = ids.map((id) => ({
    id, title: subTitle(doc, id),
    main: w.items.filter((i) => i.mainCompetency === id),
    also: w.items.filter((i) => i.alsoCompetencies.includes(id)),
    otherWeeks: teaching.filter((x) => x.week !== w.week && x.items.some((i) => i.mainCompetency === id || i.alsoCompetencies.includes(id))).map((x) => x.week),
  })).sort((a, b) => b.main.length - a.main.length || b.also.length - a.also.length);
  const refIds = [...new Set(w.items.flatMap((i) => i.sources))];
  const refs = refIds.map((id) => ({ id, src: doc.sources.find((s) => s.id === id), items: w.items.filter((i) => i.sources.includes(id)) }))
    .filter((r) => r.src).sort((a, b) => b.items.length - a.items.length);
  return { comps, refs };
}

/** Compact version for a week column: a few competency names and the number of references. */
export function WeekMapChips({ doc, w }: { doc: CourseDoc; w: Week }) {
  const { comps, refs } = weekMap(doc, w);
  const shown = comps.slice(0, 3);
  return (
    <span className="wmap-chips">
      <span className="wmap-row"><Target aria-hidden="true" />{shown.map((c) => <span key={c.id} className="wmap-chip clamp-1" title={c.title}>{c.title}</span>)}{comps.length > shown.length && <span className="wmap-more">+{comps.length - shown.length}</span>}</span>
      <span className="wmap-row"><BookOpen aria-hidden="true" /><span className="wmap-refs">{refs.length} reference{refs.length === 1 ? '' : 's'}</span></span>
    </span>
  );
}

/** Full version: every competency part with its items and other weeks, then every reference with its items. */
export function WeekMapPanel({ doc, w, onItem }: { doc: CourseDoc; w: Week; onItem?: (key: string) => void }) {
  const { comps, refs } = weekMap(doc, w);
  const itemBtn = (i: Item) => onItem
    ? <button key={i.key} className="wmap-item" onClick={() => onItem(i.key)}><TypeBadge type={i.type} compact /><span className="clamp-1">{i.title}</span></button>
    : <span key={i.key} className="wmap-item"><TypeBadge type={i.type} compact /><span className="clamp-1">{i.title}</span></span>;
  return (
    <div className="wmap">
      <section>
        <h4 className="wmap-h"><Target aria-hidden="true" />Competencies this week ({comps.length})</h4>
        <ul className="wmap-list">
          {comps.map((c) => (
            <li key={c.id}>
              <div className="wmap-top"><strong>{c.title}</strong>{c.otherWeeks.length > 0 ? <span className="muted">also in week{c.otherWeeks.length > 1 ? 's' : ''} {c.otherWeeks.join(', ')}</span> : <span className="muted">only this week</span>}</div>
              <div className="wmap-items">
                {c.main.length > 0 && <><span className="wmap-l">Main focus</span>{c.main.map(itemBtn)}</>}
                {c.also.length > 0 && <><span className="wmap-l">Also</span>{c.also.map(itemBtn)}</>}
                {!c.main.length && !c.also.length && <span className="muted">Planned for this week, but no item teaches it yet.</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h4 className="wmap-h"><BookOpen aria-hidden="true" />References used ({refs.length})</h4>
        {refs.length ? (
          <ul className="wmap-list">
            {refs.map((r) => <li key={r.id}><div className="wmap-top"><strong className="clamp-2">{r.src!.title}</strong><span className="muted">{r.items.length} item{r.items.length > 1 ? 's' : ''}</span></div></li>)}
          </ul>
        ) : <p className="muted">No reference files are linked to this week’s items yet.</p>}
      </section>
    </div>
  );
}
