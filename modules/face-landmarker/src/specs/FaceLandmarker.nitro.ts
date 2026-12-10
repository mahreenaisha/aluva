import type { HybridObject } from 'react-native-nitro-modules';
import type { Frame } from 'react-native-vision-camera';

export type FaceLandmarkerDelegate = 'gpu' | 'cpu';

export interface FaceLandmarkerOptions {
  /** Preferred delegate. Falls back to CPU if the GPU delegate cannot initialise. */
  delegate: FaceLandmarkerDelegate;
  minFaceDetectionConfidence: number;
  minFacePresenceConfidence: number;
  minTrackingConfidence: number;
  /** MediaPipe landmark indices to export, in order. */
  landmarkIds: number[];
}

/**
 * Runs MediaPipe Face Landmarker on a VisionCamera Frame and returns a flat payload:
 * [faceFound, inferenceMs, uprightAspect, ...(x, y, z) per requested landmark, ...4x4 matrix].
 * No pixels leave native code; the frame is only read, never copied to JS.
 */
export interface FaceLandmarker extends HybridObject<{ ios: 'swift'; android: 'kotlin' }> {
  detect(frame: Frame): number[];
  /** The delegate actually in use after initialisation. */
  readonly delegate: FaceLandmarkerDelegate;
}

export interface FaceLandmarkerFactory extends HybridObject<{ ios: 'swift'; android: 'kotlin' }> {
  createFaceLandmarker(options: FaceLandmarkerOptions): FaceLandmarker;
}
