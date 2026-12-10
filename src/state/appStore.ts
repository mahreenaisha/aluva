import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PresetId } from '@/core/demoPresets';
import { defaultDraft, type ScheduleDraft } from '@/core/scheduleDraft';
import type { Mode } from '@/core/types';
import { zustandStorage } from '@/storage/mmkv';
import type { Tier } from '@/vision/deviceTier';

export interface Benchmark {
  tier: Tier;
  p90Ms: number | null;
  delegate: 'gpu' | 'cpu' | null;
  at: number;
}

export interface AppState {
  onboarded: boolean;
  mode: Mode;
  demoMode: boolean;
  showHud: boolean;
  useCamera: boolean;
  benchmark: Benchmark | null;
  drafts: Record<Mode, ScheduleDraft>;
  activePresetId: PresetId | null;

  setMode: (mode: Mode) => void;
  completeOnboarding: (mode: Mode, useCamera: boolean) => void;
  setDemoMode: (on: boolean) => void;
  setShowHud: (on: boolean) => void;
  setUseCamera: (on: boolean) => void;
  setBenchmark: (b: Benchmark | null) => void;
  setDraft: (mode: Mode, draft: ScheduleDraft) => void;
  activatePreset: (id: PresetId | null, mode?: Mode) => void;
  resetAll: () => void;
}

const initial = {
  onboarded: false,
  mode: 'athlete' as Mode,
  demoMode: false,
  showHud: true,
  useCamera: true,
  benchmark: null,
  drafts: { athlete: defaultDraft('athlete'), duty: defaultDraft('duty') },
  activePresetId: null,
};

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      ...initial,
      setMode: (mode) => set({ mode, activePresetId: null }),
      completeOnboarding: (mode, useCamera) => set({ onboarded: true, mode, useCamera }),
      setDemoMode: (demoMode) => set(demoMode ? { demoMode } : { demoMode, activePresetId: null }),
      setShowHud: (showHud) => set({ showHud }),
      setUseCamera: (useCamera) => set({ useCamera }),
      setBenchmark: (benchmark) => set({ benchmark }),
      setDraft: (mode, draft) => set((s) => ({ drafts: { ...s.drafts, [mode]: draft } })),
      activatePreset: (activePresetId, mode) =>
        set(mode ? { activePresetId, mode } : { activePresetId }),
      resetAll: () => set({ ...initial }),
    }),
    {
      name: 'app',
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: ({
        onboarded,
        mode,
        demoMode,
        showHud,
        useCamera,
        benchmark,
        drafts,
        activePresetId,
      }) => ({ onboarded, mode, demoMode, showHud, useCamera, benchmark, drafts, activePresetId }),
    },
  ),
);
