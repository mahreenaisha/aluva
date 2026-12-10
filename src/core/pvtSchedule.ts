import { PARAMS } from './params';
import { createRng, uniform } from './rng';

export interface Timeline {
  calibrationEndMs: number;
  pvtEndMs: number;
  totalMs: number;
}

export const STANDARD_TIMELINE: Timeline = {
  calibrationEndMs: PARAMS.timeline.calibrationEndMs,
  pvtEndMs: PARAMS.timeline.pvtEndMs,
  totalMs: PARAMS.timeline.totalMs,
};

export const DEEP_TIMELINE: Timeline = {
  calibrationEndMs: PARAMS.timeline.calibrationEndMs,
  pvtEndMs: PARAMS.timeline.deepTotalMs - 10_000,
  totalMs: PARAMS.timeline.deepTotalMs,
};

export interface GoNoGoTarget {
  onsetMs: number;
  x: -1 | 1;
  y: -1 | 1;
  noGo: boolean;
}

export interface TrialPlan {
  seed: number;
  timeline: Timeline;
  /** Inter-stimulus intervals, consumed in order after each PVT response. */
  isis: number[];
  targets: GoNoGoTarget[];
}

const CORNERS: readonly (readonly [-1 | 1, -1 | 1])[] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

export function createTrialPlan(seed: number, timeline: Timeline = STANDARD_TIMELINE): TrialPlan {
  const rng = createRng(seed);
  const { isiMinMs, isiMaxMs } = PARAMS.pvt;
  const pvtSpan = timeline.pvtEndMs - timeline.calibrationEndMs;
  const isiCount = Math.ceil(pvtSpan / isiMinMs) + 2;
  const isis = Array.from({ length: isiCount }, () => Math.round(uniform(rng, isiMinMs, isiMaxMs)));

  const g = PARAMS.goNoGo;
  const targets: GoNoGoTarget[] = [];
  let t = timeline.pvtEndMs + 300;
  let prevCorner = -1;
  while (t + g.targetVisibleMs <= timeline.totalMs) {
    // Always change both axes when possible, so every jump is a real saccade.
    let corner = Math.floor(rng() * CORNERS.length);
    if (corner === prevCorner) corner = (corner + 2) % CORNERS.length;
    prevCorner = corner;
    const [x, y] = CORNERS[corner]!;
    targets.push({ onsetMs: t, x, y, noGo: rng() < g.noGoProbability });
    t += g.targetVisibleMs + Math.round(uniform(rng, g.gapMinMs, g.gapMaxMs));
  }
  if (targets.length >= 4 && !targets.some((tg) => tg.noGo)) targets[2]!.noGo = true;

  return { seed, timeline, isis, targets };
}
