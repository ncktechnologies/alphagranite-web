import { describe, expect, it } from 'vitest';
import { createTable, getCoreRowModel, type ColumnDef, type Table } from '@tanstack/react-table';
import { tableCsv } from './exportToCsv';

interface Line {
  fab_id: number | string;
  job_name: string;
  revenue: number;
  _isTotalRow?: boolean;
}

const lines: Line[] = [
  { fab_id: 3, job_name: 'Gamma', revenue: 300 },
  { fab_id: 1, job_name: 'Alpha', revenue: 1200.5 },
  { fab_id: 2, job_name: 'Beta', revenue: 0 },
];

const money = (value: number) => 'USD ' + value.toFixed(2);

const lineColumns: ColumnDef<Line>[] = [
  { accessorKey: 'fab_id', header: 'FAB ID' },
  {
    id: 'fab_info',
    accessorFn: (row) => row.job_name,
    header: 'FAB INFO',
    meta: { format: (value: string, row: Line) => value + ' #' + row.fab_id },
  },
  { accessorKey: 'revenue', header: 'REVENUE', meta: { format: money } },
  { id: 'actions', header: 'ACTIONS', meta: { format: () => '' } },
];

const tableOf = (data: Line[], columnVisibility: Record<string, boolean> = {}): Table<Line> =>
  createTable<Line>({
    data,
    columns: lineColumns,
    getCoreRowModel: getCoreRowModel(),
    state: { columnVisibility, columnPinning: { left: [], right: [] }, columnOrder: [] },
    onStateChange: () => {},
    renderFallbackValue: null,
  });

describe('tableCsv', () => {
  it('exports the whole list with the columns, headings and formats of the page the table shows', () => {
    const page = tableOf(lines.slice(0, 2));
    const whole = tableOf(lines);
    // The table holds one page; `data` hands it every record.
    expect(tableCsv(page, { data: lines })).toEqual(tableCsv(whole));
    expect(tableCsv(page, { data: lines })).toEqual({
      headers: ['FAB ID', 'FAB INFO', 'REVENUE'],
      rows: [
        ['3', 'Gamma #3', 'USD 300.00'],
        ['1', 'Alpha #1', 'USD 1200.50'],
        ['2', 'Beta #2', 'USD 0.00'],
      ],
    });
    expect(tableCsv(page)?.rows).toHaveLength(2);
  });

  it('keeps the order it is given, totals row first', () => {
    const total: Line = { fab_id: 'TOTAL', job_name: '', revenue: 1500.5, _isTotalRow: true };
    const csv = tableCsv(tableOf(lines.slice(0, 1)), { data: [total, lines[1], lines[2], lines[0]] });
    expect(csv?.rows.map((cells) => cells[0])).toEqual(['TOTAL', '1', '2', '3']);
  });

  it('leaves out a column the user has hidden', () => {
    const csv = tableCsv(tableOf(lines.slice(0, 1), { revenue: false }), { data: lines });
    expect(csv?.headers).toEqual(['FAB ID', 'FAB INFO']);
  });

  it('has nothing to export for an empty list', () => {
    expect(tableCsv(tableOf(lines), { data: [] })).toBeNull();
  });
});
