/**
 * Step 8: build role-based packages (zip). Student files never contain answer
 * keys, lecturer notes or AI instructions; the zip is checked before it is kept.
 */
import { markingLeaks } from '../shared/qc.ts';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import type { CourseDoc } from '../shared/course.ts';
import { filesDir, fileUrl } from './store.ts';
import { isContentItem } from './pipeline.ts';
import { quizKeyMd } from '../shared/quiz.ts';
import { renderMarkingGuide } from '../shared/marking.ts';
import { figuresDir } from './reading_visuals.ts';
import { studentPart } from '../shared/style.ts';
import { isAllowed, leakHeadings, type Role } from './allowlist.ts';
import { indexPage, pagePage, quizPageMd } from './render.ts';
import { openFixes, qcReport, runQc, stampExamples } from './qc.ts';
import { listDocs } from './store.ts';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/** The lecturer-only part of a text: what follows the student part, with its heading (empty when there is none). */
const lecturerPart = (md: string) => md.slice(studentPart(md).length).trim();

export function buildExports(doc: CourseDoc) {
  // brief 08: the gate. "Fix this" rows stop the export; nothing is written until they are gone.
  const rows = runQc(doc, listDocs());
  const fixes = openFixes(rows, doc.qcAck ?? {});
  if (fixes.length) throw new Error(`Stopped: ${fixes.length} “Fix this” row${fixes.length > 1 ? 's' : ''} in the checks (${[...new Set(fixes.map((f) => f.name))].slice(0, 3).join(', ')}). Open the Deliver page to see them.`);
  const lang: 'id' | 'en' = doc.language === 'id-ID' ? 'id' : 'en';
  const T = lang === 'id'
    ? { quiz: (n: number) => `Kuis pekan ${n}`, week: (n: number, t: string) => `Pekan ${n}: ${t}`, rubric: 'Rubrik penilaian', criterion: 'Kriteria', weight: 'Bobot', level: 'Level', start: 'Mulai di sini', weeks: 'Pekan', final: 'Asesmen akhir', key: 'kunci jawaban' }
    : { quiz: (n: number) => `Week ${n} quiz`, week: (n: number, t: string) => `Week ${n}: ${t}`, rubric: 'Marking rubric', criterion: 'Criterion', weight: 'Weight', level: 'Level', start: 'Start here', weeks: 'Weeks', final: 'Final assessment', key: 'answer key' };
  stampExamples(doc); // where the examples come from, as machine metadata in course.json (brief 08)
  const weekLinks: { href: string; title: string }[] = [];
  const out = join(filesDir(doc.id), 'exports');
  mkdirSync(out, { recursive: true });
  const student: Record<string, Uint8Array> = {};
  const lecturer: Record<string, Uint8Array> = {};
  const production: Record<string, Uint8Array> = {};
  const put = (bag: Record<string, Uint8Array>, path: string, text: string | Uint8Array) => { bag[path] = typeof text === 'string' ? strToU8(text) : text; };

  // brief 07: the course start page comes first
  const start = doc.courseOverview?.markdown;
  if (start) { put(student, '00-mulai-di-sini.html', pagePage({ title: doc.title, lang, md: studentPart(start) })); put(lecturer, '00-mulai-di-sini.md', start); }
  for (const w of doc.outline?.weeks ?? []) {
    const wdir = `week-${String(w.week).padStart(2, '0')}`;
    const cw = doc.content[w.week];
    const pages: { href: string; title: string; minutes?: number }[] = [];
    for (const it of w.items) {
      const md = cw?.items[it.key]?.markdown;
      if (md && isContentItem(it.type)) {
        const base = `${it.key.replace('.', '_')}-${slug(it.title)}`;
        put(student, `${wdir}/${base}.html`, pagePage({ title: it.title, lang, md: studentPart(md), back: 'index.html' }));
        pages.push({ href: `${base}.html`, title: it.title, minutes: it.minutes });
        put(lecturer, `${wdir}/${base}.md`, md);
        // the lecturer's copy of what a poll shows after the vote (students never get it)
        if (it.type === 'interactive_poll' && lecturerPart(md)) put(lecturer, `${wdir}/${it.key.replace('.', '_')}-poll-after-vote.md`, `# ${it.title}: ${lang === 'id' ? 'setelah pemungutan suara' : 'after the vote'}\n\n${lecturerPart(md)}\n`);
        // brief 02: the pictures of a reading sit in figures/ next to it, so the relative paths work when unzipped
        for (const f of new Set((cw.items[it.key].visuals ?? []).map((v) => v.file).filter((x): x is string => !!x))) {
          const file = join(figuresDir(doc.id), f);
          if (existsSync(file)) { const bytes = new Uint8Array(readFileSync(file)); put(student, `${wdir}/figures/${f}`, bytes); put(lecturer, `${wdir}/figures/${f}`, bytes); }
        }
      }
    }
    const qz = doc.quizzes[w.week];
    if (qz?.questions.length) {
      put(student, `${wdir}/quiz.html`, pagePage({ title: T.quiz(w.week), lang, md: quizPageMd(qz.questions, T.quiz(w.week)), back: 'index.html' }));
      pages.push({ href: 'quiz.html', title: T.quiz(w.week) });
      put(lecturer, `${wdir}/quiz-answer-key.md`, quizKeyMd(qz.questions, `${T.quiz(w.week)}: ${T.key}`, doc.language));
    }
    for (const v of doc.videos.filter((x) => x.week === w.week && x.videoUrl)) {
      const dir = join(filesDir(doc.id), 'videos', v.id);
      // the subtitles are in the picture: a caption file beside the video would show them twice in some players (brief 03),
      // so students get the MP4 only; the caption files go to the production package as accessibility copies
      if (existsSync(join(dir, `${v.id}.mp4`))) pages.push({ href: `video/${v.id}.mp4`, title: `Video ${v.id}` });
      if (existsSync(join(dir, `${v.id}.mp4`))) put(student, `${wdir}/video/${v.id}.mp4`, new Uint8Array(readFileSync(join(dir, `${v.id}.mp4`))));
      for (const f of [`${v.id}.vtt`, `${v.id}.srt`]) if (existsSync(join(dir, f))) put(production, `${wdir}/video/${f}`, new Uint8Array(readFileSync(join(dir, f))));
      put(production, `${wdir}/video/${v.id}-storyboard.json`, JSON.stringify(v.slides, null, 1));
    }
    // the final week lists its parts
    if (w.finalWeek) for (const b of doc.final.branches.filter((x) => x.selected && x.markdown)) { pages.push({ href: `${slug(b.label)}.html`, title: b.label }); if (b.questions?.length) pages.push({ href: `${slug(b.label)}-quiz.html`, title: `${b.label}: ${lang === 'id' ? 'kuis' : 'quiz'}` }); }
    if (pages.length) { put(student, `${wdir}/index.html`, indexPage({ title: T.week(w.week, w.title), lang, items: pages })); weekLinks.push({ href: `${wdir}/index.html`, title: T.week(w.week, w.title) }); }
  }
  for (const b of doc.final.branches.filter((x) => x.selected && x.markdown)) {
    const rubric = b.rubric?.length ? `\n\n## ${T.rubric}\n\n| ${T.criterion} | ${T.weight} | ${b.rubric[0].levels.map((_, i) => `${T.level} ${i + 1}`).join(' | ')} |\n|---|---|${b.rubric[0].levels.map(() => '---').join('|')}|\n${b.rubric.map((r) => `| ${r.criterion} | ${r.weight}% | ${r.levels.join(' | ')} |`).join('\n')}\n` : '';
    const fdir = `week-${String(doc.weeksCount).padStart(2, '0')}`;
    put(student, `${fdir}/${slug(b.label)}.html`, pagePage({ title: b.label, lang, md: studentPart(`${b.markdown}${rubric}`), back: 'index.html' }));
    put(lecturer, `${fdir}/${slug(b.label)}.md`, `${b.markdown}${rubric}`);
    // lecturer only: model answers, the examiner's question bank, marking notes
    if (b.guide) put(lecturer, `${fdir}/${slug(b.label)}-lecturer-guide.md`, `# ${b.label}: panduan dosen\n\n${b.guide}`);
    // lecturer only: the marking guide for a person or an AI grader, rendered from the same spec as the lecturer guide
    if (b.grading?.length) put(lecturer, `${fdir}/${slug(b.label)}-marking-guide.md`, renderMarkingGuide(b, doc.language));
    if (b.questions?.length) {
      put(student, `${fdir}/${slug(b.label)}-quiz.html`, pagePage({ title: b.label, lang, md: quizPageMd(b.questions, b.label), back: 'index.html' }));
      put(lecturer, `${fdir}/${slug(b.label)}-quiz-answer-key.md`, quizKeyMd(b.questions, `${b.label}: ${T.key}`, doc.language));
    }
  }
  const home = indexPage({ title: doc.title, lang, items: [...(start ? [{ href: '00-mulai-di-sini.html', title: T.start }] : []), ...weekLinks] });
  put(student, 'index.html', home);
  put(production, 'course.json', JSON.stringify({ ...doc, assistant: [], jobs: [] }, null, 1));
  const report = qcReport(doc, rows, doc.qcAck ?? {});
  put(production, 'qc-report.md', report.md); put(production, 'qc-report.json', report.json);
  put(student, 'README.md', readme('student', doc.title, lang)); put(lecturer, 'README.md', readme('lecturer', doc.title, lang)); put(production, 'README.md', readme('production', doc.title, lang));

  // safety scan: no answer keys or lecturer notes in the student package
  const leaks = Object.entries(student).filter(([k, v]) => k.endsWith('.mp4') ? false : leakHeadings(new TextDecoder().decode(v)).length > 0 || /"correct":\s*true/i.test(new TextDecoder().decode(v)));
  if (leaks.length) throw new Error(`Stopped: ${leaks.length} student file(s) contained answer keys or lecturer notes.`);
  // the marking spec (accepted wordings, sample answers, feedback) never reaches students
  // (QA 2026-12-07: the accepted wordings are the course's own terms and are no longer counted; the same rule is a QC row)
  const markLeaks = Object.entries(student).filter(([f]) => /\.(md|html)$/.test(f)).map(([f, v]) => ({ f, what: markingLeaks(new TextDecoder().decode(v), doc.final.branches) })).filter((x) => x.what.length);
  if (markLeaks.length) throw new Error(`Stopped: ${markLeaks.length} student file(s) contain part of the marking guide (${markLeaks.slice(0, 3).map((x) => `${x.f}: ${x.what[0]}`).join('; ')}).`);

  // each zip holds only what its role allows (server/allowlist.ts)
  for (const [role, bag] of [['student', student], ['lecturer', lecturer], ['production', production]] as [Role, Record<string, Uint8Array>][]) {
    const bad = Object.keys(bag).filter((f) => !isAllowed(role, f));
    if (bad.length) throw new Error(`Stopped: ${bad.length} file(s) are not allowed in the ${role} package (${bad.slice(0, 3).join(', ')}).`);
  }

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

function readme(role: Role, title: string, lang: 'id' | 'en'): string {
  const id = lang === 'id';
  const what: Record<Role, string> = id ? {
    student: 'Untuk peserta. Buka `index.html`: daftar semua pekan. Semua halaman berdiri sendiri dan dapat dibuka tanpa internet; video ada di folder `video` tiap pekan.',
    lecturer: 'Untuk dosen. Berisi semua yang dilihat peserta, ditambah kunci jawaban kuis (`*-answer-key.md`), teks setelah pemungutan suara (`*-poll-after-vote.md`), panduan penilaian (`*-marking-guide.md`) dan panduan dosen. Jangan bagikan paket ini kepada peserta.',
    production: 'Untuk produksi. Berisi `course.json`, storyboard video, berkas subtitle (`.vtt`, `.srt`) dan `qc-report.md`. Laporan QC adalah bukti teknis, bukan persetujuan akademik, PITCheck atau rilis.',
  } : {
    student: 'For students. Open `index.html`: the list of every week. Every page stands alone and opens without internet; videos are in each week’s `video` folder.',
    lecturer: 'For lecturers. Everything students see, plus quiz answer keys (`*-answer-key.md`), the text shown after a poll vote (`*-poll-after-vote.md`), marking guides (`*-marking-guide.md`) and lecturer guides. Do not share this package with students.',
    production: 'For production. `course.json`, video storyboards, caption files (`.vtt`, `.srt`) and `qc-report.md`. The QC report is technical evidence, not an academic, PITCheck or release approval.',
  };
  return `# ${title}\n\n${what[role]}\n`;
}
