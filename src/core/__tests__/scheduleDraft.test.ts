import { describe, expect, it } from 'vitest';

import { scheduleOutlook } from '../evaluate';
import {
  defaultDraft,
  draftToSchedule,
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
});
