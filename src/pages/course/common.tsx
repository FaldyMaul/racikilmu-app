import { useEffect, useRef, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import { mdProps } from '../../../shared/mdrender.ts';
import { Check, Loader2, X } from 'lucide-react';
import type { Check as CheckT, CourseDoc } from '../../../shared/course.ts';
import { useApp } from '../../store/app';
import { JobProgress } from '../../components/progress/JobProgress';

export function useScope(scope: string, label: string) {
  const setScope = useApp((s) => s.setScope);
  useEffect(() => { setScope(scope, label, true); }, [scope, label, setScope]);
}

/** `figBase` is where a reading's "figures/…" pictures are served from (brief 02). */
export function Md({ text, figBase }: { text: string; figBase?: string }) {
  return <div className="doc"><ReactMarkdown {...(mdProps(figBase) as object)}>{text}</ReactMarkdown></div>;
}

/** Inline progress for a running job of this kind; nothing when idle. */
export function Working({ doc, kind, title }: { doc: CourseDoc; kind: string; title: string }) {
  const job = doc.jobs.find((j) => j.kind === kind && j.state === 'running');
  const showOnPage = useApp((s) => s.showOnPage);
  useEffect(() => { if (!job) return; showOnPage(kind, true); return () => showOnPage(kind, false); }, [kind, !!job, showOnPage]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!job) return null;
  return (
    <div className="working card working--in">
      <div className="row" style={{ gap: 10 }}><Loader2 className="spin" aria-hidden="true" /><strong>{title}</strong></div>
      <JobProgress job={job} />
      <ol className="job-steps working-steps">
        {job.steps.map((s, i) => (
          <li key={i} data-state={s.state.toUpperCase()}>
            {s.state === 'done' ? <Check aria-hidden="true" /> : s.state === 'running' ? <Loader2 className="spin" aria-hidden="true" /> : <span className="dot" aria-hidden="true" />}{s.label}
          </li>
        ))}
      </ol>
      <p className="muted" style={{ fontSize: 12 }}>You can leave this page or keep working; this continues on its own and the step list on the left shows when it is done.</p>
    </div>
  );
}

export function lastError(doc: CourseDoc, kind: string) {
  const j = doc.jobs.find((x) => x.kind === kind);
  return j?.state === 'failed' ? j.error : undefined;
}

export function ErrorNote({ text, action }: { text?: string; action?: ReactNode }) {
  if (!text) return null;
  return <div className="callout" data-tone="danger"><X aria-hidden="true" /><span><strong>That did not work.</strong> {text} {action}</span></div>;
}

const LEVEL = { ok: { label: 'OK', tone: 'success' }, check: { label: 'Please check', tone: 'warning' }, fix: { label: 'Fix this', tone: 'danger' } } as const;
export function CheckList({ checks, onItem, label }: { checks: CheckT[]; onItem?: (key: string) => void; label?: (key: string) => string }) {
  const passed = checks.filter((c) => c.level === 'ok');
  const open = checks.filter((c) => c.level !== 'ok');
  return (
    <div className="stack" style={{ gap: 8 }}>
      {passed.length > 0 && (
        <details className="checks-passed">
          <summary><span className="checks-passed-ico"><Check aria-hidden="true" /></span><strong>{open.length ? `${passed.length} of ${checks.length} checks passed` : `All ${checks.length} checks passed`}</strong><span className="muted">Show</span></summary>
          <ul className="checks-passed-list">{passed.map((c) => <li key={c.id}><Check aria-hidden="true" /><span><strong>{c.name}</strong> · {c.detail}</span></li>)}</ul>
        </details>
      )}
      {open.length > 0 && <ul className="checks">
      {open.map((c) => (
        <li key={c.id} data-result={c.level === 'ok' ? 'PASS' : c.level === 'check' ? 'WARN' : 'FAIL'}>
          {c.level === 'ok' ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
          <span className="grow">
            <strong>{c.name}</strong>
            <span className="check-detail">{c.detail}</span>
            {onItem && c.level !== 'ok' && c.itemKeys?.length ? (
              <span className="row-wrap" style={{ gap: 4, marginTop: 4 }}>{c.itemKeys.slice(0, 8).map((k) => <button key={k} className="chip chip--link" onClick={() => onItem(k)}>{label ? label(k) : k}</button>)}</span>
            ) : null}
          </span>
          <span className="chip" data-tone={LEVEL[c.level].tone}>{LEVEL[c.level].label}</span>
        </li>
      ))}
      </ul>}
    </div>
  );
}

/** Drop the Markdown "# Title" line when the page already shows that title. */
export const withoutTitle = (md: string) => md.replace(/^\s*#\s+[^\n]*\n+/, '');

/**
 * Text that turns into a box when clicked. Saves when you leave the box or press Enter (single line);
 * Escape cancels. Looks like normal text until hovered, so pages stay calm.
 */
export function EditText({ value, onSave, label, multiline, number, suffix, placeholder }: {
  value: string; onSave: (v: string) => void; label: string; multiline?: boolean; number?: boolean; suffix?: string; placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(value);
  const cancelled = useRef(false);
  useEffect(() => { if (!editing) setV(value); }, [value, editing]);
  const done = (save: boolean) => { if (cancelled.current) { cancelled.current = false; return; } setEditing(false); const t = v.trim(); if (save && t !== value.trim() && (t || !number)) onSave(t); else setV(value); };
  if (!editing) return (
    <span role="button" tabIndex={0} className="etext" data-empty={!value || undefined} aria-label={`${label}: ${value || 'empty'}. Click to change.`}
      onClick={(e) => { e.stopPropagation(); cancelled.current = false; setEditing(true); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEditing(true); } }}>
      {value || placeholder || 'Add text'}{suffix && value ? suffix : ''}
    </span>
  );
  const common = {
    'aria-label': label, value: v, autoFocus: true,
    onChange: (e: { target: { value: string } }) => setV(number ? e.target.value.replace(/[^\d]/g, '').slice(0, 3) : e.target.value),
    onBlur: () => done(true),
    onClick: (e: { stopPropagation: () => void }) => e.stopPropagation(),
  };
  return multiline
    ? <textarea className="etext-box" rows={Math.min(8, Math.max(2, Math.ceil(v.length / 70)))} {...common} onKeyDown={(e) => { if (e.key === 'Escape') { cancelled.current = true; setV(value); setEditing(false); } }} />
    : <input className="etext-box" style={number ? { width: '4.5em' } : undefined} inputMode={number ? 'numeric' : undefined} {...common} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { cancelled.current = true; setV(value); setEditing(false); } }} />;
}
