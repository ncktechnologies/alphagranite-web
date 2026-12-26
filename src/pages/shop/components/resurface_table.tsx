import { useSessionState } from '@/hooks/use-session-state';
import React, { Fragment, useMemo, useState } from 'react';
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
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Search, CalendarDays, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataGridExportMenu } from '@/components/ui/data-grid-export';
import { pickedDays, safeFormatDate } from '@/lib/display-date';
import { fabListSort } from '@/lib/fab-list-sort';
import { FAB_LIST_TABLES, fabListExport } from '@/lib/fab-list-tables';
import { resurfacingRows, type ResurfacingRow } from '@/lib/resurfacing-rows';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { fabWidgetRequestParams, useCreateFabNoteMutation, useGetFabsInResurfacingQuery, useGetFabTypesQuery } from '@/store/api/job';
import ActionsCell from './action';
import { useNavigate } from 'react-router';
import { Link } from 'react-router';
import CreatePlanSheet from './createEvent';
import { useTableState } from '@/hooks/use-table-state';
import { NotesModal } from '@/components/common/NotesModal';
import { toast } from 'sonner';
import { getLockedCellProps } from '@/components/ui/data-grid-table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { latestStageNote, stageNoteAuthor, stageNoteExportText } from '@/lib/resurfacing-notes';

interface ShopTableProps {
    path?: string;
    isSuperAdmin?: boolean;
    isLoading?: boolean;
    canManageShopPlans?: boolean;
    canAddNote?: boolean;
    canExport?: boolean;
}

// A notes column: the newest note written on `stage`, cut to one line, with
// the whole note in a tooltip. The CSV export gets the whole note.
const notesColumn = (id: string, title: string, stage: string): ColumnDef<ResurfacingRow> => ({
    id,
    accessorFn: r => latestStageNote(r.fab_notes, stage)?.note ?? '',
    header: ({ column }) => <DataGridColumnHeader title={title} column={column} />,
    cell: ({ row }) => {
        const latest = latestStageNote(row.original.fab_notes, stage);
        if (!latest) {
            return <span className="text-xs text-muted-foreground italic">No notes</span>;
        }
        return (
            <Tooltip>
                <TooltipTrigger asChild>
                    <div className="text-xs max-w-xs cursor-default" tabIndex={0}>
                        <div className="font-medium truncate">{latest.note}</div>
                        <div className="text-muted-foreground text-xs truncate">by {stageNoteAuthor(latest)}</div>
                    </div>
                </TooltipTrigger>
                <TooltipContent className="max-w-sm whitespace-pre-wrap break-words">
                    {latest.note}
                </TooltipContent>
            </Tooltip>
        );
    },
    enableSorting: false,
    size: 220,
    meta: {
        format: (_value, row) => stageNoteExportText(row.fab_notes, stage),
    },
});

const ShopTable: React.FC<ShopTableProps> = ({ isLoading: externalLoading,
    canManageShopPlans = false,
    canAddNote = false,
    canExport = false,
}) => {
    // Use persistent table state with localStorage
    const tableState = useTableState({
        tableId: 'shop-resurfacing-table',
        defaultPagination: { pageIndex: 0, pageSize: 25 },
        defaultDateFilter: 'all',
        persistState: true,
    });

    const [sorting, setSorting] = useState<SortingState>([]);
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
    const [searchTypes, setSearchTypes] = useSessionState<'fab_id' | 'job_number' | 'job_name' | 'account_name'>('search-type:shop-resurface', 'fab_id');
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [salesPersonFilter, setSalesPersonFilter] = useState<string>('all');
    const [planSheetOpen, setPlanSheetOpen] = useState(false);
    const [selectedFabForSheet, setSelectedFabForSheet] = useState<string>('');
    const [selectedDateForSheet, setSelectedDateForSheet] = useState<Date | null>(null);
    const [selectedEventForSheet, setSelectedEventForSheet] = useState<any | null>(null);
    const navigate = useNavigate();

    // State for Add Note modal
    const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
    const [selectedFabId, setSelectedFabId] = useState<string | null>(null);
    const [createFabNote] = useCreateFabNoteMutation();


    // Extract state from tableState hook
    const {
        pagination,
        setPagination,
        searchQuery,
        setSearchQuery,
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
        setSelectedFabForSheet(fabId);
        setSelectedDateForSheet(null);
        setSelectedEventForSheet(null);
        setPlanSheetOpen(true);
    };
    const handleAddNote = (fabId: string) => {
        setSelectedFabId(fabId);
        setIsNoteModalOpen(true);
    };
    const handleNoteSubmit = async (note: string, fabId: string) => {
        try {
            await createFabNote({ fab_id: parseInt(fabId), note, stage: 'resurfacing' }).unwrap();
            await refetch();
            toast.success('Note added successfully');
            setIsNoteModalOpen(false);
            setSelectedFabId(null);
        } catch (error) {
            console.error('Error adding note:', error);
            // toast.error('Failed to add note');
            throw error;
        }
    };

    const handleCloseNotesModal = () => {
        setIsNoteModalOpen(false);
        setSelectedFabId(null);
    };

    const days = useMemo(() => pickedDays(dateRange), [dateRange]);
    const queryParams = useMemo(() => ({
        skip: pagination.pageIndex * pagination.pageSize,
        limit: pagination.pageSize,
        ...(searchQuery && { search: searchQuery, type: searchTypes }),
        ...(fabTypeFilter !== 'all' && { fab_type: fabTypeFilter }),
        ...(days.start && { plan_date_start: days.start, plan_date_end: days.end }),
        // A sorted column is ordered by the server over the whole list; otherwise earliest office cut date first.
        ...fabListSort(sorting, FAB_LIST_TABLES.shopResurfacing.sortKeys),
    }), [searchQuery, searchTypes, fabTypeFilter, days, pagination, sorting]);
    // "Export CSV > All pages": the same search, filters and sort as the list on screen.
    const exportAll = useMemo(
        () => fabListExport(FAB_LIST_TABLES.shopResurfacing, fabWidgetRequestParams(queryParams)),
        [queryParams],
    );

    const { data: fabsData, isLoading: isApiLoading, refetch } = useGetFabsInResurfacingQuery(queryParams);
    const { data: fabTypesData } = useGetFabTypesQuery();

    const fabTypes = useMemo(() => {
        if (!fabTypesData) {
            return [];
        }

        // Handle both possible response formats
        let rawData: any[] = [];
        if (Array.isArray(fabTypesData)) {
            rawData = fabTypesData;
        } else if (typeof fabTypesData === 'object' && 'data' in fabTypesData) {
            rawData = (fabTypesData as any).data || [];
        }

        // Extract names from FabType objects
        const extractName = (item: { name: string } | string) => {
            if (typeof item === 'string') {
                return item;
            }
            if (typeof item === 'object' && item !== null) {
                return item.name || String(item);
            }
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

    const rows = useMemo(() => resurfacingRows(fabs, days), [fabs, days]);

    const overallTotals = useMemo(() => {
        const seen = new Set<string>();
        let pieces = 0, sqft = 0;
        rows.forEach(r => {
            if (!seen.has(r.fab_id)) {
                seen.add(r.fab_id);
                pieces += r.pieces;
                sqft += r.total_sq_ft;
            }
        });
        return { pieces, sqft };
    }, [rows]);

    const handleFabIdClick = (fabId: string) => navigate("/sales/" + fabId);

    // Helper to generate structured fab info (same as JobTable)
    const generateFabInfo = (row: ResurfacingRow) => {
        const jobInfo = [];
        const materialInfo = [];
        const stoneInfo = [];

        if (row.acct_name) jobInfo.push(row.acct_name);
        if (row.job_name) jobInfo.push(row.job_name);
        if (row.input_area) materialInfo.push(`${row.input_area}`);
        if (row.stone_type_name) stoneInfo.push(row.stone_type_name);
        if (row.stone_color_name) stoneInfo.push(row.stone_color_name);
        if (row.stone_thickness) stoneInfo.push(row.stone_thickness);
        if (row.edge_name) materialInfo.push(row.edge_name);

        return { jobInfo, materialInfo, stoneInfo };
    };

    // ─── Columns with meta.format ──────────────────────────────────────────────
    const columns = useMemo<ColumnDef<ResurfacingRow>[]>(() => [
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
            size: 50,
            meta: { format: () => '' }, // skip export
        },
        {
            id: 'shop_est_completion_date',
            accessorFn: r => r.shop_est_completion_date,
            header: ({ column }) => <DataGridColumnHeader title="SHOP EST COMPLETION DATE" column={column} />,
            cell: ({ row }) => (
                <span className="text-sm text-text">
                    {row.original.shop_est_completion_date ? safeFormatDate(row.original.shop_est_completion_date, 'MM/dd/yyyy') : '-'}
                </span>
            ),
            enableSorting: true,
            size: 150,
            meta: {
                format: (value, row) => row.shop_est_completion_date ? safeFormatDate(row.shop_est_completion_date, 'MM/dd/yyyy') : '-',
            },
        },
        {
            id: 'shop_cut_date_scheduled',
            accessorFn: r => r.scheduled_start_date,
            header: ({ column }) => <DataGridColumnHeader title="SHOP CUT DATE SCHEDULED" column={column} />,
            cell: ({ row }) => (
                <span className="text-sm text-text">
                    {row.original.scheduled_start_date ? safeFormatDate(row.original.scheduled_start_date, 'MM/dd/yyyy') : '-'}
                </span>
            ),
            enableSorting: true,
            size: 150,
            meta: {
                format: (value, row) => row.scheduled_start_date ? safeFormatDate(row.scheduled_start_date, 'MM/dd/yyyy') : '-',
            },
        },
        {
            id: 'shop_office_date_scheduled',
            accessorFn: r => r.shop_office_date_scheduled,
            header: ({ column }) => <DataGridColumnHeader title="OFFICE CUT DATE SCHEDULED" column={column} />,
            cell: ({ row }) => (
                <span className="text-sm text-text">{row.original.shop_office_date_scheduled || '-'}</span>
            ),
            enableSorting: true,
            size: 150,
            meta: {
                format: (value, row) => row.shop_office_date_scheduled || '-',
            },
        },
        {
            id: 'fab_type',
            accessorFn: r => r.fab_type,
            header: ({ column }) => <DataGridColumnHeader title="FAB TYPE" column={column} />,
            cell: ({ row }) => <span className="text-sm text-text whitespace-nowrap">{row.original.fab_type}</span>,
            enableSorting: true,
            size: 130,
            meta: {
                format: (value, row) => row.fab_type || '',
            },
        },
        {
            id: 'fab_id',
            accessorFn: r => r.fab_id,
            header: ({ column }) => <DataGridColumnHeader title="FAB ID" column={column} />,
            cell: ({ row }) => (
                <button onClick={() => handleFabIdClick(row.original.fab_id)} className="text-sm hover:underline cursor-pointer">
                    {row.original.fab_id}
                </button>
            ),
            enableSorting: true,
            size: 100,
            meta: {
                format: (value, row) => row.fab_id,
            },
        },
        {
            id: 'job_no',
            accessorFn: r => r.job_no,
            header: ({ column }) => <DataGridColumnHeader title="JOB NO" column={column} />,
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
            size: 100,
            meta: {
                format: (value, row) => row.job_no,
            },
        },
        {
            id: 'fab_info',
            accessorFn: r => `${r.acct_name} ${r.job_name} ${r.stone_type_name}`,
            header: ({ column }) => <DataGridColumnHeader title="FAB INFO" column={column} />,
            cell: ({ row }) => {
                const { jobInfo, materialInfo, stoneInfo } = generateFabInfo(row.original);
                return (
                    <div className="flex gap-4 text-xs max-w-[400px]">
                        {jobInfo.length > 0 && (
                            <div className="flex-1 min-w-0">
                                <div className="truncate text-secondary-foreground" title={jobInfo.join(' - ')}>
                                    {jobInfo.join(' - ')}
                                </div>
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
            size: 400,
            meta: {
                format: (value, row) => {
                    const parts = [
                        row.acct_name,
                        row.job_name,
                        row.input_area,
                        row.stone_type_name,
                        row.stone_color_name,
                        row.stone_thickness,
                        row.edge_name,
                    ].filter(Boolean);
                    return parts.join(' - ');
                },
            },
        },
        {
            id: 'pieces',
            accessorFn: r => r.pieces,
            header: ({ column }) => <DataGridColumnHeader title="NO. OF PIECES" column={column} />,
            cell: ({ row }) => <span className="text-sm text-text">{row.original.pieces}</span>,
            enableSorting: true,
            meta: {
                format: (value, row) => String(row.pieces),
            },
        },
        {
            id: 'total_sq_ft',
            accessorFn: r => r.total_sq_ft,
            header: ({ column }) => <DataGridColumnHeader title="TOTAL SQ FT" column={column} />,
            cell: ({ row }) => <span className="text-sm text-text">{row.original.total_sq_ft.toFixed(2)}</span>,
            enableSorting: true,
            meta: {
                format: (value, row) => row.total_sq_ft.toFixed(2),
            },
        },
        // Notes entered on Resurfacing Status (saved under the "resurfacing" stage)
        notesColumn('resurfacing_notes', 'NOTES', 'resurfacing'),
        notesColumn('shop_fab_notes', 'SHOP NOTES', 'shop'),
    ], [canManageShopPlans, canAddNote, handleViewCalendar, handleCreatePlan, handleAutoSchedule, handleAddNote]);

    const table = useReactTable({
        columns,
        data: rows,
        pageCount: Math.ceil(totalRecords / pagination.pageSize),
        getRowId: row => `${row.fab_id}_${row.plan_id}`,
        state: { pagination, sorting, rowSelection },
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
                isLoading={isApiLoading || externalLoading}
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
                            <Select value={searchTypes} onValueChange={(value: 'fab_id' | 'job_number' | 'job_name' | 'account_name') => setSearchTypes(value)}>
                                <SelectTrigger className="w-[140px] h-[34px]">
                                    <SelectValue placeholder="Search by" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="fab_id">FAB ID</SelectItem>
                                    <SelectItem value="job_number">Job Number</SelectItem>
                                    <SelectItem value="job_name">Job Name</SelectItem>
                                    <SelectItem value="account_name">Account Name</SelectItem>
                                </SelectContent>
                            </Select>
                            <div className="relative">
                                <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    placeholder={`Search by ${searchTypes.replace('_', ' ')}`}
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="ps-9 w-[280px] h-[34px]"
                                    disabled={isApiLoading || externalLoading}
                                />
                                {searchQuery && (
                                    <Button mode="icon" variant="ghost" className="absolute end-1.5 top-1/2 -translate-y-1/2 h-6 w-6" onClick={() => setSearchQuery('')}>
                                        <X />
                                    </Button>
                                )}
                            </div>

                            <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className={cn('w-[200px] h-[34px] justify-start text-left font-normal', !dateRange && 'text-muted-foreground')}
                                        disabled={isApiLoading || externalLoading}
                                    >
                                        <CalendarDays className="mr-2 h-4 w-4" />
                                        {dateRange?.from ? (
                                            dateRange.to
                                                ? <>{format(dateRange.from, 'MMM dd')} - {format(dateRange.to, 'MMM dd, yyyy')}</>
                                                : format(dateRange.from, 'MMM dd, yyyy')
                                        ) : <span>Pick dates</span>}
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
                                        <Button variant="outline" size="sm" onClick={() => { setTempDateRange(undefined); setDateRange(undefined); }}>Reset</Button>
                                        <Button size="sm" onClick={() => { setDateRange(tempDateRange); setIsDatePickerOpen(false); }}>Apply</Button>
                                    </div>
                                </PopoverContent>
                            </Popover>

                            <Select value={fabTypeFilter} onValueChange={setFabTypeFilter} disabled={isApiLoading || externalLoading}>
                                <SelectTrigger className="w-auto h-[34px]">
                                    <SelectValue placeholder="FAB type" />
                                </SelectTrigger>
                                <SelectContent className="max-h-[200px] overflow-y-auto">
                                    <SelectItem value="all">All Types</SelectItem>
                                    {fabTypes.map((type) => (
                                        <SelectItem key={type} value={type}>
                                            {type}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <CardToolbar>
                            {canExport && (
                                <DataGridExportMenu
                                    table={table}
                                    filename="shop-resurfacing"
                                    allPages={exportAll}
                                    totalRows={totalRecords}
                                    rowNoun="FAB"
                                />
                            )}
                        </CardToolbar>
                    </CardHeader>

                    <CardTable>
                        <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-80px)] [&>[data-radix-scroll-area-viewport]]:pb-4 ">

                            <div className="relative">
                                {(isApiLoading || externalLoading) ? (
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
                                                            {...getLockedCellProps(header.column, {
                                                                width: header.getSize(),
                                                                minWidth: header.getSize(),
                                                                maxWidth: header.getSize()
                                                            })}
                                                            className="px-4 py-2 text-left text-xs font-semibold text-secondary-foreground border-b border-border bg-muted break-words whitespace-normal relative"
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
                                            {rows.length > 0 && (
                                                <tr className="bg-muted/30 font-medium border-b-2 border-border">
                                                    {/* Same left/center/right order as the header, so locked columns line up */}
                                                    {[
                                                        ...table.getLeftVisibleLeafColumns(),
                                                        ...table.getCenterVisibleLeafColumns(),
                                                        ...table.getRightVisibleLeafColumns(),
                                                    ].map(column => {
                                                        const colId = column.id;
                                                        const totals: Record<string, React.ReactNode> = {
                                                            pieces: overallTotals.pieces,
                                                            total_sq_ft: overallTotals.sqft.toFixed(2),
                                                        };
                                                        return (
                                                            <td
                                                                key={colId}
                                                                className={colId in totals
                                                                    ? "px-4 py-2 text-sm font-semibold border-r border-border"
                                                                    : "px-4 py-2 text-sm border-r border-border"}
                                                                {...getLockedCellProps(column)}
                                                            >
                                                                {totals[colId]}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            )}

                                            {table.getRowModel().rows.map(row => (
                                                <tr key={row.id} className="border-b border-border" data-fab-type={row.original.fab_type.toLowerCase()}>
                                                    {row.getVisibleCells().map(cell => {
                                                        const isLongText = cell.column.id === 'fab_info' || cell.column.id === 'notes';
                                                        return (
                                                            <td
                                                                key={cell.id}
                                                                {...getLockedCellProps(cell.column)}
                                                                className={`px-4 py-2 text-sm border-r border-border last:border-r-0 ${isLongText ? 'whitespace-normal break-words min-w-[200px]' : 'break-words'}`}
                                                            >
                                                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}

                                            {rows.length === 0 && (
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

            <CreatePlanSheet
                open={planSheetOpen}
                onOpenChange={setPlanSheetOpen}
                selectedDate={selectedDateForSheet}
                selectedTimeSlot={null}
                selectedEvent={selectedEventForSheet}
                prefillFabId={selectedFabForSheet}
                onEventCreated={() => { refetch(); }}
            />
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