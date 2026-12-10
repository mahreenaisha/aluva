import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrameOutput, type CameraFrameOutput } from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';

import { extractFaceSignature, type FaceSignature } from '@/core/faceSignature';
import { sampleFromRaw } from '@/core/ocularGeometry';
import type { OcularSample } from '@/core/types';

import { TIERS, type Tier } from './deviceTier';
import { acquireLandmarker, releaseLandmarker } from './faceLandmarker';

export interface FaceSample extends OcularSample {
  inferenceMs: number;
  faceSig: FaceSignature | null;
}

export interface FaceTelemetry {
  frameOutput: CameraFrameOutput;
  available: boolean;
  delegate: 'gpu' | 'cpu' | null;
}

/**
 * Runs Face Landmarker on the camera thread and delivers compact samples to JS.
 * Sample time is stamped on the camera thread (minus inference time, i.e. close to
 * capture time) and re-based onto the JS clock with a min-delay offset estimate, so
 * blink durations are free of JS-thread scheduling jitter.
 */
export function useFaceTelemetry(
  tier: Tier,
  enabled: boolean,
  onSample: (sample: FaceSample) => void,
): FaceTelemetry {
  const cfg = TIERS[tier];
  const landmarker = useMemo(
    () => (enabled && cfg.fps > 0 ? acquireLandmarker(cfg.delegate) : null),
    [enabled, cfg.fps, cfg.delegate],
  );

  useEffect(() => () => releaseLandmarker(), []);

  const onSampleRef = useRef(onSample);
  useLayoutEffect(() => {
    onSampleRef.current = onSample;
  });
  const clockOffset = useRef<number | null>(null);

  const deliver = useMemo(
    () => (sample: OcularSample, inferenceMs: number, frameClock: number, faceSig: FaceSignature | null) => {
      const offset = performance.now() - frameClock;
      if (clockOffset.current == null || offset < clockOffset.current) clockOffset.current = offset;
      onSampleRef.current({ ...sample, tMs: sample.tMs + clockOffset.current, inferenceMs, faceSig });
    },
    [],
  );

  const frameOutput = useFrameOutput({
    pixelFormat: 'rgb',
    targetResolution: cfg.fps > 0 ? cfg.resolution : TIERS.C.resolution,
    dropFramesWhileBusy: true,
    onFrame(frame) {
      'worklet';
      if (landmarker == null) {
        frame.dispose();
        return;
      }
      const raw = landmarker.detect(frame);
      frame.dispose();
      const now = performance.now();
      const sample = sampleFromRaw(raw, now - (raw[1] ?? 0));
      const faceSig = sample.valid ? extractFaceSignature(raw) : null;
      scheduleOnRN(deliver, sample, raw[1] ?? 0, now, faceSig);
    },
  });

  return { frameOutput, available: landmarker != null, delegate: landmarker?.delegate ?? null };
}
