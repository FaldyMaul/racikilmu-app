import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUp, ArrowUpRight, AtSign, Check, ChevronDown, PanelRightClose, Sparkles, X } from 'lucide-react';
import { useApp } from '../../store/app';
import type { CourseDoc } from '../../../shared/course.ts';
import { scopeToHref, type AgentRole } from '../../domain/pipeline';
import { AgentMark } from '../brand';
import { Mascot } from './Mascot';
import { LAYOUT_GROUPS, PALETTES, SYSTEMS } from '../../../shared/themes.ts';
import { ease } from '../ui';

const HELPER: { test: (s: string) => boolean; agent: AgentRole; role: string }[] = [
  { test: (s) => s.startsWith('sources') || s.startsWith('approve') || s === 'course', agent: 'Maestro', role: 'project coordinator' },
  { test: (s) => s.startsWith('blueprint') || s.startsWith('outline'), agent: 'Arsitek', role: 'course designer' },
  { test: (s) => s.startsWith('content'), agent: 'Pustaka', role: 'materials writer' },
  { test: (s) => s.startsWith('video'), agent: 'Sinema', role: 'video producer' },
  { test: (s) => s.startsWith('quiz') || s.startsWith('final'), agent: 'Asesor', role: 'assessment designer' },
  { test: (s) => s.startsWith('deliver'), agent: 'Perakit', role: 'packager' },
];
const helperFor = (scope: string) => HELPER.find((h) => h.test(scope)) ?? HELPER[0];

function quickQuestions(scope: string): string[] {
  if (/outline\/item\/[^/]+\/outcome/.test(scope)) return ['Does this outcome match the Bloom level?', 'Make this outcome more measurable'];
  if (/outline\/item\//.test(scope)) return ['Do the outcomes match the Bloom level?', 'Suggest a clearer description'];
  if (/outline\/week\//.test(scope)) return ['Does this week need every kind of item?', 'Is anything missing this week?', 'Rewrite this week’s materials to be simpler'];
  if (scope.startsWith('blueprint/')) return ['Make this clearer for students', 'Is this measurable?'];
  if (scope === 'blueprint') return ['Are the competency weights sensible?', 'Is any competency missing?'];
  if (scope.startsWith('outline') || scope.startsWith('approve')) return ['Which week looks weakest?', 'What should I check before approving?', 'Make the whole course easier for first-year students'];
  if (/content\/week\/\d+\/item\//.test(scope)) return ['Is this clear for undergraduates?', 'Does it cover all its outcomes?'];
  if (/video\/\w+\/slide\//.test(scope)) return ['Suggest a better layout for this slide', 'Shorten this narration', 'Make the title clearer', 'Where should the presenter stand?'];
  if (/^video\/\w+$/.test(scope)) return ['Suggest a design theme for this video', 'Which slide is weakest?', 'Where would a worked example help?', 'Is the video too long?'];
  if (scope.startsWith('video')) return ['What makes a good lecture video?'];
  if (scope.startsWith('quiz')) return ['Are any questions ambiguous?', 'Are the answers spread evenly?'];
  if (scope.startsWith('final')) return ['Do these parts assess every competency?'];
  if (scope === 'course' || scope.startsWith('sources') || scope.startsWith('deliver')) return ['What should I do next?', 'Make the whole course easier for first-year students', 'Add more practice to every week'];
  return ['What should I do next?'];
}

export function Assistant({ doc, embedded }: { doc: CourseDoc; embedded?: boolean }) {
  const { scope, scopeLabel, setAssistantOpen, act, setScope, home } = useApp();
  const [text, setText] = useState('');
  const [picker, setPicker] = useState(false);
  // "edit week 7" while something else is selected: offer to switch to week 7
  const named = Number(text.match(/\b(?:week|minggu|pekan)\s*(?:ke[- ]?)?(\d{1,2})\b/i)?.[1] ?? 0);
  const namedWeek = named ? doc.outline?.weeks.find((w) => w.week === named) : undefined;
  const namedScope = namedWeek ? `outline/week/${namedWeek.week}` : '';
  const targets = [
    ...(home.scope !== 'course' ? [{ scope: home.scope, label: home.label, note: 'this page' }] : []),
    { scope: 'course', label: 'The whole course', note: '' },
    ...(doc.design ? [{ scope: 'blueprint', label: 'Course blueprint', note: '' }] : []),
    ...(doc.outline?.weeks ?? []).map((w) => ({ scope: `outline/week/${w.week}`, label: `Week ${w.week} · ${w.title}`, note: '' })),
  ];
  const uniqueTargets = targets.filter((t, k) => targets.findIndex((x) => x.scope === t.scope) === k);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const helper = helperFor(scope);
  const messages = doc.assistant.slice(-30);

  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages.length, busy]);

  const send = async (t: string) => {
    const v = t.trim(); if (!v || busy) return;
    setBusy(true); setText('');
    await act(doc.id, 'POST', '/assistant', { scope, scopeLabel, text: v });
    setBusy(false);
  };

  return (
    <aside className={`copilot${embedded ? ' copilot--embedded' : ''}`} aria-label="Assistant">
      {!embedded && <div className="copilot-head">
        <Mascot size={38} />
        <div className="grow">
          <strong className="copilot-title">Assistant</strong>
          <div className="copilot-sub">{helper.agent}, your {helper.role}</div>
        </div>
        <button className="btn btn--sm btn--ghost" title="Hide the assistant panel (show it again from the top bar)" onClick={() => setAssistantOpen(false)}><PanelRightClose />Hide</button>
      </div>}

      <div className="copilot-list" ref={listRef} aria-live="polite">
        {!messages.length && <div className="msg msg--agent"><p>Hi! Ask me about what you selected. I can suggest changes; you decide whether to apply them.</p></div>}
        {messages.map((m) => <Message key={m.id} doc={doc} m={m} />)}
        <AnimatePresence>
          {busy && (
            <motion.div className="typing" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <AgentMark agent={helper.agent} size={22} /><span>{helper.agent} is thinking</span>
              <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="copilot-foot">
        <div className="row-wrap" style={{ gap: 6, marginBottom: 10 }}>
          {quickQuestions(scope).map((q) => <button key={q} className="chip chip--lg quick" onClick={() => send(q)} disabled={busy}><Sparkles aria-hidden="true" />{q}</button>)}
        </div>
        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <div className="composer-ctx">
            <div className="ctx-wrap">
              <motion.button type="button" key={scope} className="ctx-chip" aria-haspopup="listbox" aria-expanded={picker} title={`The assistant looks at: ${scopeLabel}. Click to change.`} onClick={() => setPicker((x) => !x)} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, ease }}>
                <AtSign aria-hidden="true" /><span className="clamp-1">{scopeLabel}</span><ChevronDown aria-hidden="true" />
              </motion.button>
              {scope !== 'course' && <button type="button" className="icon-btn icon-btn--sm" aria-label="Look at the whole course instead" title="Look at the whole course instead" onClick={() => setScope('course', 'The whole course')}><X /></button>}
              {picker && (
                <ul className="ctx-menu" role="listbox" aria-label="What should the assistant look at?">
                  {uniqueTargets.map((t) => <li key={t.scope}><button type="button" role="option" aria-selected={t.scope === scope} onClick={() => { setScope(t.scope, t.label); setPicker(false); }}><span className="clamp-1 grow">{t.label}</span>{t.note && <span className="muted">{t.note}</span>}{t.scope === scope && <Check aria-hidden="true" />}</button></li>)}
                </ul>
              )}
            </div>
            {namedWeek && namedScope !== scope && !/item\/|^video\//.test(scope) && <button type="button" className="ctx-hint" onClick={() => setScope(namedScope, `Week ${namedWeek.week} · ${namedWeek.title}`)}>Use week {namedWeek.week}</button>}
          </div>
          <label htmlFor="copilot-input" className="sr-only">Message the assistant</label>
          <textarea id="copilot-input" rows={2} value={text} placeholder={embedded ? 'Ask about this slide or video, or ask for a change' : 'Ask a question or ask for a change, e.g. “make week 7 simpler”'} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }} />
          <button className="icon-btn send" type="submit" aria-label="Send" disabled={!text.trim() || busy}><ArrowUp /></button>
        </form>
        <p className="copilot-note">{embedded ? 'Click a slide (or the empty canvas for the whole video) to change what I look at.' : 'Click a week, item or blueprint part, or use the @ chip, to change what I look at.'} Nothing changes until you press “Apply change”.</p>
      </div>
    </aside>
  );
}

/** Layout and theme suggestions arrive as data; show them in words. */
function pretty(text: string) {
  if (!text || text[0] !== '{') return null;
  try {
    const j = JSON.parse(text);
    if (j.system && j.palette) {
      const sys = SYSTEMS.find((x) => x.id === j.system)?.label ?? j.system; const pal = PALETTES.find((x) => x.id === j.palette)?.label ?? j.palette;
      return <span className="sugg-pretty"><b>{sys} design · {pal}</b><span>Motion: {j.motion ?? 'lively'}</span></span>;
    }
    if (j.layout) {
      const name = LAYOUT_GROUPS.flatMap((g) => g.items).find((x) => x.id === j.layout)?.label ?? j.layout;
      const parts: string[] = j.items?.map((i: { title: string }) => i.title) ?? j.chart?.series?.map((d: { label: string; value: number }) => `${d.label}: ${d.value}`) ?? j.table?.rows?.map((r: string[]) => r[0]) ?? [];
      return <span className="sugg-pretty"><b>{name}</b>{parts.length > 0 && <span className="sugg-parts">{parts.slice(0, 8).map((p, i) => <span key={i}>{p}</span>)}</span>}{j.trap && <span>{j.trap.myth} → {j.trap.reality}</span>}</span>;
    }
  } catch { /* plain text */ }
  return null;
}

function Message({ doc, m }: { doc: CourseDoc; m: CourseDoc['assistant'][number] }) {
  const act = useApp((s) => s.act);
  const loc = useLocation();
  if (m.role === 'user') return <div className="msg msg--user"><span className="msg-on">{m.scopeLabel}</span><span>{m.text}</span></div>;
  const href = scopeToHref(doc.id, m.scope);
  const s = m.suggestion;
  return (
    <motion.div className="msg msg--agent" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }}>
      <p style={{ whiteSpace: 'pre-line' }}>{m.text}</p>
      {s && (
        <div className="suggestion" data-status={s.status.toUpperCase()}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="eyebrow">Suggested change · {s.field}</span>
            {s.status === 'applied' && <span className="chip" data-tone="success"><Check />Applied</span>}
            {s.status === 'dismissed' && <span className="chip">Dismissed</span>}
          </div>
          <div className="diff">
            <div className="diff-row diff-del"><span className="diff-tag">Now</span><span>{pretty(s.before) ?? (s.before || '(empty)')}</span></div>
            <div className="diff-row diff-add"><span className="diff-tag">Suggested</span><span>{pretty(s.after) ?? s.after}</span></div>
          </div>
          {s.why && <p className="muted" style={{ fontSize: 'var(--t-caption)' }}>Why: {s.why}</p>}
          {s.status === 'proposed' && (
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn btn--sm btn--primary" onClick={() => act(doc.id, 'POST', `/assistant/${m.id}/apply`, undefined, `Applied to ${s.field.toLowerCase()}`)}><Check />Apply change</button>
              <button className="btn btn--sm btn--ghost" onClick={() => act(doc.id, 'POST', `/assistant/${m.id}/dismiss`)}>Dismiss</button>
            </div>
          )}
        </div>
      )}
      {href && href !== loc.pathname + loc.search && <Link to={href} className="msg-scope"><ArrowUpRight aria-hidden="true" />Show me where</Link>}
    </motion.div>
  );
}
