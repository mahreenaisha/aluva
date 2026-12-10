import { circadianPrimary, isNightLeg, lastWake, sleepInertia, type Trace } from './circadianEngine';
import { PARAMS } from './params';
import type { DutyLeg, LocalHours, TimeWindow } from './types';

export interface PeakWindow extends TimeWindow {
  /** Lowest schedule score inside the window. */
  minScore: number;
  /** False when no window met the schedule-score floor and the best fallback was used. */
  meetsFloor: boolean;
}

const STEP = 0.25;

/**
 * Best training window in the next 24 h. Performance capacity follows the primary
 * circadian harmonic (core-temperature/power peak) minus sleep inertia; the window
 * must stay above the schedule-score floor, start at least 1 h after waking, and
 * end at least 2 h before the next sleep.
 */
export function findPeakWindow(trace: Trace, now: LocalHours): PeakWindow | null {
  const { lengthH, minSchedule, bedtimeBufferH, minAfterWakeH } = PARAMS.peakWindow;
  const horizon = Math.min(trace.to, now + 24);
  const nextSleepStart = (t: LocalHours): LocalHours | null => {
    for (const s of trace.sleeps) if (s.start >= t) return s.start;
    return null;
  };

  let best: { start: number; value: number; minScore: number } | null = null;
  let fallback: { start: number; minScore: number } | null = null;

  for (let start = Math.ceil(now / STEP) * STEP; start + lengthH <= horizon; start += STEP) {
    const end = start + lengthH;
    const wake = lastWake(trace.sleeps, start);
    if (wake != null && start - wake < minAfterWakeH) continue;
    const bed = nextSleepStart(start);
    if (bed != null && end > bed - bedtimeBufferH) continue;

    let value = 0;
    let minScore = Infinity;
    let awake = true;
    for (let t = start; t <= end + 1e-9; t += STEP) {
      if (trace.asleepAt(t)) {
        awake = false;
        break;
      }
      const w = lastWake(trace.sleeps, t);
      value += circadianPrimary(t - trace.phaseOffsetH) - sleepInertia(w == null ? null : t - w);
      minScore = Math.min(minScore, trace.scoreAt(t));
    }
    if (!awake) continue;

    if (fallback == null || minScore > fallback.minScore) fallback = { start, minScore };
    if (minScore >= minSchedule && (best == null || value > best.value)) {
      best = { start, value, minScore };
    }
  }

  if (best) return { start: best.start, end: best.start + lengthH, minScore: best.minScore, meetsFloor: true };
  if (fallback) {
    return { start: fallback.start, end: fallback.start + lengthH, minScore: fallback.minScore, meetsFloor: false };
  }
  return null;
}

export type RiskLevel = 'low' | 'elevated' | 'high';

export interface RiskWindow extends TimeWindow {
  leg: DutyLeg;
  meanScore: number;
  level: RiskLevel;
  nightTurn: boolean;
}

/** Lowest-alertness hour inside the current or next duty leg. */
export function findMicrosleepRiskWindow(
  trace: Trace,
  duties: readonly DutyLeg[],
  now: LocalHours,
): RiskWindow | null {
  const leg = duties
    .filter((d) => d.signOff > now)
    .sort((a, b) => a.signOn - b.signOn)[0];
  if (!leg) return null;

  const from = Math.max(leg.signOn, now);
  const to = Math.min(leg.signOff, trace.to);
  if (to - from < 1) return null;

  let worst: { start: number; mean: number } | null = null;
  for (let start = from; start + 1 <= to + 1e-9; start += STEP) {
    let sum = 0;
    let n = 0;
    for (let t = start; t <= start + 1 + 1e-9; t += STEP) {
      sum += trace.scoreAt(t);
      n++;
    }
    const mean = sum / n;
    if (worst == null || mean < worst.mean) worst = { start, mean };
  }
  if (!worst) return null;
  const level: RiskLevel = worst.mean < 50 ? 'high' : worst.mean < 65 ? 'elevated' : 'low';
  return {
    start: worst.start,
    end: worst.start + 1,
    leg,
    meanScore: worst.mean,
    level,
    nightTurn: isNightLeg(leg),
  };
}
