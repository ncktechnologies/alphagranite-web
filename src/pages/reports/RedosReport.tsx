// pages/reports/RedosReport.tsx
import { useSessionState } from '@/hooks/use-session-state';
import { useEffect, useMemo, useState } from 'react';
import { flexRender, ColumnDef, getCoreRowModel, getSortedRowModel, PaginationState, SortingState, useReactTable } from '@tanstack/react-table';
import { format } from 'date-fns';
import { localDate } from '@/lib/local-date';
import { DateRange } from 'react-day-picker';
import { CalendarDays, Search, X } from 'lucide-react';
import { useGetReportRedosQuery } from '@/store/api/report';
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
import { UpdateRedoModal } from './component/RedoModal';
import { getFabIdLink, getJobNumberLink, renderLink } from '@/lib/reportLinks';
import { FabInfoCell } from '@/components/common/fabInfo';
import { cn } from '@/lib/utils';
import { BackButton } from '@/components/common/BackButton';
import { usePermission } from '@/hooks/use-permission';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { getLockedCellProps } from '@/components/ui/data-grid-table';

interface RedoItem {
    fab_created_date: string;
    fab_type: string;
    fab_id: number;
    job_number: string;
    job_name: string;
    account_name: string;
    stone_type_name: string;
    stone_color_name: string;
    edge_name: string;
    stone_thickness_value: string;
    input_area: string;
    fab_info: string;
    no_of_pieces: number | null;
    sqft: number;
    cost_per_sqft: number | null;
    redo_total_sqft: number;
    total_cost: number | null;
    cost_of_stone: number | null; // null = not entered (or cleared); shown as '-', left out of totals
    redo_department: number | null;
    redo_requested_by: number | null;
    department: string | null;
    person_name: string | null;
    note: string | null;
    reason: string | null;
    department_options: string | null;
}

const fabTypeColorMap: Record<string, string> = {
    standard: '#9eeb47',
    'fab only': '#5bd1d7',
    'cust redo': '#f0bf4c',
    resurface: '#d094ea',
    'fast track': '#f59794',
    'ag redo': '#f5cc94',
};

const getFabColor = (fabType: string | undefined): string => {
    if (!fabType) return 'transparent';
    return fabTypeColorMap[fabType.toLowerCase()] || 'transparent';
};

const formatDate = (dateStr: string) => {
    if (!dateStr) return '-';
    try {
        return format(localDate(dateStr), 'MMM dd, yyyy');
    } catch {
        return dateStr;
    }
};

export function RedosReport() {
    const { can_create: canEditRedo } = usePermission('Redos');

    const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [month, setMonth] = useState(new Date());

    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
    const [sorting, setSorting] = useState<SortingState>([]);
    const [updateModalOpen, setUpdateModalOpen] = useState(false);
    const [selectedRow, setSelectedRow] = useState<RedoItem | null>(null);
    const [searchType, setSearchType] = useSessionState<'fab_id' | 'job_number' | 'job_name'>('search-type:report-redos', 'fab_id');
    const [searchQuery, setSearchQuery] = useSessionState('search:report-redos', '');

    const queryParams = useMemo(() => {
        const params: { from_date?: string; to_date?: string } = {};
        if (dateRange?.from) {
            params.from_date = format(dateRange.from, 'yyyy-MM-dd');
            params.to_date = dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : format(dateRange.from, 'yyyy-MM-dd');
        }
        return Object.keys(params).length ? params : undefined;
    }, [dateRange]);

    const { data, isLoading } = useGetReportRedosQuery(queryParams);
    const rawRows: RedoItem[] = useMemo(() => data?.data?.rows ?? [], [data]);
    const summary = useMemo(() => data?.data?.summary ?? null, [data]);

    const filteredRows = useMemo(() => {
        if (!searchQuery.trim()) return rawRows;
        const q = searchQuery.toLowerCase().trim();
        return rawRows.filter((row) => {
            if (searchType === 'fab_id') {
                return String(row.fab_id ?? '').toLowerCase().includes(q);
            }
            if (searchType === 'job_number') {
                return String(row.job_number ?? '').toLowerCase().includes(q);
            }
            if (searchType === 'job_name') {
                return String(row.job_name ?? '').toLowerCase().includes(q);
            }
            return true;
        });
    }, [rawRows, searchQuery, searchType]);

    const totals = useMemo(() => {
        if (!filteredRows.length) return null;
        return {
            sqft: filteredRows.reduce((sum, r) => sum + r.sqft, 0),
            total_cost: filteredRows.reduce((sum, r) => sum + (r.total_cost || 0), 0),
            cost_of_stone: filteredRows.reduce((sum, r) => sum + (r.cost_of_stone ?? 0), 0),
        };
    }, [filteredRows]);

    // The whole list in the order of the sorted column; the table shows one page of it.
    const sortedRows = useMemo(() => sortRows(filteredRows, sorting), [filteredRows, sorting]);
    const slicedData = useMemo(() => pageOf(sortedRows, pagination), [sortedRows, pagination]);

    useEffect(() => {
        setPagination((p) => ({ ...p, pageIndex: 0 }));
    }, [searchQuery, searchType]);

    const displayRows = useMemo(() => {
        if (!totals) return slicedData;
        const totalRow: any = {
            fab_created_date: 'TOTAL',
            sqft: totals.sqft,
            total_cost: totals.total_cost,
            cost_of_stone: totals.cost_of_stone,
            fab_id: '',
            job_number: '',
            fab_info: '',
            fab_type: '',
            reason: '',
            _isTotalRow: true,
        };
        return [totalRow, ...slicedData];
    }, [totals, slicedData]);

    // ─── Columns with meta.format ──────────────────────────────────────────────────
    const columns = useMemo<ColumnDef<RedoItem>[]>(() => {
        const baseColumns: ColumnDef<RedoItem>[] = [
            {
                accessorKey: 'fab_created_date',
                header: ({ column }) => <DataGridColumnHeader title="CREATED DATE" column={column} />,
                cell: ({ row }) => {
                    const val = row.original.fab_created_date;
                    if (val === 'TOTAL') return '—';
                    return formatDate(val);
                },
                size: 110,
                enableSorting: true,
                meta: { format: (value: string) => value === 'TOTAL' ? '—' : formatDate(value) },
            },
            {
                accessorKey: 'fab_type',
                header: ({ column }) => <DataGridColumnHeader title="FAB TYPE" column={column} />,
                cell: ({ row }) => <span className="uppercase text-sm">{row.original.fab_type}</span>,
                size: 120,
                enableSorting: true,
                meta: { format: (value: string) => value?.toUpperCase() || '' },
            },
            {
                accessorKey: 'fab_id',
                header: ({ column }) => <DataGridColumnHeader title="FAB ID" column={column} />,
                cell: ({ row }) => {
                    const fabId = row.original.fab_id;
                    if (!fabId) return <span className="text-sm">—</span>;
                    const link = getFabIdLink(fabId);
                    return renderLink(link);
                },
                size: 80,
                enableSorting: true,
                meta: { format: (value: number) => String(value) },
            },
            {
                accessorKey: 'job_number',
                header: ({ column }) => <DataGridColumnHeader title="JOB NO" column={column} />,
                cell: ({ row }) => {
                    const jobNumber = row.original.job_number;
                    if (!jobNumber) return <span className="text-sm">—</span>;
                    const link = getJobNumberLink(jobNumber);
                    return renderLink(link);
                },
                size: 100,
                enableSorting: true,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: 'fab_info',
                header: ({ column }) => <DataGridColumnHeader title="FAB INFO" column={column} />,
                cell: ({ row }) => {
                    if (row.original._isTotalRow) return <span className="text-sm">—</span>;
                    const hasFields = row.original.account_name || row.original.job_name || row.original.input_area || row.original.stone_type_name;
                    if (hasFields) {
                        return <FabInfoCell data={row.original} />;
                    }
                    const info = row.original.fab_info || '';
                    return <span className="text-sm">{info}</span>;
                },
                size: 350,
                enableSorting: false,
                meta: {
                    format: (value: any, row: RedoItem) => {
                        if (row._isTotalRow) return '—';
                        const parts = [row.account_name, row.job_name, row.input_area, row.stone_type_name, row.stone_color_name, row.stone_thickness_value, row.edge_name].filter(Boolean);
                        return parts.join(' - ') || row.fab_info || '';
                    },
                },
            },
            {
                accessorKey: 'no_of_pieces',
                header: ({ column }) => <DataGridColumnHeader title="NO OF PIECES" column={column} />,
                cell: ({ row }) => row.original.no_of_pieces?.toString() ?? '-',
                size: 80,
                enableSorting: true,
                meta: { format: (value: number | null) => value?.toString() ?? '-' },
            },
            {
                accessorKey: 'sqft',
                header: ({ column }) => <DataGridColumnHeader title="SQFT" column={column} />,
                cell: ({ row }) => row.original.sqft.toFixed(2),
                size: 80,
                enableSorting: true,
                meta: { format: (value: number) => value.toFixed(2) },
            },
            {
                accessorKey: 'cost_per_sqft',
                header: ({ column }) => <DataGridColumnHeader title="COST PER SQFT" column={column} />,
                cell: ({ row }) => row.original.cost_per_sqft !== null && row.original.cost_per_sqft !== undefined
                    ? `$${row.original.cost_per_sqft.toFixed(2)}`
                    : '-',
                size: 120,
                enableSorting: true,
                meta: { format: (value: number | null) => value !== null && value !== undefined ? `$${value.toFixed(2)}` : '-' },
            },
            {
                accessorKey: 'total_cost',
                header: ({ column }) => <DataGridColumnHeader title="TOTAL COST" column={column} />,
                cell: ({ row }) => row.original.total_cost !== null ? `$${row.original.total_cost.toFixed(2)}` : '-',
                size: 110,
                enableSorting: true,
                meta: { format: (value: number | null) => value !== null ? `$${value.toFixed(2)}` : '-' },
            },
            {
                accessorKey: 'cost_of_stone',
                header: ({ column }) => <DataGridColumnHeader title="COST OF STONE" column={column} />,
                cell: ({ row }) => row.original.cost_of_stone !== null ? `$${row.original.cost_of_stone.toFixed(2)}` : '-',
                size: 120,
                enableSorting: true,
                meta: { format: (value: number) => value !== null ? `$${value.toFixed(2)}` : '-' },
            },
            {
                accessorKey: 'department',
                header: ({ column }) => <DataGridColumnHeader title="DEPARTMENT" column={column} />,
                cell: ({ row }) => row.original.department || '-',
                size: 150,
                enableSorting: true,
                meta: { format: (value: string) => value || '-' },
            },
            {
                accessorKey: 'person_name',
                header: ({ column }) => <DataGridColumnHeader title="EMPLOYEE" column={column} />,
                cell: ({ row }) => row.original.person_name || '-',
                size: 150,
                enableSorting: true,
                meta: { format: (value: string) => value || '-' },
            },
            {
                accessorKey: 'reason',
                header: ({ column }) => <DataGridColumnHeader title="REASON" column={column} />,
                cell: ({ row }) => row.original.reason || '-',
                size: 150,
                enableSorting: true,
                meta: { format: (value: string) => value || '-' },
            },
        ];

        if (canEditRedo) {
            return [
                {
                    id: 'action',
                    header: ({ column }) => <DataGridColumnHeader title="ACTION" column={column} />,
                    cell: ({ row }) => {
                        if (row.original._isTotalRow) return null;
                        return (
                            <Button size="sm" onClick={() => { setSelectedRow(row.original); setUpdateModalOpen(true); }}>
                                Edit
                            </Button>
                        );
                    },
                    size: 80,
                    enableSorting: false,
                    meta: { format: () => '' },
                },
                ...baseColumns,
            ];
        }
        return baseColumns;
    }, [canEditRedo]);

    // Export CSV > All pages: every row in the order shown, under the totals row.
    const allRows = useMemo(() => allRowsForExport(displayRows, sortedRows), [displayRows, sortedRows]);

    const table = useReactTable({
        columns,
        data: displayRows,
        getRowId: (row) => row.fab_id ? String(row.fab_id) : 'total',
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
        pageCount: Math.ceil(filteredRows.length / pagination.pageSize),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
        meta: {
            getRowAttributes: (row) => {
                if (row.original._isTotalRow) {
                    return { className: 'bg-primary-soft font-semibold [&>td]:border-0' };
                }
                const fabType = row.original.fab_type?.toLowerCase();
                const bgColor = getFabColor(fabType);
                if (bgColor !== 'transparent') {
                    return { style: { backgroundColor: bgColor } };
                }
                return {};
            },
        },
    });

    if (isLoading) return <div className="p-5 text-text-foreground">Loading redos report...</div>;

    return (
        <div className="flex flex-col gap-5 p-5">
            <div className="flex justify-between items-center flex-wrap gap-3">
                <h1 className="text-2xl font-semibold text-secondary-foreground">Redos</h1>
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
                    {/* Search with type selector */}
                    <div className="relative flex items-center">
                        <Select value={searchType} onValueChange={(v) => setSearchType(v as 'fab_id' | 'job_number' | 'job_name')}>
                            <SelectTrigger className="w-[140px] h-[34px] rounded-e-none border-r-0">
                                <SelectValue placeholder="Search by" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="fab_id">Fab ID</SelectItem>
                                <SelectItem value="job_number">Job Number</SelectItem>
                                <SelectItem value="job_name">Job Name</SelectItem>
                            </SelectContent>
                        </Select>
                        <div className="relative">
                            <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                            <Input
                                placeholder={`Search by ${searchType.replace('_', ' ')}`}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="ps-9 w-[230px] h-[34px] rounded-s-none"
                            />
                            {searchQuery && (
                                <Button
                                    mode="icon"
                                    variant="ghost"
                                    className="absolute end-1.5 top-1/2 -translate-y-1/2 h-6 w-6"
                                    onClick={() => setSearchQuery('')}
                                >
                                    <X />
                                </Button>
                            )}
                        </div>
                    </div>
                    {dateRange && <Button variant="ghost" size="sm" onClick={() => setDateRange(undefined)}>Clear</Button>}
                    <DataGridExportMenu table={table} filename="redos-report" allRows={allRows} totalRows={filteredRows.length} className="h-[34px]" />
                    <BackButton />
                </div>
            </div>

            {summary && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-4 shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] border border-border rounded-[12px] bg-background">
                        <p className="text-xs text-text-foreground font-medium uppercase tracking-wider">Total SQFT</p>
                        <p className="text-2xl font-semibold mt-2 text-secondary-foreground">{summary.total_sqft?.toFixed(2) ?? '0.00'}</p>
                    </div>
                    <div className="p-4 shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] border border-border rounded-[12px] bg-background">
                        <p className="text-xs text-text-foreground font-medium uppercase tracking-wider">Total Cost</p>
                        <p className="text-2xl font-semibold mt-2 text-secondary-foreground">${summary.total_cost?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}</p>
                    </div>
                    <div className="p-4 shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] border border-border rounded-[12px] bg-background">
                        <p className="text-xs text-text-foreground font-medium uppercase tracking-wider">Cost of Stone</p>
                        <p className="text-2xl font-semibold mt-2 text-secondary-foreground">${summary.total_cost_of_stone?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}</p>
                    </div>
                </div>
            )}

            <DataGrid table={table} recordCount={filteredRows.length} tableLayout={{ columnsPinnable: true, columnsMovable: true, columnsVisibility: true, columnsResizable: true, cellBorder: true }}>
                <Card className="border border-border rounded-[12px] shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] overflow-hidden">
                    <CardHeader className="py-3 px-5 border-b bg-background" />
                    <CardTable>
                        <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-80px)] [&>[data-radix-scroll-area-viewport]]:pb-4">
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
                                                    className="border-b border-border hover:bg-muted/50"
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
                                        {filteredRows.length === 0 && (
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

            <UpdateRedoModal
                open={updateModalOpen}
                onClose={() => {
                    setUpdateModalOpen(false);
                    setSelectedRow(null);
                }}
                fabId={selectedRow?.fab_id ?? 0}
                initialData={selectedRow ? {
                    no_of_pieces: selectedRow.no_of_pieces ?? undefined,
                    sqft: selectedRow.sqft,
                    cost_per_sqft: selectedRow.cost_per_sqft ?? undefined,
                    department: selectedRow.department ?? undefined,
                    person_name: selectedRow.person_name ?? undefined,
                    reason: selectedRow.reason ?? undefined,
                    department_options: selectedRow.department_options ? selectedRow.department_options.split(',').map(s => s.trim()) : [],
                } : undefined}
            />
        </div>
    );
}