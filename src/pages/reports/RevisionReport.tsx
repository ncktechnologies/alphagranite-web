// pages/reports/RevisionReport.tsx
import { useSessionState } from '@/hooks/use-session-state';
import { useEffect, useMemo, useState } from 'react';
import { flexRender, ColumnDef, getCoreRowModel, getPaginationRowModel, getSortedRowModel, PaginationState, SortingState, useReactTable } from '@tanstack/react-table';
import { format } from 'date-fns';
import { localDate } from '@/lib/local-date';
import { DateRange } from 'react-day-picker';
import { CalendarDays, Search, X } from 'lucide-react';
import { useGetRevisionReportQuery } from '@/store/api/report';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { Card, CardHeader, CardToolbar, CardTable, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { exportTableToCSV } from '@/lib/exportToCsv';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getFabIdLink, getJobNumberLink, getJobNameLink, renderLink } from '@/lib/reportLinks';
import { BackButton } from '@/components/common/BackButton';
import { FabInfoCell } from '@/components/common/fabInfo';
import { Input } from '@/components/ui/input';
import { isSameFabType, useFabTypeNames } from '@/hooks/use-fab-type-names';
import { getLockedCellProps } from '@/components/ui/data-grid-table';
import { usePermission } from '@/hooks/use-permission';
import { RevisionCorrectionModal, type RevisionCorrectionTarget } from './component/RevisionCorrectionModal';

// ─── Fab type color mapping ──────────────────────────────────────────────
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

// ─── Revision type display mapping ──────────────────────────────────────
const REVISION_TYPE_MAP: Record<string, string> = {
    'ag_redo': 'AG Redo',
    'shop': 'Shop',
    'sales': 'SCT',
};

// ─── Column definitions for Sales CT Revisions ─────────────────────────────
const SALES_COLUMNS = [
    { key: 'fab_type', label: 'FAB TYPE', isFabType: false },
    { key: 'fab_id', label: 'FAB ID', isLink: false, linkType: 'fab' },
    { key: 'job_number', label: 'JOB NO', isLink: false, linkType: 'jobNumber' },
    { key: 'job_name', label: 'JOB NAME', isLink: false, linkType: 'job_name' },
    { key: 'fab_info', label: 'FAB INFO', isFabInfo: true },
    { key: 'revision_type_label', label: 'TYPE', isType: true },
    { key: 'revision_reason', label: 'REVISION REASON' },
    { key: 'revision_notes', label: 'REVISION NOTES' },
    { key: 'requested_by_name', label: 'REQUESTED BY' },
    { key: 'original_drafter_name', label: 'ORIGINAL DRAFTER' },
    { key: 'created_at', label: 'CREATED AT', isDate: true },
];

// ─── Column definitions for Shop Revisions ────────────────────────────────
const SHOP_COLUMNS = [
    { key: 'fab_type', label: 'FAB TYPE', isFabType: true },
    { key: 'fab_id', label: 'FAB ID', isLink: false, linkType: 'fab' },
    { key: 'job_number', label: 'JOB NO', isLink: false, linkType: 'jobNumber' },
    { key: 'job_name', label: 'JOB NAME', isLink: false, linkType: 'job_name' },
    { key: 'fab_info', label: 'FAB INFO', isFabInfo: true },
    { key: 'revision_type_label', label: 'TYPE', isType: true },
    { key: 'revision_notes', label: 'NOTES' },
    { key: 'revision_feedback', label: 'FEEDBACK' },
    { key: 'requested_by_name', label: 'REQUESTED BY' },
    { key: 'original_drafter_name', label: 'ORIGINAL DRAFTER' },
    { key: 'created_at', label: 'CREATED AT', isDate: true },
    { key: 'revision_completed', label: 'COMPLETED', isBoolean: true },
    { key: 'completed_at', label: 'COMPLETED AT', isDate: true },
];

function buildColumns<T extends Record<string, any>>(
    data: T[],
    columnDefs: Array<{
        key: keyof T;
        label: string;
        isLink?: boolean;
        linkType?: 'fab' | 'jobNumber' | 'jobName';
        isDate?: boolean;
        isBoolean?: boolean;
        isType?: boolean;
        isFabInfo?: boolean;
        isFabType?: boolean;
    }>
): ColumnDef<T>[] {
    if (!data.length) return [];

    return columnDefs.map((def) => {
        const { key, label, isLink, linkType, isDate, isBoolean, isType, isFabInfo, isFabType } = def;

        if (isFabInfo) {
            return {
                accessorKey: key as string,
                header: ({ column }) => <DataGridColumnHeader title={label} column={column} />,
                size: 300,
                enableSorting: false,
                cell: ({ row }) => <FabInfoCell data={row.original} />,
                meta: {
                    format: (_value: any, row: T) => {
                        const parts = [row.account_name, row.job_name, row.input_area, row.stone_type_name, row.stone_color_name, row.stone_thickness_value, row.edge_name].filter(Boolean);
                        return parts.join(' - ');
                    },
                },
            };
        }

        return {
            accessorKey: key as string,
            header: ({ column }) => <DataGridColumnHeader title={label} column={column} />,
            size: key === 'revision_notes' || key === 'revision_feedback' ? 250 : key === 'fab_type' ? 110 : 140,
            enableSorting: true,
            cell: ({ row }) => {
                const val = row.original[key];
                if (val == null) return <span className="text-sm">—</span>;

                if (isFabType && typeof val === 'string') {
                    return <span className="uppercase text-sm">{val}</span>;
                }

                if (isType && typeof val === 'string') {
                    const display = REVISION_TYPE_MAP[val] || val;
                    return <span className="text-sm">{display}</span>;
                }

                if (isLink && linkType === 'fab') {
                    const link = getFabIdLink(Number(val));
                    return renderLink(link);
                }
                if (isLink && linkType === 'jobNumber') {
                    const link = getJobNumberLink(String(val));
                    return renderLink(link);
                }
                if (isLink && linkType === 'jobName') {
                    const jobId = row.original.job_id;
                    if (jobId) {
                        const link = getJobNameLink(String(val), jobId);
                        if (link) return renderLink(link);
                    }
                    return <span className="text-sm">{val}</span>;
                }

                if (isDate && typeof val === 'string') {
                    try { return <span className="text-sm">{format(localDate(val), 'MMM dd, yyyy h:mm a')}</span>; } catch { }
                }

                if (isBoolean) {
                    return <span className="text-sm">{val ? 'Yes' : 'No'}</span>;
                }

                return <span className="text-sm">{val}</span>;
            },
            meta: {
                format: (value: any) => {
                    if (value == null) return '—';
                    if (isBoolean) return value ? 'Yes' : 'No';
                    if (isDate && typeof value === 'string') {
                        try { return format(localDate(value), 'MMM dd, yyyy h:mm a'); } catch { return value; }
                    }
                    if (isFabType && typeof value === 'string') return value.toUpperCase();
                    if (isType && typeof value === 'string') return REVISION_TYPE_MAP[value] || value;
                    return String(value);
                },
            },
        };
    });
}

// The fields of a report row the Edit action needs; the rest is only displayed.
interface RevisionReportRow {
    revision_id?: number;
    shop_revision_id?: number;
    fab_id: number;
    revision_type?: string | null;
    revision_reason?: string | null;
    revision_notes?: string | null;
    [key: string]: unknown;
}

// Edit action shown to people with Write access to the report. Its id keeps it out of the CSV.
function correctionColumn(onEdit: (row: RevisionReportRow) => void): ColumnDef<RevisionReportRow> {
    return {
        id: 'actions',
        header: ({ column }) => <DataGridColumnHeader title="ACTION" column={column} />,
        size: 80,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
            <Button size="sm" onClick={() => onEdit(row.original)} title="Correct the type or reason">
                Edit
            </Button>
        ),
    };
}

export function RevisionReport() {
    // ─── Correcting a wrongly entered type / reason ────────────────────────
    const { canUpdate: canCorrect } = usePermission('revision_analysis');
    const [correctionTarget, setCorrectionTarget] = useState<RevisionCorrectionTarget | null>(null);

    // ─── Date mode ──────────────────────────────────────────────────────────
    const [dateMode, setDateMode] = useState<'monthly' | 'custom'>('monthly');
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    const [year, setYear] = useState(currentYear);
    const [month, setMonth] = useState(currentMonth);
    const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

    // ─── Table‑specific search ─────────────────────────────────────────────
    const [sctSearchQuery, setSctSearchQuery] = useSessionState('search:report-revisions-sct', '');
    const [shopSearchQuery, setShopSearchQuery] = useSessionState('search:report-revisions-shop', '');

    // ─── Pagination & sorting ──────────────────────────────────────────────
    const [salesPagination, setSalesPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 });
    const [shopPagination, setShopPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 });
    const [salesSorting, setSalesSorting] = useState<SortingState>([]);
    const [shopSorting, setShopSorting] = useState<SortingState>([]);

    // ─── SCT Filters ──────────────────────────────────────────────────────
    const [sctFabTypeFilter, setSctFabTypeFilter] = useState<string>('all');
    const [sctRevisionTypeFilter, setSctRevisionTypeFilter] = useState<string>('all');

    // ─── Shop Filters ──────────────────────────────────────────────────────
    const [shopFabTypeFilter, setShopFabTypeFilter] = useState<string>('all');

    // ─── Query params ──────────────────────────────────────────────────────
    const queryParams = useMemo(() => {
        const params: any = {};
        if (dateMode === 'custom' && dateRange?.from) {
            params.start_date = format(dateRange.from, 'yyyy-MM-dd');
            params.end_date = dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : format(dateRange.from, 'yyyy-MM-dd');
        } else {
            params.year = year;
            params.month = month;
        }
        return params;
    }, [dateMode, dateRange, year, month]);

    const { data, isLoading, isError } = useGetRevisionReportQuery(queryParams);

    // ─── Extract data ──────────────────────────────────────────────────────
    const summary = useMemo(() => data?.data?.summary ?? null, [data]);
    const salesRevisions = useMemo(() => data?.data?.sales_ct_revisions ?? [], [data]);
    const shopRevisions = useMemo(() => data?.data?.shop_revisions ?? [], [data]);

    // ─── Extract filter options ────────────────────────────────────────────
    const fabTypeNames = useFabTypeNames();
    const sctFabTypes = fabTypeNames;

    const sctRevisionTypes = useMemo(() => {
        const types = new Set<string>();
        salesRevisions.forEach(row => {
            if (row.revision_type_label) {
                const display = REVISION_TYPE_MAP[row.revision_type_label] || row.revision_type_label;
                types.add(display);
            }
        });
        return Array.from(types).sort();
    }, [salesRevisions]);

    const shopFabTypes = fabTypeNames;

    // ─── Apply filters and search ──────────────────────────────────────────
    const filteredSalesRevisions = useMemo(() => {
        return salesRevisions.filter(row => {
            const matchFab = sctFabTypeFilter === 'all' || isSameFabType(row.fab_type, sctFabTypeFilter);
            const matchRevType = sctRevisionTypeFilter === 'all' ||
                (row.revision_type_label && REVISION_TYPE_MAP[row.revision_type_label] === sctRevisionTypeFilter) ||
                row.revision_type_label === sctRevisionTypeFilter;

            let matchSearch = true;
            if (sctSearchQuery.trim()) {
                const q = sctSearchQuery.toLowerCase().trim();
                const account = (row.account_name || '').toLowerCase();
                const jobNum = (row.job_number || '').toLowerCase();
                matchSearch = account.includes(q) || jobNum.includes(q);
            }
            return matchFab && matchRevType && matchSearch;
        });
    }, [salesRevisions, sctFabTypeFilter, sctRevisionTypeFilter, sctSearchQuery]);

    const filteredShopRevisions = useMemo(() => {
        return shopRevisions.filter(row => {
            const matchFab = shopFabTypeFilter === 'all' || isSameFabType(row.fab_type, shopFabTypeFilter);

            let matchSearch = true;
            if (shopSearchQuery.trim()) {
                const q = shopSearchQuery.toLowerCase().trim();
                const account = (row.account_name || '').toLowerCase();
                const jobNum = (row.job_number || '').toLowerCase();
                matchSearch = account.includes(q) || jobNum.includes(q);
            }
            return matchFab && matchSearch;
        });
    }, [shopRevisions, shopFabTypeFilter, shopSearchQuery]);

    // Reset pagination when the period, filters or search change. A correction reloads the
    // same rows, so it keeps the page the corrected row is on.
    useEffect(() => {
        setSalesPagination(prev => ({ ...prev, pageIndex: 0 }));
    }, [queryParams, sctFabTypeFilter, sctRevisionTypeFilter, sctSearchQuery]);

    useEffect(() => {
        setShopPagination(prev => ({ ...prev, pageIndex: 0 }));
    }, [queryParams, shopFabTypeFilter, shopSearchQuery]);

    // A corrected row can drop out of a filtered list; never leave the table on an empty page.
    useEffect(() => {
        const lastPage = Math.max(0, Math.ceil(filteredSalesRevisions.length / salesPagination.pageSize) - 1);
        if (salesPagination.pageIndex > lastPage) setSalesPagination(prev => ({ ...prev, pageIndex: lastPage }));
    }, [filteredSalesRevisions.length, salesPagination.pageIndex, salesPagination.pageSize]);

    useEffect(() => {
        const lastPage = Math.max(0, Math.ceil(filteredShopRevisions.length / shopPagination.pageSize) - 1);
        if (shopPagination.pageIndex > lastPage) setShopPagination(prev => ({ ...prev, pageIndex: lastPage }));
    }, [filteredShopRevisions.length, shopPagination.pageIndex, shopPagination.pageSize]);

    // ─── Build columns ─────────────────────────────────────────────────────
    const salesColumns = useMemo<ColumnDef<RevisionReportRow>[]>(() => {
        const columns: ColumnDef<RevisionReportRow>[] = buildColumns(filteredSalesRevisions, SALES_COLUMNS);
        if (!canCorrect || !columns.length) return columns;
        return [
            correctionColumn((row) => setCorrectionTarget({
                kind: 'sales_ct',
                id: Number(row.revision_id),
                fabId: row.fab_id,
                type: row.revision_type ?? null,
                reason: row.revision_reason ?? null,
            })),
            ...columns,
        ];
    }, [filteredSalesRevisions, canCorrect]);
    const shopColumns = useMemo<ColumnDef<RevisionReportRow>[]>(() => {
        const columns: ColumnDef<RevisionReportRow>[] = buildColumns(filteredShopRevisions, SHOP_COLUMNS);
        if (!canCorrect || !columns.length) return columns;
        return [
            correctionColumn((row) => setCorrectionTarget({
                kind: 'shop',
                id: Number(row.shop_revision_id),
                fabId: row.fab_id,
                type: row.revision_type ?? null,
                reason: row.revision_notes ?? null,
            })),
            ...columns,
        ];
    }, [filteredShopRevisions, canCorrect]);

    // ─── Helper for row background colors ──────────────────────────────────
    const getRowAttributes = (row: any) => {
        const fabType = row.original.fab_type;
        const bgColor = getFabColor(fabType);
        if (bgColor !== 'transparent') {
            return { style: { backgroundColor: bgColor } };
        }
        return {};
    };

    // ─── Tables ─────────────────────────────────────────────────────────────
    const salesTable = useReactTable({
        columns: salesColumns,
        data: filteredSalesRevisions,
        state: { pagination: salesPagination, sorting: salesSorting },
        onPaginationChange: setSalesPagination,
        onSortingChange: setSalesSorting,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        autoResetPageIndex: false,
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
        meta: { getRowAttributes },
    });

    const shopTable = useReactTable({
        columns: shopColumns,
        data: filteredShopRevisions,
        state: { pagination: shopPagination, sorting: shopSorting },
        onPaginationChange: setShopPagination,
        onSortingChange: setShopSorting,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        autoResetPageIndex: false,
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
        meta: { getRowAttributes },
    });

    // ─── Render helper ─────────────────────────────────────────────────────
    const renderTable = (
        table: any,
        title: string,
        exportName: string,
        filterComponent?: React.ReactNode,
        searchValue?: string,
        onSearchChange?: (value: string) => void,
    ) => (
        <DataGrid table={table} recordCount={table.getCoreRowModel().rows.length} tableLayout={{ columnsPinnable: true, columnsMovable: true, columnsVisibility: true, columnsResizable: true, cellBorder: true }}>
            <Card className="border border-border rounded-[12px] shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] overflow-hidden">
                <CardHeader className="py-3 px-5 border-b border-border flex flex-row items-center justify-between bg-background flex-wrap gap-2">
                    <div className="flex items-center gap-3 flex-wrap">
                        <p className="text-base font-semibold text-secondary-foreground">{title}</p>
                        {filterComponent}
                        {onSearchChange && (
                            <div className="relative">
                                <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    placeholder="Search by account or job #"
                                    value={searchValue || ''}
                                    onChange={(e) => onSearchChange(e.target.value)}
                                    className="ps-9 w-auto min-w-[180px] h-[34px]"
                                />
                                {searchValue && (
                                    <Button
                                        mode="icon"
                                        variant="ghost"
                                        className="absolute end-1.5 top-1/2 -translate-y-1/2 h-6 w-6"
                                        onClick={() => onSearchChange('')}
                                    >
                                        <X className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                    <CardToolbar>
                        <Button variant="outline" size="sm" className="h-[34px]" onClick={() => exportTableToCSV(table, exportName)}>Export CSV</Button>
                    </CardToolbar>
                </CardHeader>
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
                                            <tr key={row.id} className="border-b border-border hover:bg-muted/50" {...rowAttrs}>
                                                {row.getVisibleCells().map(cell => (
                                                    <td key={cell.id} {...getLockedCellProps(cell.column, { width: cell.column.getSize() })} className="px-3 py-2 text-sm text-secondary-foreground border-r border-border last:border-r-0">
                                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                    </td>
                                                ))}
                                            </tr>
                                        );
                                    })}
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
    );

    if (isLoading) return <div className="p-5 text-text-foreground">Loading revision report...</div>;
    if (isError) return <div className="p-5 text-red-500">Error loading report.</div>;

    const getTitle = () => {
        if (dateMode === 'custom' && dateRange?.from) {
            return dateRange.to
                ? `${format(dateRange.from, 'MMM dd, yyyy')} – ${format(dateRange.to, 'MMM dd, yyyy')}`
                : format(dateRange.from, 'MMM dd, yyyy');
        }
        const monthName = new Date(year, month - 1, 1).toLocaleString('default', { month: 'long' });
        return `${monthName} ${year}`;
    };

    // ─── Filter Components ──────────────────────────────────────────────────
    const sctFilters = (
        <>
            <Select value={sctFabTypeFilter} onValueChange={setSctFabTypeFilter}>
                <SelectTrigger className="min-w-[130px] w-auto h-[34px] border-border">
                    <SelectValue placeholder="Fab Type" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Fab Types</SelectItem>
                    {sctFabTypes.map(type => (
                        <SelectItem key={type} value={type}>{type}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <Select value={sctRevisionTypeFilter} onValueChange={setSctRevisionTypeFilter}>
                <SelectTrigger className="min-w-[130px] w-auto h-[34px] border-border">
                    <SelectValue placeholder="Revision Type" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Revision Types</SelectItem>
                    {sctRevisionTypes.map(type => (
                        <SelectItem key={type} value={type}>{type}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </>
    );

    const shopFilters = (
        <Select value={shopFabTypeFilter} onValueChange={setShopFabTypeFilter}>
            <SelectTrigger className="min-w-[130px] w-auto h-[34px] border-border">
                <SelectValue placeholder="Fab Type" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Fab Types</SelectItem>
                {shopFabTypes.map(type => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                ))}
            </SelectContent>
        </Select>
    );

    return (
        <div className="flex flex-col gap-5 p-5">
            {/* ─── Top Bar ─────────────────────────────────────────────────────── */}
            <div className="flex items-center justify-between flex-wrap gap-3">
                <h1 className="text-2xl font-semibold text-secondary-foreground">Revision Analysis</h1>
                <div className="flex items-center gap-2 flex-wrap">
                    {dateMode === 'monthly' ? (
                        <>
                            <Select value={String(year)} onValueChange={(v) => setYear(parseInt(v))}>
                                <SelectTrigger className="w-[100px] h-[34px] border-border">
                                    <SelectValue placeholder="Year" />
                                </SelectTrigger>
                                <SelectContent>
                                    {[2024, 2025, 2026, 2027].map(y => (
                                        <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Select value={String(month)} onValueChange={(v) => setMonth(parseInt(v))}>
                                <SelectTrigger className="w-[130px] h-[34px] border-border">
                                    <SelectValue placeholder="Month" />
                                </SelectTrigger>
                                <SelectContent>
                                    {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                                        <SelectItem key={m} value={String(m)}>
                                            {new Date(2000, m - 1, 1).toLocaleString('default', { month: 'long' })}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </>
                    ) : (
                        <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                            <PopoverTrigger asChild>
                                <Button variant="outline" className={cn('w-[260px] justify-start text-left font-normal h-[34px]', !dateRange && 'text-muted-foreground')}>
                                    <CalendarDays className="mr-2 h-4 w-4" />
                                    {dateRange?.from ? (dateRange.to ? `${format(dateRange.from, 'MMM dd')} - ${format(dateRange.to, 'MMM dd, yyyy')}` : format(dateRange.from, 'MMM dd, yyyy')) : 'Select date range'}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                    mode="range"
                                    month={month}
                                    onMonthChange={setMonth}
                                    selected={tempDateRange}
                                    onSelect={setTempDateRange}
                                    numberOfMonths={2}
                                />
                                <div className="flex justify-end gap-2 p-3 border-t">
                                    <Button variant="outline" size="sm" onClick={() => { setTempDateRange(undefined); setDateRange(undefined); setIsDatePickerOpen(false); }}>Reset</Button>
                                    <Button size="sm" onClick={() => { setDateRange(tempDateRange); setIsDatePickerOpen(false); }}>Apply</Button>
                                </div>
                            </PopoverContent>
                        </Popover>
                    )}
                    <BackButton />
                </div>
            </div>

            {/* ─── Summary Widgets ────────────────────────────────────────────── */}
            {summary && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="p-4 shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] border border-border rounded-[12px] bg-background">
                        <p className="text-xs text-text-foreground font-medium uppercase tracking-wider">SCT Revisions</p>
                        <p className="text-2xl font-semibold mt-2 text-secondary-foreground">{summary.sales_ct_revision_count}</p>
                    </Card>
                    <Card className="p-4 shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] border border-border rounded-[12px] bg-background">
                        <p className="text-xs text-text-foreground font-medium uppercase tracking-wider">Shop Revisions</p>
                        <p className="text-2xl font-semibold mt-2 text-secondary-foreground">{summary.shop_revision_count}</p>
                    </Card>
                    <Card className="p-4 shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] border border-border rounded-[12px] bg-background">
                        <p className="text-xs text-text-foreground font-medium uppercase tracking-wider">Active Fabs with SCT Revisions</p>
                        <p className="text-2xl font-semibold mt-2 text-secondary-foreground">{summary.active_fabs_with_sales_ct_revisions}</p>
                    </Card>
                    <Card className="p-4 shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] border border-border rounded-[12px] bg-background">
                        <p className="text-xs text-text-foreground font-medium uppercase tracking-wider">Active Fabs with Shop Revisions</p>
                        <p className="text-2xl font-semibold mt-2 text-secondary-foreground">{summary.active_fabs_with_shop_revisions}</p>
                    </Card>
                </div>
            )}

            {/* ─── Tables ──────────────────────────────────────────────────────── */}
            <div className="space-y-6">
                {filteredSalesRevisions.length > 0 && renderTable(
                    salesTable,
                    `SCT Revisions – ${getTitle()}`,
                    'sales-ct-revisions',
                    sctFilters,
                    sctSearchQuery,
                    setSctSearchQuery
                )}
                {filteredShopRevisions.length > 0 && renderTable(
                    shopTable,
                    `Shop Revisions – ${getTitle()}`,
                    'shop-revisions',
                    shopFilters,
                    shopSearchQuery,
                    setShopSearchQuery
                )}
                {filteredSalesRevisions.length === 0 && filteredShopRevisions.length === 0 && (
                    <div className="text-center py-8 text-text-foreground">No revisions found for the selected period.</div>
                )}
            </div>

            <RevisionCorrectionModal target={correctionTarget} onClose={() => setCorrectionTarget(null)} />
        </div>
    );
}