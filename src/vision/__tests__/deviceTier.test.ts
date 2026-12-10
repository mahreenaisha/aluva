import { describe, expect, it } from 'vitest';

import {
  TIERS,
  classifyTier,
  effectiveFps,
  p90,
  shouldDowngrade,
  stepDown,
} from '../deviceTier';

const repeat = (value: number, count: number) => Array.from({ length: count }, () => value);

describe('deviceTier', () => {
  it('computes p90 and handles empty input', () => {
    expect(p90([])).toBe(Infinity);
    const values = [10, 50, 20, 40, 30, 60, 70, 80, 90, 100];
    expect(p90(values)).toBe(100);
  });

  it('classifies tiers across inference latency boundaries', () => {
    expect(classifyTier(repeat(10, 9))).toBe('D');
    expect(classifyTier(repeat(26, 10))).toBe('A');
    expect(classifyTier([...repeat(20, 9), 26.1])).toBe('B');
    expect(classifyTier(repeat(40, 20))).toBe('B');
    expect(classifyTier([...repeat(35, 9), 40.1])).toBe('C');
    expect(classifyTier(repeat(66, 20))).toBe('C');
    expect(classifyTier([...repeat(50, 9), 66.1])).toBe('D');
  });

  it('steps down monotonically to tier D', () => {
    expect(stepDown('A')).toBe('B');
    expect(stepDown('B')).toBe('C');
    expect(stepDown('C')).toBe('D');
    expect(stepDown('D')).toBe('D');
  });

  it('caps effectiveFps by median inference time and returns 0 for tier D', () => {
    expect(effectiveFps('D', repeat(5, 20))).toBe(0);
    expect(effectiveFps('A', [])).toBe(TIERS.A.fps);
    expect(effectiveFps('A', repeat(15, 20))).toBe(30);
    expect(effectiveFps('A', repeat(50, 20))).toBeCloseTo(20, 5);
  });

  it('requires at least 30 samples and >1.25x frame budget to downgrade', () => {
    expect(shouldDowngrade(repeat(100, 29), 'A')).toBe(false);
    expect(shouldDowngrade(repeat(100, 30), 'D')).toBe(false);
    // Tier A budget: (1000 / 30) * 1.25 = 41.666... ms
    expect(shouldDowngrade(repeat(41.5, 30), 'A')).toBe(false);
    expect(shouldDowngrade(repeat(42, 30), 'A')).toBe(true);
    // Tier B budget: (1000 / 20) * 1.25 = 62.5 ms
    expect(shouldDowngrade(repeat(62, 30), 'B')).toBe(false);
    expect(shouldDowngrade(repeat(63, 30), 'B')).toBe(true);
  });
});
