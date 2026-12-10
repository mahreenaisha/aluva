import { dayIndex, hourOfDay, nextAt } from './clock';
import type { LocalHours, Mode, Schedule } from './types';

export const MAX_ENTRY_EDITS = 2;
export const ENTRY_LOCK_AGE_HOURS = 24;
export const ENTRY_LOCK_AGE_MS = ENTRY_LOCK_AGE_HOURS * 3_600_000;

export interface EntryMeta {
  id?: string;
  /** Absolute local calendar day index (`dayIndex(now) + day`). */
  dayIndex?: number;
  createdAt?: number;
  edits?: number;
  /** Initial onboarding/template entries stay editable for 24 h from creation. */
  isDefault?: boolean;
}

/**
 * Editable schedule entry. Stores `day` relative to initial creation (`0 = today`, `-1 = yesterday`)
 * and `dayIndex` so real calendar dates and lock age stay accurate across days.
 */
export interface SleepDraft extends EntryMeta {
  /** Day the sleep ends on (relative to creation, or computed from `dayIndex`). */
  day: number;
  bed: number;
  wake: number;
}

export interface DutyDraft extends EntryMeta {
  /** Day the leg signs on. */
  day: number;
  signOn: number;
  signOff: number;
  label?: string;
}

export interface TrainingDraft extends EntryMeta {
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

export type EntryKind = 'sleep' | 'training' | 'duty';
export type LockReason = 'edits' | 'age';

function entryAbsDay(entry: { day: number; dayIndex?: number }, today: number): number {
  return entry.dayIndex ?? today + entry.day;
}

export function entryDayOffset(entry: { day: number; dayIndex?: number }, today: number): number {
  return entry.dayIndex != null ? entry.dayIndex - today : entry.day;
}

export function sleepSpan(s: SleepDraft, today: number): { start: LocalHours; end: LocalHours } {
  const absDay = entryAbsDay(s, today);
  const end = absDay * 24 + s.wake;
  const start = absDay * 24 + s.bed - (s.bed > s.wake ? 24 : 0);
  return { start, end };
}

export function dutySpan(d: DutyDraft, today: number): { signOn: LocalHours; signOff: LocalHours } {
  const absDay = entryAbsDay(d, today);
  const signOn = absDay * 24 + d.signOn;
  const signOff = absDay * 24 + d.signOff + (d.signOff <= d.signOn ? 24 : 0);
  return { signOn, signOff };
}

export function trainingAt(t: TrainingDraft, today: number): LocalHours {
  return entryAbsDay(t, today) * 24 + t.at;
}

export function sleepHours(s: SleepDraft): number {
  if (s.bed === s.wake) return 0;
  return s.bed > s.wake ? 24 - s.bed + s.wake : s.wake - s.bed;
}

export function dutyHours(d: DutyDraft): number {
  return d.signOff <= d.signOn ? 24 - d.signOn + d.signOff : d.signOff - d.signOn;
}

/** Latest 15-minute clock slot at or before `now` on Today (`dayOffset === 0`). */
export function maxTodayHour(now: LocalHours): number {
  return Math.floor(hourOfDay(now) * 4) / 4;
}

/** Clamps a Today time entry (`dayOffset === 0`) so it cannot exceed `now`. */
export function clampHourForDay(hour: number, dayOffset: number, now: LocalHours): number {
  const norm = ((hour % 24) + 24) % 24;
  if (dayOffset !== 0) return norm;
  return Math.min(norm, maxTodayHour(now));
}

export function entryEndHour(
  kind: EntryKind,
  entry: SleepDraft | TrainingDraft | DutyDraft,
  today: number,
): LocalHours {
  if (kind === 'sleep') return sleepSpan(entry as SleepDraft, today).end;
  if (kind === 'training') return trainingAt(entry as TrainingDraft, today);
  return dutySpan(entry as DutyDraft, today).signOff;
}

/**
 * Hybrid lock policy (applied uniformly to Athlete and Duty):
 * - Locked once `edits >= MAX_ENTRY_EDITS` (2 saves), OR
 * - Locked once a past entry (`end <= now`) is older than 24 h (by end time or creation time).
 * Upcoming planned duty legs (`end > now`) stay editable until they complete.
 */
export function entryLockState(
  kind: EntryKind,
  entry: SleepDraft | TrainingDraft | DutyDraft,
  now: LocalHours,
  nowMs: number,
): { locked: boolean; reason: LockReason | null; remainingEdits: number } {
  const edits = entry.edits ?? 0;
  const remainingEdits = Math.max(0, MAX_ENTRY_EDITS - edits);
  if (edits >= MAX_ENTRY_EDITS) {
    return { locked: true, reason: 'edits', remainingEdits: 0 };
  }

  const today = dayIndex(now);
  const endHour = entryEndHour(kind, entry, today);
  if (endHour <= now) {
    if (now - endHour > ENTRY_LOCK_AGE_HOURS) {
      return { locked: true, reason: 'age', remainingEdits };
    }
    if (entry.createdAt != null && nowMs - entry.createdAt > ENTRY_LOCK_AGE_MS) {
      return { locked: true, reason: 'age', remainingEdits };
    }
  }

  return { locked: false, reason: null, remainingEdits };
}

let seq = 0;
export function makeEntryId(prefix: string): string {
  seq = (seq + 1) % 1_000_000;
  return `${prefix}-${Date.now().toString(36)}-${seq.toString(36)}`;
}

export function stampEntry<T extends EntryMeta & { day: number }>(
  prefix: string,
  entry: T,
  today: number,
  nowMs: number,
  isDefault = false,
): T {
  return {
    ...entry,
    id: entry.id ?? makeEntryId(prefix),
    dayIndex: entry.dayIndex ?? today + entry.day,
    createdAt: entry.createdAt ?? nowMs,
    edits: entry.edits ?? 0,
    isDefault: entry.isDefault ?? isDefault,
  };
}

export function materializeDraft(
  draft: ScheduleDraft,
  now: LocalHours,
  nowMs: number,
  isDefault = false,
): ScheduleDraft {
  const today = dayIndex(now);
  return {
    ...draft,
    sleeps: draft.sleeps.map((s) => stampEntry('s', s, today, nowMs, isDefault)),
    trainings: draft.trainings.map((t) => stampEntry('t', t, today, nowMs, isDefault)),
    duties: draft.duties.map((d) => stampEntry('d', d, today, nowMs, isDefault)),
  };
}

export function defaultNewSleep(now: LocalHours): SleepDraft {
  const maxH = maxTodayHour(now);
  if (maxH >= 1) return { day: 0, bed: maxH - 1, wake: maxH };
  return { day: -1, bed: 14, wake: 15 };
}

export function defaultNewTraining(now: LocalHours): TrainingDraft {
  const maxH = maxTodayHour(now);
  if (maxH >= 1) return { day: 0, at: maxH - 1, rpe: 7, durationMin: 60 };
  return { day: -1, at: 18, rpe: 7, durationMin: 60 };
}

export function defaultNewDuty(count: number): DutyDraft {
  return { day: 0, signOn: 22, signOff: 6, label: `Leg ${count + 1}` };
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
    .map((t) => ({ at: trainingAt(t, today), rpe: t.rpe, durationMin: t.durationMin }))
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

export function emptyDraft(): ScheduleDraft {
  return { sleeps: [], trainings: [], duties: [], plannedBedtime: null };
}

export function isUntouchedDefaultDraft(d: ScheduleDraft): boolean {
  return (
    d.sleeps.every((s) => Boolean(s.isDefault) && (s.edits ?? 0) === 0) &&
    d.trainings.every((tr) => Boolean(tr.isDefault) && (tr.edits ?? 0) === 0) &&
    d.duties.every((dy) => Boolean(dy.isDefault) && (dy.edits ?? 0) === 0)
  );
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
