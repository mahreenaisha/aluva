import { describe, expect, it } from 'vitest';

import {
  aggregateFaceSignatures,
  compareFaceSignatures,
  extractFaceSignature,
} from '../faceSignature';
import { encodeRaw } from '../ocularGeometry';

function make19Points(opts: {
  scale?: number;
  shiftX?: number;
  shiftY?: number;
  aspect?: number;
  innerFactor?: number;
  cheekFactor?: number;
  chinY?: number;
  noseY?: number;
} = {}) {
  const s = opts.scale ?? 1;
  const sx = opts.shiftX ?? 0;
  const sy = opts.shiftY ?? 0;
  const aspect = opts.aspect ?? 1;
  const inner = opts.innerFactor ?? 0.28;
  const cheek = opts.cheekFactor ?? 1.45;
  const chinY = opts.chinY ?? 0.72;
  const noseY = opts.noseY ?? 0.52;

  const pt = (x: number, y: number, z = 0) => ({
    x: (sx + x * s) / aspect,
    y: sy + y * s,
    z: z * s,
  });

  // Outer eyes at (-0.2, 0.4) and (+0.2, 0.4) => outerSpan = 0.4 * s
  const outerHalf = 0.2;
  const innerHalf = outerHalf * inner;
  const cheekHalf = outerHalf * cheek;

  const eyeA = [
    pt(0.5 - outerHalf, 0.4), // 0: outer A (33)
    pt(0.4, 0.39),
    pt(0.45, 0.39),
    pt(0.5 - innerHalf, 0.4), // 3: inner A (133)
    pt(0.45, 0.41),
    pt(0.4, 0.41),
  ];
  const eyeB = [
    pt(0.5 + innerHalf, 0.4), // 6: inner B (362)
    pt(0.55, 0.39),
    pt(0.6, 0.39),
    pt(0.5 + outerHalf, 0.4), // 9: outer B (263)
    pt(0.6, 0.41),
    pt(0.55, 0.41),
  ];

  return [
    ...eyeA,
    ...eyeB,
    pt(0.4, 0.4), // 12: iris A
    pt(0.6, 0.4), // 13: iris B
    pt(0.5, noseY, -0.06), // 14: nose tip
    pt(0.5, 0.22, 0), // 15: forehead
    pt(0.5, chinY, 0.02), // 16: chin
    pt(0.5 - cheekHalf, 0.48, 0.06), // 17: cheek A
    pt(0.5 + cheekHalf, 0.48, 0.06), // 18: cheek B
  ];
}

describe('faceSignature', () => {
  it('is invariant to camera distance, framing shift, and aspect ratio', () => {
    const base = extractFaceSignature(encodeRaw({ faceFound: true, aspect: 1, points: make19Points() }))!;
    const zoomedAndShifted = extractFaceSignature(
      encodeRaw({
        faceFound: true,
        aspect: 0.75,
        points: make19Points({ scale: 0.65, shiftX: 0.12, shiftY: -0.05, aspect: 0.75 }),
      }),
    )!;
    expect(base).not.toBeNull();
    expect(zoomedAndShifted).not.toBeNull();
    const cmp = compareFaceSignatures(base, zoomedAndShifted);
    expect(cmp.matched).toBe(true);
    expect(cmp.distance).toBeLessThan(0.01);
  });

  it('rejects a face with distinct facial proportions', () => {
    const enrolled = extractFaceSignature(encodeRaw({ faceFound: true, points: make19Points() }))!;
    const otherPerson = extractFaceSignature(
      encodeRaw({
        faceFound: true,
        points: make19Points({ innerFactor: 0.45, cheekFactor: 1.85, chinY: 0.85, noseY: 0.46 }),
      }),
    )!;
    const cmp = compareFaceSignatures(enrolled, otherPerson);
    expect(cmp.matched).toBe(false);
    expect(cmp.distance).toBeGreaterThan(0.14);
  });

  it('requires minimum samples to aggregate', () => {
    const sig = extractFaceSignature(encodeRaw({ faceFound: true, points: make19Points() }))!;
    expect(aggregateFaceSignatures(Array.from({ length: 9 }, () => sig))).toBeNull();
    expect(aggregateFaceSignatures(Array.from({ length: 10 }, () => sig))).not.toBeNull();
  });
});
