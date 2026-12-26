import { describe, expect, it } from 'vitest';
import { shopStatusGroups, shopStatusRows } from './shop-status-rows';

const fab = (id: number, date: string | null, extra = {}) => ({
  id, shop_est_completion_date: date, no_of_pieces: 2, total_sqft: 10, wj_linft: 1, edging_linft: 2, miter_linft: 3, cnc_linft: 4, ...extra,
});

describe('shopStatusRows', () => {
  it('puts the plans under their FAB and reads each stage from its first plan', () => {
    const [row] = shopStatusRows([fab(1, '2026-06-02', {
      plans: [
        { id: 11, planning_section_id: 8, work_percentage: 40, workstation_name: 'WJ 1' },
        { id: 12, planning_section_id: 9 },
      ],
    })]);
    expect(row.data.wj_progress).toEqual({ completed: 0.4, percent: 40, total: 1, unit: 'LF' });
    expect(row.data.cut_progress.percent).toBe(0);
    expect(row.subRows.map((sub) => sub.type === 'plan' && [sub.plan.plan_id, sub.plan.plan_name, sub.stage_total])).toEqual([
      [11, 'WJ', 1],
      [12, 'EDGING', 2],
    ]);
  });
});

describe('shopStatusGroups', () => {
  const rows = shopStatusRows([fab(5, '2026-07-01'), fab(1, '2026-06-02'), fab(9, '2026-06-02'), fab(2, '2026-06-01'), fab(3, null)]);
  const groups = shopStatusGroups(rows);

  it('follows the order of the list, days and FABs alike', () => {
    expect(groups.map((month) => month.monthDisplay)).toEqual(['JULY 2026', 'JUNE 2026', 'UNSCHEDULED']);
    expect(groups[1].days.map((day) => [day.dayDisplay, day.parents.map((row) => row.data.fab_id)])).toEqual([
      ['Tue 06/02/2026', ['1', '9']],
      ['Mon 06/01/2026', ['2']],
    ]);
    expect(groups[2].days[0].dayDisplay).toBe('');
  });

  it('adds up each day and month', () => {
    expect(groups[1].days[0].totals).toEqual({ pieces: 4, sqft: 20, wj: 2, edging: 4, miter: 6, cnc: 8 });
    expect(groups[1].totals.pieces).toBe(6);
  });
});
