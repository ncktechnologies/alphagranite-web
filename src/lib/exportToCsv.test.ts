import { describe, expect, it } from 'vitest';
import { exportRowsOf } from './exportToCsv';

interface FakeRow {
  id: number;
  subRows: FakeRow[];
}
const row = (id: number, subRows: FakeRow[] = []): FakeRow => ({ id, subRows });
const table = {
  getRowModel: () => ({ rows: [row(3), row(1)] }),
  getFilteredRowModel: () => ({ rows: [row(1), row(2, [row(21)]), row(3)] }),
  getPrePaginationRowModel: () => ({ rows: [row(3), row(1), row(2, [row(21)])] }),
} as unknown as Parameters<typeof exportRowsOf>[0];
const ids = (rows: { id: string | number }[]) => rows.map((r) => r.id);

describe('exportRowsOf', () => {
  it('exports the page on screen for "Current page"', () => {
    expect(ids(exportRowsOf(table, { currentPageOnly: true }))).toEqual([3, 1]);
  });

  it('writes a row opened on screen once, under its parent', () => {
    const child = { ...row(21), depth: 1 };
    const opened = { ...table, getRowModel: () => ({ rows: [row(2, [child]), child, row(3)] }) } as unknown as typeof table;
    expect(ids(exportRowsOf(opened, { currentPageOnly: true }))).toEqual([2, 21, 3]);
  });

  it('exports every filtered row in loaded order unless asked for the order shown', () => {
    expect(ids(exportRowsOf(table))).toEqual([1, 2, 21, 3]);
  });

  it('exports every filtered row in the order the table shows them', () => {
    expect(ids(exportRowsOf(table, { inShownOrder: true }))).toEqual([3, 1, 2, 21]);
  });
});
