import { describe, expect, it } from 'vitest';

import { evaluateSession } from '../evaluate';
import { createTrialPlan, DEEP_TIMELINE, STANDARD_TIMELINE } from '../pvtSchedule';
import { createRng } from '../rng';
import { generateScriptedRun, type ScriptProfile } from '../scriptedRun';
import type { Schedule } from '../types';

const TODAY = 20_450;
const night = (day: number, bed: number, wake: number) => ({
  start: day * 24 + bed,
  end: (bed > wake ? day + 1 : day) * 24 + wake,
});

const RESTED_SCHEDULE: Schedule = {
  sleeps: [night(TODAY - 3, 23, 7), night(TODAY - 2, 23, 7), night(TODAY - 1, 23, 7)],
  trainings: [{ at: (TODAY - 1) * 24 + 18, rpe: 4, durationMin: 45 }],
  duties: [],
  plannedBedtime: TODAY * 24 + 23,
};

const FATIGUED_SCHEDULE: Schedule = {
  sleeps: [
    night(TODAY - 3, 0.5, 6),
    night(TODAY - 2, 0.5, 6),
    night(TODAY - 1, 0.5, 6),
    night(TODAY, 0.5, 6),
  ],
  trainings: [
    { at: (TODAY - 2) * 24 + 19, rpe: 9, durationMin: 90 },
    { at: (TODAY - 1) * 24 + 19, rpe: 9, durationMin: 90 },
  ],
  duties: [],
  plannedBedtime: TODAY * 24 + 24.5,
};

function makeProfile(seed: number, over: Partial<ScriptProfile> = {}): ScriptProfile {
  return {
    seed,
    rtMeanMs: 280,
    rtSdMs: 40,
    lapses: 0,
    falseStarts: 0,
    commissionRate: 0,
    ocular: {
      fps: 30,
      validRate: 0.96,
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
    ...over,
  };
}

function stdDev(values: readonly number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

describe('Monte Carlo reliability across 60s and 3m runs', () => {
  it('keeps rested athletes free of false Reds across 200 noisy runs', () => {
    const rng = createRng(2026);
    let reds = 0;
    let greens = 0;
    const n = 200;

    for (let i = 0; i < n; i++) {
      const seed = 1000 + i;
      const plan = createTrialPlan(seed, STANDARD_TIMELINE);
      const profile = makeProfile(seed, {
        lapses: rng() < 0.15 ? 1 : 0,
        falseStarts: rng() < 0.1 ? 1 : 0,
        ocular: {
          fps: 30,
          validRate: 0.95,
          earOpen: 0.3,
          blinkEveryMs: 3600,
          blinkMs: rng() < 0.05 ? 320 : 150,
          microsleepsAtMs: [],
          microsleepMs: 0,
          headNodsAtMs: [],
          gazeLatencyMs: 220,
          gazeGain: 0.3,
          tracksTargets: true,
        },
      });
      const { run, samples } = generateScriptedRun(plan, profile);
      const res = evaluateSession({
        mode: 'athlete',
        schedule: RESTED_SCHEDULE,
        now: TODAY * 24 + 16.5,
        timeline: STANDARD_TIMELINE,
        run,
        samples,
        expectedFps: 30,
        baselineMs: 280,
      });
      if (res.fusion.band === 'RED') reds++;
      if (res.fusion.band === 'GREEN') greens++;
    }

    expect(reds).toBe(0);
    expect(greens / n).toBeGreaterThanOrEqual(0.9);
  });

  it('guards athletes on a single long eye closure while keeping Duty strict Red across 50 runs', () => {
    let athleteReds = 0;
    let athleteGuardedAmbers = 0;
    let dutyReds = 0;
    const n = 50;

    for (let i = 0; i < n; i++) {
      const seed = 5000 + i;
      const plan = createTrialPlan(seed, STANDARD_TIMELINE);
      const profile = makeProfile(seed, {
        ocular: {
          fps: 30,
          validRate: 0.96,
          earOpen: 0.3,
          blinkEveryMs: 4000,
          blinkMs: 150,
          microsleepsAtMs: [20_000],
          microsleepMs: 600,
          headNodsAtMs: [],
          gazeLatencyMs: 210,
          gazeGain: 0.3,
          tracksTargets: true,
        },
      });
      const { run, samples } = generateScriptedRun(plan, profile);

      const athlete = evaluateSession({
        mode: 'athlete',
        schedule: RESTED_SCHEDULE,
        now: TODAY * 24 + 16.5,
        timeline: STANDARD_TIMELINE,
        run,
        samples,
        expectedFps: 30,
        baselineMs: 280,
      });
      if (athlete.fusion.band === 'RED') athleteReds++;
      if (athlete.fusion.band === 'AMBER' && athlete.fusion.athleteGuarded) athleteGuardedAmbers++;

      const duty = evaluateSession({
        mode: 'duty',
        schedule: RESTED_SCHEDULE,
        now: TODAY * 24 + 16.5,
        timeline: STANDARD_TIMELINE,
        run,
        samples,
        expectedFps: 30,
        baselineMs: 280,
      });
      if (duty.fusion.band === 'RED') dutyReds++;
    }

    expect(athleteReds).toBe(0);
    expect(athleteGuardedAmbers).toBe(n);
    expect(dutyReds).toBe(n);
  });

  it('prevents false Greens for genuinely fatigued athletes across 200 runs', () => {
    let greens = 0;
    const n = 200;

    for (let i = 0; i < n; i++) {
      const seed = 9000 + i;
      const plan = createTrialPlan(seed, STANDARD_TIMELINE);
      const profile = makeProfile(seed, {
        rtMeanMs: 370,
        rtSdMs: 55,
        lapses: 2,
        falseStarts: 1,
        commissionRate: 0.4,
      });
      const { run, samples } = generateScriptedRun(plan, profile);
      const res = evaluateSession({
        mode: 'athlete',
        schedule: FATIGUED_SCHEDULE,
        now: TODAY * 24 + 17,
        timeline: STANDARD_TIMELINE,
        run,
        samples,
        expectedFps: 30,
        baselineMs: 280,
      });
      if (res.fusion.band === 'GREEN') greens++;
    }

    expect(greens).toBe(0);
  });

  it('reduces median RT variance and collects 3x+ trials on the 3-minute check vs 60s', () => {
    const medians60: number[] = [];
    const medians180: number[] = [];
    const trials60: number[] = [];
    const trials180: number[] = [];

    for (let i = 0; i < 100; i++) {
      const seed = 15_000 + i;
      const profile = makeProfile(seed, { rtMeanMs: 300, rtSdMs: 50 });

      const r60 = generateScriptedRun(createTrialPlan(seed, STANDARD_TIMELINE), profile);
      const e60 = evaluateSession({
        mode: 'athlete',
        schedule: RESTED_SCHEDULE,
        now: TODAY * 24 + 16.5,
        timeline: STANDARD_TIMELINE,
        run: r60.run,
        samples: null,
        expectedFps: 0,
        baselineMs: 280,
      });
      medians60.push(e60.pvt.medianRtMs!);
      trials60.push(e60.pvt.validTrials);

      const r180 = generateScriptedRun(createTrialPlan(seed, DEEP_TIMELINE), profile);
      const e180 = evaluateSession({
        mode: 'athlete',
        schedule: RESTED_SCHEDULE,
        now: TODAY * 24 + 16.5,
        timeline: DEEP_TIMELINE,
        run: r180.run,
        samples: null,
        expectedFps: 0,
        baselineMs: 280,
      });
      medians180.push(e180.pvt.medianRtMs!);
      trials180.push(e180.pvt.validTrials);
    }

    const avgTrials60 = trials60.reduce((a, b) => a + b, 0) / trials60.length;
    const avgTrials180 = trials180.reduce((a, b) => a + b, 0) / trials180.length;
    expect(avgTrials180).toBeGreaterThanOrEqual(avgTrials60 * 3);
    expect(stdDev(medians180)).toBeLessThan(stdDev(medians60));
  });
});
