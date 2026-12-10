import * as Device from 'expo-device';

import { PARAMS } from '@/core/params';
import { computeBaseline, priorForTier, type Baseline } from '@/core/pvtAnalyzer';
import type { Tier } from '@/vision/deviceTier';

import { readJson, storage, writeJson } from './mmkv';

interface BaselineEntry {
  at: number;
  medianMs: number;
}

const DAY_MS = 86_400_000;
const MAX_ENTRIES = 30;

/**
 * Touch and display latency differ per handset, so the baseline is keyed to the
 * device model and starts fresh on a new phone.
 */
export const deviceKey: string =
  [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || 'unknown-device';

const key = () => `baseline.${deviceKey}`;

function recent(entries: BaselineEntry[], nowMs: number): BaselineEntry[] {
  const horizon = nowMs - PARAMS.pvt.baselineWindowDays * DAY_MS;
  return entries.filter((e) => e.at >= horizon).slice(-MAX_ENTRIES);
}

export function getBaseline(tier: Tier, nowMs = Date.now()): Baseline {
  const entries = recent(readJson<BaselineEntry[]>(key(), []), nowMs);
  return computeBaseline(
    entries.map((e) => e.medianMs),
    priorForTier(tier),
  );
}

export function recordBaselineSession(medianMs: number, nowMs = Date.now()): void {
  const entries = recent(readJson<BaselineEntry[]>(key(), []), nowMs);
  entries.push({ at: nowMs, medianMs });
  writeJson(key(), entries);
}

export function resetBaseline(): void {
  storage.remove(key());
}
