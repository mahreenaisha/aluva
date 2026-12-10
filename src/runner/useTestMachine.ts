import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useManualGesture } from 'react-native-gesture-handler';
import { useFrameCallback, useSharedValue, type FrameInfo } from 'react-native-reanimated';
import { runOnUI, scheduleOnRN } from 'react-native-worklets';

import { PARAMS } from '@/core/params';
import type { TrialPlan } from '@/core/pvtSchedule';
import type { RunRecord, TargetJump, TrialRecord } from '@/core/types';

export const PHASE = { READY: 0, CALIBRATING: 1, PVT: 2, GONOGO: 3, DONE: 4, ABORTED: 5 } as const;
export type PhaseCode = (typeof PHASE)[keyof typeof PHASE];

export interface MachineResult {
  run: RunRecord;
  refreshHz: number | null;
}

export interface MachineCallbacks {
  onStart: (t0: number) => void;
  onPhase: (phase: PhaseCode) => void;
  onResponse: (rtMs: number, kind: TrialRecord['kind']) => void;
  onFinish: (result: MachineResult) => void;
}

/**
 * PVT + Go/No-Go state machine that lives entirely on the UI thread.
 * Stimulus onset is flipped inside the frame callback and taps are timestamped in
 * the touch worklet, both against the UI runtime's `performance.now()`, so JS-thread
 * work (React renders, GC, camera sample handling) cannot add noise to reaction times.
 */
export function useTestMachine(plan: TrialPlan, callbacks: MachineCallbacks) {
  const cbRef = useRef(callbacks);
  useLayoutEffect(() => {
    cbRef.current = callbacks;
  });
  const frameRef = useRef<{ setActive: (active: boolean) => void }>({ setActive: () => undefined });
  const js = useMemo(
    () => ({
      start: (t0: number) => cbRef.current.onStart(t0),
      phase: (p: PhaseCode) => cbRef.current.onPhase(p),
      response: (rt: number, kind: TrialRecord['kind']) => cbRef.current.onResponse(rt, kind),
      finish: (r: MachineResult) => cbRef.current.onFinish(r),
      halt: () => frameRef.current.setActive(false),
    }),
    [],
  );

  const phase = useSharedValue<number>(PHASE.READY);
  const t0 = useSharedValue(0);
  const progress = useSharedValue(0);
  const stimOnset = useSharedValue(-1);
  const nextOnset = useSharedValue(0);
  const isiIdx = useSharedValue(0);
  const targetIdx = useSharedValue(-1);
  const targetOn = useSharedValue(0);
  const targetX = useSharedValue(1);
  const targetY = useSharedValue(1);
  const targetNoGo = useSharedValue(0);
  const targetResponded = useSharedValue(false);
  const trials = useSharedValue<TrialRecord[]>([]);
  const falseStarts = useSharedValue<number[]>([]);
  const jumps = useSharedValue<TargetJump[]>([]);
  const frameSum = useSharedValue(0);
  const frameCount = useSharedValue(0);

  const { calibrationEndMs, pvtEndMs, totalMs } = plan.timeline;
  const { isis, targets } = plan;
  const timeoutMs = PARAMS.pvt.timeoutMs;
  const visibleMs = PARAMS.goNoGo.targetVisibleMs;
  const lastOnset = pvtEndMs - 600;

  const step = useCallback(
    (info: FrameInfo) => {
      'worklet';
      const p = phase.get();
      if (p === PHASE.READY || p >= PHASE.DONE) return;
      const tt = performance.now() - t0.get();
      const dt = info.timeSincePreviousFrame;
      if (dt != null && dt > 0 && dt < 50) {
        frameSum.set(frameSum.get() + dt);
        frameCount.set(frameCount.get() + 1);
      }
      progress.set(Math.min(1, tt / totalMs));

      // PVT stimulus timeout, also across the PVT/Go-No-Go boundary.
      const onset = stimOnset.get();
      if (onset >= 0 && tt - onset >= timeoutMs) {
        trials.modify((a) => {
          'worklet';
          a.push({ kind: 'pvt', onsetMs: onset, responseMs: null });
          return a;
        });
        stimOnset.set(-1);
        const isi = isis[isiIdx.get()];
        isiIdx.set(isiIdx.get() + 1);
        nextOnset.set(isi == null ? Infinity : tt + isi);
      }

      // Go/No-Go target expiry.
      const ti = targetIdx.get();
      if (targetOn.get() === 1 && ti >= 0) {
        const tg = targets[ti]!;
        if (tt >= tg.onsetMs + visibleMs) {
          targetOn.set(0);
          if (!targetResponded.get()) {
            trials.modify((a) => {
              'worklet';
              a.push({ kind: tg.noGo ? 'nogo' : 'go', onsetMs: tg.onsetMs, responseMs: null, x: tg.x, y: tg.y });
              return a;
            });
          }
        }
      }

      if (tt >= totalMs) {
        phase.set(PHASE.DONE);
        stimOnset.set(-1);
        targetOn.set(0);
        const hz = frameCount.get() > 10 ? 1000 / (frameSum.get() / frameCount.get()) : null;
        scheduleOnRN(js.phase, PHASE.DONE);
        scheduleOnRN(js.finish, {
          run: {
            durationMs: totalMs,
            trials: trials.get(),
            falseStartTaps: falseStarts.get(),
            jumps: jumps.get(),
          },
          refreshHz: hz,
        });
        scheduleOnRN(js.halt);
        return;
      }

      const next = tt < calibrationEndMs ? PHASE.CALIBRATING : tt < pvtEndMs ? PHASE.PVT : PHASE.GONOGO;
      if (next !== p) {
        phase.set(next);
        if (next === PHASE.PVT) nextOnset.set(calibrationEndMs + (isis[0] ?? 2000));
        if (next === PHASE.PVT) isiIdx.set(1);
        scheduleOnRN(js.phase, next);
      }

      if (next === PHASE.PVT && stimOnset.get() < 0 && tt >= nextOnset.get() && tt <= lastOnset) {
        stimOnset.set(tt);
      }

      if (next === PHASE.GONOGO) {
        const upcoming = targets[targetIdx.get() + 1];
        if (upcoming && tt >= upcoming.onsetMs) {
          targetIdx.set(targetIdx.get() + 1);
          targetX.set(upcoming.x);
          targetY.set(upcoming.y);
          targetNoGo.set(upcoming.noGo ? 1 : 0);
          targetResponded.set(false);
          targetOn.set(1);
          jumps.modify((a) => {
            'worklet';
            a.push({ tMs: tt, x: upcoming.x, y: upcoming.y });
            return a;
          });
        }
      }
    },
    // Shared values are stable refs; the plan is fixed for the lifetime of a run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan],
  );

  const frame = useFrameCallback(step, false);
  useLayoutEffect(() => {
    frameRef.current = frame;
  });

  const gesture = useManualGesture({
    onTouchesDown: () => {
      'worklet';
      const p = phase.get();
      if (p !== PHASE.PVT && p !== PHASE.GONOGO) return;
      const tt = performance.now() - t0.get();

      const onset = stimOnset.get();
      if (onset >= 0) {
        stimOnset.set(-1);
        trials.modify((a) => {
          'worklet';
          a.push({ kind: 'pvt', onsetMs: onset, responseMs: tt });
          return a;
        });
        const isi = isis[isiIdx.get()];
        isiIdx.set(isiIdx.get() + 1);
        nextOnset.set(isi == null ? Infinity : tt + isi);
        scheduleOnRN(js.response, tt - onset, 'pvt');
        return;
      }

      if (p === PHASE.GONOGO) {
        const ti = targetIdx.get();
        if (targetOn.get() === 1 && ti >= 0 && !targetResponded.get()) {
          const tg = targets[ti]!;
          targetResponded.set(true);
          targetOn.set(0);
          trials.modify((a) => {
            'worklet';
            a.push({ kind: tg.noGo ? 'nogo' : 'go', onsetMs: tg.onsetMs, responseMs: tt, x: tg.x, y: tg.y });
            return a;
          });
          scheduleOnRN(js.response, tt - tg.onsetMs, tg.noGo ? 'nogo' : 'go');
        }
        return;
      }

      falseStarts.modify((a) => {
        'worklet';
        a.push(tt);
        return a;
      });
    },
  });

  const start = useCallback(() => {
    runOnUI(() => {
      'worklet';
      trials.set([]);
      falseStarts.set([]);
      jumps.set([]);
      stimOnset.set(-1);
      targetIdx.set(-1);
      targetOn.set(0);
      isiIdx.set(0);
      nextOnset.set(Infinity);
      frameSum.set(0);
      frameCount.set(0);
      progress.set(0);
      t0.set(performance.now());
      phase.set(PHASE.CALIBRATING);
      scheduleOnRN(js.start, t0.get());
      scheduleOnRN(js.phase, PHASE.CALIBRATING);
    })();
    frame.setActive(true);
  }, [frame, js, trials, falseStarts, jumps, stimOnset, targetIdx, targetOn, isiIdx, nextOnset, frameSum, frameCount, progress, t0, phase]);

  const stop = useCallback(
    (aborted: boolean) => {
      frame.setActive(false);
      if (aborted) {
        phase.set(PHASE.ABORTED);
        stimOnset.set(-1);
        targetOn.set(0);
      }
    },
    [frame, phase, stimOnset, targetOn],
  );

  return {
    gesture,
    start,
    stop,
    progress,
    stimOnset,
    targetOn,
    targetX,
    targetY,
    targetNoGo,
  };
}
