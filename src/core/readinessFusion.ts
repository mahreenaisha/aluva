import { PARAMS } from './params';
import { clampScore } from './stats';
import type { Band, FusionResult, IdentityStatus, Mode, OcularResult, OverrideReason, PvtResult } from './types';

export function bandFor(score: number): Band {
  const { green, amber } = PARAMS.fusion.bands;
  return score >= green ? 'GREEN' : score >= amber ? 'AMBER' : 'RED';
}

export interface FusionInput {
  mode: Mode;
  /** Null when no sleep has been logged. That channel is left out of the score. */
  scheduleScore: number | null;
  pvt: PvtResult;
  ocular: OcularResult | null;
  identityStatus?: IdentityStatus;
}

export function fuseReadiness({
  mode,
  scheduleScore,
  pvt,
  ocular,
  identityStatus = 'not_checked',
}: FusionInput): FusionResult {
  const F = PARAMS.fusion;
  const wCam = ocular?.wCam ?? 0;
  const livenessFailed = ocular?.liveness === 'failed';
  const identityMismatch = mode === 'duty' && identityStatus === 'mismatch';
  const cameraTrusted = ocular != null && wCam >= F.camConfidenceMin && !livenessFailed && !identityMismatch;

  const scheduleKnown = scheduleScore != null;
  const baseWeights = cameraTrusted
    ? { ...F.withCamera }
    : { schedule: F.withoutCamera.schedule, pvt: F.withoutCamera.pvt, ocular: 0 };
  // A handful of taps is a noisy estimate. Shrink its weight and give the rest to schedule.
  const informative = pvt.validTrials + pvt.lapses;
  const pvtAdequacy = Math.min(1, informative / PARAMS.pvt.minValidTrials);
  let weights = {
    schedule: baseWeights.schedule + baseWeights.pvt * (1 - pvtAdequacy),
    pvt: baseWeights.pvt * pvtAdequacy,
    ocular: baseWeights.ocular,
  };
  if (!scheduleKnown) {
    const scheduleShare = weights.schedule;
    const rest = weights.pvt + weights.ocular;
    weights =
      rest <= 0
        ? { schedule: 0, pvt: 1, ocular: 0 }
        : {
            schedule: 0,
            pvt: weights.pvt + scheduleShare * (weights.pvt / rest),
            ocular: weights.ocular + scheduleShare * (weights.ocular / rest),
          };
  }
  let score = clampScore(
    weights.schedule * (scheduleScore ?? 0) +
      weights.pvt * pvt.score +
      weights.ocular * (cameraTrusted ? ocular!.score : 0),
  );
  let band = bandFor(score);

  // Acute CNS signals. Duty mode treats any of them as a hard Red. Athlete mode
  // forces Red only when the signal is severe or a second channel agrees, so one
  // long blink or a short noisy reaction test cannot order a deload by itself.
  const acute: OverrideReason[] = [];
  if (cameraTrusted && ocular!.microsleeps >= F.hardRed.microsleeps) acute.push('microsleep');
  if (cameraTrusted && ocular!.perclos >= F.hardRed.perclos) acute.push('perclos');
  if (pvt.lapses >= F.hardRed.lapses) acute.push('lapses');

  const overrides: OverrideReason[] = [];
  let athleteGuarded = false;
  if (mode === 'duty') {
    if (livenessFailed) overrides.push('liveness');
    if (identityMismatch) overrides.push('identity');
    overrides.push(...acute);
    if (overrides.length > 0) {
      band = 'RED';
      score = Math.min(score, F.bands.amber - 1);
    }
  } else if (acute.length > 0) {
    const severe =
      (cameraTrusted && ocular!.microsleeps >= F.athleteSevere.microsleeps) ||
      (cameraTrusted && ocular!.perclos >= F.athleteSevere.perclos) ||
      pvt.lapses >= F.athleteSevere.lapses;
    const channels =
      (acute.includes('microsleep') || acute.includes('perclos') ? 1 : 0) +
      (acute.includes('lapses') ? 1 : 0) +
      (scheduleKnown && scheduleScore < F.bands.amber ? 1 : 0);
    overrides.push(...acute);
    if (severe || channels >= 2) {
      band = 'RED';
      score = Math.min(score, F.bands.amber - 1);
    } else {
      athleteGuarded = true;
      if (band === 'GREEN') {
        band = 'AMBER';
        score = Math.min(score, F.bands.green - 1);
      }
    }
  }

  // Duty mode needs verified camera + liveness evidence to clear someone as FIT.
  let dutyCapped = false;
  let dutyCapReason: FusionResult['dutyCapReason'];
  if (mode === 'duty' && band === 'GREEN') {
    if (!cameraTrusted) dutyCapReason = 'camera';
    else if (ocular!.liveness !== 'passed') dutyCapReason = 'liveness';
    if (dutyCapReason) {
      dutyCapped = true;
      band = 'AMBER';
      score = Math.min(score, F.bands.green - 1);
    }
  }

  return {
    score: Math.round(score),
    band,
    subScores: {
      schedule: scheduleKnown ? Math.round(scheduleScore) : null,
      pvt: Math.round(pvt.score),
      ocular: ocular ? Math.round(ocular.score) : null,
    },
    weights,
    cameraTrusted,
    overrides,
    athleteGuarded,
    pvtAdequacy,
    dutyCapped,
    dutyCapReason,
    identityStatus,
  };
}
