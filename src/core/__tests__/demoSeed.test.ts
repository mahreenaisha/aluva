import { describe, expect, it } from 'vitest';

import { dayIndex } from '@/core/clock';
import { buildDemoSeed } from '@/core/demoSeed';
import { scheduleOutlook } from '@/core/evaluate';
import { draftToSchedule } from '@/core/scheduleDraft';

describe('buildDemoSeed', () => {
  it.each([
    ['early morning', 20_400 * 24 + 2.5],
    ['afternoon', 20_400 * 24 + 16.5],
    ['late evening', 20_400 * 24 + 22.5],
  ])('builds valid Athlete and Duty schedules and 6-day history at %s', (_label, now) => {
    const today = dayIndex(now);
    const seed = buildDemoSeed(now, 1_700_000_000_000);

    const athleteSchedule = draftToSchedule(seed.drafts.athlete, now);
    const dutySchedule = draftToSchedule(seed.drafts.duty, now);
    expect(athleteSchedule.sleeps.length).toBeGreaterThanOrEqual(2);
    expect(dutySchedule.sleeps.length).toBeGreaterThanOrEqual(2);
    expect(dutySchedule.duties.length).toBeGreaterThanOrEqual(2);

    const athleteOutlook = scheduleOutlook('athlete', athleteSchedule, now);
    const dutyOutlook = scheduleOutlook('duty', dutySchedule, now);
    expect(athleteOutlook.assessment.score).not.toBeNull();
    expect(dutyOutlook.assessment.score).not.toBeNull();

    const athSessions = seed.sessions.filter((s) => s.mode === 'athlete');
    const dutySessions = seed.sessions.filter((s) => s.mode === 'duty');
    expect(athSessions).toHaveLength(6);
    expect(dutySessions).toHaveLength(6);

    expect(athSessions.some((s) => dayIndex(s.clock) === today)).toBe(true);
    expect(dutySessions.some((s) => dayIndex(s.clock) === today)).toBe(true);

    const allBands = new Set(seed.sessions.map((s) => s.band));
    expect(allBands.has('GREEN')).toBe(true);
    expect(allBands.has('AMBER')).toBe(true);
    expect(allBands.has('RED')).toBe(true);
  });
});
