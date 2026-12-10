import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildDemoSeed } from '@/core/demoSeed';
import type { FaceSignature } from '@/core/faceSignature';
import { PARAMS } from '@/core/params';
import { createTrialPlan, STANDARD_TIMELINE } from '@/core/pvtSchedule';
import { draftToSchedule } from '@/core/scheduleDraft';
import { generateScriptedRun, type ScriptProfile } from '@/core/scriptedRun';
import { finalizeSession } from '@/runner/finalize';
import { useApp } from '@/state/appStore';
import { setDemoData } from '@/state/demoData';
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
const NOW = TODAY * 24 + 16.5;

const FRESH_SCRIPT: ScriptProfile = {
  seed: 101,
  rtMeanMs: 272,
  rtSdMs: 28,
  lapses: 0,
  falseStarts: 0,
  commissionRate: 0,
  ocular: {
    fps: 30,
    validRate: 0.97,
    earOpen: 0.3,
    blinkEveryMs: 3800,
    blinkMs: 150,
    microsleepsAtMs: [],
    microsleepMs: 0,
    headNodsAtMs: [],
    gazeLatencyMs: 210,
    gazeGain: 0.3,
    tracksTargets: true,
  },
};

function resetAllStores() {
  memStore.clear();
  clearSessions();
  resetBaseline();
  resetIdentityProfile();
  useApp.getState().resetAll();
}

describe('mmkv helpers, baselineStore, sessionStore, finalizeSession, and demoData', () => {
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
    const template = buildDemoSeed(NOW, 1_700_000_000_000).sessions[0]!;
    saveSession(template);

    for (let i = 0; i < MAX_SESSIONS + 5; i++) {
      const detail: SessionDetail = { ...template, id: `extra-${i}`, createdAt: i };
      saveSession(detail);
    }

    expect(useSessions.getState().index).toHaveLength(MAX_SESSIONS);
    expect(loadSession(template.id)).toBeNull();
    expect(loadSession('extra-0')).toBeNull();
    expect(loadSession(`extra-${MAX_SESSIONS + 4}`)).not.toBeNull();

    clearSessions();
    expect(useSessions.getState().index).toHaveLength(0);
    expect(loadSession(`extra-${MAX_SESSIONS + 4}`)).toBeNull();
  });

  it('reloads three saved checks from storage, newest first', () => {
    const template = buildDemoSeed(NOW, 1_700_000_000_000).sessions[0]!;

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

  it('records baseline only for eligible sessions, and caps duty without camera', () => {
    const seed = buildDemoSeed(NOW, 1_700_000_000_000);
    const schedule = draftToSchedule(seed.drafts.athlete, NOW);
    const plan = createTrialPlan(FRESH_SCRIPT.seed);
    const { run, samples } = generateScriptedRun(plan, FRESH_SCRIPT);

    finalizeSession({
      ctx: { mode: 'athlete', now: NOW, schedule },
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
      deep: false,
    });
    expect(getBaseline('A').sessions).toBe(1);

    finalizeSession({
      ctx: { mode: 'athlete', now: NOW, schedule },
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
      deep: false,
    });
    expect(getBaseline('A').sessions).toBe(1);

    const slowTrials = run.trials.map((tr) =>
      tr.kind === 'pvt' ? { ...tr, responseMs: tr.onsetMs + 430 } : tr,
    );
    finalizeSession({
      ctx: { mode: 'athlete', now: NOW, schedule },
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
      deep: false,
    });
    expect(getBaseline('A').sessions).toBe(1);

    const dutyId = finalizeSession({
      ctx: { mode: 'duty', now: NOW, schedule },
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
      deep: false,
    });
    const dutySaved = loadSession(dutyId)!;
    expect(dutySaved.cameraTrusted).toBe(false);
    expect(dutySaved.band).toBe('AMBER');
    expect(dutySaved.fusion.dutyCapped).toBe(true);
    expect(dutySaved.fusion.dutyCapReason).toBe('camera');
  });

  it('auto-enrolls identity on first live camera run and forces RED on duty mismatch', () => {
    const schedule = draftToSchedule(buildDemoSeed(NOW, 1_700_000_000_000).drafts.athlete, NOW);
    const plan = createTrialPlan(FRESH_SCRIPT.seed);
    const { run, samples } = generateScriptedRun(plan, FRESH_SCRIPT);
    const ownerSig: FaceSignature = [0.28, 1.45, 1.25, 0.6, 0.4];
    const otherSig: FaceSignature = [0.46, 1.9, 1.65, 0.42, 0.58];
    const repeatSig = (s: FaceSignature) => Array.from({ length: 12 }, () => s);

    const enrolledId = finalizeSession({
      ctx: { mode: 'duty', now: NOW, schedule },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: { model: deviceKey, tier: 'A', delegate: 'gpu', refreshHz: 60, effectiveFps: 30, downgraded: false },
      deep: false,
      faceSigs: repeatSig(ownerSig),
    });
    expect(loadSession(enrolledId)?.fusion.identityStatus).toBe('enrolled');
    expect(getIdentityProfile()?.vector).toEqual(ownerSig);

    const matchedId = finalizeSession({
      ctx: { mode: 'duty', now: NOW, schedule },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: { model: deviceKey, tier: 'A', delegate: 'gpu', refreshHz: 60, effectiveFps: 30, downgraded: false },
      deep: false,
      faceSigs: repeatSig(ownerSig),
    });
    expect(loadSession(matchedId)?.fusion.identityStatus).toBe('matched');
    expect(loadSession(matchedId)?.band).toBe('GREEN');

    const mismatchId = finalizeSession({
      ctx: { mode: 'duty', now: NOW, schedule },
      timeline: STANDARD_TIMELINE,
      run,
      samples,
      expectedFps: 30,
      baseline: getBaseline('A'),
      device: { model: deviceKey, tier: 'A', delegate: 'gpu', refreshHz: 60, effectiveFps: 30, downgraded: false },
      deep: false,
      faceSigs: repeatSig(otherSig),
    });
    const mismatched = loadSession(mismatchId)!;
    expect(mismatched.fusion.identityStatus).toBe('mismatch');
    expect(mismatched.band).toBe('RED');
    expect(mismatched.fusion.overrides).toContain('identity');
    expect(getBaseline('A').sessions).toBe(2);
  });

  it('populates Athlete & Duty demo data when toggled ON and restores user data when toggled OFF', () => {
    const store = useApp.getState();
    store.completeOnboarding('duty', false);
    const realSleep = { day: -1, bed: 23, wake: 7 };
    store.setDraft('athlete', {
      sleeps: [realSleep],
      trainings: [],
      duties: [],
      plannedBedtime: 23,
    });
    const realSession = { ...buildDemoSeed(NOW, 1_700_000_000_000).sessions[0]!, id: 'user-real-1', score: 77 };
    saveSession(realSession);

    setDemoData(true, NOW, 1_700_000_000_000);
    expect(useApp.getState().demoData).toBe(true);
    expect(useApp.getState().drafts.athlete.sleeps.length).toBeGreaterThanOrEqual(3);
    expect(useApp.getState().drafts.duty.duties.length).toBeGreaterThanOrEqual(3);
    expect(useSessions.getState().index).toHaveLength(12);
    expect(loadSession('user-real-1')).toBeNull();

    setDemoData(false);
    expect(useApp.getState().demoData).toBe(false);
    expect(useApp.getState().drafts.athlete.sleeps).toEqual([realSleep]);
    expect(useApp.getState().drafts.duty.duties).toEqual([]);
    expect(useSessions.getState().index.map((s) => s.id)).toEqual(['user-real-1']);
    expect(loadSession('user-real-1')?.score).toBe(77);
  });
});
