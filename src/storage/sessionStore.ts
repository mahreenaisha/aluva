import { create } from 'zustand';

import type { PeakWindow, RiskWindow } from '@/core/peakWindow';
import type { Baseline } from '@/core/pvtAnalyzer';
import type {
  Band,
  FusionResult,
  LocalHours,
  Mode,
  OcularResult,
  PvtResult,
  Schedule,
} from '@/core/types';
import type { Tier } from '@/vision/deviceTier';

import { readJson, storage, writeJson } from './mmkv';

export const MAX_SESSIONS = 120;

/** Small record kept in the index; enough to draw Home and History without details. */
export interface SessionSummary {
  id: string;
  createdAt: number;
  clock: LocalHours;
  mode: Mode;
  score: number;
  band: Band;
  cameraTrusted: boolean;
  deep: boolean;
}

export interface SessionDevice {
  model: string;
  tier: Tier;
  delegate: 'gpu' | 'cpu' | null;
  refreshHz: number | null;
  effectiveFps: number;
  downgraded: boolean;
}

export interface SessionDetail extends SessionSummary {
  schedule: Schedule;
  scheduleScore: number | null;
  reservoir: number;
  peakWindow: PeakWindow | null;
  riskWindow: RiskWindow | null;
  pvt: PvtResult;
  ocular: OcularResult | null;
  fusion: FusionResult;
  baseline: Baseline;
  device: SessionDevice;
}

const INDEX_KEY = 'sessions.index';
const detailKey = (id: string) => `session.${id}`;

interface SessionsState {
  index: SessionSummary[];
}

export const useSessions = create<SessionsState>(() => ({
  index: readJson<SessionSummary[]>(INDEX_KEY, []),
}));

export function newSessionId(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function reloadSessions(): void {
  useSessions.setState({ index: readJson<SessionSummary[]>(INDEX_KEY, []) });
}

export function saveSession(detail: SessionDetail): void {
  writeJson(detailKey(detail.id), detail);
  const summary: SessionSummary = {
    id: detail.id,
    createdAt: detail.createdAt,
    clock: detail.clock,
    mode: detail.mode,
    score: detail.score,
    band: detail.band,
    cameraTrusted: detail.cameraTrusted,
    deep: detail.deep,
  };
  // Disk is the source of truth, so a stale in-memory index cannot drop earlier checks.
  const stored = readJson<SessionSummary[]>(INDEX_KEY, []).filter((s) => s.id !== detail.id);
  const index = [summary, ...stored];
  for (const dropped of index.splice(MAX_SESSIONS)) storage.remove(detailKey(dropped.id));
  writeJson(INDEX_KEY, index);
  useSessions.setState({ index });
}

export function loadSession(id: string): SessionDetail | null {
  return readJson<SessionDetail | null>(detailKey(id), null);
}

export function exportAllSessions(): SessionDetail[] {
  const index = readJson<SessionSummary[]>(INDEX_KEY, []);
  const out: SessionDetail[] = [];
  for (const s of index) {
    const detail = loadSession(s.id);
    if (detail) out.push(detail);
  }
  return out;
}

export function replaceSessions(details: readonly SessionDetail[]): void {
  clearSessions();
  const kept = [...details]
    .sort((a, b) => b.clock - a.clock || b.createdAt - a.createdAt)
    .slice(0, MAX_SESSIONS);
  const index: SessionSummary[] = kept.map((d) => {
    writeJson(detailKey(d.id), d);
    return {
      id: d.id,
      createdAt: d.createdAt,
      clock: d.clock,
      mode: d.mode,
      score: d.score,
      band: d.band,
      cameraTrusted: d.cameraTrusted,
      deep: d.deep,
    };
  });
  writeJson(INDEX_KEY, index);
  useSessions.setState({ index });
}

export function clearSessions(): void {
  const ids = new Set(
    [...readJson<SessionSummary[]>(INDEX_KEY, []), ...useSessions.getState().index].map((s) => s.id),
  );
  for (const id of ids) storage.remove(detailKey(id));
  storage.remove(INDEX_KEY);
  useSessions.setState({ index: [] });
}
