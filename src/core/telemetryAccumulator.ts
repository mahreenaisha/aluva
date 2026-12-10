import { PARAMS } from './params';
import { clampScore, median, pearson } from './stats';
import type { ClosureEvent, LivenessStatus, OcularResult, OcularSample, TargetJump } from './types';

/**
 * Fixed-capacity, typed-array storage for one session's samples. Pre-allocated so
 * a 3-minute run at 30 fps never triggers array growth or per-sample GC churn.
 */
export class SampleBuffer {
  readonly capacity: number;
  length = 0;
  readonly t: Float64Array;
  readonly valid: Uint8Array;
  readonly ear: Float32Array;
  readonly gazeX: Float32Array;
  readonly gazeY: Float32Array;
  readonly pitch: Float32Array;

  constructor(capacity = 6000) {
    this.capacity = capacity;
    this.t = new Float64Array(capacity);
    this.valid = new Uint8Array(capacity);
    this.ear = new Float32Array(capacity);
    this.gazeX = new Float32Array(capacity);
    this.gazeY = new Float32Array(capacity);
    this.pitch = new Float32Array(capacity);
  }

  push(s: OcularSample): void {
    if (this.length >= this.capacity) return;
    const i = this.length++;
    this.t[i] = s.tMs;
    this.valid[i] = s.valid ? 1 : 0;
    this.ear[i] = s.ear;
    this.gazeX[i] = s.gazeX;
    this.gazeY[i] = s.gazeY;
    this.pitch[i] = s.pitchDeg;
  }

  clear(): void {
    this.length = 0;
  }

  static from(samples: readonly OcularSample[]): SampleBuffer {
    const buf = new SampleBuffer(Math.max(samples.length, 1));
    for (const s of samples) buf.push(s);
    return buf;
  }
}

export interface OcularAnalysisOptions {
  calibrationEndMs: number;
  pvtEndMs: number;
  endMs: number;
  expectedFps: number;
  jumps: readonly TargetJump[];
}

function emptyResult(expectedFrames: number, total: number): OcularResult {
  return {
    totalFrames: total,
    validFrames: 0,
    expectedFrames,
    wCam: 0,
    earOpen: null,
    perclos: 0,
    blinks: 0,
    sluggishBlinks: 0,
    meanBlinkMs: null,
    microsleeps: 0,
    microsleepEvents: [],
    headNods: 0,
    gazeLatencyMs: null,
    rGaze: null,
    jumpsAnalysed: 0,
    liveness: 'not_checked',
    score: 100,
  };
}

export function cameraConfidence(valid: number, total: number, expected: number): number {
  if (total === 0 || expected <= 0) return 0;
  const coverage = Math.min(1, total / (expected * PARAMS.ocular.minCoverage));
  return (valid / total) * coverage;
}

export function analyzeOcular(buf: SampleBuffer, opts: OcularAnalysisOptions): OcularResult {
  const P = PARAMS.ocular;
  const n = buf.length;
  const expectedFrames = Math.round((opts.endMs / 1000) * opts.expectedFps);
  let validFrames = 0;
  for (let i = 0; i < n; i++) validFrames += buf.valid[i]!;
  if (validFrames < 10) {
    const r = emptyResult(expectedFrames, n);
    r.validFrames = validFrames;
    r.wCam = cameraConfidence(validFrames, n, expectedFrames);
    return r;
  }

  // --- Calibration: open-eye EAR and head-pitch baseline ---------------------
  const calibEar: number[] = [];
  const calibPitch: number[] = [];
  const allEar: number[] = [];
  const allPitch: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!buf.valid[i]) continue;
    allEar.push(buf.ear[i]!);
    allPitch.push(buf.pitch[i]!);
    if (buf.t[i]! < opts.calibrationEndMs) {
      calibEar.push(buf.ear[i]!);
      calibPitch.push(buf.pitch[i]!);
    }
  }
  const earOpen = median(calibEar.length >= 10 ? calibEar : allEar)!;
  const pitchBase = median(calibPitch.length >= 10 ? calibPitch : allPitch)!;
  const thresh = P.closedFraction * earOpen;

  // --- PERCLOS (time-weighted, robust to adaptive frame rate) and closures ---
  let validTime = 0;
  let closedTime = 0;
  const closures: ClosureEvent[] = [];
  let closureStart: number | null = null;
  let lastClosedT = 0;
  let prevOpenT: number | null = null;

  const finishClosure = (endT: number) => {
    if (closureStart == null) return;
    closures.push({ tMs: closureStart, durationMs: Math.max(0, endT - closureStart) });
    closureStart = null;
  };

  for (let i = 0; i < n; i++) {
    const t = buf.t[i]!;
    if (t < opts.calibrationEndMs || t > opts.endMs) continue;
    if (!buf.valid[i]) {
      if (closureStart != null && t - lastClosedT > P.maxClosureGapMs) finishClosure(lastClosedT);
      continue;
    }
    const nextT = i + 1 < n ? buf.t[i + 1]! : t;
    const dt = Math.min(Math.max(0, nextT - t), 100);
    const closed = buf.ear[i]! < thresh;
    validTime += dt;
    if (closed) {
      closedTime += dt;
      if (closureStart == null) closureStart = prevOpenT == null ? t : (prevOpenT + t) / 2;
      lastClosedT = t;
    } else {
      if (closureStart != null) finishClosure((lastClosedT + t) / 2);
      prevOpenT = t;
    }
  }
  if (closureStart != null) finishClosure(lastClosedT);

  const perclos = validTime > 0 ? (100 * closedTime) / validTime : 0;
  const microsleepEvents = closures.filter((c) => c.durationMs >= P.microsleepMs);
  const blinkEvents = closures.filter((c) => c.durationMs < P.microsleepMs);
  const sluggishBlinks = blinkEvents.filter((c) => c.durationMs >= P.sluggishBlinkMs).length;
  const meanBlinkMs =
    blinkEvents.length > 0 ? blinkEvents.reduce((s, c) => s + c.durationMs, 0) / blinkEvents.length : null;

  // --- Head nods during the PVT phase -----------------------------------------
  let headNods = 0;
  let nodStart: number | null = null;
  for (let i = 0; i < n; i++) {
    const t = buf.t[i]!;
    if (!buf.valid[i] || t < opts.calibrationEndMs || t > opts.pvtEndMs) continue;
    const dev = Math.abs(buf.pitch[i]! - pitchBase);
    if (nodStart == null) {
      if (dev > P.headNodDeg) nodStart = t;
    } else if (dev < P.headNodReturnDeg) {
      if (t - nodStart <= P.headNodMaxMs) headNods++;
      nodStart = null;
    }
  }

  // --- Gaze tracking during the Go/No-Go finale -------------------------------
  const gaze = analyzeGaze(buf, opts);

  // --- Liveness -----------------------------------------------------------------
  let liveness: LivenessStatus = 'not_checked';
  let livenessReason: string | undefined;
  let earVar = 0;
  for (const e of allEar) earVar += (e - earOpen) ** 2;
  const earStd = Math.sqrt(earVar / allEar.length);
  if (validFrames >= 30 && closures.length === 0 && earStd < 0.01) {
    liveness = 'failed';
    livenessReason = 'No natural eyelid movement detected';
  } else if (gaze.jumpsAnalysed >= P.livenessMinJumps && gaze.rGaze != null) {
    if (gaze.rGaze < P.livenessMinR) {
      liveness = 'failed';
      livenessReason = 'Eyes did not follow the moving targets';
    } else {
      liveness = 'passed';
    }
  } else if (opts.jumps.length >= P.livenessMinJumps) {
    livenessReason = 'Too few valid eye frames during corner targets';
  }

  const S = PARAMS.scoring.ocular;
  const score = clampScore(
    100 -
      S.perPerclos * Math.max(0, perclos - S.perclosFree) -
      S.perMicrosleep * microsleepEvents.length -
      S.perHeadNod * headNods,
  );

  return {
    totalFrames: n,
    validFrames,
    expectedFrames,
    wCam: cameraConfidence(validFrames, n, expectedFrames),
    earOpen,
    perclos,
    blinks: blinkEvents.length,
    sluggishBlinks,
    meanBlinkMs,
    microsleeps: microsleepEvents.length,
    microsleepEvents,
    headNods,
    gazeLatencyMs: gaze.latencyMs,
    rGaze: gaze.rGaze,
    jumpsAnalysed: gaze.jumpsAnalysed,
    liveness,
    livenessReason,
    score,
  };
}

function analyzeGaze(
  buf: SampleBuffer,
  opts: OcularAnalysisOptions,
): { latencyMs: number | null; rGaze: number | null; jumpsAnalysed: number } {
  const jumps = [...opts.jumps].sort((a, b) => a.tMs - b.tMs);
  if (jumps.length === 0) return { latencyMs: null, rGaze: null, jumpsAnalysed: 0 };

  // Centre of gaze while fixating the central PVT stimulus.
  const cxs: number[] = [];
  const cys: number[] = [];
  for (let i = 0; i < buf.length; i++) {
    const t = buf.t[i]!;
    if (buf.valid[i] && t < opts.pvtEndMs) {
      cxs.push(buf.gazeX[i]!);
      cys.push(buf.gazeY[i]!);
    }
  }
  const cx = median(cxs) ?? 0;
  const cy = median(cys) ?? 0;

  const gx: number[] = [];
  const gy: number[] = [];
  const tx: number[] = [];
  const ty: number[] = [];
  const perJump: { t: number; dx: number; target: number }[][] = jumps.map(() => []);
  let j = -1;
  for (let i = 0; i < buf.length; i++) {
    const t = buf.t[i]!;
    if (!buf.valid[i] || t < jumps[0]!.tMs || t > opts.endMs) continue;
    while (j + 1 < jumps.length && jumps[j + 1]!.tMs <= t) j++;
    const jump = jumps[j]!;
    const dx = buf.gazeX[i]! - cx;
    gx.push(dx);
    gy.push(buf.gazeY[i]! - cy);
    tx.push(jump.x);
    ty.push(jump.y);
    perJump[j]!.push({ t, dx, target: jump.x });
  }

  const rx = pearson(gx, tx);
  const ry = pearson(gy, ty);
  const absRx = rx == null ? null : Math.abs(rx);
  const absRy = ry == null ? null : Math.abs(ry);
  // Require both axes to track when targets span both X and Y so 1D head swaying cannot pass.
  let rGaze: number | null;
  if (absRx != null && absRy != null) {
    const minAxis = Math.min(absRx, absRy);
    rGaze = minAxis < 0.25 ? minAxis : (absRx + absRy) / 2;
  } else {
    rGaze = absRx ?? absRy ?? null;
  }
  const jumpsAnalysed = perJump.filter((s) => s.length >= 3).length;

  // Front cameras may mirror the image: align the sign using the correlation.
  const sign = (rx ?? 0) >= 0 ? 1 : -1;
  const amp = median(gx.map((v) => Math.abs(v))) ?? 0;
  const latencies: number[] = [];
  if (amp > 0.02) {
    const threshold = 0.5 * amp;
    jumps.forEach((jump, k) => {
      const samples = perJump[k]!;
      const prevX = k > 0 ? jumps[k - 1]!.x : 0;
      if (prevX === jump.x) return;
      const hit = samples.find((s) => sign * s.dx * jump.x >= threshold);
      if (hit) latencies.push(hit.t - jump.tMs);
    });
  }

  return { latencyMs: median(latencies), rGaze, jumpsAnalysed };
}
