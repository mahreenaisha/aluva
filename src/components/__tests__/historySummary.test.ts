import { describe, expect, it } from 'vitest';

import type { SessionSummary } from '@/storage/sessionStore';

import { summarizeHistory } from '../historySummary';

function session(
  partial: Partial<SessionSummary> & Pick<SessionSummary, 'id' | 'clock' | 'score' | 'band'>,
): SessionSummary {
  return {
    createdAt: partial.clock,
    mode: 'athlete',
    source: 'live',
    presetId: null,
    cameraTrusted: true,
    deep: false,
    ...partial,
  };
}

const now = 10 * 24 + 16;

describe('summarizeHistory', () => {
  it('counts a day once, using the latest check', () => {
    const summary = summarizeHistory(
      [
        session({ id: 'later', clock: 10 * 24 + 18, score: 40, band: 'RED' }),
        session({ id: 'earlier', clock: 10 * 24 + 9, score: 80, band: 'GREEN' }),
        session({ id: 'yesterday', clock: 9 * 24 + 12, score: 70, band: 'AMBER' }),
      ],
      'athlete',
      now,
      7,
      false,
    );

    expect(summary.daysChecked).toBe(2);
    expect(summary.redDays).toBe(1);
    expect(summary.average).toBe(55);
    expect(summary.daily[6]).toBe(40);
    expect(summary.daily[5]).toBe(70);
    expect(summary.days[6]).toEqual({ day: 10, score: 40, band: 'RED' });
    expect(summary.days[5]).toEqual({ day: 9, score: 70, band: 'AMBER' });
    expect(summary.markIndex).toBe(6);
    expect(summary.markBand).toBe('RED');
    expect(summary.sessions.map((s) => s.id)).toEqual(['later', 'earlier', 'yesterday']);
  });

  it('leaves out the other mode and scripted demos', () => {
    const summary = summarizeHistory(
      [
        session({ id: 'duty', clock: 10 * 24 + 8, score: 20, band: 'RED', mode: 'duty' }),
        session({
          id: 'demo',
          clock: 10 * 24 + 8,
          score: 10,
          band: 'RED',
          source: 'scripted',
          presetId: 'rested-athlete',
        }),
      ],
      'athlete',
      now,
      7,
      false,
    );
    expect(summary.daysChecked).toBe(0);
    expect(summary.redDays).toBe(0);
    expect(summary.average).toBeNull();
  });

  it('keeps the newest check when two checks on the same day share the same clock', () => {
    const summary = summarizeHistory(
      [
        session({ id: 'newer', clock: 10 * 24 + 16.5, createdAt: 2000, score: 89, band: 'GREEN' }),
        session({ id: 'older', clock: 10 * 24 + 16.5, createdAt: 1000, score: 42, band: 'RED' }),
      ],
      'athlete',
      now,
      7,
      false,
    );

    expect(summary.daysChecked).toBe(1);
    expect(summary.redDays).toBe(0);
    expect(summary.average).toBe(89);
    expect(summary.daily[6]).toBe(89);
    expect(summary.markBand).toBe('GREEN');
  });

  it('lists every same-day live check and charts the newest', () => {
    const summary = summarizeHistory(
      [
        session({ id: 'third', clock: 10 * 24 + 18, createdAt: 3000, score: 91, band: 'GREEN', deep: true }),
        session({ id: 'second', clock: 10 * 24 + 12, createdAt: 2000, score: 70, band: 'AMBER', deep: true }),
        session({ id: 'first', clock: 10 * 24 + 8, createdAt: 1000, score: 40, band: 'RED', deep: true }),
      ],
      'athlete',
      now,
      7,
      false,
    );

    expect(summary.sessions.map((s) => s.id)).toEqual(['third', 'second', 'first']);
    expect(summary.daysChecked).toBe(1);
    expect(summary.daily[6]).toBe(91);
    expect(summary.days[6]).toEqual({ day: 10, score: 91, band: 'GREEN' });
  });

  it('keeps a live check that was started from a preset when demos are hidden', () => {
    const summary = summarizeHistory(
      [
        session({
          id: 'live-preset',
          clock: 10 * 24 + 11,
          score: 64,
          band: 'AMBER',
          source: 'live',
          presetId: 'rested-athlete',
        }),
        session({
          id: 'scripted',
          clock: 10 * 24 + 11,
          score: 10,
          band: 'RED',
          source: 'scripted',
          presetId: 'rested-athlete',
        }),
      ],
      'athlete',
      now,
      7,
      false,
    );

    expect(summary.sessions.map((s) => s.id)).toEqual(['live-preset']);
    expect(summary.daily[6]).toBe(64);
  });
});
