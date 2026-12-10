import { describe, expect, it } from 'vitest';

import { dayIndex } from '@/core/clock';
import { buildDemoSeed } from '@/core/demoSeed';
import { scheduleOutlook } from '@/core/evaluate';
import { draftToSchedule } from '@/core/scheduleDraft';

describe('buildDemoSeed', () => {
  it.each([
    ['late night (03:00)', 20_400 * 24 + 3],
    ['morning (09:00)', 20_400 * 24 + 9],
    ['afternoon (15:30)', 20_400 * 24 + 15.5],
    ['evening (20:30)', 20_400 * 24 + 20.5],
  ])('builds clear Athlete Peak and Duty Risk curves inside the 24h chart at %s', (_label, now) => {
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

    // Visible Peak & Risk windows on the [now-6, now+18] chart.
    expect(athleteOutlook.peakWindow).not.toBeNull();
    expect(athleteOutlook.peakWindow!.meetsFloor).toBe(true);
    expect(athleteOutlook.peakWindow!.start).toBeLessThan(now + 18);

    expect(dutyOutlook.riskWindow).not.toBeNull();
    expect(dutyOutlook.riskWindow!.start).toBeLessThan(now + 18);

    // Dynamic range across the curve so neither screen shows a flat line.
    const athScores = athleteOutlook.assessment.curve.map((p) => p.score);
    const dutyScores = dutyOutlook.assessment.curve.map((p) => p.score);
    expect(Math.max(...athScores) - Math.min(...athScores)).toBeGreaterThan(20);
    expect(Math.max(...dutyScores) - Math.min(...dutyScores)).toBeGreaterThan(15);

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
