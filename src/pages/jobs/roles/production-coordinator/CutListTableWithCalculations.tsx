'use client'
import { useSessionState } from '@/hooks/use-session-state';
import { useColumnPinning } from '@/hooks/use-column-pinning';
import { useMemo, useState } from 'react';
import {
    ColumnDef,
    getCoreRowModel,
    getSortedRowModel,
    OnChangeFn,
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
import { Search, X, CalendarDays } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { exportTableToCSV } from '@/lib/exportToCsv';
import { DataGridExportMenu } from '@/components/ui/data-grid-export';
import type { AllPagesExport } from '@/lib/download-export';
import { isServerSortable, type SortKeys } from '@/lib/table-export';
import { Link, useNavigate } from 'react-router';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { format } from 'date-fns';
import { JOB_STAGES } from '@/hooks/use-job-stage';
import { Fab } from "@/store/api/job";
import { Switch } from '@/components/ui/switch';
import { useToggleFabOnHoldMutation } from '@/store/api/job';
import { useHoldReasonPrompt } from '@/hooks/use-hold-reason-prompt';
import { NotesModal } from "@/components/common/NotesModal";
import ActionsCell from './components/action';
import { type DateFilterOption, orderDateFilterOptions } from '@/lib/date-filter-options';

// Date filter choices; shown with the selected one first, then All Date (orderDateFilterOptions).
const DATE_FILTER_OPTIONS: DateFilterOption[] = [
    { value: 'all', label: 'All Time' },
    { value: 'today', label: 'Today' },
    { value: 'this_week', label: 'This Week' },
    { value: 'last_week', label: 'Last Week' },
    { value: 'this_month', label: 'This Month' },
    { value: 'last_month', label: 'Last Month' },
    { value: 'next_week', label: 'Next Week' },
    { value: 'next_month', label: 'Next Month' },
    { value: 'custom', label: 'Custom' },
];

// ── Helper functions for formatting ──────────────────────────────────────
const formatDateForExport = (value: any): string => {
    if (!value) return 'Not Completed';
    try {
        const date = new Date(value);
        if (!isNaN(date.getTime())) return format(date, 'MMM dd, yyyy');
    } catch { }
    return String(value);
};

const formatCurrency = (value: any): string => {
    if (value == null || value === '') return '$0.00';
    const num = Number(value);
    if (isNaN(num)) return '$0.00';
    return `$${num.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
};

const formatNumber = (value: any, decimals = 2): string => {
    if (value == null || value === '') return '0.00';
    const num = Number(value);
    if (isNaN(num)) return '0.00';
    return num.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

const formatBoolean = (value: any): string => {
    if (value === true || value === 'Yes' || value === 'yes') return 'Yes';
    return 'No';
};

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CalculatedCutListData {
    id: number;
    fab_type: string;
    fab_id: string;
    fab_id_0?: string;
    job_name: string;
    job_no: string;
    job_id?: number;
    no_of_pcs: number;
    total_sq_ft: number;
    wl_ln_ft: number;
    sl_ln_ft: number;
    edging_ln_ft: number;
    cnc_ln_ft: number;
    milter_ln_ft: number;
    saw_cut_lnft?: number;
    // ✨ New fields
    wj_miter_lnft?: number;
    saw_miter_lnft?: number;
    cost_of_stone: number | null;
    revenue: number;
    fp_completed: string;
    gp: number | null;
    install_date: string;
    sales_person?: string;
    shop_date_schedule: string;
    status_id?: number;
    on_hold?: boolean;
    fab_notes?: Array<{ id: number; note: string; created_by_name?: string; created_at?: string; stage?: string }>;
    notes?: Array<{ id: number; note: string; created_by_name?: string; created_at?: string; stage?: string }>;
    acct_name?: string;
    input_area?: string;
    stone_type_name?: string;
    stone_color_name?: string;
    stone_thickness_value?: string;
    edge_name?: string;
    final_programming_completed_date?: string;
    shop_ready?: string;
}

// ── Data transform ────────────────────────────────────────────────────────────

export const calculateCutListData = (fab: Fab): CalculatedCutListData => {
    const fabWithExtraFields = fab as any;



    return {
        id: fab.id,
        fab_type: fab.fab_type || '',
        fab_id: String(fab.id),
        fab_id_0: '',
        job_name: fab.job_details?.name || '',
        job_no: fab.job_details?.job_number || '',
        job_id: fab.job_id,
        no_of_pcs: fabWithExtraFields.no_of_pieces || 0,
        total_sq_ft: fab.total_sqft || 0,
        wl_ln_ft: fabWithExtraFields.wj_linft || 0,
        sl_ln_ft: fabWithExtraFields.sl_linft || 0,
        edging_ln_ft: fabWithExtraFields.edging_linft || 0,
        cnc_ln_ft: fabWithExtraFields.cnc_linft || 0,
        milter_ln_ft: fabWithExtraFields.miter_linft || 0,
        saw_cut_lnft: fabWithExtraFields.saw_cut_lnft || 0,
        // ✨ Map new fields
        wj_miter_lnft: fabWithExtraFields.wj_miter_lnft || 0,
        saw_miter_lnft: fabWithExtraFields.saw_miter_lnft || 0,
        cost_of_stone: fabWithExtraFields.cost_of_stone || null,
        revenue: fabWithExtraFields.revenue || 0,
        fp_completed: fabWithExtraFields.final_programming_complete ? 'Yes' : 'No',
        gp: fabWithExtraFields.gp || null,
        install_date: fabWithExtraFields.installation_date || '',
        shop_date_schedule: fabWithExtraFields.shop_date_schedule || '',
        sales_person: fabWithExtraFields.sales_person_name || '',
        status_id: fab.status_id !== undefined ? fab.status_id : 1,
        on_hold: fab.status_id === 0,
        fab_notes: fab.fab_notes || [],
        acct_name: fab.account_name || fab.job_details?.account_id?.toString() || '',
        input_area: fab.input_area,
        stone_type_name: fab.stone_type_name,
        stone_color_name: fab.stone_color_name,
        stone_thickness_value: fab.stone_thickness_value,
        edge_name: fab.edge_name,
        final_programming_completed_date: fabWithExtraFields.final_programming_completed_date || '',
        shop_ready: fabWithExtraFields.cutlist_complete ? 'Yes' : '-',
    };
};

// ── Props ─────────────────────────────────────────────────────────────────────

interface CutListTableWithCalculationsProps {
    fabs: Fab[];
    totalCount?: number;
    fabTypes?: string[];
    salesPersons?: string[];
    path: string;
    isSuperAdmin?: boolean;
    isLoading?: boolean;
    onRowClick?: (fabId: string) => void;
    pagination?: { pageIndex: number; pageSize: number };
    setPagination?: (pagination: { pageIndex: number; pageSize: number }) => void;
    searchQuery?: string;
    setSearchQuery?: (query: string) => void;
    searchType?: 'fab_id' | 'job_number' | 'job_name' | 'account_name';
    setSearchType?: (type: 'fab_id' | 'job_number' | 'job_name' | 'account_name') => void;
    dateFilter?: string;
    setDateFilter?: (filter: string) => void;
    fabTypeFilter?: string;
    setFabTypeFilter?: (filter: string) => void;
    salesPersonFilter?: string;
    setSalesPersonFilter?: (filter: string) => void;
    dateRange?: DateRange | undefined;
    setDateRange?: (range: DateRange | undefined) => void;
    onAddNote?: (fabId: string, note: string) => void;
    onToggleSuccess?: () => void;
    canAddNote?: boolean;
    canToggleOnHold?: boolean;
    canExport?: boolean;
    /** The page's sort, when the server sorts the whole list (with onSortingChange and serverSortKeys). */
    sorting?: SortingState;
    onSortingChange?: OnChangeFn<SortingState>;
    /** Column id -> the name the list endpoint sorts it by; other columns have their sort control off. */
    serverSortKeys?: SortKeys;
    /** Where "Export CSV > All pages" gets every row matching the filters. */
    exportAll?: AllPagesExport;
}

// ── Component ─────────────────────────────────────────────────────────────────

export const CutListTableWithCalculations = ({
    fabs,
    totalCount = 0,
    fabTypes = [],
    salesPersons = [],
    path,
    isSuperAdmin = false,
    isLoading,
    onRowClick,
    pagination,
    setPagination,
    searchQuery,
    setSearchQuery,
    searchType,
    setSearchType,
    dateFilter,
    setDateFilter,
    fabTypeFilter,
    setFabTypeFilter,
    salesPersonFilter,
    setSalesPersonFilter,
    dateRange,
    setDateRange,
    onAddNote,
    onToggleSuccess,
    canAddNote = false,
    canToggleOnHold = false,
    canExport = false,
    sorting: sortingProp,
    onSortingChange,
    serverSortKeys,
    exportAll,
}: CutListTableWithCalculationsProps) => {
    const [toggleFabOnHold] = useToggleFabOnHoldMutation();
    const { askHoldReason, holdReasonDialog } = useHoldReasonPrompt();

    // ── Local fallback state ──────────────────────────────────────────────────
    const [localPagination, setLocalPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 25 });
    const [localSearchQuery, setLocalSearchQuery] = useSessionState('search:cut-list-calc', '');
    const [localSearchType, setLocalSearchType] = useSessionState<'fab_id' | 'job_number' | 'job_name'>('search-type:cut-list-calc', 'fab_id');
    const [localDateFilter, setLocalDateFilter] = useState<string>('all');
    const [localFabTypeFilter, setLocalFabTypeFilter] = useState<string>('all');
    const [localSalesPersonFilter, setLocalSalesPersonFilter] = useState<string>('all');
    const [localDateRange, setLocalDateRange] = useState<DateRange | undefined>(undefined);
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);
    const [selectedFabId, setSelectedFabId] = useState<string>('');
    const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});
    const [optimisticUpdates, setOptimisticUpdates] = useState<Record<string, any>>({});
    const [localSorting, setLocalSorting] = useState<SortingState>([]);
    const sorting = sortingProp ?? localSorting;
    const setSorting = onSortingChange ?? setLocalSorting;

    // ── Effective values — prop wins over local fallback ──────────────────────
    const effectivePagination = pagination || localPagination;
    const setEffectivePagination = setPagination || setLocalPagination;
    const effectiveSearchQuery = searchQuery !== undefined ? searchQuery : localSearchQuery;
    const setEffectiveSearchQuery = setSearchQuery || setLocalSearchQuery;
    const effectiveSearchType = searchType !== undefined ? searchType : localSearchType;
    const setEffectiveSearchType = setSearchType || setLocalSearchType;
    const effectiveDateFilter = dateFilter !== undefined ? dateFilter : localDateFilter;
    const setEffectiveDateFilter = setDateFilter || setLocalDateFilter;
    const effectiveFabTypeFilter = fabTypeFilter !== undefined ? fabTypeFilter : localFabTypeFilter;
    const setEffectiveFabTypeFilter = setFabTypeFilter || setLocalFabTypeFilter;
    const effectiveSalesPersonFilter = salesPersonFilter !== undefined ? salesPersonFilter : localSalesPersonFilter;
    const setEffectiveSalesPersonFilter = setSalesPersonFilter || setLocalSalesPersonFilter;
    const effectiveDateRange = dateRange !== undefined ? dateRange : localDateRange;
    const setEffectiveDateRange = setDateRange || setLocalDateRange;

    const navigate = useNavigate();

    // ── Derived data ──────────────────────────────────────────────────────────
    const calculatedCutLists = useMemo(() => fabs.map(calculateCutListData), [fabs]);
    const uniqueFabTypes = useMemo(() => [...fabTypes].sort(), [fabTypes]);
    const uniqueSalesPersons = useMemo(() => {
        if (salesPersons && salesPersons.length > 0) {
            return salesPersons.map((sp: any) => {
                if (typeof sp === 'string') return sp;
                if (typeof sp === 'object' && sp !== null) return sp.name || String(sp);
                return String(sp);
            }).filter(Boolean).sort();
        }
        return [];
    }, [salesPersons]);
    // ── Filtered data - NO client-side filtering, backend handles everything ──
    const filteredData = useMemo(() => {
        if (!calculatedCutLists || !Array.isArray(calculatedCutLists)) return [];
        return calculatedCutLists;
    }, [calculatedCutLists]);

    // ── Handlers ──────────────────────────────────────────────────────────────
    const handleStageFilterChange = (stageValue: string) => {
        if (stageValue === 'all') return;
        const selectedStage = Object.values(JOB_STAGES).find(s => s.stage === stageValue);
        if (selectedStage) navigate(selectedStage.route);
    };

    const handleView = (id: string) => navigate(`/job/cut-list/${id}`);

    const handleAddNote = (id: string) => {
        setSelectedFabId(id);
        setIsNotesModalOpen(true);
    };

    const handleNoteSubmit = async (note: string, fabId: string) => {
        if (onAddNote) onAddNote(fabId, note);
        setIsNotesModalOpen(false);
        setSelectedFabId('');
    };

    const handleCloseNotesModal = () => {
        setIsNotesModalOpen(false);
        setSelectedFabId('');
    };

    // ── Fab info helper ───────────────────────────────────────────────────────
    const generateFabInfo = (list: CalculatedCutListData) => {
        const jobInfo: string[] = [];
        const materialInfo: string[] = [];
        const stoneInfo: string[] = [];
        if (list.acct_name) jobInfo.push(list.acct_name);
        if (list.job_name) jobInfo.push(list.job_name);
        if (list.input_area) materialInfo.push(`${list.input_area}`);
        if (list.stone_type_name) stoneInfo.push(list.stone_type_name);
        if (list.stone_color_name) stoneInfo.push(list.stone_color_name);
        if (list.stone_thickness_value) stoneInfo.push(list.stone_thickness_value);
        if (list.edge_name) materialInfo.push(list.edge_name);
        return { jobInfo, materialInfo, stoneInfo };
    };

    // ── Columns with meta.format ───────────────────────────────────────────────
    const baseColumns = useMemo<ColumnDef<CalculatedCutListData>[]>(() => {
        const cols: ColumnDef<CalculatedCutListData>[] = [
            {
                id: 'actions',
                header: '',
                cell: ({ row }) => (
                    <div className="flex items-center gap-2">
                        <ActionsCell
                            row={row as any}
                            onView={() => handleView(row.original.fab_id)}
                            onAddNote={canAddNote ? handleAddNote : undefined}
                        />
                    </div>
                ),
                enableSorting: false,
                size: 56,
                meta: { format: () => '' }, // skip export
            },
            {
                id: 'fab_type', accessorKey: 'fab_type',
                header: ({ column }) => <DataGridColumnHeader title="FAB TYPE" column={column} />,
                cell: ({ row }) => <span className="text-sm uppercase">{row.original.fab_type}</span>,
                size: 120,
                meta: { format: (value: string) => value?.toUpperCase() || '' },
            },
            {
                id: 'fab_id', accessorKey: 'fab_id',
                header: ({ column }) => <DataGridColumnHeader title="FAB ID" column={column} />,
                cell: ({ row }) => <span className="text-sm">{row.original.fab_id}</span>,
                size: 80,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: 'job_name', accessorKey: 'job_name',
                header: ({ column }) => <DataGridColumnHeader title="JOB NAME" column={column} />,
                cell: ({ row }) => <span className="text-sm truncate block max-w-[180px]" title={row.original.job_name}>{row.original.job_name}</span>,
                size: 200,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: 'job_no', accessorKey: 'job_no',
                header: ({ column }) => <DataGridColumnHeader title="JOB NO" column={column} />,
                cell: ({ row }) => row.original.job_id ? (
                    <Link to={`/job/details/${row.original.job_id}`} className="text-sm text-blue-600 hover:underline">
                        {row.original.job_no}
                    </Link>
                ) : <span className="text-sm">{row.original.job_no}</span>,
                size: 90,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: 'fab_info',
                header: ({ column }) => <DataGridColumnHeader title="FAB INFO" column={column} />,
                cell: ({ row }) => {
                    const { jobInfo, materialInfo, stoneInfo } = generateFabInfo(row.original);
                    return (
                        <div className="flex gap-4 text-xs max-w-[400px]">
                            {jobInfo.length > 0 && (
                                <div className="flex-1 min-w-0">
                                    <div className="text-secondary-foreground" title={jobInfo.join(' - ')}>{jobInfo.join(' - ')}</div>
                                    {stoneInfo.length > 0 && (
                                        <div className="text-secondary-foreground" title={stoneInfo.join(' - ')}>{stoneInfo.join(' - ')}</div>
                                    )}
                                </div>
                            )}
                            {materialInfo.length > 0 && (
                                <div className="shrink-0 max-w-[45%] text-right">
                                    {materialInfo.map((info, idx) => (
                                        <div key={idx} className="text-secondary-foreground" title={info}>{info}</div>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                },
                size: 360,
                meta: {
                    format: (value: any, row: CalculatedCutListData) => {
                        const { jobInfo, materialInfo, stoneInfo } = generateFabInfo(row);
                        return [...jobInfo, ...stoneInfo, ...materialInfo].join(' - ');
                    },
                },
            },
            {
                id: 'fp_completed', accessorKey: 'fp_completed',
                header: ({ column }) => <DataGridColumnHeader title="FP COMPLETED DATE" column={column} />,
                cell: ({ row }) => (
                    <span className="text-sm">
                        {row.original.final_programming_completed_date
                            ? new Date(row.original.final_programming_completed_date).toLocaleDateString()
                            : 'Not Completed'}
                    </span>
                ),
                size: 130,
                meta: { format: (value: any, row: CalculatedCutListData) => formatDateForExport(row.final_programming_completed_date) },
            },
            {
                id: 'shop_ready', accessorKey: 'shop_ready',
                header: ({ column }) => <DataGridColumnHeader title="SHOP READY" column={column} />,
                cell: ({ row }) => <span className="text-sm">{row.original.shop_ready === 'Yes' ? 'Yes' : '-'}</span>,
                size: 120,
                meta: { format: (value: string) => value === 'Yes' ? 'Yes' : '-' },
            },
            {
                id: 'no_of_pcs', accessorKey: 'no_of_pcs',
                header: ({ column }) => <DataGridColumnHeader title="NO OF PCS" column={column} />,
                cell: ({ row }) => <span className="text-sm block">{row.original.no_of_pcs.toLocaleString()}</span>,
                size: 110,
                meta: { format: (value: number) => formatNumber(value, 0) },
            },
            {
                id: 'total_sq_ft', accessorKey: 'total_sq_ft',
                header: ({ column }) => <DataGridColumnHeader title="TOTAL SQ FT" column={column} />,
                cell: ({ row }) => <span className="text-sm block">{row.original.total_sq_ft.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>,
                size: 120,
                meta: { format: (value: number) => formatNumber(value, 2) },
            },
            {
                id: 'wl_ln_ft', accessorKey: 'wl_ln_ft',
                header: ({ column }) => <DataGridColumnHeader title="CUT WJ:LIN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm block">{row.original.wl_ln_ft.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>,
                size: 120,
                meta: { format: (value: number) => formatNumber(value, 2) },
            },
            {
                id: 'wj_miter_lnft', accessorKey: 'wj_miter_lnft',
                header: ({ column }) => <DataGridColumnHeader title="WJ MITER:LIN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm block">{row.original.wj_miter_lnft?.toFixed(2) ?? '0.00'}</span>,
                enableSorting: true,
                size: 125,
                meta: { format: (value: number) => formatNumber(value, 2) },
            },
            {
                id: 'edging_ln_ft', accessorKey: 'edging_ln_ft',
                header: ({ column }) => <DataGridColumnHeader title="EDGING: LIN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm block">{row.original.edging_ln_ft.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>,
                size: 120,
                meta: { format: (value: number) => formatNumber(value, 2) },
            },
            {
                id: 'cnc_ln_ft', accessorKey: 'cnc_ln_ft',
                header: ({ column }) => <DataGridColumnHeader title="CNC: LIN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm block">{row.original.cnc_ln_ft.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>,
                size: 110,
                meta: { format: (value: number) => formatNumber(value, 2) },
            },
            {
                id: 'milter_ln_ft', accessorKey: 'milter_ln_ft',
                header: ({ column }) => <DataGridColumnHeader title="MITER:LIN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm block">{row.original.milter_ln_ft.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>,
                size: 115,
                meta: { format: (value: number) => formatNumber(value, 2) },
            },
            {
                id: 'saw_cut_lnft', accessorKey: 'saw_cut_lnft',
                header: ({ column }) => <DataGridColumnHeader title="CUT SAW:LIN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm">{row.original.saw_cut_lnft?.toFixed(2) ?? '0.00'}</span>,
                enableSorting: true,
                size: 125,
                meta: { format: (value: number) => formatNumber(value, 2) },
            },
            {
                id: 'saw_miter_lnft', accessorKey: 'saw_miter_lnft',
                header: ({ column }) => <DataGridColumnHeader title="SAW MITER:LIN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm block">{row.original.saw_miter_lnft?.toFixed(2) ?? '0.00'}</span>,
                enableSorting: true,
                size: 130,
                meta: { format: (value: number) => formatNumber(value, 2) },
            },
            {
                id: 'cost_of_stone',
                accessorKey: 'cost_of_stone',
                header: ({ column }) => <DataGridColumnHeader title="COST OF STONE" column={column} />,
                cell: ({ row }) => {
                    const value = row.original.cost_of_stone;
                    return (
                        <span className="text-sm block">
                            {value == null ? '' : `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                        </span>
                    );
                },
                size: 120,
                meta: { format: (value: number) => formatCurrency(value) },
            },
            {
                id: 'revenue', accessorKey: 'revenue',
                header: ({ column }) => <DataGridColumnHeader title="REVENUE" column={column} />,
                cell: ({ row }) => <span className="text-sm block">${row.original.revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>,
                size: 110,
                meta: { format: (value: number) => formatCurrency(value) },
            },
            {
                id: 'gp', accessorKey: 'gp',
                header: ({ column }) => <DataGridColumnHeader title="GP" column={column} />,
                cell: ({ row }) => {
                    const value = row.original.gp;
                    return (
                        <span className="text-sm block">
                            {value == null ? '' : `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                        </span>
                    );
                },
                size: 80,
                meta: { format: (value: number | null) => (value !== null ? `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '') },
            },
            {
                id: 'sales_person', accessorKey: 'sales_person',
                header: ({ column }) => <DataGridColumnHeader title="SALES PERSON" column={column} />,
                cell: ({ row }) => <span className="text-sm">{row.original.sales_person || 'N/A'}</span>,
                size: 140,
                meta: { format: (value: string) => value || 'N/A' },
            },
            {
                id: 'fab_notes', accessorKey: 'fab_notes',
                header: ({ column }) => <DataGridColumnHeader title="Cut List Notes" column={column} />,
                cell: ({ row }) => {
                    const fabNotes = Array.isArray(row.original.fab_notes)
                        ? row.original.fab_notes
                        : Array.isArray(row.original.notes) ? row.original.notes : [];
                    const cuttingNotes = fabNotes.filter(n => n.stage === 'cut_list');
                    if (cuttingNotes.length === 0) return <span className="text-xs text-muted-foreground italic">No notes</span>;
                    const latest = cuttingNotes[0];
                    return (
                        <div className="text-xs max-w-xs" title={latest.note}>
                            <div className="font-medium text-orange-700 truncate">C:</div>
                            <div className="truncate">{latest.note}</div>
                            <div className="text-muted-foreground text-xs">by {latest.created_by_name || 'Unknown'}</div>
                        </div>
                    );
                },
                enableSorting: false,
                size: 180,
                meta: {
                    format: (value: any, row: CalculatedCutListData) => {
                        const fabNotes = Array.isArray(row.fab_notes)
                            ? row.fab_notes
                            : Array.isArray(row.notes) ? row.notes : [];
                        const cuttingNotes = fabNotes.filter(n => n.stage === 'cut_list');
                        if (cuttingNotes.length === 0) return 'No notes';
                        const latest = cuttingNotes[0];
                        return `${latest.note} (by ${latest.created_by_name || 'Unknown'})`;
                    },
                },
            },
        ];

        cols.push({
            id: 'on_hold',
            accessorKey: 'status_id',
            accessorFn: (row: CalculatedCutListData) => {
                if (optimisticUpdates[row.fab_id] !== undefined) return optimisticUpdates[row.fab_id];
                return row.status_id === 0;
            },
            header: ({ column }) => <DataGridColumnHeader title="ON HOLD" column={column} />,
            cell: ({ row }) => {
                const fabId = parseInt(row.original.fab_id);
                const isLoadingRow = loadingStates[fabId] || false;
                const isDisabled = isLoadingRow || !canToggleOnHold;
                const isChecked = optimisticUpdates[row.original.fab_id] !== undefined
                    ? optimisticUpdates[row.original.fab_id]
                    : row.original.status_id === 0;
                return (
                    <div className="flex justify-center items-center">
                        <Switch
                            className={`data-[state=checked]:bg-red-600 ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                            checked={isChecked}
                            disabled={isDisabled}
                            onCheckedChange={async (checked) => {
                                if (isDisabled) return;
                                const hold = await askHoldReason(fabId, checked);
                                if (!hold.confirmed) return;
                                const fabIdStr = row.original.fab_id;
                                setOptimisticUpdates(prev => ({ ...prev, [fabIdStr]: checked }));
                                setLoadingStates(prev => ({ ...prev, [fabId]: true }));
                                try {
                                    await toggleFabOnHold({ fab_id: fabId, on_hold: checked, reason: hold.reason }).unwrap();
                                    if (onToggleSuccess) onToggleSuccess();
                                    setTimeout(() => {
                                        setOptimisticUpdates(prev => { const s = { ...prev }; delete s[fabIdStr]; return s; });
                                    }, 500);
                                } catch (error) {
                                    console.error('Failed to toggle on hold status:', error);
                                    setOptimisticUpdates(prev => { const s = { ...prev }; delete s[fabIdStr]; return s; });
                                } finally {
                                    setLoadingStates(prev => { const s = { ...prev }; delete s[fabId]; return s; });
                                }
                            }}
                            onClick={(e) => e.stopPropagation()}
                            aria-label="Toggle on hold"
                        />
                        {isLoadingRow && (
                            <div className="ml-2">
                                <div className="h-4 w-4 border-2 border-input border-t-gray-600 rounded-full animate-spin" />
                            </div>
                        )}
                    </div>
                );
            },
            enableSorting: false,
            size: 80,
            meta: {
                format: (value: boolean) => value ? 'On Hold' : 'Active',
            },
        });

        // Sorting covers the whole list (done by the server), so a column it cannot sort has no sort control.
        if (serverSortKeys) {
            return cols.map((column) =>
                column.enableSorting !== false && !isServerSortable(column.id, serverSortKeys)
                    ? { ...column, enableSorting: false }
                    : column,
            );
        }
        return cols;
    }, [path, optimisticUpdates, loadingStates, canAddNote, canToggleOnHold, handleView, handleAddNote, toggleFabOnHold, askHoldReason, onToggleSuccess, serverSortKeys]);

    // ── Table instance ────────────────────────────────────────────────────────
    // FAB columns start locked on the left so they stay in view when scrolling right;
    // the column menu locks/unlocks any column.
    const pinning = useColumnPinning('cut-list', ['actions', 'fab_type', 'fab_id', 'job_no']);
    const table = useReactTable({
        columns: baseColumns,
        data: filteredData,
        pageCount: Math.ceil(totalCount / effectivePagination.pageSize),
        state: { pagination: effectivePagination, sorting, columnPinning: pinning.columnPinning },
        onColumnPinningChange: pinning.onColumnPinningChange,
        onPaginationChange: (updater) => {
            const next = typeof updater === 'function' ? updater(effectivePagination) : updater;
            setEffectivePagination(next);
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        manualPagination: true,
        manualFiltering: true,
        manualSorting: true,
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
        meta: {
            getRowAttributes: (row: any) => ({ 'data-fab-type': row.original.fab_type?.toLowerCase() }),
        },
    });

    // ── Render ────────────────────────────────────────────────────────────────
    return (
        <>
            <DataGrid
                table={table}
                recordCount={totalCount}
                isLoading={isLoading}
                groupByDate={true}
                dateKey="shop_date_schedule"
                groupCountNoun={['FAB', 'FABs']}
                tableLayout={{ columnsPinnable: true, columnsMovable: true, columnsVisibility: true, columnsResizable: true, cellBorder: true }}
            >
                <Card>
                    <CardHeader className="py-3.5 border-b">
                        <CardHeading>
                            <div className="flex items-center gap-2.5 flex-wrap">

                                {/* Typed Search */}
                                <div className="relative flex items-center">
                                    <Select
                                        value={effectiveSearchType}
                                        onValueChange={(v) => setEffectiveSearchType(v as 'fab_id' | 'job_number' | 'job_name')}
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
                                            placeholder={`Search by ${effectiveSearchType.replace(/_/g, ' ')}`}
                                            value={effectiveSearchQuery}
                                            onChange={(e) => setEffectiveSearchQuery(e.target.value)}
                                            className="ps-9 w-[230px] h-[34px] rounded-s-none"
                                        />
                                        {effectiveSearchQuery && (
                                            <Button
                                                mode="icon"
                                                variant="ghost"
                                                className="absolute end-1.5 top-1/2 -translate-y-1/2 h-6 w-6"
                                                onClick={() => setEffectiveSearchQuery('')}
                                            >
                                                <X />
                                            </Button>
                                        )}
                                    </div>
                                </div>

                                {/* Fab Type Filter */}
                                <Select value={effectiveFabTypeFilter} onValueChange={setEffectiveFabTypeFilter}>
                                    <SelectTrigger className="w-[150px] h-[34px]">
                                        <SelectValue placeholder="Fab Type" />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-[200px] overflow-y-auto">
                                        <SelectItem value="all">All Fab Types</SelectItem>
                                        {uniqueFabTypes.map((type) => (
                                            <SelectItem key={type} value={type}>{type}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                {/* Date Filter */}
                                <div className="flex items-center gap-2">
                                    <Select
                                        value={effectiveDateFilter}
                                        onValueChange={(value) => {
                                            setEffectiveDateFilter(value);
                                            if (value === 'custom') setIsDatePickerOpen(false);
                                        }}
                                    >
                                        <SelectTrigger className="w-[170px] h-[34px]">
                                            <SelectValue placeholder="Install Date" />
                                        </SelectTrigger>
                                        <SelectContent className="w-48">
                                            {orderDateFilterOptions(DATE_FILTER_OPTIONS, effectiveDateFilter).map((option) => (
                                                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>

                                    {effectiveDateFilter === 'custom' && (
                                        <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                            <PopoverTrigger asChild>
                                                <Button variant="outline" size="sm" className="h-[34px]">
                                                    <CalendarDays className="h-4 w-4 mr-2" />
                                                    {effectiveDateRange?.from ? (
                                                        effectiveDateRange.to ? (
                                                            <>{format(effectiveDateRange.from, 'MMM dd')} - {format(effectiveDateRange.to, 'MMM dd, yyyy')}</>
                                                        ) : format(effectiveDateRange.from, 'MMM dd, yyyy')
                                                    ) : <span>Pick dates</span>}
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0" align="start">
                                                <Calendar
                                                    initialFocus mode="range"
                                                    defaultMonth={tempDateRange?.from || new Date()}
                                                    selected={tempDateRange}
                                                    onSelect={setTempDateRange}
                                                    numberOfMonths={2}
                                                />
                                                <div className="flex items-center justify-end gap-1.5 border-t border-border p-3">
                                                    <Button variant="outline" size="sm" onClick={() => { setTempDateRange(undefined); setEffectiveDateRange(undefined); }}>Reset</Button>
                                                    <Button size="sm" onClick={() => { setEffectiveDateRange(tempDateRange); setIsDatePickerOpen(false); }}>Apply</Button>
                                                </div>
                                            </PopoverContent>
                                        </Popover>
                                    )}
                                </div>

                                {/* Sales Person Filter */}
                                <Select value={effectiveSalesPersonFilter} onValueChange={setEffectiveSalesPersonFilter}>
                                    <SelectTrigger className="w-[180px] h-[34px]">
                                        <SelectValue placeholder="Sales Person" />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-[200px] overflow-y-auto">
                                        <SelectItem value="all">All Sales Persons</SelectItem>
                                        <SelectItem value="no_sales_person">No Sales Person</SelectItem>
                                        {uniqueSalesPersons?.map(person => (
                                            <SelectItem key={person || 'N/A'} value={person || ''}>{person || 'N/A'}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                {/* Stage Filter (super admin only) */}
                                {isSuperAdmin && (
                                    <Select onValueChange={handleStageFilterChange}>
                                        <SelectTrigger className="w-[170px] h-[34px]">
                                            <SelectValue placeholder="Go to stage" />
                                        </SelectTrigger>
                                        <SelectContent className="max-h-[200px] overflow-y-auto w-48">
                                            <SelectItem value="all">All Stages</SelectItem>
                                            {Object.values(JOB_STAGES).map((stage) => (
                                                <SelectItem key={stage.stage} value={stage.stage}>{stage.title}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </div>
                        </CardHeading>

                        <CardToolbar>
                            {canExport && (exportAll ? (
                                <DataGridExportMenu table={table} filename="CutList" allPages={exportAll} totalRows={totalCount} />
                            ) : (
                                <Button variant="outline" onClick={() => exportTableToCSV(table, 'CutList')}>
                                    Export CSV
                                </Button>
                            ))}
                        </CardToolbar>
                    </CardHeader>

                    <CardTable>
                        <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-200px)] [&>[data-radix-scroll-area-viewport]]:pb-4">
                            <DataGridTable />
                            <ScrollBar orientation="horizontal" className="h-3 bg-scrollbar-track" />
                        </ScrollArea>
                    </CardTable>

                    <CardFooter>
                        <DataGridPagination />
                    </CardFooter>
                </Card>
            </DataGrid>

            <NotesModal
                isOpen={isNotesModalOpen}
                onClose={handleCloseNotesModal}
                fabId={selectedFabId}
                onSubmit={handleNoteSubmit}
            />
            {holdReasonDialog}
        </>
    );
};

export default CutListTableWithCalculations;