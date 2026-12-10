import { hourOfDay, overlapHours } from './clock';
import { PARAMS } from './params';
import { clamp, clampScore, median } from './stats';
import type {
  CurvePoint,
  DutyLeg,
  LocalHours,
  Mode,
  Schedule,
  ScheduleAssessment,
  SleepEpisode,
} from './types';

const TWO_PI = 2 * Math.PI;

/**
 * Circadian sleep efficiency Q_c in [0.65, 1.0], peaking at 03:00 and lowest at 15:00.
 * The spec's formula has the cosine sign inverted relative to its own description.
 */
export function sleepQuality(t: LocalHours): number {
  const { mid, amplitude, peakHour } = PARAMS.sleepQuality;
  return mid + amplitude * Math.cos((TWO_PI * (hourOfDay(t) - peakHour)) / 24);
}

/** Two-harmonic circadian alertness C(t), roughly -13.5..+13.5. */
export function circadian(t: LocalHours): number {
  const { a1, phi1, a2, phi2 } = PARAMS.circadian;
  const h = hourOfDay(t);
  return a1 * Math.cos((TWO_PI * (h - phi1)) / 24) + a2 * Math.cos((2 * TWO_PI * (h - phi2)) / 24);
}

/** The primary (temperature/power) harmonic alone, used for the peak training window. */
export function circadianPrimary(t: LocalHours): number {
  const { a1, phi1 } = PARAMS.circadian;
  return a1 * Math.cos((TWO_PI * (hourOfDay(t) - phi1)) / 24);
}

export function sleepInertia(hoursSinceWake: number | null): number {
  if (hoursSinceWake == null || hoursSinceWake < 0) return 0;
  return PARAMS.inertia.i0 * Math.exp(-hoursSinceWake / PARAMS.inertia.tauH);
}

export function isNightLeg(leg: DutyLeg): boolean {
  const { nightOverlapH } = PARAMS.load;
  const firstDay = Math.floor(leg.signOn / 24) - 1;
  const lastDay = Math.floor(leg.signOff / 24) + 1;
  let overlap = 0;
  for (let d = firstDay; d <= lastDay; d++) {
    overlap += overlapHours(leg.signOn, leg.signOff, d * 24, d * 24 + 6);
  }
  return overlap >= nightOverlapH;
}

/** Overlapping logs are one sleep. Counting both would hide debt. */
export function mergeSleeps(sleeps: readonly SleepEpisode[]): SleepEpisode[] {
  const sorted = sleeps
    .filter((s) => s.end > s.start)
    .slice()
    .sort((a, b) => a.start - b.start);
  const merged: SleepEpisode[] = [];
  for (const sleep of sorted) {
    const last = merged[merged.length - 1];
    if (last && sleep.start <= last.end) last.end = Math.max(last.end, sleep.end);
    else merged.push({ start: sleep.start, end: sleep.end });
  }
  return merged;
}

function sortedSleeps(schedule: Schedule): SleepEpisode[] {
  return mergeSleeps(schedule.sleeps);
}

/**
 * Hours to shift the population clock so it matches habitual night sleep.
 * Daytime sleep (shift work) is ignored: two nights do not move the body clock.
 * Negative means an earlier type (peak training moves earlier).
 */
export function chronotypeOffsetHours(sleeps: readonly SleepEpisode[]): number {
  const { minNightOverlapH, minSleepH, minNights, maxShiftH } = PARAMS.chronotype;
  const midpoints: number[] = [];
  for (const sleep of sleeps) {
    if (sleep.end - sleep.start < minSleepH) continue;
    const firstDay = Math.floor(sleep.start / 24) - 1;
    const lastDay = Math.floor(sleep.end / 24) + 1;
    let night = 0;
    for (let day = firstDay; day <= lastDay; day++) {
      night += overlapHours(sleep.start, sleep.end, day * 24, day * 24 + 6);
    }
    if (night < minNightOverlapH) continue;
    let midpoint = hourOfDay((sleep.start + sleep.end) / 2);
    if (midpoint > 12) midpoint -= 24;
    midpoints.push(midpoint);
  }
  if (midpoints.length < minNights) return 0;
  const offset = median(midpoints)! - PARAMS.sleepQuality.peakHour;
  return clamp(offset, -maxShiftH, maxShiftH);
}

export function isAsleep(sleeps: readonly SleepEpisode[], t: LocalHours): boolean {
  for (const s of sleeps) {
    if (t >= s.start && t < s.end) return true;
  }
  return false;
}

/**
 * Normalised exertion load. Training cost decays over 72 h (CNS fatigue from
 * a heavy session is still there the next day). Night-duty load stays a
 * flat add for any night turn in the last 24 h.
 */
export function loadAt(schedule: Schedule, t: LocalHours): number {
  const { athleteNormaliser, tauH, horizonH, cap } = PARAMS.load;
  let load = 0;
  for (const session of schedule.trainings) {
    const age = t - session.at;
    if (age < 0 || age >= horizonH) continue;
    const raw = (session.rpe * session.durationMin) / athleteNormaliser;
    load += raw * Math.exp(-age / tauH);
  }
  for (const leg of schedule.duties) {
    if (leg.signOn <= t && leg.signOff > t - 24 && isNightLeg(leg)) {
      load += PARAMS.load.dutyNightLoad;
      break;
    }
  }
  return clamp(load, 0, cap);
}

/** End of the most recent sleep episode at or before `t`, or null. */
export function lastWake(sleeps: readonly SleepEpisode[], t: LocalHours): LocalHours | null {
  let wake: LocalHours | null = null;
  for (const s of sleeps) {
    if (s.end <= t && (wake == null || s.end > wake)) wake = s.end;
  }
  return wake;
}

/** Quality-weighted hours of sleep inside [from, to]. Overlaps are merged first. */
export function effectiveSleep(
  sleeps: readonly SleepEpisode[],
  from: LocalHours,
  to: LocalHours,
  phaseOffsetH = 0,
): number {
  const step = PARAMS.simulation.stepH / 2;
  let total = 0;
  for (const s of mergeSleeps(sleeps)) {
    const a = Math.max(s.start, from);
    const b = Math.min(s.end, to);
    for (let t = a; t < b; t += step) {
      const dt = Math.min(step, b - t);
      total += sleepQuality(t + dt / 2 - phaseOffsetH) * dt;
    }
  }
  return total;
}

/**
 * Chronic sleep-debt penalty D. Exponential recovery in R(t) forgives multi-day
 * restriction too quickly, so D charges the quality-weighted deficit over the
 * trailing 72 h (bounded to the period actually covered by the logged history).
 */
export function sleepDebt(
  sleeps: readonly SleepEpisode[],
  t: LocalHours,
  historyStart: LocalHours,
  needPerDayH: number = PARAMS.debt.needPerDayH,
  phaseOffsetH = 0,
): number {
  const { windowH, pointsPerHour, maxPoints } = PARAMS.debt;
  const from = Math.max(t - windowH, historyStart);
  const covered = t - from;
  if (covered <= 0) return 0;
  const need = (needPerDayH * covered) / 24;
  const deficit = Math.max(0, need - effectiveSleep(sleeps, from, t, phaseOffsetH));
  return Math.min(maxPoints, deficit * pointsPerHour);
}

export interface Trace {
  readonly from: LocalHours;
  readonly to: LocalHours;
  readonly historyStart: LocalHours;
  readonly sleeps: readonly SleepEpisode[];
  /** Added to clock time before evaluating circadian and sleep-quality curves. */
  readonly phaseOffsetH: number;
  reservoirAt(t: LocalHours): number;
  asleepAt(t: LocalHours): boolean;
  scoreAt(t: LocalHours): number;
  componentsAt(t: LocalHours): { reservoir: number; circadian: number; inertia: number; debt: number };
}

/**
 * Adds tonight's planned sleep (8 h from the planned bedtime) so the forecast part of
 * the curve does not assume the user stays awake forever.
 */
function withForecastSleep(schedule: Schedule, now: LocalHours): SleepEpisode[] {
  const sleeps = sortedSleeps(schedule);
  const bed = schedule.plannedBedtime;
  if (bed != null && bed > now && !isAsleep(sleeps, bed)) {
    sleeps.push({ start: bed, end: bed + 8 });
    sleeps.sort((a, b) => a.start - b.start);
  }
  return sleeps;
}

export function buildTrace(
  schedule: Schedule,
  now: LocalHours,
  forecastH: number = PARAMS.simulation.forecastH,
  mode: Mode = 'duty',
): Trace {
  const { stepH, historyH } = PARAMS.simulation;
  const r = PARAMS.reservoir;
  const needPerDayH = mode === 'athlete' ? PARAMS.debt.athleteNeedPerDayH : PARAMS.debt.needPerDayH;
  const phaseOffsetH = chronotypeOffsetHours(schedule.sleeps.filter((s) => s.end <= now));
  const sleeps = withForecastSleep(schedule, now);
  const earliest = sleeps[0]?.start ?? now;
  // Assume the person woke rested ~16 h before their first logged sleep.
  const historyStart = Math.max(now - historyH, earliest - 16);
  const from = Math.min(historyStart, now - 6);
  const to = now + forecastH;
  const steps = Math.ceil((to - from) / stepH);
  const reservoir = new Float64Array(steps + 1);
  reservoir[0] = r.initial;

  for (let i = 0; i < steps; i++) {
    const t = from + i * stepH;
    const mid = t + stepH / 2;
    const prev = reservoir[i]!;
    if (isAsleep(sleeps, mid)) {
      reservoir[i + 1] =
        r.max - (r.max - prev) * Math.exp(-r.kRecover * sleepQuality(mid - phaseOffsetH) * stepH);
    } else {
      const drain = r.kDeplete * (1 + r.alphaLoad * loadAt(schedule, mid)) * stepH;
      reservoir[i + 1] = Math.max(0, prev - drain);
    }
  }

  const reservoirAt = (t: LocalHours): number => {
    const x = (Math.min(Math.max(t, from), to) - from) / stepH;
    const i = Math.floor(x);
    const frac = x - i;
    const a = reservoir[Math.min(i, steps)]!;
    const b = reservoir[Math.min(i + 1, steps)]!;
    return a + (b - a) * frac;
  };

  const componentsAt = (t: LocalHours) => {
    const wake = lastWake(sleeps, t);
    return {
      reservoir: reservoirAt(t),
      circadian: circadian(t - phaseOffsetH),
      inertia: isAsleep(sleeps, t) ? 0 : sleepInertia(wake == null ? null : t - wake),
      debt: sleepDebt(sleeps, t, historyStart, needPerDayH, phaseOffsetH),
    };
  };

  return {
    from,
    to,
    historyStart,
    sleeps,
    phaseOffsetH,
    reservoirAt,
    asleepAt: (t) => isAsleep(sleeps, t),
    componentsAt,
    scoreAt: (t) => {
      const c = componentsAt(t);
      return clampScore(c.reservoir + c.circadian - c.inertia - c.debt);
    },
  };
}

export interface CurveOptions {
  beforeH?: number;
  afterH?: number;
  stepH?: number;
}

export function scheduleCurve(trace: Trace, now: LocalHours, opts: CurveOptions = {}): CurvePoint[] {
  const { beforeH = 6, afterH = 18, stepH = 0.25 } = opts;
  const points: CurvePoint[] = [];
  for (let t = now - beforeH; t <= now + afterH + 1e-9; t += stepH) {
    points.push({
      t,
      score: trace.scoreAt(t),
      reservoir: trace.reservoirAt(t),
      asleep: trace.asleepAt(t),
    });
  }
  return points;
}

function hasLoggedSleep(schedule: Schedule): boolean {
  return schedule.sleeps.some((sleep) => sleep.end > sleep.start);
}

export function assessSchedule(schedule: Schedule, now: LocalHours, mode: Mode = 'duty'): ScheduleAssessment {
  // Planned bedtime is a forecast, not history. With no logged sleep the 16 h
  // prior would invent a drained battery and a score around 34.
  if (!hasLoggedSleep(schedule)) {
    return {
      now,
      reservoir: 0,
      circadian: 0,
      inertia: 0,
      debt: 0,
      score: null,
      curve: [],
      effectiveSleep72h: 0,
    };
  }
  const trace = buildTrace(schedule, now, PARAMS.simulation.forecastH, mode);
  const c = trace.componentsAt(now);
  return {
    now,
    reservoir: c.reservoir,
    circadian: c.circadian,
    inertia: c.inertia,
    debt: c.debt,
    score: trace.scoreAt(now),
    curve: scheduleCurve(trace, now),
    effectiveSleep72h: effectiveSleep(trace.sleeps, now - PARAMS.debt.windowH, now),
  };
}
