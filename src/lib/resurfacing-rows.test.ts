import { describe, expect, it } from 'vitest';
import { pickedDays } from './display-date';
import { resurfacingRows } from './resurfacing-rows';

const plan = (id: number, section: number, start: string | null) => ({ id, planning_section_id: section, scheduled_start_date: start });
const FABS = [
  { id: 1, plans: [] },
  { id: 2, plans: [plan(21, 5, '2026-04-05T23:30:00-05:00'), plan(22, 5, '2026-05-01T08:00:00-05:00'), plan(23, 7, '2026-04-05T08:00:00-05:00')] },
  { id: 3, plans: [plan(31, 5, null)] },
];
const ids = (rows: { fab_id: string; plan_id: number }[]) => rows.map((row) => [row.fab_id, row.plan_id]);

describe('resurfacingRows', () => {
  it('has a row for each resurfacing plan, and one for a FAB without any', () => {
    expect(ids(resurfacingRows(FABS))).toEqual([['1', 0], ['2', 21], ['2', 22], ['3', 31]]);
  });

  it('leaves out the plans outside the picked days', () => {
    expect(ids(resurfacingRows([FABS[1]], { start: '2026-04-01', end: '2026-04-05' }))).toEqual([['2', 21]]);
  });
});

describe('pickedDays', () => {
  it('reads a range, a single day and nothing', () => {
    const from = new Date(2026, 3, 1);
    expect(pickedDays({ from, to: new Date(2026, 3, 5) })).toEqual({ start: '2026-04-01', end: '2026-04-05' });
    expect(pickedDays({ from })).toEqual({ start: '2026-04-01', end: '2026-04-01' });
    expect(pickedDays(undefined)).toEqual({});
  });
});
