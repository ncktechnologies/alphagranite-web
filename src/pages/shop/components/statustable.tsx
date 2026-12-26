import { useSessionState } from '@/hooks/use-session-state';
import { useColumnPinning } from '@/hooks/use-column-pinning';
import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { flexRender } from '@tanstack/react-table';
import {
    ColumnDef,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    SortingState,
    useReactTable,
    ExpandedState,
    getExpandedRowModel,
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
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
    Search, CalendarDays, X, ChevronLeft, ChevronRight,
    ChevronDown, ChevronRight as ChevronRightIcon,
    EllipsisVertical, Eye, MessageSquare,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useGetFabsQuery, useGetFabTypesQuery } from '@/store/api/job';
import { useNavigate } from 'react-router';
import { Link } from 'react-router';
import { useTableState } from '@/hooks/use-table-state';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem,
    DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { exportTableToCSV } from '@/lib/exportToCsv';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { format, startOfDay, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { useCreateFabNoteMutation } from '@/store/api/job';
import { toast } from 'sonner';
import {
    Dialog, DialogContent, DialogHeader,
    DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useManageShopPlanTimerMutation } from '@/store/api/shopCutPlanning';
import { WorkPercentageModal } from '@/pages/operator/components/WorkPercentageModal';
import { SubmitWorkModal, type SubmitWorkData } from '@/pages/operator/components/SubmitWorkModal';
import { PlanTimerControl } from './PlanTimerControl';
import { EstDateNeeded } from './EstDateNeeded';
import { firstCutPlan } from './firstCutPlan';
import { getStageTimerStatus, STAGE_TIMER_OUTLINE, type PlanTimer, type PlanTimerAction } from './planTimer';
import { getLockedCellProps } from '@/components/ui/data-grid-table';

// ------------------ Types ------------------
export interface ShopStatusPlan {
    plan_id: number;
    planning_section_id: number;
    plan_name: string;
    workstation_name: string;
    operator_name: string;
    estimated_hours: number;
    scheduled_start_date: string;
    work_percentage: number;
    notes: string | null;
    operator_id?: number;
    workstation_id?: number;
    timer?: PlanTimer | null;
}

export interface StageProgress {
    completed: number;
    percent: number;
    total: number;
    unit: string;
}

export interface ShopStatusFab {
    fab_id: string;
    fab_type: string;
    job_no: string;
    job_id?: number;
    job_name: string;
    acct_name?: string;
    input_area?: string;
    stone_type_name?: string;
    stone_color_name?: string;
    stone_thickness_value?: string;
    edge_name?: string;
    pieces: number;
    total_sq_ft: number;
    wj_total: number;
    edging_total: number;
    miter_total: number;
    cnc_total: number;
    cut_progress: StageProgress;
    wj_progress: StageProgress;
    edging_progress: StageProgress;
    miter_progress: StageProgress;
    cnc_progress: StageProgress;
    touchup_progress: StageProgress;
    shop_est_completion_date?: string;
    cut_date_scheduled?: string;
    install_date?: string;
    percent_complete: number;
    notes?: string | null;
    has_pending_shop_revision?: boolean;
    needs_shop_est_date?: boolean;
    plans: ShopStatusPlan[];
    date_group: string;
    month_group: string;
    shop_date_schedule?: string;
}

export type ShopStatusRow = {
    type: 'fab';
    data: ShopStatusFab;
    subRows: ShopStatusRow[];
} | {
    type: 'plan';
    fab_id: string;
    plan: ShopStatusPlan;
    stage_total: number;
    stage_unit: string;
    stage_percent: number;
    date_group: string;
    subRows: ShopStatusRow[];
};

interface DayGroup {
    dayKey: string;
    dayDisplay: string;
    parents: ShopStatusRow[];
    totals: GroupTotals;
}

interface MonthGroup {
    monthKey: string;
    monthDisplay: string;
    days: DayGroup[];
    totals: GroupTotals;
}

interface GroupTotals {
    pieces: number;
    sqft: number;
    wj: number;
    edging: number;
    miter: number;
    cnc: number;
}

interface ShopStatusTableProps {
    isLoading?: boolean;
    canAddNote?: boolean;
    canExport?: boolean;
    canControlTimers?: boolean;
}

// Stage column → planning_section_id, for the running/paused timer outline
const STAGE_SECTION_BY_COLUMN: Record<string, number> = { cut: 7, wj: 8, edging: 9, miter: 2, cnc: 1, handwork: 6 };

type TimerDialog = { action: 'pause' | 'stop'; fabId: string; plan: ShopStatusPlan };

// ─── UTC‑safe date parsing ──────────────────────────────────────────────────
const parseDateForDisplay = (s: string | undefined): Date | undefined => {
    if (!s || typeof s !== 'string' || s.trim() === '') return undefined;
    try {
        const date = parseISO(s);
        if (isNaN(date.getTime())) return undefined;
        return date;
    } catch {
        return undefined;
    }
};

const safeFormatDate = (dateStr: string | undefined, formatStr: string): string => {
    const date = parseDateForDisplay(dateStr);
    if (!date || isNaN(date.getTime())) return '—';
    try {
        return format(date, formatStr);
    } catch {
        return '—';
    }
};

// Mapping of planning_section_id to stage details
const stageMapping = [
    { id: 7, name: 'cut', unit: 'SF' },
    { id: 8, name: 'wj', unit: 'LF' },
    { id: 9, name: 'edging', unit: 'LF' },
    { id: 2, name: 'miter', unit: 'LF' },
    { id: 1, name: 'cnc', unit: 'LF' },
    { id: 6, name: 'handwork', unit: 'SF' },
];

const getStageInfo = (id: number) => stageMapping.find(s => s.id === id) || null;

const getTotalForStage = (fab: any, sectionId: number): number => {
    switch (sectionId) {
        case 7: return fab.total_sqft || 0;
        case 8: return fab.wj_linft || 0;
        case 9: return fab.edging_linft || 0;
        case 2: return fab.miter_linft || 0;
        case 1: return fab.cnc_linft || 0;
        case 6: return fab.total_sqft || 0;
        default: return 0;
    }
};

const emptyTotals = (): GroupTotals => ({ pieces: 0, sqft: 0, wj: 0, edging: 0, miter: 0, cnc: 0 });

const addToTotals = (acc: GroupTotals, fab: ShopStatusFab): GroupTotals => ({
    pieces: acc.pieces + fab.pieces,
    sqft: acc.sqft + fab.total_sq_ft,
    wj: acc.wj + fab.wj_total,
    edging: acc.edging + fab.edging_total,
    miter: acc.miter + fab.miter_total,
    cnc: acc.cnc + fab.cnc_total,
});

// ------------------ Progress Bar (plan rows only) ------------------
const ProgressBar: React.FC<{ total: number; percent: number; unit: string }> = ({ total, percent, unit }) => {
    const displayPercent = percent || 0;
    const barColor =
        displayPercent === 100 ? '#4caf50' :
            displayPercent >= 75 ? '#2196f3' :
                displayPercent >= 50 ? '#ff9800' :
                    displayPercent >= 25 ? '#f44336' : '#9e9e9e';

    return (
        <div className="flex flex-col gap-1 items-start min-w-[100px]">
            <p className="text-sm text-secondary-foreground">{total.toFixed(2)} {unit}</p>
            <div className="w-full bg-border rounded-full h-[6px] overflow-hidden">
                <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(displayPercent, 100)}%`, backgroundColor: barColor }}
                />
            </div>
            <p className="text-xs text-secondary-foreground">{displayPercent.toFixed(2)}%</p>
        </div>
    );
};

// ------------------ Add Note Dialog ------------------
interface AddNoteDialogProps {
    open: boolean;
    fabId: string;
    onClose: () => void;
}

const AddNoteDialog: React.FC<AddNoteDialogProps> = ({ open, fabId, onClose }) => {
    const [note, setNote] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [createFabNote] = useCreateFabNoteMutation();

    const handleSubmit = async () => {
        if (!note.trim()) { toast.warning('Please enter a note.'); return; }
        setIsSubmitting(true);
        try {
            await createFabNote({ fab_id: Number(fabId), note: note.trim(), stage: 'shop_status' }).unwrap();
            toast.success('Note added successfully.');
            setNote('');
            onClose();
        } catch {
            toast.error('Failed to add note.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
            <DialogContent className="sm:max-w-[440px]">
                <DialogHeader><DialogTitle>Add Note</DialogTitle></DialogHeader>
                <Textarea
                    placeholder="Type your note here..."
                    className="min-h-[120px] resize-none"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                />
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
                    <Button onClick={handleSubmit} disabled={isSubmitting}>
                        {isSubmitting ? 'Saving...' : 'Save Note'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

// ------------------ Actions Cell ------------------
interface ActionsCellProps {
    fabId: string;
    onAddNote: (fabId: string) => void;
    canAddNote?: boolean;
}

const ActionsCell: React.FC<ActionsCellProps> = ({ fabId, onAddNote, canAddNote = false }) => {
    const navigate = useNavigate();
    return (
        <div className="flex items-center justify-center">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="h-8 w-8 p-0" onClick={(e) => e.stopPropagation()}>
                        <EllipsisVertical className="h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={(e) => { e.stopPropagation(); navigate(`/shop/fab/${fabId}`); }}>
                        <Eye className="mr-2 h-4 w-4" />View Details
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {canAddNote && (
                        <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onAddNote(fabId); }}>
                            <MessageSquare className="mr-2 h-4 w-4" />Add Note
                        </DropdownMenuItem>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
};

// ------------------ Main Component ------------------
const ShopStatusTable: React.FC<ShopStatusTableProps> = ({ isLoading: externalLoading, canAddNote = false, canExport = false, canControlTimers = false }) => {
    const tableState = useTableState({
        tableId: 'shop-status-table',
        defaultPagination: { pageIndex: 0, pageSize: 25 },
        defaultDateFilter: 'all',
        persistState: true,
    });

    const [sorting, setSorting] = useState<SortingState>([]);
    const [searchType, setSearchType] = useSessionState<'fab_id' | 'job_number' | 'job_name' | 'account_name'>('search-type:shop-status', 'fab_id');
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [fabTypeFilter, setFabTypeFilter] = useState<string>('all');
    const [expanded, setExpanded] = useState<ExpandedState>({});
    const [itemsPerPage, setItemsPerPage] = useState<number>(25);
    const [currentPage, setCurrentPage] = useState<number>(1);

    // collapsed state for month groups and day groups
    const [collapsedMonths, setCollapsedMonths] = useState<Set<string>>(new Set());
    const [collapsedDays, setCollapsedDays] = useState<Set<string>>(new Set());

    const { pagination, setPagination, searchQuery, setSearchQuery, dateRange, setDateRange } = tableState;

    // ─── Sync tempDateRange with persisted dateRange ──────────────────────────────────
    useEffect(() => {
        setTempDateRange(dateRange);
    }, [dateRange]);

    useEffect(() => {
        setCurrentPage(pagination.pageIndex + 1);
        setItemsPerPage(pagination.pageSize);
    }, [pagination]);

    const [noteDialogFabId, setNoteDialogFabId] = useState<string | null>(null);

    const queryParams = useMemo(() => ({
        current_stage: 'shop',
        skip: (currentPage - 1) * itemsPerPage,
        limit: itemsPerPage,
        // plan_view: 'all',
        ...(searchQuery && { search: searchQuery }),
        ...(fabTypeFilter !== 'all' && { fab_type: fabTypeFilter }),
        ...(searchType && { type: searchType }),
    }), [searchQuery, fabTypeFilter, currentPage, itemsPerPage]);

    // Poll so timers started or paused by operators show up without a reload.
    const { data: fabsData, isLoading: isApiLoading, refetch: refetchFabs, fulfilledTimeStamp: fabsReceivedAt } = useGetFabsQuery(queryParams);
    // When this list arrived, for the plan timers (read through a ref so the columns are not rebuilt on every refresh).
    const fabsReceivedAtRef = useRef(fabsReceivedAt);
    fabsReceivedAtRef.current = fabsReceivedAt;

    // ─── Shop cut plan timers ─────────────────────────────────────────────────
    const [manageTimer] = useManageShopPlanTimerMutation();
    const [timerDialog, setTimerDialog] = useState<TimerDialog | null>(null);
    const [busyPlanId, setBusyPlanId] = useState<number | null>(null);

    const sendTimerAction = useCallback(async (
        plan: ShopStatusPlan,
        action: PlanTimerAction,
        extra: { work_percentage?: number; note?: string } = {},
    ) => {
        setBusyPlanId(plan.plan_id);
        try {
            await manageTimer({
                plan_id: plan.plan_id,
                data: { action, timestamp: new Date().toISOString(), ...extra },
            }).unwrap();
            await refetchFabs();
        } finally {
            setBusyPlanId(null);
        }
    }, [manageTimer, refetchFabs]);

    const timerErrorMessage = (error: unknown, fallback: string) => {
        const data = (error as { data?: { detail?: string; message?: string } } | undefined)?.data;
        return data?.detail || data?.message || fallback;
    };

    const handleTimerAction = useCallback(async (fabId: string, plan: ShopStatusPlan, action: PlanTimerAction) => {
        if (action === 'pause' || action === 'stop') {
            setTimerDialog({ action, fabId, plan });
            return;
        }
        try {
            await sendTimerAction(plan, action, {
                note: action === 'start' ? 'Timer started from Shop Status' : 'Timer resumed from Shop Status',
            });
            toast.success(action === 'start' ? 'Timer started' : 'Timer resumed');
        } catch (error) {
            toast.error(timerErrorMessage(error, `Failed to ${action} timer`));
        }
    }, [sendTimerAction]);

    const handlePauseSaved = async (percentage: number, notes?: string) => {
        if (!timerDialog) return;
        try {
            await sendTimerAction(timerDialog.plan, 'pause', {
                work_percentage: percentage,
                note: notes || 'Timer paused from Shop Status',
            });
            setTimerDialog(null);
            toast.success('Timer paused');
        } catch (error) {
            toast.error(timerErrorMessage(error, 'Failed to pause timer'));
        }
    };

    // SubmitWorkModal shows the success/error toast and closes itself.
    const handleStopSubmitted = async (data: SubmitWorkData) => {
        if (!timerDialog) return;
        try {
            await sendTimerAction(timerDialog.plan, 'stop', {
                work_percentage: data.work_percentage,
                note: data.notes || `Work submitted from Shop Status - ${data.work_percentage}% complete`,
            });
        } catch (error) {
            throw { data: { message: timerErrorMessage(error, 'Failed to stop timer') } };
        }
    };
    const { data: fabTypesData } = useGetFabTypesQuery();

    const fabTypes = useMemo(() => {
        if (!fabTypesData) return [];
        let rawData: any[] = [];
        if (Array.isArray(fabTypesData)) rawData = fabTypesData;
        else if (typeof fabTypesData === 'object' && 'data' in fabTypesData) rawData = (fabTypesData as any).data || [];
        const extractName = (item: { name: string } | string) =>
            typeof item === 'string' ? item : (typeof item === 'object' && item !== null ? item.name || String(item) : String(item));
        return rawData.map(extractName);
    }, [fabTypesData]);

    const fabs = useMemo(() => {
        if (!fabsData) return [];
        return Array.isArray(fabsData.data) ? fabsData.data : [];
    }, [fabsData]);

    const totalRecords = fabsData?.total || 0;

    const fabTypeColorMap: Record<string, string> = {
        standard: '#9eeb47',
        'fab only': '#5bd1d7',
        'cust redo': '#f0bf4c',
        resurface: '#d094ea',
        'fast track': '#f59794',
        'ag redo': '#f5cc94',
    };

    const getFabColor = (fabType: string | undefined): string => {
        if (!fabType) return '#e2e4ed';
        return fabTypeColorMap[fabType.toLowerCase()] || '#e2e4ed';
    };

    const stageColumnIds = new Set(['cut', 'wj', 'edging', 'miter', 'cnc', 'handwork', 'percent_complete']);

    const getStagePercent = (fab: ShopStatusFab, columnId: string): number => {
        switch (columnId) {
            case 'cut': return fab.cut_progress.percent;
            case 'wj': return fab.wj_progress.percent;
            case 'edging': return fab.edging_progress.percent;
            case 'miter': return fab.miter_progress.percent;
            case 'cnc': return fab.cnc_progress.percent;
            case 'handwork': return fab.touchup_progress.percent;
            case 'percent_complete': return fab.percent_complete;
            default: return 0;
        }
    };

    // ------------------ Transform API data → ShopStatusRow tree ------------------
    const tableData: ShopStatusRow[] = useMemo(() => {
        return fabs.map((fab: any): ShopStatusRow => {
            const rawDate = fab.shop_est_completion_date;
            const dayKey = rawDate ? safeFormatDate(rawDate, 'yyyy-MM-dd') : 'unscheduled';
            const monthKey = rawDate ? safeFormatDate(rawDate, 'yyyy-MM') : 'unscheduled';

            const getPlanPercent = (sectionId: number): number => {
                const plan = (fab.plans || []).find((p: any) => p.planning_section_id === sectionId);
                return plan?.work_percentage || 0;
            };

            const buildProgress = (sectionId: number): StageProgress => {
                const info = getStageInfo(sectionId);
                const unit = info?.unit || 'SF';
                const total = getTotalForStage(fab, sectionId);
                const percent = getPlanPercent(sectionId);
                return { completed: total * (percent / 100), percent, total, unit };
            };

            const fabData: ShopStatusFab = {
                fab_id: String(fab.id),
                fab_type: fab.fab_type || 'N/A',
                job_no: fab.job_details?.job_number || 'N/A',
                job_id: fab.job_details?.id || undefined,
                job_name: fab.job_details?.name || 'N/A',
                acct_name: fab.account_name,
                input_area: fab.input_area,
                stone_type_name: fab.stone_type_name,
                stone_color_name: fab.stone_color_name,
                stone_thickness_value: fab.stone_thickness_value,
                edge_name: fab.edge_name,
                pieces: fab.no_of_pieces || 0,
                total_sq_ft: fab.total_sqft || 0,
                wj_total: fab.wj_linft || 0,
                edging_total: fab.edging_linft || 0,
                miter_total: fab.miter_linft || 0,
                cnc_total: fab.cnc_linft || 0,
                cut_progress: buildProgress(7),
                wj_progress: buildProgress(8),
                edging_progress: buildProgress(9),
                miter_progress: buildProgress(2),
                cnc_progress: buildProgress(1),
                touchup_progress: buildProgress(6),
                shop_est_completion_date: fab.shop_est_completion_date,
                cut_date_scheduled: firstCutPlan(fab.plans || [])?.scheduled_start_date ?? undefined,
                install_date: fab.install_details?.scheduled_install_date || null,
                percent_complete: fab.percentage_completion || 0,
                notes: fab.notes ? (Array.isArray(fab.notes) ? fab.notes.join(', ') : fab.notes) : null,
                has_pending_shop_revision: !!fab.has_pending_shop_revision,
                needs_shop_est_date: !!fab.needs_shop_est_date,
                plans: fab.plans || [],
                date_group: dayKey,
                month_group: monthKey,
                shop_date_schedule: fab.shop_date_schedule,
            };

            const subRows: ShopStatusRow[] = (fab.plans || []).map((plan: any): ShopStatusRow => {
                const stageInfo = getStageInfo(plan.planning_section_id);
                return {
                    type: 'plan',
                    fab_id: String(fab.id),
                    plan: {
                        plan_id: plan.id,
                        planning_section_id: plan.planning_section_id,
                        plan_name: plan.plan_name || stageInfo?.name?.toUpperCase() || 'PLAN',
                        workstation_name: plan.workstation_name || '-',
                        operator_name: plan.operator_name || '-',
                        estimated_hours: plan.estimated_hours || 0,
                        scheduled_start_date: plan.scheduled_start_date,
                        work_percentage: plan.work_percentage || 0,
                        notes: plan.notes,
                        operator_id: plan.operator_id,
                        workstation_id: plan.workstation_id,
                        timer: plan.timer,
                    },
                    stage_total: getTotalForStage(fab, plan.planning_section_id),
                    stage_unit: stageInfo?.unit || 'SF',
                    stage_percent: plan.work_percentage || 0,
                    date_group: dayKey,
                    subRows: [],
                };
            });

            return { type: 'fab', data: fabData, subRows };
        });
    }, [fabs]);

    // ------------------ Client-side Filtering (with UTC‑safe date parsing) ------------------
    const filteredData = useMemo(() => {
        let result = tableData;
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            result = result.filter(r =>
                r.type === 'fab' && (
                    r.data.job_no.toLowerCase().includes(q) ||
                    r.data.fab_id.toLowerCase().includes(q) ||
                    (r.data.acct_name && r.data.acct_name.toLowerCase().includes(q)) ||
                    (r.data.job_name && r.data.job_name.toLowerCase().includes(q))
                )
            );
        }
        if (fabTypeFilter !== 'all') {
            result = result.filter(r =>
                r.type === 'fab' && r.data.fab_type.toLowerCase() === fabTypeFilter.toLowerCase()
            );
        }
        if (dateRange?.from && dateRange?.to) {
            const start = startOfDay(dateRange.from);
            const end = startOfDay(dateRange.to);
            end.setHours(23, 59, 59, 999);
            result = result.filter(r => {
                if (r.type !== 'fab' || !r.data.shop_est_completion_date) return false;
                const d = parseISO(r.data.shop_est_completion_date);
                return d >= start && d <= end;
            });
        }
        return result;
    }, [tableData, searchQuery, fabTypeFilter, dateRange]);

    // ------------------ Build two-level month → day grouping (with UTC‑safe parsing) ------------------
    const monthGroups = useMemo((): MonthGroup[] => {
        const monthMap = new Map<string, Map<string, ShopStatusRow[]>>();

        filteredData.forEach(row => {
            if (row.type !== 'fab') return;
            const mk = row.data.month_group;
            const dk = row.data.date_group;
            if (!monthMap.has(mk)) monthMap.set(mk, new Map());
            const dayMap = monthMap.get(mk)!;
            if (!dayMap.has(dk)) dayMap.set(dk, []);
            dayMap.get(dk)!.push(row);
        });

        const sortedMonthKeys = Array.from(monthMap.keys()).sort((a, b) => {
            if (a === 'unscheduled') return 1;
            if (b === 'unscheduled') return -1;
            return a.localeCompare(b);
        });

        return sortedMonthKeys.map(mk => {
            const dayMap = monthMap.get(mk)!;
            const sortedDayKeys = Array.from(dayMap.keys()).sort((a, b) => {
                if (a === 'unscheduled') return 1;
                if (b === 'unscheduled') return -1;
                return a.localeCompare(b);
            });

            let monthTotals = emptyTotals();

            const days: DayGroup[] = sortedDayKeys.map(dk => {
                const parents = dayMap.get(dk)!;
                let dayTotals = emptyTotals();
                parents.forEach(p => {
                    if (p.type === 'fab') dayTotals = addToTotals(dayTotals, p.data);
                });
                monthTotals = {
                    pieces: monthTotals.pieces + dayTotals.pieces,
                    sqft: monthTotals.sqft + dayTotals.sqft,
                    wj: monthTotals.wj + dayTotals.wj,
                    edging: monthTotals.edging + dayTotals.edging,
                    miter: monthTotals.miter + dayTotals.miter,
                    cnc: monthTotals.cnc + dayTotals.cnc,
                };

                // ── UTC‑safe day display ──
                const dayDisplay = dk !== 'unscheduled'
                    ? format(parseISO(dk), 'EEE MM/dd/yyyy')
                    : '';

                return { dayKey: dk, dayDisplay, parents, totals: dayTotals };
            });

            // ── UTC‑safe month display ──
            const monthDisplay = mk !== 'unscheduled'
                ? format(parseISO(mk + '-01'), 'MMMM yyyy').toUpperCase()
                : 'UNSCHEDULED';

            return { monthKey: mk, monthDisplay, days, totals: monthTotals };
        });
    }, [filteredData]);

    // ------------------ Overall totals ------------------
    const overallTotals = useMemo((): GroupTotals => {
        return filteredData.reduce((acc, row) => {
            if (row.type !== 'fab') return acc;
            return addToTotals(acc, row.data);
        }, emptyTotals());
    }, [filteredData]);

    // ------------------ Column Definitions ------------------
    const columns = useMemo<ColumnDef<ShopStatusRow>[]>(() => [
        {
            id: 'expander',
            header: () => null,
            cell: ({ row }) => {
                if (row.original.type === 'fab' && row.original.subRows.length > 0) {
                    return (
                        <button onClick={(e) => { e.stopPropagation(); row.toggleExpanded(); }} className="p-1 hover:bg-accent rounded">
                            {row.getIsExpanded() ? <ChevronDown className="h-4 w-4" /> : <ChevronRightIcon className="h-4 w-4" />}
                        </button>
                    );
                }
                return <div className="w-6" />;
            },
            size: 36,
            meta: { format: () => '' },
        },
        {
            id: 'actions',
            header: () => null,
            cell: ({ row }) => {
                if (row.original.type !== 'fab') return null;
                return <ActionsCell fabId={row.original.data.fab_id} onAddNote={(id) => setNoteDialogFabId(id)} canAddNote={canAddNote} />;
            },
            size: 48,
            meta: { format: () => '' },
        },
        {
            id: 'estimated_completion_date',
            accessorFn: (r) => r.type === 'fab' ? r.data.shop_est_completion_date : null,
            header: ({ column }) => <DataGridColumnHeader title="EST. COMPLETION DATE" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'plan') {
                    return <span className="text-xs text-muted-foreground pl-4 font-semibold">{row.original.plan.plan_name} · {row.original.plan.workstation_name} · {row.original.plan.operator_name}</span>;
                }
                if (row.original.data.needs_shop_est_date && !row.original.data.shop_est_completion_date) {
                    return <EstDateNeeded />;
                }
                return null;
            },
            enableSorting: true,
            size: 230,
            meta: {
                format: (value, row) => {
                    if (row.type === 'plan') {
                        return `${row.plan.plan_name} · ${row.plan.workstation_name} · ${row.plan.operator_name}`;
                    }
                    if (row.data.needs_shop_est_date && !row.data.shop_est_completion_date) return 'Date needed';
                    return '';
                },
            },
        },
        {
            id: 'cut_date_scheduled',
            accessorFn: (r) => r.type === 'fab' ? r.data.cut_date_scheduled : null,
            header: ({ column }) => <DataGridColumnHeader title="CUT DATE SCHEDULED" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    const date = row.original.data.shop_date_schedule;
                    return <span className="text-sm text-secondary-foreground">{date ? format(parseISO(date), 'MM/dd/yyyy') : '-'}</span>;
                }
                if (row.original.type === 'plan') {
                    const date = row.original.plan.scheduled_start_date;
                    return <span className="text-xs text-muted-foreground pl-4">{date ? format(parseISO(date), 'MM/dd/yyyy') : '-'}</span>;
                }
                return null;
            },
            enableSorting: true,
            size: 160,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') {
                        return row.data.shop_date_schedule ? format(parseISO(row.data.shop_date_schedule), 'MM/dd/yyyy') : '-';
                    }
                    if (row.type === 'plan') {
                        return row.plan.scheduled_start_date ? format(parseISO(row.plan.scheduled_start_date), 'MM/dd/yyyy') : '-';
                    }
                    return '';
                },
            },
        },
        {
            id: 'install_date',
            accessorFn: (r) => r.type === 'fab' ? r.data.install_date : null,
            header: ({ column }) => <DataGridColumnHeader title="INSTALL DATE" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    const date = row.original.data.install_date;
                    return <span className="text-sm text-secondary-foreground">{date ? format(parseISO(date), 'MM/dd/yyyy') : '-'}</span>;
                }
                return null;
            },
            enableSorting: true,
            size: 100,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') {
                        return row.data.install_date ? format(parseISO(row.data.install_date), 'MM/dd/yyyy') : '-';
                    }
                    return '';
                },
            },
        },
        {
            id: 'fab_id',
            accessorFn: (r) => r.type === 'fab' ? r.data.fab_id : null,
            header: ({ column }) => <DataGridColumnHeader title="FAB ID" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    return (
                        <Link to={`/sales/${row.original.data.fab_id}`} className="text-sm text-secondary-foreground hover:underline cursor-pointer">
                            {row.original.data.fab_id}
                        </Link>
                    );
                }
                return null;
            },
            enableSorting: true,
            size: 80,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') return row.data.fab_id;
                    return '';
                },
            },
        },
        {
            id: 'job_no',
            accessorFn: (r) => r.type === 'fab' ? r.data.job_no : null,
            header: ({ column }) => <DataGridColumnHeader title="JOB NO" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    return row.original.data.job_id ? (
                        <Link to={`/job/details/${row.original.data.job_id}`} className="text-sm text-blue-600 hover:text-blue-800 hover:underline">
                            {row.original.data.job_no}
                        </Link>
                    ) : (
                        <span className="text-sm text-secondary-foreground">{row.original.data.job_no}</span>
                    );
                }
                return null;
            },
            enableSorting: true,
            size: 100,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') return row.data.job_no;
                    return '';
                },
            },
        },
        {
            id: 'fab_info',
            header: ({ column }) => <DataGridColumnHeader title="FAB INFO" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    const f = row.original.data;
                    const jobInfo = [f.acct_name, f.job_name].filter(Boolean);
                    const stoneInfo = [f.stone_type_name, f.stone_color_name, f.stone_thickness_value].filter(Boolean);
                    const materialInfo = [f.input_area ? `${f.input_area}` : '', f.edge_name || ''].filter(Boolean);
                    return (
                        <div className="flex gap-4 text-xs max-w-[400px]">
                            {(jobInfo.length > 0 || stoneInfo.length > 0) && (
                                <div className="flex-1 min-w-0">
                                    {jobInfo.length > 0 && <div className="truncate text-secondary-foreground" title={jobInfo.join(' - ')}>{jobInfo.join(' - ')}</div>}
                                    {stoneInfo.length > 0 && <div className="truncate text-secondary-foreground" title={stoneInfo.join(' - ')}>{stoneInfo.join(' - ')}</div>}
                                </div>
                            )}
                            {materialInfo.length > 0 && (
                                <div className="shrink-0 max-w-[45%] text-right">
                                    {materialInfo.map((info, idx) => <div key={idx} className="truncate text-secondary-foreground">{info}</div>)}
                                </div>
                            )}
                        </div>
                    );
                }
                if (row.original.type === 'plan') {
                    const { plan, fab_id } = row.original;
                    const parentFab = row.getParentRow()?.original;
                    const pendingRevision = parentFab?.type === 'fab' && parentFab.data.has_pending_shop_revision;
                    return (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-4">
                            <span className="text-xs text-placeholder whitespace-nowrap">Estimated hrs: {plan.estimated_hours}h</span>
                            <PlanTimerControl
                                timer={plan.timer ?? undefined}
                                receivedAt={fabsReceivedAtRef.current}
                                canControl={canControlTimers}
                                busy={busyPlanId === plan.plan_id}
                                disabledReason={pendingRevision ? 'This FAB has a pending shop revision' : undefined}
                                onAction={(action) => handleTimerAction(fab_id, plan, action)}
                            />
                        </div>
                    );
                }
                return null;
            },
            size: 400,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') {
                        const parts = [
                            row.data.acct_name,
                            row.data.job_name,
                            row.data.input_area,
                            row.data.stone_type_name,
                            row.data.stone_color_name,
                            row.data.stone_thickness_value,
                            row.data.edge_name,
                        ].filter(Boolean);
                        return parts.join(' - ');
                    }
                    if (row.type === 'plan') {
                        return `Estimated hrs: ${row.plan.estimated_hours}h`;
                    }
                    return '';
                },
            },
        },
        {
            id: 'total_sq_ft',
            accessorFn: (r) => r.type === 'fab' ? r.data.total_sq_ft : null,
            header: ({ column }) => <DataGridColumnHeader title="TOTAL SQ FT" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') return <span className="text-sm text-secondary-foreground">{row.original.data.total_sq_ft.toFixed(2)}</span>;
                return null;
            },
            enableSorting: true,
            size: 120,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') return row.data.total_sq_ft.toFixed(2);
                    return '';
                },
            },
        },
        {
            id: 'cut',
            header: ({ column }) => <DataGridColumnHeader title="CUT SAW" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    const p = row.original.data.cut_progress;
                    return <div className="flex flex-col items-start leading-tight"><span className="text-sm text-secondary-foreground">{p.total.toFixed(2)} {p.unit}</span><span className="text-xs text-secondary-foreground">{p.percent.toFixed(2)}%</span></div>;
                }
                if (row.original.type === 'plan' && row.original.plan.planning_section_id === 7) {
                    return <ProgressBar total={row.original.stage_total} percent={row.original.stage_percent} unit={row.original.stage_unit} />;
                }
                return null;
            },
            size: 130,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') {
                        const p = row.data.cut_progress;
                        return `${p.total.toFixed(2)} ${p.unit} (${p.percent.toFixed(2)}%)`;
                    }
                    if (row.type === 'plan' && row.plan.planning_section_id === 7) {
                        return `${row.stage_total.toFixed(2)} ${row.stage_unit} (${row.stage_percent.toFixed(2)}%)`;
                    }
                    return '';
                },
            },
        },
        {
            id: 'wj',
            header: ({ column }) => <DataGridColumnHeader title="CUT WJ" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    const p = row.original.data.wj_progress;
                    return <div className="flex flex-col items-start leading-tight"><span className="text-sm text-secondary-foreground">{p.total.toFixed(2)} {p.unit}</span><span className="text-xs text-secondary-foreground">{p.percent.toFixed(2)}%</span></div>;
                }
                if (row.original.type === 'plan' && row.original.plan.planning_section_id === 8) {
                    return <ProgressBar total={row.original.stage_total} percent={row.original.stage_percent} unit={row.original.stage_unit} />;
                }
                return null;
            },
            size: 130,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') {
                        const p = row.data.wj_progress;
                        return `${p.total.toFixed(2)} ${p.unit} (${p.percent.toFixed(2)}%)`;
                    }
                    if (row.type === 'plan' && row.plan.planning_section_id === 8) {
                        return `${row.stage_total.toFixed(2)} ${row.stage_unit} (${row.stage_percent.toFixed(2)}%)`;
                    }
                    return '';
                },
            },
        },
        {
            id: 'edging',
            header: ({ column }) => <DataGridColumnHeader title="EDGING" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    const p = row.original.data.edging_progress;
                    return <div className="flex flex-col items-start leading-tight"><span className="text-sm text-secondary-foreground">{p.total.toFixed(1)} {p.unit}</span><span className="text-xs text-secondary-foreground">{p.percent.toFixed(1)}%</span></div>;
                }
                if (row.original.type === 'plan' && row.original.plan.planning_section_id === 9) {
                    return <ProgressBar total={row.original.stage_total} percent={row.original.stage_percent} unit={row.original.stage_unit} />;
                }
                return null;
            },
            size: 130,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') {
                        const p = row.data.edging_progress;
                        return `${p.total.toFixed(1)} ${p.unit} (${p.percent.toFixed(1)}%)`;
                    }
                    if (row.type === 'plan' && row.plan.planning_section_id === 9) {
                        return `${row.stage_total.toFixed(1)} ${row.stage_unit} (${row.stage_percent.toFixed(1)}%)`;
                    }
                    return '';
                },
            },
        },
        {
            id: 'miter',
            header: ({ column }) => <DataGridColumnHeader title="MITER" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    const p = row.original.data.miter_progress;
                    return <div className="flex flex-col items-start leading-tight"><span className="text-sm text-secondary-foreground">{p.total.toFixed(1)} {p.unit}</span><span className="text-xs text-secondary-foreground">{p.percent.toFixed(1)}%</span></div>;
                }
                if (row.original.type === 'plan' && row.original.plan.planning_section_id === 2) {
                    return <ProgressBar total={row.original.stage_total} percent={row.original.stage_percent} unit={row.original.stage_unit} />;
                }
                return null;
            },
            size: 130,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') {
                        const p = row.data.miter_progress;
                        return `${p.total.toFixed(1)} ${p.unit} (${p.percent.toFixed(1)}%)`;
                    }
                    if (row.type === 'plan' && row.plan.planning_section_id === 2) {
                        return `${row.stage_total.toFixed(1)} ${row.stage_unit} (${row.stage_percent.toFixed(1)}%)`;
                    }
                    return '';
                },
            },
        },
        {
            id: 'cnc',
            header: ({ column }) => <DataGridColumnHeader title="CNC" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    const p = row.original.data.cnc_progress;
                    return <div className="flex flex-col items-start leading-tight"><span className="text-sm text-secondary-foreground">{p.total.toFixed(1)} {p.unit}</span><span className="text-xs text-secondary-foreground">{p.percent.toFixed(1)}%</span></div>;
                }
                if (row.original.type === 'plan' && row.original.plan.planning_section_id === 1) {
                    return <ProgressBar total={row.original.stage_total} percent={row.original.stage_percent} unit={row.original.stage_unit} />;
                }
                return null;
            },
            size: 130,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') {
                        const p = row.data.cnc_progress;
                        return `${p.total.toFixed(1)} ${p.unit} (${p.percent.toFixed(1)}%)`;
                    }
                    if (row.type === 'plan' && row.plan.planning_section_id === 1) {
                        return `${row.stage_total.toFixed(1)} ${row.stage_unit} (${row.stage_percent.toFixed(1)}%)`;
                    }
                    return '';
                },
            },
        },
        {
            id: 'handwork',
            header: ({ column }) => <DataGridColumnHeader title="HANDWORK" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') {
                    const p = row.original.data.touchup_progress;
                    return <div className="flex flex-col items-start leading-tight"><span className="text-sm text-secondary-foreground">{p.total.toFixed(1)} {p.unit}</span><span className="text-xs text-secondary-foreground">{p.percent.toFixed(1)}%</span></div>;
                }
                if (row.original.type === 'plan' && row.original.plan.planning_section_id === 6) {
                    return <ProgressBar total={row.original.stage_total} percent={row.original.stage_percent} unit={row.original.stage_unit} />;
                }
                return null;
            },
            size: 130,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') {
                        const p = row.data.touchup_progress;
                        return `${p.total.toFixed(1)} ${p.unit} (${p.percent.toFixed(1)}%)`;
                    }
                    if (row.type === 'plan' && row.plan.planning_section_id === 6) {
                        return `${row.stage_total.toFixed(1)} ${row.stage_unit} (${row.stage_percent.toFixed(1)}%)`;
                    }
                    return '';
                },
            },
        },
        {
            id: 'percent_complete',
            accessorFn: (r) => r.type === 'fab' ? r.data.percent_complete : null,
            header: ({ column }) => <DataGridColumnHeader title="% COMPLETE" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') return <span className="text-sm text-secondary-foreground">{row.original.data.percent_complete.toFixed(2)}%</span>;
                if (row.original.type === 'plan') return <span className="text-xs text-muted-foreground">{row.original.stage_percent.toFixed(1)}%</span>;
                return null;
            },
            enableSorting: true,
            size: 140,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') return `${row.data.percent_complete.toFixed(2)}%`;
                    if (row.type === 'plan') return `${row.stage_percent.toFixed(1)}%`;
                    return '';
                },
            },
        },
        {
            id: 'fab_type',
            accessorFn: (r) => r.type === 'fab' ? r.data.fab_type : null,
            header: ({ column }) => <DataGridColumnHeader title="FAB TYPE" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') return <span className="text-sm text-secondary-foreground whitespace-nowrap">{row.original.data.fab_type}</span>;
                return null;
            },
            enableSorting: true,
            size: 130,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') return row.data.fab_type;
                    return '';
                },
            },
        },
        {
            id: 'pieces',
            accessorFn: (r) => r.type === 'fab' ? r.data.pieces : null,
            header: ({ column }) => <DataGridColumnHeader title="NO. OF PIECES" column={column} className="text-text-foreground text-[16px] font-normal" />,
            cell: ({ row }) => {
                if (row.original.type === 'fab') return <span className="text-sm text-secondary-foreground">{row.original.data.pieces}</span>;
                return null;
            },
            enableSorting: true,
            size: 130,
            meta: {
                format: (value, row) => {
                    if (row.type === 'fab') return String(row.data.pieces);
                    return '';
                },
            },
        },
    ], [canAddNote, canControlTimers, busyPlanId, handleTimerAction]);

    // ------------------ Table Instance ------------------
    // FAB columns start locked on the left so they stay in view when scrolling right;
    // the column menu locks/unlocks any column.
    const pinning = useColumnPinning('shop-status', ['expander', 'actions', 'fab_id', 'job_no']);
    const table = useReactTable({
        columns,
        data: filteredData,
        pageCount: Math.ceil(totalRecords / itemsPerPage),
        getRowId: (row) =>
            row.type === 'fab' ? row.data.fab_id : `plan-${row.fab_id}-${row.plan.plan_id}`,
        state: {
            pagination: { pageIndex: currentPage - 1, pageSize: itemsPerPage },
            sorting,
            expanded,
            columnPinning: pinning.columnPinning,
        },
        onColumnPinningChange: pinning.onColumnPinningChange,
        columnResizeMode: 'onEnd',
        enableColumnResizing: true,
        onPaginationChange: (updater) => {
            const next = typeof updater === 'function'
                ? updater({ pageIndex: currentPage - 1, pageSize: itemsPerPage })
                : updater;
            setCurrentPage(next.pageIndex + 1);
            setItemsPerPage(next.pageSize);
        },
        onSortingChange: setSorting,
        onExpandedChange: setExpanded,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getExpandedRowModel: getExpandedRowModel(),
        getSubRows: (row) => row.type === 'fab' && row.subRows.length > 0 ? row.subRows : undefined,
        manualPagination: true,
    });

    // ------------------ Pagination helpers ------------------
    const totalPages = Math.ceil(totalRecords / itemsPerPage) || 1;
    const startItem = totalRecords === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
    const endItem = Math.min(currentPage * itemsPerPage, totalRecords);

    const pageNumbers = useMemo(() => {
        const half = 2;
        let start = Math.max(1, currentPage - half);
        let end = Math.min(totalPages, currentPage + half);
        if (end - start < 4) {
            if (start === 1) end = Math.min(totalPages, start + 4);
            else start = Math.max(1, end - 4);
        }
        return Array.from({ length: end - start + 1 }, (_, i) => start + i);
    }, [currentPage, totalPages]);

    // ------------------ Helper: render a totals row ------------------
    const renderTotalsRow = (
        label: string,
        totals: GroupTotals,
        bgClass = 'bg-muted',
        labelColId = 'estimated_completion_date',
    ) => (
        <tr className={`${bgClass} font-medium border-b border-border`}>
            {/* Same left/center/right order as the header, so locked columns line up */}
            {[
                ...table.getLeftVisibleLeafColumns(),
                ...table.getCenterVisibleLeafColumns(),
                ...table.getRightVisibleLeafColumns(),
            ].map(col => {
                const id = col.id;
                const td = (content: React.ReactNode) => (
                    <td key={id} {...getLockedCellProps(col)} className="px-4 py-2 text-sm font-semibold text-secondary-foreground border-r border-border last:border-r-0 data-pinned:bg-inherit">
                        {content}
                    </td>
                );
                if (id === 'expander' || id === 'actions') return <td key={id} {...getLockedCellProps(col)} className="px-4 py-2 border-r border-border data-pinned:bg-inherit" />;
                if (id === labelColId) return td(label);
                if (id === 'pieces') return td(totals.pieces);
                if (id === 'total_sq_ft') return td(`${totals.sqft.toFixed(2)} SF`);
                if (id === 'wj') return td(`${totals.wj.toFixed(2)} LF`);
                if (id === 'edging') return td(`${totals.edging.toFixed(2)} LF`);
                if (id === 'miter') return td(`${totals.miter.toFixed(2)} LF`);
                if (id === 'cnc') return td(`${totals.cnc.toFixed(2)} LF`);
                return <td key={id} {...getLockedCellProps(col)} className="px-4 py-2 border-r border-border last:border-r-0 data-pinned:bg-inherit" />;
            })}
        </tr>
    );

    const isLoading = (isApiLoading && !fabsData) || externalLoading;

    // Toggle helpers
    const toggleMonth = (mk: string) => setCollapsedMonths(prev => {
        const next = new Set(prev);
        next.has(mk) ? next.delete(mk) : next.add(mk);
        return next;
    });

    const toggleDay = (dk: string) => setCollapsedDays(prev => {
        const next = new Set(prev);
        next.has(dk) ? next.delete(dk) : next.add(dk);
        return next;
    });

    const colCount = table.getVisibleFlatColumns().length;

    // ------------------ Render ------------------
    return (
        <>
            <DataGrid
                table={table}
                recordCount={totalRecords}
                isLoading={isLoading}
                groupByDate={false}
                tableLayout={{ columnsPinnable: true, columnsMovable: true, columnsVisibility: true, columnsResizable: true, cellBorder: true }}
            >
                <Card className="border border-border rounded-[12px] shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)]">

                    {/* ---- Filters ---- */}
                    <CardHeader className="flex flex-wrap items-center justify-between gap-2 py-3 border-b border-border px-5">
                        <div className="flex flex-wrap items-center gap-3">
                            <Select value={searchType} onValueChange={(value: 'fab_id' | 'job_number' | 'job_name' | 'account_name') => setSearchType(value)}>
                                <SelectTrigger className="w-[140px] h-[34px] border-border focus-visible:ring-0">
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
                                <Search className="size-4 text-text-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    placeholder={`Search by ${searchType.replace('_', ' ')}`}
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="ps-9 w-[280px] h-[34px] border-border focus-visible:ring-0"
                                    disabled={isLoading}
                                />
                                {searchQuery && (
                                    <Button size="icon" variant="ghost" className="absolute end-1.5 top-1/2 -translate-y-1/2 h-6 w-6" onClick={() => setSearchQuery('')}>
                                        <X className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>

                            <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className={cn('w-[210px] h-[34px] justify-start text-left font-normal border-border', !dateRange && 'text-muted-foreground')} disabled={isLoading}>
                                        <CalendarDays className="mr-2 h-4 w-4 text-text-foreground" />
                                        {dateRange?.from ? (
                                            dateRange.to
                                                ? `${format(dateRange.from, 'MMM dd')} - ${format(dateRange.to, 'MMM dd, yyyy')}`
                                                : format(dateRange.from, 'MMM dd, yyyy')
                                        ) : <span>Pick dates</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar initialFocus mode="range" defaultMonth={dateRange?.from || new Date()} selected={tempDateRange} onSelect={setTempDateRange} numberOfMonths={2} />
                                    <div className="flex items-center justify-end gap-1.5 border-t border-border p-3">
                                        <Button variant="outline" size="sm" onClick={() => { setTempDateRange(undefined); setDateRange(undefined); }}>Reset</Button>
                                        <Button size="sm" onClick={() => { setDateRange(tempDateRange); setIsDatePickerOpen(false); }}>Apply</Button>
                                    </div>
                                </PopoverContent>
                            </Popover>

                            <Select value={fabTypeFilter} onValueChange={setFabTypeFilter} disabled={isLoading}>
                                <SelectTrigger className="w-auto h-[34px] border-border">
                                    <SelectValue placeholder="FAB type" />
                                </SelectTrigger>
                                <SelectContent className="max-h-[300px] overflow-y-auto">
                                    <SelectItem value="all">All Types</SelectItem>
                                    {fabTypes.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>

                        <CardToolbar className="flex gap-4">
                            <Button variant="outline" onClick={() => exportTableToCSV(table, 'shop-status')} disabled={isLoading} className="h-[34px] border-border text-secondary-foreground">
                                Export CSV
                            </Button>
                        </CardToolbar>
                    </CardHeader>

                    {/* ---- Table Body ---- */}
                    <CardTable>
                        <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-80px)] [&>[data-radix-scroll-area-viewport]]:pb-4">
                            {isLoading ? (
                                <div className="flex items-center justify-center h-64">
                                    <p className="text-text-foreground">Loading…</p>
                                </div>
                            ) : (
                                <table className="w-full border-collapse table-fixed">
                                    <thead className="bg-muted sticky top-0 z-10">
                                        {table.getHeaderGroups().map(hg => (
                                            <tr key={hg.id}>
                                                {hg.headers.map(header => (
                                                    <th
                                                        key={header.id}
                                                        {...getLockedCellProps(header.column, {
                                                            width: header.getSize(),
                                                            minWidth: header.getSize(),
                                                            maxWidth: header.getSize()
                                                        })}
                                                        className="px-4 py-2 text-left text-xs font-semibold text-secondary-foreground bg-muted border-b border-border whitespace-normal relative"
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
                                        {monthGroups.map(monthGroup => {
                                            const monthCollapsed = collapsedMonths.has(monthGroup.monthKey);

                                            return (
                                                <React.Fragment key={monthGroup.monthKey}>
                                                    {/* ── Month totals row ── */}
                                                    {!monthCollapsed && renderTotalsRow(
                                                        `${monthGroup.monthDisplay} `,
                                                        monthGroup.totals,
                                                        'bg-primary-soft text-[12px] font-medium',
                                                    )}

                                                    {!monthCollapsed && monthGroup.days.map(dayGroup => {
                                                        const dayCollapsed = collapsedDays.has(dayGroup.dayKey);

                                                        return (
                                                            <React.Fragment key={dayGroup.dayKey}>
                                                                {/* ── Day totals row ── */}
                                                                {!dayCollapsed && renderTotalsRow(
                                                                    `${dayGroup.dayDisplay} `,
                                                                    dayGroup.totals,
                                                                    'bg-muted text-[11px]',
                                                                )}

                                                                {/* ── FAB rows for this day ── */}
                                                                {!dayCollapsed && dayGroup.parents.map(parent => {
                                                                    if (parent.type !== 'fab') return null;

                                                                    const parentRow = table.getRowModel().rows.find(
                                                                        r => r.original.type === 'fab' && r.original.data.fab_id === parent.data.fab_id
                                                                    );
                                                                    if (!parentRow) return null;

                                                                    return (
                                                                        <React.Fragment key={parentRow.id}>
                                                                            {(() => {
                                                                                const rowBgColor = parentRow.original.type === 'fab'
                                                                                    ? getFabColor(parentRow.original.data.fab_type)
                                                                                    : 'transparent';

                                                                                return (
                                                                                    <>
                                                                                        <tr
                                                                                            className="border-b border-border transition-colors"
                                                                                            data-fab-tint
                                                                                            style={{ '--fab-row': rowBgColor } as React.CSSProperties}
                                                                                        >
                                                                                            {parentRow.getVisibleCells().map(cell => {
                                                                                                const columnId = cell.column.id;
                                                                                                let cellStyle = {};

                                                                                                if (parentRow.original.type === 'fab') {
                                                                                                    const timerStatus = STAGE_SECTION_BY_COLUMN[columnId] !== undefined
                                                                                                        ? getStageTimerStatus(parentRow.original.data.plans, STAGE_SECTION_BY_COLUMN[columnId])
                                                                                                        : null;
                                                                                                    if (stageColumnIds.has(columnId)) {
                                                                                                        // Colors come from the row's [data-fab-tint] vars so dark mode can tone them down
                                                                                                        const percent = getStagePercent(parentRow.original.data, columnId);
                                                                                                        cellStyle = {
                                                                                                            background: `linear-gradient(to right, var(--fab-tint) 0%, var(--fab-tint) ${percent}%, var(--fab-track) ${percent}%, var(--fab-track) 100%)`,
                                                                                                        };
                                                                                                    } else {
                                                                                                        cellStyle = {
                                                                                                            backgroundColor: 'var(--fab-tint)',
                                                                                                        };
                                                                                                    }
                                                                                                    if (timerStatus) {
                                                                                                        // Green while a plan in this stage is running, orange while paused
                                                                                                        cellStyle = { ...cellStyle, boxShadow: STAGE_TIMER_OUTLINE[timerStatus] };
                                                                                                    }
                                                                                                }

                                                                                                return (
                                                                                                    <td
                                                                                                        key={cell.id}
                                                                                                        {...getLockedCellProps(cell.column, cellStyle)}
                                                                                                        className="px-4 py-2 text-sm text-secondary-foreground border-r border-border last:border-r-0"
                                                                                                    >
                                                                                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                                                                    </td>
                                                                                                );
                                                                                            })}
                                                                                        </tr>

                                                                                        {/* Child plan rows */}
                                                                                        {parentRow.getIsExpanded() && parentRow.subRows.map(childRow => (
                                                                                            <tr key={childRow.id} className="border-b border-border bg-muted/60">
                                                                                                {childRow.getVisibleCells().map(cell => (
                                                                                                    <td key={cell.id} {...getLockedCellProps(cell.column)} className="px-4 py-2 text-sm text-secondary-foreground border-r border-border last:border-r-0">
                                                                                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                                                                    </td>
                                                                                                ))}
                                                                                            </tr>
                                                                                        ))}
                                                                                    </>
                                                                                );
                                                                            })()}
                                                                        </React.Fragment>
                                                                    );
                                                                })}
                                                            </React.Fragment>
                                                        );
                                                    })}
                                                </React.Fragment>
                                            );
                                        })}

                                        {filteredData.length === 0 && (
                                            <tr>
                                                <td colSpan={colCount} className="px-4 py-12 text-center text-sm text-text-foreground">
                                                    No records found.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            )}
                            <ScrollBar orientation="horizontal" className="h-3 bg-scrollbar-track" />
                        </ScrollArea>
                    </CardTable>

                    {/* ---- Pagination Footer ---- */}
                    <CardFooter className="flex items-center justify-between px-5 py-3 border-t border-border">
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-text-foreground">Show</span>
                            <Select value={String(itemsPerPage)} onValueChange={(v) => { setItemsPerPage(Number(v)); setCurrentPage(1); }}>
                                <SelectTrigger className="h-8 w-[70px] border-border bg-muted text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="10">10</SelectItem>
                                    <SelectItem value="25">25</SelectItem>
                                    <SelectItem value="50">50</SelectItem>
                                    <SelectItem value="100">100</SelectItem>
                                </SelectContent>
                            </Select>
                            <span className="text-sm text-text-foreground">per page</span>
                        </div>

                        <div className="flex items-center gap-4">
                            <span className="text-sm text-text-foreground">{startItem}–{endItem} of {totalRecords}</span>
                            <div className="flex items-center gap-1">
                                <Button variant="ghost" size="icon" className="h-8 w-8" disabled={currentPage === 1} onClick={() => setCurrentPage(1)}>
                                    <ChevronLeft className="h-4 w-4" /><ChevronLeft className="h-4 w-4 -ml-3" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-8 w-8" disabled={currentPage === 1} onClick={() => setCurrentPage(p => Math.max(1, p - 1))}>
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>
                                {pageNumbers.map(page => (
                                    <Button
                                        key={page}
                                        variant={currentPage === page ? 'default' : 'ghost'}
                                        size="icon"
                                        className={cn('h-8 w-8 text-sm', currentPage === page ? 'bg-border text-secondary-foreground hover:bg-border' : 'text-text-foreground')}
                                        onClick={() => setCurrentPage(page)}
                                    >
                                        {page}
                                    </Button>
                                ))}
                                <Button variant="ghost" size="icon" className="h-8 w-8" disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}>
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-8 w-8" disabled={currentPage >= totalPages} onClick={() => setCurrentPage(totalPages)}>
                                    <ChevronRight className="h-4 w-4" /><ChevronRight className="h-4 w-4 -ml-3" />
                                </Button>
                            </div>
                        </div>
                    </CardFooter>
                </Card>
            </DataGrid>

            {/* Same modals the operator sees when pausing or completing a plan */}
            <WorkPercentageModal
                open={timerDialog?.action === 'pause'}
                currentPercentage={timerDialog?.plan.work_percentage ?? 0}
                onSave={handlePauseSaved}
                onClose={() => setTimerDialog(null)}
                operatorId={timerDialog?.plan.operator_id ?? 0}
                workstationId={timerDialog?.plan.workstation_id ?? 0}
                taskId={timerDialog?.plan.plan_id ?? 0}
            />
            {/* No operator/task ids: the modal then skips the operator-only task PATCH and only stops the timer. */}
            <SubmitWorkModal
                open={timerDialog?.action === 'stop'}
                onOpenChange={(open) => { if (!open) setTimerDialog(null); }}
                onSubmit={handleStopSubmitted}
                currentWorkPercentage={timerDialog?.plan.work_percentage ?? 0}
                estimatedHours={timerDialog?.plan.estimated_hours || undefined}
                actualHours={(timerDialog?.plan.timer?.elapsed_seconds ?? 0) / 3600}
                fabId={timerDialog ? Number(timerDialog.fabId) : undefined}
            />

            {noteDialogFabId && (
                <AddNoteDialog open={!!noteDialogFabId} fabId={noteDialogFabId} onClose={() => setNoteDialogFabId(null)} />
            )}
        </>
    );
};

export { ShopStatusTable };