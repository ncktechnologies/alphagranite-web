import { format } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { localDate } from './local-date';

describe('localDate', () => {
  it('keeps a bare day on that day, wherever the viewer is', () => {
    const date = localDate('2026-12-21');
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 11, 21, 0]);
    expect(format(localDate('2026-01-01'), 'MMM dd, yyyy')).toBe('Jan 01, 2026');
  });
  it('leaves times and dates as they are', () => {
    expect(localDate('2026-12-21T23:30:00').getHours()).toBe(23);
    const now = new Date();
    expect(localDate(now).getTime()).toBe(now.getTime());
    expect(Number.isNaN(localDate('TOTAL').getTime())).toBe(true);
  });
});
