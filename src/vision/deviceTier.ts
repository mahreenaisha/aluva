import { median } from '@/core/stats';

export type Tier = 'A' | 'B' | 'C' | 'D';

export interface TierConfig {
  tier: Tier;
  label: string;
  fps: number;
  resolution: { width: number; height: number };
  delegate: 'gpu' | 'cpu';
}

export const TIERS: Record<Tier, TierConfig> = {
  A: { tier: 'A', label: 'High: 30 fps, GPU', fps: 30, resolution: { width: 480, height: 640 }, delegate: 'gpu' },
  B: { tier: 'B', label: 'Mid: 20 fps, CPU', fps: 20, resolution: { width: 480, height: 640 }, delegate: 'cpu' },
  C: { tier: 'C', label: 'Low: 15 fps, CPU', fps: 15, resolution: { width: 360, height: 480 }, delegate: 'cpu' },
  D: { tier: 'D', label: 'No camera: PVT + schedule', fps: 0, resolution: { width: 0, height: 0 }, delegate: 'cpu' },
};

export const BENCHMARK_FRAMES = 40;

export function p90(values: readonly number[]): number {
  if (values.length === 0) return Infinity;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))]!;
}

/**
 * Tier from measured per-frame inference time. The budget is ~80% of the frame
 * interval so the camera pipeline is never saturated.
 */
export function classifyTier(inferenceMs: readonly number[]): Tier {
  if (inferenceMs.length < 10) return 'D';
  const slow = p90(inferenceMs);
  if (slow <= 26) return 'A';
  if (slow <= 40) return 'B';
  if (slow <= 66) return 'C';
  return 'D';
}

export function stepDown(tier: Tier): Tier {
  return tier === 'A' ? 'B' : tier === 'B' ? 'C' : 'D';
}

/**
 * Frames we can realistically expect: if inference is slower than the tier's frame
 * interval, VisionCamera drops frames by design, which should not read as poor tracking.
 */
export function effectiveFps(tier: Tier, inferenceMs: readonly number[]): number {
  const cfg = TIERS[tier];
  if (cfg.fps === 0) return 0;
  const typical = median(inferenceMs);
  if (typical == null || typical <= 0) return cfg.fps;
  return Math.min(cfg.fps, 1000 / typical);
}

/** True when the rolling p90 has exceeded the frame budget for the whole window. */
export function shouldDowngrade(recentInferenceMs: readonly number[], tier: Tier): boolean {
  const cfg = TIERS[tier];
  if (cfg.fps === 0 || recentInferenceMs.length < 30) return false;
  return p90(recentInferenceMs) > (1000 / cfg.fps) * 1.25;
}
