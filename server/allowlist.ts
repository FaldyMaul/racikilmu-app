/**
 * Which files each package may hold (pilot-feedback brief 08 §3.4; AGENTS.md: role-specific allowlists). The export checks every
 * file against its role before a zip is kept, so a new file type cannot reach students by accident.
 */
export type Role = 'student' | 'lecturer' | 'production';

const WEEK = String.raw`week-\d{2}`;
const FILE = String.raw`[\w.-]+`;
const LECTURER_ONLY = /(answer-key|after-vote|marking-guide|lecturer-guide)/i;

const STUDENT: RegExp[] = [
  /^README\.md$/, /^index\.html$/, /^00-mulai-di-sini\.(md|html)$/,
  new RegExp(String.raw`^${WEEK}/index\.html$`),
  new RegExp(String.raw`^${WEEK}/${FILE}\.(md|html)$`),
  new RegExp(String.raw`^${WEEK}/figures/${FILE}\.(svg|png|jpe?g)$`),
  new RegExp(String.raw`^${WEEK}/video/${FILE}\.mp4$`),
];
const PRODUCTION: RegExp[] = [
  /^README\.md$/, /^course\.json$/, /^qc-report\.(md|json)$/,
  new RegExp(String.raw`^${WEEK}/video/${FILE}\.(vtt|srt|json)$`),
];

/** Whether a path (inside a zip) may be in the package of this role. */
export function isAllowed(role: Role, path: string): boolean {
  if (role === 'production') return PRODUCTION.some((re) => re.test(path));
  if (!STUDENT.some((re) => re.test(path))) return false;
  return role === 'lecturer' ? true : !LECTURER_ONLY.test(path);
}
export const disallowed = (role: Role, paths: string[]) => paths.filter((p) => !isAllowed(role, p));

/** Lecturer-only headings and labels that must never appear in a student file. */
export function leakHeadings(text: string): string[] {
  return [/Tampilkan setelah peserta memilih/i, /Show after students vote/i, /^#+\s*Baca lagi/im, /^#+\s*Read again/im, /^#+\s*Panduan penilaian/im, /^#+\s*Marking guide/im, /Catatan untuk dosen/i, /Notes for the lecturer/i, /kunci jawaban/i, /✔/]
    .filter((re) => re.test(text)).map((re) => re.source);
}
