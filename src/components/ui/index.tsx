import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { BuildState } from '../../../shared/course.ts';
import { itemTypeDef } from '../../domain/pipeline';

export const ease = [0.2, 0, 0, 1] as const;
export const spring = { type: 'spring', duration: 0.35, bounce: 0 } as const;

/* ---------------- Tabs with sliding ink ---------------- */
export function Tabs<T extends string>({ value, onChange, items, label }: {
  value: T; onChange: (v: T) => void; label: string;
  items: { id: T; label: string; icon?: ReactNode; count?: number }[];
}) {
  const id = useId();
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}>
          {t.icon}{t.label}
          {t.count !== undefined && <span className="chip" style={{ height: 20, padding: '0 7px' }}>{t.count}</span>}
          {value === t.id && <motion.span layoutId={`ink-${id}`} className="tab-ink" transition={spring} />}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Segmented control ---------------- */
export function Segmented<T extends string>({ value, onChange, items, label }: {
  value: T; onChange: (v: T) => void; label: string; items: { id: T; label: string; icon?: ReactNode }[];
}) {
  const id = useId();
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map((t) => (
        <button key={t.id} aria-pressed={value === t.id} onClick={() => onChange(t.id)}>
          {value === t.id && <motion.span layoutId={`seg-${id}`} className="seg-thumb" transition={spring} />}
          <span>{t.icon}{t.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------- Meter & ring ---------------- */
export function Meter({ value, tone, label }: { value: number; tone?: string; label: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="meter" data-tone={tone} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <motion.span initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6, ease }} />
    </div>
  );
}

export function Ring({ value, size = 44, stroke = 5, label, tone = 'var(--c-primary)' }: { value: number; size?: number; stroke?: number; label: string; tone?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${Math.round(value * 100)}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--c-surface-ice)" strokeWidth={stroke} />
      <motion.circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value) }} transition={{ duration: 0.8, ease }}
      />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize={size * 0.27} fontWeight={700} fill="var(--c-ink)" fontFamily="var(--font-sans)">
        {Math.round(value * 100)}
      </text>
    </svg>
  );
}

/* ---------------- Tooltip (label also on aria-label) ---------------- */
export function Tip({ label, children }: { label: string; children: ReactNode }) {
  return <span className="tip">{children}<span className="tip-bubble" aria-hidden="true">{label}</span></span>;
}

/* ---------------- Status chip for build states ---------------- */
const STATE_META: Record<BuildState, { label: string; tone?: string }> = {
  NOT_STARTED: { label: 'Not started' },
  FAILED: { label: 'Failed, try again', tone: 'danger' },
  GENERATING: { label: 'Writing…', tone: 'info' },
  DRAFT: { label: 'Draft', tone: 'warm' },
  IN_REVIEW: { label: 'Read & approve', tone: 'accent' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'warning' },
  APPROVED: { label: 'Approved', tone: 'success' },
};
export function StateChip({ state, size }: { state: BuildState; size?: 'lg' }) {
  const m = STATE_META[state] ?? STATE_META.NOT_STARTED;
  return (
    <span className={`chip${size ? ' chip--lg' : ''}`} data-tone={m.tone}>
      {state === 'GENERATING' ? <span className="pulse-dot" aria-hidden="true" /> : <span className="dot" data-tone={m.tone} aria-hidden="true" />}
      {m.label}
    </span>
  );
}

/* ---------------- Item type badge ---------------- */
export function TypeBadge({ type, compact }: { type: string; compact?: boolean }) {
  const d = itemTypeDef(type);
  const Icon = d.icon;
  return (
    <span className="type-badge" data-tone={d.tone}>
      <Icon aria-hidden="true" />{compact ? d.short : d.label}
    </span>
  );
}

/* ---------------- Sheet (side panel) ---------------- */
export function Sheet({ open, onClose, title, eyebrow, children, footer, labelledBy }: {
  open: boolean; onClose: () => void; title: ReactNode; eyebrow?: ReactNode; children: ReactNode; footer?: ReactNode; labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const hid = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    ref.current?.addEventListener('keydown', onKey);
    const node = ref.current;
    return () => { node?.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} />
          <motion.div
            ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? hid} className="sheet" layoutRoot
            initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 24, opacity: 0, transition: { duration: 0.18, ease } }}
            transition={{ duration: 0.4, ease }}
          >
            <div className="sheet-head">
              <div className="grow">
                {eyebrow && <div className="row-wrap" style={{ marginBottom: 6 }}>{eyebrow}</div>}
                <h3 id={hid} style={{ fontSize: 'var(--t-h4)' }}>{title}</h3>
              </div>
              <button className="icon-btn" aria-label="Close panel" onClick={onClose}><X /></button>
            </div>
            <div className="sheet-body">{children}</div>
            {footer && <div className="sheet-foot">{footer}</div>}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({ open, onClose, title, children, footer, width }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const hid = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const node = ref.current;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    node?.addEventListener('keydown', onKey);
    return () => { node?.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="backdrop" style={{ zIndex: 69 }} onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} />
          <div className="modal-wrap" onClick={onClose}>
            <motion.div
              ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={hid} className="modal" layoutRoot style={width ? { width: `min(${width}px, 100%)` } : undefined}
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.98, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.99, transition: { duration: 0.15 } }}
              transition={{ duration: 0.35, ease }}
            >
              <div className="modal-head"><h3 id={hid} style={{ fontSize: 'var(--t-h4)' }}>{title}</h3></div>
              <div className="modal-body">{children}</div>
              {footer && <div className="modal-foot">{footer}</div>}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

/* ---------------- Page header with highlighter mark ---------------- */
export function PageHead({ eyebrow, title, mark, lead, actions }: { eyebrow?: ReactNode; title: string; mark?: string; lead?: ReactNode; actions?: ReactNode }) {
  const parts = mark && title.includes(mark) ? title.split(mark) : null;
  return (
    <header className="page-head">
      <div className="grow">
        {eyebrow && <div className="eyebrow" style={{ marginBottom: 8 }}>{eyebrow}</div>}
        <h1 className="page-title">
          {parts ? (<>{parts[0]}<Marked>{mark}</Marked>{parts[1]}</>) : title}
        </h1>
        {lead && <p className="page-lead">{lead}</p>}
      </div>
      {actions && <div className="row-wrap page-actions">{actions}</div>}
    </header>
  );
}

/** Coral highlighter stroke drawn under a word. Decorative; text stays plain. */
export function Marked({ children }: { children: ReactNode }) {
  return (
    <span className="marked">
      <svg viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
        <motion.path
          d="M3 15 C 40 9, 90 18, 130 12 S 185 13, 197 10"
          fill="none" stroke="var(--c-accent)" strokeWidth="9" strokeLinecap="round" opacity="0.42"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease, delay: 0.15 }}
        />
      </svg>
      <span className="marked-text">{children}</span>
    </span>
  );
}

/* ---------------- Page transition wrapper ---------------- */
export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <motion.main
      id="main" className={wide ? 'page page--wide' : 'page'}
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }}
    >
      {children}
    </motion.main>
  );
}

export const stagger = {
  container: { hidden: {}, show: { transition: { staggerChildren: 0.06 } } },
  item: { hidden: { opacity: 0, y: 12, filter: 'blur(4px)' }, show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.3, ease } } },
};

export function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden="true">{icon}</div>
      <h4>{title}</h4>
      <p>{body}</p>
      {action}
    </div>
  );
}
