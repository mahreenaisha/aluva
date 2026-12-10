import { toLocalHours } from '@/core/clock';
import { buildDemoSeed } from '@/core/demoSeed';
import { emptyDraft, type ScheduleDraft } from '@/core/scheduleDraft';
import type { Mode } from '@/core/types';
import { readJson, storage, writeJson } from '@/storage/mmkv';
import { exportAllSessions, replaceSessions, type SessionDetail } from '@/storage/sessionStore';

import { useApp } from './appStore';

const BACKUP_KEY = 'demo.backup';

interface DemoBackup {
  drafts: Record<Mode, ScheduleDraft>;
  sessions: SessionDetail[];
}

/**
 * Replaces drafts and check history with realistic Athlete and Duty demo data,
 * while snapshotting the user's real data so turning it off restores everything cleanly.
 */
export function enableDemoData(now = toLocalHours(new Date()), nowMs = Date.now()): void {
  const state = useApp.getState();
  if (state.demoData) return;

  const backup: DemoBackup = {
    drafts: state.drafts,
    sessions: exportAllSessions(),
  };
  writeJson(BACKUP_KEY, backup);

  const seed = buildDemoSeed(now, nowMs);
  useApp.setState({ drafts: seed.drafts, demoData: true });
  replaceSessions(seed.sessions);
}

export function disableDemoData(): void {
  const state = useApp.getState();
  if (!state.demoData) return;

  const backup = readJson<DemoBackup | null>(BACKUP_KEY, null);
  const drafts: Record<Mode, ScheduleDraft> = backup?.drafts ?? {
    athlete: emptyDraft(),
    duty: emptyDraft(),
  };
  useApp.setState({ drafts, demoData: false });
  replaceSessions(backup?.sessions ?? []);
  storage.remove(BACKUP_KEY);
}

export function setDemoData(on: boolean, now = toLocalHours(new Date()), nowMs = Date.now()): void {
  if (on) enableDemoData(now, nowMs);
  else disableDemoData();
}

export function clearDemoBackup(): void {
  storage.remove(BACKUP_KEY);
}
