/**
 * Design systems and colour palettes for the designed (HTML/CSS) slides.
 * Systems were taken from the lecturer's own HTML decks (ModelHub customer deck, capacity brief,
 * AI security reference) and the RacikIlmu house style. Palettes are full sets: ink, two blues
 * (or equivalents), one accent and soft fills, all with readable contrast on their background.
 */
import type { CaseLook, DesignSystem, Motion, PaletteId, SlideLayout, Theme } from './course.ts';

export interface Palette { id: PaletteId; label: string; ink: string; primary: string; secondary: string; accent: string; soft: string; warm: string; bg: string; good: string; bad: string }
export const PALETTES: Palette[] = [
  { id: 'navy_coral', label: 'Navy & coral', ink: '#122359', primary: '#112F8D', secondary: '#3D6298', accent: '#F68D55', soft: '#E9ECF4', warm: '#E8DED6', bg: '#F8F9FA', good: '#1F8A5B', bad: '#C2410C' },
  { id: 'navy_red', label: 'Navy & red', ink: '#0D2740', primary: '#143758', secondary: '#1D4A73', accent: '#CF2333', soft: '#E9EEF3', warm: '#FDECED', bg: '#F5F7FA', good: '#1F7A55', bad: '#CF2333' },
  { id: 'indigo_violet', label: 'Ink & violet', ink: '#171719', primary: '#3B2A8F', secondary: '#2563A8', accent: '#6D28D9', soft: '#F1EDFD', warm: '#FFF1F3', bg: '#F6F6F7', good: '#237A57', bad: '#C8102E' },
  { id: 'teal_amber', label: 'Teal & amber', ink: '#0F2E2E', primary: '#0F766E', secondary: '#2A6F6A', accent: '#D97706', soft: '#E6F2F1', warm: '#FDF3E3', bg: '#F7FAF9', good: '#0F766E', bad: '#B45309' },
  { id: 'forest_gold', label: 'Forest & gold', ink: '#16311F', primary: '#1F5E3A', secondary: '#3F7A55', accent: '#B7862A', soft: '#E9F2EC', warm: '#F8F1E0', bg: '#F8FAF7', good: '#1F5E3A', bad: '#A93226' },
  { id: 'charcoal_orange', label: 'Charcoal & orange', ink: '#1C1F24', primary: '#2F3640', secondary: '#4B5563', accent: '#EA580C', soft: '#EEF0F2', warm: '#FFF1E7', bg: '#F7F7F8', good: '#15803D', bad: '#DC2626' },
];
export const palette = (id?: PaletteId) => PALETTES.find((p) => p.id === id) ?? PALETTES[0];

export const SYSTEMS: { id: DesignSystem; label: string; what: string; dark: boolean }[] = [
  { id: 'atelier', label: 'Atelier', what: 'Light, rounded cards with a coloured top edge. Friendly and calm.', dark: false },
  { id: 'executive', label: 'Executive', what: 'A small coloured label above a bold headline, slim cards, page numbers. Like a board briefing.', dark: false },
  { id: 'midnight', label: 'Midnight', what: 'Dark grid background with glowing accents. Strong for numbers and worked examples.', dark: true },
  { id: 'editorial', label: 'Editorial', what: 'White page, thin rules, big numbers. Like a reference report.', dark: false },
];
export const MOTIONS: { id: Motion; label: string; what: string }[] = [
  { id: 'calm', label: 'Calm', what: 'Parts fade and slide in.' },
  { id: 'lively', label: 'Lively', what: 'Spring entrances, counting numbers, growing charts.' },
  { id: 'still', label: 'Still', what: 'Parts appear without movement.' },
];
export const DEFAULT_THEME: Theme = { system: 'atelier', palette: 'navy_coral', motion: 'lively' };

/**
 * Layout catalogue for pickers (grouped) and prompts. Labels are written for lecturers (no studio terms);
 * "use" tells the AI and the lecturer when each look fits.
 */
export const LAYOUT_GROUPS: { id: 'text' | 'data' | 'literature' | 'case'; group: string; items: { id: SlideLayout; label: string; use: string }[] }[] = [
  { id: 'text', group: 'Words', items: [
    { id: 'title', label: 'Title', use: 'first slide' },
    { id: 'bullets', label: 'Points', use: '1-3 short points' },
    { id: 'cards', label: 'Cards', use: '2-4 ideas of equal weight' },
    { id: 'compare', label: 'Side by side', use: 'two options compared' },
    { id: 'steps', label: 'Steps', use: 'a process of 3-4 steps' },
    { id: 'quote', label: 'Quote', use: 'one sentence to remember' },
    { id: 'summary', label: 'Takeaways', use: 'last slide' },
  ] },
  { id: 'data', group: 'Numbers and diagrams', items: [
    { id: 'stat', label: 'Big number', use: 'one key number' },
    { id: 'statgrid', label: 'Key numbers', use: '2-4 key numbers with labels' },
    { id: 'chart', label: 'Chart', use: 'bar, line or donut chart from 2-8 values' },
    { id: 'flow', label: 'Arrows', use: 'cause and effect or a sequence, 3-5 boxes joined by arrows' },
    { id: 'diagram', label: 'Connections', use: 'how 3-6 ideas feed into each other, joined by labelled arrows (not a simple line of steps)' },
    { id: 'hub', label: 'Central idea', use: 'one main idea with 3-6 parts around it' },
    { id: 'matrix', label: 'Four boxes', use: 'two questions that make four boxes (2 by 2)' },
    { id: 'timeline', label: 'Timeline', use: 'dates or stages in order' },
    { id: 'before_after', label: 'Before and after', use: 'a problem and the better situation' },
  ] },
  { id: 'literature', group: 'From books and your files', items: [
    { id: 'framework', label: 'Model from a book', use: 'a model or framework from the course list, redrawn exactly with its source' },
    { id: 'figure', label: 'Picture from your files', use: 'a picture from your folders that may be shown' },
  ] },
  { id: 'case', group: 'Worked example', items: [
    { id: 'evidence', label: 'Key result', use: 'the result of the case with 2-4 numbers' },
    { id: 'scene', label: 'Living scene', use: 'the case as a small 3D world where things move: people, money, goods, data' },
    { id: 'ledger', label: 'Numbers and sources', use: 'one number per line, each with the page it comes from' },
    { id: 'trap', label: 'Common mistake', use: 'a tempting wrong idea and what the numbers show' },
    { id: 'race', label: 'Comparison', use: 'options compared on one measure; the best one stands out' },
    { id: 'world3d', label: '3D chart', use: 'values over time shown as 3D blocks' },
    { id: 'formula', label: 'Calculation', use: 'a calculation step by step' },
    { id: 'table', label: 'Apply it', use: 'a table where students apply the case to their own decision' },
  ] },
];
export const CASE_LAYOUTS: SlideLayout[] = ['evidence', 'scene', 'trap', 'ledger', 'race', 'world3d', 'formula', 'table'];

/**
 * How a worked example is drawn (Module 10/11 motion guide, section 1: pick a style by what students must see).
 * All looks are drawn on this computer from the same numbers; none uses AI pictures.
 */
export const CASE_LOOKS: { id: CaseLook; label: string; what: string; best: string }[] = [
  { id: 'scene', label: 'Living 3D scene', what: 'The case as a small 3D world: shops, people, money and machines move while the lecturer explains, with the real source shown first.', best: 'Most cases. Shows what really happens, not only the numbers.' },
  { id: 'motion', label: 'Motion graphics', what: 'Flat 2D animation: cards spring in, numbers count up, arrows draw themselves.', best: 'Most topics. Calm and clear.' },
  { id: 'world3d', label: '3D world', what: 'An isometric 3D scene: values rise as 3D columns while the camera glides around them.', best: 'Growth, size and comparisons people should feel.' },
  { id: 'blocks', label: 'Block world', what: 'A playful world built from blocks: every value is a tower of blocks that stacks up, block by block.', best: 'Counting units: cups sold, customers, rupiah in steps. Popular with younger students.' },
  { id: 'whiteboard', label: 'Whiteboard', what: 'A hand-drawn whiteboard: a marker draws the boxes, arrows and the calculation while the lecturer talks.', best: 'Calculations and step-by-step reasoning.' },
];
export const caseLookOf = (id?: string) => CASE_LOOKS.find((x) => x.id === id) ?? CASE_LOOKS[0];
