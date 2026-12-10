import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { toLocalHours } from '@/core/clock';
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
  demoData: boolean;
  showHud: boolean;
  useCamera: boolean;
  deepCheck: boolean;
  benchmark: Benchmark | null;
  drafts: Record<Mode, ScheduleDraft>;

  setMode: (mode: Mode) => void;
  completeOnboarding: (mode: Mode, useCamera: boolean) => void;
  setDemoDataState: (on: boolean) => void;
  setShowHud: (on: boolean) => void;
  setUseCamera: (on: boolean) => void;
  setDeepCheck: (on: boolean) => void;
  setBenchmark: (b: Benchmark | null) => void;
  setDraft: (mode: Mode, draft: ScheduleDraft) => void;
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
  demoData: false,
  showHud: true,
  useCamera: true,
  deepCheck: false,
  benchmark: null,
  drafts: freshDrafts(),
};

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      ...initial,
      setMode: (mode) => set({ mode }),
      completeOnboarding: (mode, useCamera) => set({ onboarded: true, mode, useCamera }),
      setDemoDataState: (demoData) => set({ demoData }),
      setShowHud: (showHud) => set({ showHud }),
      setUseCamera: (useCamera) => set({ useCamera }),
      setDeepCheck: (deepCheck) => set({ deepCheck }),
      setBenchmark: (benchmark) => set({ benchmark }),
      setDraft: (mode, draft) => set((s) => ({ drafts: { ...s.drafts, [mode]: draft } })),
      resetAll: () => set({ ...initial, drafts: freshDrafts() }),
    }),
    {
      name: 'app',
      version: 4,
      migrate: (persisted, version) => {
        if (!persisted || typeof persisted !== 'object') return persisted;
        const p = persisted as Partial<AppState> & { demoMode?: boolean; activePresetId?: unknown };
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
        const demoData = version < 4 ? false : Boolean(p.demoData);
        return { ...p, demoData, drafts: { athlete, duty } };
      },
      storage: createJSONStorage(() => zustandStorage),
      partialize: ({
        onboarded,
        mode,
        demoData,
        showHud,
        useCamera,
        deepCheck,
        benchmark,
        drafts,
      }) => ({
        onboarded,
        mode,
        demoData,
        showHud,
        useCamera,
        deepCheck,
        benchmark,
        drafts,
      }),
    },
  ),
);
