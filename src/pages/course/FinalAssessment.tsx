/**
 * Step 7 · Final assessment (round 9). Shaped after the week-8 outputs of Modules 7-11: every chosen part (a module
 * often has two or more, e.g. a case study and a spoken interview) is shown on the page at once, each with its
 * student brief, its lecturer-only guide (model answers, examiner's question bank), its rubric and, for an online
 * quiz, its questions. Everything can be edited; creating a part first asks for its format and notes.
 */
import { useEffect, useState } from 'react';
import { Award, BookOpenCheck, Briefcase, Check, ClipboardList, FileText, Mic, Pencil, Plus, RefreshCw, Sparkles, Table2, TriangleAlert, Wand2, X } from 'lucide-react';
import { Modal, StateChip } from '../../components/ui';
import { FINAL_FORMATS, QUIZ_DEFAULTS, type CourseDoc, type FinalBranch, type FinalKind, type QuizSettings } from '../../../shared/course.ts';
import { NOTE_EXAMPLES } from '../../components/guide/NotesForAI';
import { cleanSettings, finalChecks, isQuizFormat, planCounts } from '../../../shared/quiz.ts';
import { textStyle } from '../../../shared/style.ts';
import { isBusy, useApp } from '../../store/app';
import { CheckList, ErrorNote, Md, Working } from './common';
import { AddQuestion, QuestionCard, QuizTools } from './QuizEditor';
import { MarkingTab } from './Marking';
import { needsGrading, renderGuide } from '../../../shared/marking.ts';

const ICON: Record<FinalKind, typeof Award> = { capstone_project: Award, spoken_interview: Mic, case_study: Briefcase, enrichment_assessment: Sparkles };
const PURPOSE: Record<FinalKind, string> = {
  capstone_project: 'A project that brings the whole course together.',
  spoken_interview: 'Students explain and defend their work in a short interview.',
  case_study: 'Students analyse a case with the course tools.',
  enrichment_assessment: 'A stretch task, or an auto-marked online quiz.',
};
/** What the lecturer guide holds, per part (shown above it). */
const GUIDE_IS: Record<FinalKind, string> = {
  case_study: 'Key concepts, a model answer for every question, what an excellent answer adds, common mistakes, marking notes.',
  capstone_project: 'What a strong project shows, common pitfalls, questions for feedback or a defence, moderation notes.',
  spoken_interview: "The examiner's pack: role and setting, opening question, question bank with probes, strong-answer signs and red flags.",
  enrichment_assessment: 'What an excellent response shows and feedback prompts (or, for a quiz, how the questions map to the competencies).',
};

export function FinalAssessment({ doc }: { doc: CourseDoc }) {
  const act = useApp((s) => s.act);
  const [create, setCreate] = useState<FinalKind[] | null>(null);
  const sel = doc.final.branches.filter((b) => b.selected);
  const total = sel.reduce((s, b) => s + b.points, 0);
  const target = doc.profile.finalPct;
  const busy = isBusy(doc, 'final');
  const covered = new Set(sel.flatMap((b) => b.competencies ?? []));
  const missing = sel.filter((b) => !b.markdown);
  return (
    <div className="stack" style={{ gap: 22 }}>
      <section>
        <div className="section-head"><h2>1. Choose the part</h2><p>Modules 7 to 11 each used one main part worth all {target} points (one used two). Switch one part on and it takes all {target} points; choose a second only when you want a split. Only switched-on parts are created.</p></div>
        <div className="branch-grid">
          {doc.final.branches.map((b) => {
            const Icon = ICON[b.kind];
            return (
              <div key={b.kind} className="branch card" data-on={b.selected || undefined}>
                <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}><span className="branch-icon"><Icon aria-hidden="true" /></span><span className="spacer" />{b.selected && <StateChip state={b.state} />}
                  <label className="switch"><input type="checkbox" checked={b.selected} onChange={(e) => act(doc.id, 'PATCH', `/final/${b.kind}`, { selected: e.target.checked })} /><span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span><span className="sr-only">Include {b.label}</span></label></div>
                <strong className="branch-title">{b.label}</strong>
                <p className="secondary" style={{ fontSize: 'var(--t-caption)' }}>{PURPOSE[b.kind]}{b.format ? <><br /><b>Format:</b> {b.format}</> : null}</p>
                <div className="row" style={{ gap: 8, marginTop: 'auto' }}>
                  <label htmlFor={`p-${b.kind}`} className="field-label">Points</label>
                  <input id={`p-${b.kind}`} key={`${b.kind}-${b.points}`} className="input tabular" style={{ width: 72, minHeight: 34 }} defaultValue={b.points} disabled={!b.selected} onBlur={(e) => Number(e.target.value) !== b.points && act(doc.id, 'PATCH', `/final/${b.kind}`, { points: Number(e.target.value) || 0 })} />
                  <span className="spacer" />{b.selected && b.markdown && <a className="btn btn--sm" href={`#part-${b.kind}`}>Read</a>}
                </div>
              </div>
            );
          })}
        </div>
        <div className="total-bar card">
          <div className="grow"><strong className="tabular">{total} of {target} points</strong> {total === target ? <span className="chip" data-tone="success"><Check />Adds up</span> : <span className="chip" data-tone="warning"><TriangleAlert />{total < target ? `${target - total} points missing` : `${total - target} points too many`}</span>}</div>
          {missing.length > 0
            ? <button className="btn btn--accent" disabled={busy || total !== target} onClick={() => setCreate(missing.map((b) => b.kind))}><Wand2 />{missing.length === sel.length ? `Create ${sel.length === 1 ? 'the part' : `the ${sel.length} parts`}` : `Create the ${missing.length} missing part${missing.length > 1 ? 's' : ''}`}…</button>
            : sel.length > 0 && <span className="chip chip--lg" data-tone="success"><Check />All {sel.length} parts created</span>}
        </div>
        <Working doc={doc} kind="final" title="Creating the final assessment" />
        <ErrorNote text={sel.find((b) => b.error)?.error} />
      </section>

      {sel.some((b) => b.competencies?.length) && (
        <section>
          <div className="section-head"><h2>2. Is every competency assessed?</h2></div>
          <div className="cover-chips">{doc.design!.competencies.map((c) => <span key={c.id} className="chip chip--lg" data-tone={covered.has(c.id) ? 'success' : 'warning'}>{covered.has(c.id) ? <Check /> : <TriangleAlert />}{c.title}</span>)}</div>
        </section>
      )}

      {sel.length > 0 && (
        <section>
          <div className="section-head"><h2>3. Your final assessment: {sel.length} part{sel.length > 1 ? 's' : ''}</h2><p>Every part below, one after the other. Read, edit and approve each one.</p></div>
          {sel.length > 1 && (
            <nav className="part-jump" aria-label="Jump to a part">
              {sel.map((b) => { const Icon = ICON[b.kind]; return <a key={b.kind} href={`#part-${b.kind}`} className="part-jump-a"><Icon aria-hidden="true" /><span>{b.label}</span><em className="tabular">{b.points} pt</em><StateChip state={b.state} /></a>; })}
            </nav>
          )}
          <div className="stack" style={{ gap: 18 }}>
            {sel.map((b) => <PartCard key={b.kind} doc={doc} b={b} busy={busy} onCreate={() => setCreate([b.kind])} />)}
          </div>
        </section>
      )}
      {create && <CreatePartsModal doc={doc} kinds={create} onClose={() => setCreate(null)} />}
    </div>
  );
}

/** Before the AI creates parts: the format and notes for each, and the quiz size for an online quiz. */
function CreatePartsModal({ doc, kinds, onClose }: { doc: CourseDoc; kinds: FinalKind[]; onClose: () => void }) {
  const act = useApp((s) => s.act);
  const parts = kinds.map((k) => doc.final.branches.find((b) => b.kind === k)!).filter(Boolean);
  const [st, setSt] = useState<Record<string, { format: string; notes: string; quiz: QuizSettings; file: boolean }>>(() => Object.fromEntries(parts.map((b) => [b.kind, { format: b.format ?? '', notes: b.notes ?? '', file: !!b.fileHandIn, quiz: b.quizSettings ?? { ...QUIZ_DEFAULTS, count: 20 } }])));
  const set = (k: string, patch: Partial<{ format: string; notes: string; quiz: QuizSettings; file: boolean }>) => setSt((x) => ({ ...x, [k]: { ...x[k], ...patch } }));
  const again = parts.some((b) => b.markdown);
  const calls = parts.reduce((a, b) => a + (isQuizFormat({ kind: b.kind, format: st[b.kind].format }) ? 3 : b.kind === 'spoken_interview' ? 1 : 10), 0);
  const go = () => {
    act(doc.id, 'POST', '/final/generate', { kinds, parts: Object.fromEntries(parts.map((b) => [b.kind, { format: st[b.kind].format, notes: st[b.kind].notes, fileHandIn: st[b.kind].file, quizSettings: cleanSettings(st[b.kind].quiz) }])) });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={again ? `Create ${parts.length > 1 ? 'these parts' : `the ${parts[0].label.toLowerCase()}`} again` : `Create ${parts.length > 1 ? `${parts.length} parts` : `the ${parts[0].label.toLowerCase()}`}`} width={780}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--accent" onClick={go}><Wand2 />Create {parts.length > 1 ? `${parts.length} parts` : 'it'}</button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <div>
          <strong>What happens</strong>
          <ul className="what-list">
            <li>For each part the AI writes a <b>student brief</b> with an answer field under every question, a separate <b>lecturer guide</b> and <b>marking guide</b> (never given to students), a <b>rubric</b> and the outcomes, from weeks 1-{doc.weeksCount - 1} only. It then tests the marking with six test answers per question.</li>
            <li>A case study uses a real case from your references when one fits, with its document and page.</li>
            <li>The parts know about each other (for example, an interview about the capstone) and do not test the same thing twice.</li>
            <li>You can edit every part afterwards; nothing is approved until you approve it.{again ? ' Creating again replaces your edits of these parts.' : ''}</li>
            <li className="muted">{calls} AI text call{calls > 1 ? 's' : ''} (a few cents).</li>
          </ul>
        </div>
        {parts.map((b) => {
          const F = FINAL_FORMATS[b.kind]; const Icon = ICON[b.kind]; const s = st[b.kind]; const quiz = isQuizFormat({ kind: b.kind, format: s.format });
          const c = planCounts(cleanSettings(s.quiz));
          return (
            <section key={b.kind} className="part-card">
              <div className="row"><Icon aria-hidden="true" style={{ width: 20, color: 'var(--c-accent-text)', flex: 'none' }} /><span className="grow"><strong>{F.label}</strong> <span className="muted tabular">· {b.points} points</span></span></div>
              <div><span className="field-label" style={{ fontSize: 12.5 }}>What it looks like</span>
                <div className="part-formats" role="radiogroup" aria-label={`Format of ${F.label}`}>
                  {F.formats.map((f) => <button key={f} type="button" role="radio" aria-checked={s.format === f} className="chip chip--lg toggle-chip" aria-pressed={s.format === f} onClick={() => set(b.kind, { format: s.format === f ? '' : f })}>{f}</button>)}
                  <input className="input" style={{ minHeight: 30, width: 220, fontSize: 13 }} placeholder="Or write your own format" value={F.formats.includes(s.format) ? '' : s.format} onChange={(e) => set(b.kind, { format: e.target.value })} aria-label="Your own format" />
                </div>
              </div>
              {quiz && (
                <div className="row-wrap" style={{ gap: 10, alignItems: 'end' }}>
                  <label className="field" style={{ width: 150 }}><span className="field-label">Questions</span><input className="input tabular" type="number" min={3} max={40} value={s.quiz.count} onChange={(e) => set(b.kind, { quiz: { ...s.quiz, count: Number(e.target.value) || 0 } })} /></label>
                  {(['easy', 'medium', 'hard'] as const).map((k) => <label key={k} className="field" style={{ width: 120 }}><span className="field-label">{k[0].toUpperCase() + k.slice(1)} %</span><input className="input tabular" type="number" min={0} max={100} step={5} value={s.quiz[k]} onChange={(e) => set(b.kind, { quiz: { ...s.quiz, [k]: Number(e.target.value) || 0 } })} /></label>)}
                  <span className="muted" style={{ fontSize: 12.5, paddingBottom: 8 }}>{c.easy} easy, {c.medium} medium, {c.hard} hard</span>
                </div>
              )}
              {!quiz && b.kind !== 'spoken_interview' && (
                <label className="row" style={{ gap: 8, fontSize: 13 }}><input type="checkbox" checked={s.file} onChange={(e) => set(b.kind, { file: e.target.checked })} />Students hand in a file (for example a pitch deck or a spreadsheet), one file for each milestone. Otherwise every answer is written on the web in a labelled field.</label>
              )}
              <label className="field" style={{ gap: 4 }}><span className="field-label" style={{ fontSize: 12.5 }}>Notes and tips for the AI (optional)</span>
                <textarea className="textarea" rows={2} value={s.notes} maxLength={1500} onChange={(e) => set(b.kind, { notes: e.target.value })} placeholder="e.g. who the students are, a case to use, team size, length, what to avoid" /></label>
              <div className="note-ex">{NOTE_EXAMPLES.final.map((t) => <button key={t} type="button" className="chip toggle-chip" onClick={() => set(b.kind, { notes: s.notes.trim() ? `${s.notes.trim()}\n${t}` : t })}><Plus />{t}</button>)}</div>
            </section>
          );
        })}
      </div>
    </Modal>
  );
}

type Tab = 'brief' | 'guide' | 'marking' | 'rubric' | 'questions';
/** One part: its header, checks, and tabs for the student brief, lecturer guide, rubric and questions. */
function PartCard({ doc, b, busy, onCreate }: { doc: CourseDoc; b: FinalBranch; busy: boolean; onCreate: () => void }) {
  const act = useApp((s) => s.act);
  const quiz = isQuizFormat(b);
  const [tab, setTab] = useState<Tab>('brief');
  const Icon = ICON[b.kind];
  const patch = (body: Record<string, unknown>, done: string) => act(doc.id, 'PATCH', `/final/${b.kind}`, body, done);
  const tabs: { id: Tab; label: string; icon: typeof Award; show: boolean }[] = [
    { id: 'brief', label: 'Student brief', icon: FileText, show: true },
    { id: 'guide', label: 'Lecturer guide', icon: BookOpenCheck, show: true },
    { id: 'marking', label: `Marking${b.markingTest && b.markingTest.ok ? ' ✓' : ''}`, icon: ClipboardList, show: needsGrading(b, quiz) && !!b.grading?.length },
    { id: 'rubric', label: 'Rubric', icon: Table2, show: !quiz || !!b.rubric?.length },
    { id: 'questions', label: `Questions${b.questions?.length ? ` (${b.questions.length})` : ''}`, icon: ClipboardList, show: !!b.questions },
  ];
  const parts = (doc.design?.competencies ?? []).flatMap((c) => c.subs.map((s) => s.id));
  // checked here with the current rules (parts created before round 9 show the new checks too)
  const checks = b.markdown ? finalChecks(b, textStyle(doc), doc) : [];
  return (
    <article id={`part-${b.kind}`} className="final-part card">
      <header className="fp-head">
        <span className="branch-icon"><Icon aria-hidden="true" /></span>
        <div className="grow">
          <h3>{b.label}</h3>
          <p className="muted">{b.points} points{b.format ? ` · ${b.format}` : ''}{b.edited ? ' · edited by you' : ''}</p>
        </div>
        <StateChip state={b.state} />
        {!b.markdown
          ? <button className="btn btn--accent" disabled={busy || b.state === 'GENERATING'} onClick={onCreate}><Wand2 />Create it…</button>
          : b.state !== 'APPROVED' && <>
            <button className="btn" disabled={busy} onClick={onCreate}><RefreshCw />Create again…</button>
            <button className="btn btn--accent" disabled={busy || (checks ?? []).some((c) => c.level === 'fix')} title={(checks ?? []).some((c) => c.level === 'fix') ? 'Fix the items marked "Fix this" first' : undefined} onClick={() => act(doc.id, 'POST', `/final/${b.kind}/approve`, undefined, `${b.label} approved`)}><Check />Approve</button>
          </>}
      </header>
      {b.state === 'GENERATING' && <p className="muted" style={{ margin: '0 0 8px' }}>Being created…</p>}
      {b.error && <ErrorNote text={b.error} />}
      {!b.markdown ? (
        <p className="secondary" style={{ margin: 0 }}>Not created yet. {b.notes ? `Your notes: “${b.notes}”` : 'You can add a format and notes for the AI when you create it.'}</p>
      ) : (
        <>
          {b.outcomes?.length ? <ul className="outcome-chips">{b.outcomes.map((o) => <li key={o}><Check aria-hidden="true" />{o}</li>)}</ul> : null}
          {checks?.length ? <CheckList checks={checks} /> : null}
          <div className="fp-tabs" role="tablist" aria-label={`${b.label} documents`}>
            {tabs.filter((t) => t.show).map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className="fp-tab" onClick={() => setTab(t.id)}><t.icon aria-hidden="true" />{t.label}{t.id === 'guide' && <span className="chip chip--sm">Lecturer only</span>}</button>)}
          </div>
          <div className="fp-body" role="tabpanel">
            {tab === 'brief' && <MdEditor value={b.markdown ?? ''} label="the student brief" onSave={(markdown) => patch({ markdown }, 'Student brief saved')} />}
            {tab === 'guide' && (b.grading?.length ? <>
              <p className="muted" style={{ margin: '0 0 8px', fontSize: 13 }}>The key ideas, ideal answers and part credit below are written from the Marking tab, so the two always agree. Your own notes go underneath. It goes only into the lecturer package.</p>
              <div className="card card--pad"><Md text={renderGuide({ grading: b.grading, guideNotes: undefined }, doc.language)} /></div>
              <MdEditor value={b.guideNotes ?? ''} label="your notes for the lecturer guide" empty="No notes yet." onSave={(guideNotes) => patch({ guideNotes }, 'Notes saved')} />
            </> : <>
              <p className="muted" style={{ margin: '0 0 8px', fontSize: 13 }}>{GUIDE_IS[b.kind]} It goes only into the lecturer package.</p>
              <MdEditor value={b.guide ?? ''} label="the lecturer guide" empty="No lecturer guide yet: create the part again, or write it here." onSave={(guide) => patch({ guide }, 'Lecturer guide saved')} />
            </>)}
            {tab === 'marking' && <MarkingTab doc={doc} b={b} busy={busy} />}
            {tab === 'rubric' && <RubricEditor rubric={b.rubric ?? []} onSave={(rubric) => patch({ rubric }, 'Rubric saved')} />}
            {tab === 'questions' && b.questions && (
              <div className="stack" style={{ gap: 12 }}>
                <div className="row-wrap" style={{ gap: 8 }}><QuizTools doc={doc} bankRef={`final-${b.kind}`} questions={b.questions} checks={checks} busy={busy} /></div>
                <ol className="questions">{b.questions.map((q, i) => <li key={q.id}><QuestionCard doc={doc} bankRef={`final-${b.kind}`} q={q} n={i + 1} checks={checks} competencies={parts} busy={busy} /></li>)}</ol>
                <AddQuestion doc={doc} bankRef={`final-${b.kind}`} busy={busy} />
              </div>
            )}
          </div>
        </>
      )}
    </article>
  );
}

/** Read a Markdown document, or edit it as text. */
function MdEditor({ value, label, onSave, empty }: { value: string; label: string; onSave: (v: string) => void; empty?: string }) {
  const [edit, setEdit] = useState(false); const [text, setText] = useState(value);
  useEffect(() => { if (!edit) setText(value); }, [value, edit]);
  if (!edit) return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row"><span className="spacer" /><button className="btn btn--sm" onClick={() => setEdit(true)}><Pencil />Edit {label}</button></div>
      {value.trim() ? <div className="card card--pad"><Md text={value} /></div> : <p className="muted">{empty ?? 'Empty.'}</p>}
    </div>
  );
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Markdown: “#” headings, “-” bullets, “**bold**”, tables with “|”.</p>
      <textarea className="textarea md-edit" value={text} onChange={(e) => setText(e.target.value)} rows={22} aria-label={`Edit ${label}`} />
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn" onClick={() => { setText(value); setEdit(false); }}>Cancel</button><button className="btn btn--accent" onClick={() => { onSave(text); setEdit(false); }}><Check />Save</button></div>
    </div>
  );
}

/** The rubric: criteria, weights (adding up to 100%) and what each level looks like. */
function RubricEditor({ rubric, onSave }: { rubric: NonNullable<FinalBranch['rubric']>; onSave: (r: NonNullable<FinalBranch['rubric']>) => void }) {
  const [edit, setEdit] = useState(false); const [rows, setRows] = useState(rubric);
  useEffect(() => { if (!edit) setRows(rubric); }, [rubric, edit]);
  const levels = Math.max(4, ...rows.map((r) => r.levels.length));
  const sum = rows.reduce((a, r) => a + (Number(r.weight) || 0), 0);
  const names = ['Excellent', 'Good', 'Adequate', 'Needs work', 'Level 5'];
  if (!edit) return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row"><span className={Math.abs(sum - 100) <= 1 ? 'muted' : 'field-error'}>Weights: {sum}%</span><span className="spacer" /><button className="btn btn--sm" onClick={() => setEdit(true)}><Pencil />Edit the rubric</button></div>
      {rows.length ? (
        <div className="table-wrap"><table className="table rubric"><thead><tr><th>What is marked</th><th>Weight</th>{Array.from({ length: levels }, (_, i) => <th key={i}>{names[i]}</th>)}</tr></thead>
          <tbody>{rows.map((r, k) => <tr key={k}><td><strong>{r.criterion}</strong></td><td className="tabular">{r.weight}%</td>{Array.from({ length: levels }, (_, i) => <td key={i} className="secondary" style={{ fontSize: 'var(--t-caption)' }}>{r.levels[i] ?? ''}</td>)}</tr>)}</tbody></table></div>
      ) : <p className="muted">No rubric yet.</p>}
    </div>
  );
  const setRow = (k: number, patch: Partial<(typeof rows)[number]>) => setRows((x) => x.map((r, i) => (i === k ? { ...r, ...patch } : r)));
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="table-wrap"><table className="table rubric rubric-edit"><thead><tr><th>What is marked</th><th>Weight %</th>{names.slice(0, 4).map((n) => <th key={n}>{n}</th>)}<th aria-label="Remove" /></tr></thead>
        <tbody>{rows.map((r, k) => (
          <tr key={k}>
            <td><textarea className="textarea" rows={2} value={r.criterion} onChange={(e) => setRow(k, { criterion: e.target.value })} aria-label={`Criterion ${k + 1}`} /></td>
            <td><input className="input tabular" type="number" min={0} max={100} value={r.weight} onChange={(e) => setRow(k, { weight: Number(e.target.value) || 0 })} style={{ width: 72 }} aria-label={`Weight of criterion ${k + 1}`} /></td>
            {[0, 1, 2, 3].map((i) => <td key={i}><textarea className="textarea" rows={3} value={r.levels[i] ?? ''} onChange={(e) => setRow(k, { levels: Array.from({ length: 4 }, (_, j) => (j === i ? e.target.value : r.levels[j] ?? '')) })} aria-label={`${names[i]} for criterion ${k + 1}`} /></td>)}
            <td><button className="icon-btn" aria-label={`Remove criterion ${k + 1}`} onClick={() => setRows(rows.filter((_, i) => i !== k))}><X /></button></td>
          </tr>
        ))}</tbody></table></div>
      <div className="row" style={{ gap: 8 }}>
        <button className="link-btn" onClick={() => setRows([...rows, { criterion: '', weight: 0, levels: ['', '', '', ''] }])}><Plus />Add a criterion</button>
        <span className={Math.abs(sum - 100) <= 1 ? 'muted' : 'field-error'} style={{ fontSize: 13 }}>Weights: {sum}%{Math.abs(sum - 100) > 1 ? ' (must add up to 100%)' : ''}</span>
        <span className="spacer" />
        <button className="btn" onClick={() => { setRows(rubric); setEdit(false); }}>Cancel</button>
        <button className="btn btn--accent" onClick={() => { onSave(rows); setEdit(false); }}><Check />Save</button>
      </div>
    </div>
  );
}
