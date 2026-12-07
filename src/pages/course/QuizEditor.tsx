/**
 * Quiz pieces for step 7 (round 9): the "write the quiz" window (number of questions, difficulty mix, question
 * types, notes and tips), the question card (read, edit, rewrite with AI, delete), the question editor and the
 * "add a question" bar. Used for weekly quizzes ("w3") and a final part that is an online quiz ("final-<kind>").
 */
import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, ChevronDown, Lightbulb, Pencil, Plus, Shuffle, Sparkles, Trash2, TriangleAlert, Wand2, X } from 'lucide-react';
import { Modal } from '../../components/ui';
import { NotesForAI } from '../../components/guide/NotesForAI';
import { QUIZ_DEFAULTS, type Check as CheckT, type CourseDoc, type Question, type QuizSettings } from '../../../shared/course.ts';
import { cleanSettings, flagsOf, materialRefs, planCounts, sequenceOf } from '../../../shared/quiz.ts';
import { useApp } from '../../store/app';
import { subTitle } from './ItemEditor';

const TYPE = { mc: 'One answer', tf: 'True or false', multi: 'Choose all that apply' };
const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;

/** Three shares that add up to 100, with the number of questions each gives. */
function MixRow({ label, keys, names, st, set }: { label: string; keys: ('easy' | 'medium' | 'hard')[] | ('mc' | 'tf' | 'multi')[]; names: string[]; st: QuizSettings; set: (s: QuizSettings) => void }) {
  const counts = planCounts(cleanSettings(st)) as Record<string, number>;
  const sum = keys.reduce((a, k) => a + (Number((st as unknown as Record<string, number>)[k]) || 0), 0);
  return (
    <fieldset className="mix">
      <legend className="field-label">{label} <span className={sum === 100 ? 'muted' : 'field-error'}>({sum}%{sum !== 100 ? ', will be scaled to 100%' : ''})</span></legend>
      <div className="mix-row">
        {keys.map((k, i) => (
          <label key={k} className="mix-cell">
            <span>{names[i]}</span>
            <span className="row" style={{ gap: 4 }}><input className="input tabular" type="number" min={0} max={100} step={5} value={(st as unknown as Record<string, number>)[k]} onChange={(e) => set({ ...st, [k]: Number(e.target.value) || 0 })} aria-label={`${names[i]} share in percent`} />%</span>
            <em className="tabular">{counts[k]} question{counts[k] === 1 ? '' : 's'}</em>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The window before the AI writes a quiz: how many questions, how hard, which types, notes and tips. */
export function QuizSetupModal({ open, onClose, title, initial, onWrite, allWeeksOption, lead, notesSaved = '' }: {
  open: boolean; onClose: () => void; title: string; initial?: QuizSettings; onWrite: (s: QuizSettings, notes: string, allWeeks: boolean) => void; allWeeksOption?: boolean; lead: string; notesSaved?: string;
}) {
  const [st, setSt] = useState<QuizSettings>(initial ?? QUIZ_DEFAULTS);
  const [notes, setNotes] = useState(notesSaved);
  const [all, setAll] = useState(false);
  useEffect(() => { if (open) { setSt(initial ?? QUIZ_DEFAULTS); setNotes(notesSaved); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const clean = cleanSettings(st); const c = planCounts(clean);
  return (
    <Modal open={open} onClose={onClose} title={title} width={720}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--accent" onClick={() => { onWrite(clean, notes, all); onClose(); }}><Wand2 />Write {clean.count} questions</button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <div>
          <strong>What happens</strong>
          <ul className="what-list">
            <li>{lead}</li>
            <li>Wrong options are the real mistakes students make, each with the reason it is tempting; the correct answer is not the longest; no "all of the above".</li>
            <li>Every option gets a sentence for the student who picks it, and every question points to the heading in the materials to read again. The correct answers follow a sequence of their own for this quiz.</li>
            <li>A second AI then solves every question <b>without the answer key</b>. Where it chooses differently, the question is flagged for you.</li>
            <li>You can edit every question, add or delete questions, and let the AI rewrite or improve the flagged ones. Nothing is approved until you approve it.</li>
            <li className="muted">Two AI text calls (a few cents).</li>
          </ul>
        </div>
        <label className="field" style={{ maxWidth: 260 }}><span className="field-label">Number of questions</span>
          <input className="input tabular" type="number" min={3} max={40} value={st.count} onChange={(e) => setSt({ ...st, count: Number(e.target.value) || 0 })} /></label>
        <MixRow label="How hard" keys={['easy', 'medium', 'hard']} names={['Easy', 'Medium', 'Hard']} st={st} set={setSt} />
        <MixRow label="Question types" keys={['mc', 'tf', 'multi']} names={['One answer', 'True or false', 'Choose all']} st={st} set={setSt} />
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>{clean.count} questions: {c.easy} easy, {c.medium} medium, {c.hard} hard · {c.mc} one-answer, {c.tf} true/false, {c.multi} choose-all.</p>
        {allWeeksOption && <label className="switch-row"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /><span>Use these settings for every week's quiz</span></label>}
        <NotesForAI step="quiz" value={notes} onChange={setNotes} />
      </div>
    </Modal>
  );
}

/** One question: read it, see why each option is right or tempting, edit it, rewrite it with AI, delete it. */
export function QuestionCard({ doc, bankRef, q, n, checks, competencies, busy, locked }: {
  doc: CourseDoc; bankRef: string; q: Question; n: number; checks?: CheckT[]; competencies: string[]; busy: boolean; locked?: boolean;
}) {
  const act = useApp((s) => s.act);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(false);
  const [ai, setAi] = useState(false); const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const flags = flagsOf(checks, q.id);
  const path = `/questions/${bankRef}/${encodeURIComponent(q.id)}`;
  if (edit) return <QuestionEditor doc={doc} q={q} n={n} competencies={competencies} onCancel={() => setEdit(false)} onSave={async (body) => { await act(doc.id, 'PATCH', path, body, `Question ${n} saved`); setEdit(false); }} />;
  return (
    <article className="question card" data-flag={flags.length || (q.review && !q.review.agrees) ? 'true' : undefined}>
      <div className="q-top">
        <span className="q-n tabular">{n}</span>
        <div className="row-wrap" style={{ gap: 6 }}>
          <span className="chip">{TYPE[q.type]}</span>
          <span className="chip" data-tone={q.difficulty === 'hard' ? 'accent' : q.difficulty === 'medium' ? 'warm' : undefined}>{LEVEL[q.difficulty]}</span>
          <span className="chip">{subTitle(doc, q.competency)}</span>
          {q.edited && <span className="chip" data-tone="success"><Pencil />Edited by you</span>}
        </div>
        <span className="spacer" />
        {!locked && (
          <div className="row" style={{ gap: 4 }}>
            <button className="btn btn--sm btn--ghost" disabled={busy} onClick={() => setEdit(true)}><Pencil />Edit</button>
            <button className="btn btn--sm btn--ghost" disabled={busy} onClick={() => setAi(!ai)} aria-expanded={ai}><Sparkles />Rewrite with AI</button>
            {sure
              ? <button className="btn btn--sm btn--danger-ghost" disabled={busy} onClick={() => act(doc.id, 'DELETE', path, undefined, `Question ${n} deleted`)} onBlur={() => setSure(false)}><Trash2 />Delete it</button>
              : <button className="btn btn--sm btn--ghost" disabled={busy} onClick={() => setSure(true)} aria-label={`Delete question ${n}`}><Trash2 /></button>}
          </div>
        )}
      </div>
      {(flags.length > 0 || (q.review && (!q.review.agrees || q.review.notes.length > 0))) && (
        <div className="q-flags">
          <TriangleAlert aria-hidden="true" />
          <ul>
            {flags.map((f) => <li key={f}>{f}</li>)}
            {q.review && !q.review.agrees && <li><b>The independent check chose {q.review.answer?.length ? q.review.answer.join(', ') : 'nothing'}</b>, not the key. Is the question clear and the key right?</li>}
            {q.review?.notes.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
      )}
      <p className="q-text">{q.text || <em className="muted">Empty question: click Edit to write it.</em>}</p>
      <ul className="options">{q.options.map((o) => (
        <li key={o.id} data-correct={o.correct || undefined}>
          <span className="opt-id">{o.id}</span>
          <span className="grow">{o.text || <em className="muted">empty</em>}{open && o.feedback && <span className="opt-why"><b>Student reads: </b>{o.feedback}</span>}{open && o.why && <span className="opt-why">{o.correct ? 'Why it is right (for you): ' : 'Why it is tempting (for you): '}{o.why}</span>}</span>
          {o.correct ? <span className="chip" data-tone="success"><Check />Correct</span> : <X aria-hidden="true" className="opt-x" />}
        </li>
      ))}</ul>
      <button className="q-expl-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'} the explanation and the reasons<ChevronDown aria-hidden="true" style={{ rotate: open ? '180deg' : '0deg' }} /></button>
      {open && <p className="q-expl">{q.explanation || <em className="muted">No explanation yet.</em>}</p>}
      {open && <p className="q-expl"><BookOpen aria-hidden="true" style={{ width: 14, verticalAlign: '-2px' }} /> <b>Read again:</b> {q.materialRef ? `${q.materialRef}${q.materialWeek ? ` (week ${q.materialWeek})` : ''}` : <em className="muted">no heading yet</em>}</p>}
      {ai && (
        <div className="q-ai">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should change? e.g. make it a calculation with the coffee-shop numbers" maxLength={600} />
          <button className="btn btn--accent btn--sm" disabled={busy} onClick={() => { act(doc.id, 'POST', `${path}/rewrite`, { note }); setAi(false); setNote(''); }}><Wand2 />Rewrite</button>
          <span className="muted" style={{ fontSize: 12 }}>One AI call. It also fixes what is flagged above.</span>
        </div>
      )}
    </article>
  );
}

/** Edit a question by hand: the question, the options, which are correct, why, the explanation, level and part. */
function QuestionEditor({ doc, q, n, competencies, onSave, onCancel }: { doc: CourseDoc; q: Question; n: number; competencies: string[]; onSave: (b: Record<string, unknown>) => void; onCancel: () => void }) {
  const [d, setD] = useState<Question>(() => JSON.parse(JSON.stringify(q)));
  // the headings this question can point back to (its week's, or every week's for the final quiz)
  const refs = useMemo(() => (q.materialWeek ? materialRefs(doc, q.materialWeek) : doc.outline!.weeks.filter((w) => !w.finalWeek && competencies.some((c) => w.competencies.includes(c))).flatMap((w) => materialRefs(doc, w.week))), [doc, q.materialWeek, competencies]);
  const tf = doc.language === 'id-ID' ? ['Benar', 'Salah'] : ['True', 'False'];
  const setType = (type: Question['type']) => setD((x) => ({ ...x, type, options: type === 'tf' ? tf.map((t, k) => ({ id: String.fromCharCode(65 + k), text: t, correct: k === (x.options.findIndex((o) => o.correct) === 1 ? 1 : 0) })) : x.type === 'tf' ? ['A', 'B', 'C', 'D'].map((id, k) => ({ id, text: '', correct: k === 0 })) : x.options }));
  const setOpt = (i: number, patch: Partial<Question['options'][number]>) => setD((x) => ({ ...x, options: x.options.map((o, k) => (k === i ? { ...o, ...patch } : patch.correct && x.type !== 'multi' ? { ...o, correct: false } : o)) }));
  // live hints from the quality rules
  const hint = useMemo(() => {
    if (d.type === 'tf') return '';
    const ls = d.options.map((o) => o.text.trim().length); const min = Math.min(...ls); const max = Math.max(...ls);
    const right = d.options.filter((o) => o.correct).map((o) => o.text.trim().length); const wrong = d.options.filter((o) => !o.correct).map((o) => o.text.trim().length);
    if (right.length && wrong.length && Math.min(...right) > Math.max(...wrong) * 1.1) return 'The correct answer is the longest option: students may guess it from its length.';
    if (min >= 6 && max / min > 1.4) return 'Options differ a lot in length: keep the longest at most 1.4 times the shortest.';
    return '';
  }, [d]);
  return (
    <article className="question card q-edit">
      <div className="q-top"><span className="q-n tabular">{n}</span><strong>Edit the question</strong></div>
      <label className="field"><span className="field-label">Question</span><textarea className="textarea" rows={3} value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} /></label>
      <div className="row-wrap" style={{ gap: 10 }}>
        <label className="field"><span className="field-label">Type</span><select className="select" value={d.type} onChange={(e) => setType(e.target.value as Question['type'])}>{Object.entries(TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="field"><span className="field-label">How hard</span><select className="select" value={d.difficulty} onChange={(e) => setD({ ...d, difficulty: e.target.value as Question['difficulty'] })}>{Object.entries(LEVEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="field grow"><span className="field-label">What it tests</span><select className="select" value={d.competency} onChange={(e) => setD({ ...d, competency: e.target.value })}>{competencies.map((c) => <option key={c} value={c}>{subTitle(doc, c)}</option>)}</select></label>
      </div>
      <div className="field"><span className="field-label">Options ({d.type === 'multi' ? 'tick every correct one' : 'choose the correct one'})</span>
        <ol className="opt-edit">
          {d.options.map((o, i) => (
            <li key={i}>
              <label className="opt-right" title="Correct answer"><input type={d.type === 'multi' ? 'checkbox' : 'radio'} name={`right-${q.id}`} checked={o.correct} onChange={(e) => setOpt(i, { correct: e.target.checked })} /><span className="opt-id">{String.fromCharCode(65 + i)}</span></label>
              <div className="grow stack" style={{ gap: 4 }}>
                <input className="input" value={o.text} disabled={d.type === 'tf'} onChange={(e) => setOpt(i, { text: e.target.value })} placeholder="Option text" aria-label={`Option ${String.fromCharCode(65 + i)}`} />
                <input className="input input--sm" value={o.feedback ?? ''} onChange={(e) => setOpt(i, { feedback: e.target.value })} placeholder={o.correct ? 'What the student reads after picking this' : 'What the student reads: why this is not right and what to think about instead'} aria-label={`Feedback for option ${String.fromCharCode(65 + i)}`} />
                <input className="input input--sm" value={o.why ?? ''} onChange={(e) => setOpt(i, { why: e.target.value })} placeholder={o.correct ? 'Why it is right (for you, not students)' : 'Which mistake makes it tempting, and why it is wrong (for you)'} aria-label={`Reason for option ${String.fromCharCode(65 + i)}`} />
              </div>
              {d.type !== 'tf' && d.options.length > 3 && <button className="icon-btn" aria-label={`Remove option ${String.fromCharCode(65 + i)}`} onClick={() => setD({ ...d, options: d.options.filter((_, k) => k !== i) })}><X /></button>}
            </li>
          ))}
        </ol>
        {d.type !== 'tf' && d.options.length < 6 && <button className="link-btn" onClick={() => setD({ ...d, options: [...d.options, { id: '', text: '', correct: false }] })}><Plus />Add an option</button>}
        {hint && <p className="field-hint warn"><Lightbulb aria-hidden="true" />{hint}</p>}
      </div>
      <label className="field"><span className="field-label">Explanation (shown after answering; do not name option letters)</span><textarea className="textarea" rows={3} value={d.explanation} onChange={(e) => setD({ ...d, explanation: e.target.value })} /></label>
      <label className="field"><span className="field-label">Read again (the heading where the idea is explained)</span>
        <select className="select" value={d.materialRef ?? ''} onChange={(e) => { const r = refs.find((x) => x.heading === e.target.value); setD({ ...d, materialRef: e.target.value, materialWeek: r?.week }); }}>
          <option value="">No heading</option>{refs.map((r) => <option key={`${r.week}-${r.heading}`} value={r.heading}>{`Week ${r.week}: ${r.heading}${r.kind === 'glossary' ? ' (glossary)' : ''}`}</option>)}
        </select></label>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn btn--accent" onClick={() => onSave({ text: d.text, type: d.type, difficulty: d.difficulty, competency: d.competency, explanation: d.explanation, materialRef: d.materialRef ?? '', options: d.options.map((o) => ({ text: o.text, correct: o.correct, why: o.why, feedback: o.feedback })) })}><Check />Save</button>
      </div>
    </article>
  );
}

/** Add a question: an empty one to fill in, or one the AI writes (with an optional note). */
export function AddQuestion({ doc, bankRef, busy }: { doc: CourseDoc; bankRef: string; busy: boolean }) {
  const act = useApp((s) => s.act);
  const [type, setType] = useState<Question['type']>('mc'); const [difficulty, setDiff] = useState<Question['difficulty']>('medium'); const [note, setNote] = useState('');
  return (
    <div className="q-add card card--pad">
      <strong><Plus aria-hidden="true" />Add a question</strong>
      <div className="row-wrap" style={{ gap: 8 }}>
        <select className="select" value={type} onChange={(e) => setType(e.target.value as Question['type'])} aria-label="Type">{Object.entries(TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="select" value={difficulty} onChange={(e) => setDiff(e.target.value as Question['difficulty'])} aria-label="How hard">{Object.entries(LEVEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input className="input grow" value={note} onChange={(e) => setNote(e.target.value)} placeholder="For the AI (optional): what should it ask?" maxLength={600} />
        <button className="btn" disabled={busy} onClick={() => act(doc.id, 'POST', `/questions/${bankRef}`, { mode: 'blank', type, difficulty }, 'Empty question added at the end')}>Empty question</button>
        <button className="btn btn--accent" disabled={busy} onClick={() => { act(doc.id, 'POST', `/questions/${bankRef}`, { mode: 'ai', type, difficulty, note }); setNote(''); }}><Wand2 />Let the AI write one</button>
      </div>
    </div>
  );
}

/** The buttons over a set of questions: check every answer again, improve the flagged ones. */
export function QuizTools({ doc, bankRef, questions, checks, busy }: { doc: CourseDoc; bankRef: string; questions: Question[]; checks?: CheckT[]; busy: boolean }) {
  const act = useApp((s) => s.act);
  const flagged = questions.filter((q) => !q.edited && (flagsOf(checks, q.id).length || (q.review && (!q.review.agrees || q.review.notes.length)))).length;
  return (
    <>
      <button className="btn" disabled={busy} onClick={() => act(doc.id, 'POST', `/questions/${bankRef}/review`)} title="A second AI solves every question again without the key (after your edits)"><Check />Check every answer</button>
      <button className="btn" disabled={busy} onClick={() => act(doc.id, 'POST', `/questions/${bankRef}/shuffle`, undefined, 'Answer positions shuffled')} title={`Correct letters now: ${sequenceOf(questions) || 'none'}. Questions you edited stay where they are.`}><Shuffle />Shuffle the answer positions</button>
      {flagged > 0 && <button className="btn" disabled={busy} onClick={() => act(doc.id, 'POST', `/questions/${bankRef}/refine`)} title="Questions you edited yourself are kept"><Sparkles />Improve {flagged} flagged question{flagged > 1 ? 's' : ''}</button>}
    </>
  );
}
