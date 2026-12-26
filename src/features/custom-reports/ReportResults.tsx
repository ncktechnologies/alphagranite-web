import { useEffect, useMemo, useState } from 'react';
import { ColumnDef, getCoreRowModel, PaginationState, SortingState, useReactTable } from '@tanstack/react-table';
import { LoaderCircle } from 'lucide-react';
import { Card, CardFooter, CardHeader, CardHeading, CardTable, CardTitle, CardToolbar } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { getFabIdLink, getJobNameLink, renderLink } from '@/lib/reportLinks';
import { useRunCustomReportQuery } from './api';
import { errorText, formatValue } from './definition';
import type { ReportSort, ResultColumn, ResultRow, ResultValue, RunBody } from './types';

const NO_ROWS: ResultRow[] = [];
/** The totals are the last row of each page. */
const TOTALS_ID = 'totals';

const NO_COLUMNS: ResultColumn[] = [];

const widthOf = (column: ResultColumn) => {
  if (column.type === 'yes_no') return 120;
  if (column.type === 'text' || column.type === 'choice') return 190;
  return 140;
};

function ReportCell({ column, row }: { column: ResultColumn; row: ResultRow }) {
  const text = formatValue(column, row[column.key]);
  if (text === '-') return <span className="text-muted-foreground">-</span>;
  if (column.link === 'fab' && row._fab_id) return renderLink({ ...getFabIdLink(Number(row._fab_id)), text });
  const job = column.link === 'job' ? getJobNameLink(text, Number(row._job_id) || undefined) : null;
  return job ? renderLink(job) : <span className="tabular-nums">{text}</span>;
}

function TotalCell({ column, value, first }: { column: ResultColumn; value: ResultValue | undefined; first: boolean }) {
  if (value === null || value === undefined) return first ? <strong className="font-semibold">Total of all rows</strong> : null;
  return <strong className="font-semibold tabular-nums">{formatValue(column, value)}</strong>;
}

interface ReportResultsProps {
  title: string;
  body: RunBody;
  sort: ReportSort | null;
  onSortChange: (sort: ReportSort | null) => void;
  actions?: React.ReactNode;
}

/** A report's rows, sorted and paged by the server. */
export function ReportResults({ title, body, sort, onSortChange, actions }: ReportResultsProps) {
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });
  const bodyKey = JSON.stringify(body);
  useEffect(() => setPagination((current) => ({ ...current, pageIndex: 0 })), [bodyKey]);

  const { data, error, isFetching, isLoading } = useRunCustomReportQuery({
    body,
    page: pagination.pageIndex + 1,
    pageSize: pagination.pageSize,
  });
  const resultColumns = data?.columns ?? NO_COLUMNS;
  const total = data?.total ?? 0;
  const totals = data?.totals;
  const rows = useMemo(() => (data && totals && data.rows.length ? [...data.rows, { ...totals, _row_id: TOTALS_ID }] : (data?.rows ?? NO_ROWS)), [data, totals]);

  const columns = useMemo<ColumnDef<ResultRow>[]>(
    () =>
      resultColumns.map((column, index) => ({
        id: column.key,
        accessorFn: (row) => row[column.key],
        header: ({ column: header }) => <DataGridColumnHeader title={column.label} column={header} visibility={false} />,
        cell: ({ row }) =>
          row.id === TOTALS_ID ? (
            <TotalCell column={column} value={row.original[column.key]} first={index === 0} />
          ) : (
            <ReportCell column={column} row={row.original} />
          ),
        size: widthOf(column),
        enableSorting: true,
        meta: { headerTitle: column.label },
      })),
    [resultColumns],
  );
  const sorting = useMemo<SortingState>(() => (sort ? [{ id: sort.column, desc: sort.direction === 'desc' }] : []), [sort]);

  const table = useReactTable({
    columns,
    data: rows,
    getRowId: (row, index) => String(row._row_id ?? index),
    pageCount: Math.ceil(total / pagination.pageSize),
    state: { pagination, sorting },
    onPaginationChange: setPagination,
    onSortingChange: (updater) => {
      const [next] = typeof updater === 'function' ? updater(sorting) : updater;
      onSortChange(next ? { column: next.id, direction: next.desc ? 'desc' : 'asc' } : null);
    },
    manualPagination: true,
    manualSorting: true,
    sortDescFirst: false,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <DataGrid
      table={table}
      recordCount={total}
      isLoading={isLoading}
      emptyMessage="No rows match this report's filters."
      tableLayout={{ cellBorder: true, columnsResizable: true, width: 'fixed' }}
    >
      <Card className="min-w-0">
        <CardHeader className="border-b py-3.5">
          <CardHeading>
            <CardTitle className="flex items-center gap-2">
              {title}
              {isFetching && <LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-label="Loading rows" />}
            </CardTitle>
            <p className="text-sm text-muted-foreground" data-testid="report-row-count">
              {data && !error ? `${total.toLocaleString('en-US')} ${total === 1 ? 'row' : 'rows'}` : '\u00A0'}
            </p>
          </CardHeading>
          <CardToolbar className="flex-wrap">{actions}</CardToolbar>
        </CardHeader>
        {error ? (
          <p role="alert" className="px-5 py-12 text-center text-sm text-destructive">
            {errorText(error, 'The report could not be loaded. Try again.')}
          </p>
        ) : (
          <>
            {!!data?.hidden_columns.length && (
              <p className="border-b px-5 py-3 text-sm text-muted-foreground">
                Left out because you don't have access: {data.hidden_columns.join(', ')}
              </p>
            )}
            <CardTable>
              <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-260px)] [&>[data-radix-scroll-area-viewport]]:pb-4">
                <DataGridTable />
                <ScrollBar orientation="horizontal" className="h-3 bg-scrollbar-track" />
              </ScrollArea>
            </CardTable>
            <CardFooter>
              <DataGridPagination sizes={[25, 50, 100, 200]} />
            </CardFooter>
          </>
        )}
      </Card>
    </DataGrid>
  );
}
