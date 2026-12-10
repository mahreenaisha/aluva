import { useCallback, useEffect, useRef, useState } from 'react';

import type { FaceSignature } from '@/core/faceSignature';
import { SampleBuffer } from '@/core/telemetryAccumulator';
import { useApp } from '@/state/appStore';
import {
  BENCHMARK_FRAMES,
  classifyTier,
  effectiveFps,
  p90,
  shouldDowngrade,
  stepDown,
  type Tier,
} from '@/vision/deviceTier';
import { useFaceTelemetry, type FaceSample } from '@/vision/useFaceTelemetry';

const FRAMING_WINDOW = 24;
const EAR_HISTORY = 72;

export interface Framing {
  confidence: number;
  faceFound: boolean;
  benchmarking: boolean;
}

export interface HudSnapshot {
  ear: number[];
  confidence: number;
}

/**
 * Camera side of a check: picks the device tier (benchmarking on first use), feeds
 * samples into a preallocated typed-array buffer while recording, and steps down the
 * tier if inference can't keep up (thermal throttling, background load).
 */
export function useOcularSession(wanted: boolean, totalMs: number) {
  const benchmark = useApp((s) => s.benchmark);
  const setBenchmark = useApp((s) => s.setBenchmark);
  const [tier, setTier] = useState<Tier>(benchmark?.tier ?? 'A');
  const cameraOn = wanted && tier !== 'D';

  const buffer = useRef<SampleBuffer | null>(null);
  const t0 = useRef<number | null>(null);
  const benchSamples = useRef<number[]>([]);
  const runInference = useRef<number[]>([]);
  const faceSigs = useRef<FaceSignature[]>([]);
  const recent = useRef<number[]>([]);
  const validRing = useRef<boolean[]>([]);
  const ear = useRef<number[]>([]);
  const activeTier = useRef<Tier>(tier);
  const downgraded = useRef(false);
  const needsBenchmark = useRef(benchmark == null);

  const onSample = useCallback(
    (s: FaceSample) => {
      const ring = validRing.current;
      ring.push(s.valid);
      if (ring.length > FRAMING_WINDOW) ring.shift();
      if (s.valid) {
        ear.current.push(s.ear);
        if (ear.current.length > EAR_HISTORY) ear.current.shift();
      }

      recent.current.push(s.inferenceMs);
      if (recent.current.length > 30) recent.current.shift();

      if (needsBenchmark.current) {
        benchSamples.current.push(s.inferenceMs);
        if (benchSamples.current.length >= BENCHMARK_FRAMES) {
          needsBenchmark.current = false;
          const measured = classifyTier(benchSamples.current);
          setBenchmark({ tier: measured, p90Ms: p90(benchSamples.current), delegate: null, at: Date.now() });
          activeTier.current = measured;
          setTier(measured);
        }
      }

      const start = t0.current;
      if (start == null || !buffer.current) return;
      const tMs = s.tMs - start;
      if (tMs < 0 || tMs > totalMs) return;
      buffer.current.push({ ...s, tMs });
      runInference.current.push(s.inferenceMs);
      if (s.faceSig && faceSigs.current.length < 45) faceSigs.current.push(s.faceSig);
      if (!downgraded.current && shouldDowngrade(recent.current, activeTier.current)) {
        downgraded.current = true;
        activeTier.current = stepDown(activeTier.current);
      }
    },
    [setBenchmark, totalMs],
  );

  const telemetry = useFaceTelemetry(tier, cameraOn, onSample);

  const [framing, setFraming] = useState<Framing>({ confidence: 0, faceFound: false, benchmarking: benchmark == null });
  const framingActive = useRef(true);
  useEffect(() => {
    if (!cameraOn) return;
    const id = setInterval(() => {
      if (!framingActive.current) return;
      const ring = validRing.current;
      const confidence = ring.length ? ring.filter(Boolean).length / FRAMING_WINDOW : 0;
      setFraming((prev) => {
        const next = { confidence, faceFound: confidence >= 0.6, benchmarking: needsBenchmark.current };
        return prev.confidence === next.confidence && prev.benchmarking === next.benchmarking ? prev : next;
      });
    }, 250);
    return () => clearInterval(id);
  }, [cameraOn]);

  useEffect(() => {
    if (benchmark && telemetry.delegate && benchmark.delegate !== telemetry.delegate && !needsBenchmark.current) {
      setBenchmark({ ...benchmark, delegate: telemetry.delegate });
    }
  }, [benchmark, telemetry.delegate, setBenchmark]);

  const beginRecording = useCallback(
    (testT0: number) => {
      framingActive.current = false;
      if (!cameraOn || !telemetry.available) return;
      buffer.current ??= new SampleBuffer(Math.ceil((totalMs / 1000) * 32));
      buffer.current.clear();
      runInference.current = [];
      faceSigs.current = [];
      t0.current = testT0;
    },
    [cameraOn, telemetry.available, totalMs],
  );

  const stopRecording = useCallback(() => {
    t0.current = null;
  }, []);

  const hudSnapshot = useCallback((): HudSnapshot => {
    const ring = validRing.current;
    return {
      ear: ear.current.slice(),
      confidence: ring.length ? ring.filter(Boolean).length / FRAMING_WINDOW : 0,
    };
  }, []);

  /** Result payload; persists a tier step-down so the next check starts at a sustainable rate. */
  const collect = useCallback(() => {
    const samples = cameraOn && telemetry.available && buffer.current && buffer.current.length > 0 ? buffer.current : null;
    const fps = effectiveFps(activeTier.current, runInference.current);
    if (downgraded.current && benchmark) setBenchmark({ ...benchmark, tier: activeTier.current, at: Date.now() });
    return {
      samples,
      expectedFps: fps,
      tier: samples ? activeTier.current : ('D' as Tier),
      downgraded: downgraded.current,
      delegate: samples ? telemetry.delegate : null,
      faceSigs: samples ? faceSigs.current.slice() : [],
    };
  }, [benchmark, cameraOn, setBenchmark, telemetry.available, telemetry.delegate]);

  return {
    cameraOn: cameraOn && telemetry.available,
    frameOutput: telemetry.frameOutput,
    tier,
    framing,
    beginRecording,
    stopRecording,
    hudSnapshot,
    collect,
  };
}
