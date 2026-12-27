// pages/reports/WeeklyTrends.tsx
import { useMemo, useState } from 'react';
import { flexRender, ColumnDef, getCoreRowModel, getSortedRowModel, PaginationState, SortingState, useReactTable } from '@tanstack/react-table';
import { format } from 'date-fns';
import { localDate } from '@/lib/local-date';
import { DateRange } from 'react-day-picker';
import { CalendarDays } from 'lucide-react';
import { useGetWeeklyTrendsQuery } from '@/store/api/report';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { Card, CardHeader, CardToolbar, CardTable, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { DataGridExportMenu } from '@/components/ui/data-grid-export';
import { allRowsForExport, pageOf, sortRows } from '@/lib/whole-list';
import { cn } from '@/lib/utils';
import { BackButton } from '@/components/common/BackButton';
import { DrillChart, DrillStatWidget, DrillValue, ReportDrillProvider } from '@/components/reports/ReportDrill';
import { FigureDrills, sqftByWeekChart } from '@/lib/report-drill';
import { countLabel } from '@/lib/time-in-stage';
import { getLockedCellProps } from '@/components/ui/data-grid-table';

interface TrendRow {
    week_start: string;
    sqft_templated: number;
    sqft_not_templated: number;
    fabs_created: number;
    installs_completed: number;
    revenue: number;
    gross_profit: number;
    sqft_installed: number;
    drills?: FigureDrills;
}

const wholeNumber = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 0 });

export function WeeklyTrendsReport() {
    // Date range state
    const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [month, setMonth] = useState(new Date());

    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 100 });
    const [sorting, setSorting] = useState<SortingState>([]);

    // Build query params
    const queryParams = useMemo(() => {
        const params: { from_date?: string; to_date?: string } = {};
        if (dateRange?.from) {
            params.from_date = format(dateRange.from, 'yyyy-MM-dd');
            params.to_date = dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : format(dateRange.from, 'yyyy-MM-dd');
        }
        return Object.keys(params).length ? params : undefined;
    }, [dateRange]);

    const { data, isLoading } = useGetWeeklyTrendsQuery(queryParams);

    const trends: TrendRow[] = useMemo(() => data?.data?.weekly_trends ?? [], [data]);
    const summary = data?.data?.summary;
    const summaryDrills: FigureDrills | undefined = data?.data?.summary_drills;
    const weekChart = useMemo(() => sqftByWeekChart(data?.data?.series?.sqft_by_week), [data]);
    const weeks = useMemo(() => data?.data?.weeks ?? trends.length, [data]);

    // Compute totals
    const totals = useMemo(() => {
        if (!trends.length) return null;
        return {
            sqft_templated: trends.reduce((sum, r) => sum + (r.sqft_templated || 0), 0),
            sqft_not_templated: trends.reduce((sum, r) => sum + (r.sqft_not_templated || 0), 0),
            fabs_created: trends.reduce((sum, r) => sum + r.fabs_created, 0),
            installs_completed: trends.reduce((sum, r) => sum + r.installs_completed, 0),
            revenue: trends.reduce((sum, r) => sum + r.revenue, 0),
            gross_profit: trends.reduce((sum, r) => sum + r.gross_profit, 0),
            sqft_installed: trends.reduce((sum, r) => sum + r.sqft_installed, 0),
        };
    }, [trends]);

    // Slice trends for current page
    // The whole list in the order of the sorted column; the table shows one page of it.
    const sortedRows = useMemo(() => sortRows(trends, sorting), [trends, sorting]);
    const slicedTrends = useMemo(() => pageOf(sortedRows, pagination), [sortedRows, pagination]);

    // Prepends total row to slicedTrends if totals exist (always visible)
    const displayRows = useMemo(() => {
        if (!totals) return slicedTrends;
        const totalRow: any = {
            week_start: 'TOTAL',
            sqft_templated: totals.sqft_templated,
            sqft_not_templated: totals.sqft_not_templated,
            fabs_created: totals.fabs_created,
            installs_completed: totals.installs_completed,
            revenue: totals.revenue,
            gross_profit: totals.gross_profit,
            sqft_installed: totals.sqft_installed,
            drills: {
                fabs_created: summaryDrills?.fabs_created,
                installs_completed: summaryDrills?.installs_completed,
                sqft_installed: summaryDrills?.sqft_installed,
            },
            _isTotalRow: true,
        };
        return [totalRow, ...slicedTrends];
    }, [totals, slicedTrends, summaryDrills]);

    // ─── Columns with sorting ────────────────────────────────────────────────
    const columns = useMemo<ColumnDef<TrendRow>[]>(() => [
        {
            accessorKey: 'week_start',
            header: ({ column }) => <DataGridColumnHeader title="WEEK STARTING" column={column} />,
            cell: ({ row }) => {
                const val = row.original.week_start;
                if (!val || val === 'TOTAL') return '—';
                try {
                    return format(localDate(val), 'MMM dd, yyyy');
                } catch {
                    return val;
                }
            },
            size: 140,
            enableSorting: true,
            meta: { format: (value: string) => { if (!value || value === 'TOTAL') return '—'; try { return format(localDate(value), 'MMM dd, yyyy'); } catch { return value; } } },
        },
        {
            accessorKey: 'sqft_templated',
            header: ({ column }) => <DataGridColumnHeader title="SQFT TEMPLATED" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.sqft_templated}>{row.original.sqft_templated?.toFixed(0) ?? '0'}</DrillValue>,
            size: 150,
            enableSorting: true,
            meta: { format: (value: number) => value?.toFixed(0) ?? '0' },
        },
        {
            accessorKey: 'sqft_not_templated',
            header: ({ column }) => <DataGridColumnHeader title="SQFT NOT TEMPLATED" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.sqft_not_templated}>{row.original.sqft_not_templated?.toFixed(0) ?? '0'}</DrillValue>,
            size: 150,
            enableSorting: true,
            meta: { format: (value: number) => value?.toFixed(0) ?? '0' },
        },
        {
            accessorKey: 'sqft_installed',
            header: ({ column }) => <DataGridColumnHeader title="SQFT INSTALLED" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.sqft_installed}>{row.original.sqft_installed.toFixed(0)}</DrillValue>,
            size: 130,
            enableSorting: true,
            meta: { format: (value: number) => value?.toFixed(0) ?? '0' },
        },
        {
            accessorKey: 'installs_completed',
            header: ({ column }) => <DataGridColumnHeader title="INSTALLS COMPLETED" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.installs_completed}>{row.original.installs_completed}</DrillValue>,
            size: 150,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
        {
            accessorKey: 'fabs_created',
            header: ({ column }) => <DataGridColumnHeader title="FABS CREATED" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.fabs_created}>{row.original.fabs_created}</DrillValue>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },

        {
            accessorKey: 'revenue',
            header: ({ column }) => <DataGridColumnHeader title="REVENUE" column={column} />,
            cell: ({ row }) => `$${row.original.revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
            size: 130,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00') },
        },
        {
            accessorKey: 'gross_profit',
            header: ({ column }) => <DataGridColumnHeader title="GROSS PROFIT" column={column} />,
            cell: ({ row }) => `$${row.original.gross_profit?.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
            size: 130,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00') },
        },

    ], []);

    // Export CSV > All pages: every row in the order shown, under the totals row.
    const allRows = useMemo(() => allRowsForExport(displayRows, sortedRows), [displayRows, sortedRows]);

    const table = useReactTable({
        columns,
        data: displayRows,
        getRowId: (row) => row.week_start === 'TOTAL' ? 'total' : `${row.week_start}-${row.fabs_created}`,
        state: { pagination, sorting },
        onPaginationChange: setPagination,
        onSortingChange: (updater) => {
            setSorting(updater);
            setPagination((current) => ({ ...current, pageIndex: 0 }));
        },
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        manualPagination: true,
        // The whole list is sorted before the page is cut from it (sortedRows).
        manualSorting: true,
        pageCount: Math.ceil(trends.length / pagination.pageSize),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
        meta: {
            getRowAttributes: (row) => {
                if (row.original._isTotalRow) {
                    return { className: 'bg-primary-soft font-semibold [&>td]:border-0' };
                }
                return {};
            },
        },
    });

    if (isLoading) return <div className="p-5 text-text-foreground">Loading weekly trends...</div>;

    const getTitle = () => {
        if (dateRange?.from) {
            return dateRange.to
                ? `${format(dateRange.from, 'MMM dd, yyyy')} – ${format(dateRange.to, 'MMM dd, yyyy')}`
                : format(dateRange.from, 'MMM dd, yyyy');
        }
        return `Last ${weeks} Weeks`;
    };

    return (
        <ReportDrillProvider>
        <div className="flex flex-col gap-5 p-5">
            {/* Header with filters */}
            <div className="flex items-center justify-between flex-wrap gap-3">
                <h1 className="text-2xl font-semibold text-secondary-foreground">Install & Template Trends</h1>
                <div className="flex items-center gap-2 flex-wrap">
                    <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" className={cn('w-[260px] justify-start text-left font-normal h-[34px]', !dateRange && 'text-muted-foreground')}>
                                <CalendarDays className="mr-2 h-4 w-4" />
                                {dateRange?.from ? (dateRange.to ? `${format(dateRange.from, 'MMM dd')} - ${format(dateRange.to, 'MMM dd, yyyy')}` : format(dateRange.from, 'MMM dd, yyyy')) : 'Filter by Date Range'}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                            <Calendar mode="range" month={month} onMonthChange={setMonth} selected={tempDateRange} onSelect={setTempDateRange} numberOfMonths={2} />
                            <div className="flex justify-end gap-2 p-3 border-t">
                                <Button variant="outline" size="sm" onClick={() => { setTempDateRange(undefined); setDateRange(undefined); setIsDatePickerOpen(false); }}>Reset</Button>
                                <Button size="sm" onClick={() => { setDateRange(tempDateRange); setIsDatePickerOpen(false); }}>Apply</Button>
                            </div>
                        </PopoverContent>
                    </Popover>
                    {dateRange && <Button variant="ghost" size="sm" onClick={() => setDateRange(undefined)}>Clear</Button>}
                    <DataGridExportMenu table={table} filename="weekly-trends" allRows={allRows} totalRows={trends.length} className="h-[34px]" />
                    <BackButton/>
                </div>
            </div>

            {summary && (
                <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
                    <DrillStatWidget label="Sq ft templated" value={wholeNumber(summary.sqft_templated)} hint={countLabel(summaryDrills?.sqft_templated?.count, 'template')} drill={summaryDrills?.sqft_templated} />
                    <DrillStatWidget label="Sq ft installed" value={wholeNumber(summary.sqft_installed)} drill={summaryDrills?.sqft_installed} />
                    <DrillStatWidget label="Installs completed" value={summary.installs_completed} drill={summaryDrills?.installs_completed} />
                    <DrillStatWidget label="FABs created" value={summary.fabs_created} drill={summaryDrills?.fabs_created} />
                    <DrillStatWidget label="Revenue" value={`$${wholeNumber(summary.revenue)}`} hint="Of the FABs created" drill={summaryDrills?.revenue} />
                    <DrillStatWidget label="Gross profit" value={`$${wholeNumber(summary.gross_profit)}`} hint="Of the FABs created" drill={summaryDrills?.gross_profit} />
                </div>
            )}

            <DrillChart
                title="Sq ft templated and installed, by week"
                description="Each week starts on the Monday shown. Click a bar to see its FABs."
                type="bar"
                data={weekChart}
            />

            {/* Data Table */}
            <DataGrid table={table} recordCount={trends.length} tableLayout={{ columnsPinnable: true, columnsMovable: true, columnsVisibility: true, columnsResizable: true, cellBorder: true }}>
                <Card className="border border-border rounded-[12px] shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] overflow-hidden">
                    <CardHeader className="py-3 px-5 border-b border-border flex flex-row items-center justify-between bg-background">
                        <p className="text-base font-semibold text-secondary-foreground">{getTitle()}</p>
                        <CardToolbar />
                    </CardHeader>
                    <CardTable>
                        <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-10px)] bg-background [&>[data-radix-scroll-area-viewport]]:pb-4">
                            <div className="relative">
                                <table className="w-full border-collapse table-fixed">
                                    <thead className="sticky top-0 z-10 bg-background">
                                        {table.getHeaderGroups().map(headerGroup => (
                                            <tr key={headerGroup.id}>
                                                {headerGroup.headers.map(header => (
                                                    <th
                                                        key={header.id}
                                                        {...getLockedCellProps(header.column, { width: header.getSize() })}
                                                        className="px-3 py-2 text-left text-xs font-semibold text-text-foreground border-b border-border bg-muted"
                                                    >
                                                        {flexRender(header.column.columnDef.header, header.getContext())}
                                                        {header.column.getCanResize() && (
                                                            <div
                                                                onDoubleClick={() => header.column.resetSize()}
                                                                onMouseDown={header.getResizeHandler()}
                                                                onTouchStart={header.getResizeHandler()}
                                                                className="absolute top-0 h-full w-4 cursor-col-resize user-select-none touch-none -end-2 z-10 flex justify-center before:absolute before:w-px before:inset-y-0 before:bg-input before:-translate-x-px hover:before:bg-blue-500"
                                                            />
                                                        )}
                                                    </th>
                                                ))}
                                            </tr>
                                        ))}
                                    </thead>
                                    <tbody>
                                        {table.getRowModel().rows.map(row => {
                                            const rowAttrs = table.options.meta?.getRowAttributes?.(row) || {};
                                            return (
                                                <tr
                                                    key={row.id}
                                                    className={`border-b border-border hover:bg-muted/50 ${rowAttrs.className || ''}`}
                                                    {...rowAttrs}
                                                >
                                                    {row.getVisibleCells().map(cell => (
                                                        <td
                                                            key={cell.id}
                                                            {...getLockedCellProps(cell.column, { width: cell.column.getSize() })}
                                                            className="px-3 py-2 text-sm text-secondary-foreground border-r border-border last:border-r-0"
                                                        >
                                                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                        </td>
                                                    ))}
                                                </tr>
                                            );
                                        })}
                                        {trends.length === 0 && (
                                            <tr>
                                                <td colSpan={columns.length} className="px-4 py-8 text-center text-sm text-text-foreground">
                                                    No data available.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            <ScrollBar orientation="horizontal" className="h-3 bg-scrollbar-track" />
                        </ScrollArea>
                    </CardTable>
                    <CardFooter className="bg-background border-t border-border px-4 py-2">
                        <DataGridPagination />
                    </CardFooter>
                </Card>
            </DataGrid>
        </div>
        </ReportDrillProvider>
    );
}