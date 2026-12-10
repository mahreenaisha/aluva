/**
 * Time inside the core is expressed as LocalHours: fractional hours since
 * local midnight of 1970-01-01. `t % 24` is the local clock hour, which keeps
 * every function free of timezone lookups and fully deterministic.
 */
export type LocalHours = number;

export type Mode = 'athlete' | 'duty';
export type Band = 'GREEN' | 'AMBER' | 'RED';

export interface SleepEpisode {
  start: LocalHours;
  end: LocalHours;
}

export interface TrainingSession {
  /** End of the session. */
  at: LocalHours;
  rpe: number;
  durationMin: number;
}

export interface DutyLeg {
  signOn: LocalHours;
  signOff: LocalHours;
  label?: string;
}

export interface Schedule {
  sleeps: SleepEpisode[];
  trainings: TrainingSession[];
  duties: DutyLeg[];
  /** Tonight's planned bedtime, used to bound the peak window and forecast. */
  plannedBedtime?: LocalHours;
}

export interface CurvePoint {
  t: LocalHours;
  score: number;
  reservoir: number;
  asleep: boolean;
}

export interface TimeWindow {
  start: LocalHours;
  end: LocalHours;
}

export interface ScheduleAssessment {
  now: LocalHours;
  reservoir: number;
  circadian: number;
  inertia: number;
  debt: number;
  /** Null until at least one sleep episode is logged. */
  score: number | null;
  curve: CurvePoint[];
  /** Effective (quality-weighted) sleep in the trailing 72 h. */
  effectiveSleep72h: number;
}

// ---- Psychomotor vigilance --------------------------------------------------

export type TrialKind = 'pvt' | 'go' | 'nogo';

export interface TrialRecord {
  kind: TrialKind;
  /** Milliseconds since test start. */
  onsetMs: number;
  /** Milliseconds since test start, or null when no tap happened. */
  responseMs: number | null;
  /** Normalised target position (-1..1) for Go/No-Go targets. */
  x?: number;
  y?: number;
}

export interface TargetJump {
  tMs: number;
  x: number;
  y: number;
}

export interface RunRecord {
  durationMs: number;
  trials: TrialRecord[];
  /** Taps with no visible stimulus, in ms since test start. */
  falseStartTaps: number[];
  jumps: TargetJump[];
}

export interface PvtResult {
  validTrials: number;
  medianRtMs: number | null;
  meanRtMs: number | null;
  baseMs: number;
  deltaRtMs: number;
  lapses: number;
  falseStarts: number;
  commissions: number;
  omissions: number;
  rts: number[];
  score: number;
}

// ---- Ocular telemetry -------------------------------------------------------

export interface OcularSample {
  tMs: number;
  valid: boolean;
  ear: number;
  gazeX: number;
  gazeY: number;
  pitchDeg: number;
}

export type LivenessStatus = 'passed' | 'failed' | 'not_checked';

export interface ClosureEvent {
  tMs: number;
  durationMs: number;
}

export interface OcularResult {
  totalFrames: number;
  validFrames: number;
  expectedFrames: number;
  wCam: number;
  earOpen: number | null;
  perclos: number;
  blinks: number;
  sluggishBlinks: number;
  meanBlinkMs: number | null;
  microsleeps: number;
  microsleepEvents: ClosureEvent[];
  headNods: number;
  gazeLatencyMs: number | null;
  rGaze: number | null;
  jumpsAnalysed: number;
  liveness: LivenessStatus;
  livenessReason?: string;
  score: number;
}

// ---- Fusion -----------------------------------------------------------------

export type OverrideReason = 'microsleep' | 'perclos' | 'lapses' | 'liveness' | 'identity';
export type IdentityStatus = 'enrolled' | 'matched' | 'mismatch' | 'not_checked';

export interface FusionResult {
  score: number;
  band: Band;
  subScores: { schedule: number | null; pvt: number; ocular: number | null };
  weights: { schedule: number; pvt: number; ocular: number };
  cameraTrusted: boolean;
  overrides: OverrideReason[];
  /**
   * Athlete mode saw one acute signal (a microsleep, high PERCLOS, or a lapse
   * cluster) and did not force Red, because the other channels disagreed.
   */
  athleteGuarded: boolean;
  /** 1 when the reaction sample is large enough to carry its full weight. */
  pvtAdequacy: number;
  dutyCapped: boolean;
  dutyCapReason?: 'camera' | 'liveness';
  identityStatus?: IdentityStatus;
}
