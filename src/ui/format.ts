import { dayIndex, formatClock, fromLocalHours } from '@/core/clock';
import type { Band, LocalHours, Mode, TimeWindow } from '@/core/types';

export function formatWindow(w: TimeWindow, now: LocalHours): string {
  const days = dayIndex(w.start) - dayIndex(now);
  const prefix = days === 1 ? 'Tomorrow ' : days > 1 ? `In ${days} days ` : '';
  return `${prefix}${formatClock(w.start)}–${formatClock(w.end)}`;
}

export function formatMs(ms: number | null | undefined): string {
  return ms == null ? '–' : `${Math.round(ms)} ms`;
}

export function formatPct(fraction: number | null | undefined, digits = 0): string {
  return fraction == null ? '–' : `${(fraction * 100).toFixed(digits)}%`;
}

const DATE_FMT = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

export function formatSessionDate(clock: LocalHours, now: LocalHours): string {
  const diff = dayIndex(now) - dayIndex(clock);
  const day = diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : DATE_FMT.format(fromLocalHours(clock));
  return `${day}, ${formatClock(clock)}`;
}

export function modeLabel(mode: Mode): string {
  return mode === 'athlete' ? 'Athlete' : 'Duty';
}

export function bandWord(band: Band): string {
  return band === 'GREEN' ? 'Green' : band === 'AMBER' ? 'Amber' : 'Red';
}
