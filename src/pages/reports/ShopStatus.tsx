// pages/reports/ShopStatus.tsx
import { useMemo, useState } from 'react';
import { flexRender, ColumnDef, getCoreRowModel, getPaginationRowModel, getSortedRowModel, PaginationState, SortingState, useReactTable } from '@tanstack/react-table';
import { format } from 'date-fns';
import { DateRange } from 'react-day-picker';
import { CalendarDays } from 'lucide-react';
import { useGetShopStatusReportQuery } from '@/store/api/report';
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
import { FigureDrills, fabsByShopStageChart } from '@/lib/report-drill';
import { countLabel, formatDays } from '@/lib/time-in-stage';
import { getLockedCellProps } from '@/components/ui/data-grid-table';

interface StageRow {
    stage: string;
    fab_count: number;
    avg_age_days: number;
    max_age_days: number;
    stalled_over_14_days: number;
    drills?: FigureDrills;
}

export function ShopStatusReport() {
    // Date range state
    const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [month, setMonth] = useState(new Date());

    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 });
    const [sorting, setSorting] = useState<SortingState>([]);

    // Build query params
    const queryParams = useMemo(() => {
        const params: { start_date?: string; end_date?: string } = {};
        if (dateRange?.from) {
            params.start_date = format(dateRange.from, 'yyyy-MM-dd');
            params.end_date = dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : format(dateRange.from, 'yyyy-MM-dd');
        }
        return Object.keys(params).length ? params : undefined;
    }, [dateRange]);

    const { data, isLoading } = useGetShopStatusReportQuery(queryParams);

    const stageData: StageRow[] = useMemo(() => data?.data?.stage_status ?? [], [data]);
    const summary = data?.data?.summary;
    const summaryDrills: FigureDrills | undefined = data?.data?.summary_drills;
    const stageChart = useMemo(() => fabsByShopStageChart(data?.data?.series?.fabs_by_stage), [data]);
    const period = useMemo(() => data?.data?.period ?? null, [data]);

    // Compute totals
    const totals = useMemo(() => {
        if (!stageData.length) return null;
        return {
            fab_count: stageData.reduce((sum, r) => sum + r.fab_count, 0),
            avg_age_days: stageData.reduce((sum, r) => sum + r.avg_age_days, 0) / stageData.length,
            max_age_days: Math.max(...stageData.map(r => r.max_age_days)),
            stalled_over_14_days: stageData.reduce((sum, r) => sum + r.stalled_over_14_days, 0),
        };
    }, [stageData]);

    // Slice stageData for current page
    // The whole list in the order of the sorted column; the table shows one page of it.
    const sortedRows = useMemo(() => sortRows(stageData, sorting), [stageData, sorting]);
    const slicedData = useMemo(() => pageOf(sortedRows, pagination), [sortedRows, pagination]);

    // Prepend total row to slicedData (visible on every page)
    const displayRows = useMemo(() => {
        if (!totals) return slicedData;
        const totalRow: any = {
            stage: 'TOTAL',
            fab_count: totals.fab_count,
            avg_age_days: totals.avg_age_days,
            max_age_days: totals.max_age_days,
            stalled_over_14_days: totals.stalled_over_14_days,
            drills: { fab_count: summaryDrills?.stage_records, stalled_over_14_days: summaryDrills?.total_stalled_over_14_days },
            _isTotalRow: true,
        };
        return [totalRow, ...slicedData];
    }, [totals, slicedData, summaryDrills]);

    // Columns with sorting
    const columns = useMemo<ColumnDef<StageRow>[]>(() => [
        {
            accessorKey: 'stage',
            header: ({ column }) => <DataGridColumnHeader title="STAGE" column={column} />,
            size: 200,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },
        {
            accessorKey: 'fab_count',
            header: ({ column }) => <DataGridColumnHeader title="FAB COUNT" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.fab_count}>{row.original.fab_count}</DrillValue>,
            size: 100,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
        {
            accessorKey: 'avg_age_days',
            header: ({ column }) => <DataGridColumnHeader title="AVG AGE (DAYS)" column={column} />,
            cell: ({ row }) => row.original.avg_age_days.toFixed(1),
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => value?.toFixed(1) ?? '0' },
        },
        {
            accessorKey: 'max_age_days',
            header: ({ column }) => <DataGridColumnHeader title="MAX AGE (DAYS)" column={column} />,
            cell: ({ row }) => row.original.max_age_days.toFixed(1),
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => value?.toFixed(1) ?? '0' },
        },
        {
            accessorKey: 'stalled_over_14_days',
            header: ({ column }) => <DataGridColumnHeader title="STALLED >14 DAYS" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.stalled_over_14_days}>{row.original.stalled_over_14_days}</DrillValue>,
            size: 130,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
    ], []);

    // Export CSV > All pages: every row in the order shown, under the totals row.
    const allRows = useMemo(() => allRowsForExport(displayRows, sortedRows), [displayRows, sortedRows]);

    const table = useReactTable({
        columns,
        data: displayRows,
        getRowId: (row) => row.stage === 'TOTAL' ? 'total' : row.stage,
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
        pageCount: Math.ceil(stageData.length / pagination.pageSize),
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

    if (isLoading) return <div className="p-5 text-text-foreground">Loading shop status report...</div>;

    const getTitle = () => {
        if (dateRange?.from) {
            return dateRange.to
                ? `${format(dateRange.from, 'MMM dd, yyyy')} – ${format(dateRange.to, 'MMM dd, yyyy')}`
                : format(dateRange.from, 'MMM dd, yyyy');
        }
        return period && period.start_date && period.end_date
            ? `${format(new Date(period.start_date), 'MMM dd, yyyy')} – ${format(new Date(period.end_date), 'MMM dd, yyyy')}`
            : 'All dates';
    };

    return (
        <ReportDrillProvider>
        <div className="flex flex-col gap-5 p-5">
            <div className="flex items-center justify-between flex-wrap gap-3">
                <h1 className="text-2xl font-semibold text-secondary-foreground">AG Completion Report</h1>
                <div className="flex items-center gap-2 flex-wrap">
                    {/* Date Range Picker */}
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
                    <DataGridExportMenu table={table} filename="shop-status" allRows={allRows} totalRows={stageData.length} className="h-[34px]" />
                <BackButton/>
                </div>
            </div>

            {summary && (
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <DrillStatWidget label="FABs" value={summary.total_fabs} hint={`In ${countLabel(summary.stage_count, 'stage')}`} drill={summaryDrills?.total_fabs} />
                    <DrillStatWidget
                        label="Stalled over 14 days"
                        value={summary.total_stalled_over_14_days}
                        hint={`Of ${countLabel(summaryDrills?.stage_records?.count, 'stage record')}`}
                        tone={summary.total_stalled_over_14_days > 0 ? 'danger' : 'default'}
                        drill={summaryDrills?.total_stalled_over_14_days}
                    />
                    <DrillStatWidget label="Average age" value={formatDays(summary.avg_age_days)} hint="Since the last change in the stage" />
                    <DrillStatWidget label="Longest without a change" value={formatDays(summary.max_age_days)} drill={summaryDrills?.max_age_days} />
                </div>
            )}

            <DrillChart
                title="FABs by stage"
                description="How many are moving and how many have stalled. Click a bar to see its FABs."
                type="stacked-bar"
                horizontal
                data={stageChart}
            />

            <DataGrid table={table} recordCount={stageData.length} tableLayout={{ columnsPinnable: true, columnsMovable: true, columnsVisibility: true, columnsResizable: true, cellBorder: true }}>
                <Card className="border border-border rounded-[12px] shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] overflow-hidden">
                    <CardHeader className="py-3 px-5 border-b border-border flex flex-row items-center justify-between bg-background">
                        <p className="text-base font-semibold text-secondary-foreground">{getTitle()}</p>
                        <CardToolbar />
                    </CardHeader>
                    <CardTable>
                        <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-280px)] bg-background [&>[data-radix-scroll-area-viewport]]:pb-4">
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
                                        {stageData.length === 0 && (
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