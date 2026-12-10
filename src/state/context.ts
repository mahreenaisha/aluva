import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { toLocalHours } from '@/core/clock';
import { scheduleOutlook, type Outlook } from '@/core/evaluate';
import { draftToSchedule } from '@/core/scheduleDraft';
import type { LocalHours, Mode, Schedule } from '@/core/types';

import { useApp } from './appStore';

const minuteNow = () => Math.floor(toLocalHours(new Date()) * 60) / 60;

/** Wall clock in LocalHours, refreshed each minute and when the app returns to foreground. */
export function useRealNow(): LocalHours {
  const [now, setNow] = useState(minuteNow);
  useEffect(() => {
    const tick = () => setNow((prev) => {
      const next = minuteNow();
      return next === prev ? prev : next;
    });
    const id = setInterval(tick, 30_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, []);
  return now;
}

export interface CheckContext {
  mode: Mode;
  now: LocalHours;
  schedule: Schedule;
}

/** The mode, clock and schedule a check would be evaluated against right now. */
export function useCheckContext(): CheckContext {
  const realNow = useRealNow();
  const mode = useApp((s) => s.mode);
  const draft = useApp((s) => s.drafts[s.mode]);

  return useMemo(
    () => ({ mode, now: realNow, schedule: draftToSchedule(draft, realNow) }),
    [mode, realNow, draft],
  );
}

export function useOutlook(ctx: CheckContext): Outlook {
  return useMemo(() => scheduleOutlook(ctx.mode, ctx.schedule, ctx.now), [ctx]);
}
