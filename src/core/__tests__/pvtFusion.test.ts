import { describe, expect, it } from 'vitest';
import { analyzePvt, computeBaseline, isBaselineEligible, lapseThreshold, priorForTier } from '../pvtAnalyzer';
import { createTrialPlan, DEEP_TIMELINE } from '../pvtSchedule';
import { bandFor, fuseReadiness } from '../readinessFusion';
import type { OcularResult, PvtResult, RunRecord, TrialRecord } from '../types';

const pvtTrials = (rts: (number | null)[]): TrialRecord[] =>
  rts.map((rt, i) => ({ kind: 'pvt', onsetMs: 6000 + i * 2500, responseMs: rt == null ? null : 6000 + i * 2500 + rt }));

const run = (trials: TrialRecord[], falseStartTaps: number[] = []): RunRecord => ({
  durationMs: 60_000,
  trials,
  falseStartTaps,
  jumps: [],
});

describe('trial plan', () => {
  it('is deterministic for a seed', () => {
    expect(createTrialPlan(7)).toEqual(createTrialPlan(7));
    expect(createTrialPlan(7).isis).not.toEqual(createTrialPlan(8).isis);
  });

  it('keeps ISIs within 1200-3800 ms', () => {
    for (const isi of createTrialPlan(42).isis) {
      expect(isi).toBeGreaterThanOrEqual(1200);
      expect(isi).toBeLessThanOrEqual(3800);
    }
  });

  it('fills the 10 s finale with corner jumps including a No-Go decoy', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const plan = createTrialPlan(seed);
      expect(plan.targets.length).toBeGreaterThanOrEqual(5);
      expect(plan.targets.some((t) => t.noGo)).toBe(true);
      for (const t of plan.targets) {
        expect(t.onsetMs).toBeGreaterThanOrEqual(50_000);
        expect(t.onsetMs + 900).toBeLessThanOrEqual(60_000);
      }
    }
  });

  it('supports the 3-minute deep retest', () => {
    const plan = createTrialPlan(3, DEEP_TIMELINE);
    expect(plan.targets[0]!.onsetMs).toBeGreaterThanOrEqual(170_000);
    expect(plan.isis.length).toBeGreaterThan(100);
  });
});

describe('baseline', () => {
  it('starts from the device-tier prior', () => {
    expect(computeBaseline([], priorForTier('C'))).toEqual({ baseMs: 350, sessions: 0, calibrating: true });
  });

  it('blends towards personal median before 3 sessions', () => {
    const b = computeBaseline([240], 300);
    expect(b.baseMs).toBe(280);
    expect(b.calibrating).toBe(true);
  });

  it('uses the faster half once calibrated, so a tired week cannot become normal', () => {
    expect(computeBaseline([250, 260, 300, 270], 300)).toEqual({ baseMs: 255, sessions: 4, calibrating: false });
    expect(computeBaseline([230, 240, 310, 320], 350).baseMs).toBe(235);
  });

  it('clamps personal baseline upward at the device-tier prior to prevent sandbagging', () => {
    expect(computeBaseline([410, 420, 430], 300)).toEqual({ baseMs: 300, sessions: 3, calibrating: false });
  });

  it('rejects erratic, lapsed, or deliberately slow runs from baseline updates', () => {
    const clean = analyzePvt(run(pvtTrials([255, 260, 265, 270, 258, 262, 268, 264])), 300);
    expect(isBaselineEligible(clean, 300)).toBe(true);

    const tooSlow = analyzePvt(run(pvtTrials([390, 395, 400, 405, 410, 415, 420, 425])), 300);
    expect(isBaselineEligible(tooSlow, 300)).toBe(false);

    const highIqr = analyzePvt(run(pvtTrials([210, 215, 220, 225, 420, 430, 440, 450])), 300);
    expect(isBaselineEligible(highIqr, 300)).toBe(false);

    const lapsed = analyzePvt(run(pvtTrials([250, 255, 260, 265, 252, 258, 262, 264, null, null, null, null])), 300);
    expect(isBaselineEligible(lapsed, 300)).toBe(false);

    const twoLapses = analyzePvt(run(pvtTrials([250, 255, 260, 265, 252, 258, 262, 264, null, null])), 300);
    expect(twoLapses.lapses).toBe(2);
    expect(isBaselineEligible(twoLapses, 300)).toBe(false);
  });

  it('lapse threshold is max(500, base + 180)', () => {
    expect(lapseThreshold(280)).toBe(500);
    expect(lapseThreshold(360)).toBe(540);
  });
});

describe('PVT analysis', () => {
  it('scores a fast clean run at 100', () => {
    const r = analyzePvt(run(pvtTrials([260, 270, 280, 250, 265, 275, 255, 262, 271, 268])), 280);
    expect(r.score).toBe(100);
    expect(r.lapses).toBe(0);
  });

  it('penalises slowing, lapses, false starts and commissions', () => {
    const trials = [
      ...pvtTrials([340, 350, 360, 620, null, 80, 345, 355, 330, 338]),
      { kind: 'nogo' as const, onsetMs: 52_000, responseMs: 52_380 },
      { kind: 'go' as const, onsetMs: 54_000, responseMs: null },
    ];
    const r = analyzePvt(run(trials, [12_000]), 280);
    expect(r.lapses).toBe(2);
    expect(r.falseStarts).toBe(2);
    expect(r.commissions).toBe(1);
    expect(r.omissions).toBe(1);
    expect(r.medianRtMs).toBe(345);
    // Lapse (620) is excluded from the median. Slowing above the 30 ms deadband:
    // 100 - 0.6*(65-30) - 12*2 - 10 - 5*2 - 8*1 omission
    expect(r.score).toBeCloseTo(27, 5);
  });

  it('ignores slowing inside the 30 ms noise floor', () => {
    const inside = analyzePvt(run(pvtTrials([305, 310, 308, 312, 306, 309, 311, 307])), 280);
    expect(inside.deltaRtMs).toBeGreaterThan(0);
    expect(inside.deltaRtMs).toBeLessThanOrEqual(30);
    expect(inside.score).toBe(100);

    const outside = analyzePvt(run(pvtTrials([330, 330, 330, 330, 330, 330, 330, 330])), 280);
    expect(outside.score).toBeCloseTo(100 - 0.6 * (50 - 30), 5);
  });

  it('does not let one lapse pull the speed median', () => {
    const clean = analyzePvt(run(pvtTrials([280, 280, 280, 280, 280, 280, 280, 280])), 280);
    const oneLapse = analyzePvt(run(pvtTrials([280, 280, 280, 280, 280, 280, 280, 700])), 280);
    expect(oneLapse.medianRtMs).toBe(clean.medianRtMs);
    expect(oneLapse.lapses).toBe(1);
    expect(oneLapse.score).toBe(88);
  });
});

const pvt = (score: number, lapses = 0): PvtResult => ({
  validTrials: 15,
  medianRtMs: 280,
  meanRtMs: 285,
  baseMs: 280,
  deltaRtMs: 0,
  lapses,
  falseStarts: 0,
  commissions: 0,
  omissions: 0,
  rts: [],
  score,
});

const ocular = (over: Partial<OcularResult> = {}): OcularResult => ({
  totalFrames: 1800,
  validFrames: 1750,
  expectedFrames: 1800,
  wCam: 0.97,
  earOpen: 0.3,
  perclos: 3,
  blinks: 14,
  sluggishBlinks: 0,
  meanBlinkMs: 150,
  microsleeps: 0,
  microsleepEvents: [],
  headNods: 0,
  gazeLatencyMs: 220,
  rGaze: 0.9,
  jumpsAnalysed: 6,
  liveness: 'passed',
  score: 100,
  ...over,
});

describe('fusion', () => {
  it('bands at 75 and 50', () => {
    expect(bandFor(75)).toBe('GREEN');
    expect(bandFor(74.9)).toBe('AMBER');
    expect(bandFor(50)).toBe('AMBER');
    expect(bandFor(49)).toBe('RED');
  });

  it('uses 35/35/30 weights with good camera tracking', () => {
    const f = fuseReadiness({ mode: 'athlete', scheduleScore: 80, pvt: pvt(90), ocular: ocular({ score: 70 }) });
    expect(f.cameraTrusted).toBe(true);
    expect(f.score).toBe(Math.round(0.35 * 80 + 0.35 * 90 + 0.3 * 70));
  });

  it('falls back to 45/55 when camera confidence is low', () => {
    const f = fuseReadiness({ mode: 'athlete', scheduleScore: 80, pvt: pvt(90), ocular: ocular({ wCam: 0.4 }) });
    expect(f.cameraTrusted).toBe(false);
    expect(f.weights.ocular).toBe(0);
    expect(f.score).toBe(Math.round(0.45 * 80 + 0.55 * 90));
  });

  it('holds an athlete at Amber for one microsleep when the other checks are fresh', () => {
    const f = fuseReadiness({
      mode: 'athlete',
      scheduleScore: 95,
      pvt: pvt(100),
      ocular: ocular({ microsleeps: 1, score: 65 }),
    });
    expect(f.band).toBe('AMBER');
    expect(f.athleteGuarded).toBe(true);
    expect(f.overrides).toContain('microsleep');
    expect(f.score).toBeLessThanOrEqual(74);
    expect(f.score).toBeGreaterThanOrEqual(50);
  });

  it('still forces RED for a duty microsleep', () => {
    const f = fuseReadiness({
      mode: 'duty',
      scheduleScore: 95,
      pvt: pvt(100),
      ocular: ocular({ microsleeps: 1, score: 65 }),
    });
    expect(f.band).toBe('RED');
    expect(f.athleteGuarded).toBe(false);
    expect(f.score).toBeLessThanOrEqual(49);
  });

  it('forces athlete RED when two channels agree, or one signal is severe', () => {
    const agreed = fuseReadiness({
      mode: 'athlete',
      scheduleScore: 95,
      pvt: pvt(60, 4),
      ocular: ocular({ microsleeps: 1, score: 65 }),
    });
    expect(agreed.band).toBe('RED');
    expect(agreed.athleteGuarded).toBe(false);

    const severe = fuseReadiness({
      mode: 'athlete',
      scheduleScore: 95,
      pvt: pvt(100),
      ocular: ocular({ microsleeps: 2, score: 30 }),
    });
    expect(severe.band).toBe('RED');

    const manyLapses = fuseReadiness({
      mode: 'athlete',
      scheduleScore: 95,
      pvt: pvt(40, 6),
      ocular: null,
    });
    expect(manyLapses.band).toBe('RED');
  });

  it('does not force athlete RED on PERCLOS or 4 lapses alone', () => {
    expect(
      fuseReadiness({ mode: 'athlete', scheduleScore: 95, pvt: pvt(100), ocular: ocular({ perclos: 16 }) }).band,
    ).toBe('AMBER');
    expect(fuseReadiness({ mode: 'athlete', scheduleScore: 95, pvt: pvt(60, 4), ocular: null }).band).toBe('AMBER');
    expect(fuseReadiness({ mode: 'duty', scheduleScore: 95, pvt: pvt(60, 4), ocular: null }).band).toBe('RED');
  });

  it('down-weights a short reaction sample so a few lucky taps cannot hide a bad schedule', () => {
    const thin = pvt(100);
    const f = fuseReadiness({
      mode: 'athlete',
      scheduleScore: 40,
      pvt: { ...thin, validTrials: 4, lapses: 0 },
      ocular: null,
    });
    expect(f.pvtAdequacy).toBe(0.5);
    expect(f.weights.pvt).toBeCloseTo(0.55 * 0.5);
    expect(f.weights.schedule).toBeCloseTo(0.45 + 0.55 * 0.5);
    expect(f.score).toBe(Math.round(0.725 * 40 + 0.275 * 100));
    expect(f.score).toBeLessThan(Math.round(0.45 * 40 + 0.55 * 100));
  });

  it('caps duty mode at CAUTION without trusted camera evidence', () => {
    const f = fuseReadiness({ mode: 'duty', scheduleScore: 95, pvt: pvt(100), ocular: null });
    expect(f.band).toBe('AMBER');
    expect(f.dutyCapped).toBe(true);
    expect(f.dutyCapReason).toBe('camera');
  });

  it('forces RED in duty mode and distrusts camera when liveness fails', () => {
    const f = fuseReadiness({ mode: 'duty', scheduleScore: 95, pvt: pvt(100), ocular: ocular({ liveness: 'failed' }) });
    expect(f.cameraTrusted).toBe(false);
    expect(f.band).toBe('RED');
    expect(f.overrides).toContain('liveness');
    expect(f.score).toBeLessThanOrEqual(49);
  });

  it('caps duty mode at CAUTION when liveness was not verified', () => {
    const f = fuseReadiness({ mode: 'duty', scheduleScore: 95, pvt: pvt(100), ocular: ocular({ liveness: 'not_checked' }) });
    expect(f.band).toBe('AMBER');
    expect(f.dutyCapped).toBe(true);
    expect(f.dutyCapReason).toBe('liveness');
  });

  it('distrusts camera in athlete mode when liveness fails without forcing RED', () => {
    const f = fuseReadiness({ mode: 'athlete', scheduleScore: 95, pvt: pvt(100), ocular: ocular({ liveness: 'failed', score: 30 }) });
    expect(f.cameraTrusted).toBe(false);
    expect(f.band).toBe('GREEN');
  });

  it('forces RED in duty mode when face identity mismatches, while keeping athlete mode unpenalized', () => {
    const duty = fuseReadiness({
      mode: 'duty',
      scheduleScore: 95,
      pvt: pvt(100),
      ocular: ocular(),
      identityStatus: 'mismatch',
    });
    expect(duty.cameraTrusted).toBe(false);
    expect(duty.band).toBe('RED');
    expect(duty.overrides).toContain('identity');
    expect(duty.score).toBeLessThanOrEqual(49);

    const athlete = fuseReadiness({
      mode: 'athlete',
      scheduleScore: 95,
      pvt: pvt(100),
      ocular: ocular(),
      identityStatus: 'mismatch',
    });
    expect(athlete.cameraTrusted).toBe(true);
    expect(athlete.band).toBe('GREEN');
  });

  it('athlete mode is never capped for missing camera', () => {
    const f = fuseReadiness({ mode: 'athlete', scheduleScore: 95, pvt: pvt(100), ocular: null });
    expect(f.band).toBe('GREEN');
  });

  it('does not pin the score when no sleep is logged', () => {
    const slow = fuseReadiness({ mode: 'athlete', scheduleScore: null, pvt: pvt(40), ocular: null });
    const fast = fuseReadiness({ mode: 'athlete', scheduleScore: null, pvt: pvt(90), ocular: null });
    const pinned = fuseReadiness({ mode: 'athlete', scheduleScore: 34, pvt: pvt(90), ocular: null });
    expect(slow.subScores.schedule).toBeNull();
    expect(slow.weights.schedule).toBe(0);
    expect(fast.weights.schedule).toBe(0);
    expect(slow.score).toBe(40);
    expect(fast.score).toBe(90);
    expect(fast.score).not.toBe(slow.score);
    expect(fast.score).not.toBe(pinned.score);
  });
});
