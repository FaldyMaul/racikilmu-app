/**
 * How far a piece of AI work is and how long is left, so the lecturer can decide to wait or do something else.
 * The estimate comes from earlier runs of the same kind of work (server: job.estimateSec) and from the
 * steps already done ("Writing the items (3 of 7)"). The bar moves smoothly every second on its own.
 */
import { useEffect, useState } from 'react';
import type { JobDoc } from '../../../shared/course.ts';

function useNow(ms = 1000) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => { const i = window.setInterval(() => setT(Date.now()), ms); return () => window.clearInterval(i); }, [ms]);
  return t;
}

const fmt = (s: number) => (s < 50 ? `${Math.max(5, Math.round(s / 5) * 5)} seconds` : s < 90 ? 'about a minute' : `about ${Math.round(s / 60)} minutes`);

export function jobProgress(j: JobDoc, nowMs: number) {
  const elapsed = Math.max(0, (nowMs - Date.parse(j.startedAt)) / 1000);
  const est = Math.max(10, j.estimateSec ?? 60);
  const n = Math.max(1, j.steps.length);
  const done = j.steps.filter((s) => s.state === 'done').length;
  const cur = j.steps.find((s) => s.state === 'running');
  const m = cur?.label.match(/\((\d+) of (\d+)\)/);
  const inStep = m ? Number(m[1]) / Math.max(1, Number(m[2])) : 0;
  const stepFrac = (done + inStep * 0.95) / n;
  const timeFrac = elapsed / est;
  const frac = j.state === 'done' ? 1 : Math.min(0.97, Math.max(stepFrac, Math.min(timeFrac, 0.95)));
  const byTime = est - elapsed;
  const bySteps = stepFrac > 0.15 ? (elapsed * (1 - stepFrac)) / stepFrac : byTime;
  const left = Math.max(0, (byTime + bySteps) / 2);
  const text = j.state !== 'running' ? '' : elapsed > est * 1.3 && left < 10 ? 'Taking longer than usual, nearly there' : left < 8 ? 'Almost done' : `${fmt(left)} left`;
  return { pct: Math.round(frac * 100), text, elapsed };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function JobProgress({ job, compact }: { job: JobDoc; compact?: boolean }) {
  const now = useNow();
  const p = jobProgress(job, now);
  return (
    <div className="jprog" data-compact={compact || undefined}>
      <div className="jprog-bar" role="progressbar" aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100} aria-label={job.label}><span style={{ width: `${p.pct}%` }} /></div>
      <div className="jprog-text"><strong className="tabular">{p.pct}%</strong><span>{p.text}</span><span className="muted tabular">{clock(p.elapsed)} so far</span></div>
    </div>
  );
}
