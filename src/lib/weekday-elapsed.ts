/**
 * Stage timers that don't count weekends (PMVP P1-06).
 *
 * AG: "shop revision requested on Friday pm ... was going on for 2 days but
 * that was the weekend. It shouldn't time the weekend."
 *
 * Dates in this app hold Chicago wall-clock time in their local fields (see
 * lib/app-timezone.ts), so getDay() and local midnights are Chicago days.
 * Saturdays and Sundays are skipped entirely; every other day counts around
 * the clock, so a timer still reads in calendar-like days and hours.
 */
import { addDays, startOfDay } from 'date-fns';

const SATURDAY = 6;
const SUNDAY = 0;

export const isWeekend = (date: Date): boolean => date.getDay() === SATURDAY || date.getDay() === SUNDAY;

/**
 * Milliseconds from start to end, leaving out Saturdays and Sundays.
 * Returns the (negative) raw difference when end is before start, so callers
 * can still tell "not started yet" apart from zero.
 */
export function weekdayElapsedMs(start: Date, end: Date): number {
  const startMs = start.getTime();
  const endMs = end.getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return NaN;
  if (endMs <= startMs) return endMs - startMs;

  let total = 0;
  let cursor = start;
  while (cursor.getTime() < endMs) {
    const nextMidnight = startOfDay(addDays(cursor, 1));
    const segmentEnd = nextMidnight.getTime() < endMs ? nextMidnight : end;
    if (!isWeekend(cursor)) total += segmentEnd.getTime() - cursor.getTime();
    cursor = segmentEnd;
  }
  return total;
}

/** "2d 21h", "5h 3m", "12m", "Just now": the stage timers' display format. */
export function formatElapsed(ms: number): string {
  const minutes = Math.floor(Math.floor(ms / 1000) / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) {
    const remainingHours = hours % 24;
    return `${days}d ${remainingHours > 0 ? `${remainingHours}h` : ''}`.trim();
  }
  if (hours > 0) {
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes > 0 ? `${remainingMinutes}m` : ''}`.trim();
  }
  return minutes > 0 ? `${minutes}m` : 'Just now';
}
