/**
 * "Notes for the AI": an optional box before an AI step, with example notes the lecturer can click to add.
 * The notes are kept on the course (per step) and go with the request; leaving the box empty is fine.
 */
import { Lightbulb, Plus } from 'lucide-react';

export const NOTE_EXAMPLES: Record<string, string[]> = {
  outline: [
    'Week 3 is a public holiday week: keep it light (no guided activity).',
    'Students are first-year undergraduates with no accounting background: start from everyday examples.',
    'Use Indonesian small businesses (warung, coffee shop, laundry) as the running case.',
    'Put the cash-flow topic before the break-even topic.',
    'At most one video per week; add a discussion forum in weeks 2, 4 and 6.',
  ],
  design: [
    'Keep the competency names from my RPS document.',
    'One competency should be about using spreadsheets for decisions.',
    'Students should be able to pitch to investors by the end of the course.',
    'Avoid advanced finance formulas: this is an introductory course.',
  ],
  quiz: [
    'Use the coffee-shop case from the reading in the scenario questions.',
    'At least half of the questions need a small calculation with Rupiah.',
    'Wrong options should be the mistakes my students really make, e.g. mixing up profit and cash.',
    'No questions about the history or the names of authors.',
    'Keep every question under 60 words: students take it on their phones.',
  ],
  final: [
    'Base the case on a real Indonesian company from my references, with its numbers and pages.',
    'Teams of 3; each student also answers one individual question.',
    'The interview asks about the numbers in their own capstone project.',
    'Students may use AI tools for research but must say where and how.',
    'Keep the student brief under two pages.',
  ],
  content: [
    'Write for first-year students: short paragraphs, explain every new term.',
    'Use the coffee-shop case from week 1 as the running example.',
    'Add one worked example with numbers to every reading.',
    'Keep each reading under 1,500 words.',
    'Use Indonesian Rupiah in all examples.',
  ],
};

export function NotesForAI({ step, value, onChange, label = 'Notes and tips for the AI (optional)', hint }: { step: keyof typeof NOTE_EXAMPLES | string; value: string; onChange: (v: string) => void; label?: string; hint?: string }) {
  const ex = NOTE_EXAMPLES[step] ?? [];
  const add = (t: string) => onChange(value.trim() ? `${value.trim()}\n${t}` : t);
  return (
    <div className="notes-box">
      <label htmlFor={`notes-${step}`} className="field-label" style={{ fontWeight: 700 }}>{label}</label>
      <textarea id={`notes-${step}`} className="textarea" value={value} onChange={(e) => onChange(e.target.value)} maxLength={1500}
        placeholder="For example: who the students are, a case to use, what to avoid, what to put first. Leave empty if you have nothing to add." />
      <span className="field-hint">{hint ?? 'The AI follows these notes where your sources and the course rules allow. They are kept for next time.'}</span>
      {ex.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="row muted" style={{ gap: 6, fontSize: 12.5 }}><Lightbulb aria-hidden="true" style={{ width: 14 }} />Examples (click to add):</span>
          <div className="notes-examples">{ex.map((t) => <button key={t} type="button" className="chip chip--lg" onClick={() => add(t)}><Plus aria-hidden="true" />{t}</button>)}</div>
        </div>
      )}
    </div>
  );
}
