import type { ScriptProfile } from './scriptedRun';
import type { LocalHours, Mode, Schedule } from './types';

export type PresetId = 'rested-athlete' | 'overtrained-lifter' | 'loco-pilot';

export interface DemoPreset {
  id: PresetId;
  title: string;
  subtitle: string;
  mode: Mode;
  expected: 'GREEN' | 'AMBER' | 'RED';
  /** Simulated clock time for the preset. */
  now: LocalHours;
  schedule: Schedule;
  script: ScriptProfile;
  /** Fixed device baseline for scripted replay, independent of the user's history. */
  baselineMs: number;
}

const night = (day: number, bed: number, wake: number) => ({
  start: day * 24 + bed,
  end: (bed > wake ? day + 1 : day) * 24 + wake,
});

/**
 * Builds presets anchored on the local day `today` (a day index), so the demo
 * reads naturally against the real calendar.
 */
export function buildPresets(today: number): DemoPreset[] {
  const d = today;
  return [
    {
      id: 'rested-athlete',
      title: 'Rested athlete',
      subtitle: '8 h aligned sleep, light session yesterday, tested at 16:30',
      mode: 'athlete',
      expected: 'GREEN',
      now: d * 24 + 16.5,
      schedule: {
        sleeps: [night(d - 3, 23, 7), night(d - 2, 23, 7), night(d - 1, 23, 7)],
        trainings: [{ at: (d - 1) * 24 + 18, rpe: 4, durationMin: 45 }],
        duties: [],
        plannedBedtime: d * 24 + 23,
      },
      script: {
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
      },
      baselineMs: 280,
    },
    {
      id: 'overtrained-lifter',
      title: 'Overtrained lifter',
      subtitle: '5.5 h sleep x3, RPE 9 sessions, fast taps but sluggish eyes',
      mode: 'athlete',
      expected: 'AMBER',
      now: d * 24 + 17,
      schedule: {
        sleeps: [night(d - 3, 0.5, 6), night(d - 2, 0.5, 6), night(d - 1, 0.5, 6), night(d, 0.5, 6)],
        trainings: [
          { at: (d - 2) * 24 + 19, rpe: 9, durationMin: 90 },
          { at: (d - 1) * 24 + 19, rpe: 9, durationMin: 90 },
        ],
        duties: [],
        plannedBedtime: d * 24 + 24.5,
      },
      script: {
        seed: 202,
        rtMeanMs: 290,
        rtSdMs: 35,
        lapses: 1,
        falseStarts: 1,
        commissionRate: 0.5,
        ocular: {
          fps: 30,
          validRate: 0.95,
          earOpen: 0.27,
          blinkEveryMs: 3000,
          blinkMs: 340,
          microsleepsAtMs: [],
          microsleepMs: 0,
          headNodsAtMs: [],
          gazeLatencyMs: 380,
          gazeGain: 0.22,
          tracksTargets: true,
        },
      },
      baselineMs: 280,
    },
    {
      id: 'loco-pilot',
      title: 'Loco pilot, 3rd night turn',
      subtitle: '2 night freight turns, 16 h daytime rest, pre sign-on at 22:00',
      mode: 'duty',
      expected: 'RED',
      now: d * 24 + 21.75,
      schedule: {
        sleeps: [
          night(d - 3, 23, 7),
          { start: (d - 2) * 24 + 16, end: (d - 2) * 24 + 18 },
          { start: (d - 1) * 24 + 8, end: (d - 1) * 24 + 15 },
          { start: d * 24 + 8, end: d * 24 + 15 },
        ],
        trainings: [],
        duties: [
          { signOn: (d - 2) * 24 + 22, signOff: (d - 1) * 24 + 6, label: 'Freight turn 1' },
          { signOn: (d - 1) * 24 + 22, signOff: d * 24 + 6, label: 'Freight turn 2' },
          { signOn: d * 24 + 22, signOff: (d + 1) * 24 + 6, label: 'Freight turn 3' },
        ],
      },
      script: {
        seed: 303,
        rtMeanMs: 345,
        rtSdMs: 60,
        lapses: 2,
        falseStarts: 1,
        commissionRate: 0.5,
        ocular: {
          fps: 30,
          validRate: 0.93,
          earOpen: 0.26,
          blinkEveryMs: 2600,
          blinkMs: 320,
          microsleepsAtMs: [31_500],
          microsleepMs: 620,
          headNodsAtMs: [36_000],
          gazeLatencyMs: 420,
          gazeGain: 0.2,
          tracksTargets: true,
        },
      },
      baselineMs: 290,
    },
  ];
}

export function findPreset(today: number, id: PresetId): DemoPreset {
  return buildPresets(today).find((p) => p.id === id)!;
}
