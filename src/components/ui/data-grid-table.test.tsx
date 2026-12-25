import { renderToStaticMarkup } from 'react-dom/server';
import { ColumnDef, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { describe, expect, it } from 'vitest';
import { DataGrid, type DataGridProps } from './data-grid';
import { DataGridTable } from './data-grid-table';

interface Item {
  fab_id: string;
  job_name: string;
  date: string | null;
  total_sq_ft: number;
}

const ITEMS: Item[] = [
  { fab_id: '101', job_name: 'Oak Street', date: '2026-03-02', total_sq_ft: 10 },
  { fab_id: '102', job_name: 'Elm Street', date: '2026-03-02', total_sq_ft: 5.5 },
  { fab_id: '103', job_name: 'Pine Road', date: '2026-04-10', total_sq_ft: 7 },
  { fab_id: '104', job_name: 'No date yet', date: null, total_sq_ft: 1 },
];

const COLUMNS: ColumnDef<Item>[] = [
  { id: 'fab_id', accessorKey: 'fab_id', header: 'FAB ID' },
  { id: 'job_name', accessorKey: 'job_name', header: 'JOB NAME' },
  { id: 'total_sq_ft', accessorKey: 'total_sq_ft', header: 'SQ FT' },
];

function Grid({ items = ITEMS, ...props }: Partial<DataGridProps<Item>> & { items?: Item[] }) {
  const table = useReactTable({ columns: COLUMNS, data: items, getCoreRowModel: getCoreRowModel() });
  return (
    <DataGrid table={table} recordCount={items.length} {...props}>
      <DataGridTable />
    </DataGrid>
  );
}

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('DataGridTable grouped by date', () => {
  const html = renderToStaticMarkup(<Grid groupByDate dateKey="date" groupCountNoun={['FAB', 'FABs']} />);

  it('shows the column headings once, in a header that stays at the top', () => {
    expect(count(html, '<table')).toBe(1);
    expect(count(html, '<thead')).toBe(1);
    expect(count(html, 'FAB ID')).toBe(1);
    expect(html).toMatch(/<thead[^>]*data-sticky="true"[^>]*class="[^"]*sticky top-0/);
  });

  it('keeps a group row per date with the date and how many rows it has', () => {
    expect(count(html, 'data-group-row="date"')).toBe(3);
    expect(html).toContain('03/02/2026');
    expect(html).toContain('2 FABs');
    expect(html).toContain('1 FAB<');
    expect(html).toContain('No Dates');
  });

  it('lines the totals up under their column', () => {
    // The label covers FAB ID and JOB NAME; the total sits in the SQ FT column.
    expect(html).toMatch(/data-group-row="date"><td colSpan="2"/i);
    expect(html).toContain('15.50');
  });

  it('still shows every row', () => {
    for (const item of ITEMS) expect(html).toContain(item.job_name);
  });
});

describe('DataGridTable grouped by month', () => {
  const html = renderToStaticMarkup(<Grid groupByDate dateKey="date" dateGrouping="month" />);

  it('adds a month row above its dates, still under one header', () => {
    expect(count(html, '<thead')).toBe(1);
    expect(count(html, 'data-group-row="month"')).toBe(3);
    expect(count(html, 'data-group-row="date"')).toBe(3);
    expect(html).toContain('March 2026');
    expect(html.indexOf('March 2026')).toBeLessThan(html.indexOf('03/02/2026'));
  });
});

describe('DataGridTable without grouping', () => {
  it('is unchanged: one table, no group rows, header not forced to stick', () => {
    const html = renderToStaticMarkup(<Grid />);
    expect(count(html, '<thead')).toBe(1);
    expect(html).not.toContain('data-group-row');
    expect(html).not.toContain('data-sticky');
  });

  it('shows the empty message with the header when grouped and empty', () => {
    const html = renderToStaticMarkup(<Grid items={[]} groupByDate dateKey="date" />);
    expect(count(html, '<thead')).toBe(1);
    expect(html).toContain('No data available');
  });
});
