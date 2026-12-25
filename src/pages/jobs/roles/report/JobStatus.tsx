import { useSessionState } from '@/hooks/use-session-state';
import { useColumnPinning } from '@/hooks/use-column-pinning';
import { Link } from 'react-router-dom';
import React, { useMemo, useState } from 'react';
import {
    ColumnDef,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    PaginationState,
    SortingState,
    useReactTable,
} from '@tanstack/react-table';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardFooter,
    CardHeader,
    CardHeading,
    CardTable,
    CardToolbar,
} from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Search, CalendarDays, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataGridExportMenu } from '@/components/ui/data-grid-export';
import { JOB_STATUS_SORT_KEYS, fabListSort, stageCellText } from '@/lib/fab-list-sort';
import { isServerSortable } from '@/lib/table-export';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { format, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import { fabListRequestParams, useGetFabsQuery } from '@/store/api/job';
import { _includes } from 'zod/v4/core';
import { useFabTypeNames } from '@/hooks/use-fab-type-names';
import { useGetEmployeeSalesPersonsQuery } from '@/store/api/employee';
import { FabInfoCell } from '@/components/common/fabInfo';

// ─────────────────────────────────────────────────────────
// Types (unchanged from original)
// ─────────────────────────────────────────────────────────
export interface JobStatusRow {
    fab_id: string;
    fab_type: string;
    job_no: string;
    acct_name: string;
    sales_person_name: string;
    job_name: string;
    input_area: string;
    stone_type_name: string;
    stone_color_name: string;
    stone_thickness_value: string;
    edge_name: string;
    pieces: number;
    total_sq_ft: number;
    template_date: string | null | undefined;
    template_needed: boolean;
    pre_draft_review_date: string | null | undefined;
    pre_draft_needed: boolean;
    draft_date: string | null | undefined;
    draft_needed: boolean;
    sct_date: string | null | undefined;
    sct_needed: boolean;
    been_revised: boolean;
    slabsmith_date: string | null | undefined;
    slabsmith_needed: boolean;
    final_programming_date: string | null | undefined;
    fp_needed: boolean;
    shop_date: string | null | undefined;
    est_completion_date: string | null | undefined;
    percent_complete: number;
    shop_completion_date: string | null | undefined;
    install_date: string | null | undefined;
    install_confirmed: boolean;
    installed: boolean;
     revenue: number | null;
    cost_of_stone: number | null;
}

// ─────────────────────────────────────────────────────────
// Cell helpers (unchanged from original)
// ─────────────────────────────────────────────────────────
const StageCell: React.FC<{ needed: boolean; date: string | null | undefined }> = ({ needed, date }) => {
    if (!needed) {
        return (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-accent text-placeholder whitespace-nowrap">
                Not Needed
            </span>
        );
    }
    if (date) {
        return <span className="text-sm text-secondary-foreground whitespace-nowrap">{format(new Date(date), 'MM/dd/yyyy')}</span>;
    }
    return <span className="text-sm text-placeholder">—</span>;
};

const YesNoBadge: React.FC<{ value: boolean }> = ({ value }) => (
    <span className={cn(
        'inline-flex items-center px-2 py-0.5 rounded text-[12px] font-semibold',
        value ? 'bg-green-100 text-green-700' : 'bg-accent text-placeholder'
    )}>
        {value ? 'Yes' : 'No'}
    </span>
);

const formatStageDate = (date: string): string => format(new Date(date), 'MM/dd/yyyy');

const formatMoneyOrDash = (value: number | string | null | undefined): string =>
    value === null || value === undefined || value === '' ? '—' : `${Number(value).toFixed(2)}`;

// ─────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────
interface JobStatusTableProps {
    isLoading?: boolean;
}

const JobStatusTable: React.FC<JobStatusTableProps> = ({ isLoading: externalLoading }) => {

    // ── State ────────────────────────────────────────────
    const [sorting, setSorting] = useState<SortingState>([]);
    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });
    const [searchQuery, setSearchQuery] = useSessionState('search:job-status', '');
    const [searchType, setSearchType] = useSessionState<'fab_id' | 'job_number' | 'job_name' | 'account_name'>('search-type:job-status', 'fab_id');
    const [fabTypeFilter, setFabTypeFilter] = useState<string>('all');
    const [salesPersonFilter, setSalesPersonFilter] = useState<string>('all');
    const [dateRange, setDateRange] = useState<DateRange | undefined>();
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>();
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

    const { data: salesPersonsData } = useGetEmployeeSalesPersonsQuery();
    const salesPersons = useMemo(() => {
        if (!Array.isArray(salesPersonsData)) return [];
        return salesPersonsData.map((person: any) => ({
            id: String(person.id ?? person.user_id ?? ''),
            name: person.name || `${person.first_name} ${person.last_name}`,
        })).filter(person => person.id && person.name.trim());
    }, [salesPersonsData]);

    // ── API ───────────────────────────────────────────────
    const queryParams = useMemo(() => ({
        skip: pagination.pageIndex * pagination.pageSize,
        limit: pagination.pageSize,
        // The server sorts the whole list by the chosen column; highest job number first otherwise.
        ...fabListSort(sorting, JOB_STATUS_SORT_KEYS, 'job_number_desc'),
        ...(searchQuery && { search: searchQuery }),
        ...(fabTypeFilter !== 'all' && { fab_type: fabTypeFilter }),
        ...(salesPersonFilter !== 'all' && { sales_person_id: Number(salesPersonFilter) }),
        ...(searchType && { type: searchType }),
        // The install date range is applied by the server, so it covers every page and the export.
        ...(dateRange?.from && dateRange?.to && {
            install_date_start: format(dateRange.from, 'yyyy-MM-dd'),
            install_date_end: format(dateRange.to, 'yyyy-MM-dd'),
        }),
    }), [searchQuery, fabTypeFilter, salesPersonFilter, searchType, pagination.pageIndex, pagination.pageSize, sorting, dateRange]);

    const { data: fabsData, isLoading: isApiLoading } = useGetFabsQuery(queryParams);
    // "Export CSV > All pages": the same search, filters and sort as the list on screen.
    const exportAll = useMemo(
        () => ({ path: '/fabs', params: fabListRequestParams(queryParams), extra: { list: 'job_status' } }),
        [queryParams],
    );

    const fabs = useMemo(() => {
        if (!fabsData) return [];
        return Array.isArray(fabsData.data) ? fabsData.data : Array.isArray(fabsData) ? fabsData : [];
    }, [fabsData]);

    const totalRecords = fabsData?.total ?? fabs.length;

    // ── Transform (kept exactly as original) ─────────────
    const tableData: JobStatusRow[] = useMemo(() => {
        return fabs.map((fab: any): JobStatusRow => ({
            fab_id: String(fab.id),
            fab_type: fab.fab_type || 'N/A',
            job_no: fab.job_details?.job_number || 'N/A',
            acct_name: fab.account_name || '',
            sales_person_name: fab.sales_person_name || '',
            job_name: fab.job_details?.name || '',
            input_area: fab.input_area || '',
            stone_type_name: fab.stone_type_name || '',
            stone_color_name: fab.stone_color_name || '',
            stone_thickness_value: fab.stone_thickness_value || '',
            edge_name: fab.edge_name || '',
            pieces: fab.no_of_pieces ?? 0,
            total_sq_ft: fab.total_sqft ?? 0,
            template_needed: fab.template_needed !== false,
            template_date: fab.template_completed_date ?? null,
            pre_draft_needed: fab.drafting_needed !== false,
            pre_draft_review_date: fab.predraft_completed_date ?? null,
            draft_needed: fab.drafting_needed !== false,
            draft_date: fab.draft_completed_date ?? null,
            sct_needed: fab.sct_needed !== false,
            sct_date: fab.sct_completed_date ?? null,
            been_revised: fab.revised === true,
            slabsmith_needed: fab.slab_smith_used === true || fab.slab_smith_ag_needed === true || fab.slab_smith_cust_needed === true,
            slabsmith_date: fab.slabsmith_completed_date ?? null,
            fp_needed: fab.final_programming_needed !== false,
            final_programming_date: fab.final_programming_completed_date ?? null,
            shop_date: fab.shop_date_schedule ?? null,
            est_completion_date: fab.estimated_completion_date ?? fab.shop_date_schedule ?? null,
            percent_complete: fab.percentage_completion ?? fab.percent_complete ?? 0,
            shop_completion_date: fab.shop_est_completion_date ?? null,
            install_date: fab.install_details?.scheduled_end_date ?? null,
            install_confirmed: fab.install_confirm === true,
            installed: fab.install_details?.is_completed === true,
            // Keep missing amounts as null so they show as a dash, not $0.00.
            revenue: fab.revenue ?? null,
            cost_of_stone: fab.cost_of_stone ?? null,
        }));
    }, [fabs]);

    // ── Client-side filtering (kept exactly as original) ──
    const filteredData = useMemo(() => {
        let result = tableData;

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            result = result.filter(r => {
                if (searchType === 'fab_id') return r.fab_id.toLowerCase().includes(q);
                if (searchType === 'job_number') return r.job_no.toLowerCase().includes(q);
                if (searchType === 'job_name') return r.job_name.toLowerCase().includes(q);
                if (searchType === 'account_name') return r.acct_name.toLowerCase().includes(q)
                return false;
            });
        }

        if (fabTypeFilter !== 'all') {
            result = result.filter(r => r.fab_type.toLowerCase() === fabTypeFilter.toLowerCase());
        }

        if (dateRange?.from && dateRange?.to) {
            const start = startOfDay(dateRange.from);
            const end = startOfDay(dateRange.to);
            end.setHours(23, 59, 59, 999);
            result = result.filter(r => {
                if (!r.install_date) return false;
                const d = new Date(r.install_date);
                return d >= start && d <= end;
            });
        }

        return result;
    }, [tableData, searchQuery, searchType, fabTypeFilter, dateRange]);

    const totalRevenue = useMemo(
        () => filteredData.reduce((sum, row) => sum + Number(row.revenue || 0), 0),
        [filteredData]
    );

    // ── Fab types for filter dropdown ─────────────────────
    const fabTypes = useFabTypeNames();

    // ── Columns ──────────────────────────────────────────
    const columns = useMemo<ColumnDef<JobStatusRow>[]>(() => [
        {
            id: 'fab_type',
            accessorKey: 'fab_type',
            header: ({ column }) => <DataGridColumnHeader title="FAB TYPE" column={column} />,
            cell: ({ row }) => <span className="text-xs uppercase font-semibold">{row.original.fab_type}</span>,
            enableSorting: true,
            size: 110,
            meta: { format: (value: string) => value?.toUpperCase() || '' },
        },
        {
            id: 'fab_id',
            accessorKey: 'fab_id',
            header: ({ column }) => <DataGridColumnHeader title="FAB ID" column={column} />,
            cell: ({ row }) => (
                <Link to={`/sales/${row.original.fab_id}`} className="text-xs font-medium text-primary hover:underline">
                    {row.original.fab_id}
                </Link>
            ),
            enableSorting: true,
            size: 80,
            meta: { format: (value: string) => value || '' },
        },
        {
            id: 'job_no',
            accessorKey: 'job_no',
            header: ({ column }) => <DataGridColumnHeader title="JOB #" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.job_no}</span>,
            enableSorting: true,
            size: 80,
            meta: { format: (value: string) => value || '' },
        },
        {
            id: 'fab_info',
            header: ({ column }) => <DataGridColumnHeader title="FAB INFO" column={column} />,
            cell: ({ row }) => {
               
                return (
                    
                    <FabInfoCell data={row.original}/>
                );
            },
            size: 280,
            meta: { format: (_value: any, row: JobStatusRow) => { const r = row; const line1 = [r.acct_name, r.job_name, r.input_area].filter(Boolean).join(' - '); const line2 = [r.stone_type_name, r.stone_color_name, r.stone_thickness_value, r.edge_name].filter(Boolean).join(' - '); return [line1, line2].filter(Boolean).join(' | '); } },
        },
        {
            id: 'sales_person_name',
            accessorKey: 'sales_person_name',
            header: ({ column }) => <DataGridColumnHeader title="SALES PERSON" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.sales_person_name || '—'}</span>,
            enableSorting: true,
            size: 140,
            meta: { format: (value: string) => value || '—' },
        },
        {
            id: 'pieces',
            accessorKey: 'pieces',
            header: ({ column }) => <DataGridColumnHeader title="# OF PIECES" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.pieces || '—'}</span>,
            enableSorting: true,
            size: 90,
            meta: { format: (value: any) => value || '—' },
        },
        {
            id: 'total_sq_ft',
            accessorKey: 'total_sq_ft',
            header: ({ column }) => <DataGridColumnHeader title="TOTAL SQ FT" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.total_sq_ft.toFixed(1)}</span>,
            enableSorting: true,
            size: 100,
            meta: { format: (value: number) => value?.toFixed(2) ?? '0' },
        },
           // NEW COLUMN: REVENUE
        {
            id: 'revenue',
            accessorKey: 'revenue',
            header: ({ column }) => <DataGridColumnHeader title="REVENUE" column={column} />,
            cell: ({ row }) => {
                return <span className="text-xs font-medium">{formatMoneyOrDash(row.original.revenue)}</span>;
            },
            enableSorting: true,
            size: 145,
            meta: { format: (value: number | null) => formatMoneyOrDash(value) },
        },
        // NEW COLUMN: COST OF STONE
        {
            id: 'cost_of_stone',
            accessorKey: 'cost_of_stone',
            header: ({ column }) => <DataGridColumnHeader title="COST OF STONE" column={column} />,
            cell: ({ row }) => {
                return <span className="text-xs">{formatMoneyOrDash(row.original.cost_of_stone)}</span>;
            },
            enableSorting: true,
            size: 120,
            meta: { format: (value: number | null) => formatMoneyOrDash(value) },
        },
        {
            id: 'template',
            header: ({ column }) => <DataGridColumnHeader title="TEMPLATE" column={column} />,
            cell: ({ row }) => <StageCell needed={row.original.template_needed} date={row.original.template_date} />,
            size: 110,
            meta: { format: (_value: any, row: JobStatusRow) => stageCellText(row.template_needed, row.template_date, formatStageDate) },
        },
        {
            id: 'pre_draft_review',
            header: ({ column }) => <DataGridColumnHeader title="PRE-DRAFT REVIEW" column={column} />,
            cell: ({ row }) => <StageCell needed={row.original.pre_draft_needed} date={row.original.pre_draft_review_date} />,
            size: 140,
            meta: { format: (_value: any, row: JobStatusRow) => stageCellText(row.pre_draft_needed, row.pre_draft_review_date, formatStageDate) },
        },
        {
            id: 'draft',
            header: ({ column }) => <DataGridColumnHeader title="DRAFT" column={column} />,
            cell: ({ row }) => <StageCell needed={row.original.draft_needed} date={row.original.draft_date} />,
            size: 110,
            meta: { format: (_value: any, row: JobStatusRow) => stageCellText(row.draft_needed, row.draft_date, formatStageDate) },
        },
        {
            id: 'sct',
            header: ({ column }) => <DataGridColumnHeader title="SCT" column={column} />,
            cell: ({ row }) => <StageCell needed={row.original.sct_needed} date={row.original.sct_date} />,
            size: 110,
            meta: { format: (_value: any, row: JobStatusRow) => stageCellText(row.sct_needed, row.sct_date, formatStageDate) },
        },
        {
            id: 'been_revised',
            accessorKey: 'been_revised',
            header: ({ column }) => <DataGridColumnHeader title="BEEN REVISED" column={column} />,
            cell: ({ row }) => <YesNoBadge value={row.original.been_revised} />,
            size: 110,
            meta: { format: (value: boolean) => value ? 'Yes' : 'No' },
        },
        {
            id: 'slabsmith',
            header: ({ column }) => <DataGridColumnHeader title="SLABSMITH COMPLETED" column={column} />,
            cell: ({ row }) => <StageCell needed={row.original.slabsmith_needed} date={row.original.slabsmith_date} />,
            size: 160,
            meta: { format: (_value: any, row: JobStatusRow) => stageCellText(row.slabsmith_needed, row.slabsmith_date, formatStageDate) },
        },
        {
            id: 'final_programming',
            header: ({ column }) => <DataGridColumnHeader title="FINAL PROGRAMMING" column={column} />,
            cell: ({ row }) => <StageCell needed={row.original.fp_needed} date={row.original.final_programming_date} />,
            size: 150,
            meta: { format: (_value: any, row: JobStatusRow) => stageCellText(row.fp_needed, row.final_programming_date, formatStageDate) },
        },
        {
            id: 'shop_date',
            accessorKey: 'shop_date',
            header: ({ column }) => <DataGridColumnHeader title="SHOP DATE" column={column} />,
            cell: ({ row }) => {
                const d = row.original.shop_date;
                return <span className="text-xs whitespace-nowrap">{d ? format(new Date(d), 'MM/dd/yyyy') : '—'}</span>;
            },
            enableSorting: true,
            size: 110,
            meta: { format: (value: string) => value ? format(new Date(value), 'MM/dd/yyyy') : '—' },
        },
        {
            id: 'est_completion_date',
            accessorKey: 'est_completion_date',
            header: ({ column }) => <DataGridColumnHeader title="EST. COMPLETION DATE" column={column} />,
            cell: ({ row }) => {
                const d = row.original.est_completion_date;
                return <span className="text-xs whitespace-nowrap">{d ? format(new Date(d), 'MM/dd/yyyy') : '—'}</span>;
            },
            enableSorting: true,
            size: 160,
            meta: { format: (value: string) => value ? format(new Date(value), 'MM/dd/yyyy') : '—' },
        },
        {
            id: 'percent_complete',
            accessorKey: 'percent_complete',
            header: ({ column }) => <DataGridColumnHeader title="% COMPLETE" column={column} />,
            cell: ({ row }) => {
                const pct = row.original.percent_complete ?? 0;
                return (
                    <div className="flex flex-col gap-1 min-w-[80px]">
                        <span className="text-xs">{pct.toFixed(2)}%</span>

                    </div>
                );
            },
            enableSorting: true,
            size: 120,
            meta: { format: (value: number) => (value ?? 0).toFixed(2) + '%' },
        },
        {
            id: 'shop_completion_date',
            accessorKey: 'shop_completion_date',
            header: ({ column }) => <DataGridColumnHeader title="SHOP COMPLETION DATE" column={column} />,
            cell: ({ row }) => {
                const d = row.original.shop_completion_date;
                return <span className="text-xs whitespace-nowrap">{d ? format(new Date(d), 'MM/dd/yyyy') : '—'}</span>;
            },
            enableSorting: true,
            size: 160,
            meta: { format: (value: string) => value ? format(new Date(value), 'MM/dd/yyyy') : '—' },
        },
        {
            id: 'install_date',
            accessorKey: 'install_date',
            header: ({ column }) => <DataGridColumnHeader title="INSTALL DATE" column={column} />,
            cell: ({ row }) => {
                const d = row.original.install_date;
                return <span className="text-xs whitespace-nowrap">{d ? format(new Date(d), 'MM/dd/yyyy') : '—'}</span>;
            },
            enableSorting: true,
            size: 120,
            meta: { format: (value: string) => value ? format(new Date(value), 'MM/dd/yyyy') : '—' },
        },
        {
            id: 'install_confirmed',
            accessorKey: 'install_confirmed',
            header: ({ column }) => <DataGridColumnHeader title="INSTALL CONFIRMED" column={column} />,
            cell: ({ row }) => <YesNoBadge value={row.original.install_confirmed} />,
            size: 140,
            meta: { format: (value: boolean) => value ? 'Yes' : 'No' },
        },
        {
            id: 'installed',
            accessorKey: 'installed',
            header: ({ column }) => <DataGridColumnHeader title="INSTALLED" column={column} />,
            cell: ({ row }) => <YesNoBadge value={row.original.installed} />,
            size: 120,
            meta: { format: (value: boolean) => value ? 'Yes' : 'No' },
        },
    ], []);

    // ── Table instance ────────────────────────────────────
    // FAB columns start locked on the left so they stay in view when scrolling right;
    // the column menu locks/unlocks any column.
    const pinning = useColumnPinning('job-status', ['fab_type', 'fab_id', 'job_no']);
    // Sorting covers every matching FAB (done by the server), so a column it cannot sort has no sort control.
    const tableColumns = useMemo(
        () => columns.map((column) =>
            column.enableSorting !== false && !isServerSortable(column.id, JOB_STATUS_SORT_KEYS)
                ? { ...column, enableSorting: false }
                : column,
        ),
        [columns],
    );
    const table = useReactTable({
        data: filteredData,
        columns: tableColumns,
        pageCount: Math.ceil(totalRecords / pagination.pageSize) || 1,
        state: { sorting, pagination, columnPinning: pinning.columnPinning },
        onColumnPinningChange: pinning.onColumnPinningChange,
        onSortingChange: (updater) => {
            setSorting(updater);
            // A new order over the whole list starts again from its first page.
            setPagination(p => ({ ...p, pageIndex: 0 }));
        },
        onPaginationChange: setPagination,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        manualPagination: true,
        manualSorting: true,
        meta: {
            getRowAttributes: (row: any) => ({
                'data-fab-type': row.original.fab_type?.toLowerCase()
            })
        }
    });

    const isLoading = isApiLoading || externalLoading;

    return (
        <DataGrid
            table={table}
            recordCount={totalRecords}
            isLoading={isLoading}
            groupByDate={false}
            summaryRow={{
                fab_type: 'Total',
                revenue: `$${totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            }}
            tableLayout={{
                columnsPinnable: true,
                columnsMovable: true,
                columnsVisibility: true,
                cellBorder: true,
                headerSticky:true
            }}
        >
            <Card>
                {/* ── Toolbar — same layout as JobTable ── */}
                <CardHeader className="py-3.5 border-b">
                    <CardHeading>
                        <div className="flex items-center gap-2.5 flex-wrap">

                            {/* Search type selector + input (identical to JobTable) */}
                            <div className="relative flex items-center">
                                <Select
                                    value={searchType}
                                    onValueChange={v => {
                                        setSearchType(v as 'fab_id' | 'job_number' | 'job_name' | 'account_name');
                                        setPagination(p => ({ ...p, pageIndex: 0 }));
                                    }}
                                >
                                    <SelectTrigger className="w-[140px] h-[34px] rounded-e-none border-r-0">
                                        <SelectValue placeholder="Search by" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="fab_id">Fab ID</SelectItem>
                                        <SelectItem value="job_number">Job Number</SelectItem>
                                        <SelectItem value="job_name">Job Name</SelectItem>
                                        <SelectItem value="account_name">Account Name</SelectItem>
                                    </SelectContent>
                                </Select>
                                <div className="relative">
                                    <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                                    <Input
                                        placeholder={`Search by ${searchType.replace('_', ' ')}`}
                                        value={searchQuery}
                                        onChange={e => {
                                            setSearchQuery(e.target.value);
                                            setPagination(p => ({ ...p, pageIndex: 0 }));
                                        }}
                                        className="ps-9 w-[230px] h-[34px] rounded-s-none"
                                        disabled={isLoading}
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

                            {/* Fab Type filter */}
                            <Select
                                value={fabTypeFilter}
                                onValueChange={v => {
                                    setFabTypeFilter(v);
                                    setPagination(p => ({ ...p, pageIndex: 0 }));
                                }}
                                disabled={isLoading}
                            >
                                <SelectTrigger className="w-[150px] h-[34px]">
                                    <SelectValue placeholder="Fab Type" />
                                </SelectTrigger>
                                <SelectContent className="max-h-[200px] overflow-y-auto">
                                    <SelectItem value="all">All Fab Types</SelectItem>
                                    {fabTypes.map(type => (
                                        <SelectItem key={type} value={type} className="uppercase">{type}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {/* Salesperson filter */}
                            <Select
                                value={salesPersonFilter}
                                onValueChange={v => {
                                    setSalesPersonFilter(v);
                                    setPagination(p => ({ ...p, pageIndex: 0 }));
                                }}
                                disabled={isLoading}
                            >
                                <SelectTrigger className="w-[180px] h-[34px]">
                                    <SelectValue placeholder="Sales Person" />
                                </SelectTrigger>
                                <SelectContent className="max-h-[200px] overflow-y-auto">
                                    <SelectItem value="all">All Sales Persons</SelectItem>
                                    {salesPersons.map(person => (
                                        <SelectItem key={person.id} value={person.id}>
                                            {person.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {/* Install date range picker */}
                            <div className="flex items-center gap-2">
                                <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            className={cn(
                                                'w-[220px] h-[34px] justify-start text-left font-normal',
                                                !dateRange && 'text-muted-foreground'
                                            )}
                                            disabled={isLoading}
                                        >
                                            <CalendarDays className="mr-2 h-4 w-4 text-muted-foreground" />
                                            {dateRange?.from ? (
                                                dateRange.to
                                                    ? `${format(dateRange.from, 'MMM dd')} – ${format(dateRange.to, 'MMM dd, yyyy')}`
                                                    : format(dateRange.from, 'MMM dd, yyyy')
                                            ) : (
                                                <span>Filter by install date</span>
                                            )}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                        <Calendar
                                            initialFocus
                                            mode="range"
                                            defaultMonth={dateRange?.from || new Date()}
                                            selected={tempDateRange}
                                            onSelect={setTempDateRange}
                                            numberOfMonths={2}
                                        />
                                        <div className="flex items-center justify-end gap-1.5 border-t border-border p-3">
                                            <Button
                                                variant="outline" size="sm"
                                                onClick={() => { setTempDateRange(undefined); setDateRange(undefined); setPagination(p => ({ ...p, pageIndex: 0 })); }}
                                            >
                                                Reset
                                            </Button>
                                            <Button
                                                size="sm"
                                                onClick={() => { setDateRange(tempDateRange); setIsDatePickerOpen(false); setPagination(p => ({ ...p, pageIndex: 0 })); }}
                                            >
                                                Apply
                                            </Button>
                                        </div>
                                    </PopoverContent>
                                </Popover>
                                {dateRange && (
                                    <Button
                                        variant="ghost" size="sm" className="h-[34px] px-2 text-muted-foreground"
                                        onClick={() => { setDateRange(undefined); setTempDateRange(undefined); setPagination(p => ({ ...p, pageIndex: 0 })); }}
                                    >
                                        <X className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>
                        </div>
                    </CardHeading>

                    <CardToolbar>
                        <DataGridExportMenu table={table} filename="job-status" allPages={exportAll} totalRows={totalRecords} />
                    </CardToolbar>
                </CardHeader>

                {/* ── Table body — uses DataGridTable just like JobTable ── */}
                <CardTable>
                    <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-200px)] [&>[data-radix-scroll-area-viewport]]:pb-4">
                        <DataGridTable />
                        <ScrollBar orientation="horizontal" className="h-3 bg-scrollbar-track" />
                    </ScrollArea>
                </CardTable>

                {/* ── Pagination — uses DataGridPagination just like JobTable ── */}
                <CardFooter>
                    <DataGridPagination />
                </CardFooter>
            </Card>
        </DataGrid>
    );
};

export { JobStatusTable };