import { dayIndex } from '@/core/clock';
import { mean } from '@/core/stats';
import type { Band, LocalHours, Mode } from '@/core/types';
import type { SessionSummary } from '@/storage/sessionStore';

export interface HistoryDay {
  day: number;
  score: number | null;
  band: Band | null;
}

export interface HistorySummary {
  /** Every check in the window, newest first. */
  sessions: SessionSummary[];
  /** Daily entries in the window, oldest day first. */
  days: HistoryDay[];
  /** One score per day, oldest day first. Missing days are null. */
  daily: (number | null)[];
  /** Index of the newest day that has a check, or -1. */
  markIndex: number;
  markBand: Band | null;
  /** Mean of the daily scores, not of every check. */
  average: number | null;
  daysChecked: number;
  /** Days whose latest check was red. */
  redDays: number;
}

export function summarizeHistory(
  index: readonly SessionSummary[],
  mode: Mode,
  now: LocalHours,
  days: number,
  includeDemos: boolean,
): HistorySummary {
  const today = dayIndex(now);
  const sessions = index.filter((s) => {
    if (s.mode !== mode) return false;
    const age = today - dayIndex(s.clock);
    if (age < 0 || age >= days) return false;
    if (!includeDemos && (s.source === 'scripted' || s.presetId != null)) return false;
    return true;
  });

  const latest = new Map<number, SessionSummary>();
  for (const s of sessions) {
    const day = dayIndex(s.clock);
    const prev = latest.get(day);
    if (!prev || s.clock > prev.clock || (s.clock === prev.clock && s.createdAt > prev.createdAt)) {
      latest.set(day, s);
    }
  }

  const daysList: HistoryDay[] = [];
  const daily: (number | null)[] = [];
  let markIndex = -1;
  let markBand: Band | null = null;
  let redDays = 0;
  for (let slot = 0; slot < days; slot++) {
    const day = today - (days - 1 - slot);
    const s = latest.get(day);
    const score = s ? s.score : null;
    const band = s ? s.band : null;
    daysList.push({ day, score, band });
    daily.push(score);
    if (!s) continue;
    markIndex = slot;
    markBand = s.band;
    if (s.band === 'RED') redDays += 1;
  }

  const scored = daily.filter((v): v is number => v != null);
  return {
    sessions,
    days: daysList,
    daily,
    markIndex,
    markBand,
    average: mean(scored),
    daysChecked: scored.length,
    redDays,
  };
}
