import { useEffect, useState } from 'react';
import { BookOpenText, Check, Pencil, Plus, X } from 'lucide-react';
import type { CourseDoc, CourseTerm } from '../../../shared/course.ts';
import { useApp } from '../../store/app';

/**
 * The course term list (brief 01): one word per idea, used by every writer, the quizzes and the subtitles. It fills
 * itself from each approved glossary; the lecturer can correct a word, add a term or mark one to stay in English.
 */
export function CourseTerms({ doc }: { doc: CourseDoc }) {
  const act = useApp((s) => s.act);
  const terms = doc.terms ?? [];
  const [edit, setEdit] = useState(false);
  const [rows, setRows] = useState<CourseTerm[]>(terms);
  useEffect(() => { if (!edit) setRows(doc.terms ?? []); }, [doc.terms, edit]);
  const setRow = (k: number, p: Partial<CourseTerm>) => setRows(rows.map((r, i) => (i === k ? { ...r, ...p } : r)));
  const save = async () => { const ok = await act(doc.id, 'PUT', '/terms', { terms: rows.filter((r) => r.term.trim()) }, 'Course terms saved'); if (ok) setEdit(false); };

  return (
    <details className="card" style={{ marginTop: 20, padding: '14px 18px' }}>
      <summary className="row" style={{ gap: 8, cursor: 'pointer' }}>
        <BookOpenText aria-hidden="true" /><strong>Course terms</strong>
        <span className="chip">{terms.length}</span>
        <span className="muted" style={{ fontSize: 13 }}>One word for each idea, so the readings, quizzes and subtitles all say the same thing.</span>
      </summary>
      <div className="stack" style={{ gap: 10, marginTop: 12 }}>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          The list fills itself when you approve a week with a glossary. The writers use exactly these words from that week on. Change a word here and the next texts you write use the new word; texts already written stay as they are.
        </p>
        {!terms.length && !edit ? <p className="muted" style={{ margin: 0 }}>No terms yet. Approve a week that has a glossary, or add terms yourself.</p> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Term students read</th><th>English term, as the video says it</th><th>Keep in English</th><th>Short meaning</th><th>First week</th>{edit && <th aria-label="Remove" />}</tr></thead>
            <tbody>{(edit ? rows : terms).map((r, k) => (
              <tr key={k}>
                {edit ? <>
                  <td><input className="input" value={r.term} onChange={(e) => setRow(k, { term: e.target.value })} aria-label={`Term ${k + 1}`} /></td>
                  <td><input className="input" value={r.en ?? ''} onChange={(e) => setRow(k, { en: e.target.value || undefined })} aria-label={`English term ${k + 1}`} /></td>
                  <td><input type="checkbox" checked={!!r.keepEnglish} onChange={(e) => setRow(k, { keepEnglish: e.target.checked || undefined })} aria-label={`Keep term ${k + 1} in English`} /></td>
                  <td><textarea className="textarea" rows={2} value={r.definition} onChange={(e) => setRow(k, { definition: e.target.value })} aria-label={`Meaning of term ${k + 1}`} /></td>
                  <td><input className="input tabular" type="number" min={1} max={doc.weeksCount} value={r.firstWeek} onChange={(e) => setRow(k, { firstWeek: Number(e.target.value) || 1 })} style={{ width: 64 }} aria-label={`First week of term ${k + 1}`} /></td>
                  <td><button className="icon-btn" aria-label={`Remove term ${k + 1}`} onClick={() => setRows(rows.filter((_, i) => i !== k))}><X /></button></td>
                </> : <>
                  <td><strong>{r.term}</strong></td><td>{r.en ? <em>{r.en}</em> : <span className="muted">none</span>}</td><td>{r.keepEnglish ? 'Yes' : ''}</td><td>{r.definition}</td><td className="tabular">{r.firstWeek}</td>
                </>}
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <div className="row" style={{ gap: 8 }}>
          {edit ? <>
            <button className="link-btn" onClick={() => setRows([...rows, { term: '', definition: '', firstWeek: 1 }])}><Plus />Add a term</button>
            <span className="spacer" />
            <button className="btn" onClick={() => { setRows(terms); setEdit(false); }}>Cancel</button>
            <button className="btn btn--accent" onClick={save}><Check />Save</button>
          </> : <button className="btn btn--sm" onClick={() => { setRows(terms); setEdit(true); }}><Pencil />Edit the terms</button>}
        </div>
      </div>
    </details>
  );
}
