import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildPresets } from '@/core/demoPresets';
import type { FaceSignature } from '@/core/faceSignature';
import { PARAMS } from '@/core/params';
import { createTrialPlan, STANDARD_TIMELINE } from '@/core/pvtSchedule';
import { generateScriptedRun } from '@/core/scriptedRun';
import { finalizeSession } from '@/runner/finalize';
import { useApp } from '@/state/appStore';
import {
  deviceKey,
  getBaseline,
  recordBaselineSession,
  resetBaseline,
} from '@/storage/baselineStore';
import { getIdentityProfile, resetIdentityProfile } from '@/storage/identityStore';
import { readJson, writeJson, zustandStorage } from '@/storage/mmkv';
import {
  MAX_SESSIONS,
  clearSessions,
  loadSession,
  reloadSessions,
  saveSession,
  useSessions,
  type SessionDetail,
} from '@/storage/sessionStore';

const { memStore } = vi.hoisted(() => ({
  memStore: new Map<string, string>(),
}));

vi.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (k: string) => memStore.get(k),
    set: (k: string, v: string) => {
      memStore.set(k, v);
    },
    remove: (k: string) => {
      memStore.delete(k);
    },
  }),
}));

vi.mock('expo-device', () => ({
  manufacturer: 'Google',
  modelName: 'Pixel 8',
}));

const TODAY = 20_400;

function resetAllStores() {
  memStore.clear();
  clearSessions();
  resetBaseline();
  resetIdentityProfile();
  useApp.getState().resetAll();
}

describe('mmkv helpers, baselineStore, sessionStore, finalizeSession, and appStore', () => {
  beforeEach(() => {
    resetAllStores();
  });

  it('handles JSON read/write fallbacks and zustandStorage adapter', () => {
    expect(readJson('missing', { ok: true })).toEqual({ ok: true });
    memStore.set('corrupt', '{not-json');
    expect(readJson('corrupt', 42)).toBe(42);

    writeJson('valid', { a: 1 });
    expect(readJson('valid', null)).toEqual({ a: 1 });

    zustandStorage.setItem('z', 'hello');
    expect(zustandStorage.getItem('z')).toBe('hello');
    zustandStorage.removeItem('z');
    expect(zustandStorage.getItem('z')).toBeNull();
  });

  it('tracks device baseline within the 7-day window and resets cleanly', () => {
    expect(deviceKey).toBe('Google Pixel 8');
    const initial = getBaseline('A', 1_000_000_000_000);
    expect(initial.sessions).toBe(0);

    const now = 1_700_000_000_000;
    const stale = now - (PARAMS.pvt.baselineWindowDays + 1) * 86_400_000;
    recordBaselineSession(380, stale);
    recordBaselineSession(240, now - 1000);
    recordBaselineSession(250, now - 500);
    recordBaselineSession(260, now);

    const updated = getBaseline('A', now);
    expect(updated.sessions).toBe(3);
    // Faster half of 240, 250, 260 — the 260 ms check does not pull the reference up.
    expect(updated.baseMs).toBeCloseTo(245, 5);

    resetBaseline();
    expect(getBaseline('A', now).sessions).toBe(0);
  });

  it('evicts sessions past MAX_SESSIONS and clears all persisted details', () => {
    const preset = buildPresets(TODAY)[0]!;
    const plan = createTrialPlan(preset.script.seed);
    const { run, samples } = generateScriptedRun(plan, preset.script);

    const baseId = finalizeSession({
      ctx: { mode: preset.mode, now: preset.now, schedule: preset.schedule, preset },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: {
        model: deviceKey,
        tier: 'A',
        delegate: 'gpu',
        refreshHz: 120,
        effectiveFps: 30,
        downgraded: false,
      },
      source: 'scripted',
      deep: false,
    });

    const template = loadSession(baseId)!;
    expect(template).not.toBeNull();

    for (let i = 0; i < MAX_SESSIONS + 5; i++) {
      const detail: SessionDetail = { ...template, id: `extra-${i}`, createdAt: i };
      saveSession(detail);
    }

    expect(useSessions.getState().index).toHaveLength(MAX_SESSIONS);
    expect(loadSession(baseId)).toBeNull();
    expect(loadSession('extra-0')).toBeNull();
    expect(loadSession(`extra-${MAX_SESSIONS + 4}`)).not.toBeNull();

    clearSessions();
    expect(useSessions.getState().index).toHaveLength(0);
    expect(loadSession(`extra-${MAX_SESSIONS + 4}`)).toBeNull();
  });

  it('reloads three saved checks from storage, newest first', () => {
    const preset = buildPresets(TODAY)[0]!;
    const plan = createTrialPlan(preset.script.seed);
    const { run, samples } = generateScriptedRun(plan, preset.script);
    const baseId = finalizeSession({
      ctx: { mode: preset.mode, now: preset.now, schedule: preset.schedule, preset },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: {
        model: deviceKey,
        tier: 'A',
        delegate: 'gpu',
        refreshHz: 120,
        effectiveFps: 30,
        downgraded: false,
      },
      source: 'scripted',
      deep: true,
    });
    const template = loadSession(baseId)!;
    clearSessions();

    saveSession({ ...template, id: 'check-1', createdAt: 1000, score: 11 });
    saveSession({ ...template, id: 'check-2', createdAt: 2000, score: 22 });
    saveSession({ ...template, id: 'check-3', createdAt: 3000, score: 33 });
    useSessions.setState({ index: [] });
    reloadSessions();

    expect(useSessions.getState().index.map((s) => s.id)).toEqual(['check-3', 'check-2', 'check-1']);
    expect(useSessions.getState().index.map((s) => s.score)).toEqual([33, 22, 11]);
    expect(loadSession('check-1')?.score).toBe(11);
    expect(loadSession('check-2')?.score).toBe(22);
    expect(loadSession('check-3')?.score).toBe(33);
  });

  it('records baseline only for live sessions with enough valid trials, and caps duty without camera', () => {
    const rested = buildPresets(TODAY)[0]!;
    const plan = createTrialPlan(rested.script.seed);
    const { run, samples } = generateScriptedRun(plan, rested.script);

    // Scripted run saves session without updating personal baseline.
    const scriptedId = finalizeSession({
      ctx: { mode: rested.mode, now: rested.now, schedule: rested.schedule, preset: rested },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: {
        model: deviceKey,
        tier: 'A',
        delegate: 'gpu',
        refreshHz: 60,
        effectiveFps: 30,
        downgraded: false,
      },
      source: 'scripted',
      deep: false,
    });
    expect(loadSession(scriptedId)?.source).toBe('scripted');
    expect(getBaseline('A').sessions).toBe(0);

    // Live run with enough valid trials updates baseline.
    finalizeSession({
      ctx: { mode: rested.mode, now: rested.now, schedule: rested.schedule, preset: null },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: {
        model: deviceKey,
        tier: 'A',
        delegate: 'gpu',
        refreshHz: 60,
        effectiveFps: 30,
        downgraded: false,
      },
      source: 'live',
      deep: false,
    });
    expect(getBaseline('A').sessions).toBe(1);

    // Live run with too few valid trials does not update baseline.
    finalizeSession({
      ctx: { mode: rested.mode, now: rested.now, schedule: rested.schedule, preset: null },
      timeline: STANDARD_TIMELINE,
      run: { ...run, trials: run.trials.slice(0, PARAMS.pvt.minValidTrials - 1) },
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: {
        model: deviceKey,
        tier: 'A',
        delegate: 'gpu',
        refreshHz: 60,
        effectiveFps: 30,
        downgraded: false,
      },
      source: 'live',
      deep: false,
    });
    expect(getBaseline('A').sessions).toBe(1);

    // Live run with deliberately sandbagged slow RTs does not update baseline.
    const slowTrials = run.trials.map((tr) =>
      tr.kind === 'pvt' ? { ...tr, responseMs: tr.onsetMs + 430 } : tr,
    );
    finalizeSession({
      ctx: { mode: rested.mode, now: rested.now, schedule: rested.schedule, preset: null },
      timeline: STANDARD_TIMELINE,
      run: { ...run, trials: slowTrials },
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: {
        model: deviceKey,
        tier: 'A',
        delegate: 'gpu',
        refreshHz: 60,
        effectiveFps: 30,
        downgraded: false,
      },
      source: 'live',
      deep: false,
    });
    expect(getBaseline('A').sessions).toBe(1);

    // Duty mode without camera caps verdict to caution/amber (never green).
    const dutyId = finalizeSession({
      ctx: { mode: 'duty', now: rested.now, schedule: rested.schedule, preset: null },
      timeline: STANDARD_TIMELINE,
      run,
      samples: null,
      expectedFps: 0,
      baseline: getBaseline('D'),
      device: {
        model: deviceKey,
        tier: 'D',
        delegate: null,
        refreshHz: 60,
        effectiveFps: 0,
        downgraded: false,
      },
      source: 'live',
      deep: false,
    });
    const dutySaved = loadSession(dutyId)!;
    expect(dutySaved.cameraTrusted).toBe(false);
    expect(dutySaved.band).toBe('AMBER');
    expect(dutySaved.fusion.dutyCapped).toBe(true);
    expect(dutySaved.fusion.dutyCapReason).toBe('camera');
  });

  it('auto-enrolls identity on first live camera run and forces RED on duty mismatch', () => {
    const rested = buildPresets(TODAY)[0]!;
    const plan = createTrialPlan(rested.script.seed);
    const { run, samples } = generateScriptedRun(plan, rested.script);
    const ownerSig: FaceSignature = [0.28, 1.45, 1.25, 0.6, 0.4];
    const otherSig: FaceSignature = [0.46, 1.9, 1.65, 0.42, 0.58];
    const repeatSig = (s: FaceSignature) => Array.from({ length: 12 }, () => s);

    const enrolledId = finalizeSession({
      ctx: { mode: 'duty', now: rested.now, schedule: rested.schedule, preset: null },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: { model: deviceKey, tier: 'A', delegate: 'gpu', refreshHz: 60, effectiveFps: 30, downgraded: false },
      source: 'live',
      deep: false,
      faceSigs: repeatSig(ownerSig),
    });
    expect(loadSession(enrolledId)?.fusion.identityStatus).toBe('enrolled');
    expect(getIdentityProfile()?.vector).toEqual(ownerSig);

    const matchedId = finalizeSession({
      ctx: { mode: 'duty', now: rested.now, schedule: rested.schedule, preset: null },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: { model: deviceKey, tier: 'A', delegate: 'gpu', refreshHz: 60, effectiveFps: 30, downgraded: false },
      source: 'live',
      deep: false,
      faceSigs: repeatSig(ownerSig),
    });
    expect(loadSession(matchedId)?.fusion.identityStatus).toBe('matched');
    expect(loadSession(matchedId)?.band).toBe('GREEN');

    const mismatchId = finalizeSession({
      ctx: { mode: 'duty', now: rested.now, schedule: rested.schedule, preset: null },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: { model: deviceKey, tier: 'A', delegate: 'gpu', refreshHz: 60, effectiveFps: 30, downgraded: false },
      source: 'live',
      deep: false,
      faceSigs: repeatSig(otherSig),
    });
    const mismatched = loadSession(mismatchId)!;
    expect(mismatched.fusion.identityStatus).toBe('mismatch');
    expect(mismatched.band).toBe('RED');
    expect(mismatched.fusion.overrides).toContain('identity');
    // Baseline should stay at 2 sessions (mismatched face must not update owner's baseline).
    expect(getBaseline('A').sessions).toBe(2);
  });

  it('manages onboarding, presets, benchmark, and reset in appStore', () => {
    const store = useApp.getState();
    expect(store.onboarded).toBe(false);

    store.completeOnboarding('duty', false);
    expect(useApp.getState().onboarded).toBe(true);
    expect(useApp.getState().mode).toBe('duty');
    expect(useApp.getState().useCamera).toBe(false);

    store.setDemoMode(true);
    store.activatePreset('rested-athlete', 'athlete');
    expect(useApp.getState().activePresetId).toBe('rested-athlete');
    expect(useApp.getState().mode).toBe('athlete');

    store.setMode('duty');
    expect(useApp.getState().activePresetId).toBeNull();

    store.activatePreset('loco-pilot', 'duty');
    store.setDemoMode(false);
    expect(useApp.getState().activePresetId).toBeNull();

    store.setBenchmark({ tier: 'B', p90Ms: 34, delegate: 'cpu', at: 12345 });
    expect(useApp.getState().benchmark?.tier).toBe('B');

    expect(useApp.getState().deepCheck).toBe(false);
    store.setDeepCheck(true);
    expect(useApp.getState().deepCheck).toBe(true);

    store.resetAll();
    expect(useApp.getState().onboarded).toBe(false);
    expect(useApp.getState().benchmark).toBeNull();
    expect(useApp.getState().deepCheck).toBe(false);
    expect(useApp.getState().drafts.athlete).toEqual({
      sleeps: [],
      trainings: [],
      duties: [],
      plannedBedtime: null,
    });
    expect(useApp.getState().drafts.duty).toEqual({
      sleeps: [],
      trainings: [],
      duties: [],
      plannedBedtime: null,
    });
  });
});
