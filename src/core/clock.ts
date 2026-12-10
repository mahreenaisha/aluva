import type { LocalHours } from './types';

const MS_PER_HOUR = 3_600_000;

export function hourOfDay(t: LocalHours): number {
  return ((t % 24) + 24) % 24;
}

export function dayIndex(t: LocalHours): number {
  return Math.floor(t / 24);
}

export function toLocalHours(date: Date): LocalHours {
  return (date.getTime() - date.getTimezoneOffset() * 60_000) / MS_PER_HOUR;
}

export function fromLocalHours(t: LocalHours): Date {
  const utcGuess = t * MS_PER_HOUR;
  const offsetMin = new Date(utcGuess).getTimezoneOffset();
  return new Date(utcGuess + offsetMin * 60_000);
}

/** Start of the local day containing `t`. */
export function startOfDay(t: LocalHours): LocalHours {
  return dayIndex(t) * 24;
}

/** The most recent occurrence of clock hour `h` at or before `t`. */
export function previousAt(t: LocalHours, h: number): LocalHours {
  const candidate = startOfDay(t) + h;
  return candidate <= t ? candidate : candidate - 24;
}

/** The next occurrence of clock hour `h` at or after `t`. */
export function nextAt(t: LocalHours, h: number): LocalHours {
  const candidate = startOfDay(t) + h;
  return candidate >= t ? candidate : candidate + 24;
}

export function formatClock(t: LocalHours): string {
  const h = hourOfDay(t);
  let hh = Math.floor(h);
  let mm = Math.round((h - hh) * 60);
  if (mm === 60) {
    mm = 0;
    hh = (hh + 1) % 24;
  }
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatDuration(hours: number): string {
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function overlapHours(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}
