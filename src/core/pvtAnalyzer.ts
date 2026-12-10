import { PARAMS } from './params';
import { clampScore, iqr, mean, median } from './stats';
import type { PvtResult, RunRecord } from './types';

export interface Baseline {
  baseMs: number;
  sessions: number;
  calibrating: boolean;
}

/**
 * Device-specific prior: slower device classes have more touch/display latency,
 * so the cold-start prior is shifted to avoid penalising budget phones.
 */
export function priorForTier(tier: 'A' | 'B' | 'C' | 'D'): number {
  const base = PARAMS.pvt.populationBaseMs;
  return tier === 'A' ? base : tier === 'B' ? base + 25 : base + 50;
}

/**
 * Reference speed is the median of the faster half of recent checks, then
 * clamped at the device prior. A week of tired-but-legal sessions cannot
 * redefine normal, and deliberately slow runs cannot raise the lapse bar.
 */
function freshReference(sessionMedians: readonly number[]): number {
  const sorted = [...sessionMedians].sort((a, b) => a - b);
  const keep = Math.max(1, Math.ceil(sorted.length / 2));
  return median(sorted.slice(0, keep))!;
}

export function computeBaseline(sessionMedians: readonly number[], priorMs: number): Baseline {
  const n = sessionMedians.length;
  const need = PARAMS.pvt.baselineMinSessions;
  if (n === 0) return { baseMs: priorMs, sessions: 0, calibrating: true };
  const personal = Math.min(freshReference(sessionMedians), priorMs);
  if (n >= need) return { baseMs: personal, sessions: n, calibrating: false };
  return { baseMs: (priorMs * (need - n) + personal * n) / need, sessions: n, calibrating: true };
}

/** Rejects erratic, lapsed, or deliberately slow runs from polluting the personal baseline. */
export function isBaselineEligible(pvt: PvtResult, priorMs: number): boolean {
  const P = PARAMS.pvt;
  if (pvt.validTrials < P.minValidTrials || pvt.medianRtMs == null) return false;
  if (pvt.lapses > P.baselineMaxLapses) return false;
  if (pvt.medianRtMs > priorMs + P.baselineMaxAbovePriorMs) return false;
  const spread = iqr(pvt.rts);
  return spread != null && spread <= P.baselineMaxIqrMs;
}

export function lapseThreshold(baseMs: number): number {
  return Math.max(PARAMS.pvt.lapseFloorMs, baseMs + PARAMS.pvt.lapseOverBaseMs);
}

export function analyzePvt(run: RunRecord, baseMs: number): PvtResult {
  const P = PARAMS.pvt;
  const lapseAt = lapseThreshold(baseMs);
  const rts: number[] = [];
  let lapses = 0;
  let falseStarts = run.falseStartTaps.length;
  let commissions = 0;
  let omissions = 0;

  for (const trial of run.trials) {
    if (trial.kind === 'pvt') {
      if (trial.responseMs == null) {
        lapses++;
        continue;
      }
      const rt = trial.responseMs - trial.onsetMs;
      if (rt < P.falseStartMs) {
        falseStarts++;
        continue;
      }
      if (rt > lapseAt) {
        // Lapses are a count. Keeping them in the median would charge the same tap twice.
        lapses++;
        continue;
      }
      rts.push(rt);
    } else if (trial.kind === 'nogo') {
      if (trial.responseMs != null) commissions++;
    } else if (trial.responseMs == null) {
      omissions++;
    } else if (trial.responseMs - trial.onsetMs < P.falseStartMs) {
      falseStarts++;
    }
  }

  const medianRtMs = median(rts);
  const deltaRtMs = medianRtMs == null ? 0 : medianRtMs - baseMs;
  const slowingMs = Math.max(0, deltaRtMs - P.slowingDeadbandMs);
  const S = PARAMS.scoring.pvt;
  const score = clampScore(
    100 -
      S.perMsSlowing * slowingMs -
      S.perLapse * lapses -
      S.perCommission * commissions -
      S.perFalseStart * falseStarts -
      S.perOmission * omissions,
  );

  return {
    validTrials: rts.length,
    medianRtMs,
    meanRtMs: mean(rts),
    baseMs,
    deltaRtMs,
    lapses,
    falseStarts,
    commissions,
    omissions,
    rts,
    score,
  };
}
