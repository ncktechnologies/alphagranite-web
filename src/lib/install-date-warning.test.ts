import { describe, expect, it } from 'vitest';
import { calendarDay, formatCalendarDay, installBeforeShopCompletion } from './install-date-warning';

describe('installBeforeShopCompletion (P2-01)', () => {
  it('warns when the install day is before the shop est. completion day', () => {
    expect(installBeforeShopCompletion('2026-12-28', '2026-12-30')).toBe('2026-12-30');
    expect(installBeforeShopCompletion('2026-12-29T08:00', '2026-12-30T00:00:00')).toBe('2026-12-30');
  });

  it('does not warn on the same day, whatever the times', () => {
    expect(installBeforeShopCompletion('2026-12-30T07:00', '2026-12-30T17:00:00')).toBeNull();
    expect(installBeforeShopCompletion('2026-12-30', '2026-12-30')).toBeNull();
  });

  it('does not warn when the install is after', () => {
    expect(installBeforeShopCompletion('2027-01-04', '2026-12-30')).toBeNull();
  });

  it('does not warn when either date is missing', () => {
    expect(installBeforeShopCompletion('2026-12-28', null)).toBeNull();
    expect(installBeforeShopCompletion('2026-12-28', '')).toBeNull();
    expect(installBeforeShopCompletion(undefined, '2026-12-30')).toBeNull();
    expect(installBeforeShopCompletion('not a date', '2026-12-30')).toBeNull();
  });
});

describe('calendarDay', () => {
  it('reads the day from date strings and Dates', () => {
    expect(calendarDay('2026-12-30T23:59:59')).toBe('2026-12-30');
    expect(calendarDay(new Date(2026, 11, 30, 23, 0))).toBe('2026-12-30');
  });
});

describe('formatCalendarDay', () => {
  it('formats a day for the warning text', () => {
    expect(formatCalendarDay('2026-12-30')).toBe('Dec 30, 2026');
  });
});
