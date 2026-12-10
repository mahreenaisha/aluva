import { createFaceLandmarker, type FaceLandmarker } from '@aluva/face-landmarker';

import { LANDMARK_IDS } from '@/core/ocularGeometry';

let instance: FaceLandmarker | null = null;
let instanceDelegate: 'gpu' | 'cpu' | null = null;

/**
 * Lazily creates the single MediaPipe instance. Created only when a camera screen
 * mounts and released afterwards, so the model's memory is never resident while
 * the user is on lightweight screens.
 */
export function acquireLandmarker(delegate: 'gpu' | 'cpu'): FaceLandmarker | null {
  if (instance && instanceDelegate === delegate) return instance;
  releaseLandmarker();
  instance = createFaceLandmarker({
    delegate,
    minFaceDetectionConfidence: 0.6,
    minFacePresenceConfidence: 0.6,
    minTrackingConfidence: 0.6,
    landmarkIds: [...LANDMARK_IDS],
  });
  instanceDelegate = instance ? delegate : null;
  return instance;
}

export function releaseLandmarker(): void {
  try {
    instance?.dispose();
  } catch {
    // Already disposed natively.
  }
  instance = null;
  instanceDelegate = null;
}
