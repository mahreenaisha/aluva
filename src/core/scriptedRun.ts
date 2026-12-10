import { PARAMS } from './params';
import type { TrialPlan } from './pvtSchedule';
import { createRng, normal, uniform } from './rng';
import { SampleBuffer } from './telemetryAccumulator';
import type { RunRecord, TargetJump, TrialRecord } from './types';

export interface ScriptedOcular {
  fps: number;
  validRate: number;
  earOpen: number;
  blinkEveryMs: number;
  blinkMs: number;
  microsleepsAtMs: number[];
  microsleepMs: number;
  headNodsAtMs: number[];
  gazeLatencyMs: number;
  gazeGain: number;
  tracksTargets: boolean;
}

export interface ScriptProfile {
  seed: number;
  rtMeanMs: number;
  rtSdMs: number;
  /** Number of PVT trials turned into lapses (700-900 ms responses). */
  lapses: number;
  falseStarts: number;
  /** Probability of tapping a red No-Go target. */
  commissionRate: number;
  ocular: ScriptedOcular | null;
}

export interface ScriptedRun {
  run: RunRecord;
  samples: SampleBuffer | null;
}

/**
 * Deterministic synthetic session: the same seed and profile always produce the
 * same taps and telemetry, so stage demos replay exactly through the real analyzers.
 */
export function generateScriptedRun(plan: TrialPlan, profile: ScriptProfile): ScriptedRun {
  const rng = createRng(profile.seed ^ plan.seed);
  const { calibrationEndMs, pvtEndMs, totalMs } = plan.timeline;
  const trials: TrialRecord[] = [];
  const falseStartTaps: number[] = [];

  let t = calibrationEndMs;
  let isiIndex = 0;
  const pvtOnsets: number[] = [];
  while (isiIndex < plan.isis.length) {
    const onset = t + plan.isis[isiIndex++]!;
    if (onset > pvtEndMs - 600) break;
    pvtOnsets.push(onset);
    const rt = Math.max(160, normal(rng, profile.rtMeanMs, profile.rtSdMs));
    t = onset + Math.min(rt, PARAMS.pvt.timeoutMs);
    trials.push({ kind: 'pvt', onsetMs: onset, responseMs: rt >= PARAMS.pvt.timeoutMs ? null : onset + rt });
  }

  const pvtTrials = trials.filter((tr) => tr.kind === 'pvt');
  const lapseIdx = new Set<number>();
  while (lapseIdx.size < Math.min(profile.lapses, pvtTrials.length)) {
    lapseIdx.add(Math.floor(rng() * pvtTrials.length));
  }
  lapseIdx.forEach((i) => {
    const trial = pvtTrials[i]!;
    trial.responseMs = trial.onsetMs + Math.round(uniform(rng, 700, 900));
  });

  for (let k = 0; k < profile.falseStarts && pvtOnsets.length > 1; k++) {
    const i = 1 + Math.floor(rng() * (pvtOnsets.length - 1));
    falseStartTaps.push(pvtOnsets[i]! - Math.round(uniform(rng, 250, 600)));
  }

  const jumps: TargetJump[] = [];
  for (const target of plan.targets) {
    jumps.push({ tMs: target.onsetMs, x: target.x, y: target.y });
    if (target.noGo) {
      const tapped = rng() < profile.commissionRate;
      trials.push({ kind: 'nogo', onsetMs: target.onsetMs, responseMs: tapped ? target.onsetMs + 380 : null, x: target.x, y: target.y });
    } else {
      const rt = Math.max(250, normal(rng, profile.rtMeanMs + 160, 50));
      const hit = rt < PARAMS.goNoGo.targetVisibleMs;
      trials.push({ kind: 'go', onsetMs: target.onsetMs, responseMs: hit ? target.onsetMs + rt : null, x: target.x, y: target.y });
    }
  }
  trials.sort((a, b) => a.onsetMs - b.onsetMs);

  const run: RunRecord = { durationMs: totalMs, trials, falseStartTaps, jumps };
  return { run, samples: profile.ocular ? synthesiseOcular(plan, profile.ocular, rng) : null };
}

function synthesiseOcular(plan: TrialPlan, o: ScriptedOcular, rng: () => number): SampleBuffer {
  const { totalMs } = plan.timeline;
  const frameMs = 1000 / o.fps;
  const buf = new SampleBuffer(Math.ceil(totalMs / frameMs) + 10);

  const closures: { start: number; end: number; depth: number }[] = [];
  for (let b = uniform(rng, 800, o.blinkEveryMs); b < totalMs; b += o.blinkEveryMs * uniform(rng, 0.7, 1.3)) {
    closures.push({ start: b, end: b + o.blinkMs * uniform(rng, 0.85, 1.15), depth: 0.1 });
  }
  for (const m of o.microsleepsAtMs) closures.push({ start: m, end: m + o.microsleepMs, depth: 0.04 });

  for (let t = 0; t < totalMs; t += frameMs * uniform(rng, 0.9, 1.1)) {
    const valid = rng() < o.validRate;
    let ear = o.earOpen + normal(rng, 0, 0.006);
    for (const c of closures) {
      if (t >= c.start && t < c.end) ear = o.earOpen * c.depth;
    }
    let pitch = normal(rng, 0, 1.2);
    for (const nod of o.headNodsAtMs) {
      if (t >= nod && t < nod + 700) pitch += 18;
    }
    let gx = normal(rng, 0, 0.025);
    let gy = normal(rng, 0, 0.025);
    if (o.tracksTargets) {
      const active = [...plan.targets].reverse().find((tg) => tg.onsetMs + o.gazeLatencyMs <= t);
      if (active) {
        gx += o.gazeGain * active.x;
        gy += o.gazeGain * 0.6 * active.y;
      }
    }
    buf.push({ tMs: t, valid, ear, gazeX: gx, gazeY: gy, pitchDeg: pitch });
  }
  return buf;
}
