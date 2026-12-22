import { describe, expect, it } from 'vitest';
import { formatElapsed, weekdayElapsedMs } from './weekday-elapsed';

// Naive strings parse as local time, the same way the app stores Chicago wall-clock.
const at = (value: string) => new Date(value);
const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

describe('weekdayElapsedMs', () => {
  it('counts no weekend time from Friday 15:00 to Monday 09:00', () => {
    // Fri 2026-11-06 15:00 -> midnight = 9h, Sat + Sun skipped, Mon 00:00 -> 09:00 = 9h
    expect(weekdayElapsedMs(at('2026-11-06T15:00:00'), at('2026-11-09T09:00:00'))).toBe(18 * HOUR);
  });

  it('skips both weekends in a span across two of them', () => {
    // Fri 2026-11-06 12:00 -> Mon 2026-11-16 12:00 is 10 calendar days, 4 of them weekend days
    expect(weekdayElapsedMs(at('2026-11-06T12:00:00'), at('2026-11-16T12:00:00'))).toBe(6 * 24 * HOUR);
  });

  it('starts counting on Monday when the timer starts on a Saturday', () => {
    expect(weekdayElapsedMs(at('2026-11-07T10:00:00'), at('2026-11-09T08:30:00'))).toBe(8.5 * HOUR);
  });

  it('is zero for time entirely inside a weekend', () => {
    expect(weekdayElapsedMs(at('2026-11-07T08:00:00'), at('2026-11-08T20:00:00'))).toBe(0);
  });

  it('is the plain difference on weekdays', () => {
    expect(weekdayElapsedMs(at('2026-11-10T08:00:00'), at('2026-11-10T09:15:00'))).toBe(75 * MINUTE);
  });

  it('is unaffected by the DST change that falls on a weekend (Sun 2026-11-01)', () => {
    expect(weekdayElapsedMs(at('2026-10-30T12:00:00'), at('2026-11-02T12:00:00'))).toBe(24 * HOUR);
  });

  it('returns the negative difference when end is before start', () => {
    expect(weekdayElapsedMs(at('2026-11-10T09:00:00'), at('2026-11-10T08:00:00'))).toBe(-HOUR);
  });

  it("fixes AG's example: FAB 14945 shop revision 123 (Fri 17:35 -> Wed 15:28)", () => {
    const start = at('2026-11-06T17:35:04');
    const end = at('2026-11-11T15:28:48');
    expect(formatElapsed(end.getTime() - start.getTime())).toBe('4d 21h'); // what it showed
    expect(formatElapsed(weekdayElapsedMs(start, end))).toBe('2d 21h'); // weekends left out
  });
});

describe('formatElapsed', () => {
  it('formats like the stage timers', () => {
    expect(formatElapsed(30 * 1000)).toBe('Just now');
    expect(formatElapsed(12 * MINUTE)).toBe('12m');
    expect(formatElapsed(5 * HOUR + 3 * MINUTE)).toBe('5h 3m');
    expect(formatElapsed(2 * HOUR)).toBe('2h');
    expect(formatElapsed(49 * HOUR)).toBe('2d 1h');
    expect(formatElapsed(48 * HOUR)).toBe('2d');
  });
});
