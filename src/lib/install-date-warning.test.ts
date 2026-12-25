import { describe, expect, it } from 'vitest';
import { calendarDay, formatCalendarDay, installBeforeShopCompletion, installDateConflict } from './install-date-warning';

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

describe('installDateConflict (standing message on the install details page)', () => {
  it('gives both days when the saved install date is before shop completion', () => {
    expect(installDateConflict('2026-10-26T00:00:00', '2026-10-29')).toEqual({
      installDay: '2026-10-26',
      shopDay: '2026-10-29',
    });
  });

  it('is null on the same day, when the install is later, or when a date is missing', () => {
    expect(installDateConflict('2026-10-29T16:00', '2026-10-29T07:00')).toBeNull();
    expect(installDateConflict('2026-11-02', '2026-10-29')).toBeNull();
    expect(installDateConflict(null, '2026-10-29')).toBeNull();
    expect(installDateConflict('2026-10-26', null)).toBeNull();
  });
});
