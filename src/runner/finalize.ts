import { evaluateSession } from '@/core/evaluate';
import { PARAMS } from '@/core/params';
import type { Baseline } from '@/core/pvtAnalyzer';
import type { Timeline } from '@/core/pvtSchedule';
import type { SampleBuffer } from '@/core/telemetryAccumulator';
import type { RunRecord } from '@/core/types';
import type { CheckContext } from '@/state/context';
import { recordBaselineSession } from '@/storage/baselineStore';
import { newSessionId, saveSession, type SessionDevice } from '@/storage/sessionStore';

export interface FinalizeInput {
  ctx: CheckContext;
  timeline: Timeline;
  run: RunRecord;
  samples: SampleBuffer | null;
  expectedFps: number;
  baseline: Baseline;
  device: SessionDevice;
  source: 'live' | 'scripted';
  deep: boolean;
}

/** Scores a finished run, persists it, and feeds the device baseline. Returns the session id. */
export function finalizeSession(input: FinalizeInput): string {
  const { ctx } = input;
  const evaluation = evaluateSession({
    mode: ctx.mode,
    schedule: ctx.schedule,
    now: ctx.now,
    timeline: input.timeline,
    run: input.run,
    samples: input.samples,
    expectedFps: input.expectedFps,
    baselineMs: input.baseline.baseMs,
  });
  const f = evaluation.fusion;
  const id = newSessionId();
  saveSession({
    id,
    createdAt: Date.now(),
    clock: ctx.now,
    mode: ctx.mode,
    score: Math.round(f.score),
    band: f.band,
    source: input.source,
    presetId: ctx.preset?.id ?? null,
    cameraTrusted: f.cameraTrusted,
    deep: input.deep,
    schedule: ctx.schedule,
    scheduleScore: evaluation.assessment.score,
    reservoir: evaluation.assessment.reservoir,
    peakWindow: evaluation.peakWindow,
    riskWindow: evaluation.riskWindow,
    pvt: evaluation.pvt,
    ocular: evaluation.ocular,
    fusion: f,
    baseline: input.baseline,
    device: input.device,
  });

  const pvt = evaluation.pvt;
  if (input.source === 'live' && pvt.medianRtMs != null && pvt.validTrials >= PARAMS.pvt.minValidTrials) {
    recordBaselineSession(pvt.medianRtMs);
  }
  return id;
}
