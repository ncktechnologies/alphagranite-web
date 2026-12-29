import { timerPagePath } from '@/lib/timer-page';
import { useMemo, useRef, useState } from 'react';
import { useScrollRestoration } from '@/hooks/use-scroll-restoration';
import {
    ColumnDef,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    PaginationState,
    SortingState,
    useReactTable,
    VisibilityState,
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
import { CalendarDays, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { exportTableToCSV } from '@/lib/exportToCsv';
import { SavedViewControl } from '@/pages/jobs/components/SavedViewControl';
import type { SavedView } from '@/hooks/use-saved-view';
import { DataGridExportMenu } from '@/components/ui/data-grid-export';
import type { AllPagesExport } from '@/lib/download-export';
import { isServerSortable, type SortKeys } from '@/lib/table-export';
import { useGetFabTypesQuery, useToggleFabOnHoldMutation } from '@/store/api/job';
import { useHoldReasonPrompt } from '@/hooks/use-hold-reason-prompt';
import { Switch } from '@/components/ui/switch';
import { useNavigate, Link } from 'react-router-dom';
import { JOB_STAGES, STAGE_DISPLAY_MAP, STAGE_ORDER, getStageDisplayName } from '@/hooks/use-job-stage';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { formatForDisplay } from '@/utils/date-utils';
import { useTableState } from '@/hooks/use-table-state';
import ActionsCell from './action';
import { formatStage } from '@/pages/reports/OwnerReview';
import { format } from 'date-fns';
import { IJob } from '@/pages/jobs/components/job';
import { formatNumber } from '@/lib/report-format';

// ─── Robust date parser ──────────────────────────────────────────────────────
const parseDateForDisplay = (s: string | undefined): Date | undefined => {
    if (!s || typeof s !== 'string' || s.trim() === '') return undefined;
    const dateParts = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateParts) {
        const year = parseInt(dateParts[1], 10);
        const month = parseInt(dateParts[2], 10) - 1;
        const day = parseInt(dateParts[3], 10);
        if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
            return new Date(year, month, day);
        }
    }
    try {
        const d = new Date(s);
        if (!isNaN(d.getTime())) return d;
    } catch { }
    return undefined;
};

interface JobTableProps {
    jobs: IJob[];
    path: string;
    getPath?: (job: IJob) => string;
    isSuperAdmin?: boolean;
    isLoading?: boolean;
    onRowClick?: (fabId: string) => void;
    showScheduleFilter?: boolean;
    showSalesPersonFilter?: boolean;
    salesPersons?: string[];
    salesPersonFilterLabel?: string;
    showTemplaterFilter?: boolean;
    templaters?: string[];
    templaterFilter?: string;
    setTemplaterFilter?: (value: string) => void;
    useBackendPagination?: boolean;
    totalRecords?: number;
    tableState?: ReturnType<typeof useTableState>;
    /** When set, the table's scroll position is restored on Back */
    scrollRestoreKey?: string;
    visibleColumns?: string[];
    enableMultiSelect?: boolean;
    selectedRows?: string[];
    setSelectedRows?: (rows: string[]) => void;
    showAssignDrafterButton?: boolean;
    onAssignDrafterClick?: () => void;
    onRescheduleClick?: (job: IJob) => void;
    onAssignClick?: (job: IJob) => void;
    onReassignDrafterClick?: (job: IJob) => void;
    showAssignCNCButton?: boolean;
    onAssignCNCClick?: () => void;
    onReassignCNCClick?: (job: IJob) => void;
    pageRole?: 'templater' | 'installer';
    canAddNote?: boolean;
    canToggleOnHold?: boolean;
    canExport?: boolean;
    statusFilter?: FabStatusFilter;
    onStatusFilterChange?: (value: FabStatusFilter) => void;
    /** Show Archive / Delete (and Restore in the Archived view) in the row menu */
    canRemoveFab?: boolean;
    /**
     * Columns the server sorts over the whole list (column id -> sort name). With it the
     * page owns the sort and sends it with the request; other columns cannot be sorted.
     */
    serverSortKeys?: SortKeys;
    /** Where "Export CSV > All pages" gets every FAB matching the current filters. */
    exportAll?: AllPagesExport;
    /** Lets the user keep these filters as their own default view. */
    savedView?: SavedView;
}

export type FabStatusFilter = 'all' | 'active' | 'on_hold' | 'archived';

export const JobSalesTable = ({
    jobs,
    path,
    getPath,
    isSuperAdmin = false,
    isLoading,
    onRowClick,
    showScheduleFilter = false,
    showSalesPersonFilter = false,
    salesPersons = [],
    salesPersonFilterLabel = "Sales Person",
    showTemplaterFilter = false,
    templaters = [],
    templaterFilter = "all",
    setTemplaterFilter = () => { },
    useBackendPagination = false,
    totalRecords = 0,
    tableState,
    visibleColumns,
    enableMultiSelect = false,
    selectedRows = [],
    setSelectedRows = () => { },
    showAssignDrafterButton = false,
    onAssignDrafterClick = () => { },
    onRescheduleClick,
    onAssignClick,
    onReassignDrafterClick,
    showAssignCNCButton = false,
    onAssignCNCClick = () => { },
    onReassignCNCClick,
    pageRole,
    canAddNote = false,
    canToggleOnHold = false,
    canExport = false,
    statusFilter = 'all',
    onStatusFilterChange,
    scrollRestoreKey,
    canRemoveFab = false,
    serverSortKeys,
    exportAll,
    savedView,
}: JobTableProps) => {
    const scrollAreaRef = useRef<HTMLDivElement>(null);
    useScrollRestoration(scrollRestoreKey ?? '', scrollAreaRef, !!scrollRestoreKey && !isLoading && jobs.length > 0);
    const [localSelectedRows, setLocalSelectedRows] = useState<string[]>([]);
    const [localPagination, setLocalPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 25,
    });
    const [localSorting, setLocalSorting] = useState<SortingState>([]);
    // With a tableState the page owns the sort (ON HOLD is sorted on the server, and the
    // choice is kept for Back/refresh); otherwise it's local to this table.
    const sorting = tableState?.sorting ?? localSorting;
    const setSorting = tableState?.setSorting ?? setLocalSorting;
    const [localSearchQuery, setLocalSearchQuery] = useState('');
    const [searchType, setSearchType] = useState<'fab_id' | 'job_number' | 'job_name' | 'account_name'>('fab_id');
    const [localDateFilter, setLocalDateFilter] = useState<string>('all');
    const [localFabTypeFilter, setLocalFabTypeFilter] = useState<string>('all');
    const [localSalesPersonFilter, setLocalSalesPersonFilter] = useState<string>('all');
    const [localCurrentStageFilter, setLocalCurrentStageFilter] = useState<string>('all');
    const [localInstallStatusFilter, setLocalInstallStatusFilter] = useState<string>('all');
    const [localDateRange, setLocalDateRange] = useState<DateRange | undefined>(undefined);
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});
    const [optimisticUpdates, setOptimisticUpdates] = useState<Record<string, any>>({});
    const [suppressParentRefresh, setSuppressParentRefresh] = useState(false);

    const [drafterColumnVisible, setDrafterColumnVisible] = useState(false);
    const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

    const navigate = useNavigate();
    const [toggleFabOnHold] = useToggleFabOnHoldMutation();
    const { askHoldReason, holdReasonDialog } = useHoldReasonPrompt();

    const pagination = tableState?.pagination ?? localPagination;
    const setPagination = tableState?.setPagination ?? setLocalPagination;
    const searchQuery = tableState?.searchQuery ?? localSearchQuery;
    const setSearchQuery = tableState?.setSearchQuery ?? setLocalSearchQuery;
    const effectiveSearchType = (tableState as any)?.searchType ?? searchType;
    const setEffectiveSearchType = (tableState as any)?.setSearchType ?? setSearchType;
    const dateFilter = tableState?.dateFilter ?? localDateFilter;
    const setDateFilter = tableState?.setDateFilter ?? setLocalDateFilter;
    const fabTypeFilter = tableState?.fabTypeFilter ?? localFabTypeFilter;
    const setFabTypeFilter = tableState?.setFabTypeFilter ?? setLocalFabTypeFilter;
    const salesPersonFilter = (tableState as any)?.salesPersonFilter ?? localSalesPersonFilter;
    const setSalesPersonFilter = (tableState as any)?.setSalesPersonFilter ?? setLocalSalesPersonFilter;
    const currentStageFilter = (tableState as any)?.currentStageFilter ?? localCurrentStageFilter;
    const setCurrentStageFilter = (tableState as any)?.setCurrentStageFilter ?? setLocalCurrentStageFilter;
    const installStatusFilter = (tableState as any)?.installStatusFilter ?? localInstallStatusFilter;
    const setInstallStatusFilter = (tableState as any)?.setInstallStatusFilter ?? setLocalInstallStatusFilter;
    const dateRange = tableState?.dateRange ?? localDateRange;
    const setDateRange = tableState?.setDateRange ?? setLocalDateRange;
    const scheduleFilter = tableState?.scheduleFilter ?? 'all';
    const setScheduleFilter = tableState?.setScheduleFilter ?? (() => { });

    const effectiveSelectedRows = selectedRows ?? localSelectedRows;
    const setEffectiveSelectedRows = setSelectedRows ?? setLocalSelectedRows;

    const getViewPath = (job: IJob): string => {
        if (getPath) return getPath(job);
        return path;
    };

    const handleView = (job: IJob) => {
        const viewPath = getViewPath(job);
        navigate(`/${viewPath}/${job.fab_id}`);
    };

    const handleRowClickInternal = (job: IJob) => {
        if (onRowClick) onRowClick(job.fab_id);
    };

    const handleStageFilterChange = (stageValue: string) => {
        if (stageValue === 'all') return;
        const selectedStage = Object.values(JOB_STAGES).find(stage => stage.stage === stageValue);
        if (selectedStage) navigate(selectedStage.route);
    };

    // const fabTypes = useMemo(() => {
    //     return Array.from(new Set(jobs.map(job => job.fab_type).filter(Boolean))).sort();
    // }, [jobs]);
    const { data: fabTypesData = [] } = useGetFabTypesQuery();

    const fabTypes = useMemo(() => {
        return Array.from(
            new Set(
                (fabTypesData ?? [])
                    .map((t: any) => (typeof t === 'string' ? t : t?.name ?? t?.fab_type))
                    .filter(Boolean)
            )
        ).sort();
    }, [fabTypesData]);
    
    const uniqueSalesPersons = useMemo(() => {
        if (salesPersons && salesPersons.length > 0) {
            return salesPersons.map((sp: any) => {
                if (typeof sp === 'string') return sp;
                if (typeof sp === 'object' && sp !== null) return sp.name || String(sp);
                return String(sp);
            }).filter(Boolean).sort();
        }
        return Array.from(new Set(jobs.map(job => job.sales_person_name).filter(Boolean))).sort();
    }, [jobs, salesPersons]);

    const stageFilterOptions = useMemo(
        () => STAGE_ORDER.map((stage) => ({
            value: stage,
            label: STAGE_DISPLAY_MAP[stage] || getStageDisplayName(stage),
        })),
        []
    );

    const isInstallComplete = (job: IJob) => {
        const explicitStatus = (job as any).install_status ?? (job as any).install_completed ?? (job as any).install_details?.is_completed ?? job.is_complete;
        if (typeof explicitStatus === 'boolean') return explicitStatus;
        if (typeof explicitStatus === 'string') {
            return ['complete', 'completed', 'yes', 'true'].includes(explicitStatus.toLowerCase());
        }
        return Boolean(job.percent_complete && Number(job.percent_complete) >= 100) || Boolean((job as any).install_date);
    };

    const filteredData = useMemo(() => {
        if (useBackendPagination) return jobs;

        let result = jobs;

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            result = result.filter((job) => {
                if (effectiveSearchType === 'fab_id') return job.fab_id?.toLowerCase().includes(q);
                if (effectiveSearchType === 'job_number') return job.job_no?.toLowerCase().includes(q);
                if (effectiveSearchType === 'job_name') return job.job_name?.toLowerCase().includes(q);
                return false;
            });
        }

        if (dateFilter !== 'all' && dateFilter !== 'custom') {
            result = result.filter((job) => {
                if (!job.date) return false;
                const jobDate = new Date(job.date);
                const today = new Date();
                const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
                return true;
            });
        }

        if (dateFilter === 'custom' && dateRange?.from) {
            result = result.filter((job) => {
                if (!job.date) return false;
                const jobDate = new Date(job.date);
                const startDate = new Date(dateRange.from!);
                const endDate = dateRange.to ? new Date(dateRange.to) : startDate;
                endDate.setHours(23, 59, 59, 999);
                return jobDate >= startDate && jobDate <= endDate;
            });
        }

        if (fabTypeFilter !== 'all') {
            result = result.filter((job) => job.fab_type === fabTypeFilter);
        }

        if (currentStageFilter !== 'all') {
            result = result.filter((job) => (job.current_stage || '').toLowerCase() === currentStageFilter.toLowerCase());
        }

        if (installStatusFilter !== 'all') {
            const targetComplete = installStatusFilter === 'complete';
            result = result.filter((job) => isInstallComplete(job) === targetComplete);
        }

        if (scheduleFilter !== 'all') {
            if (scheduleFilter === 'scheduled') {
                result = result.filter((job) => job.date && job.date !== '');
            } else if (scheduleFilter === 'unscheduled') {
                result = result.filter((job) => !job.date || job.date === '');
            }
        }

        if (showSalesPersonFilter && salesPersonFilter !== 'all') {
            if (salesPersonFilter === 'no_sales_person') {
                result = result.filter((job) => !job.sales_person_name || job.sales_person_name === '');
            } else {
                result = result.filter((job) => job.sales_person_name === salesPersonFilter);
            }
        }

        return result;
    }, [
        jobs,
        useBackendPagination,
        searchQuery,
        effectiveSearchType,
        dateFilter,
        dateRange,
        fabTypeFilter,
        currentStageFilter,
        installStatusFilter,
        scheduleFilter,
        salesPersonFilter,
        showSalesPersonFilter,
    ]);

    const anyRowWithDrafter = useMemo(
        () => filteredData.some(job => job.drafter && job.drafter !== '-'),
        [filteredData]
    );
    const showDrafterColumn = anyRowWithDrafter || drafterColumnVisible;

    const renderNotes = (row: any, stage: string | string[]) => {
        const fabNotes = Array.isArray(row.original.fab_notes)
            ? row.original.fab_notes
            : Array.isArray(row.original.notes)
                ? row.original.notes
                : [];
        const stages = Array.isArray(stage) ? stage : [stage];
        const notes = fabNotes.filter((note: any) => stages.includes(note.stage));
        if (notes.length === 0) return <span className="text-xs text-muted-foreground italic">No notes</span>;
        const latest = notes[0];
        return (
            <div className="text-xs max-w-xs" title={latest.note}>
                <div className="font-medium truncate">{latest.note}</div>
                <div className="text-muted-foreground text-xs">by {latest.created_by_name || 'Unknown'}</div>
            </div>
        );
    };

    const generateFabInfo = (job: IJob) => {
        const jobInfo = [];
        const materialInfo = [];
        const stoneInfo = [];
        if (job.acct_name || job.account_name) jobInfo.push(job.acct_name || job.account_name || '');
        if (job.job_name) jobInfo.push(job.job_name);
        if (job.input_area) materialInfo.push(`${job.input_area}`);
        if (job.stone_type_name) stoneInfo.push(job.stone_type_name);
        if (job.stone_color_name) stoneInfo.push(job.stone_color_name);
        if (job.stone_thickness_value) stoneInfo.push(job.stone_thickness_value);
        if (job.edge_name) materialInfo.push(job.edge_name);
        return { jobInfo, materialInfo, stoneInfo };
    };

    const toggleRowSelection = (fabId: string) => {
        if (setSelectedRows) {
            if (effectiveSelectedRows.includes(fabId)) {
                setSelectedRows(effectiveSelectedRows.filter(id => id !== fabId));
            } else {
                setSelectedRows([...effectiveSelectedRows, fabId]);
            }
        } else {
            setLocalSelectedRows(prev =>
                prev.includes(fabId) ? prev.filter(id => id !== fabId) : [...prev, fabId]
            );
        }
    };

    // ─── Column definitions with meta.format ──────────────────────────────────────
    const baseColumns = useMemo<ColumnDef<IJob>[]>(() => [
        // Checkbox column
        {
            id: 'select',
            accessorKey: 'id',
            accessorFn: (row) => row.id,
            header: () => {
                if (!enableMultiSelect) return null;
                const selectableJobs = filteredData.filter(job => !job.drafter || job.drafter === '-');
                if (selectableJobs.length === 0) return null;
                return (
                    <div className="w-full h-full flex items-center justify-center">
                        <Checkbox
                            checked={selectableJobs.every(job => effectiveSelectedRows.includes(job.fab_id))}
                            onCheckedChange={() => {
                                const selectableFabIds = selectableJobs.map(job => job.fab_id);
                                const allSelected = selectableFabIds.every(id => effectiveSelectedRows.includes(id));
                                if (allSelected) {
                                    setSelectedRows(effectiveSelectedRows.filter(id => !selectableFabIds.includes(id)));
                                } else {
                                    setSelectedRows([...new Set([...effectiveSelectedRows, ...selectableFabIds])]);
                                }
                            }}
                            aria-label="Select all"
                        />
                    </div>
                );
            },
            cell: ({ row }) => {
                const hasDrafter = row.original.drafter && row.original.drafter !== '-';
                if (!enableMultiSelect || hasDrafter) return null;
                return (
                    <div className="w-full h-full flex items-center justify-center">
                        <Checkbox
                            checked={effectiveSelectedRows.includes(row.original.fab_id)}
                            onCheckedChange={() => toggleRowSelection(row.original.fab_id)}
                            aria-label="Select row"
                        />
                    </div>
                );
            },
            enableSorting: false,
            enableHiding: false,
            size: 48,
            meta: { format: () => '' },
        },

        // Actions column
        {
            id: 'actions',
            header: '',
            cell: ({ row }) => (
                <ActionsCell
                    row={row}
                    onView={() => handleView(row.original)}
                    pageRole={pageRole}
                    canAddNote={canAddNote}
                    canRemoveFab={canRemoveFab}
                    isArchivedView={statusFilter === 'archived'}
                />
            ),
            enableSorting: false,
            size: 60,
            meta: { format: () => '' },
        },

        // ─── Fab Type ──────────────────────────────────────────────────────────────
        {
            id: "fab_type",
            accessorKey: "fab_type",
            header: ({ column }) => <DataGridColumnHeader title="FAB TYPE" column={column} />,
            cell: ({ row }) => <span className="text-xs uppercase">{row.original.fab_type}</span>,
            size: 100,
            enableSorting: true,
            meta: { format: (value: string) => value?.toUpperCase() || '' },
        },

        // ─── Fab ID ──────────────────────────────────────────────────────────────
        {
            id: "fab_id",
            accessorKey: "fab_id",
            header: ({ column }) => <DataGridColumnHeader title="FAB ID" column={column} />,
            cell: ({ row }) => (
                <Link to={`/sales/${row.original.fab_id}`} className="text-xs hover:underline">
                    {row.original.fab_id}
                </Link>
            ),
            size: 80,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Job Name ────────────────────────────────────────────────────────────
        {
            id: "job_name",
            accessorKey: "job_name",
            header: ({ column }) => <DataGridColumnHeader title="JOB NAME" column={column} />,
            cell: ({ row }) => <span className="text-xs break-words max-w-[180px]">{row.original.job_name}</span>,
            size: 160,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Job No ──────────────────────────────────────────────────────────────
        {
            id: "job_no",
            accessorKey: "job_no",
            header: ({ column }) => <DataGridColumnHeader title="JOB NO" column={column} />,
            cell: ({ row }) => {
                const { job_id, job_no, fab_id } = row.original;
                if (pageRole === 'templater' && job_id) {
                    return (
                        <Link to={timerPagePath('templater', job_id, fab_id)} className="text-xs text-blue-600 hover:underline">
                            {job_no}
                        </Link>
                    );
                }
                if (pageRole === 'installer' && job_id) {
                    return (
                        <Link to={timerPagePath('installer', job_id, fab_id)} className="text-xs text-blue-600 hover:underline">
                            {job_no}
                        </Link>
                    );
                }
                if (job_id) {
                    return (
                        <Link to={`/job/details/${job_id}`} className="text-xs text-blue-600 hover:underline">
                            {job_no}
                        </Link>
                    );
                }
                return <span className="text-xs">{job_no}</span>;
            },
            size: 100,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Fab Info ────────────────────────────────────────────────────────────
        {
            id: "fab_info",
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
                                    <div key={idx} className="truncate text-secondary-foreground">{info}</div>
                                ))}
                            </div>
                        )}
                    </div>
                );
            },
            size: 400,
            enableSorting: false,
            meta: {
                format: (_value: any, row: IJob) => {
                    const { jobInfo, materialInfo, stoneInfo } = generateFabInfo(row);
                    return [...jobInfo, ...stoneInfo, ...materialInfo].join(' - ');
                },
            },
        },

        // ─── Template Needed ────────────────────────────────────────────────────
        {
            id: "template_needed",
            accessorKey: "template_needed",
            header: ({ column }) => <DataGridColumnHeader title="Template not needed" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.template_needed}</span>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Acct Name ──────────────────────────────────────────────────────────
        {
            id: "acct_name",
            accessorKey: "acct_name",
            header: ({ column }) => <DataGridColumnHeader title="ACCT NAME" column={column} />,
            cell: ({ row }) => <span className="text-xs break-words max-w-[140px]">{row.original.acct_name}</span>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── No. of pieces ──────────────────────────────────────────────────────
        {
            id: "no_of_pieces",
            accessorKey: "no_of_pieces",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="No. of pieces" column={column} />,
            cell: ({ row }) => <span className="text-xs break-words max-w-[110px]">{row.original.no_of_pieces}</span>,
            size: 100,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Template Schedule ──────────────────────────────────────────────────
        {
            id: "template_schedule",
            accessorKey: "template_schedule",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="TEMPLATE SCHEDULE" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.template_schedule}</span>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Template Received ──────────────────────────────────────────────────
        {
            id: "template_received",
            accessorKey: "template_received",
            header: ({ column }) => <DataGridColumnHeader title="TEMPLATE RECEIVED" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.template_received}</span>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Templater ───────────────────────────────────────────────────────────
        {
            id: "templater",
            accessorKey: "templater",
            header: ({ column }) => <DataGridColumnHeader title="TEMPLATER" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.templater}</span>,
            size: 130,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Drafter ─────────────────────────────────────────────────────────────
        {
            id: "drafter",
            accessorKey: "drafter",
            header: ({ column }) => <DataGridColumnHeader title="DRAFTER" column={column} />,
            cell: ({ row }) => {
                const drafter = row.original.drafter;
                const hasDrafter = drafter && drafter !== '-';
                return (
                    <div className="flex items-center gap-2">
                        <span className="text-xs">{drafter || '—'}</span>
                        {hasDrafter && onReassignDrafterClick && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-6 px-2 text-[11px] border-orange-300 text-orange-600 hover:bg-orange-50 whitespace-nowrap"
                                onClick={e => {
                                    e.stopPropagation();
                                    setDrafterColumnVisible(true);
                                    onReassignDrafterClick(row.original);
                                }}
                            >
                                Reassign
                            </Button>
                        )}
                    </div>
                );
            },
            size: 160,
            enableSorting: true,
            meta: { format: (value: string) => value || '—' },
        },

        // ─── CNC Operator ────────────────────────────────────────────────────────
        {
            id: "cnc_operator",
            accessorKey: "cnc_operator",
            header: ({ column }) => <DataGridColumnHeader title="CNC Programmer" column={column} />,
            cell: ({ row }) => {
                const cncOperator = row.original.cnc_operator;
                const hasOperator = cncOperator && cncOperator !== '-';
                return (
                    <div className="flex items-center gap-2">
                        <span className="text-xs">{cncOperator || '—'}</span>
                        {hasOperator && onReassignCNCClick && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-6 px-2 text-[11px] border-orange-300 text-orange-600 hover:bg-orange-50 whitespace-nowrap"
                                onClick={e => {
                                    e.stopPropagation();
                                    onReassignCNCClick(row.original);
                                }}
                            >
                                Reassign
                            </Button>
                        )}
                    </div>
                );
            },
            size: 160,
            enableSorting: true,
            meta: { format: (value: string) => value || '—' },
        },

        // ─── Total Sq Ft ────────────────────────────────────────────────────────
        {
            id: "total_sq_ft",
            accessorKey: "total_sq_ft",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="Total Sq ft" column={column} />,
            cell: ({ row }) => <span className="text-xs break-words max-w-[100px]">{formatNumber(row.original.total_sq_ft)}</span>,
            size: 100,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Revisor ─────────────────────────────────────────────────────────────
        {
            id: "revisor",
            accessorKey: "revisor",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="Revisor" column={column} />,
            cell: ({ row }) => <span className="text-xs break-words max-w-[120px]">{row.original.revisor}</span>,
            size: 100,
            enableSorting: true,
            meta: { format: (value: string) => value || '—' },
        },

        // ─── Revised ────────────────────────────────────────────────────────────
        {
            id: "revised",
            accessorKey: "revised",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="Revised?" column={column} />,
            cell: ({ row }) => <span className="text-xs break-words max-w-[100px]">{row.original.revised}</span>,
            size: 80,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Revision Completed ──────────────────────────────────────────────────
        {
            id: "revision_completed",
            accessorKey: "revision_completed",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="Revision completed" column={column} />,
            cell: ({ row }) => <span className="text-sm break-words max-w-[160px]">{row.original.revision_completed}</span>,
            size: 130,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Revision Number ─────────────────────────────────────────────────────
        {
            id: "revision_number",
            accessorKey: "revision_number",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="Revision #" column={column} />,
            cell: ({ row }) => <span className="text-sm break-words max-w-[80px]">{row.original.revision_number}</span>,
            size: 100,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Revision Reason ─────────────────────────────────────────────────────
        {
            id: "revision_reason",
            accessorKey: "revision_reason",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="Revision reason" column={column} />,
            cell: ({ row }) => (
                <span className="text-sm break-words max-w-[200px]" title={row.original.revision_reason}>
                    {row.original.revision_reason}
                </span>
            ),
            size: 150,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Revision Type ──────────────────────────────────────────────────────
        {
            id: "revision_type",
            accessorKey: "revision_type",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="Revision type" column={column} />,
            cell: ({ row }) => <span className="text-sm break-words max-w-[120px]">{row.original.revision_type}</span>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── Revenue ────────────────────────────────────────────────────────────
        {
            id: "revenue",
            accessorKey: "revenue",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="Revenue" column={column} />,
            cell: ({ row }) => <span className="text-xs break-words max-w-[160px]">{row.original.revenue}</span>,
            size: 110,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── GP ──────────────────────────────────────────────────────────────────
        {
            id: "gp",
            accessorKey: "gp",
            header: ({ column }) => <DataGridColumnHeader title="GP" column={column} />,
            cell: ({ row }) => <span className="text-sm">{row.original.gp}</span>,
            size: 80,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },

        // ─── SCT Completed (date) ───────────────────────────────────────────────
        {
            id: "sct_completed",
            accessorKey: "sct_completed",
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="Sct Completed" column={column} />,
            cell: ({ row }) => {
                const date = parseDateForDisplay(row.original.sct_completed);
                return <span className="text-sm break-words max-w-[160px]">{date ? format(date, 'MMM dd, yyyy') : '-'}</span>;
            },
            size: 120,
            enableSorting: true,
            meta: {
                format: (value: string) => {
                    const d = parseDateForDisplay(value);
                    return d ? format(d, 'MMM dd, yyyy') : '-';
                },
            },
        },

        // ─── SlabSmith Status ────────────────────────────────────────────────────
        {
            id: "slabsmith_status",
            accessorFn: (row) => {
                const custNeeded = (row as any).slab_smith_cust_needed ?? (row as any)._rawFabData?.slab_smith_cust_needed;
                const agNeeded = (row as any).slab_smith_ag_needed ?? (row as any)._rawFabData?.slab_smith_ag_needed;
                const completed = (row as any).slabsmith_completed_date ?? (row as any)._rawFabData?.slabsmith_completed_date;
                if (custNeeded === false && agNeeded === false) return 'Not Needed';
                const types = [];
                if (custNeeded === true) types.push('Cust');
                if (agNeeded === true) types.push('AG');
                const neededType = types.join(' & ');
                if (neededType) return completed ? `Completed (${neededType})` : `${neededType} - Not Completed`;
                return 'Unknown';
            },
            header: ({ column }) => <DataGridColumnHeader className="uppercase" title="SlabSmith Status" column={column} />,
            cell: ({ row }) => {
                const custNeeded = (row.original as any).slab_smith_cust_needed ?? (row.original as any)._rawFabData?.slab_smith_cust_needed;
                const agNeeded = (row.original as any).slab_smith_ag_needed ?? (row.original as any)._rawFabData?.slab_smith_ag_needed;
                const completed = (row.original as any).slabsmith_completed_date ?? (row.original as any)._rawFabData?.slabsmith_completed_date;
                if (custNeeded === false && agNeeded === false) {
                    return <span className="text-sm text-muted-foreground">Not Needed</span>;
                }
                const types = [];
                if (custNeeded === true) types.push('Cust');
                if (agNeeded === true) types.push('AG');
                const neededType = types.join(' & ');
                if (neededType) {
                    return completed
                        ? <span className="text-sm text-green-600 font-medium">Completed ({neededType})</span>
                        : <span className="text-sm text-orange-600 font-medium">{neededType} - Not Completed</span>;
                }
                return <span className="text-sm text-muted-foreground">Unknown</span>;
            },
            size: 180,
            enableSorting: true,
            meta: {
                format: (value: any, row: IJob) => {
                    const custNeeded = (row as any).slab_smith_cust_needed ?? (row as any)._rawFabData?.slab_smith_cust_needed;
                    const agNeeded = (row as any).slab_smith_ag_needed ?? (row as any)._rawFabData?.slab_smith_ag_needed;
                    const completed = (row as any).slabsmith_completed_date ?? (row as any)._rawFabData?.slabsmith_completed_date;
                    if (custNeeded === false && agNeeded === false) return 'Not Needed';
                    const types = [];
                    if (custNeeded === true) types.push('Cust');
                    if (agNeeded === true) types.push('AG');
                    const neededType = types.join(' & ');
                    if (neededType) return completed ? `Completed (${neededType})` : `${neededType} - Not Completed`;
                    return 'Unknown';
                },
            },
        },

        // ─── Draft Status ────────────────────────────────────────────────────────
        {
            id: "draft_completed",
            accessorKey: "draft_completed",
            header: ({ column }) => <DataGridColumnHeader title="DRAFT Status" column={column} />,
            cell: ({ row }) => {
                const status = row.original.draft_completed;
                if (status === 'drafting') return <span className="text-sm text-green-600 font-medium">Drafting</span>;
                if (status === 'paused') return <span className="text-sm text-red-600 font-medium">Paused</span>;
                return <span className="text-sm text-muted-foreground">Not Started</span>;
            },
            size: 130,
            enableSorting: true,
            meta: {
                format: (value: string) => {
                    if (value === 'drafting') return 'Drafting';
                    if (value === 'paused') return 'Paused';
                    return 'Not Started';
                },
            },
        },

        // ─── Review Completed (date) ────────────────────────────────────────────
        {
            id: "review_completed",
            accessorKey: "review_completed",
            header: ({ column }) => <DataGridColumnHeader title="REVIEW COMPLETED" column={column} />,
            cell: ({ row }) => {
                const date = parseDateForDisplay(row.original.review_completed);
                return <span className="text-sm break-words max-w-[160px]">{date ? format(date, 'MMM dd, yyyy') : '-'}</span>;
            },
            size: 140,
            enableSorting: true,
            meta: {
                format: (value: string) => {
                    const d = parseDateForDisplay(value);
                    return d ? format(d, 'MMM dd, yyyy') : '-';
                },
            },
        },

        // ─── Notes columns ──────────────────────────────────────────────────────
        {
            id: 'templating_notes',
            header: ({ column }) => <DataGridColumnHeader title="Templating Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, 'templating'),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'templating');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'drafting_notes',
            header: ({ column }) => <DataGridColumnHeader title="Drafting Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, 'drafting'),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'drafting');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'final_programming_notes',
            header: ({ column }) => <DataGridColumnHeader title="Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, 'final_programming'),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'final_programming');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'pre_draft_notes',
            header: ({ column }) => <DataGridColumnHeader title="Pre-Draft Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, 'pre_draft_review'),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'pre_draft_review');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'cutting_notes',
            header: ({ column }) => <DataGridColumnHeader title="Cut List Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, 'cut_list'),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'cut_list');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'slabsmith_notes',
            header: ({ column }) => <DataGridColumnHeader title="SlabSmith Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, 'slab_smith_request'),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'slab_smith_request');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'sct_notes',
            header: ({ column }) => <DataGridColumnHeader title="SCT Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, 'sales_ct'),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'sales_ct');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'draft_revision_notes',
            header: ({ column }) => <DataGridColumnHeader title="Draft/Revision Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, ['draft', 'revisions']),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'draft' || n.stage === 'revisions');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'draft_notes',
            header: ({ column }) => <DataGridColumnHeader title="Draft Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, 'drafting'),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'drafting');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'revision_notes',
            header: ({ column }) => <DataGridColumnHeader title="Revision Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, ['revision', 'revisions']),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'revision' || n.stage === 'revisions');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },
        {
            id: 'install_notes',
            header: ({ column }) => <DataGridColumnHeader title="Install Notes" column={column} />,
            cell: ({ row }) => renderNotes(row, 'install_schedulling'),
            enableSorting: false,
            size: 180,
            meta: {
                format: (value: any, row: IJob) => {
                    const notes = Array.isArray(row.fab_notes) ? row.fab_notes : [];
                    const stageNotes = notes.filter((n: any) => n.stage === 'install_schedulling');
                    if (stageNotes.length === 0) return 'No notes';
                    const latest = stageNotes[0];
                    return latest.note || 'No notes';
                },
            },
        },

        // ─── File ──────────────────────────────────────────────────────────────
        {
            id: 'file',
            accessorKey: 'file',
            header: ({ column }) => <DataGridColumnHeader title="FILE" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.file || '-'}</span>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: string) => value || '-' },
        },

        // ─── Shop Date Scheduled (date) ────────────────────────────────────────
        {
            id: 'shop_date_scheduled',
            accessorKey: 'shop_date_scheduled',
            header: ({ column }) => <DataGridColumnHeader title="SHOP DATE SCHEDULED" column={column} />,
            cell: ({ row }) => {
                const date = parseDateForDisplay(row.original.shop_date_scheduled);
                return <span className="text-xs">{date ? format(date, 'MMM dd, yyyy') : '-'}</span>;
            },
            size: 150,
            enableSorting: true,
            meta: {
                format: (value: string) => {
                    const d = parseDateForDisplay(value);
                    return d ? format(d, 'MMM dd, yyyy') : '-';
                },
            },
        },

        // ─── WJ Time Minutes ────────────────────────────────────────────────────
        {
            id: 'wj_time_minutes',
            accessorKey: 'wj_time_minutes',
            header: ({ column }) => <DataGridColumnHeader title="WJ TIME MINUTES" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.wj_time_minutes || '-'}</span>,
            size: 150,
            enableSorting: true,
            meta: { format: (value: string) => value || '-' },
        },

        // ─── Final Programming Completed (date) ────────────────────────────────
        {
            id: 'final_programming_completed',
            accessorKey: 'final_programming_completed',
            header: ({ column }) => <DataGridColumnHeader title="FINAL PROGRAMMING COMPLETED" column={column} />,
            cell: ({ row }) => {
                const date = parseDateForDisplay(row.original.final_programming_completed);
                return <span className="text-xs">{date ? format(date, 'MMM dd, yyyy') : '-'}</span>;
            },
            size: 150,
            enableSorting: true,
            meta: {
                format: (value: string) => {
                    const d = parseDateForDisplay(value);
                    return d ? format(d, 'MMM dd, yyyy') : '-';
                },
            },
        },

        // ─── Final Programmer ────────────────────────────────────────────────────
        {
            id: 'final_programmer',
            accessorKey: 'final_programmer',
            header: ({ column }) => <DataGridColumnHeader title="FINAL PROGRAMMER" column={column} />,
            cell: ({ row }) => <span className="text-xs">{row.original.final_programmer || '-'}</span>,
            size: 150,
            enableSorting: true,
            meta: { format: (value: string) => value || '-' },
        },

        // ─── Notes (generic) ────────────────────────────────────────────────────
        {
            id: 'notes',
            accessorKey: 'notes',
            accessorFn: (row) => typeof row.notes === 'string' ? row.notes : '',
            header: ({ column }) => <DataGridColumnHeader title="NOTES" column={column} />,
            cell: ({ row }) => (
                <span className="text-xs">
                    {typeof row.original.notes === 'string' ? row.original.notes : '-'}
                </span>
            ),
            size: 150,
            enableSorting: true,
            meta: {
                format: (value: any) => {
                    if (typeof value === 'string') return value;
                    if (Array.isArray(value) && value.length > 0) {
                        const first = value[0];
                        return typeof first === 'string' ? first : first?.note || '';
                    }
                    return '-';
                },
            },
        },

        // ─── Current Stage ──────────────────────────────────────────────────────
        {
            id: 'current_stage',
            accessorKey: 'current_stage',
            header: ({ column }) => <DataGridColumnHeader title="CURRENT STAGE" column={column} />,
            cell: ({ row }) => {
                // ✅ Check BOTH conditions before overriding
                if (row.original.install_completed === true && row.original.percent_complete === 100) {
                    return <span className="text-xs font-medium text-green-600">Install Complete</span>;
                }

                // Fallback to the original logic for all other cases
                const currentStage = row.original.current_stage || '-';
                const shopCurrentStage = row.original.shop_current_stage;
                const displayText = shopCurrentStage ? `${currentStage} (${shopCurrentStage})` : currentStage;
                return <span className="text-xs">{formatStage(displayText)}</span>;
            },
            size: 150,
            enableSorting: true,
            meta: {
                format: (value: any, row: IJob) => {
                    // Also apply the same logic for CSV/export
                    if (row.install_completed === true && row.percent_complete === 100) {
                        return 'Install Complete';
                    }
                    const stage = row.current_stage || '-';
                    const shopStage = row.shop_current_stage;
                    const text = shopStage ? `${stage} (${shopStage})` : stage;
                    return formatStage(text);
                },
            },
        },

        // ─── Templating Action ──────────────────────────────────────────────────
        {
            id: "reschedule",
            accessorKey: "templating_completed",
            header: ({ column }) => <DataGridColumnHeader title="Templating Action" column={column} />,
            cell: ({ row }) => {
                if (row.original.templating_completed === false && row.original.template_schedule !== "" && !row.original.rescheduled) {
                    return (
                        <Button
                            variant="destructive"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={e => { e.stopPropagation(); onRescheduleClick?.(row.original); }}
                        >
                            Reschedule
                        </Button>
                    );
                }
                if (row.original.template_schedule === "") {
                    return <Link to={`/job/templating/${row.original.fab_id}`}>Assign</Link>;
                }
                if (row.original.templating_completed === false && row.original.rescheduled) {
                    return <span>Rescheduled</span>;
                }
                return null;
            },
            size: 100,
            enableSorting: true,
            meta: { format: () => '' },
        },

        // ─── Percent Complete ──────────────────────────────────────────────────
        {
            id: 'percent_complete',
            accessorKey: 'percent_complete',
            // The shop's own figure (average of the FAB's shop plan stages), as on the Shop pages.
            header: ({ column }) => <DataGridColumnHeader title="SHOP % COMPLETE" column={column} />,
            cell: ({ row }) => {
                const val = (row.original as any).percent_complete;
                return <span className="text-xs">{val != null ? `${Number(val).toFixed(2)}%` : '-'}</span>;
            },
            size: 110,
            enableSorting: true,
            meta: {
                format: (value: number) => value != null ? `${Number(value).toFixed(2)}%` : '-',
            },
        },

        // ─── Completion Date ────────────────────────────────────────────────────
        {
            id: 'completion_date',
            accessorKey: 'completion_date',
            header: ({ column }) => <DataGridColumnHeader title="COMPLETION DATE" column={column} />,
            cell: ({ row }) => {
                const date = parseDateForDisplay((row.original as any).completion_date);
                return <span className="text-xs">{date ? format(date, 'MMM dd, yyyy') : '-'}</span>;
            },
            size: 140,
            enableSorting: true,
            meta: {
                format: (value: string) => {
                    const d = parseDateForDisplay(value);
                    return d ? format(d, 'MMM dd, yyyy') : '-';
                },
            },
        },

        // ─── Installer ──────────────────────────────────────────────────────────
        {
            id: 'installer',
            accessorKey: 'installer',
            header: ({ column }) => <DataGridColumnHeader title="INSTALLER" column={column} />,
            cell: ({ row }) => <span className="text-xs">{(row.original as any).installer || '-'}</span>,
            size: 130,
            enableSorting: true,
            meta: { format: (value: string) => value || '-' },
        },

        // ─── Install Date ──────────────────────────────────────────────────────
        {
            id: 'install_date',
            accessorKey: 'install_date',
            header: ({ column }) => <DataGridColumnHeader title="INSTALL DATE" column={column} />,
            cell: ({ row }) => {
                const date = parseDateForDisplay((row.original as any).install_date);
                return <span className="text-xs">{date ? format(date, 'MMM dd, yyyy') : '-'}</span>;
            },
            size: 120,
            enableSorting: true,
            meta: {
                format: (value: string) => {
                    const d = parseDateForDisplay(value);
                    return d ? format(d, 'MMM dd, yyyy') : '-';
                },
            },
        },

        // ─── Install Confirmed ──────────────────────────────────────────────────
        {
            id: 'install_confirmed',
            accessorKey: 'install_confirmed',
            header: ({ column }) => <DataGridColumnHeader title="INSTALL CONFIRMED" column={column} />,
            cell: ({ row }) => {
                const confirmed = (row.original as any).install_confirmed;
                if (confirmed === true || confirmed === 'Yes') return <span className="text-xs font-medium text-green-600">Yes</span>;
                if (confirmed === false || confirmed === 'No') return <span className="text-xs font-medium text-red-500">No</span>;
                return <span className="text-xs text-placeholder">-</span>;
            },
            size: 140,
            enableSorting: true,
            meta: {
                format: (value: any) => {
                    if (value === true || value === 'Yes') return 'Yes';
                    if (value === false || value === 'No') return 'No';
                    return '-';
                },
            },
        },

        // ─── Shop Status ────────────────────────────────────────────────────────
        {
            id: 'shop_status',
            accessorKey: 'shop_status',
            header: ({ column }) => <DataGridColumnHeader title="SHOP STATUS" column={column} />,
            cell: ({ row }) => <span className="text-xs">{(row.original as any).shop_status || '-'}</span>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: string) => value || '-' },
        },

        // ─── On Hold ────────────────────────────────────────────────────────────
        {
            id: "on_hold",
            accessorKey: "status_id",
            accessorFn: (row) => {
                const fabId = row.fab_id;
                if (optimisticUpdates[fabId] !== undefined) return optimisticUpdates[fabId] === 0;
                return row.status_id === 0;
            },
            header: ({ column }) => <DataGridColumnHeader title="ON HOLD" column={column} />,
            cell: ({ row }) => {
                const fabId = parseInt(row.original.fab_id);
                const isLoading = loadingStates[fabId] || false;
                const isDisabled = isLoading || !canToggleOnHold;
                const isChecked = optimisticUpdates[row.original.fab_id] !== undefined
                    ? optimisticUpdates[row.original.fab_id] === 0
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
                                const newStatusId = checked ? 0 : 1;
                                const fabIdStr = row.original.fab_id;
                                setOptimisticUpdates(prev => ({ ...prev, [fabIdStr]: newStatusId }));
                                setLoadingStates(prev => ({ ...prev, [fabId]: true }));
                                setSuppressParentRefresh(true);
                                try {
                                    await toggleFabOnHold({ fab_id: fabId, on_hold: checked, reason: hold.reason }).unwrap();
                                    setTimeout(() => {
                                        setSuppressParentRefresh(false);
                                        setOptimisticUpdates(prev => { const s = { ...prev }; delete s[fabIdStr]; return s; });
                                    }, 2000);
                                } catch {
                                    setOptimisticUpdates(prev => { const s = { ...prev }; delete s[row.original.fab_id]; return s; });
                                    setSuppressParentRefresh(false);
                                } finally {
                                    setLoadingStates(prev => { const s = { ...prev }; delete s[fabId]; return s; });
                                }
                            }}
                            aria-label="Toggle on hold"
                        />
                        {isLoading && (
                            <div className="ml-2">
                                <div className="h-4 w-4 border-2 border-input border-t-gray-600 rounded-full animate-spin" />
                            </div>
                        )}
                    </div>
                );
            },
            // Sorted on the server (on-hold FABs first or last across all pages).
            enableSorting: true,
            sortDescFirst: true,
            size: 80,
            meta: {
                format: (value: boolean) => value ? 'On Hold' : 'Active',
            },
        },
    ], [
        getPath, path, dateRange, enableMultiSelect, effectiveSelectedRows,
        filteredData, loadingStates, optimisticUpdates, onRescheduleClick,
        onReassignDrafterClick, drafterColumnVisible, canAddNote, pageRole,
        onReassignCNCClick, setSelectedRows
    ]);

    // ── Filter columns ──────────────────────────────────────────────────────
    // Sorting happens on the server for the whole list, so a column it cannot sort gets no sort control.
    const serverSorting = useBackendPagination && !!serverSortKeys;
    const columns = useMemo(() => {
        const sortable = (column: ColumnDef<IJob>): ColumnDef<IJob> =>
            serverSorting && column.enableSorting !== false && !isServerSortable(column.id, serverSortKeys!)
                ? { ...column, enableSorting: false }
                : column;
        return baseColumns.map(sortable).filter(column => {
            if (column.id === 'actions') return true;
            if (column.id === 'select') return enableMultiSelect;
            if (column.id === 'drafter') {
                if (visibleColumns?.length) return visibleColumns.includes('drafter') && showDrafterColumn;
                return showDrafterColumn;
            }
            if (column.id === 'on_hold') return true;
            if (visibleColumns?.length && column.id) return visibleColumns.includes(column.id);
            const accessor = (column as any).accessorKey;
            if (accessor && accessor !== 'id') {
                return filteredData.some(
                    job => job[accessor as keyof IJob] != null && job[accessor as keyof IJob] !== ''
                );
            }
            return true;
        });
    }, [baseColumns, filteredData, visibleColumns, enableMultiSelect, showDrafterColumn, canToggleOnHold, serverSorting, serverSortKeys]);

    const table = useReactTable({
        columns,
        data: filteredData,
        pageCount: useBackendPagination
            ? Math.ceil(totalRecords / pagination.pageSize)
            : Math.ceil(filteredData.length / pagination.pageSize),
        state: { pagination, sorting },
        onPaginationChange: setPagination,
        onSortingChange: (updater) => {
            setSorting(updater);
            // A new order over the whole list starts again from its first page.
            if (serverSorting) setPagination((previous) => ({ ...previous, pageIndex: 0 }));
        },
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        manualPagination: useBackendPagination,
        manualSorting: serverSorting,
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
        meta: {
            getRowAttributes: (row: any) => ({
                'data-fab-type': row.original.fab_type?.toLowerCase()
            })
        }
    });

    return (
        <DataGrid
            table={table}
            recordCount={useBackendPagination ? totalRecords : filteredData.length}
            isLoading={isLoading}
            // groupByDate
            // dateKey="date"
            tableLayout={{
                columnsPinnable: true,
                columnsMovable: true,
                columnsVisibility: true,
                columnsResizable: true,
                cellBorder: true,
                headerSticky: true,
            }}
            onRowClick={onRowClick ? (row) => handleRowClickInternal(row) : undefined}
        >
            <Card>
                <CardHeader className="py-3.5 border-b">
                    <CardHeading>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            {/* Search input with type selector */}
                            <div className="relative flex items-center">
                                <Select
                                    value={effectiveSearchType}
                                    onValueChange={v => setEffectiveSearchType(v as 'fab_id' | 'job_number' | 'job_name' | 'account_name')}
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
                                        placeholder={`Search by ${effectiveSearchType.replace('_', ' ')}`}
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                        className="ps-9 w-[230px] h-[34px] rounded-s-none"
                                    />
                                    {/* Always shown while there is text: hiding it during a search made the
                                        first click land on nothing, so clearing took several clicks (P1-11). */}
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
                            <Select value={fabTypeFilter} onValueChange={setFabTypeFilter}>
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

                            {/* Current stage filter */}
                            <Select value={currentStageFilter} onValueChange={setCurrentStageFilter}>
                                <SelectTrigger className="w-[200px] h-[34px]">
                                    <SelectValue placeholder="Current Stage" />
                                </SelectTrigger>
                                <SelectContent className="max-h-[220px] overflow-y-auto">
                                    <SelectItem value="all">All Current Stages</SelectItem>
                                    {stageFilterOptions.map(option => (
                                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {/* Install status filter */}
                            <Select value={installStatusFilter} onValueChange={setInstallStatusFilter}>
                                <SelectTrigger className="w-[170px] h-[34px]">
                                    <SelectValue placeholder="Install Status" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Install Status</SelectItem>
                                    <SelectItem value="complete">Complete</SelectItem>
                                    <SelectItem value="incomplete">Incomplete</SelectItem>
                                </SelectContent>
                            </Select>

                            {/* FAB status filter */}
                            <Select
                                value={statusFilter}
                                onValueChange={(value) => onStatusFilterChange?.(value as typeof statusFilter)}
                            >
                                <SelectTrigger className="w-[150px] h-[34px]">
                                    <SelectValue placeholder="FAB Status" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All FAB Statuses</SelectItem>
                                    <SelectItem value="active">Active</SelectItem>
                                    <SelectItem value="on_hold">On Hold</SelectItem>
                                    {canRemoveFab && <SelectItem value="archived">Archived</SelectItem>}
                                </SelectContent>
                            </Select>

                            {/* Schedule filter */}
                            {showScheduleFilter && (
                                <Select value={scheduleFilter} onValueChange={setScheduleFilter}>
                                    <SelectTrigger className="w-auto h-[34px]">
                                        <SelectValue placeholder="Schedule Status" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Schedule Status</SelectItem>
                                        <SelectItem value="scheduled">Scheduled</SelectItem>
                                        <SelectItem value="unscheduled">Unscheduled</SelectItem>
                                    </SelectContent>
                                </Select>
                            )}

                            {/* Stage filter (super admin) */}
                            {isSuperAdmin && (
                                <Select onValueChange={handleStageFilterChange}>
                                    <SelectTrigger className="w-[170px] h-[34px]">
                                        <SelectValue placeholder="Go to stage" />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-[200px] overflow-y-auto">
                                        <SelectItem value="all">All Stages</SelectItem>
                                        {Object.values(JOB_STAGES).map(stage => (
                                            <SelectItem key={stage.stage} value={stage.stage}>{stage.title}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>
                    </CardHeading>

                    <CardToolbar>
                        {/* Sales Person filter */}
                        {showSalesPersonFilter && uniqueSalesPersons.length > 0 && (
                            <Select value={salesPersonFilter} onValueChange={setSalesPersonFilter}>
                                <SelectTrigger className="w-[180px] h-[34px]">
                                    <SelectValue placeholder={salesPersonFilterLabel} />
                                </SelectTrigger>
                                <SelectContent className="max-h-[200px] overflow-y-auto">
                                    <SelectItem value="all">
                                        {salesPersonFilterLabel.includes("Templater") ? "All Templaters" : "All Sales Persons"}
                                    </SelectItem>
                                    <SelectItem value="no_sales_person">
                                        {salesPersonFilterLabel.includes("Templater") ? "No Templater" : "No Sales Person"}
                                    </SelectItem>
                                    {uniqueSalesPersons.map(person => (
                                        <SelectItem key={person || 'N/A'} value={person || ''}>{person || 'N/A'}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}

                        {savedView && <SavedViewControl view={savedView} />}

                        {/* Templater filter */}
                        {showTemplaterFilter && templaters.length > 0 && (
                            <Select value={templaterFilter} onValueChange={setTemplaterFilter}>
                                <SelectTrigger className="w-[180px] h-[34px]">
                                    <SelectValue placeholder="Filter by Templater" />
                                </SelectTrigger>
                                <SelectContent className="max-h-[200px] overflow-y-auto">
                                    <SelectItem value="all">All Templaters</SelectItem>
                                    <SelectItem value="no_templater">No Templater Assigned</SelectItem>
                                    {templaters.map(t => (
                                        <SelectItem key={t} value={t}>{t}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}

                        {/* Assign Drafter button */}
                        {showAssignDrafterButton && (
                            <Button variant="outline" onClick={onAssignDrafterClick} disabled={selectedRows.length === 0}>
                                Assign Drafter ({selectedRows.length})
                            </Button>
                        )}

                        {/* Assign CNC Operator button */}
                        {showAssignCNCButton && (
                            <Button variant="outline" onClick={onAssignCNCClick} disabled={selectedRows.length === 0}>
                                Assign CNC ({selectedRows.length})
                            </Button>
                        )}

                        {/* Export CSV – controlled by canExport */}
                        {canExport && (exportAll ? (
                            <DataGridExportMenu table={table} filename="FabId" allPages={exportAll} totalRows={totalRecords} />
                        ) : (
                            <Button variant="outline" onClick={() => exportTableToCSV(table, "FabId")}>
                                Export CSV
                            </Button>
                        ))}
                    </CardToolbar>
                </CardHeader>

                <CardTable>
                    <ScrollArea ref={scrollAreaRef} className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-200px)] [&>[data-radix-scroll-area-viewport]]:pb-4">
                        <DataGridTable />
                        <ScrollBar orientation="horizontal" className="h-3 bg-scrollbar-track" />
                    </ScrollArea>
                </CardTable>

                <CardFooter>
                    <DataGridPagination />
                </CardFooter>
                {holdReasonDialog}
            </Card>
        </DataGrid>
    );
};