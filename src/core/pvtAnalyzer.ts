import { PARAMS } from './params';
import { clampScore, mean, median } from './stats';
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
 * Rolling personal baseline from the median RTs of recent sessions on this device.
 * Below the minimum session count, it is blended with the prior.
 */
export function computeBaseline(sessionMedians: readonly number[], priorMs: number): Baseline {
  const n = sessionMedians.length;
  const need = PARAMS.pvt.baselineMinSessions;
  if (n === 0) return { baseMs: priorMs, sessions: 0, calibrating: true };
  const personal = median(sessionMedians)!;
  if (n >= need) return { baseMs: personal, sessions: n, calibrating: false };
  return { baseMs: (priorMs * (need - n) + personal * n) / need, sessions: n, calibrating: true };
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
      rts.push(rt);
      if (rt > lapseAt) lapses++;
    } else if (trial.kind === 'nogo') {
      if (trial.responseMs != null) commissions++;
    } else if (trial.responseMs == null) {
      omissions++;
    }
  }

  const medianRtMs = median(rts);
  const deltaRtMs = medianRtMs == null ? 0 : medianRtMs - baseMs;
  const S = PARAMS.scoring.pvt;
  const score = clampScore(
    100 -
      S.perMsSlowing * Math.max(0, deltaRtMs) -
      S.perLapse * lapses -
      S.perCommission * commissions -
      S.perFalseStart * falseStarts,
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
