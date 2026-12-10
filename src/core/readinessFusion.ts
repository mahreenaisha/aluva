import { PARAMS } from './params';
import { clampScore } from './stats';
import type { Band, FusionResult, IdentityStatus, Mode, OcularResult, OverrideReason, PvtResult } from './types';

export function bandFor(score: number): Band {
  const { green, amber } = PARAMS.fusion.bands;
  return score >= green ? 'GREEN' : score >= amber ? 'AMBER' : 'RED';
}

export interface FusionInput {
  mode: Mode;
  scheduleScore: number;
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

  const weights = cameraTrusted
    ? { ...F.withCamera }
    : { schedule: F.withoutCamera.schedule, pvt: F.withoutCamera.pvt, ocular: 0 };
  let score = clampScore(
    weights.schedule * scheduleScore +
      weights.pvt * pvt.score +
      weights.ocular * (cameraTrusted ? ocular!.score : 0),
  );
  let band = bandFor(score);

  // Hard safety overrides: acute CNS failure (or failed liveness/identity in Duty mode) forces Red.
  const overrides: OverrideReason[] = [];
  if (cameraTrusted && ocular!.microsleeps >= F.hardRed.microsleeps) overrides.push('microsleep');
  if (cameraTrusted && ocular!.perclos >= F.hardRed.perclos) overrides.push('perclos');
  if (pvt.lapses >= F.hardRed.lapses) overrides.push('lapses');
  if (mode === 'duty' && livenessFailed) overrides.push('liveness');
  if (identityMismatch) overrides.push('identity');
  if (overrides.length > 0) {
    band = 'RED';
    score = Math.min(score, F.bands.amber - 1);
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
      schedule: Math.round(scheduleScore),
      pvt: Math.round(pvt.score),
      ocular: ocular ? Math.round(ocular.score) : null,
    },
    weights,
    cameraTrusted,
    overrides,
    dutyCapped,
    dutyCapReason,
    identityStatus,
  };
}
