/**
 * Step 8: build role-based packages (zip). Student files never contain answer
 * keys, lecturer notes or AI instructions; the zip is checked before it is kept.
 */
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import type { CourseDoc, Question } from '../shared/course.ts';
import { filesDir, fileUrl } from './store.ts';
import { isContentItem } from './pipeline.ts';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const studentPart = (md: string) => md.split(/\n##\s*Catatan untuk dosen/i)[0].trim();

function quizMd(qs: Question[], withKey: boolean, title: string) {
  // the lecturer's copy also says why each wrong option is tempting (the misconception it tests)
  return `# ${title}\n\n${qs.map((q, i) => `**${i + 1}. ${q.text}**\n\n${q.options.map((o) => `- ${withKey && o.correct ? '✔ ' : ''}${o.text}${withKey && o.why ? `\n  _${o.correct ? 'Benar' : 'Pengecoh'}:_ ${o.why}` : ''}`).join('\n')}${withKey ? `\n\n_Penjelasan:_ ${q.explanation}` : ''}`).join('\n\n')}\n`;
}

export function buildExports(doc: CourseDoc) {
  const out = join(filesDir(doc.id), 'exports');
  mkdirSync(out, { recursive: true });
  const student: Record<string, Uint8Array> = {};
  const lecturer: Record<string, Uint8Array> = {};
  const production: Record<string, Uint8Array> = {};
  const put = (bag: Record<string, Uint8Array>, path: string, text: string | Uint8Array) => { bag[path] = typeof text === 'string' ? strToU8(text) : text; };

  for (const w of doc.outline?.weeks ?? []) {
    const wdir = `week-${String(w.week).padStart(2, '0')}`;
    const cw = doc.content[w.week];
    for (const it of w.items) {
      const md = cw?.items[it.key]?.markdown;
      if (md && isContentItem(it.type)) {
        put(student, `${wdir}/${it.key.replace('.', '_')}-${slug(it.title)}.md`, studentPart(md));
        put(lecturer, `${wdir}/${it.key.replace('.', '_')}-${slug(it.title)}.md`, md);
      }
    }
    const qz = doc.quizzes[w.week];
    if (qz?.questions.length) {
      put(student, `${wdir}/quiz.md`, quizMd(qz.questions, false, `Kuis pekan ${w.week}`));
      put(lecturer, `${wdir}/quiz-answer-key.md`, quizMd(qz.questions, true, `Kuis pekan ${w.week} — kunci jawaban`));
    }
    for (const v of doc.videos.filter((x) => x.week === w.week && x.videoUrl)) {
      const dir = join(filesDir(doc.id), 'videos', v.id);
      for (const f of [`${v.id}.mp4`, `${v.id}.vtt`, `${v.id}.srt`]) if (existsSync(join(dir, f))) put(student, `${wdir}/video/${f}`, new Uint8Array(readFileSync(join(dir, f))));
      put(production, `${wdir}/video/${v.id}-storyboard.json`, JSON.stringify(v.slides, null, 1));
    }
  }
  for (const b of doc.final.branches.filter((x) => x.selected && x.markdown)) {
    const rubric = b.rubric?.length ? `\n\n## Rubrik penilaian\n\n| Kriteria | Bobot | ${b.rubric[0].levels.map((_, i) => `Level ${i + 1}`).join(' | ')} |\n|---|---|${b.rubric[0].levels.map(() => '---').join('|')}|\n${b.rubric.map((r) => `| ${r.criterion} | ${r.weight}% | ${r.levels.join(' | ')} |`).join('\n')}\n` : '';
    const fdir = `week-${String(doc.weeksCount).padStart(2, '0')}`;
    put(student, `${fdir}/${slug(b.label)}.md`, `${b.markdown}${rubric}`);
    put(lecturer, `${fdir}/${slug(b.label)}.md`, `${b.markdown}${rubric}`);
    // lecturer only: model answers, the examiner's question bank, marking notes
    if (b.guide) put(lecturer, `${fdir}/${slug(b.label)}-lecturer-guide.md`, `# ${b.label}: panduan dosen\n\n${b.guide}`);
    if (b.questions?.length) {
      put(student, `${fdir}/${slug(b.label)}-quiz.md`, quizMd(b.questions, false, b.label));
      put(lecturer, `${fdir}/${slug(b.label)}-quiz-answer-key.md`, quizMd(b.questions, true, `${b.label}: kunci jawaban`));
    }
  }
  put(production, 'course.json', JSON.stringify({ ...doc, assistant: [], jobs: [] }, null, 1));

  // safety scan: no answer keys or lecturer notes in the student package
  const leaks = Object.entries(student).filter(([, v]) => /✔|kunci jawaban|Catatan untuk dosen|"correct":\s*true/i.test(new TextDecoder().decode(v)));
  if (leaks.length) throw new Error(`Stopped: ${leaks.length} student file(s) contained answer keys or lecturer notes.`);

  const packages = [
    { id: 'student', label: 'Student package', bag: student },
    { id: 'lecturer', label: 'Lecturer package', bag: lecturer },
    { id: 'production', label: 'Production files', bag: production },
  ].map((p) => {
    const name = `${slug(doc.title)}-${p.id}.zip`;
    writeFileSync(join(out, name), zipSync(p.bag, { level: 6 }));
    return { id: p.id, label: p.label, files: Object.keys(p.bag).length, url: `${fileUrl(doc.id, `exports/${name}`)}?t=${Date.now()}` };
  });
  doc.exports = { at: new Date().toISOString(), packages };
}
