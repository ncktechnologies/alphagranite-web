// ShopTable.tsx
import React, { Fragment, useMemo, useState, useEffect } from 'react';
import { flexRender } from '@tanstack/react-table';
import {
    ColumnDef,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    PaginationState,
    RowSelectionState,
    SortingState,
    useReactTable,
} from '@tanstack/react-table';
import { Button } from '@/components/ui/button';
import { useColumnPinning } from '@/hooks/use-column-pinning';
import {
    Card,
    CardFooter,
    CardHeader,
    CardTable,
    CardToolbar,
} from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { getLockedCellProps } from '@/components/ui/data-grid-table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Search, CalendarDays, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataGridExportMenu } from '@/components/ui/data-grid-export';
import { fabListSort } from '@/lib/fab-list-sort';
import { FAB_LIST_TABLES, fabListExport } from '@/lib/fab-list-tables';
import { isServerSortable } from '@/lib/table-export';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { format, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import { fabListRequestParams, useGetFabsQuery, useGetFabTypesQuery, useCreateFabNoteMutation } from '@/store/api/job';
import ActionsCell from './action';
import { useNavigate } from 'react-router';
import { Link } from 'react-router';
import PlanSectionCell from './planSectionCell';
import { useTableState } from '@/hooks/use-table-state';
import { NotesModal } from '@/components/common/NotesModal';
import { toast } from 'sonner';
import { safeFormatDate } from './statusDetails';
import { EstDateNeeded } from './EstDateNeeded';
import { type ShopPlanRow, shopPlanRows, shopPlanningFormat, shopPlanningHeading } from '@/lib/shop-planning-rows';

export type { ShopPlanRow };

interface ShopTableProps {
    path?: string;
    isSuperAdmin?: boolean;
    isLoading?: boolean;
    // Permission props
    canManageShopPlans?: boolean;   // Controls View Calendar, Create Plan, Auto Schedule
    canAddNote?: boolean;           // Controls Add Note action
    canExport?: boolean;            // Controls Export CSV button
}

// Sorting covers the whole list (done by the server), so a column it cannot sort has no sort control.
const serverSortableOnly = (columns: ColumnDef<ShopPlanRow>[]): ColumnDef<ShopPlanRow>[] =>
    columns.map((column) =>
        column.enableSorting !== false && !isServerSortable(column.id, FAB_LIST_TABLES.shopPlanning.sortKeys)
            ? { ...column, enableSorting: false }
            : column,
    );

const computeOverallTotals = (rows: ShopPlanRow[]) => {
    const seen = new Set<string>();
    return rows.reduce((acc, row) => {
        if (!seen.has(row.fab_id)) {
            seen.add(row.fab_id);
            acc.pieces += row.pieces;
            acc.total_sq_ft += row.total_sq_ft;
            acc.total_cut_ln_ft += row.total_cut_ln_ft;
            acc.wl_ln_ft += row.wl_ln_ft;
            acc.sl_ln_ft += row.sl_ln_ft;
            acc.edging_ln_ft += row.edging_ln_ft;
            acc.cnc_ln_ft += row.cnc_ln_ft;
            acc.milter_ln_ft += row.milter_ln_ft;
            // ✨ New fields in totals
            acc.wj_miter_lnft += row.wj_miter_lnft;
            acc.saw_miter_lnft += row.saw_miter_lnft;
        }
        return acc;
    }, {
        pieces: 0, total_sq_ft: 0, total_cut_ln_ft: 0,
        wl_ln_ft: 0, sl_ln_ft: 0, edging_ln_ft: 0, cnc_ln_ft: 0, milter_ln_ft: 0,
        wj_miter_lnft: 0, saw_miter_lnft: 0,
    });
};

const ShopTable: React.FC<ShopTableProps> = ({
    canManageShopPlans = false,
    canAddNote = false,
    canExport = false,
}) => {
    const tableState = useTableState({
        tableId: 'shop-cut-list-table',
        defaultPagination: { pageIndex: 0, pageSize: 25 },
        defaultDateFilter: 'all',
        persistState: true,
    });

    const [sorting, setSorting] = useState<SortingState>([]);
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [salesPersonFilter, setSalesPersonFilter] = useState<string>('all');
    const navigate = useNavigate();

    // State for Add Note modal
    const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
    const [selectedFabId, setSelectedFabId] = useState<string | null>(null);
    const [createFabNote] = useCreateFabNoteMutation();

    const {
        pagination,
        setPagination,
        searchQuery,
        setSearchQuery,
        searchType,
        setSearchType,
        dateRange,
        setDateRange,
        fabTypeFilter,
        setFabTypeFilter,
    } = tableState;

    const handleViewCalendar = (fabId: string, date?: string) => {
        const url = `/shop/calendar?fabId=${fabId}`;
        if (date) {
            navigate(`${url}&date=${format(new Date(date), 'yyyy-MM-dd')}`);
        } else {
            navigate(url);
        }
    };
    const handleAutoSchedule = (fabId: string) => navigate(`/shop/auto-schedule?fabId=${fabId}`);
    const handleCreatePlan = (fabId: string) => {
        navigate(`/shop/create-plan?fabId=${fabId}`);
    };

    const handleAddNote = (fabId: string) => {
        setSelectedFabId(fabId);
        setIsNoteModalOpen(true);
    };

    const handleNoteSubmit = async (note: string, fabId: string) => {
        try {
            await createFabNote({ fab_id: parseInt(fabId), note, stage: 'shop' }).unwrap();
            await refetch();
            toast.success('Note added successfully');
            setIsNoteModalOpen(false);
            setSelectedFabId(null);
        } catch (error) {
            console.error('Error adding note:', error);
            toast.error('Failed to add note');
            throw error;
        }
    };

    const handleCloseNotesModal = () => {
        setIsNoteModalOpen(false);
        setSelectedFabId(null);
    };

    const queryParams = useMemo(() => ({
        current_stage: 'shop',
        skip: pagination.pageIndex * pagination.pageSize,
        limit: pagination.pageSize,
        ...(searchQuery && { search: searchQuery }),
        ...(searchQuery && { type: searchType }),
        ...(fabTypeFilter !== 'all' && { fab_type: fabTypeFilter }),
        ...(dateRange?.from && { schedule_start_date: format(dateRange.from, 'yyyy-MM-dd') }),
        ...(dateRange?.to && { schedule_due_date: format(dateRange.to, 'yyyy-MM-dd') }),
        // A sorted column is ordered by the server over the whole list; otherwise the shop's own order.
        ...fabListSort(sorting, FAB_LIST_TABLES.shopPlanning.sortKeys),
    }), [searchQuery, searchType, fabTypeFilter, dateRange, pagination, sorting]);
    // "Export CSV > All pages": the same search, filters and sort as the list on screen.
    const exportAll = useMemo(
        () => fabListExport(FAB_LIST_TABLES.shopPlanning, fabListRequestParams(queryParams)),
        [queryParams],
    );

    const { data: fabsData, isLoading: isApiLoading, refetch } = useGetFabsQuery(queryParams);
    const { data: fabTypesData } = useGetFabTypesQuery();

    const fabTypes = useMemo(() => {
        if (!fabTypesData) return [];
        let rawData: any[] = [];
        if (Array.isArray(fabTypesData)) rawData = fabTypesData;
        else if (typeof fabTypesData === 'object' && 'data' in fabTypesData) rawData = (fabTypesData as any).data || [];
        const extractName = (item: { name: string } | string) => {
            if (typeof item === 'string') return item;
            if (typeof item === 'object' && item !== null) return item.name || String(item);
            return String(item);
        };
        return rawData.map(extractName);
    }, [fabTypesData]);

    const fabs = useMemo(() => {
        if (!fabsData) return [];
        const nested = fabsData?.data;
        if (Array.isArray(nested)) return nested;
        return [];
    }, [fabsData]);

    const totalRecords = fabsData?.total || 0;

    // One row per FAB; the rows and their export formats live in lib/shop-planning-rows.
    const planRows: ShopPlanRow[] = useMemo(() => shopPlanRows(fabs), [fabs]);

    const filteredRows = useMemo(() => planRows, [planRows]);
    const overallTotals = useMemo(() => computeOverallTotals(filteredRows), [filteredRows]);

    const handleFabIdClick = (fabId: string) => navigate("/sales/" + fabId);

    // ─── Columns with meta.format ──────────────────────────────────────────────
    const columns = useMemo<ColumnDef<ShopPlanRow>[]>(() => serverSortableOnly([
        {
            id: 'actions',
            cell: ({ row }) => (
                <ActionsCell
                    row={row}
                    onViewCalendar={() => handleViewCalendar(row.original.fab_id, row.original.scheduled_start_date)}
                    onCreatePlan={() => handleCreatePlan(row.original.fab_id)}
                    onAutoSchedule={() => handleAutoSchedule(row.original.fab_id)}
                    onAddNote={canAddNote ? handleAddNote : undefined}
                    canViewCalendar={canManageShopPlans}
                    canCreatePlan={canManageShopPlans}
                    canAutoSchedule={canManageShopPlans}
                    canAddNote={canAddNote}
                />
            ),
            enableSorting: false,
            size: 44,
            meta: { format: () => '' },
        },
        {
            id: 'shop_est_completion_date',
            accessorFn: r => r.shop_est_completion_date,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('shop_est_completion_date')} column={column} />,
            cell: ({ row }) => {
                if (!row.original.shop_est_completion_date && row.original.needs_shop_est_date) return <EstDateNeeded />;
                return (
                    <span className="text-sm text-text font-semibold">
                        {row.original.shop_est_completion_date ? safeFormatDate(row.original.shop_est_completion_date, 'MM/dd/yyyy') : '-'}
                    </span>
                );
            },
            enableSorting: true,
            size: 105,
            meta: { format: shopPlanningFormat('shop_est_completion_date') },
        },
        {
            id: 'shop_cut_date_scheduled',
            accessorFn: r => r.scheduled_start_date,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('shop_cut_date_scheduled')} column={column} />,
            cell: ({ row }) => (
                <span className="text-sm text-text">
                    {row.original.scheduled_start_date ? safeFormatDate(row.original.scheduled_start_date, 'MM/dd/yyyy') : '-'}
                </span>
            ),
            enableSorting: true,
            size: 100,
            meta: { format: shopPlanningFormat('shop_cut_date_scheduled') },
        },
        {
            id: 'shop_office_date_scheduled',
            accessorFn: r => r.shop_office_date_scheduled,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('shop_office_date_scheduled')} column={column} />,
            cell: ({ row }) => (
                <span className="text-sm text-text">{row.original.shop_office_date_scheduled || '-'}</span>
            ),
            enableSorting: true,
            size: 100,
            meta: { format: shopPlanningFormat('shop_office_date_scheduled') },
        },
        {
            id: 'fab_id',
            accessorFn: r => r.fab_id,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('fab_id')} column={column} />,
            cell: ({ row }) => (
                <button onClick={() => handleFabIdClick(row.original.fab_id)} className="text-sm hover:underline cursor-pointer">
                    {row.original.fab_id}
                </button>
            ),
            enableSorting: true,
            size: 72,
            meta: { format: shopPlanningFormat('fab_id') },
        },
        {
            id: 'job_no',
            accessorFn: r => r.job_no,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('job_no')} column={column} />,
            cell: ({ row }) => (
                row.original.job_id ? (
                    <Link
                        to={`/job/details/${row.original.job_id}`}
                        rel="noopener noreferrer"
                        className="text-sm text-blue-600 hover:text-blue-800 hover:underline"
                    >
                        {row.original.job_no}
                    </Link>
                ) : (
                    <span className="text-sm text-text">{row.original.job_no}</span>
                )
            ),
            enableSorting: true,
            size: 90,
            meta: { format: shopPlanningFormat('job_no') },
        },
        {
            id: 'fab_info',
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('fab_info')} column={column} />,
            cell: ({ row }) => {
                const f = row.original;
                const jobInfo = [f.acct_name, f.job_name].filter(Boolean);
                const stoneInfo = [f.stone_type_name, f.stone_color_name, f.stone_thickness_value].filter(Boolean);
                const materialInfo = [
                    f.input_area ? `${f.input_area}` : '',
                    f.edge_name || '',
                ].filter(Boolean);

                return (
                    <div className="flex gap-4 text-xs max-w-[400px]">
                        {(jobInfo.length > 0 || stoneInfo.length > 0) && (
                            <div className="flex-1 min-w-0">
                                {jobInfo.length > 0 && (
                                    <div className="truncate text-secondary-foreground" title={jobInfo.join(' - ')}>
                                        {jobInfo.join(' - ')}
                                    </div>
                                )}
                                {stoneInfo.length > 0 && (
                                    <div className="truncate text-secondary-foreground" title={stoneInfo.join(' - ')}>
                                        {stoneInfo.join(' - ')}
                                    </div>
                                )}
                            </div>
                        )}
                        {materialInfo.length > 0 && (
                            <div className="shrink-0 max-w-[45%] text-right">
                                {materialInfo.map((info, idx) => (
                                    <div key={idx} className="truncate text-secondary-foreground">
                                        {info}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                );
            },
            enableSorting: false,
            size: 320,
            meta: { format: shopPlanningFormat('fab_info') },
        },
        {
            id: 'total_sq_ft',
            accessorFn: r => r.total_sq_ft,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('total_sq_ft')} column={column} />,
            cell: ({ row }) => <span className="text-sm text-text">{row.original.total_sq_ft.toFixed(2)}</span>,
            enableSorting: true,
            size: 75,
            meta: { format: shopPlanningFormat('total_sq_ft') },
        },
        {
            id: 'wl_ln_ft',
            accessorFn: r => r.wl_ln_ft,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('wl_ln_ft')} column={column} />,
            cell: ({ row }) => (
                <PlanSectionCell
                    value={row.original.wl_ln_ft.toFixed(2)}
                    sectionKeyword="wj"
                    fabId={row.original.fab_id}
                    fabPlans={row.original._rawPlans}
                    onPlanSaved={refetch}
                    canManagePlans={canManageShopPlans}
                />
            ),
            enableSorting: true,
            size: 80,
            meta: { format: shopPlanningFormat('wl_ln_ft') },
        },
        {
            id: 'wj_miter_lnft',
            accessorFn: r => r.wj_miter_lnft,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('wj_miter_lnft')} column={column} />,
            cell: ({ row }) => <span className="text-sm text-text">{row.original.wj_miter_lnft.toFixed(2)}</span>,
            enableSorting: true,
            size: 80,
            meta: { format: shopPlanningFormat('wj_miter_lnft') },
        },
        {
            id: 'sl_ln_ft',
            accessorFn: r => r.sl_ln_ft,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('sl_ln_ft')} column={column} />,
            cell: ({ row }) => (
                <PlanSectionCell
                    value={row.original.sl_ln_ft.toFixed(2)}
                    sectionKeyword="cut"
                    fabId={row.original.fab_id}
                    fabPlans={row.original._rawPlans}
                    onPlanSaved={refetch}
                    canManagePlans={canManageShopPlans}
                />
            ),
            enableSorting: true,
            size: 80,
            meta: { format: shopPlanningFormat('sl_ln_ft') },
        },
        {
            id: 'saw_miter_lnft',
            accessorFn: r => r.saw_miter_lnft,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('saw_miter_lnft')} column={column} />,
            cell: ({ row }) => <span className="text-sm text-text">{row.original.saw_miter_lnft.toFixed(2)}</span>,
            enableSorting: true,
            size: 80,
            meta: { format: shopPlanningFormat('saw_miter_lnft') },
        },
        {
            id: 'edging_ln_ft',
            accessorFn: r => r.edging_ln_ft,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('edging_ln_ft')} column={column} />,
            cell: ({ row }) => (
                <PlanSectionCell
                    value={row.original.edging_ln_ft.toFixed(2)}
                    sectionKeyword="edg"
                    fabId={row.original.fab_id}
                    fabPlans={row.original._rawPlans}
                    onPlanSaved={refetch}
                    canManagePlans={canManageShopPlans}
                />
            ),
            enableSorting: true,
            size: 80,
            meta: { format: shopPlanningFormat('edging_ln_ft') },
        },
        {
            id: 'cnc_ln_ft',
            accessorFn: r => r.cnc_ln_ft,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('cnc_ln_ft')} column={column} />,
            cell: ({ row }) => (
                <PlanSectionCell
                    value={row.original.cnc_ln_ft.toFixed(2)}
                    sectionKeyword="cnc"
                    fabId={row.original.fab_id}
                    fabPlans={row.original._rawPlans}
                    onPlanSaved={refetch}
                    canManagePlans={canManageShopPlans}
                />
            ),
            enableSorting: true,
            size: 80,
            meta: { format: shopPlanningFormat('cnc_ln_ft') },
        },
        {
            id: 'milter_ln_ft',
            accessorFn: r => r.milter_ln_ft,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('milter_ln_ft')} column={column} />,
            cell: ({ row }) => (
                <PlanSectionCell
                    value={row.original.milter_ln_ft.toFixed(2)}
                    sectionKeyword="mit"
                    fabId={row.original.fab_id}
                    fabPlans={row.original._rawPlans}
                    onPlanSaved={refetch}
                    canManagePlans={canManageShopPlans}
                />
            ),
            enableSorting: true,
            size: 80,
            meta: { format: shopPlanningFormat('milter_ln_ft') },
        },
        {
            id: 'total_cut_ln_ft',
            accessorFn: r => r.total_cut_ln_ft,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('total_cut_ln_ft')} column={column} />,
            cell: ({ row }) => <span className="text-sm text-text">{row.original.total_cut_ln_ft.toFixed(2)}</span>,
            enableSorting: true,
            size: 85,
            meta: { format: shopPlanningFormat('total_cut_ln_ft') },
        },
        {
            id: 'percent_complete',
            accessorFn: r => r.percent_complete,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('percent_complete')} column={column} />,
            cell: ({ row }) => <span className="text-sm text-text">{row.original.percent_complete.toFixed(2)}%</span>,
            enableSorting: true,
            size: 85,
            meta: { format: shopPlanningFormat('percent_complete') },
        },
        {
            id: 'fab_type',
            accessorFn: r => r.fab_type,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('fab_type')} column={column} />,
            cell: ({ row }) => <span className="text-sm text-text uppercase">{row.original.fab_type}</span>,
            enableSorting: true,
            size: 80,
            meta: { format: shopPlanningFormat('fab_type') },
        },
        {
            id: 'pieces',
            accessorFn: r => r.pieces,
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('pieces')} column={column} />,
            cell: ({ row }) => <span className="text-sm text-text">{row.original.pieces}</span>,
            enableSorting: true,
            size: 65,
            meta: { format: shopPlanningFormat('pieces') },
        },
        {
            id: 'shop_fab_notes',
            accessorFn: r => {
                const shopNotes = Array.isArray(r.fab_notes)
                    ? r.fab_notes.filter((note: any) => note.stage === 'shop')
                    : [];
                return shopNotes.map((note: any) => note.note).join(' | ');
            },
            header: ({ column }) => <DataGridColumnHeader title={shopPlanningHeading('shop_fab_notes')} column={column} />,
            cell: ({ row }) => {
                const shopNotes = Array.isArray(row.original.fab_notes)
                    ? row.original.fab_notes.filter((note: any) => note.stage === 'shop')
                    : [];

                if (shopNotes.length === 0) {
                    return <span className="text-xs text-muted-foreground italic">No notes</span>;
                }

                const latest = shopNotes[0];
                return (
                    <div className="text-xs max-w-xs" title={latest.note}>
                        <div className="font-medium truncate">{latest.note}</div>
                        <div className="text-muted-foreground text-xs">by {latest.created_by_name || 'Unknown'}</div>
                    </div>
                );
            },
            enableSorting: false,
            size: 200,
            meta: { format: shopPlanningFormat('shop_fab_notes') },
        },
    ]), [canManageShopPlans, canAddNote, handleViewCalendar, handleCreatePlan, handleAutoSchedule, handleAddNote, refetch]);

    // FAB columns start locked on the left so they stay in view when scrolling right;
    // the column menu locks/unlocks any column.
    const pinning = useColumnPinning('shop-planning', ['actions', 'fab_id', 'job_no']);
    const table = useReactTable({
        columns,
        data: filteredRows,
        pageCount: Math.ceil(totalRecords / pagination.pageSize),
        getRowId: row => `${row.fab_id}_${row.plan_id}`,
        state: { pagination, sorting, rowSelection, columnPinning: pinning.columnPinning },
        onColumnPinningChange: pinning.onColumnPinningChange,
        columnResizeMode: 'onEnd',
        enableColumnResizing: true,
        onPaginationChange: setPagination,
        onSortingChange: (updater) => {
            setSorting(updater);
            // A new order over the whole list starts again from its first page.
            setPagination((previous) => ({ ...previous, pageIndex: 0 }));
        },
        manualSorting: true,
        enableRowSelection: true,
        onRowSelectionChange: setRowSelection,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        manualPagination: true,
    });

    return (
        <>
            <DataGrid
                table={table}
                recordCount={totalRecords}
                isLoading={isApiLoading}
                groupByDate={false}
                tableLayout={{
                    columnsPinnable: true,
                    columnsMovable: true,
                    columnsVisibility: true,
                    columnsResizable: true,
                    cellBorder: true,
                }}
            >
                <Card>
                    <CardHeader className="flex flex-wrap items-center justify-between gap-2 py-3 border-b">
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="relative flex items-center">
                                <Select value={searchType} onValueChange={(v) => setSearchType(v as 'fab_id' | 'job_number' | 'job_name' | 'account_name')}>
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
                                        onChange={e => setSearchQuery(e.target.value)}
                                        className="ps-9 w-[280px] h-[34px] rounded-s-none"
                                        disabled={isApiLoading}
                                    />
                                    {searchQuery && (
                                        <Button mode="icon" variant="ghost" className="absolute end-1.5 top-1/2 -translate-y-1/2 h-6 w-6" onClick={() => setSearchQuery('')}>
                                            <X />
                                        </Button>
                                    )}
                                </div>
                            </div>

                            <Select value={fabTypeFilter} onValueChange={setFabTypeFilter} disabled={isApiLoading}>
                                <SelectTrigger className="w-auto h-[34px]">
                                    <SelectValue placeholder="FAB type" />
                                </SelectTrigger>
                                <SelectContent className="max-h-[200px] overflow-y-auto">
                                    <SelectItem value="all">All Types</SelectItem>
                                    {fabTypes.map((type) => (
                                        <SelectItem key={type} value={type}>{type}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <CardToolbar>
                            {canExport && (
                                <DataGridExportMenu table={table} filename="shop-cut-planning" allPages={exportAll} totalRows={totalRecords} />
                            )}
                        </CardToolbar>
                    </CardHeader>

                    <CardTable>
                        <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-200px)] [&>[data-radix-scroll-area-viewport]]:pb-4">
                            <div className="relative">
                                {isApiLoading ? (
                                    <div className="flex items-center justify-center h-64">
                                        <p>Loading...</p>
                                    </div>
                                ) : (
                                    <table className="w-full border-collapse table-fixed">
                                        <thead className="sticky top-0 z-10 bg-background">
                                            {table.getHeaderGroups().map(headerGroup => (
                                                <tr key={headerGroup.id}>
                                                    {headerGroup.headers.map(header => (
                                                        <th
                                                            key={header.id}
                                                            className="px-2 py-2 text-left text-xs font-semibold text-secondary-foreground border-b border-border bg-muted break-words whitespace-normal relative"
                                                            {...getLockedCellProps(header.column, { width: header.getSize(), minWidth: header.getSize(), maxWidth: header.getSize() })}
                                                        >
                                                            {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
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
                                            {/* Overall totals row */}
                                            {filteredRows.length > 0 && (
                                                <tr className="bg-muted/30 font-medium border-b-2 border-border">
                                                    {/* Same left/center/right order as the header, so locked columns line up */}
                                                    {[
                                                        ...table.getLeftVisibleLeafColumns(),
                                                        ...table.getCenterVisibleLeafColumns(),
                                                        ...table.getRightVisibleLeafColumns(),
                                                    ].map(column => {
                                                        const colId = column.id;
                                                        const totals: Record<string, React.ReactNode> = {
                                                            actions: 'Total',
                                                            pieces: overallTotals.pieces,
                                                            total_sq_ft: overallTotals.total_sq_ft.toFixed(2),
                                                            wl_ln_ft: overallTotals.wl_ln_ft.toFixed(2),
                                                            sl_ln_ft: overallTotals.sl_ln_ft.toFixed(2),
                                                            saw_miter_lnft: overallTotals.saw_miter_lnft.toFixed(2),
                                                            edging_ln_ft: overallTotals.edging_ln_ft.toFixed(2),
                                                            cnc_ln_ft: overallTotals.cnc_ln_ft.toFixed(2),
                                                            milter_ln_ft: overallTotals.milter_ln_ft.toFixed(2),
                                                            wj_miter_lnft: overallTotals.wj_miter_lnft.toFixed(2),
                                                            total_cut_ln_ft: overallTotals.total_cut_ln_ft.toFixed(2),
                                                        };
                                                        const hasTotal = colId in totals;
                                                        return (
                                                            <td
                                                                key={colId}
                                                                className={hasTotal
                                                                    ? "px-2 py-2 text-sm font-semibold border-r border-border"
                                                                    : "px-2 py-2 text-sm border-r border-border"}
                                                                {...getLockedCellProps(column)}
                                                            >
                                                                {totals[colId]}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            )}

                                            {/* Data rows */}
                                            {table.getRowModel().rows.map(row => (
                                                <tr key={row.id} className="border-b border-border" data-fab-type={row.original.fab_type.toLowerCase()}>
                                                    {row.getVisibleCells().map(cell => (
                                                        <td
                                                            key={cell.id}
                                                            className="px-2 py-1 text-xs text-secondary-foreground break-words whitespace-normal"
                                                            {...getLockedCellProps(cell.column, { width: cell.column.getSize() })}
                                                        >
                                                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))}

                                            {filteredRows.length === 0 && (
                                                <tr>
                                                    <td colSpan={table.getVisibleFlatColumns().length} className="px-4 py-8 text-center text-sm text-muted-foreground">
                                                        No cut plans found.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                            <ScrollBar orientation="horizontal" className="h-3 bg-scrollbar-track" />
                        </ScrollArea>
                    </CardTable>
                    <CardFooter>
                        <DataGridPagination />
                    </CardFooter>
                </Card>
            </DataGrid>

            {/* Add Note Modal */}
            <NotesModal
                isOpen={isNoteModalOpen}
                onClose={handleCloseNotesModal}
                fabId={selectedFabId || ''}
                onSubmit={handleNoteSubmit}
            />
        </>
    );
};

export { ShopTable };