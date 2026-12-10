import { RAW } from './ocularGeometry';
import { PARAMS } from './params';
import { median } from './stats';

/**
 * Scale- and rotation-invariant 3D facial geometry descriptor:
 * [innerEye/outerEye, faceWidth/outerEye, faceHeight/outerEye, noseUpper/faceHeight, noseLower/faceHeight].
 */
export type FaceSignature = readonly [number, number, number, number, number];

const OUTER_A = 0; // landmark 33
const INNER_A = 3; // landmark 133
const INNER_B = 6; // landmark 362
const OUTER_B = 9; // landmark 263
const NOSE = 14; // landmark 1
const FOREHEAD = 15; // landmark 10
const CHIN = 16; // landmark 152
const CHEEK_A = 17; // landmark 234
const CHEEK_B = 18; // landmark 454

/** Extracts normalized 3D geometric ratios on the camera worklet; returns null when face is missing/degenerate. */
export function extractFaceSignature(raw: ArrayLike<number>): FaceSignature | null {
  'worklet';
  if (raw.length < RAW.LENGTH || (raw[RAW.FACE] ?? 0) < 0.5) return null;
  const aspect = (raw[RAW.ASPECT] ?? 0) > 0 ? raw[RAW.ASPECT]! : 1;

  const dist3 = (a: number, b: number) => {
    const ai = RAW.LANDMARKS + a * 3;
    const bi = RAW.LANDMARKS + b * 3;
    const dx = ((raw[ai] ?? 0) - (raw[bi] ?? 0)) * aspect;
    const dy = (raw[ai + 1] ?? 0) - (raw[bi + 1] ?? 0);
    const dz = ((raw[ai + 2] ?? 0) - (raw[bi + 2] ?? 0)) * aspect;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  };

  const outerSpan = dist3(OUTER_A, OUTER_B);
  const faceHeight = dist3(FOREHEAD, CHIN);
  if (outerSpan <= 1e-4 || faceHeight <= 1e-4) return null;

  const innerSpan = dist3(INNER_A, INNER_B);
  const faceWidth = dist3(CHEEK_A, CHEEK_B);
  const noseUpper = dist3(NOSE, FOREHEAD);
  const noseLower = dist3(NOSE, CHIN);

  return [
    innerSpan / outerSpan,
    faceWidth / outerSpan,
    faceHeight / outerSpan,
    noseUpper / faceHeight,
    noseLower / faceHeight,
  ];
}

export function aggregateFaceSignatures(samples: readonly FaceSignature[]): FaceSignature | null {
  if (samples.length < PARAMS.identity.minSamples) return null;
  const dims = [0, 1, 2, 3, 4].map((d) => median(samples.map((s) => s[d]!))!);
  return [dims[0]!, dims[1]!, dims[2]!, dims[3]!, dims[4]!];
}

export function signatureDistance(a: FaceSignature, b: FaceSignature): number {
  let total = 0;
  for (let i = 0; i < 5; i++) {
    const scale = Math.max(Math.abs(a[i]!), Math.abs(b[i]!), 1e-4);
    total += Math.abs(a[i]! - b[i]!) / scale;
  }
  return total / 5;
}

export function compareFaceSignatures(
  enrolled: FaceSignature,
  current: FaceSignature,
): { matched: boolean; distance: number } {
  const distance = signatureDistance(enrolled, current);
  return { matched: distance <= PARAMS.identity.maxDistance, distance };
}
