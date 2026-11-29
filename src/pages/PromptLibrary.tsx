import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { ArrowRight, FileText } from 'lucide-react';
import { Page, PageHead, Segmented, Sheet, stagger } from '../components/ui';
import { AgentMark } from '../components/brand';
import { PROMPT_GUIDES, fileName, type PromptGuide, type PromptStatus } from '../domain/prompts';

const STATUS: Record<PromptStatus, { label: string; tone?: string }> = {
  CURRENT: { label: 'In use', tone: 'success' },
  PARTIAL: { label: 'Partly out of date', tone: 'warning' },
  OBSOLETE: { label: 'Out of date', tone: 'danger' },
  TO_AUTHOR: { label: 'Still to write', tone: 'info' },
};
const STEP_OF: Record<string, string> = { design: 'Steps 1–4 · Plan the course', content: 'Step 5 · Weekly materials', video: 'Step 6 · Videos', assessment: 'Step 7 · Quizzes and final', deliver: 'Step 8 · Deliver' };

export function PromptLibrary() {
  const [stage, setStage] = useState<string>('all');
  const [open, setOpen] = useState<PromptGuide | null>(null);
  const list = useMemo(() => PROMPT_GUIDES.filter((p) => stage === 'all' || p.stage === stage), [stage]);

  return (
    <Page>
      <PageHead
        eyebrow="For course producers"
        title="AI instructions"
        mark="instructions"
        lead="Whenever the assistant works, it follows one of these instruction files and reads only the part of the course it is working on. These are the same guides you run by hand today."
      />
      <div className="row-wrap" style={{ marginBottom: 20, justifyContent: 'space-between' }}>
        <Segmented label="Filter by feature" value={stage} onChange={setStage}
          items={[{ id: 'all', label: 'All' }, { id: 'design', label: 'Plan' }, { id: 'content', label: 'Materials' }, { id: 'video', label: 'Videos' }, { id: 'assessment', label: 'Quizzes' }, { id: 'deliver', label: 'Deliver' }]} />
        <span className="muted" style={{ fontSize: 'var(--t-caption)' }}>{list.length} instruction files</span>
      </div>

      <motion.div className="prompt-grid" variants={stagger.container} initial="hidden" animate="show" key={stage}>
        {list.map((p) => (
          <motion.button key={p.id} variants={stagger.item} className="prompt-card card card--interactive" onClick={() => setOpen(p)}>
            <div className="row" style={{ justifyContent: 'space-between', width: '100%' }}>
              <span className="row" style={{ gap: 8 }}>
                <AgentMark agent={p.agent === 'Reviewer' ? 'Maestro' : p.agent} size={26} />
                <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>{STEP_OF[p.stage]}</span>
              </span>
              <span className="chip" data-tone={STATUS[p.status].tone}>{STATUS[p.status].label}</span>
            </div>
            <strong className="prompt-title">{p.title}</strong>
            <p className="prompt-asks clamp-3">{p.asks}</p>
            <div className="prompt-file"><FileText aria-hidden="true" /><span className="mono">{fileName(p.file)}</span></div>
            <div className="row-wrap" style={{ gap: 6 }}>
              <span className="chip">{p.agent}</span>
              <span className="chip">Runs once per {p.runUnit === 'scope' ? 'request' : p.runUnit}</span>
            </div>
          </motion.button>
        ))}
      </motion.div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.title}
        eyebrow={open && <><span className="chip" data-tone={STATUS[open.status].tone}>{STATUS[open.status].label}</span><span className="chip">{open.agent}</span><span className="chip">{open.step}</span></>}>
        {open && (
          <div className="stack" style={{ gap: 20 }}>
            <div><div className="eyebrow">Instruction file</div><p className="mono" style={{ wordBreak: 'break-all' }}>{open.file}</p></div>
            {open.statusNote && <div className="callout" data-tone="warning"><FileText aria-hidden="true" /><span>{open.statusNote}</span></div>}
            <div><div className="eyebrow">Used in</div><p>{STEP_OF[open.stage]}</p></div>
            <div><div className="eyebrow">What the assistant is asked to do</div><p>{open.asks}</p></div>
            <div className="io-grid">
              <div><div className="eyebrow">What it reads</div><ul className="io-list">{open.inputs.map((i) => <li key={i}>{i}</li>)}</ul></div>
              <ArrowRight aria-hidden="true" className="io-arrow" />
              <div><div className="eyebrow">What it produces</div><ul className="io-list">{open.outputs.map((i) => <li key={i} className="mono">{i}</li>)}</ul></div>
            </div>
            <div><div className="eyebrow">Done by</div><div className="row-wrap" style={{ marginTop: 6 }}>{open.providers.map((p) => <span key={p} className="chip chip--lg">{p}</span>)}</div></div>
            <div><div className="eyebrow">How often it runs</div><p>Once per {open.runUnit === 'scope' ? 'request' : open.runUnit}. {open.runUnit === 'week' ? 'Working one week at a time keeps each result small enough to check and stops the assistant mixing up weeks.' : ''}</p></div>
            {open.gateAfter && <div><div className="eyebrow">After it runs</div><p>The result waits for your approval before the next step uses it.</p></div>}
          </div>
        )}
      </Sheet>
    </Page>
  );
}
