import type { OcularSample } from './types';

/**
 * MediaPipe FaceMesh indices sent by the native plugin, in this exact order.
 * The native side (modules/face-landmarker) must mirror this list.
 */
export const LANDMARK_IDS = [
  // Eye A, P1..P6 (33 outer, 133 inner)
  33, 160, 158, 133, 153, 144,
  // Eye B, P1..P6 (362 inner, 263 outer)
  362, 385, 387, 263, 373, 380,
  // Iris centres paired with eye A and eye B
  468, 473,
  // Nose tip, forehead, chin
  1, 10, 152,
  // Left and right cheek edges (zygion) for facial width ratio
  234, 454,
] as const;

/**
 * Raw frame payload layout (Float32/number array):
 * [0] face found (0|1), [1] inference ms, [2] image aspect (width / height),
 * [3..60) 19 landmarks as x,y,z normalised to the upright image,
 * [60..76) 4x4 facial transformation matrix (column-major), zeros if absent.
 */
export const RAW = {
  FACE: 0,
  INFER_MS: 1,
  ASPECT: 2,
  LANDMARKS: 3,
  MATRIX: 3 + LANDMARK_IDS.length * 3,
  LENGTH: 3 + LANDMARK_IDS.length * 3 + 16,
} as const;

const EYE_A = 0;
const EYE_B = 6;
const IRIS_A = 12;
const IRIS_B = 13;

function px(raw: ArrayLike<number>, slot: number, aspect: number): number {
  'worklet';
  return raw[RAW.LANDMARKS + slot * 3]! * aspect;
}

function py(raw: ArrayLike<number>, slot: number): number {
  'worklet';
  return raw[RAW.LANDMARKS + slot * 3 + 1]!;
}

function dist(raw: ArrayLike<number>, a: number, b: number, aspect: number): number {
  'worklet';
  const dx = px(raw, a, aspect) - px(raw, b, aspect);
  const dy = py(raw, a) - py(raw, b);
  return Math.sqrt(dx * dx + dy * dy);
}

/** EAR = (|P2-P6| + |P3-P5|) / (2 |P1-P4|) for the eye starting at `base`. */
export function eyeAspectRatio(raw: ArrayLike<number>, base: number, aspect: number): number {
  'worklet';
  const width = dist(raw, base, base + 3, aspect);
  if (width <= 1e-6) return 0;
  return (dist(raw, base + 1, base + 5, aspect) + dist(raw, base + 2, base + 4, aspect)) / (2 * width);
}

/** Iris position inside the eye: x in -1..1 between the corners, y relative to eye width. */
function eyeGaze(
  raw: ArrayLike<number>,
  base: number,
  iris: number,
  aspect: number,
): { x: number; y: number } {
  'worklet';
  const x1 = px(raw, base, aspect);
  const x4 = px(raw, base + 3, aspect);
  const width = x4 - x1;
  if (Math.abs(width) <= 1e-6) return { x: 0, y: 0 };
  const ix = px(raw, iris, aspect);
  const iy = py(raw, iris);
  const midY = (py(raw, base) + py(raw, base + 3)) / 2;
  return { x: ((ix - x1) / width - 0.5) * 2, y: ((iy - midY) / Math.abs(width)) * 4 };
}

/**
 * Head pitch in degrees from the column-major facial transformation matrix.
 * Only the deviation from the calibrated baseline is used, so the sign
 * convention does not matter.
 */
export function pitchFromMatrix(raw: ArrayLike<number>): number {
  'worklet';
  const m6 = raw[RAW.MATRIX + 6]!;
  const m10 = raw[RAW.MATRIX + 10]!;
  if (m6 === 0 && m10 === 0) return pitchFromLandmarks(raw);
  return (Math.atan2(m6, m10) * 180) / Math.PI;
}

/** Fallback pitch proxy from nose position between forehead and chin. */
export function pitchFromLandmarks(raw: ArrayLike<number>): number {
  'worklet';
  const nose = py(raw, 14);
  const forehead = py(raw, 15);
  const chin = py(raw, 16);
  const span = chin - forehead;
  if (Math.abs(span) <= 1e-6) return 0;
  // ~0.5 when facing the camera; scale ratio change to rough degrees.
  return ((nose - forehead) / span - 0.5) * 90;
}

export function sampleFromRaw(raw: ArrayLike<number>, tMs: number): OcularSample {
  'worklet';
  if (raw.length < RAW.LENGTH || raw[RAW.FACE]! < 0.5) {
    return { tMs, valid: false, ear: 0, gazeX: 0, gazeY: 0, pitchDeg: 0 };
  }
  const aspect = raw[RAW.ASPECT]! > 0 ? raw[RAW.ASPECT]! : 1;
  const earA = eyeAspectRatio(raw, EYE_A, aspect);
  const earB = eyeAspectRatio(raw, EYE_B, aspect);
  const ear = (earA + earB) / 2;
  const ga = eyeGaze(raw, EYE_A, IRIS_A, aspect);
  const gb = eyeGaze(raw, EYE_B, IRIS_B, aspect);
  const valid = ear > 0 && ear < 0.8;
  return {
    tMs,
    valid,
    ear,
    gazeX: (ga.x + gb.x) / 2,
    gazeY: (ga.y + gb.y) / 2,
    pitchDeg: pitchFromMatrix(raw),
  };
}

/** Builds a raw payload from named points; used by tests and the scripted demo. */
export function encodeRaw(input: {
  faceFound: boolean;
  aspect?: number;
  points: readonly { x: number; y: number; z?: number }[];
  matrix?: readonly number[];
  inferenceMs?: number;
}): number[] {
  const raw = new Array<number>(RAW.LENGTH).fill(0);
  raw[RAW.FACE] = input.faceFound ? 1 : 0;
  raw[RAW.INFER_MS] = input.inferenceMs ?? 0;
  raw[RAW.ASPECT] = input.aspect ?? 1;
  input.points.forEach((p, i) => {
    raw[RAW.LANDMARKS + i * 3] = p.x;
    raw[RAW.LANDMARKS + i * 3 + 1] = p.y;
    raw[RAW.LANDMARKS + i * 3 + 2] = p.z ?? 0;
  });
  input.matrix?.forEach((v, i) => {
    raw[RAW.MATRIX + i] = v;
  });
  return raw;
}
