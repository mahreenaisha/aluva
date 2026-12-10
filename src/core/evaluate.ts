import { assessSchedule, buildTrace } from './circadianEngine';
import { findMicrosleepRiskWindow, findPeakWindow, type PeakWindow, type RiskWindow } from './peakWindow';
import { prescriptionFor, type Prescription } from './prescriptions';
import { analyzePvt } from './pvtAnalyzer';
import type { Timeline } from './pvtSchedule';
import { fuseReadiness } from './readinessFusion';
import { analyzeOcular, type SampleBuffer } from './telemetryAccumulator';
import type {
  FusionResult,
  IdentityStatus,
  LocalHours,
  Mode,
  OcularResult,
  PvtResult,
  RunRecord,
  Schedule,
  ScheduleAssessment,
} from './types';

export interface Outlook {
  assessment: ScheduleAssessment;
  peakWindow: PeakWindow | null;
  riskWindow: RiskWindow | null;
}

/** Schedule-only view used on the home screen before any test is run. */
export function scheduleOutlook(mode: Mode, schedule: Schedule, now: LocalHours): Outlook {
  const assessment = assessSchedule(schedule, now, mode);
  if (assessment.score == null) {
    return { assessment, peakWindow: null, riskWindow: null };
  }
  const trace = buildTrace(schedule, now, undefined, mode);
  return {
    assessment,
    peakWindow: mode === 'athlete' ? findPeakWindow(trace, now) : null,
    riskWindow: mode === 'duty' ? findMicrosleepRiskWindow(trace, schedule.duties, now) : null,
  };
}

export interface EvaluateInput {
  mode: Mode;
  schedule: Schedule;
  now: LocalHours;
  timeline: Timeline;
  run: RunRecord;
  /** Null when the camera was unavailable or skipped. */
  samples: SampleBuffer | null;
  expectedFps: number;
  baselineMs: number;
  identityStatus?: IdentityStatus;
}

export interface Evaluation extends Outlook {
  pvt: PvtResult;
  ocular: OcularResult | null;
  fusion: FusionResult;
  prescription: Prescription;
}

export function evaluateSession(input: EvaluateInput): Evaluation {
  const outlook = scheduleOutlook(input.mode, input.schedule, input.now);
  const pvt = analyzePvt(input.run, input.baselineMs);
  const ocular = input.samples
    ? analyzeOcular(input.samples, {
        calibrationEndMs: input.timeline.calibrationEndMs,
        pvtEndMs: input.timeline.pvtEndMs,
        endMs: input.timeline.totalMs,
        expectedFps: input.expectedFps,
        jumps: input.run.jumps,
      })
    : null;
  const fusion = fuseReadiness({
    mode: input.mode,
    scheduleScore: outlook.assessment.score,
    pvt,
    ocular,
    identityStatus: input.identityStatus,
  });
  return {
    ...outlook,
    pvt,
    ocular,
    fusion,
    prescription: prescriptionFor(input.mode, fusion.band),
  };
}
