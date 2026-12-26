import { describe, expect, it } from 'vitest';
import { allRowsForExport, pageOf, sortRows } from './whole-list';

const rows = [
  { fab_id: 12, job_name: 'beta', revenue: 300, week: 'Week 10', install_date: '2026-01-12' },
  { fab_id: 7, job_name: 'Alpha', revenue: null, week: 'Week 9', install_date: '2026-01-05' },
  { fab_id: 30, job_name: 'alpha', revenue: 1200.5, week: 'Week 2', install_date: '' },
  { fab_id: 9, job_name: 'Gamma', revenue: 300, week: 'Week 1', install_date: '2025-12-30' },
];
const ids = (list: { fab_id: number }[]) => list.map((row) => row.fab_id);

describe('sortRows', () => {
  it('returns the list as it is when no column is sorted', () => {
    expect(sortRows(rows, [])).toBe(rows);
    expect(sortRows(rows, undefined)).toBe(rows);
  });

  it('sorts numbers as numbers over the whole list', () => {
    expect(ids(sortRows(rows, [{ id: 'fab_id', desc: false }]))).toEqual([7, 9, 12, 30]);
    expect(ids(sortRows(rows, [{ id: 'fab_id', desc: true }]))).toEqual([30, 12, 9, 7]);
  });

  it('ignores case in text and reads the numbers inside it', () => {
    expect(ids(sortRows(rows, [{ id: 'job_name', desc: false }]))).toEqual([7, 30, 12, 9]);
    expect(ids(sortRows(rows, [{ id: 'week', desc: false }]))).toEqual([9, 30, 7, 12]);
    expect(ids(sortRows(rows, [{ id: 'install_date', desc: true }]))).toEqual([12, 7, 9, 30]);
  });

  it('puts rows with nothing in the column last in both directions and keeps equal rows in order', () => {
    expect(ids(sortRows(rows, [{ id: 'revenue', desc: false }]))).toEqual([12, 9, 30, 7]);
    expect(ids(sortRows(rows, [{ id: 'revenue', desc: true }]))).toEqual([30, 12, 9, 7]);
    expect(ids(sortRows(rows, [{ id: 'install_date', desc: false }]))).toEqual([9, 7, 12, 30]);
  });

  it('does not change the list it was given', () => {
    const before = ids(rows);
    sortRows(rows, [{ id: 'fab_id', desc: false }]);
    expect(ids(rows)).toEqual(before);
  });
});

describe('pageOf', () => {
  it('cuts one page out of the list', () => {
    expect(ids(pageOf(rows, { pageIndex: 0, pageSize: 3 }))).toEqual([12, 7, 30]);
    expect(ids(pageOf(rows, { pageIndex: 1, pageSize: 3 }))).toEqual([9]);
    expect(pageOf(rows, { pageIndex: 5, pageSize: 3 })).toEqual([]);
  });
});

describe('allRowsForExport', () => {
  it('puts the totals row the page shows on top of the whole list', () => {
    const total = { fab_id: 0, _isTotalRow: true };
    expect(allRowsForExport([total, rows[0]], rows)).toEqual([total, ...rows]);
  });

  it('is just the whole list when the page has no totals row', () => {
    expect(allRowsForExport([rows[0]], rows)).toBe(rows);
    expect(allRowsForExport([], rows)).toBe(rows);
  });
});
