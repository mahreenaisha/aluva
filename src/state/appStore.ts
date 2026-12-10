import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { toLocalHours } from '@/core/clock';
import type { PresetId } from '@/core/demoPresets';
import {
  emptyDraft,
  isUntouchedDefaultDraft,
  materializeDraft,
  type ScheduleDraft,
} from '@/core/scheduleDraft';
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
  deepCheck: boolean;
  benchmark: Benchmark | null;
  drafts: Record<Mode, ScheduleDraft>;
  activePresetId: PresetId | null;

  setMode: (mode: Mode) => void;
  completeOnboarding: (mode: Mode, useCamera: boolean) => void;
  setDemoMode: (on: boolean) => void;
  setShowHud: (on: boolean) => void;
  setUseCamera: (on: boolean) => void;
  setDeepCheck: (on: boolean) => void;
  setBenchmark: (b: Benchmark | null) => void;
  setDraft: (mode: Mode, draft: ScheduleDraft) => void;
  activatePreset: (id: PresetId | null, mode?: Mode) => void;
  resetAll: () => void;
}

function freshDrafts(): Record<Mode, ScheduleDraft> {
  return {
    athlete: emptyDraft(),
    duty: emptyDraft(),
  };
}

const initial = {
  onboarded: false,
  mode: 'athlete' as Mode,
  demoMode: false,
  showHud: true,
  useCamera: true,
  deepCheck: false,
  benchmark: null,
  drafts: freshDrafts(),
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
      setDeepCheck: (deepCheck) => set({ deepCheck }),
      setBenchmark: (benchmark) => set({ benchmark }),
      setDraft: (mode, draft) => set((s) => ({ drafts: { ...s.drafts, [mode]: draft } })),
      activatePreset: (activePresetId, mode) =>
        set(mode ? { activePresetId, mode } : { activePresetId }),
      resetAll: () => set({ ...initial, drafts: freshDrafts() }),
    }),
    {
      name: 'app',
      version: 3,
      migrate: (persisted, version) => {
        if (!persisted || typeof persisted !== 'object') return persisted;
        const p = persisted as Partial<AppState>;
        if (!p.drafts) return persisted;

        let athlete = p.drafts.athlete ?? emptyDraft();
        let duty = p.drafts.duty ?? emptyDraft();

        if (version < 2) {
          const now = toLocalHours(new Date());
          const nowMs = Date.now();
          if (p.drafts.athlete) athlete = materializeDraft(p.drafts.athlete, now, nowMs, true);
          if (p.drafts.duty) duty = materializeDraft(p.drafts.duty, now, nowMs, true);
        }
        if (version < 3) {
          if (isUntouchedDefaultDraft(athlete)) athlete = emptyDraft();
          if (isUntouchedDefaultDraft(duty)) duty = emptyDraft();
        }
        return { ...p, drafts: { athlete, duty } };
      },
      storage: createJSONStorage(() => zustandStorage),
      partialize: ({
        onboarded,
        mode,
        demoMode,
        showHud,
        useCamera,
        deepCheck,
        benchmark,
        drafts,
        activePresetId,
      }) => ({
        onboarded,
        mode,
        demoMode,
        showHud,
        useCamera,
        deepCheck,
        benchmark,
        drafts,
        activePresetId,
      }),
    },
  ),
);
