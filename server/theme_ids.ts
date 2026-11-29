/** Allowed theme ids (validated on the server when a lecturer changes the look). */
import { PALETTES, SYSTEMS } from '../shared/themes.ts';
export const PALETTE_IDS: string[] = PALETTES.map((p) => p.id);
export const DESIGN_SYSTEMS_IDS: string[] = SYSTEMS.map((s) => s.id);
