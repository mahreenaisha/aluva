import { describe, expect, it } from 'vitest';

import { scheduleOutlook } from '../evaluate';
import {
  ENTRY_LOCK_AGE_MS,
  clampHourForDay,
  defaultDraft,
  defaultNewSleep,
  defaultNewTraining,
  draftToSchedule,
  emptyDraft,
  entryDayOffset,
  entryLockState,
  isUntouchedDefaultDraft,
  materializeDraft,
  maxTodayHour,
  nightTurnTemplate,
  sleepHours,
  sleepSpan,
} from '../scheduleDraft';

const TODAY = 20_000;
const at = (h: number) => TODAY * 24 + h;

describe('schedule drafts', () => {
  it('places overnight sleeps across midnight and day sleeps within the day', () => {
    expect(sleepSpan({ day: 0, bed: 23, wake: 7 }, TODAY)).toEqual({ start: at(-1), end: at(7) });
    expect(sleepSpan({ day: 0, bed: 8, wake: 14.5 }, TODAY)).toEqual({ start: at(8), end: at(14.5) });
    expect(sleepHours({ day: 0, bed: 23, wake: 7 })).toBe(8);
  });

  it('drops future sleep, truncates ongoing sleep and anchors planned bedtime after now', () => {
    const s = draftToSchedule(defaultDraft('athlete'), at(10));
    expect(s.sleeps).toHaveLength(3);
    expect(s.sleeps[2]!.end).toBe(at(7));
    expect(s.plannedBedtime).toBe(at(23));
    expect(s.trainings[0]!.at).toBe(at(-6));

    const early = draftToSchedule(defaultDraft('athlete'), at(5));
    expect(early.sleeps[2]!.end).toBe(at(5));
  });

  it('the default athlete draft is rested in the morning and has a peak window', () => {
    const morning = at(10);
    const outlook = scheduleOutlook(
      'athlete',
      draftToSchedule(defaultDraft('athlete'), morning),
      morning,
    );
    expect(outlook.assessment.score).toBeGreaterThanOrEqual(75);
    expect(outlook.peakWindow).not.toBeNull();
  });

  it('the night-turn template flags turn 3 as high microsleep risk', () => {
    const now = at(21.5);
    const outlook = scheduleOutlook('duty', draftToSchedule(nightTurnTemplate(), now), now);
    expect(outlook.riskWindow?.level).toBe('high');
    expect(outlook.riskWindow!.start).toBeGreaterThan(at(24));
  });

  it('clamps Today times to current time and picks non-future defaults', () => {
    const now = at(13.4); // 13:24 -> maxTodayHour = 13:15 (13.25)
    expect(maxTodayHour(now)).toBe(13.25);
    expect(clampHourForDay(18, 0, now)).toBe(13.25);
    expect(clampHourForDay(18, -1, now)).toBe(18);
    expect(defaultNewSleep(now)).toEqual({ day: 0, bed: 12.25, wake: 13.25 });
    expect(defaultNewTraining(now)).toEqual({ day: 0, at: 12.25, rpe: 7, durationMin: 60 });

    const midnight = at(0.3); // 00:18 -> falls back to Yesterday
    expect(defaultNewSleep(midnight).day).toBe(-1);
    expect(defaultNewTraining(midnight).day).toBe(-1);
  });

  it('keeps materialized entries anchored to their calendar dayIndex across days', () => {
    const nowMs = 1_700_000_000_000;
    const mat = materializeDraft(defaultDraft('athlete'), at(10), nowMs, true);
    const todaySleep = mat.sleeps[2]!;
    expect(todaySleep.dayIndex).toBe(TODAY);
    expect(entryDayOffset(todaySleep, TODAY)).toBe(0);
    expect(entryDayOffset(todaySleep, TODAY + 1)).toBe(-1);
    expect(sleepSpan(todaySleep, TODAY + 1)).toEqual({ start: at(-1), end: at(7) });
  });

  it('enforces hybrid 2-edit and 24-hour lock policy for all past entries while keeping upcoming duty legs editable', () => {
    const nowMs = 1_700_000_000_000;
    const now = at(14);
    const mat = materializeDraft(defaultDraft('athlete'), now, nowMs, true);

    // Past entries >24h old lock immediately—even unedited/default records from 2 days ago or yesterday morning.
    expect(entryLockState('sleep', mat.sleeps[0]!, now, nowMs)).toMatchObject({
      locked: true,
      reason: 'age',
    });
    expect(entryLockState('sleep', mat.sleeps[1]!, now, nowMs)).toMatchObject({
      locked: true,
      reason: 'age',
    });

    // Today's sleep (ended 7h ago) stays editable within 24h and up to 2 edits.
    const todaySleep = mat.sleeps[2]!;
    expect(entryLockState('sleep', todaySleep, now, nowMs).locked).toBe(false);
    expect(entryLockState('sleep', { ...todaySleep, edits: 2 }, now, nowMs)).toMatchObject({
      locked: true,
      reason: 'edits',
      remainingEdits: 0,
    });
    expect(
      entryLockState('sleep', todaySleep, now + 24, nowMs + ENTRY_LOCK_AGE_MS + 1),
    ).toMatchObject({ locked: true, reason: 'age' });

    // User-added entry older than 24 h locks immediately.
    const pastUser = { day: -2, dayIndex: TODAY - 2, bed: 23, wake: 7, createdAt: nowMs, edits: 0, isDefault: false };
    expect(entryLockState('sleep', pastUser, now, nowMs)).toMatchObject({ locked: true, reason: 'age' });

    // Today user entry allows 2 edits within 24 h.
    const todayUser = { day: 0, dayIndex: TODAY, bed: 12, wake: 13, createdAt: nowMs, edits: 1, isDefault: false };
    expect(entryLockState('sleep', todayUser, now, nowMs)).toEqual({
      locked: false,
      reason: null,
      remainingEdits: 1,
    });

    // Upcoming duty leg stays editable until completed even if created >24h earlier.
    const futureDuty = {
      day: 0,
      dayIndex: TODAY,
      signOn: 22,
      signOff: 6,
      createdAt: nowMs - ENTRY_LOCK_AGE_MS - 1000,
      edits: 0,
      isDefault: false,
    };
    expect(entryLockState('duty', futureDuty, now, nowMs).locked).toBe(false);
  });

  it('starts new schedules completely empty and identifies untouched default drafts', () => {
    const empty = emptyDraft();
    expect(empty).toEqual({ sleeps: [], trainings: [], duties: [], plannedBedtime: null });

    const mat = materializeDraft(defaultDraft('athlete'), at(10), 1_700_000_000_000, true);
    expect(isUntouchedDefaultDraft(mat)).toBe(true);
    expect(
      isUntouchedDefaultDraft({
        ...mat,
        sleeps: [{ ...mat.sleeps[0]!, edits: 1 }],
      }),
    ).toBe(false);

    const out = scheduleOutlook('athlete', draftToSchedule(empty, at(14)), at(14));
    expect(out.assessment.score).toBeNull();
    expect(out.assessment.curve).toEqual([]);
    expect(out.peakWindow).toBeNull();
  });
});
