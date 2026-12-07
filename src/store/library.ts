/** The studio library (presenters, voices, built-in pictures), shared by all courses. */
import { create } from 'zustand';
import type { AssetDoc, PresenterId } from '../../shared/course.ts';
import { api } from './app';
import type { LipSyncEngine } from '../../shared/video.ts';

export interface LibPose { id: string; label: string; state: 'ready' | 'working' | 'failed' | 'missing'; still?: string; clip?: string }
export interface LibPresenter { id: PresenterId; name: string; title: string; voiceId: string; poses: LibPose[]; available?: boolean }
export interface LibVoice { kind: 'preset' | 'generic' | 'custom'; id: string; label: string; tone?: string; presenter?: PresenterId; previewUrl?: string }
export interface Library {
  presenters: LibPresenter[];
  voices: { presets: LibVoice[]; generic: LibVoice[]; custom: LibVoice[] };
  assets: AssetDoc[];
  outroUrl?: string;
  /** The lip-sync the server offers (LIPSYNC_ENGINE); test = stand-in clips made on this computer, lips do not move. */
  lipSync?: { engine: LipSyncEngine; test: boolean };
}

interface LibState { lib: Library | null; error?: string; load: () => Promise<Library | null>; set: (l: Library) => void }

export const useLibrary = create<LibState>()((set, get) => ({
  lib: null,
  load: async () => {
    try { const l = await api<Library>('GET', '/library'); set({ lib: l, error: undefined }); return l; }
    catch (e) { set({ error: (e as Error).message }); return get().lib; }
  },
  set: (l) => set({ lib: l }),
}));
