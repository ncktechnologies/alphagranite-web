import { useSessionState } from '@/hooks/use-session-state';
import { useMemo, useState } from 'react';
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
import { DataGridTable, DataGridTableRowSelect, DataGridTableRowSelectAll } from '@/components/ui/data-grid-table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Search, X, CalendarDays, EllipsisVertical, MessageSquare } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { exportTableToCSV } from '@/lib/exportToCsv';
import { Link, useNavigate } from 'react-router';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import { format } from 'date-fns';
import { JOB_STAGES } from '@/hooks/use-job-stage';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch'; // for on‑hold toggle
import { useToggleFabOnHoldMutation, useCreateFabNoteMutation } from '@/store/api/job';
import { useHoldReasonPrompt } from '@/hooks/use-hold-reason-prompt';
import { NotesModal } from '@/components/common/NotesModal';
import { toast } from 'sonner';
import { useIsSuperAdmin } from '@/hooks/use-permission';
import { isSameFabType, useFabTypeNames } from '@/hooks/use-fab-type-names';
import { type DateFilterOption, orderDateFilterOptions } from '@/lib/date-filter-options';

// Date filter choices; shown with the selected one first, then All Date (orderDateFilterOptions).
const DATE_FILTER_OPTIONS: DateFilterOption[] = [
    { value: 'all', label: 'All' },
    { value: 'today', label: 'Today' },
    { value: 'this_week', label: 'This Week' },
    { value: 'last_week', label: 'Last Week' },
    { value: 'this_month', label: 'This Month' },
    { value: 'last_month', label: 'Last Month' },
    { value: 'next_week', label: 'Next Week' },
    { value: 'next_month', label: 'Next Month' },
    { value: 'unscheduled', label: 'Unscheduled' },
    { value: 'scheduled', label: 'Scheduled' },
    { value: 'custom', label: 'Custom' },
];

export interface CutList {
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
    cost_of_stone: number;
    revenue: number;
    fp_completed: string;
    cip: string;
    install_date: string;
    sales_person?: string;
    // New fields for permission features
    on_hold?: boolean;
    status_id?: number;
    fab_notes?: any[];
}

interface CutListTableProps {
    cutLists: CutList[];
    path: string;
    isSuperAdmin?: boolean;
    isLoading?: boolean;
    onRowClick?: (fabId: string) => void;
    // Permission props (to be provided by parent page)
    canAddNote?: boolean;
    canToggleOnHold?: boolean;
    canExport?: boolean;   // optional, default true
}

export const CutListTable = ({ 
    cutLists, 
    path, 
    isSuperAdmin = false, 
    isLoading, 
    onRowClick,
    canAddNote = false,
    canToggleOnHold = false,
    canExport = true,
}: CutListTableProps) => {
    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 25,
    });
    const [sorting, setSorting] = useState<SortingState>([]);
    const [searchQuery, setSearchQuery] = useSessionState('search:cut-list-table', '');
    const [dateFilter, setDateFilter] = useState<string>('all');
    const [fabTypeFilter, setFabTypeFilter] = useState<string>('all');
    const [salesPersonFilter, setSalesPersonFilter] = useState<string>('all');
    const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

    // State for notes modal
    const [notesModalOpen, setNotesModalOpen] = useState(false);
    const [selectedFabId, setSelectedFabId] = useState<string | null>(null);
    const [createFabNote, { isLoading: isSubmittingNote }] = useCreateFabNoteMutation();

    // State for optimistic updates on on‑hold switches
    const [optimisticUpdates, setOptimisticUpdates] = useState<Record<string, boolean>>({});
    const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});
    const [toggleFabOnHold] = useToggleFabOnHoldMutation();
    const { askHoldReason, holdReasonDialog } = useHoldReasonPrompt();

    const navigate = useNavigate();

    // Unique fab types
    const fabTypes = useFabTypeNames();

    // Unique sales persons
    const salesPersons = useMemo(() => {
        if (!cutLists || !Array.isArray(cutLists)) return [];
        const persons = Array.from(new Set(cutLists.map(list => list.sales_person).filter((person): person is string => Boolean(person))));
        return persons.sort();
    }, [cutLists]);

    const filteredData = useMemo(() => {
        if (!cutLists || !Array.isArray(cutLists)) return [];
        let result = cutLists;

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            result = result.filter((list) =>
                list.job_name?.toLowerCase().includes(q) ||
                list.fab_id?.toLowerCase().includes(q) ||
                list.fab_id_0?.toLowerCase().includes(q) ||
                list.job_no?.toLowerCase().includes(q) ||
                list.fab_type?.toLowerCase().includes(q) ||
                list.sales_person?.toLowerCase().includes(q) ||
                list.cip?.toLowerCase().includes(q)
            );
        }

        // Date filter (install_date)
        if (dateFilter !== 'all') {
            result = result.filter((list) => {
                if (dateFilter === 'unscheduled') return !list.install_date || list.install_date === '';
                if (dateFilter === 'scheduled') return list.install_date && list.install_date !== '';
                if (!list.install_date) return false;
                const installDate = new Date(list.install_date);
                const today = new Date();
                const startOfWeek = new Date(today); startOfWeek.setDate(today.getDate() - today.getDay());
                const endOfWeek = new Date(startOfWeek); endOfWeek.setDate(startOfWeek.getDate() + 6);
                const startOfNextWeek = new Date(endOfWeek); startOfNextWeek.setDate(endOfWeek.getDate() + 1);
                const endOfNextWeek = new Date(startOfNextWeek); endOfNextWeek.setDate(startOfNextWeek.getDate() + 6);
                const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
                const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
                const startOfNextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
                const endOfNextMonth = new Date(today.getFullYear(), today.getMonth() + 2, 0);
                switch (dateFilter) {
                    case 'today': return installDate.toDateString() === today.toDateString();
                    case 'this_week': return installDate >= startOfWeek && installDate <= endOfWeek;
                    case 'this_month': return installDate >= startOfMonth && installDate <= endOfMonth;
                    case 'next_week': return installDate >= startOfNextWeek && installDate <= endOfNextWeek;
                    case 'next_month': return installDate >= startOfNextMonth && installDate <= endOfNextMonth;
                    case 'custom':
                        if (dateRange?.from && dateRange?.to) {
                            const start = new Date(dateRange.from);
                            const end = new Date(dateRange.to);
                            end.setHours(23, 59, 59, 999);
                            return installDate >= start && installDate <= end;
                        }
                        return true;
                    default: return list.install_date?.includes(dateFilter);
                }
            });
        }

        if (fabTypeFilter !== 'all') result = result.filter((list) => isSameFabType(list.fab_type, fabTypeFilter));
        if (salesPersonFilter !== 'all') {
            if (salesPersonFilter === 'no_sales_person') result = result.filter((list) => !list.sales_person || list.sales_person === '');
            else result = result.filter((list) => list.sales_person === salesPersonFilter);
        }
        return result;
    }, [searchQuery, dateFilter, fabTypeFilter, salesPersonFilter, dateRange, cutLists]);

    const handleView = (fabId: string) => {
        navigate(`/job/${path}/${fabId}`);
    };

    const handleRowClickInternal = (list: CutList) => {
        if (onRowClick) onRowClick(list.fab_id);
    };

    const handleStageFilterChange = (stageValue: string) => {
        if (stageValue === 'all') return;
        const selectedStage = Object.values(JOB_STAGES).find(stage => stage.stage === stageValue);
        if (selectedStage) navigate(selectedStage.route);
    };

    const handleAddNote = (fabId: string) => {
        setSelectedFabId(fabId);
        setNotesModalOpen(true);
    };

    const handleNoteSubmit = async (note: string, fabId: string, stage?: string) => {
        try {
            await createFabNote({
                fab_id: parseInt(fabId),
                note,
                stage: 'cutlist', // or use a specific stage for cutlist
            }).unwrap();
            toast.success('Note added successfully');
        } catch (error) {
            console.error('Error creating note:', error);
            throw error;
        }
    };

    const handleToggleOnHold = async (fabId: string, currentStatus: boolean) => {
        const newStatus = !currentStatus;
        const hold = await askHoldReason(fabId, newStatus);
        if (!hold.confirmed) return;
        const fabIdStr = String(fabId);
        setOptimisticUpdates(prev => ({ ...prev, [fabIdStr]: newStatus }));
        setLoadingStates(prev => ({ ...prev, [fabIdStr]: true }));
        try {
            await toggleFabOnHold({ fab_id: parseInt(fabId), on_hold: newStatus, reason: hold.reason }).unwrap();
            // keep optimistic update
        } catch (error) {
            setOptimisticUpdates(prev => {
                const copy = { ...prev };
                delete copy[fabIdStr];
                return copy;
            });
            toast.error('Failed to update on-hold status');
        } finally {
            setLoadingStates(prev => ({ ...prev, [fabIdStr]: false }));
        }
    };

    // Build columns dynamically
    const columns = useMemo<ColumnDef<CutList>[]>(() => {
        const baseCols: ColumnDef<CutList>[] = [
            {
                accessorKey: 'id',
                accessorFn: (row) => row.id,
                header: () => <DataGridTableRowSelectAll />,
                cell: ({ row }) => <DataGridTableRowSelect row={row} />,
                enableSorting: false,
                enableHiding: false,
                enableResizing: false,
                size: 48,
                meta: { format: () => '' }, // no export
            },
            {
                id: "fab_type",
                accessorKey: "fab_type",
                header: ({ column }) => <DataGridColumnHeader title="FAB TYPE" column={column} />,
                cell: ({ row }) => <span className="text-xs font-medium">{row.original.fab_type}</span>,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: "fab_id",
                accessorKey: "fab_id",
                header: ({ column }) => <DataGridColumnHeader title="FAB ID" column={column} />,
                cell: ({ row }) => <span className="text-sm">{row.original.fab_id}</span>,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: "fab_id_0",
                accessorKey: "fab_id_0",
                header: ({ column }) => <DataGridColumnHeader title="SECOND FAB ID" column={column} />,
                cell: ({ row }) => <span className="text-sm">{row.original.fab_id_0 || 'N/A'}</span>,
                meta: { format: (value: string) => value || 'N/A' },
            },
            {
                id: "job_name",
                accessorKey: "job_name",
                header: ({ column }) => <DataGridColumnHeader title="JOB NAME" column={column} />,
                cell: ({ row }) => <span className="text-sm truncate block max-w-[200px]">{row.original.job_name}</span>,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: "job_no",
                accessorKey: "job_no",
                header: ({ column }) => <DataGridColumnHeader title="JOB NO" column={column} />,
                cell: ({ row }) => row.original.job_id ? (
                    <Link to={`/job/details/${row.original.job_id}`} className="text-sm text-blue-600 hover:underline">
                        {row.original.job_no}
                    </Link>
                ) : <span className="text-sm">{row.original.job_no}</span>,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: "no_of_pcs",
                accessorKey: "no_of_pcs",
                header: ({ column }) => <DataGridColumnHeader title="NO OF PCS" column={column} />,
                cell: ({ row }) => <span className="text-sm text-right block">{row.original.no_of_pcs.toLocaleString()}</span>,
                meta: { format: (value: number) => value?.toLocaleString() ?? '0' },
            },
            {
                id: "total_sq_ft",
                accessorKey: "total_sq_ft",
                header: ({ column }) => <DataGridColumnHeader title="TOTAL SQ FT" column={column} />,
                cell: ({ row }) => <span className="text-sm text-right block">{row.original.total_sq_ft.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>,
                meta: { format: (value: number) => value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0' },
            },
            {
                id: "wl_ln_ft",
                accessorKey: "wl_ln_ft",
                header: ({ column }) => <DataGridColumnHeader title="WL LN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm text-right block">{row.original.wl_ln_ft.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>,
                meta: { format: (value: number) => value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0' },
            },
            {
                id: "sl_ln_ft",
                accessorKey: "sl_ln_ft",
                header: ({ column }) => <DataGridColumnHeader title="SL LN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm text-right block">{row.original.sl_ln_ft.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>,
                meta: { format: (value: number) => value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0' },
            },
            {
                id: "edging_ln_ft",
                accessorKey: "edging_ln_ft",
                header: ({ column }) => <DataGridColumnHeader title="EDGING LN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm text-right block">{row.original.edging_ln_ft.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>,
                meta: { format: (value: number) => value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0' },
            },
            {
                id: "cnc_ln_ft",
                accessorKey: "cnc_ln_ft",
                header: ({ column }) => <DataGridColumnHeader title="CNC LN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm text-right block">{row.original.cnc_ln_ft.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>,
                meta: { format: (value: number) => value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0' },
            },
            {
                id: "milter_ln_ft",
                accessorKey: "milter_ln_ft",
                header: ({ column }) => <DataGridColumnHeader title="MITER LN FT" column={column} />,
                cell: ({ row }) => <span className="text-sm text-right block">{row.original.milter_ln_ft.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>,
                meta: { format: (value: number) => value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0' },
            },
            {
                id: "cost_of_stone",
                accessorKey: "cost_of_stone",
                header: ({ column }) => <DataGridColumnHeader title="COST OF STONE" column={column} />,
                cell: ({ row }) => <span className="text-sm text-right block">${row.original.cost_of_stone.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>,
                meta: { format: (value: number) => '$' + value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) },
            },
            {
                id: "revenue",
                accessorKey: "revenue",
                header: ({ column }) => <DataGridColumnHeader title="REVENUE" column={column} />,
                cell: ({ row }) => <span className="text-sm text-right block">${row.original.revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>,
                meta: { format: (value: number) => '$' + value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) },
            },
            {
                id: "fp_completed",
                accessorKey: "fp_completed",
                header: ({ column }) => <DataGridColumnHeader title="FP COMPLETED" column={column} />,
                cell: ({ row }) => <span className={`text-sm font-medium ${row.original.fp_completed === 'Yes' ? 'text-green-600' : 'text-red-600'}`}>{row.original.fp_completed}</span>,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: "cip",
                accessorKey: "cip",
                header: ({ column }) => <DataGridColumnHeader title="CIP" column={column} />,
                cell: ({ row }) => <span className="text-sm">{row.original.cip}</span>,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: "install_date",
                accessorKey: "install_date",
                header: ({ column }) => <DataGridColumnHeader title="INSTALL DATE" column={column} />,
                cell: ({ row }) => <span className="text-sm">{row.original.install_date ? new Date(row.original.install_date).toLocaleDateString() : 'Not Scheduled'}</span>,
                meta: { format: (value: string) => value ? new Date(value).toLocaleDateString() : 'Not Scheduled' },
            },
            {
                id: "sales_person",
                accessorKey: "sales_person",
                header: ({ column }) => <DataGridColumnHeader title="SALES PERSON" column={column} />,
                cell: ({ row }) => <span className="text-sm">{row.original.sales_person || 'N/A'}</span>,
                meta: { format: (value: string) => value || 'N/A' },
            },
        ];

        // Conditionally add On Hold column if user has permission
        if (canToggleOnHold) {
            baseCols.push({
                id: "on_hold",
                accessorKey: "on_hold",
                header: ({ column }) => <DataGridColumnHeader title="ON HOLD" column={column} />,
                cell: ({ row }) => {
                    const fabId = row.original.fab_id;
                    const isLoading = loadingStates[fabId] || false;
                    const isChecked = optimisticUpdates[fabId] !== undefined
                        ? optimisticUpdates[fabId]
                        : (row.original.on_hold ?? false);
                    return (
                        <div className="flex justify-center items-center">
                            <Switch
                                className={`data-[state=checked]:bg-red-600 ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
                                checked={isChecked}
                                disabled={isLoading}
                                onCheckedChange={() => handleToggleOnHold(fabId, isChecked)}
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
                enableSorting: false,
                size: 80,
                meta: { format: (value: boolean) => value ? 'Yes' : 'No' },
            });
        }

        // Actions column with optional "Add Note" item
        baseCols.push({
            id: 'actions',
            header: '',
            cell: ({ row }) => {
                const fabId = row.original.fab_id;
                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0" onClick={(e) => e.stopPropagation()}>
                                <EllipsisVertical className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleView(fabId)}>
                                View details
                            </DropdownMenuItem>
                            {canAddNote && (
                                <DropdownMenuItem onClick={() => handleAddNote(fabId)}>
                                    <MessageSquare className="mr-2 h-4 w-4" />
                                    Add Note
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                );
            },
            enableSorting: false,
            size: 60,
            meta: { format: () => '' }, // no export
        });

        return baseCols;
    }, [canToggleOnHold, canAddNote, optimisticUpdates, loadingStates, handleToggleOnHold, handleView, handleAddNote, path]);

    const table = useReactTable({
        columns,
        data: filteredData,
        pageCount: Math.ceil(filteredData.length / pagination.pageSize),
        state: { pagination, sorting },
        onPaginationChange: setPagination,
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
        meta: {
            getRowAttributes: (row: any) => ({
                'data-fab-type': row.original.fab_type?.toLowerCase()
            })
        }
    });

    return (
        <>
            <DataGrid
                table={table}
                recordCount={filteredData.length}
                isLoading={isLoading}
                groupByDate={false}
                dateKey="install_date"
                tableLayout={{
                    columnsPinnable: true,
                    columnsMovable: true,
                    columnsVisibility: true,
                    columnsResizable: true,
                    cellBorder: true,
                }}
                onRowClick={onRowClick ? (row) => handleRowClickInternal(row) : undefined}
            >
                <Card>
                    <CardHeader className="py-3.5 border-b">
                        <CardHeading>
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <div className="relative">
                                    <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                                    <Input
                                        placeholder="Search Cut Lists..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="ps-9 w-[230px] h-[34px]"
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

                                <Select value={fabTypeFilter} onValueChange={setFabTypeFilter}>
                                    <SelectTrigger className="w-[150px] h-[34px]">
                                        <SelectValue placeholder="Fab Type" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Fab Types</SelectItem>
                                        {fabTypes.map((type) => (
                                            <SelectItem key={type} value={type}>{type}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                <div className="flex items-center gap-2">
                                    <Select value={dateFilter} onValueChange={(value) => {
                                        setDateFilter(value);
                                        if (value === 'custom') setIsDatePickerOpen(false);
                                    }}>
                                        <SelectTrigger className="w-[170px] h-[34px]">
                                            <SelectValue placeholder="Install Date" />
                                        </SelectTrigger>
                                        <SelectContent className="w-48">
                                            {orderDateFilterOptions(DATE_FILTER_OPTIONS, dateFilter).map((option) => (
                                                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>

                                    {dateFilter === 'custom' && (
                                        <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                            <PopoverTrigger asChild>
                                                <Button variant="outline" size="sm" className="h-[34px]">
                                                    <CalendarDays className="h-4 w-4 mr-2" />
                                                    {dateRange?.from ? (
                                                        dateRange.to ? (
                                                            <>{format(dateRange.from, 'MMM dd')} - {format(dateRange.to, 'MMM dd, yyyy')}</>
                                                        ) : (
                                                            format(dateRange.from, 'MMM dd, yyyy')
                                                        )
                                                    ) : (
                                                        <span>Pick dates</span>
                                                    )}
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0" align="start">
                                                <Calendar
                                                    initialFocus
                                                    mode="range"
                                                    defaultMonth={tempDateRange?.from || new Date()}
                                                    selected={tempDateRange}
                                                    onSelect={setTempDateRange}
                                                    numberOfMonths={2}
                                                />
                                                <div className="flex items-center justify-end gap-1.5 border-t border-border p-3">
                                                    <Button variant="outline" size="sm" onClick={() => { setTempDateRange(undefined); setDateRange(undefined); }}>
                                                        Reset
                                                    </Button>
                                                    <Button size="sm" onClick={() => { setDateRange(tempDateRange); setIsDatePickerOpen(false); }}>
                                                        Apply
                                                    </Button>
                                                </div>
                                            </PopoverContent>
                                        </Popover>
                                    )}
                                </div>

                                <Select value={salesPersonFilter} onValueChange={setSalesPersonFilter}>
                                    <SelectTrigger className="w-[180px] h-[34px]">
                                        <SelectValue placeholder="Sales Person" />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-[200px] overflow-y-auto">
                                        <SelectItem value="all">All Sales Person</SelectItem>
                                        <SelectItem value="no_sales_person">No Sales Person</SelectItem>
                                        {salesPersons.map((person) => (
                                            <SelectItem key={person || 'unknown'} value={person || 'unknown'}>
                                                {person || 'Unknown'}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                {isSuperAdmin && (
                                    <Select onValueChange={handleStageFilterChange}>
                                        <SelectTrigger className="w-[170px] h-[34px]">
                                            <SelectValue placeholder="Go to stage" />
                                        </SelectTrigger>
                                        <SelectContent className="w-48">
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
                            {canExport && (
                                <Button variant="outline" onClick={() => exportTableToCSV(table, "CutList")}>
                                    Export CSV
                                </Button>
                            )}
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

            {/* Notes Modal */}
            {notesModalOpen && selectedFabId && (
                <NotesModal
                    isOpen={notesModalOpen}
                    onClose={() => setNotesModalOpen(false)}
                    fabId={selectedFabId}
                    onSubmit={(note, fabId) => handleNoteSubmit(note, fabId)}
                />
            )}
            {holdReasonDialog}
        </>
    );
};