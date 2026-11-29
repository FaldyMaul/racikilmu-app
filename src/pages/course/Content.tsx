import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, CircleCheck, Eye, FileText, Lock, Pencil, RefreshCw, Save, Sparkles, Wand2 } from 'lucide-react';
import { Empty, Page, StateChip, Tabs, TypeBadge } from '../../components/ui';
import { LockedStep, StepFooter, StepHead, useCourse, useCourseBase } from '../../components/guide/StepGuide';
import type { BuildState, CourseDoc } from '../../../shared/course.ts';
import { journey } from '../../../shared/journey.ts';
import { isBusy, useApp } from '../../store/app';
import { itemBuilderPath, itemTypeDef } from '../../domain/pipeline';
import { CheckList, ErrorNote, Md, Working, useScope, withoutTitle } from './common';
import { WeekMapChips, WeekMapPanel } from './WeekMap';
import { WriteAllButton } from './WriteAll';

const FINDING = { fix: { label: 'Fix', tone: 'danger' }, check: { label: 'Check', tone: 'warning' }, note: { label: 'Note', tone: 'info' } } as const;

export function Content() {
  const doc = useCourse(); const base = useCourseBase();
  const [params, setParams] = useSearchParams();
  const { act, setScope, setAssistantOpen } = useApp();
  const [tab, setTab] = useState<'read' | 'quality'>('read');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const weekN = Number(params.get('week') ?? 1);
  useScope(`content/week/${weekN}`, `Step 5 · Week ${weekN} materials`);
  const sel = params.get('item');
  useEffect(() => setEditing(false), [sel, weekN]);
  if (!doc) return null;
  if (journey(doc).content.state === 'locked') return <Page><StepHead stepId="content" /><LockedStep stepId="content" /></Page>;
  const weeks = doc.outline!.weeks;
  const w = weeks.find((x) => x.week === weekN) ?? weeks[0];
  const cw = doc.content[w.week];
  const state: BuildState = cw?.state ?? 'NOT_STARTED';
  const items = w.items.filter((i) => itemTypeDef(i.type).builder === 'content');
  const current = items.find((i) => i.key === sel) ?? items[0];
  const written = current ? cw?.items[current.key] : undefined;
  const firstWeek = weeks.filter((x) => !x.finalWeek)[0].week;
  const blockedBySample = w.week !== firstWeek && doc.content[firstWeek]?.state !== 'APPROVED';
  const busy = isBusy(doc, `content-${w.week}`) || isBusy(doc, 'content-all');
  const go = (n: number, key?: string) => { setParams(key ? { week: String(n), item: key } : { week: String(n) }, { replace: !!key }); };
  const write = () => act(doc.id, 'POST', `/content/${w.week}/generate`);

  return (
    <Page wide>
      <StepHead stepId="content" mark="weekly materials" actions={<WriteAllButton doc={doc} />} />
      <Working doc={doc} kind="content-all" title="Writing several weeks, one after another" />
      <nav className="week-strip" aria-label="Weeks">
        {weeks.map((x) => {
          const s = x.finalWeek ? null : doc.content[x.week]?.state ?? 'NOT_STARTED';
          return (
            <button key={x.week} className="week-pill" aria-current={x.week === w.week ? 'true' : undefined} onClick={() => go(x.week)}>
              {x.week === w.week && <span className="week-pill-bg" />}
              <span className="week-pill-in"><strong>Week {x.week}</strong>{doc.content[x.week]?.queued ? <span className="queued-dot" title="Waiting in line to be written" /> : s ? <Dot state={s} /> : <span className="muted" style={{ fontSize: 11 }}>Final</span>}</span>
            </button>
          );
        })}
      </nav>

      {w.finalWeek ? (
        <div className="card" style={{ marginTop: 20 }}><Empty icon={<Lock />} title="The last week holds the final assessment" body="There is nothing to write here. Create the final assessment in step 7." action={<Link to={`${base}/assessment?tab=final`} className="btn btn--primary">Go to the final assessment<ArrowRight /></Link>} /></div>
      ) : (
        <div className="cb-grid">
          <aside className="cb-list card">
            <div className="cb-list-head"><div><div className="eyebrow">Week {w.week}</div><strong className="clamp-2" style={{ color: 'var(--c-ink)' }}>{w.title}</strong></div><StateChip state={state} /></div>
            <details className="cb-map"><summary><WeekMapChips doc={doc} w={w} /></summary><WeekMapPanel doc={doc} w={w} onItem={(k) => { const it = w.items.find((i) => i.key === k); if (it && itemTypeDef(it.type).builder === 'content') go(w.week, k); }} /></details>
            <ul>
              {w.items.map((it) => {
                const d = itemTypeDef(it.type); const here = d.builder === 'content';
                return (
                  <li key={it.key}>
                    {here ? (
                      <button className="cb-item" aria-current={current?.key === it.key ? 'true' : undefined} onClick={() => { go(w.week, it.key); setScope(`content/week/${w.week}/item/${it.key}`, `Week ${w.week} › ${it.title}`); }}>
                        <TypeBadge type={it.type} compact /><span className="grow clamp-2">{it.title}</span>{cw?.items[it.key] && <Check aria-hidden="true" className="ok-mini" />}
                      </button>
                    ) : (
                      <Link to={`${base}/${itemBuilderPath(it.key, it.type, w.week, false)}`} className="cb-item cb-item--elsewhere">
                        <TypeBadge type={it.type} compact /><span className="grow"><span className="clamp-2">{it.title}</span><span className="cb-where">{d.builder === 'videos' ? 'Made in step 6' : 'Made in step 7'} →</span></span>
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="cb-list-foot stack" style={{ gap: 8 }}>
              {blockedBySample && state === 'NOT_STARTED' ? (
                <p className="callout" style={{ margin: 0 }}><Lock aria-hidden="true" /><span>Approve week {firstWeek} first. It is the example the other weeks follow. <Link to={`${base}/content?week=${firstWeek}`}>Go to week {firstWeek}</Link></span></p>
              ) : state === 'NOT_STARTED' || state === 'FAILED' ? (
                <button className="btn btn--accent btn--block" disabled={busy} onClick={write}><Wand2 />Write week {w.week}</button>
              ) : state === 'IN_REVIEW' || state === 'CHANGES_REQUESTED' ? (
                <>
                  {cw?.checks?.some((c) => c.level === 'fix') && <p className="field-error" style={{ margin: 0 }}>Fix the items marked “Fix this” in the quality check first.</p>}
                  <button className="btn btn--accent btn--block" disabled={cw?.checks?.some((c) => c.level === 'fix')} onClick={() => act(doc.id, 'POST', `/content/${w.week}/approve`, undefined, `Week ${w.week} approved`)}><Check />Approve week {w.week}</button>
                  <button className="btn btn--block" disabled={busy} onClick={write}><RefreshCw />Write a new draft</button>
                </>
              ) : state === 'APPROVED' ? <p className="muted" style={{ fontSize: 12 }}>Approved. Editing an item sends it back for your review.</p> : null}
            </div>
          </aside>

          <section className="cb-doc card" aria-label="Item content">
            <Working doc={doc} kind={`content-${w.week}`} title={`Writing week ${w.week} (about a minute)`} />
            <ErrorNote text={cw?.error} />
            {!cw?.items || !Object.keys(cw.items).length ? (
              !busy && <Empty icon={<FileText />} title={`Week ${w.week} is not written yet`} body={`The assistant will write ${items.length} items for this week from the approved outline and your files, then check them.`} />
            ) : current && (
              <>
                <div className="doc-head">
                  <div className="grow"><div className="row" style={{ gap: 8 }}><TypeBadge type={current.type} /><span className="chip">{written?.words ?? 0} words</span></div><h2 className="doc-title">{current.title}</h2></div>
                  {tab === 'read' && written && (editing
                    ? <button className="btn btn--primary" onClick={async () => { await act(doc.id, 'PATCH', `/content/${w.week}/item/${encodeURIComponent(current.key)}`, { markdown: draft }, 'Saved'); setEditing(false); }}><Save />Save</button>
                    : <button className="btn" onClick={() => { setDraft(written.markdown); setEditing(true); }}><Pencil />Edit text</button>)}
                  {written && !editing && <button className="btn btn--ghost" disabled={busy} title="Write this item again from the outline and your files" onClick={() => act(doc.id, 'POST', `/content/${w.week}/item/${encodeURIComponent(current.key)}/rewrite`)}><RefreshCw />Rewrite</button>}
                  <button className="btn btn--ghost" onClick={() => { setScope(`content/week/${w.week}/item/${current.key}`, `Week ${w.week} › ${current.title}`); setAssistantOpen(true); }}><Sparkles />Ask</button>
                </div>
                <Tabs label="Views" value={tab} onChange={setTab} items={[{ id: 'read', label: 'Read it', icon: <Eye aria-hidden="true" /> }, { id: 'quality', label: 'Quality check', icon: <CircleCheck aria-hidden="true" />, count: (cw.checks?.filter((c) => c.level !== 'ok').length ?? 0) + (cw.review?.findings.length ?? 0) }]} />
                <div className="doc-body">
                  {tab === 'read' ? (written ? (editing ? <textarea className="textarea md-edit" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Edit the text (Markdown)" /> : <Md text={withoutTitle(written.markdown)} />) : <p className="muted">This item was not written.</p>)
                    : <Quality doc={doc} week={w.week} onItem={(k) => { go(w.week, k); setTab('read'); }} />}
                </div>
              </>
            )}
          </section>
        </div>
      )}
      <StepFooter stepId="content" />
    </Page>
  );
}

function Dot({ state }: { state: BuildState }) {
  const m: Record<BuildState, [string, string | undefined]> = { APPROVED: ['Approved', 'success'], IN_REVIEW: ['Read & approve', 'accent'], CHANGES_REQUESTED: ['Redo', 'warning'], DRAFT: ['Draft', 'warning'], GENERATING: ['Writing', 'info'], FAILED: ['Failed', 'danger'], NOT_STARTED: ['Not written', undefined] };
  return <span className="row" style={{ gap: 4, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>{state === 'GENERATING' ? <span className="pulse-dot" /> : <span className="dot" data-tone={m[state][1]} />}{m[state][0]}</span>;
}

function Quality({ doc, week, onItem }: { doc: CourseDoc; week: number; onItem: (k: string) => void }) {
  const cw = doc.content[week]; const act = useApp((s) => s.act);
  const titleOf = (k: string) => doc.outline!.weeks.find((w) => w.week === week)?.items.find((i) => i.key === k)?.title ?? k;
  return (
    <div className="stack" style={{ gap: 18 }}>
      <section><div className="row" style={{ justifyContent: 'space-between' }}><h3 className="sub-h">Automatic checks</h3><button className="btn btn--sm btn--ghost" onClick={() => act(doc.id, 'POST', `/content/${week}/check`)}><RefreshCw />Check again</button></div>{cw.checks ? <CheckList checks={cw.checks} label={titleOf} onItem={onItem} /> : <p className="muted">Not run yet.</p>}</section>
      <section>
        <h3 className="sub-h">Second review by the assistant</h3>
        {cw.review ? <>
          <p className="summary-box">{cw.review.summary}</p>
          <ul className="findings">{cw.review.findings.map((f, i) => (
            <li key={i}><span className="chip" data-tone={FINDING[f.severity]?.tone}>{FINDING[f.severity]?.label ?? f.severity}</span>{f.itemKey && <button className="chip chip--link" onClick={() => onItem(f.itemKey!)}>{titleOf(f.itemKey)}</button>}<span>{f.text}</span></li>
          ))}</ul>
        </> : <p className="muted">Not run yet.</p>}
        <p className="muted" style={{ fontSize: 12 }}>Automatic checks only find what they look for. Your own reading is the real review.</p>
      </section>
    </div>
  );
}
