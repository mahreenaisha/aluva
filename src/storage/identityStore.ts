import type { FaceSignature } from '@/core/faceSignature';

import { readJson, storage, writeJson } from './mmkv';

export interface IdentityProfile {
  vector: FaceSignature;
  enrolledAt: number;
  samples: number;
}

const KEY = 'identity.faceSignature';

export function getIdentityProfile(): IdentityProfile | null {
  return readJson<IdentityProfile | null>(KEY, null);
}

export function saveIdentitySignature(
  vector: FaceSignature,
  samples: number,
  enrolledAt = Date.now(),
): void {
  writeJson(KEY, { vector, enrolledAt, samples } satisfies IdentityProfile);
}

export function resetIdentityProfile(): void {
  storage.remove(KEY);
}
