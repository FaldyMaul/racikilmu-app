import type { LucideIcon } from 'lucide-react';
import {
  Award, BookMarked, BookOpen, Briefcase, Compass, Clapperboard, ClipboardCheck, Database, FileQuestion, FileText, FolderOpen, Image, LayoutGrid,
  Lightbulb, Link2, MessagesSquare, Mic, MonitorPlay, Package, PenTool, Puzzle, Sparkles, Stamp, StickyNote, Target, Vote,
} from 'lucide-react';
import type { ItemType, SourceRole } from '../../shared/course.ts';
import type { StepId } from '../../shared/journey.ts';

export type AgentRole = 'Maestro' | 'Arsitek' | 'Pustaka' | 'Sinema' | 'Bengkel' | 'Asesor' | 'Perakit';

export const STEP_ICON: Record<StepId, LucideIcon> = {
  sources: FolderOpen, blueprint: Target, outline: LayoutGrid, approve: Stamp, content: PenTool, video: Clapperboard, assess: ClipboardCheck, deliver: Package,
};

export interface ItemTypeDef { label: string; short: string; icon: LucideIcon; tone: string; builder: 'content' | 'videos' | 'assessment' }
export const ITEM_TYPES: Record<ItemType, ItemTypeDef> = {
  week_overview: { label: 'Week overview', short: 'Overview', icon: Compass, tone: 'glossary', builder: 'content' },
  reading_material: { label: 'Reading', short: 'Reading', icon: BookOpen, tone: 'reading', builder: 'content' },
  glossary: { label: 'Glossary', short: 'Glossary', icon: BookMarked, tone: 'glossary', builder: 'content' },
  video_lecture: { label: 'Video', short: 'Video', icon: MonitorPlay, tone: 'video', builder: 'videos' },
  interactive_quiz: { label: 'Quiz', short: 'Quiz', icon: ClipboardCheck, tone: 'quiz', builder: 'assessment' },
  guided_activity: { label: 'Guided activity', short: 'Activity', icon: Lightbulb, tone: 'activity', builder: 'content' },
  interactive_poll: { label: 'Poll', short: 'Poll', icon: Vote, tone: 'poll', builder: 'content' },
  discussion_forum: { label: 'Discussion', short: 'Forum', icon: MessagesSquare, tone: 'forum', builder: 'content' },
  embedded_interactive_app: { label: 'Interactive app', short: 'App', icon: Puzzle, tone: 'app', builder: 'content' },
  case_study: { label: 'Case study', short: 'Case', icon: Briefcase, tone: 'final', builder: 'assessment' },
  capstone_project: { label: 'Capstone', short: 'Capstone', icon: Award, tone: 'final', builder: 'assessment' },
  spoken_interview: { label: 'Spoken interview', short: 'Interview', icon: Mic, tone: 'final', builder: 'assessment' },
  enrichment_assessment: { label: 'Enrichment', short: 'Enrichment', icon: Sparkles, tone: 'final', builder: 'assessment' },
};
export const itemTypeDef = (t: string): ItemTypeDef => (ITEM_TYPES as Record<string, ItemTypeDef>)[t] ?? { label: t, short: t, icon: FileText, tone: 'forum', builder: 'content' };

export const SOURCE_ROLE: Record<SourceRole, { label: string; icon: LucideIcon }> = {
  curriculum: { label: 'Curriculum document', icon: FileText },
  book: { label: 'Book', icon: BookOpen },
  article: { label: 'Article', icon: FileText },
  app: { label: 'Interactive app files', icon: Puzzle },
  figure: { label: 'Figure', icon: Image },
  dataset: { label: 'Dataset', icon: Database },
  notes: { label: 'Notes', icon: StickyNote },
  index: { label: 'Link lists (not quoted)', icon: Link2 },
  other: { label: 'Other file', icon: FileQuestion },
};
export const LINK_ICON = Link2;

export const AGENTS: Record<AgentRole, { job: string; color: string }> = {
  Maestro: { job: 'Coordinates the course and its approvals', color: 'var(--c-agent-maestro)' },
  Arsitek: { job: 'Course design and the week plan', color: 'var(--c-agent-arsitek)' },
  Pustaka: { job: 'Readings, glossaries, activities and forums', color: 'var(--c-agent-pustaka)' },
  Sinema: { job: 'Video storyboards and media', color: 'var(--c-agent-sinema)' },
  Bengkel: { job: 'Interactive builds', color: 'var(--c-agent-sinema)' },
  Asesor: { job: 'Quizzes and the final assessment', color: 'var(--c-agent-asesor)' },
  Perakit: { job: 'Packages and delivery', color: 'var(--c-agent-perakit)' },
};

/** Where an outline item is built, as a path under /c/:id. */
export function itemBuilderPath(key: string, type: ItemType, week: number, finalWeek: boolean): string {
  if (type === 'video_lecture') return `videos/V${key.replace('.2', '').replace('.', '')}`;
  if (finalWeek) return 'assessment?tab=final';
  if (type === 'interactive_quiz') return `assessment?week=${week}`;
  return `content?week=${week}&item=${encodeURIComponent(key)}`;
}

/** Scope strings the assistant understands → a link back into the app. */
export function scopeToHref(courseId: string, scope: string): string | null {
  const base = `/c/${courseId}`;
  let m: RegExpMatchArray | null;
  if ((m = scope.match(/^outline\/item\/([^/]+)/))) return `${base}/outline?item=${encodeURIComponent(m[1])}`;
  if ((m = scope.match(/^content\/week\/(\d+)\/item\/([^/]+)/))) return `${base}/content?week=${m[1]}&item=${encodeURIComponent(m[2])}`;
  if ((m = scope.match(/^video\/(\w+)/))) return `${base}/videos/${m[1]}`;
  if ((m = scope.match(/^quiz\/(\d+)/))) return `${base}/assessment?week=${m[1]}`;
  const simple: Record<string, string> = { sources: 'sources', blueprint: 'blueprint', outline: 'outline', approve: 'approve', final: 'assessment?tab=final', deliver: 'deliver', course: '' };
  const head = scope.split('/')[0];
  return head in simple ? `${base}/${simple[head]}` : null;
}

export const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const fmtTime = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '–');
export const BLOOM_ORDER = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];
