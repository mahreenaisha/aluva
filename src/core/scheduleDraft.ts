import { dayIndex, nextAt } from './clock';
import type { LocalHours, Mode, Schedule } from './types';

/**
 * Editable schedule, stored relative to "today" so a saved draft stays meaningful
 * across days. `day` is an offset from today (0 = today, -1 = yesterday).
 */
export interface SleepDraft {
  /** Day the sleep ends on. */
  day: number;
  bed: number;
  wake: number;
}

export interface DutyDraft {
  /** Day the leg signs on. */
  day: number;
  signOn: number;
  signOff: number;
  label?: string;
}

export interface TrainingDraft {
  day: number;
  at: number;
  rpe: number;
  durationMin: number;
}

export interface ScheduleDraft {
  sleeps: SleepDraft[];
  trainings: TrainingDraft[];
  duties: DutyDraft[];
  /** Planned bedtime tonight as hour of day, or null. */
  plannedBedtime: number | null;
}

export function sleepSpan(s: SleepDraft, today: number): { start: LocalHours; end: LocalHours } {
  const end = (today + s.day) * 24 + s.wake;
  const start = (today + s.day) * 24 + s.bed - (s.bed > s.wake ? 24 : 0);
  return { start, end };
}

export function dutySpan(d: DutyDraft, today: number): { signOn: LocalHours; signOff: LocalHours } {
  const signOn = (today + d.day) * 24 + d.signOn;
  const signOff = (today + d.day) * 24 + d.signOff + (d.signOff <= d.signOn ? 24 : 0);
  return { signOn, signOff };
}

export function sleepHours(s: SleepDraft): number {
  return s.bed > s.wake ? 24 - s.bed + s.wake : s.wake - s.bed;
}

/** Materialises a draft against the clock; future entries beyond `now` are dropped. */
export function draftToSchedule(draft: ScheduleDraft, now: LocalHours): Schedule {
  const today = dayIndex(now);
  const sleeps = draft.sleeps
    .map((s) => sleepSpan(s, today))
    .filter((s) => s.start < now && s.end > s.start)
    .map((s) => ({ start: s.start, end: Math.min(s.end, now) }))
    .sort((a, b) => a.start - b.start);
  const trainings = draft.trainings
    .map((t) => ({ at: (today + t.day) * 24 + t.at, rpe: t.rpe, durationMin: t.durationMin }))
    .filter((t) => t.at < now)
    .sort((a, b) => a.at - b.at);
  const duties = draft.duties
    .map((d) => ({ ...dutySpan(d, today), label: d.label }))
    .sort((a, b) => a.signOn - b.signOn);
  const lastWake = sleeps.length ? sleeps[sleeps.length - 1]!.end : -Infinity;
  const planned =
    draft.plannedBedtime == null ? undefined : nextAt(Math.max(now, lastWake), draft.plannedBedtime);
  return { sleeps, trainings, duties, plannedBedtime: planned };
}

export function defaultDraft(mode: Mode): ScheduleDraft {
  if (mode === 'athlete') {
    return {
      sleeps: [-2, -1, 0].map((day) => ({ day, bed: 23, wake: 7 })),
      trainings: [{ day: -1, at: 18, rpe: 6, durationMin: 60 }],
      duties: [],
      plannedBedtime: 23,
    };
  }
  return dayTurnTemplate();
}

/** Three day turns with normal nights. */
export function dayTurnTemplate(): ScheduleDraft {
  return {
    sleeps: [-2, -1, 0].map((day) => ({ day, bed: 22.5, wake: 6 })),
    trainings: [],
    duties: [-2, -1, 0].map((day, i) => ({ day, signOn: 8, signOff: 16, label: `Turn ${i + 1}` })),
    plannedBedtime: 22.5,
  };
}

/**
 * Two completed night turns with day sleeps, a nap, and turn 3 signing on tonight:
 * the classic accumulated-fatigue roster.
 */
export function nightTurnTemplate(): ScheduleDraft {
  return {
    sleeps: [
      { day: -3, bed: 23, wake: 7 },
      { day: -2, bed: 16, wake: 18.5 },
      { day: -1, bed: 8, wake: 14.5 },
      { day: 0, bed: 8, wake: 14.5 },
    ],
    trainings: [],
    duties: [
      { day: -2, signOn: 22, signOff: 6, label: 'Night turn 1' },
      { day: -1, signOn: 22, signOff: 6, label: 'Night turn 2' },
      { day: 0, signOn: 22, signOff: 6, label: 'Night turn 3' },
    ],
    plannedBedtime: null,
  };
}

/** Human label for a relative day. */
export function dayLabel(day: number): string {
  if (day === 0) return 'Today';
  if (day === -1) return 'Yesterday';
  if (day === 1) return 'Tomorrow';
  return day < 0 ? `${-day} days ago` : `In ${day} days`;
}
