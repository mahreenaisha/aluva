import { describe, expect, it } from 'vitest';
import { encodeRaw, eyeAspectRatio, LANDMARK_IDS, RAW, sampleFromRaw } from '../ocularGeometry';
import { analyzeOcular, cameraConfidence, SampleBuffer } from '../telemetryAccumulator';
import type { OcularSample, TargetJump } from '../types';

/** Builds the 17 landmark points for an eye opening (vertical lid gap / eye width). */
function face(opening: number, irisShift = 0) {
  const eye = (x0: number) => {
    const w = 0.1;
    const h = opening * w;
    return [
      { x: x0, y: 0.4 },
      { x: x0 + w / 3, y: 0.4 - h / 2 },
      { x: x0 + (2 * w) / 3, y: 0.4 - h / 2 },
      { x: x0 + w, y: 0.4 },
      { x: x0 + (2 * w) / 3, y: 0.4 + h / 2 },
      { x: x0 + w / 3, y: 0.4 + h / 2 },
    ];
  };
  return [
    ...eye(0.3),
    ...eye(0.6),
    { x: 0.35 + irisShift * 0.05, y: 0.4 },
    { x: 0.65 + irisShift * 0.05, y: 0.4 },
    { x: 0.5, y: 0.5 },
    { x: 0.5, y: 0.2 },
    { x: 0.5, y: 0.8 },
    { x: 0.2, y: 0.5 },
    { x: 0.8, y: 0.5 },
  ];
}

describe('ocular geometry', () => {
  it('raw layout matches the landmark list', () => {
    expect(LANDMARK_IDS.length).toBe(19);
    expect(RAW.LENGTH).toBe(76);
  });

  it('EAR equals the lid opening ratio for a rectangular eye', () => {
    const raw = encodeRaw({ faceFound: true, points: face(0.3) });
    expect(eyeAspectRatio(raw, 0, 1)).toBeCloseTo(0.3, 5);
    expect(sampleFromRaw(raw, 0).ear).toBeCloseTo(0.3, 5);
  });

  it('corrects for non-square image aspect', () => {
    const points = face(0.3).map((p) => ({ x: p.x / 0.75, y: p.y }));
    const raw = encodeRaw({ faceFound: true, aspect: 0.75, points });
    expect(sampleFromRaw(raw, 0).ear).toBeCloseTo(0.3, 5);
  });

  it('reports iris gaze shift', () => {
    const left = sampleFromRaw(encodeRaw({ faceFound: true, points: face(0.3, -1) }), 0);
    const right = sampleFromRaw(encodeRaw({ faceFound: true, points: face(0.3, 1) }), 0);
    expect(right.gazeX).toBeGreaterThan(left.gazeX);
  });

  it('marks frames without a face as invalid', () => {
    expect(sampleFromRaw(encodeRaw({ faceFound: false, points: [] }), 0).valid).toBe(false);
  });
});

function series(opts: {
  totalMs?: number;
  fps?: number;
  closures?: { start: number; end: number }[];
  nods?: number[];
  jumps?: TargetJump[];
  gazeLatency?: number;
  frozen?: boolean;
}): SampleBuffer {
  const { totalMs = 60_000, fps = 30, closures = [], nods = [], jumps = [], gazeLatency = 200 } = opts;
  const out: OcularSample[] = [];
  let k = 0;
  for (let t = 0; t < totalMs; t += 1000 / fps) {
    k++;
    let ear = opts.frozen ? 0.3 : 0.3 + ((k * 7919) % 11) * 0.001;
    for (const c of closures) if (t >= c.start && t < c.end) ear = 0.02;
    let pitch = 0;
    for (const n of nods) if (t >= n && t < n + 600) pitch = 20;
    const active = [...jumps].reverse().find((j) => j.tMs + gazeLatency <= t);
    out.push({
      tMs: t,
      valid: true,
      ear,
      gazeX: active ? 0.3 * active.x : 0,
      gazeY: active ? 0.2 * active.y : 0,
      pitchDeg: pitch,
    });
  }
  return SampleBuffer.from(out);
}

const opts = (jumps: TargetJump[] = []) => ({
  calibrationEndMs: 5000,
  pvtEndMs: 50_000,
  endMs: 60_000,
  expectedFps: 30,
  jumps,
});

const blinks = (every: number, dur: number) => {
  const out: { start: number; end: number }[] = [];
  for (let t = 6000; t < 59_000; t += every) out.push({ start: t, end: t + dur });
  return out;
};

const jumps: TargetJump[] = [
  { tMs: 50_300, x: -1, y: -1 },
  { tMs: 51_700, x: 1, y: 1 },
  { tMs: 53_100, x: -1, y: 1 },
  { tMs: 54_500, x: 1, y: -1 },
  { tMs: 55_900, x: -1, y: -1 },
  { tMs: 57_300, x: 1, y: 1 },
];

describe('ocular analysis', () => {
  it('counts normal blinks without penalising', () => {
    const r = analyzeOcular(series({ closures: blinks(4000, 150) }), opts(jumps));
    expect(r.blinks).toBeGreaterThan(10);
    expect(r.microsleeps).toBe(0);
    expect(r.meanBlinkMs!).toBeLessThan(300);
    expect(r.score).toBeGreaterThan(95);
    expect(r.wCam).toBeGreaterThan(0.95);
  });

  it('detects a 600 ms microsleep', () => {
    const r = analyzeOcular(
      series({ closures: [...blinks(4000, 150), { start: 30_100, end: 30_700 }] }),
      opts(jumps),
    );
    expect(r.microsleeps).toBe(1);
    expect(r.microsleepEvents[0]!.durationMs).toBeGreaterThanOrEqual(500);
    expect(r.score).toBeLessThanOrEqual(65);
  });

  it('computes PERCLOS from closure time', () => {
    const r = analyzeOcular(series({ closures: blinks(1000, 200) }), opts());
    expect(r.perclos).toBeGreaterThan(15);
    expect(r.perclos).toBeLessThan(25);
  });

  it('detects head nods that snap back', () => {
    const r = analyzeOcular(series({ closures: blinks(4000, 150), nods: [20_000, 35_000] }), opts());
    expect(r.headNods).toBe(2);
  });

  it('passes liveness when gaze follows targets and measures latency', () => {
    const r = analyzeOcular(series({ closures: blinks(4000, 150), jumps, gazeLatency: 250 }), opts(jumps));
    expect(r.liveness).toBe('passed');
    expect(r.rGaze!).toBeGreaterThan(0.7);
    expect(r.gazeLatencyMs!).toBeGreaterThan(200);
    expect(r.gazeLatencyMs!).toBeLessThan(320);
  });

  it('fails liveness for a static photo', () => {
    const r = analyzeOcular(series({ frozen: true }), opts(jumps));
    expect(r.liveness).toBe('failed');
  });

  it('fails liveness when eyes ignore the targets', () => {
    const r = analyzeOcular(series({ closures: blinks(4000, 150) }), opts(jumps));
    expect(r.liveness).toBe('failed');
  });

  it('fails liveness when gaze only moves along one axis', () => {
    const buf = series({ closures: blinks(4000, 150), jumps, gazeLatency: 200 });
    for (let i = 0; i < buf.length; i++) buf.gazeY[i] = 0;
    const r = analyzeOcular(buf, opts(jumps));
    expect(r.liveness).toBe('failed');
  });

  it('reduces confidence when too few frames arrive', () => {
    expect(cameraConfidence(300, 300, 1800)).toBeLessThan(0.6);
    expect(cameraConfidence(1700, 1750, 1800)).toBeGreaterThan(0.9);
  });
});
