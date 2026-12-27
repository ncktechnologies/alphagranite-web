// pages/reports/RedoAnalysis.tsx
import { useMemo, useState } from 'react';
import { flexRender, ColumnDef, getCoreRowModel, getPaginationRowModel, getSortedRowModel, PaginationState, SortingState, useReactTable } from '@tanstack/react-table';
import { format } from 'date-fns';
import { localDate } from '@/lib/local-date';
import { DateRange } from 'react-day-picker';
import { CalendarDays } from 'lucide-react';
import { useGetRedoAnalysisQuery } from '@/store/api/report';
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
import { formatStage } from './OwnerOverview';
import { getFabIdLink, renderLink } from '@/lib/reportLinks';
import { FabInfoCell } from '@/components/common/fabInfo';
import { BackButton } from '@/components/common/BackButton';
import { DrillChart, DrillStatWidget, DrillValue, ReportDrillProvider } from '@/components/reports/ReportDrill';
import { FigureDrills, redosByDepartmentChart } from '@/lib/report-drill';
import { countLabel } from '@/lib/time-in-stage';
import { getLockedCellProps } from '@/components/ui/data-grid-table';

// ─── Stage order (matches DASHBOARD_WIDGETS) ─────────────────────────────
const STAGE_ORDER = [
    'templating',
    'pre_draft_review',
    'resurface_scheduling',
    'drafting',
    'slab_smith_request',
    'sales_ct',
    'revision',
    'cut_list',
    'final_programming',
    'install_scheduling',
    'install_completion',
    'cnc',
];

// ─── Interfaces ──────────────────────────────────────────────────────────────
interface RedoStageRow {
    stage: string;
    redo_count: number;
}

interface DepartmentRow {
    drills?: FigureDrills;
    department_name: string;
    redo_count: number;
    redo_sqft: number;
    redo_value: number;
    redo_total_cost: number;
}

interface EmployeeRow {
    drills?: FigureDrills;
    employee_name: string;
    redo_count: number;
    redo_sqft: number;
    redo_value: number;
    redo_total_cost: number;
}

interface RedoCostRow {
    fab_id: number;
    job_number: string;
    job_name: string;
    account_name: string;
    cost_per_sqft: number;
    redo_total_sqft: number;
    redo_total_cost: number;
    created_at: string;
    input_area?: string;
    stone_type_name?: string;
    stone_color_name?: string;
    stone_thickness_value?: string;
    edge_name?: string;
}

interface AccountRow {
    drills?: FigureDrills;
    account_name: string;
    redo_count: number;
}

interface JobRow {
    drills?: FigureDrills;
    job_number: string;
    job_name: string;
    redo_count: number;
}

interface AnnualRow {
    drills?: FigureDrills;
    month: string;
    month_number: number;
    total_number_of_fabs: number;
    total_number_of_ag_redo_fabs: number;
    change_in_number_of_redos_value: number;
    redo_percent_value: number;
    total_square_footage: number;
    total_redo_value: number;
    increase_decrease_value: number;
}

export function RedoAnalysisReport() {
    // ─── Date range filter ────────────────────────────────────────────────────
    const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
    const [tempDateRange, setTempDateRange] = useState<DateRange | undefined>(undefined);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [month, setMonth] = useState(new Date());

    // ─── Sorting & pagination for each table ────────────────────────────────
    const [stagePagination, setStagePagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
    const [deptPagination, setDeptPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
    const [employeePagination, setEmployeePagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
    const [costPagination, setCostPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
    const [accountPagination, setAccountPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
    const [jobPagination, setJobPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
    const [annualPagination, setAnnualPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 12 });

    const [stageSorting, setStageSorting] = useState<SortingState>([]);
    const [deptSorting, setDeptSorting] = useState<SortingState>([]);
    const [employeeSorting, setEmployeeSorting] = useState<SortingState>([]);
    const [costSorting, setCostSorting] = useState<SortingState>([]);
    const [accountSorting, setAccountSorting] = useState<SortingState>([]);
    const [jobSorting, setJobSorting] = useState<SortingState>([]);
    const [annualSorting, setAnnualSorting] = useState<SortingState>([]);

    // ─── Build query params ────────────────────────────────────────────────────
    const queryParams = useMemo(() => {
        const params: { start_date?: string; end_date?: string } = {};
        if (dateRange?.from) {
            params.start_date = format(dateRange.from, 'yyyy-MM-dd');
            params.end_date = dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : format(dateRange.from, 'yyyy-MM-dd');
        }
        return Object.keys(params).length ? params : undefined;
    }, [dateRange]);

    const { data, isLoading } = useGetRedoAnalysisQuery(queryParams);

    const summary = useMemo(() => data?.data?.summary ?? null, [data]);
    const summaryDrills: FigureDrills = data?.data?.summary_drills ?? {};
    const departmentChart = useMemo(() => redosByDepartmentChart(data?.data?.series?.redos_by_department), [data]);
    const redoByStageRaw: RedoStageRow[] = useMemo(() => data?.data?.redo_by_stage ?? [], [data]);
    const redoByDepartment: DepartmentRow[] = useMemo(() => data?.data?.redo_by_department ?? [], [data]);
    const redoByEmployee: EmployeeRow[] = useMemo(() => data?.data?.redo_by_employee ?? [], [data]);
    const redoCostRows: RedoCostRow[] = useMemo(() => data?.data?.redo_total_cost_rows ?? [], [data]);
    const topAccounts: AccountRow[] = useMemo(() => data?.data?.top_accounts_with_redo ?? [], [data]);
    const topJobs: JobRow[] = useMemo(() => data?.data?.top_jobs_with_redo ?? [], [data]);
    const annualSummary: AnnualRow[] = useMemo(() => data?.data?.redo_annual_summary ?? [], [data]);

    // ─── Sort stages by defined order ─────────────────────────────────────
    const redoByStage = useMemo(() => {
        if (!redoByStageRaw || !redoByStageRaw.length) return [];
        return [...redoByStageRaw].sort((a, b) => {
            const indexA = STAGE_ORDER.indexOf(a.stage);
            const indexB = STAGE_ORDER.indexOf(b.stage);
            if (indexA === -1 && indexB === -1) return 0;
            if (indexA === -1) return 1;
            if (indexB === -1) return -1;
            return indexA - indexB;
        });
    }, [redoByStageRaw]);

    // ─── Column definitions ──────────────────────────────────────────────────

    // 1. Redo by Stage
    const stageColumns = useMemo<ColumnDef<RedoStageRow>[]>(() => [
        {
            accessorKey: 'stage',
            header: ({ column }) => <DataGridColumnHeader title="STAGE" column={column} />,
            cell: ({ row }) => <span className="text-sm font-medium">{formatStage(row.original.stage)}</span>,
            size: 250,
            enableSorting: true,
            meta: { format: (value: string) => formatStage(value) || '' },
        },
        {
            accessorKey: 'redo_count',
            header: ({ column }) => <DataGridColumnHeader title="REDO COUNT" column={column} />,
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
    ], []);

    // 2. Redo by Department
    const deptColumns = useMemo<ColumnDef<DepartmentRow>[]>(() => [
        {
            accessorKey: 'department_name',
            header: ({ column }) => <DataGridColumnHeader title="DEPARTMENT" column={column} />,
            size: 200,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },
        {
            accessorKey: 'redo_count',
            header: ({ column }) => <DataGridColumnHeader title="REDO COUNT" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.redo_count}>{row.original.redo_count}</DrillValue>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
        {
            accessorKey: 'redo_sqft',
            header: ({ column }) => <DataGridColumnHeader title="REDO SQFT" column={column} />,
            cell: ({ row }) => row.original.redo_sqft?.toFixed(2) ?? '0.00',
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => value?.toFixed(2) ?? '0.00' },
        },
        {
            accessorKey: 'redo_value',
            header: ({ column }) => <DataGridColumnHeader title="REDO VALUE" column={column} />,
            cell: ({ row }) => `$${row.original.redo_value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? ''}`,
            size: 140,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '') },
        },
        {
            accessorKey: 'redo_total_cost',
            header: ({ column }) => <DataGridColumnHeader title="TOTAL COST" column={column} />,
            cell: ({ row }) => `$${row.original.redo_total_cost?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}`,
            size: 140,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00') },
        },
    ], []);

    // 3. Redo by Employee
    const employeeColumns = useMemo<ColumnDef<EmployeeRow>[]>(() => [
        {
            accessorKey: 'employee_name',
            header: ({ column }) => <DataGridColumnHeader title="EMPLOYEE" column={column} />,
            size: 200,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },
        {
            accessorKey: 'redo_count',
            header: ({ column }) => <DataGridColumnHeader title="REDO COUNT" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.redo_count}>{row.original.redo_count}</DrillValue>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
        {
            accessorKey: 'redo_sqft',
            header: ({ column }) => <DataGridColumnHeader title="REDO SQFT" column={column} />,
            cell: ({ row }) => row.original.redo_sqft?.toFixed(2) ?? '0.00',
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => value?.toFixed(2) ?? '0.00' },
        },
        {
            accessorKey: 'redo_value',
            header: ({ column }) => <DataGridColumnHeader title="REDO VALUE" column={column} />,
            cell: ({ row }) => `$${row.original.redo_value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? ''}`,
            size: 140,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '') },
        },
        {
            accessorKey: 'redo_total_cost',
            header: ({ column }) => <DataGridColumnHeader title="TOTAL COST" column={column} />,
            cell: ({ row }) => `$${row.original.redo_total_cost?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? ''}`,
            size: 140,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '') },
        },
    ], []);

    // 4. Redo Cost Rows (Fab-level) – with FabInfoCell
    const costColumns = useMemo<ColumnDef<RedoCostRow>[]>(() => [
        {
            accessorKey: 'fab_id',
            header: ({ column }) => <DataGridColumnHeader title="FAB ID" column={column} />,
            cell: ({ row }) => renderLink(getFabIdLink(row.original.fab_id)),
            size: 100,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? '') },
        },
        {
            accessorKey: 'job_number',
            header: ({ column }) => <DataGridColumnHeader title="JOB NO" column={column} />,
            // cell: ({ row }) => {
            //     const jobNumber = row.original.job_number;
            //     const link = getJobNumberLink(jobNumber);
            //     return renderLink(link);
            // },
            size: 120,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },
        // {
        //     accessorKey: 'job_name',
        //     header: ({ column }) => <DataGridColumnHeader title="JOB NAME" column={column} />,
        //     size: 200,
        //     enableSorting: true,
        // },
        // {
        //     accessorKey: 'account_name',
        //     header: ({ column }) => <DataGridColumnHeader title="ACCOUNT" column={column} />,
        //     size: 180,
        //     enableSorting: true,
        // },
        // ─── Fab Info column ──────────────────────────────────────────────────
        {
            id: 'fab_info',
            header: ({ column }) => <DataGridColumnHeader title="FAB INFO" column={column} />,
            cell: ({ row }) => <FabInfoCell data={row.original} />,
            size: 400,
            enableSorting: false,
            meta: { format: (_value: any, row: RedoCostRow) => { const parts = [row.account_name, row.job_name, row.input_area, row.stone_type_name, row.stone_color_name, row.stone_thickness_value, row.edge_name].filter(Boolean); return parts.join(' - '); } },
        },
        {
            accessorKey: 'cost_per_sqft',
            header: ({ column }) => <DataGridColumnHeader title="COST/SQFT" column={column} />,
            cell: ({ row }) => `$${row.original.cost_per_sqft?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? ''}`,
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '') },
        },
        {
            accessorKey: 'redo_total_sqft',
            header: ({ column }) => <DataGridColumnHeader title="REDO SQFT" column={column} />,
            cell: ({ row }) => row.original.redo_total_sqft?.toFixed(2) ?? '0.00',
            size: 130,
            enableSorting: true,
            meta: { format: (value: number) => value?.toFixed(2) ?? '0.00' },
        },
        {
            accessorKey: 'redo_total_cost',
            header: ({ column }) => <DataGridColumnHeader title="TOTAL COST" column={column} />,
            cell: ({ row }) => `$${row.original.redo_total_cost?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? ''}`,
            size: 140,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '') },
        },
        {
            accessorKey: 'created_at',
            header: ({ column }) => <DataGridColumnHeader title="CREATED AT" column={column} />,
            cell: ({ row }) => row.original.created_at ? format(new Date(row.original.created_at), 'MMM dd, yyyy') : '-',
            size: 140,
            enableSorting: true,
            meta: { format: (value: string) => value ? format(localDate(value), 'MMM dd, yyyy') : '-' },
        },
    ], []);

    // 5. Top Accounts with Redo
    const accountColumns = useMemo<ColumnDef<AccountRow>[]>(() => [
        {
            accessorKey: 'account_name',
            header: ({ column }) => <DataGridColumnHeader title="ACCOUNT" column={column} />,
            size: 250,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },
        {
            accessorKey: 'redo_count',
            header: ({ column }) => <DataGridColumnHeader title="REDO COUNT" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.redo_count}>{row.original.redo_count}</DrillValue>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
    ], []);

    // 6. Top Jobs with Redo
    const jobColumns = useMemo<ColumnDef<JobRow>[]>(() => [
        {
            accessorKey: 'job_number',
            header: ({ column }) => <DataGridColumnHeader title="JOB NO" column={column} />,
            // cell: ({ row }) => {
            //     const jobNumber = row.original.job_number;
            //     const link = getJobNumberLink(jobNumber);
            //     return renderLink(link);
            // },
            size: 100,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },
        {
            accessorKey: 'job_name',
            header: ({ column }) => <DataGridColumnHeader title="JOB NAME" column={column} />,
            size: 250,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },
        {
            accessorKey: 'redo_count',
            header: ({ column }) => <DataGridColumnHeader title="REDO COUNT" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.redo_count}>{row.original.redo_count}</DrillValue>,
            size: 120,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
    ], []);

    // 7. Annual Monthly Summary
    const annualColumns = useMemo<ColumnDef<AnnualRow>[]>(() => [
        {
            accessorKey: 'month',
            header: ({ column }) => <DataGridColumnHeader title="MONTH" column={column} />,
            size: 120,
            enableSorting: true,
            meta: { format: (value: string) => value || '' },
        },
        {
            accessorKey: 'total_number_of_fabs',
            header: ({ column }) => <DataGridColumnHeader title="TOTAL FABS" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.total_number_of_fabs}>{row.original.total_number_of_fabs}</DrillValue>,
            size: 100,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
        {
            accessorKey: 'total_number_of_ag_redo_fabs',
            header: ({ column }) => <DataGridColumnHeader title="REDO FABS" column={column} />,
            cell: ({ row }) => <DrillValue drill={row.original.drills?.total_number_of_ag_redo_fabs}>{row.original.total_number_of_ag_redo_fabs}</DrillValue>,
            size: 100,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
        {
            accessorKey: 'change_in_number_of_redos_value',
            header: ({ column }) => <DataGridColumnHeader title="CHANGE" column={column} />,
            size: 100,
            enableSorting: true,
            meta: { format: (value: number) => String(value ?? 0) },
        },
        {
            accessorKey: 'redo_percent_value',
            header: ({ column }) => <DataGridColumnHeader title="REDO %" column={column} />,
            // ✅ fixed: handle null/undefined properly
            cell: ({ row }) => {
                const val = row.original.redo_percent_value;
                return val != null ? val.toFixed(2) + '%' : '0.00%';
            },
            size: 100,
            enableSorting: true,
            meta: { format: (value: number) => value != null ? value.toFixed(2) + '%' : '0.00%' },
        },
        {
            accessorKey: 'total_square_footage',
            header: ({ column }) => <DataGridColumnHeader title="SQFT" column={column} />,
            cell: ({ row }) => row.original.total_square_footage?.toFixed(2) ?? '0.00',
            size: 100,
            enableSorting: true,
            meta: { format: (value: number) => value?.toFixed(2) ?? '0.00' },
        },
        {
            accessorKey: 'total_redo_value',
            header: ({ column }) => <DataGridColumnHeader title="REDO VALUE" column={column} />,
            cell: ({ row }) => `$${row.original.total_redo_value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? ''}`,
            size: 140,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '') },
        },
        {
            accessorKey: 'increase_decrease_value',
            header: ({ column }) => <DataGridColumnHeader title="INCREASE/DECREASE" column={column} />,
            cell: ({ row }) => `$${row.original.increase_decrease_value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? ''}`,
            size: 140,
            enableSorting: true,
            meta: { format: (value: number) => '$' + (value?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '') },
        },
    ], []);

    // ─── Tables ───────────────────────────────────────────────────────────────
    const stageTable = useReactTable({
        columns: stageColumns,
        data: redoByStage,
        state: { pagination: stagePagination, sorting: stageSorting },
        onPaginationChange: setStagePagination,
        onSortingChange: setStageSorting,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
    });

    const deptTable = useReactTable({
        columns: deptColumns,
        data: redoByDepartment,
        state: { pagination: deptPagination, sorting: deptSorting },
        onPaginationChange: setDeptPagination,
        onSortingChange: setDeptSorting,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
    });

    const employeeTable = useReactTable({
        columns: employeeColumns,
        data: redoByEmployee,
        state: { pagination: employeePagination, sorting: employeeSorting },
        onPaginationChange: setEmployeePagination,
        onSortingChange: setEmployeeSorting,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
    });

    const costTable = useReactTable({
        columns: costColumns,
        data: redoCostRows,
        state: { pagination: costPagination, sorting: costSorting },
        onPaginationChange: setCostPagination,
        onSortingChange: setCostSorting,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
    });

    const accountTable = useReactTable({
        columns: accountColumns,
        data: topAccounts,
        state: { pagination: accountPagination, sorting: accountSorting },
        onPaginationChange: setAccountPagination,
        onSortingChange: setAccountSorting,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
    });

    const jobTable = useReactTable({
        columns: jobColumns,
        data: topJobs,
        state: { pagination: jobPagination, sorting: jobSorting },
        onPaginationChange: setJobPagination,
        onSortingChange: setJobSorting,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
    });

    const annualTable = useReactTable({
        columns: annualColumns,
        data: annualSummary,
        state: { pagination: annualPagination, sorting: annualSorting },
        onPaginationChange: setAnnualPagination,
        onSortingChange: setAnnualSorting,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        enableColumnResizing: true,
        columnResizeMode: 'onEnd',
    });

    if (isLoading) return <div className="p-5 text-text-foreground">Loading redo analysis...</div>;

    // Helper to render a table inside a card
    const renderTable = (table: any, title: string, exportName: string) => (
        <DataGrid table={table} recordCount={table.getCoreRowModel().rows.length} tableLayout={{ columnsPinnable: true, columnsMovable: true, columnsVisibility: true, columnsResizable: true, cellBorder: true }}>
            <Card className="border border-border rounded-[12px] shadow-[0px_4px_5px_0px_rgba(0,0,0,0.03)] overflow-hidden">
                <CardHeader className="py-3 px-5 border-b border-border flex flex-row items-center justify-between bg-background">
                    <p className="text-base font-semibold text-secondary-foreground">{title}</p>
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
                                    {table.getRowModel().rows.map(row => (
                                        <tr key={row.id} className="border-b border-border hover:bg-muted/50">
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
                                    ))}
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

    const getTitle = () => {
        if (dateRange?.from) {
            return dateRange.to
                ? `${format(dateRange.from, 'MMM dd, yyyy')} – ${format(dateRange.to, 'MMM dd, yyyy')}`
                : format(dateRange.from, 'MMM dd, yyyy');
        }
        return 'All Time';
    };

    return (
        <ReportDrillProvider>
        <div className="flex flex-col gap-5 p-5">
            <div className="flex items-center justify-between flex-wrap gap-3">
                <h1 className="text-2xl font-semibold text-secondary-foreground">Redo Analysis</h1>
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
                <BackButton/>
                </div>
            </div>

            {/* Summary Widgets */}
            {summary && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <DrillStatWidget label="Total Fabs" value={summary.total_fabs} hint="Cut finished, AG Redo FABs left out" drill={summaryDrills.total_fabs} />
                    <DrillStatWidget label="AG Redo Fabs" value={summary.ag_redo_fabs_period} drill={summaryDrills.ag_redo_fabs_period} />
                    <DrillStatWidget
                        label="Redo Rate"
                        value={`${summary.redo_rate_percent}%`}
                        hint={`${summary.redo_rate_revised_fabs} revised of ${countLabel(summary.redo_rate_created_fabs, 'FAB')} created`}
                        drill={summaryDrills.redo_rate_percent}
                    />
                    <DrillStatWidget
                        label="Total Redo Cost"
                        value={`$${summary.redo_total_cost?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? ''}`}
                        drill={summaryDrills.redo_total_cost}
                    />
                </div>
            )}

            <DrillChart
                title="AG Redo FABs by department"
                description="Which department each redo was put down to. Click a bar to see its FABs."
                type="bar"
                horizontal
                data={departmentChart}
                emptyText="No AG Redo FABs in this period."
            />

            {/* Tables */}
            <div className="space-y-6">
                {/* {redoByStage.length > 0 && renderTable(stageTable, 'Redo by Stage', 'redo-by-stage')} */}
                {redoByDepartment.length > 0 && renderTable(deptTable, 'Redo by Department', 'redo-by-department')}
                {redoByEmployee.length > 0 && renderTable(employeeTable, 'Redo by Employee', 'redo-by-employee')}
                {redoCostRows.length > 0 && renderTable(costTable, 'Redo Cost Details (Fab Level)', 'redo-cost-details')}
                {topAccounts.length > 0 && renderTable(accountTable, 'Top Accounts with Redo', 'top-accounts-redo')}
                {topJobs.length > 0 && renderTable(jobTable, 'Top Jobs with Redo', 'top-jobs-redo')}
                {annualSummary.length > 0 && renderTable(annualTable, 'Annual Monthly Summary', 'redo-annual-summary')}
            </div>
        </div>
        </ReportDrillProvider>
    );
}