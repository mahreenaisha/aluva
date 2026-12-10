import { describe, expect, it } from 'vitest';
import {
  assessSchedule,
  buildTrace,
  chronotypeOffsetHours,
  circadian,
  effectiveSleep,
  isNightLeg,
  loadAt,
  sleepDebt,
  sleepInertia,
  sleepQuality,
} from '../circadianEngine';
import { findMicrosleepRiskWindow, findPeakWindow } from '../peakWindow';
import type { Schedule, SleepEpisode } from '../types';

const D = 1000;
const at = (day: number, h: number) => (D + day) * 24 + h;
const night = (day: number, bed = 23, wake = 7): SleepEpisode => ({
  start: at(day, bed),
  end: bed > wake ? at(day + 1, wake) : at(day, wake),
});

const rested: Schedule = {
  sleeps: [night(-3), night(-2), night(-1)],
  trainings: [],
  duties: [],
  plannedBedtime: at(0, 23),
};

/** Two night turns with 7 h daytime sleeps, then the third night turn. */
const pilot: Schedule = {
  sleeps: [
    night(-3),
    { start: at(-2, 16), end: at(-2, 18) },
    { start: at(-1, 8), end: at(-1, 15) },
    { start: at(0, 8), end: at(0, 15) },
  ],
  trainings: [],
  duties: [
    { signOn: at(-2, 22), signOff: at(-1, 6) },
    { signOn: at(-1, 22), signOff: at(0, 6) },
    { signOn: at(0, 22), signOff: at(1, 6) },
  ],
};

describe('circadian primitives', () => {
  it('sleep quality peaks at 03:00 and bottoms at 15:00', () => {
    expect(sleepQuality(at(0, 3))).toBeCloseTo(1.0, 5);
    expect(sleepQuality(at(0, 15))).toBeCloseTo(0.65, 5);
  });

  it('circadian alertness is high in the evening and lowest in the early morning', () => {
    expect(circadian(at(0, 18))).toBeGreaterThan(5);
    expect(circadian(at(0, 4))).toBeLessThan(-9);
    expect(circadian(at(0, 4))).toBeLessThan(circadian(at(0, 10)));
  });

  it('sleep inertia dissipates within ~90 minutes', () => {
    expect(sleepInertia(0)).toBeCloseTo(15);
    expect(sleepInertia(1.5)).toBeLessThan(1);
    expect(sleepInertia(null)).toBe(0);
  });

  it('classifies night turns by overlap with 00:00-06:00', () => {
    expect(isNightLeg({ signOn: at(0, 22), signOff: at(1, 6) })).toBe(true);
    expect(isNightLeg({ signOn: at(0, 8), signOff: at(0, 16) })).toBe(false);
  });

  it('decays training load over 72 h and lets two sessions stack', () => {
    const one: Schedule = { sleeps: [], trainings: [{ at: at(0, 18), rpe: 9, durationMin: 90 }], duties: [] };
    const soon = loadAt(one, at(0, 20));
    const nextDay = loadAt(one, at(1, 20));
    expect(soon).toBeGreaterThan(1);
    expect(soon).toBeLessThanOrEqual(1.5);
    expect(nextDay).toBeGreaterThan(0.4);
    expect(nextDay).toBeLessThan(soon);
    expect(loadAt(one, at(0, 18) + 80)).toBe(0);

    const two: Schedule = {
      sleeps: [],
      trainings: [
        { at: at(0, 8), rpe: 8, durationMin: 60 },
        { at: at(0, 18), rpe: 8, durationMin: 60 },
      ],
      duties: [],
    };
    expect(loadAt(two, at(0, 18.5))).toBeGreaterThan(1);
  });

  it('does not double-count overlapping sleep', () => {
    const overlapped: SleepEpisode[] = [
      { start: at(-1, 23), end: at(0, 7) },
      { start: at(-1, 23), end: at(0, 7) },
    ];
    const once: SleepEpisode[] = [{ start: at(-1, 23), end: at(0, 7) }];
    expect(effectiveSleep(overlapped, at(-1, 20), at(0, 10))).toBeCloseTo(
      effectiveSleep(once, at(-1, 20), at(0, 10)),
      5,
    );
  });

  it('shifts the clock earlier for habitual early nights and ignores daytime sleep', () => {
    const early = [-3, -2, -1].map((day) => ({ start: at(day, 21.5), end: at(day + 1, 5.5) }));
    expect(chronotypeOffsetHours(early)).toBeCloseTo(-1.5, 5);
    expect(chronotypeOffsetHours(pilot.sleeps)).toBe(0);
  });
});

describe('schedule readiness', () => {
  it('rested sleeper at 10:00 scores GREEN on schedule alone', () => {
    const a = assessSchedule(rested, at(0, 10));
    expect(a.score).toBeGreaterThanOrEqual(75);
    expect(a.debt).toBe(0);
  });

  it('three nights of 8 h aligned sleep restore the reservoir to ~90+', () => {
    const trace = buildTrace(rested, at(0, 10));
    expect(trace.reservoirAt(at(0, 7))).toBeGreaterThan(88);
  });

  it('restricted sleep builds chronic debt', () => {
    const restricted: Schedule = {
      sleeps: [night(-3, 0.5, 6), night(-2, 0.5, 6), night(-1, 0.5, 6), night(0, 0.5, 6)],
      trainings: [],
      duties: [],
    };
    const t = at(0, 17);
    const trace = buildTrace(restricted, t);
    expect(sleepDebt(trace.sleeps, t, trace.historyStart)).toBeGreaterThan(7);
  });

  it('loco pilot on the 3rd night at 03:00 is low despite legal 16 h rest', () => {
    const night3 = at(1, 3);
    const night1 = at(-1, 3);
    const s3 = buildTrace(pilot, night3).scoreAt(night3);
    const s1 = buildTrace(pilot, night1).scoreAt(night1);
    expect(s3).toBeLessThan(50);
    expect(s3).toBeLessThan(s1);
  });

  it('does not invent a score when no sleep is logged', () => {
    const empty: Schedule = { sleeps: [], trainings: [], duties: [] };
    const evening = assessSchedule(empty, at(0, 23.5), 'athlete');
    expect(evening.score).toBeNull();
    expect(evening.curve).toEqual([]);
    expect(evening.debt).toBe(0);
    expect(evening.effectiveSleep72h).toBe(0);

    const planned: Schedule = { sleeps: [], trainings: [], duties: [], plannedBedtime: at(0, 23) };
    expect(assessSchedule(planned, at(0, 18), 'duty').score).toBeNull();
  });

  it('still scores after one logged night', () => {
    const one: Schedule = { sleeps: [night(-1)], trainings: [], duties: [] };
    const scored = assessSchedule(one, at(0, 10), 'athlete');
    expect(scored.score).not.toBeNull();
    expect(scored.curve.length).toBeGreaterThan(0);
  });

  it('produces a 24 h curve with sleep marked', () => {
    const a = assessSchedule(rested, at(0, 10));
    expect(a.curve.length).toBe(97);
    expect(a.curve.some((p) => p.asleep)).toBe(true);
  });
});

describe('windows', () => {
  it('peak training window falls in the late afternoon for a 07:00 waker', () => {
    const now = at(0, 9);
    const w = findPeakWindow(buildTrace(rested, now), now)!;
    expect(w.meetsFloor).toBe(true);
    const startH = w.start % 24;
    expect(startH).toBeGreaterThanOrEqual(15);
    expect(w.end % 24).toBeLessThanOrEqual(20);
    expect(w.end - w.start).toBeCloseTo(2.5);
  });

  it('charges athletes a higher sleep need than duty mode on the same short nights', () => {
    const short: Schedule = {
      sleeps: [night(-3, 0, 7), night(-2, 0, 7), night(-1, 0, 7)],
      trainings: [],
      duties: [],
    };
    const t = at(0, 16);
    const athlete = assessSchedule(short, t, 'athlete');
    const duty = assessSchedule(short, t, 'duty');
    expect(athlete.debt).toBeGreaterThan(duty.debt);
    const morning = assessSchedule(rested, at(0, 10), 'athlete');
    expect(morning.score).toBeGreaterThanOrEqual(75);
    expect(morning.debt).toBeLessThan(2);
  });

  it('moves the peak window earlier for an early sleeper', () => {
    const now = at(0, 9);
    const early: Schedule = {
      sleeps: [-3, -2, -1].map((day) => ({ start: at(day, 21.5), end: at(day + 1, 5.5) })),
      trainings: [],
      duties: [],
      plannedBedtime: at(0, 21.5),
    };
    const usual = findPeakWindow(buildTrace(rested, now), now)!;
    const shifted = findPeakWindow(buildTrace(early, now), now)!;
    expect(shifted.start).toBeLessThan(usual.start);
    expect(usual.start - shifted.start).toBeCloseTo(1.5, 1);
  });

  it('peak window starts now when already in the peak phase', () => {
    const now = at(0, 16.5);
    const w = findPeakWindow(buildTrace(rested, now), now)!;
    expect(w.start).toBeCloseTo(now);
  });

  it('flags the early-morning hours of a night turn as high microsleep risk', () => {
    const now = at(0, 21.75);
    const w = findMicrosleepRiskWindow(buildTrace(pilot, now), pilot.duties, now)!;
    expect(w.level).toBe('high');
    const h = w.start % 24;
    expect(h >= 1 && h <= 6).toBe(true);
  });
});
