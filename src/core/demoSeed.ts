import { dayIndex, hourOfDay } from './clock';
import { evaluateSession } from './evaluate';
import type { PeakWindow, RiskWindow } from './peakWindow';
import type { Baseline } from './pvtAnalyzer';
import { createTrialPlan, STANDARD_TIMELINE } from './pvtSchedule';
import { draftToSchedule, materializeDraft, type ScheduleDraft } from './scheduleDraft';
import { generateScriptedRun, type ScriptProfile } from './scriptedRun';
import type {
  Band,
  FusionResult,
  LocalHours,
  Mode,
  OcularResult,
  PvtResult,
  Schedule,
} from './types';

export interface DemoSeedSession {
  id: string;
  createdAt: number;
  clock: LocalHours;
  mode: Mode;
  score: number;
  band: Band;
  cameraTrusted: boolean;
  deep: boolean;
  schedule: Schedule;
  scheduleScore: number | null;
  reservoir: number;
  peakWindow: PeakWindow | null;
  riskWindow: RiskWindow | null;
  pvt: PvtResult;
  ocular: OcularResult | null;
  fusion: FusionResult;
  baseline: Baseline;
  device: {
    model: string;
    tier: 'A';
    delegate: 'gpu';
    refreshHz: number;
    effectiveFps: number;
    downgraded: false;
  };
}

export interface DemoSeed {
  drafts: Record<Mode, ScheduleDraft>;
  sessions: DemoSeedSession[];
}

const DEMO_BASELINE_MS = 280;

const FRESH_PROFILE: ScriptProfile = {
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

const TIRED_PROFILE: ScriptProfile = {
  seed: 202,
  rtMeanMs: 318,
  rtSdMs: 42,
  lapses: 2,
  falseStarts: 1,
  commissionRate: 0.4,
  ocular: {
    fps: 30,
    validRate: 0.94,
    earOpen: 0.27,
    blinkEveryMs: 2900,
    blinkMs: 340,
    microsleepsAtMs: [],
    microsleepMs: 0,
    headNodsAtMs: [],
    gazeLatencyMs: 360,
    gazeGain: 0.22,
    tracksTargets: true,
  },
};

const DRAINED_PROFILE: ScriptProfile = {
  seed: 303,
  rtMeanMs: 382,
  rtSdMs: 65,
  lapses: 5,
  falseStarts: 2,
  commissionRate: 0.6,
  ocular: {
    fps: 30,
    validRate: 0.91,
    earOpen: 0.24,
    blinkEveryMs: 2300,
    blinkMs: 410,
    microsleepsAtMs: [26_000],
    microsleepMs: 680,
    headNodsAtMs: [34_000],
    gazeLatencyMs: 440,
    gazeGain: 0.16,
    tracksTargets: false,
  },
};

const night = (day: number, bed: number, wake: number) => ({
  start: day * 24 + bed,
  end: (bed > wake ? day + 1 : day) * 24 + wake,
});

const wrapHalfHour = (h: number) => (Math.round(h * 2) / 2 + 24) % 24;

function buildAthleteDraft(now: LocalHours, nowMs: number): ScheduleDraft {
  const h = hourOfDay(now);
  const sleeps =
    h >= 7.5
      ? [
          { day: -2, bed: 23, wake: 7.25 },
          { day: -1, bed: 23, wake: 7.25 },
          { day: 0, bed: 22.75, wake: 7.25 },
        ]
      : [
          { day: -3, bed: 23, wake: 7.25 },
          { day: -2, bed: 23, wake: 7.25 },
          { day: -1, bed: 23, wake: 7.25 },
          { day: -1, bed: 18, wake: 21 },
        ];
  // Keep a clear sleep + morning/afternoon peak wave inside the 24 h curve [now-6, now+18].
  const plannedBedtime = h >= 8 && h < 17 ? 23 : wrapHalfHour(h + 0.5);
  return materializeDraft(
    {
      sleeps,
      trainings: [
        { day: -2, at: 18, rpe: 8, durationMin: 75 },
        { day: -1, at: 17.5, rpe: 5, durationMin: 45 },
      ],
      duties: [],
      plannedBedtime,
    },
    now,
    nowMs,
    false,
  );
}

function buildDutyDraft(now: LocalHours, nowMs: number): ScheduleDraft {
  const h = hourOfDay(now);
  const sleeps =
    h >= 15
      ? [
          { day: -2, bed: 23, wake: 7 },
          { day: -1, bed: 10, wake: 16.5 },
          { day: 0, bed: 8, wake: 14.5 },
        ]
      : [
          { day: -3, bed: 23, wake: 7 },
          { day: -2, bed: 10, wake: 16.5 },
          { day: -1, bed: 13.5, wake: 21 },
        ];

  const startH = h + 2;
  const upcomingDay = startH >= 24 ? 1 : 0;
  const upcomingStart = wrapHalfHour(startH);
  const upcomingEnd = wrapHalfHour(upcomingStart + 8);

  const duties =
    h < 6
      ? [
          { day: -2, signOn: 21, signOff: 5, label: 'Turn 402' },
          { day: -1, signOn: 22, signOff: 6, label: 'Turn 404' },
        ]
      : [
          { day: -2, signOn: 21, signOff: 5, label: 'Turn 402' },
          { day: upcomingDay, signOn: upcomingStart, signOff: upcomingEnd, label: 'Turn 404' },
        ];

  const plannedBedtime = h < 6 ? 7 : wrapHalfHour(upcomingEnd + 1);

  return materializeDraft(
    {
      sleeps,
      trainings: [],
      duties,
      plannedBedtime,
    },
    now,
    nowMs,
    false,
  );
}

function scoreDemoPoint(
  id: string,
  mode: Mode,
  clock: LocalHours,
  createdAt: number,
  schedule: Schedule,
  profile: ScriptProfile,
  seedOffset: number,
): DemoSeedSession {
  const plan = createTrialPlan(profile.seed + seedOffset, STANDARD_TIMELINE);
  const { run, samples } = generateScriptedRun(plan, { ...profile, seed: profile.seed + seedOffset });
  const evaluation = evaluateSession({
    mode,
    schedule,
    now: clock,
    timeline: STANDARD_TIMELINE,
    run,
    samples,
    expectedFps: 30,
    baselineMs: DEMO_BASELINE_MS,
    identityStatus: 'matched',
  });
  const f = evaluation.fusion;
  return {
    id,
    createdAt,
    clock,
    mode,
    score: Math.round(f.score),
    band: f.band,
    cameraTrusted: f.cameraTrusted,
    deep: false,
    schedule,
    scheduleScore: evaluation.assessment.score,
    reservoir: evaluation.assessment.reservoir,
    peakWindow: evaluation.peakWindow,
    riskWindow: evaluation.riskWindow,
    pvt: evaluation.pvt,
    ocular: evaluation.ocular,
    fusion: f,
    baseline: { baseMs: DEMO_BASELINE_MS, sessions: 3, calibrating: false },
    device: {
      model: 'Demo device',
      tier: 'A',
      delegate: 'gpu',
      refreshHz: 120,
      effectiveFps: 30,
      downgraded: false,
    },
  };
}

/** Generates realistic Athlete and Duty drafts plus 6 days of checks anchored to `now`. */
export function buildDemoSeed(now: LocalHours, nowMs: number): DemoSeed {
  const today = dayIndex(now);
  const drafts: Record<Mode, ScheduleDraft> = {
    athlete: buildAthleteDraft(now, nowMs),
    duty: buildDutyDraft(now, nowMs),
  };

  const todayClock = Math.max(today * 24 + 0.1, now - 0.35);
  const restedAthleteSchedule: Schedule = {
    sleeps: [night(today - 6, 23, 7), night(today - 5, 23, 7), night(today - 4, 23, 7)],
    trainings: [{ at: (today - 5) * 24 + 18, rpe: 5, durationMin: 45 }],
    duties: [],
  };
  const fatiguedAthleteSchedule: Schedule = {
    sleeps: [night(today - 4, 1, 6), night(today - 3, 1.5, 6), night(today - 2, 1, 6)],
    trainings: [{ at: (today - 3) * 24 + 18, rpe: 9, durationMin: 90 }],
    duties: [],
  };
  const todayAthleteSchedule = draftToSchedule(drafts.athlete, todayClock);

  const fitDutySchedule: Schedule = {
    sleeps: [night(today - 6, 23, 7), night(today - 5, 23, 7), night(today - 4, 23, 7)],
    trainings: [],
    duties: [{ signOn: (today - 5) * 24 + 8, signOff: (today - 5) * 24 + 16, label: 'Day shift' }],
  };
  const nightDutySchedule: Schedule = {
    sleeps: [
      night(today - 4, 23, 7),
      { start: (today - 3) * 24 + 15, end: (today - 3) * 24 + 17 },
      { start: (today - 2) * 24 + 8, end: (today - 2) * 24 + 14.5 },
    ],
    trainings: [],
    duties: [
      { signOn: (today - 3) * 24 + 22, signOff: (today - 2) * 24 + 6, label: 'Turn 401' },
      { signOn: (today - 2) * 24 + 22, signOff: (today - 1) * 24 + 6, label: 'Turn 402' },
    ],
  };
  const todayDutySchedule = draftToSchedule(drafts.duty, todayClock);

  const dayOffsetMs = (offset: number) => nowMs + offset * 86_400_000;

  const sessions: DemoSeedSession[] = [
    scoreDemoPoint('demo-ath-d5', 'athlete', (today - 5) * 24 + 16.5, dayOffsetMs(-5), restedAthleteSchedule, FRESH_PROFILE, 1),
    scoreDemoPoint('demo-ath-d4', 'athlete', (today - 4) * 24 + 17, dayOffsetMs(-4), restedAthleteSchedule, TIRED_PROFILE, 2),
    scoreDemoPoint('demo-ath-d3', 'athlete', (today - 3) * 24 + 17.5, dayOffsetMs(-3), fatiguedAthleteSchedule, DRAINED_PROFILE, 3),
    scoreDemoPoint('demo-ath-d2', 'athlete', (today - 2) * 24 + 16, dayOffsetMs(-2), fatiguedAthleteSchedule, TIRED_PROFILE, 4),
    scoreDemoPoint('demo-ath-d1', 'athlete', (today - 1) * 24 + 16.5, dayOffsetMs(-1), todayAthleteSchedule, FRESH_PROFILE, 5),
    scoreDemoPoint('demo-ath-d0', 'athlete', todayClock, nowMs - 1_200_000, todayAthleteSchedule, FRESH_PROFILE, 6),

    scoreDemoPoint('demo-duty-d5', 'duty', (today - 5) * 24 + 7.5, dayOffsetMs(-5), fitDutySchedule, FRESH_PROFILE, 11),
    scoreDemoPoint('demo-duty-d4', 'duty', (today - 4) * 24 + 8, dayOffsetMs(-4), fitDutySchedule, FRESH_PROFILE, 12),
    scoreDemoPoint('demo-duty-d3', 'duty', (today - 3) * 24 + 21.5, dayOffsetMs(-3), nightDutySchedule, TIRED_PROFILE, 13),
    scoreDemoPoint('demo-duty-d2', 'duty', (today - 2) * 24 + 21.75, dayOffsetMs(-2), nightDutySchedule, DRAINED_PROFILE, 14),
    scoreDemoPoint('demo-duty-d1', 'duty', (today - 1) * 24 + 21.5, dayOffsetMs(-1), nightDutySchedule, TIRED_PROFILE, 15),
    scoreDemoPoint('demo-duty-d0', 'duty', todayClock, nowMs - 900_000, todayDutySchedule, TIRED_PROFILE, 16),
  ];

  return { drafts, sessions };
}
