/**
 * The final assessment, chosen from the week planner: which parts it has (switch a part off to remove it),
 * their points, what each part looks like (format) and notes for the AI. The parts are created in step 7.
 */
import { useEffect, useState } from 'react';
import { BookOpenCheck, Briefcase, MessagesSquare, Sparkles } from 'lucide-react';
import { Modal } from '../../components/ui';
import { FINAL_FORMATS, type CourseDoc, type FinalKind } from '../../../shared/course.ts';
import { useApp } from '../../store/app';

const ICON: Record<FinalKind, typeof Briefcase> = { capstone_project: Briefcase, spoken_interview: MessagesSquare, case_study: BookOpenCheck, enrichment_assessment: Sparkles };

export function FinalPartsModal({ doc, open, onClose }: { doc: CourseDoc; open: boolean; onClose: () => void }) {
  const act = useApp((s) => s.act);
  const target = doc.profile.finalPct;
  const sel = doc.final.branches.filter((b) => b.selected);
  const total = sel.reduce((s, b) => s + b.points, 0);
  const patch = (kind: FinalKind, body: Record<string, unknown>, done?: string) => act(doc.id, 'PATCH', `/final/${kind}`, body, done);
  return (
    <Modal open={open} onClose={onClose} title="Final assessment parts" width={760}
      footer={<><span className={total === target ? 'muted' : 'field-error'} style={{ marginRight: 'auto', fontSize: 13 }}>{sel.length} part{sel.length === 1 ? '' : 's'} · {total} of {target} points{total !== target ? ` (must add up to ${target})` : ''}</span><button className="btn btn--primary" onClick={onClose}>Done</button></>}>
      <div className="stack" style={{ gap: 12 }}>
        <p className="secondary" style={{ margin: 0 }}>The last week holds only the final assessment ({target} of 100 points). Modules 7 to 11 each used one main part worth all {target} points (one used two). Switch one part on: it takes all {target} points. Choose a second part only when you want a split, and set the points of each. The AI creates each part in step 7 from this.</p>
        {doc.final.branches.map((b) => <Part key={b.kind} doc={doc} kind={b.kind} onPatch={patch} />)}
        {doc.outline?.approved && <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>The outline is approved: switching parts or changing points counts as a change to approve again in step 4.</p>}
      </div>
    </Modal>
  );
}

function Part({ doc, kind, onPatch }: { doc: CourseDoc; kind: FinalKind; onPatch: (k: FinalKind, b: Record<string, unknown>, done?: string) => unknown }) {
  const b = doc.final.branches.find((x) => x.kind === kind)!;
  const F = FINAL_FORMATS[kind]; const Icon = ICON[kind];
  const [notes, setNotes] = useState(b.notes ?? ''); const [own, setOwn] = useState(b.format && !F.formats.includes(b.format) ? b.format : '');
  useEffect(() => { setNotes(b.notes ?? ''); }, [b.notes]);
  const made = !!b.markdown;
  return (
    <section className="part-card" data-off={!b.selected || undefined} aria-label={F.label}>
      <div className="row">
        <Icon aria-hidden="true" style={{ width: 20, color: 'var(--c-accent-text)', flex: 'none' }} />
        <span className="grow"><strong>{F.label}</strong><span className="muted" style={{ display: 'block', fontSize: 12.5 }}>{F.what}{made ? ' · already created in step 7' : ''}</span></span>
        <label className="row" style={{ gap: 6, fontSize: 13 }}>Points<input key={`${kind}-${b.points}`} className="input tabular" style={{ width: 64, minHeight: 32 }} defaultValue={b.points} disabled={!b.selected} aria-label={`Points for ${F.label}`}
          onBlur={(e) => Number(e.target.value) !== b.points && onPatch(kind, { points: Number(e.target.value) || 0 })} /></label>
        <label className="switch" title={b.selected ? 'Switch off (remove this part)' : 'Switch on'}><input type="checkbox" checked={b.selected} onChange={(e) => onPatch(kind, { selected: e.target.checked }, e.target.checked ? `${F.label} added` : `${F.label} removed. Give its points to another part.`)} /><span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span><span className="sr-only">Include {F.label}</span></label>
      </div>
      {b.selected && (
        <>
          <div><span className="field-label" style={{ fontSize: 12.5 }}>What it looks like</span>
            <div className="part-formats" role="radiogroup" aria-label={`Format of ${F.label}`}>
              {F.formats.map((f) => <button key={f} type="button" role="radio" aria-checked={b.format === f} className="chip chip--lg toggle-chip" aria-pressed={b.format === f} onClick={() => onPatch(kind, { format: b.format === f ? '' : f })}>{f}</button>)}
              <input className="input" style={{ minHeight: 30, width: 220, fontSize: 13 }} placeholder="Or write your own format" value={own} onChange={(e) => setOwn(e.target.value)} onBlur={() => own.trim() && own !== b.format && onPatch(kind, { format: own })} aria-label="Your own format" />
            </div>
          </div>
          <label className="field" style={{ gap: 4 }}><span className="field-label" style={{ fontSize: 12.5 }}>Notes for the AI (optional)</span>
            <textarea className="textarea" rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (b.notes ?? '') && onPatch(kind, { notes })}
              placeholder={kind === 'capstone_project' ? 'e.g. Teams of 3; they use their own business idea from week 1; 10-page limit.' : kind === 'spoken_interview' ? 'e.g. 10 minutes per student; questions about their capstone numbers.' : kind === 'case_study' ? 'e.g. Use a real Indonesian company case from my references, with its numbers and pages.' : 'e.g. Optional for strong students; a 500-word reflection.'} /></label>
        </>
      )}
    </section>
  );
}

