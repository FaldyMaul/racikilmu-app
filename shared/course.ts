/**
 * The course document: one JSON file per course on the local server.
 * Shared by the server (Node, type-stripped) and the web app. Types only.
 */
import type { Scene } from './casekit.ts';

export type BuildState = 'NOT_STARTED' | 'GENERATING' | 'DRAFT' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'FAILED';
export type Bloom = 'Remember' | 'Understand' | 'Apply' | 'Analyze' | 'Evaluate' | 'Create';
export type ItemType =
  | 'week_overview' | 'reading_material' | 'glossary' | 'video_lecture' | 'interactive_quiz' | 'guided_activity'
  | 'interactive_poll' | 'discussion_forum' | 'embedded_interactive_app'
  | 'capstone_project' | 'spoken_interview' | 'case_study' | 'enrichment_assessment';

export type SourceRole = 'curriculum' | 'book' | 'article' | 'app' | 'figure' | 'dataset' | 'notes' | 'index' | 'other';
export type SourceStatus = 'ready' | 'link_only' | 'unsupported' | 'empty';

export interface SourceDoc {
  id: string;
  title: string;
  role: SourceRole;
  kind: 'file' | 'link';
  status: SourceStatus;
  relPath?: string;          // relative to its root
  root?: string;
  ext?: string;
  bytes?: number;
  sha256?: string;
  words?: number;
  pages?: number;
  excerpt?: string;          // first lines, for display
  url?: string;              // for links (never fetched)
  roleSet?: boolean;         // the category was chosen by the lecturer (not guessed)
  lecturerOnly?: boolean;    // answer keys and solutions: never cited in student text, never in the student package
  /** A web page the lecturer ticked after a web search: saved as text with its link and the day it was read. Kept when the files are read again. */
  web?: WebSourceInfo;
}
export interface WebSourceInfo { url: string; site: string; published?: string; retrieved: string; provider: string; query: string }
/** One page a web search found (not yet a reference: the lecturer ticks it first). */
export interface WebCandidate { id: string; url: string; title: string; site: string; published?: string; snippet: string; words?: number; query: string; mentions?: string[] }
/** A published case to look for: named by the AI from general knowledge, used only as search words (facts come only from the pages). */
export interface CaseIdea { org: string; event?: string; query: string }
/** A web search for real cases: for a video's worked example (key "video:V1A") or a week (key "week:2"). */
export interface WebFind { at: string; key: string; topic: string; provider: string; queries: string[]; ideas?: CaseIdea[]; results: WebCandidate[]; admitted: string[]; error?: string }

/** A source the assistant may quote and list in a reading's references. Link lists, notes, figures and lecturer-only files are not. */
/** What the lecturer can say a file is: a source role, or an answer key (kept for the lecturer, never quoted to students). */
export type FileCategory = SourceRole | 'answer_key';
export const FILE_CATEGORIES: FileCategory[] = ['curriculum', 'book', 'article', 'dataset', 'app', 'figure', 'notes', 'answer_key', 'index', 'other'];
/** What the AI does with each kind of file (shown to the lecturer when choosing a category). */
export const CATEGORY_USE: Record<FileCategory, { label: string; use: string }> = {
  curriculum: { label: 'Curriculum document', use: 'The module document, syllabus or RPS. The blueprint and the weekly plan are drafted mainly from it.' },
  book: { label: 'Book or chapter', use: 'Quoted in the readings with page numbers; listed as a reference for students.' },
  article: { label: 'Article or paper', use: 'Quoted where it fits a week; listed as a reference for students.' },
  dataset: { label: 'Dataset or spreadsheet', use: 'Used for exercises, worked examples and charts. Numbers are taken as they are.' },
  app: { label: 'Interactive app or notebook', use: 'Linked from the week it belongs to (HTML apps, notebooks).' },
  figure: { label: 'Picture or diagram', use: 'Can be shown in slides and readings. Not quoted as text.' },
  notes: { label: 'Notes and plans', use: 'Background for the AI (plans, briefs, style guides). Never quoted or listed as a reference.' },
  answer_key: { label: 'Answer key (lecturer only)', use: 'Helps the AI check answers. Never shown to students or put in the student package.' },
  index: { label: 'List of links', use: 'A list of web links. The links are never opened; add the files themselves to use them.' },
  other: { label: 'Other', use: 'Read, but used only when it clearly fits. Choose a better category if you can.' },
};
/** A first guess from the file name and type (the lecturer confirms or changes it). */
export function guessCategory(path: string): FileCategory {
  const p = path.toLowerCase(); const name = p.split('/').pop() ?? p; const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
  if (/\b(kunci|jawaban|answers?|answer[ _-]?key|solutions?|solusi|pembahasan)\b/.test(p.replace(/[_-]/g, ' '))) return 'answer_key';
  if (['.png', '.jpg', '.jpeg', '.svg', '.webp', '.gif'].includes(ext)) return 'figure';
  if (['.ipynb', '.html', '.htm'].includes(ext) || /interaktif|interactive/.test(p)) return 'app';
  if (['.csv', '.xlsx', '.xls', '.json'].includes(ext) || /dataset/.test(p)) return 'dataset';
  const words = p.replace(/[_\-.]/g, ' ');
  if (/\b(rps|silabus|syllabus|kurikulum|curriculum|modul|module|course outline|sap|gbpp|cpmk|rencana pembelajaran)\b/.test(words)) return 'curriculum';
  if (/\b(sumber|links?|daftar pustaka|bibliograph\w*|reading list)\b/.test(words) && ['.md', '.txt'].includes(ext)) return 'index';
  if (/\b(paper|artikel|article|journal|jurnal|proceeding)\b/.test(words)) return 'article';
  if (/\b(book|buku|chapter|bab|textbook|handbook)\b/.test(words)) return 'book';
  if (/\b(readme|notes?|catatan|plan|brief|guide|panduan|petunjuk|about|overview|ikhtisar|style)\b/.test(words) || ['.md', '.txt'].includes(ext)) return 'notes';
  if (ext === '.pdf') return 'book';
  if (ext === '.docx' || ext === '.doc') return 'curriculum';
  return 'other';
}

export const citeable = (s: SourceDoc) => s.status === 'ready' && s.kind === 'file' && !['figure', 'index', 'notes'].includes(s.role) && !s.lecturerOnly;

/**
 * The weekly quizzes' share of the final grade, as the lecturer typed it: 0 to 100 (the final assessment gets the rest).
 * Empty means the default 70. null means it cannot be used (not a number, or outside 0–100).
 * 0 is allowed since 8 December 2026: some modules (Module 12) grade only their tasks and capstone, and their quizzes are
 * practice. Before, a 0 silently became 70.
 */
export function weeklyQuizShare(v: unknown): number | null {
  if (v === undefined || v === null || String(v).trim() === '') return 70;
  const n = Number(String(v).trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 10) / 10;
}

export interface GapDoc { id: string; severity: 'must' | 'important' | 'check' | 'minor'; title: string; detail: string; status: 'open' | 'handled' }

export interface SubCompetency { id: string; title: string; weight: number; bloom: Bloom; indicator: string; struggling: string }
export interface Competency {
  id: string; title: string; weight: number; description: string; subs: SubCompetency[];
  /** The lecturer renamed or redescribed it: its parts may still describe the old meaning (cleared when the parts are updated or kept). */
  renamedFrom?: string;
  /** Parts the AI suggested to fit the new meaning (not used until the lecturer presses "Use these parts"). */
  partsSuggestion?: { parts: { title: string; bloom: Bloom; indicator: string; struggling: string }[]; why: string };
}
export interface Clo { id: string; bloom: string; text: string }
export interface Cpmk { id: string; bloom: string; text: string; passing: string; weeks: number[]; competencies: string[] }
export interface Choice { id: string; topic: string; options: { id: 'curriculum' | 'standard'; label: string; detail: string }[]; decided?: 'curriculum' | 'standard' }
export interface Design {
  summary: string;
  clo: Clo[];
  cpmk: Cpmk[];
  competencies: Competency[];
  phases: { name: string; weeks: number[]; focus: string }[];
  choices: Choice[];
  rules: { week: number; text: string }[];
  generatedAt: string;
  notes: string[];            // automatic fixes the server made (e.g. weights normalised)
}

export interface Item {
  key: string;                // stable, e.g. "1.2A"
  type: ItemType;
  title: string;
  minutes: number;
  points: number;
  bloom: Bloom;
  cpmk: string;
  mainCompetency: string;     // sub-competency id
  alsoCompetencies: string[];
  outcomes: string[];
  description: string;        // what the item must cover
  sources: string[];          // source ids
  why?: string;               // what this item does for students this week (why it is in the mix)
  /** Its job in the week, from the fixed list of its type (brief 07; shared/outline.ts JOBS). Missing on older outlines: the type's default. */
  job?: ItemJob;
  /** The week's core concepts it serves (ids of Week.coreConcepts). */
  concepts?: string[];
  /** A poll before the reading (warm-up) or after the videos. */
  position?: 'before' | 'after';
  /** A forum that builds on this week's poll ("you chose A in the poll; defend it"). */
  followsPoll?: boolean;
}

/** What an item does for students in its week (brief 07). A video is never a summary of the reading. */
export type ItemJob = 'overview' | 'prepare' | 'term_pairs' | 'demonstration' | 'worked_case' | 'decision_walkthrough' | 'visual_explainer'
  | 'practice' | 'apply_method' | 'decide' | 'misconception_check' | 'argue' | 'apply_to_own_business' | 'check';
/** One of the 2-3 ideas a week is about, with the English term the video will say. */
export interface CoreConcept { id: string; name: string; en?: string; oneLine: string }

export interface Week {
  week: number;
  phase: string;
  title: string;
  question: string;           // the question this week answers
  competencies: string[];     // sub-competency ids
  budget: number;             // minutes
  finalWeek: boolean;
  items: Item[];
  mixWhy?: string;            // why this week has this mix of items (plain words, for the lecturer)
  /** The 2-3 core concepts of the week (brief 07). Missing on outlines planned before them. */
  coreConcepts?: CoreConcept[];
  /** 0-3 things a beginner must know before this week. */
  prerequisites?: string[];
}

export interface OutlineChange { id: string; at: string; text: string; itemKey?: string }
export interface Outline {
  weeks: Week[];
  generatedAt: string;
  draft: number;              // draft counter since last approval
  approved?: { version: number; at: string; hash: string; weeksJson: string };
  changes: OutlineChange[];
  history: string[];          // JSON snapshots for undo (latest last)
  /** What the AI suggests for an item the lecturer added (not used until the lecturer presses "Use this"). */
  itemSuggestions?: Record<string, ItemSuggestion>;
}
export interface ItemSuggestion {
  title: string; description: string; outcomes: string[]; minutes: number; bloom: Bloom;
  mainCompetency: string; alsoCompetencies: string[]; sources: string[];
  why: string;                // what the item does for students this week
  look?: string;              // how it could look (for a video: its shape, the worked example and the visuals)
  at: string;
}

export interface Check { id: string; name: string; what: string; ok: boolean; level: 'ok' | 'check' | 'fix'; detail: string; itemKeys?: string[] }
export interface Finding { severity: 'fix' | 'check' | 'note'; itemKey?: string; text: string }

/** One concept of the course with the words students meet for it (brief 01: one term per concept). */
export interface CourseTerm {
  term: string;               // the word students read (Indonesian, or English when keepEnglish)
  en?: string;                // the English term exactly as the English video says it (D1)
  definition: string;         // one plain sentence
  firstWeek: number;          // the week students first meet it
  keepEnglish?: boolean;      // practitioners say it in English (e.g. startup): never translated
}

/** A written item. After writing, a polish pass edits the wording; it is kept only when every fact survived. */
export interface ContentItem {
  markdown: string;
  words: number;
  generatedAt: string;
  /** hash of the first draft, so the lecturer can see that a polish happened */
  draftHash?: string;
  /** the last polish or "make simpler" pass: kept, or the first text kept because facts changed (lost lists them) */
  polish?: { at: string; kept: boolean; lost?: string[]; why?: string; simpler?: boolean; draftWords?: number };
  /** Pictures the server drew for a reading (brief 02): the markdown holds the image lines; this is their data. */
  visuals?: ReadingVisual[];
  /** Formulas of a reading as data, so the worked calculation can be recomputed (brief 02). */
  formulas?: FormulaDoc[];
  /** A poll as structured data (brief 06); the markdown is rendered from it. */
  poll?: PollDoc;
  /** The instruction printed next to a forum's reply box (brief 06). */
  replyPrompt?: string;
  /**
   * Where the examples come from (brief 08; AGENTS.md: provenance is machine metadata): imagined situations ("Bayangkan …"
   * openings and stand-in introductions such as "sebut saja Kopi Senja") and how many cited sources or real cases the text
   * names. Never shown to students; stamped by the QC run.
   */
  examples?: { imagined: string[]; cited: number };
}

/** One picture in a reading: a diagram, chart, steps, table or an admitted figure, with its caption and alt text. */
export interface ReadingVisual {
  after: string;              // the exact heading it follows
  kind: 'diagram' | 'table' | 'bars' | 'line' | 'steps' | 'figure';
  title: string;              // caption
  alt: string;                // one sentence for screen readers
  diagram?: Diagram;
  table?: { head: string[]; rows: string[][] };
  series?: Datum[];
  unit?: string;
  steps?: string[];
  figureSourceId?: string;
  file?: string;              // file name under content/figures (not for tables)
}
/** A formula with one worked example, as data (brief 02 §3.4). */
export interface FormulaDoc {
  name: string;
  question: string;           // the business question it answers
  expression: string;         // "Runway (bulan) = Saldo kas ÷ Burn rate bulanan", symbols as in variables
  variables: { symbol: string; meaning: string; unit?: string }[];
  example: { inputs: Record<string, number>; steps: string[]; result: number; unit?: string };
}
/** A poll (brief 06): what students see, and what is shown only after they vote. */
export interface PollDoc {
  kind: 'opinion' | 'check';
  scenario: string;
  question: string;
  options: { text: string; reveal: string; best?: boolean }[];
  reasonPrompt: string;
  afterVote: string;
  lecturerNotes: string;
}
/** A sentence a first-year student from any major would read twice, with a simpler version (second review). */
export interface PlainFinding { itemKey: string; sentence: string; simpler: string }
/** A term used before it is explained, or a glossary term the reading never explains (second review). */
export interface TermFinding { itemKey: string; term: string; problem: string }

export interface ContentWeek {
  state: BuildState;
  items: Record<string, ContentItem>;
  checks?: Check[];
  review?: { summary: string; findings: Finding[]; plain?: PlainFinding[]; terms?: TermFinding[] };
  approvedAt?: string;
  error?: string;
  /** waiting in line in a "write several weeks" run */
  queued?: boolean;
}

export type VideoStep = 'storyboard' | 'check' | 'slides' | 'voice' | 'assemble' | 'approve';
export type StepState = 'NOT_STARTED' | 'RUNNING' | 'WAITING' | 'DONE' | 'FAILED';
/* ------------------------------ video studio ------------------------------ */

export type PresenterId = 'arman' | 'hermawan';
export type AvatarSide = 'left' | 'right' | 'none';
export type AvatarFrame = 'waist' | 'bust';
export type RenderMode = 'image' | 'html';
/** How a slide is laid out when the video is built with HTML/CSS. */
export type SlideLayout =
  // text
  | 'title' | 'bullets' | 'cards' | 'compare' | 'steps' | 'stat' | 'quote' | 'summary'
  // data and diagrams
  | 'chart' | 'statgrid' | 'flow' | 'hub' | 'matrix' | 'timeline' | 'before_after' | 'diagram'
  // literature
  | 'framework' | 'figure'
  // case simulation beats (full screen, no presenter)
  | 'evidence' | 'trap' | 'race' | 'world3d' | 'formula' | 'table' | 'scene' | 'ledger';

export type DesignSystem = 'atelier' | 'executive' | 'midnight' | 'editorial';
export type PaletteId = 'navy_coral' | 'navy_red' | 'indigo_violet' | 'teal_amber' | 'forest_gold' | 'charcoal_orange';
export type Motion = 'calm' | 'lively' | 'still';
export interface Theme { system: DesignSystem; palette: PaletteId; motion: Motion }
/** How a worked example is drawn: 2D motion graphics, a 3D world, a world of blocks, or a whiteboard. */
export type CaseLook = 'scene' | 'motion' | 'world3d' | 'blocks' | 'whiteboard';
/** Ideas joined by labelled arrows (drawn as SVG). */
export interface Diagram { nodes: { id: string; label: string; icon?: string; note?: string }[]; edges: { from: string; to: string; label?: string }[] }

/** One number shown on screen (charts, tiles, races). */
export interface Datum { label: string; value: number; note?: string }
export interface ChartData { type: 'bar' | 'line' | 'donut'; unit?: string; series: Datum[]; source?: string }

/**
 * A framework or model from the literature, kept with its exact elements (Framework Fidelity Pack).
 * display: MODULE_DRAWN = redraw from the elements with a citation; MODULE_OWN = the module's own;
 * INTERNAL_ONLY = the original may never be shown; NARRATION_ONLY = no diagram.
 */
export interface FrameworkDoc {
  id: string;
  name: string;
  source: string;
  display: 'MODULE_DRAWN' | 'MODULE_OWN' | 'INTERNAL_ONLY' | 'NARRATION_ONLY';
  layout: 'hub' | 'chain' | 'cycle' | 'grid' | 'groups' | 'list' | 'lanes' | 'formula' | 'diamond' | 'matrix' | 'pyramid';
  hub?: string;
  formula?: string;
  elements: { label: string; en?: string; group?: string }[];
  rules: string[];
  weeks: number[];
  drawingUrl?: string;        // the pack's own module drawing (SVG), when it has one
  origin: 'pack' | 'extracted';
  verified: boolean;          // the lecturer checked it against the source
}
export interface FactDoc { id: string; claim: string; source: string; caution?: string }

export interface SlideAvatar {
  side: AvatarSide;
  frame: AvatarFrame;
  pose: string;               // loop id, e.g. "explain_one"
  recommended: boolean;       // true while it still follows the app's recommendation
}
export interface SlideItem { icon: string; title: string; text: string }

export interface VoiceChoice { kind: 'preset' | 'generic' | 'custom'; id: string; label: string }
export interface SubtitleStyle {
  burnIn: boolean;            // drawn into the picture (always also delivered as a separate subtitle file)
  y: number;                  // vertical centre in the 1920x1080 frame
  size: 's' | 'm' | 'l';
  box: 'dark' | 'light' | 'none';
}
export interface OverlayItem {
  id: string;
  assetId: string;
  x: number; y: number; w: number;   // pixels in the 1920x1080 frame (top-left corner, width)
  opacity: number;                   // 0..1
  hideOnTitle: boolean;
}
export interface VideoStyle {
  mode: RenderMode;
  presenter: PresenterId | 'none';
  voice: VoiceChoice;
  subtitles: SubtitleStyle;
  overlays: OverlayItem[];
  outro: boolean;
  setupDone: boolean;         // the lecturer confirmed the setup once
  theme?: Theme;              // design system, colour palette and motion of the designed slides
  /** The presenter's lips follow the voice (LatentSync on fal, a paid step when the video is put together).
   *  Missing = on when the server has a lip-sync engine (LIPSYNC_ENGINE=latentsync); false = the plain loop. */
  lipSync?: boolean;
}
/** A picture the lecturer can place on the video: built-in logos or their own uploads. */
export interface AssetDoc { id: string; label: string; url: string; w: number; h: number; builtIn: boolean }
export interface CustomVoice { id: string; label: string; createdAt: string; sampleUrl?: string }

export interface Slide {
  n: number;
  kind: 'title' | 'concept' | 'case' | 'summary';
  title: string;
  bullets: string[];
  narration: string;          // spoken, English
  subtitle?: string;          // Indonesian translation
  teachingJob: string;
  layout?: SlideLayout;       // HTML/CSS look
  items?: SlideItem[];        // cards, steps or comparison columns (HTML look)
  stat?: { value: string; label: string };
  eyebrow?: string;           // small label above the title (designed look)
  chart?: ChartData;          // chart, statgrid, race, world3d
  table?: { head: string[]; rows: string[][] };
  formula?: { parts: Datum[]; op: '+' | '-' | 'x' | '/'; result: Datum };
  trap?: { myth: string; reality: string };
  diagram?: Diagram;          // connections slide
  caseLook?: CaseLook;        // worked-example scenes: how the example is drawn
  frameworkId?: string;       // framework slide
  figureSourceId?: string;    // figure slide: an admitted picture from the references
  block?: 'case';             // part of a worked example (full screen, no presenter)
  refs?: string[];            // ids of the course files this slide is based on
  lookWhy?: string;           // why this look was chosen (plain words, for the lecturer)
  suggest?: { layout: SlideLayout; why: string };  // a better look the assistant recommends (not applied yet)
  caseTitle?: string;         // the case's name (every beat of a worked example)
  scene?: Scene;              // worked example, "Living 3D scene" look: props and motions (shared/casekit.ts)
  ledger?: { rows: { value: string; label: string; note?: string; where?: string }[] };  // one number, one source
  caseSource?: CaseSource;    // where the worked example comes from (machine metadata; shown as a source line)
  avatar?: SlideAvatar;
  imageUrl?: string;
  htmlUrl?: string;
  audioUrl?: string;
  audioSec?: number;
  voiceId?: string;           // the voice the audio was recorded with
  /** The lip-synced presenter clip of this slide (file lipsync_NN.mp4): made from this pose and this audio. */
  lipSync?: { key: string; pose: string; audio: string; mode: 'latentsync' | 'test'; at: string };
  /** Brief 03: the narration sentence by sentence with its Indonesian subtitle; `narration` and `subtitle` are these joined. */
  lines?: { en: string; id: string }[];
  /** The text sent to the voice: numbers and money in English words, lecturer respellings applied. Slides and subtitles keep the true spelling. */
  spoken?: string;
  /** Start and end (seconds inside this slide's audio) of each sentence, and how they were found. */
  times?: { a: number; b: number }[];
  timing?: 'words' | 'silence' | 'share';
  /** Sound measured on this slide's voice file (silences and true peak). */
  sound?: { silences: { from: number; to: number }[]; tp?: number };
}
/** One fact of a real case, with the exact words of the reference it comes from. */
export interface CaseFact { text: string; quote: string; where: string }
/** A real case found in an admitted reference: a named organisation, person or event the file itself describes. */
export interface RealCase { id: string; name: string; sourceId: string; source: string; where: string; summary: string; setting: string; why: string; facts: CaseFact[]; excerpt?: string }
/** A well-known published case on the topic that is NOT in the lecturer's files (a name to look up; no numbers). */
export interface CaseSuggestion { name: string; where: string; why: string }
export interface CaseFinds { at: string; focus?: string; found: RealCase[]; suggestions: CaseSuggestion[]; searched: number }
/** real = a case from an admitted reference, a file or a ticked web page (cited); scenario = a practice situation told as an everyday story. */
export interface CaseSource { kind: 'real' | 'scenario'; caseId?: string; sourceId?: string; source?: string; where?: string; quotes?: string[] }

export interface VideoDoc {
  id: string;                 // "V1A"
  week: number;
  itemKey: string;
  title: string;
  steps: Record<VideoStep, StepState>;
  slides: Slide[];
  checks?: Check[];
  videoUrl?: string;
  vttUrl?: string;
  durationSec?: number;
  error?: string;
  style?: VideoStyle;         // only when this video differs from the course style
  built?: { mode: RenderMode; voiceId: string; presenter: PresenterId | 'none'; lipSync?: 'latentsync' | 'test' | 'off'; /** size of the presenter loop used: 1440x1536 when upscaled (lip-synced clips stay 720x768 for now) */ presenterSize?: '1440x1536' | '720x768'; /** loudness of the narration in the final file (brief 03) */ audio?: { lufs: number; tp: number }; at: string };
  /** Choices made before planning: worked example and whether to make the video right after the plan is approved. */
  setup?: { caseLook: CaseLook | 'none'; caseFocus?: string; caseId?: string; autoMake: boolean; at: string };
  /** Real cases found in the lecturer's own references for this video's worked example (checked word for word). */
  cases?: CaseFinds;
  /** The assistant's recommendations for the whole video, shown above the canvas while the plan is checked. */
  plan?: { summary: string; theme?: Theme; themeWhy?: string; caseAfter?: number; caseWhy?: string; caseFocus?: string; at: string };
}

export interface QuizOption {
  id: string; text: string; correct: boolean;
  /** Why this option is right, or which real misconception makes it tempting and why it is wrong (lecturer only). */
  why?: string;
  /** What the student reads after picking this option ("Kurang tepat: ... Yang benar memperhitungkan ..."); written for the student. */
  feedback?: string;
}
export interface Question {
  id: string;
  type: 'mc' | 'tf' | 'multi';
  difficulty: 'easy' | 'medium' | 'hard';
  bloom: Bloom;
  competency: string;
  text: string;
  options: QuizOption[];
  explanation: string;
  /** The exact heading of the reading (or the glossary term) where the idea is explained: the "read again" pointer. */
  materialRef?: string;
  /** The week that heading is in (a final quiz covers every week). */
  materialWeek?: number;
  /** The independent AI reviewer's findings (it re-solves the question without the key). */
  review?: { answer?: string[]; agrees: boolean; notes: string[]; at: string; guessable?: boolean };
  /** Changed by the lecturer: kept when other questions are improved. */
  edited?: boolean;
}
/** How a quiz is written: number of questions, difficulty mix and question types (shares in %), the lecturer's notes. */
export interface QuizSettings { count: number; easy: number; medium: number; hard: number; mc: number; tf: number; multi: number }
export const QUIZ_DEFAULTS: QuizSettings = { count: 10, easy: 40, medium: 40, hard: 20, mc: 60, tf: 20, multi: 20 };
export interface QuizWeek {
  state: BuildState; questions: Question[]; checks?: Check[]; approvedAt?: string; error?: string; settings?: QuizSettings;
  /** Counts each time the quiz is written: with the course and week it seeds the answer-key sequence (brief 04). */
  keyVersion?: number;
}

export type FinalKind = 'capstone_project' | 'spoken_interview' | 'case_study' | 'enrichment_assessment';

/** One idea that earns marks in an answer: its meaning in a plain sentence and the many ways students may say it (brief 05). */
export interface GradingConcept { id: string; meaning: string; accepted: string[]; points: number; required: boolean; week?: number /* the week that taught it (lecturer guide only) */ }
/** A number a student may give, with the equivalent ways to write it ("4 sampai 6", "Rp12,5 juta", "12.500.000"). */
export interface GradingNumber { label: string; value: number; tolerance: number; unit?: string; acceptedForms: string[] }
/** How one sub-question (one labelled answer field) is marked: by meaning, not by words. Stored as data; the guides are rendered from it. */
export interface GradingPart {
  ref: string;                  // "1a", "1b", "2a": the label of the answer field
  question?: string;            // the sub-question as the student reads it (copied from the brief)
  points: number;
  minutes: number;              // how long a student needs (reading the case included)
  concepts: GradingConcept[];
  numbers?: GradingNumber[];
  partialCredit: string;        // how to give part marks, in plain words
  notCredit: string[];          // what earns nothing: key words listed without reasoning, copying the case text
  examples: { answer: string; score: number; why: string }[];   // a full, a partial and a weak sample answer
  feedback: { conceptId: string; ifMissing: string }[];         // the sentence the student sees when an idea is missing
}
/** One test answer of "Test the marking": what kind it is, what the spec scored it, and whether that fits. */
export interface MarkingRow {
  ref: string; kind: 'paraphrase' | 'synonyms' | 'order' | 'partial' | 'stuffed' | 'offtopic';
  answer: string; score: number; max: number; reason: string; ok: boolean;
}
export interface MarkingTest { at: string; hash: string; rows: MarkingRow[]; ok: boolean; error?: string }

export interface FinalBranch {
  kind: FinalKind;
  label: string;
  selected: boolean;
  points: number;
  state: BuildState;
  markdown?: string;
  rubric?: { criterion: string; weight: number; levels: string[] }[];
  competencies?: string[];    // competency (domain) ids this part assesses
  outcomes?: string[];        // what students show in this part (course language)
  format?: string;            // what it looks like, chosen by the lecturer (see FINAL_FORMATS)
  notes?: string;             // the lecturer's notes for the AI when it creates this part
  /** Lecturer only: model answers and marking notes, or the examiner's question bank (never in the student package). */
  guide?: string;
  /** Lecturer only: what an excellent answer adds, common mistakes, marking notes. The guide is rendered from `grading` plus these notes. */
  guideNotes?: string;
  /** How each sub-question is marked (written parts: case study, capstone, written enrichment task). */
  grading?: GradingPart[];
  /** The last "Test the marking" run: six test answers per sub-question, graded with the spec. */
  markingTest?: MarkingTest;
  /** Minutes the students have for the whole part (the instructions say the same). */
  timeAllowed?: number;
  /** The lecturer chose a hand-in as files (a pitch deck, a spreadsheet): one file per milestone. Default: answers on the web. */
  fileHandIn?: boolean;
  /** Auto-marked questions, when the part is an online quiz (same editor and checks as the weekly quizzes). */
  questions?: Question[];
  quizSettings?: QuizSettings;
  keyVersion?: number;        // see QuizWeek.keyVersion
  checks?: Check[];
  edited?: boolean;           // changed by the lecturer since the AI created it
  error?: string;
}

/** What each final-assessment part can look like (the lecturer picks one, or writes their own). */
export const FINAL_FORMATS: Record<FinalKind, { label: string; what: string; formats: string[] }> = {
  capstone_project: { label: 'Capstone project', what: 'Students bring the course together in one piece of work.', formats: ['Business plan report', 'Pitch deck with a financial model', 'Prototype with a short report', 'Portfolio of the weekly work'] },
  spoken_interview: { label: 'Spoken interview', what: 'A short one-to-one conversation that checks understanding.', formats: ['Oral defence of the capstone', 'Case questions, one-to-one', 'Recorded video answers'] },
  case_study: { label: 'Case study', what: 'Students analyse a realistic case with what they learned.', formats: ['Written case analysis', 'Spreadsheet analysis with a short memo', 'Group case presentation'] },
  enrichment_assessment: { label: 'Enrichment assessment', what: 'An extra task that stretches strong students and supports others.', formats: ['Reflective essay', 'Peer review of another team', 'Short research summary', 'Auto-marked online quiz'] },
};

export interface Decision { id: string; gate: 'sources' | 'outline' | 'sample_week' | 'review'; at: string; note: string; version?: number }

export interface JobDoc {
  id: string;
  kind: string;
  label: string;
  state: 'running' | 'done' | 'failed';
  progress: number;
  steps: { label: string; state: 'pending' | 'running' | 'done' | 'failed' }[];
  startedAt: string;
  finishedAt?: string;
  error?: string;
  /** Expected duration in seconds, learned from earlier runs of the same kind of work. */
  estimateSec?: number;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  scope: string;
  scopeLabel: string;
  at: string;
  suggestion?: {
    field: string;
    before: string;
    after: string;
    why: string;
    status: 'proposed' | 'applied' | 'dismissed';
    patch: { kind: 'item'; key: string; field: 'title' | 'description' | 'outcome'; index?: number } | { kind: 'slide'; video: string; n: number; field: 'narration' | 'title' | 'bullets' | 'design' } | { kind: 'video'; video: string; field: 'theme' }
      | { kind: 'week'; week: number; field: 'rewrite' | 'plan' }
      | { kind: 'course' }
      | { kind: 'item_rewrite'; key: string }
      | { kind: 'design'; target: 'competency' | 'sub' | 'clo' | 'cpmk' | 'rule' | 'summary'; id: string; field: string }
      | { kind: 'structure'; what: 'competencies' | 'parts'; id?: string };
  };
}

export interface CourseProfile {
  videosPerWeek: number;
  minMinutes: number;
  maxMinutes: number;
  voiceLanguage: 'en-US' | 'id-ID';
  subtitleLanguage: 'id-ID' | 'en-US';
  presenter: boolean;         // the presenter appears in the videos (on by default, decision D2); each video can still choose "No presenter"
  weeklyQuizPct: number;      // 0 to 100; 0 = the weekly quizzes are practice and not graded (see weeklyQuizShare)
  finalPct: number;           // 100 - weeklyQuizPct
  voiceId: string;
  videoWeeks?: number[];      // weeks whose videos are made in this round; empty or missing = all weeks
  /** Most student words in one week across the written items (brief 07; default 2,800). */
  maxWeekWords?: number;
}

export interface CourseDoc {
  id: string;
  title: string;
  code: string;
  sks: number;
  weeksCount: number;
  language: 'id-ID' | 'en-US';
  audience: string;
  createdAt: string;
  updatedAt: string;
  profile: CourseProfile;
  roots: string[];
  /** The course's own folder of uploaded files (one of the roots); shown as "Uploaded files", never as a server path. */
  uploadRoot?: string;
  /** Set when the course came here as a full copy from another computer (server/copy.ts): when the copy was made and added. */
  copiedFrom?: { madeAt: string; at: string };
  /** The lecturer's category for a file, kept when the files are read again: keyed by the path inside the uploads, or by the
   * full path for a folder on this computer (with "/"; see `hintKey` in server/admission.ts). */
  roleHints?: Record<string, FileCategory>;
  /** The lecturer's own notes for the AI, per step (optional): "outline", "design", "content", "final". */
  aiNotes?: Record<string, string>;
  /** The quiz settings used for every week unless a week has its own. */
  quizDefaults?: QuizSettings;
  sources: SourceDoc[];
  gaps: GapDoc[];
  /** Web searches for real cases, by key ("video:V1A", "week:2"); results wait for the lecturer to tick them. */
  webFinds?: Record<string, WebFind>;
  design?: Design;
  outline?: Outline;
  content: Record<string, ContentWeek>;
  videos: VideoDoc[];
  quizzes: Record<string, QuizWeek>;
  final: { branches: FinalBranch[] };
  decisions: Decision[];
  jobs: JobDoc[];
  assistant: AssistantMessage[];
  usage: { llmCalls: number; llmCostUsd: number; images: number; speechClips: number; lipSyncClips?: number };
  exports?: { at: string; packages: { id: string; label: string; files: number; url: string }[] };
  videoStyle?: VideoStyle;
  assets?: AssetDoc[];        // the lecturer's own uploads (built-in logos come from the library)
  frameworks?: FrameworkDoc[];
  facts?: FactDoc[];
  /** The course term list: one term per concept, filled from approved glossaries and edited by the lecturer. */
  terms?: CourseTerm[];
  /** Brief 03: how the voice should say a name ("Yogyakarta" → "Jog-ja-kar-ta"). Used in the spoken text only. */
  pronunciation?: Record<string, string>;
  /** Brief 08: the lecturer's "Looked at" ticks on QC rows (key → who and when). */
  qcAck?: Record<string, { at: string; by: string }>;
  /** The course start page "Mulai di sini" (brief 07): written after the outline is approved. */
  courseOverview?: CourseOverview;
}

/** The course start page: what the module is for, the week map, how each kind of item works, the final, the time. */
export interface CourseOverview {
  markdown: string;
  words: number;
  generatedAt: string;
  state: BuildState;
  approvedAt?: string;
  error?: string;
  checks?: Check[];
  /** the outline version it was built from (a later outline makes it out of date) */
  outlineVersion?: number;
}

export interface CourseSummary {
  id: string; title: string; code: string; sks: number; weeksCount: number; language: string; updatedAt: string;
  stepsDone: number; nextStep: string;
}
