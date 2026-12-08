/**
 * The pre-publish gate (pilot-feedback brief 08 §3.1): every check of briefs 01 to 07 plus the new rows of
 * `qc_rules.ts`, over the whole course, as one list. "Fix this" rows block the export; "Look at this" rows are
 * ticked by the lecturer ("Looked at", with name and time). Nothing is approved automatically.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { CourseDoc } from '../shared/course.ts';
import { studentPart, textStyle } from '../shared/style.ts';
import { quizChecksFor } from '../shared/quiz.ts';
import { exampleProvenance } from '../shared/qc.ts';
import { outlineChecks, contentChecks, refTextOf } from './pipeline.ts';
import { storyboardChecks } from './video.ts';
import { figuresDir } from './reading_visuals.ts';
import { ackKey, fromChecks, newRows, openFixes, openLooks, ownModuleOf, type QcAck, type QcRow } from './qc_rules.ts';

export { openFixes, openLooks, ackKey };
export type { QcAck, QcRow };
const short = (t: string) => (t.length > 48 ? `${t.slice(0, 46)}…` : t);

/** Every check over the whole course. `others`: the other local courses, for `other_module`. */
export function runQc(doc: CourseDoc, others: CourseDoc[] = []): QcRow[] {
  const rows: QcRow[] = [];
  rows.push(...fromChecks(outlineChecks(doc), null, () => 'Outline', () => 'outline'));
  const files = new Map<string, number>();
  for (const w of doc.outline?.weeks ?? []) {
    const title = (k: string) => { const it = w.items.find((i) => i.key === k); return it ? short(it.title) : k ? `Item ${k}` : `Week ${w.week}`; };
    const itemPlace = (k: string) => (k ? `content?week=${w.week}&item=${encodeURIComponent(k)}` : `content?week=${w.week}`);
    if (doc.content[w.week]) rows.push(...fromChecks(contentChecks(doc, w.week), w.week, title, itemPlace));
    for (const f of Object.values(doc.content[w.week]?.items ?? {}).flatMap((i) => (i.visuals ?? []).map((v) => v.file).filter((x): x is string => !!x))) {
      const p = join(figuresDir(doc.id), f); if (existsSync(p)) files.set(`figures/${f}`, statSync(p).size);
    }
    // the quiz checks with today's rules (QA 2026-12-07: the stored ones kept two false alarms after a rule was fixed)
    const qz = doc.quizzes[w.week];
    // a quiz of an older shape that today's checks cannot read keeps its stored checks: the gate never stops on it
    let qzChecks = qz?.checks;
    if (qz?.questions?.length) try { qzChecks = quizChecksFor(doc, qz.questions, { week: w.week }, qz.settings, textStyle(doc)); } catch { /* stored checks */ }
    rows.push(...fromChecks(qzChecks, w.week, () => (doc.language === 'en-US' ? `Week ${w.week} quiz` : `Kuis pekan ${w.week}`), () => `assessment?week=${w.week}`));
  }
  for (const v of doc.videos ?? []) rows.push(...fromChecks(v.slides?.length ? storyboardChecks(doc, v) : [], v.week, () => `Video ${v.id}`, () => `videos/${v.id}`));
  for (const b of doc.final.branches.filter((x) => x.selected)) rows.push(...fromChecks(b.checks, doc.weeksCount, () => b.label, () => 'assessment?tab=final'));
  const ownModule = ownModuleOf(doc);
  const others2 = others.filter((o) => o.id !== doc.id).map((o) => ({
    title: o.title, moduleNo: ownModuleOf(o),
    texts: Object.values(o.content ?? {}).flatMap((cw) => Object.values(cw.items ?? {}).map((i) => studentPart(i.markdown))),
  }));
  const plan = (doc.sources ?? []).filter((s) => s.role === 'curriculum').map((s) => s.title);
  rows.push(...newRows(doc, { files, others: others2, refText: refTextOf(doc), now: new Date().getFullYear(), ownModule, plan, lang: doc.language === 'id-ID' ? 'id' : 'en', grading: doc.final?.branches ?? [] }));
  return rows;
}

/**
 * Where each item's examples come from, stored on the item as machine metadata (brief 08 `invented_label`; AGENTS.md:
 * provenance is metadata, never a "fiktif" label for students). Returns true when something changed.
 */
export function stampExamples(doc: CourseDoc): boolean {
  let changed = false;
  for (const cw of Object.values(doc.content ?? {})) for (const it of Object.values(cw.items ?? {})) {
    const p = exampleProvenance(studentPart(it.markdown ?? ''));
    const next = p.imagined.length || p.cited ? p : undefined;
    if (JSON.stringify(next) !== JSON.stringify(it.examples)) { it.examples = next; changed = true; }
  }
  return changed;
}

export function gitHash(): string {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], cwd: join(import.meta.dirname ?? '.', '..') }).trim(); } catch { return 'unknown'; }
}

/** `qc-report.md` and `qc-report.json` for the production package. */
export function qcReport(doc: CourseDoc, rows: QcRow[], ack: QcAck, at = new Date().toISOString()) {
  const fixes = openFixes(rows, ack); const looks = rows.filter((r) => r.level === 'check'); const open = openLooks(rows, ack);
  const meta = { course: doc.title, at, app: gitHash(), rows: rows.length, fix: fixes.length, look: looks.length, lookedAt: looks.length - open.length };
  const imagined = Object.entries(doc.content ?? {}).flatMap(([w, cw]) => Object.entries(cw.items ?? {}).filter(([, it]) => it.examples?.imagined.length).map(([k, it]) => `| ${w} | ${k} | ${it.examples!.imagined.length} | ${it.examples!.cited} |`));
  const line = (r: QcRow) => { const a = ack[ackKey(r)]; return `| ${r.week ?? '-'} | ${r.label.replace(/\|/g, '/')} | ${r.name} | ${r.level === 'fix' ? 'Fix this' : 'Look at this'} | ${r.detail.replace(/\|/g, '/').replace(/\n/g, ' ')} | ${r.level === 'fix' ? '' : a ? `looked at by ${a.by} on ${a.at.slice(0, 16).replace('T', ' ')}` : 'not looked at yet'} |`; };
  const md = `# QC report: ${doc.title}\n\nRun ${at} · app ${meta.app} · ${meta.rows} rows: ${meta.fix} to fix, ${meta.look} to look at (${meta.lookedAt} looked at)\n\nThis is technical evidence. It is not an academic, accessibility, PITCheck or release approval.\n\n| Week | Item | Check | Level | Detail | Lecturer |\n|---|---|---|---|---|---|\n${rows.map(line).join('\n') || '| | | | | Nothing found | |'}\n${imagined.length ? `\n## Imagined examples (machine metadata, never shown to students)\n\n| Week | Item | Imagined situations | Cited sources or cases |\n|---|---|---|---|\n${imagined.join('\n')}\n` : ''}`;
  const json = JSON.stringify({ ...meta, rows: rows.map((r) => ({ ...r, looked: r.level === 'check' ? ack[ackKey(r)] ?? null : undefined })) }, null, 1);
  return { md, json, meta };
}
