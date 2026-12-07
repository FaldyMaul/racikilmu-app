/**
 * The Marking tab of a written final part (pilot-feedback brief 05): how every sub-question is marked (ideas that earn
 * marks with their accepted wordings, number forms, part credit, what earns nothing, sample answers, feedback), the
 * "Test the marking" button with its six test answers per sub-question, and an editor. The lecturer guide and the
 * marking guide of the package are rendered from this data. Technical evidence only: not a human review.
 */
import { useEffect, useState } from 'react';
import { Check, FlaskConical, Pencil, TriangleAlert } from 'lucide-react';
import type { CourseDoc, FinalBranch, GradingPart } from '../../../shared/course.ts';
import { KIND_NAME, partProblems, specHash } from '../../../shared/marking.ts';
import { useApp } from '../../store/app';

const lines = (s: string) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

export function MarkingTab({ doc, b, busy }: { doc: CourseDoc; b: FinalBranch; busy: boolean }) {
  const act = useApp((s) => s.act);
  const spec = b.grading ?? [];
  const t = b.markingTest;
  const fresh = !!t && t.hash === specHash(spec);
  const [edit, setEdit] = useState(false); const [rows, setRows] = useState<GradingPart[]>(spec);
  useEffect(() => { if (!edit) setRows(spec); }, [b.grading, edit]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!spec.length) return <p className="muted">No marking yet: create the part again and the AI writes how every question is marked.</p>;
  const set = (i: number, p: Partial<GradingPart>) => setRows((x) => x.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const status = !t ? 'Not tested yet' : !fresh ? 'The marking changed after the last test' : t.error ? `The test did not finish: ${t.error}` : t.ok ? `Tested: ${t.rows.length} test answers scored as expected` : `${t.rows.filter((r) => !r.ok).length} of ${t.rows.length} test answers did not score as expected`;
  const good = fresh && t?.ok && !t.error;
  return (
    <div className="stack" style={{ gap: 14 }}>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        This is how every sub-question is marked, by meaning and not by exact words. The lecturer guide and the marking guide in the lecturer package are written from it, so they always agree. Students never see it.
        “Test the marking” writes six test answers for each sub-question (three correct ones worded differently, a list of key words, an off-topic answer and a partly correct one) and marks them with this spec only. It is technical evidence, not a review by a person.
      </p>
      <div className="row-wrap" style={{ gap: 10 }}>
        <span className="chip chip--lg" data-tone={good ? 'success' : 'warning'}>{good ? <Check aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}{status}</span>
        <button className="btn btn--accent" disabled={busy || edit} onClick={() => act(doc.id, 'POST', `/final/${b.kind}/test-marking`, {}, 'The marking was tested')}><FlaskConical />{t ? 'Test the marking again' : 'Test the marking'}</button>
        <span className="muted" style={{ fontSize: 12.5 }}>{spec.length * 2} AI text calls (a few cents)</span>
        <span className="spacer" />
        {!edit ? <button className="btn btn--sm" onClick={() => setEdit(true)}><Pencil />Edit the marking</button>
          : <><button className="btn" onClick={() => { setRows(spec); setEdit(false); }}>Cancel</button><button className="btn btn--accent" onClick={() => { act(doc.id, 'PATCH', `/final/${b.kind}`, { grading: rows }, 'Marking saved: test it again'); setEdit(false); }}><Check />Save</button></>}
      </div>

      {t && fresh && !t.error && (
        <div className="table-wrap"><table className="table"><caption className="sr-only">Test answers and their scores</caption>
          <thead><tr><th>Sub-question</th><th>Test answer</th><th>Score</th><th>Why</th><th>As expected</th></tr></thead>
          <tbody>{t.rows.map((r, i) => (
            <tr key={i}><td className="tabular">{r.ref}</td>
              <td><strong style={{ fontSize: 12.5 }}>{KIND_NAME[r.kind]}</strong><details><summary className="muted" style={{ fontSize: 12.5 }}>Read the answer</summary><span style={{ fontSize: 13 }}>{r.answer}</span></details></td>
              <td className="tabular">{r.score} / {r.max}</td><td className="secondary" style={{ fontSize: 12.5 }}>{r.reason}</td>
              <td>{r.ok ? <span className="chip" data-tone="success"><Check aria-hidden="true" />Yes</span> : <span className="chip" data-tone="danger"><TriangleAlert aria-hidden="true" />No</span>}</td></tr>
          ))}</tbody></table></div>
      )}

      {(edit ? rows : spec).map((p, i) => {
        const problems = partProblems(p);
        return (
          <section key={p.ref} className="part-card" aria-label={`Marking of ${p.ref}`}>
            <div className="row"><strong className="grow">Answer {p.ref} · {p.points} points · about {p.minutes} minutes</strong>
              {problems.length ? <span className="chip" data-tone="warning"><TriangleAlert aria-hidden="true" />{problems[0]}</span> : <span className="chip" data-tone="success"><Check aria-hidden="true" />Complete</span>}</div>
            {p.question && <p className="secondary" style={{ margin: 0, fontSize: 13 }}>{p.question}</p>}
            <div className="stack" style={{ gap: 8 }}>
              {p.concepts.map((c, k) => (
                <div key={c.id} className="stack" style={{ gap: 4 }}>
                  <div className="row-wrap" style={{ gap: 8, alignItems: 'center' }}>
                    <span className="chip">{c.id}</span>
                    {edit ? <input className="input grow" value={c.meaning} onChange={(e) => set(i, { concepts: p.concepts.map((x, j) => (j === k ? { ...x, meaning: e.target.value } : x)) })} aria-label={`Idea ${c.id} of ${p.ref}`} /> : <span className="grow">{c.meaning}</span>}
                    {edit ? <input className="input tabular" type="number" min={0} step={0.5} style={{ width: 70 }} value={c.points} onChange={(e) => set(i, { concepts: p.concepts.map((x, j) => (j === k ? { ...x, points: Number(e.target.value) || 0 } : x)) })} aria-label={`Points of ${c.id}`} /> : <span className="tabular">{c.points} pt</span>}
                    {edit ? <label className="row" style={{ gap: 4, fontSize: 12.5 }}><input type="checkbox" checked={c.required} onChange={(e) => set(i, { concepts: p.concepts.map((x, j) => (j === k ? { ...x, required: e.target.checked } : x)) })} />required</label> : c.required && <span className="chip chip--sm">required</span>}
                    {c.week ? <span className="muted" style={{ fontSize: 12 }}>week {c.week}</span> : null}
                  </div>
                  {edit ? <textarea className="textarea" rows={3} value={c.accepted.join('\n')} onChange={(e) => set(i, { concepts: p.concepts.map((x, j) => (j === k ? { ...x, accepted: lines(e.target.value) } : x)) })} aria-label={`Accepted wordings of ${c.id}, one per line`} />
                    : <p className="secondary" style={{ margin: 0, fontSize: 12.5 }}><b>May be written as:</b> {c.accepted.join(' · ')}</p>}
                  {edit ? <input className="input" placeholder="What the student reads when this idea is missing" value={p.feedback.find((f) => f.conceptId === c.id)?.ifMissing ?? ''}
                    onChange={(e) => set(i, { feedback: [...p.feedback.filter((f) => f.conceptId !== c.id), { conceptId: c.id, ifMissing: e.target.value }] })} aria-label={`Feedback when ${c.id} is missing`} />
                    : <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>If missing, the student reads: {p.feedback.find((f) => f.conceptId === c.id)?.ifMissing ?? '—'}</p>}
                </div>
              ))}
            </div>
            {p.numbers?.length ? (
              <div className="stack" style={{ gap: 4 }}>
                {p.numbers.map((n, k) => (
                  <div key={k} className="stack" style={{ gap: 2 }}>
                    <span style={{ fontSize: 13 }}><b>{n.label}:</b> {n.value}{n.unit ? ` ${n.unit}` : ''}, tolerance {n.tolerance}</span>
                    {edit ? <textarea className="textarea" rows={2} value={n.acceptedForms.join('\n')} onChange={(e) => set(i, { numbers: (p.numbers ?? []).map((x, j) => (j === k ? { ...x, acceptedForms: lines(e.target.value) } : x)) })} aria-label={`Accepted forms of ${n.label}, one per line`} />
                      : <span className="secondary" style={{ fontSize: 12.5 }}>Accepted forms: {n.acceptedForms.join(' · ')}</span>}
                  </div>
                ))}
              </div>
            ) : null}
            {edit ? (
              <>
                <label className="field" style={{ gap: 4 }}><span className="field-label" style={{ fontSize: 12.5 }}>Part credit</span><textarea className="textarea" rows={2} value={p.partialCredit} onChange={(e) => set(i, { partialCredit: e.target.value })} /></label>
                <label className="field" style={{ gap: 4 }}><span className="field-label" style={{ fontSize: 12.5 }}>Earns nothing (one per line)</span><textarea className="textarea" rows={3} value={p.notCredit.join('\n')} onChange={(e) => set(i, { notCredit: lines(e.target.value) })} /></label>
              </>
            ) : (
              <>
                <p className="secondary" style={{ margin: 0, fontSize: 12.5 }}><b>Part credit:</b> {p.partialCredit}</p>
                <p className="secondary" style={{ margin: 0, fontSize: 12.5 }}><b>Earns nothing:</b> {p.notCredit.join(' · ')}</p>
              </>
            )}
            <details><summary className="muted" style={{ fontSize: 12.5 }}>Sample answers and their scores ({p.examples.length})</summary>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{p.examples.map((e, k) => <li key={k} style={{ fontSize: 12.5 }}><b className="tabular">{e.score}/{p.points}</b> {e.answer} <span className="muted">({e.why})</span></li>)}</ul></details>
          </section>
        );
      })}
    </div>
  );
}
