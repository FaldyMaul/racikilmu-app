/** Plain-language names used across the video studio (one place, so wording stays consistent). */
import type { SlideLayout } from '../../../../shared/course.ts';
import { LAYOUT_GROUPS } from '../../../../shared/themes.ts';

export const LAYOUT_NAME = Object.fromEntries(LAYOUT_GROUPS.flatMap((g) => g.items.map((i) => [i.id, i.label]))) as Record<SlideLayout, string>;
/** Names of the parts of a worked example. */
export const BEAT_NAME = Object.fromEntries(LAYOUT_GROUPS.filter((g) => g.id === 'case').flatMap((g) => g.items.map((i) => [i.id, i.label]))) as Partial<Record<SlideLayout, string>>;
