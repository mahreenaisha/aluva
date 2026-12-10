import { NitroModules } from 'react-native-nitro-modules';
import type {
  FaceLandmarker,
  FaceLandmarkerFactory,
  FaceLandmarkerOptions,
} from './specs/FaceLandmarker.nitro';

export type { FaceLandmarker, FaceLandmarkerDelegate, FaceLandmarkerOptions } from './specs/FaceLandmarker.nitro';

let factory: FaceLandmarkerFactory | null = null;

/** Returns null when the native module is not linked (e.g. Expo Go or web). */
export function createFaceLandmarker(options: FaceLandmarkerOptions): FaceLandmarker | null {
  try {
    factory ??= NitroModules.createHybridObject<FaceLandmarkerFactory>('FaceLandmarkerFactory');
    return factory.createFaceLandmarker(options);
  } catch (e) {
    console.warn('[face-landmarker] native module unavailable', e);
    return null;
  }
}
