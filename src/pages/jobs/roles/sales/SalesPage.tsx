import { useCallback, useMemo } from 'react';
import { useSessionState } from '@/hooks/use-session-state';
import { fabListSort } from '@/lib/fab-list-sort';
import { FAB_LIST_TABLES, fabListExport } from '@/lib/fab-list-tables';
import { format } from 'date-fns';
import { Link, useLocation } from 'react-router';
import { Container } from '@/components/common/container';
import { Toolbar, ToolbarActions, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { Button } from '@/components/ui/button';
import { AlertCircle, Eye, Plus } from 'lucide-react';
import { IJob } from '../../components/job';
import { fabListRequestParams, useGetFabsQuery } from '@/store/api/job';
import { Fab } from '@/store/api/job';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import { NewFabIdForm } from './NewFabIdForm';
import { useIsSuperAdmin, usePermission } from '@/hooks/use-permission';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Can } from '@/components/permission';
import { useTableState } from '@/hooks';
import { useSavedView } from '@/hooks/use-saved-view';
import { STAGE_ORDER } from '@/hooks/use-job-stage';
import { VIEW_ALL_FABS_VIEW_PREFERENCE } from '@/lib/preferences';
import { ListDrillBanner } from '@/components/reports/ListDrill';
import { useListDrill } from '@/hooks/use-list-drill';
import { useGetEmployeeSalesPersonsQuery, useGetSalesPersonsQuery } from '@/store/api';
import { FabStatusFilter, JobSalesTable } from './components/Table';

// Format date to "08 Oct, 2025" format
const formatDate = (dateString?: string): string => {
    if (!dateString) return '-';
    try {
        const date = new Date(dateString);
        const day = date.getDate().toString().padStart(2, '0');
        const month = date.toLocaleString('en-US', { month: 'short' });
        const year = date.getFullYear();
        return `${day} ${month}, ${year}`;
    } catch (error) {
        return '-';
    }
};

// Transform Fab data to match IJob interface
const transformFabToJob = (fab: Fab): IJob => {
    return {
        id: fab.id,
        fab_type: fab.fab_type,
        fab_id: String(fab.id),
        job_name: `${fab.job_details?.name}`,
        job_no: String(fab.job_details?.job_number),
        current_stage: fab.current_stage,
        template_schedule: fab.templating_schedule_start_date ? formatDate(fab.templating_schedule_start_date) : '-',
        template_received: '',
        templater: fab.technician_name || '-',
        acct_name: fab.account_name || '',
        input_area: fab.input_area || '',
        no_of_pieces: fab.no_of_pieces ? `${fab.no_of_pieces}` : '-',
        total_sq_ft: String(fab.total_sqft),
        revenue: '',
        revised: '',
        sct_completed: (fab as any).sct_completed_date || '',
        draft_completed: '',
        gp: '',
        stone_type_name: fab.stone_type_name || '',
        stone_color_name: fab.stone_color_name || '',
        stone_thickness_value: fab.stone_thickness_value || '',
        edge_name: fab.edge_name || '',
        fab_notes: fab.fab_notes || [],
        job_id: fab.job_id,
        status_id: fab.status_id,
        on_hold: fab.on_hold,
        sales_person_name: fab.sales_person_name || '',
        install_completed: fab.install_details?.is_completed ?? false,
        percent_complete: fab.percentage_completion ?? 0,

    };
};

// AG's standard view: FABs whose install isn't complete yet.
const STANDARD_VIEW = { install: 'incomplete', status: 'all', stage: 'all', fab_type: 'all', sales_person: 'all' };
type FabsView = typeof STANDARD_VIEW;

const oneOf = (value: string, choices: readonly string[], fallback: string) => (choices.includes(value) ? value : fallback);

export function SalesPage() {
    const location = useLocation();
    const drill = useListDrill(); // set when opened from a report figure
    const isNewFabForm = location.pathname.includes('/new-fab-id');
    const [statusFilter, setStatusFilter] = useSessionState<FabStatusFilter>('view-all-fabs:status', 'all');
    const isSuperAdmin = useIsSuperAdmin();
    const permissions = usePermission('View all FABS');

    // Determine table action permissions
    const canAddNote = isSuperAdmin || permissions.can_create;
    const canToggleOnHold = isSuperAdmin || permissions.can_create;
    const canExport = isSuperAdmin || permissions.can_read;
    // Archive / delete / restore follow the API rule: Write (or Delete) on FAB IDs.
    const canRemoveFab = usePermission('FAB IDs').canDelete;

    // Extract sales persons
    const { data: salesPersonsData, isLoading: isSalesPersonsLoading } = useGetEmployeeSalesPersonsQuery();
    const salesPersons = useMemo(() => {
        if (!salesPersonsData) return [];
        return Array.isArray(salesPersonsData)
            ? salesPersonsData.map((sp: any) => ({
                id: sp.id || sp.user_id,
                name: sp.name || `${sp.first_name} ${sp.last_name}`,
            }))
            : [];
    }, [salesPersonsData]);

    const tableState = useTableState({
        tableId: drill ? 'view-all-fabs-drill' : 'view-all-fabs-table',
        defaultPagination: { pageIndex: 0, pageSize: 25 },
        defaultDateFilter: 'all',
        // A report figure shows all of its FABs.
        defaultInstallStatusFilter: drill ? 'all' : STANDARD_VIEW.install,
        // Back and a refresh return to the same filters/page (this tab only).
        persistState: true,
        persistIn: 'session',
    });

    // The filters are in the address (Back, refresh, a shared link) and can be saved as the user's own default.
    const {
        installStatusFilter, currentStageFilter, fabTypeFilter, salesPersonFilter,
        setInstallStatusFilter, setCurrentStageFilter, setFabTypeFilter, setSalesPersonFilter,
    } = tableState;
    const view = useMemo<FabsView>(() => ({
        install: installStatusFilter || 'all',
        status: statusFilter,
        stage: currentStageFilter || 'all',
        fab_type: fabTypeFilter || 'all',
        sales_person: salesPersonFilter || 'all',
    }), [installStatusFilter, statusFilter, currentStageFilter, fabTypeFilter, salesPersonFilter]);
    const applyView = useCallback((next: FabsView) => {
        setInstallStatusFilter(next.install);
        setStatusFilter(next.status as FabStatusFilter);
        setCurrentStageFilter(next.stage);
        setFabTypeFilter(next.fab_type);
        setSalesPersonFilter(next.sales_person);
    }, [setInstallStatusFilter, setStatusFilter, setCurrentStageFilter, setFabTypeFilter, setSalesPersonFilter]);
    const resolveView = useCallback((next: FabsView): FabsView | null => {
        const isPerson = !['all', 'no_sales_person'].includes(next.sales_person);
        if (isPerson && isSalesPersonsLoading) return null;
        return {
            ...next,
            install: oneOf(next.install, ['all', 'complete', 'incomplete'], STANDARD_VIEW.install),
            status: oneOf(next.status, ['all', 'active', 'on_hold', ...(canRemoveFab ? ['archived'] : [])], 'all'),
            stage: oneOf(next.stage, STAGE_ORDER, 'all'),
            // Someone who has left the list of sales people no longer filters it.
            sales_person: isPerson && !salesPersons.some((person) => person.name === next.sales_person) ? 'all' : next.sales_person,
        };
    }, [isSalesPersonsLoading, salesPersons, canRemoveFab]);
    const savedView = useSavedView({
        preferenceKey: VIEW_ALL_FABS_VIEW_PREFERENCE,
        pageName: 'View All Fabs',
        standard: STANDARD_VIEW,
        standardLabel: 'incomplete FABs',
        mainFilter: 'install',
        view,
        apply: applyView,
        resolve: resolveView,
        enabled: !isNewFabForm && !drill,
    });

    const skip = tableState.pagination.pageIndex * tableState.pagination.pageSize;

    const queryParams = useMemo(() => {
        const params: any = {
            skip,
            limit: tableState.pagination.pageSize,
            // The server sorts the whole list by the chosen column; newest FABs first otherwise.
            ...fabListSort(tableState.sorting, FAB_LIST_TABLES.viewAllFabs.sortKeys, 'fab_id_desc'),
        };
        if (drill) params.drill = drill.key;
        if (statusFilter === 'archived') params.status_slug = 'archived';
        else if (statusFilter !== 'all') params.status_id = statusFilter === 'active' ? 1 : 0;
        if (tableState.searchQuery) {
            params.search = tableState.searchQuery;
            params.type = (tableState as any).searchType || 'fab_id';
        }
        if (tableState.searchType) params.type = tableState.searchType;
        if (tableState.fabTypeFilter && tableState.fabTypeFilter !== 'all')
            params.fab_type = tableState.fabTypeFilter;
        if (tableState.currentStageFilter && tableState.currentStageFilter !== 'all')
            params.current_stage = tableState.currentStageFilter;
        if (tableState.installStatusFilter && tableState.installStatusFilter !== 'all')
            params.install_status = tableState.installStatusFilter;
        if (tableState.salesPersonFilter && tableState.salesPersonFilter !== 'all') {
            if (tableState.salesPersonFilter === 'no_sales_person') params.sales_person_name = '';
            else {
                const selectedSalesPerson = salesPersons.find((sp: any) => sp.name === tableState.salesPersonFilter);
                if (selectedSalesPerson?.id) params.sales_person_id = selectedSalesPerson.id;
            }
        }
        if (tableState.dateFilter && tableState.dateFilter !== 'all') {
            if (tableState.dateFilter === 'custom') {
                if (tableState.dateRange?.from)
                    params.draft_completed_start = format(tableState.dateRange.from, 'yyyy-MM-dd');
                if (tableState.dateRange?.to)
                    params.draft_completed_end = format(tableState.dateRange.to, 'yyyy-MM-dd');
            } else {
                params.date_filter = tableState.dateFilter;
            }
        }
        return params;
    }, [
        drill,
        skip,
        tableState.pagination.pageSize,
        tableState.searchQuery,
        tableState.searchType,
        tableState.fabTypeFilter,
        tableState.currentStageFilter,
        tableState.installStatusFilter,
        tableState.salesPersonFilter,
        tableState.dateFilter,
        tableState.dateRange,
        salesPersons,
        statusFilter,
        tableState.sorting,
    ]);

    const { data, isLoading, error, isError, isFetching, currentData } = useGetFabsQuery(queryParams, {
        skip: !savedView.isReady,
    });
    // "Export CSV > All pages": the same filters and sort as the list on screen.
    const exportAll = useMemo(
        () => fabListExport(FAB_LIST_TABLES.viewAllFabs, fabListRequestParams(queryParams)),
        [queryParams],
    );

    if (isNewFabForm) {
        return <NewFabIdForm />;
    }

    if (isLoading || !savedView.isReady) {
        return (
            <div className="">
                <Container>
                    <Toolbar className=' '>
                        <ToolbarHeading title="All Fabs" description="" />
                    </Toolbar>
                    <div className="space-y-4 mt-4">
                        <Skeleton className="h-16 w-full" />
                        <Skeleton className="h-16 w-full" />
                        <Skeleton className="h-16 w-full" />
                    </div>
                </Container>
            </div>
        );
    }

    if (isError) {
        return (
            <div className="">
                <Container>
                    <Toolbar className=' '>
                        <ToolbarHeading title="All Fabs" description="" />
                    </Toolbar>
                    <ListDrillBanner list="fabs" />
                    <Alert variant="destructive" className="mt-4">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Error</AlertTitle>
                        <AlertDescription>
                            {error ? `Failed to load FAB data: ${JSON.stringify(error)}` : "Failed to load FAB data"}
                        </AlertDescription>
                    </Alert>
                </Container>
            </div>
        );
    }

    const jobsData: IJob[] = data?.data?.map(transformFabToJob) || [];

    return (
        <div className="">
            <Container>
                <Toolbar className=' '>
                    <ToolbarHeading title="All Fabs" description="View & track all Alpha granite FAB ID'S" />
                    <ToolbarActions>
                        <Can action="create" on="View all FABS">
                            <Link to="/sales/new-fab-id">
                                <Button className="">
                                    <Plus />
                                    New FAB ID
                                </Button>
                            </Link>
                        </Can>
                        {/* <Can action="rea" on="View all FABS"> */}
                        <Link to="/create-jobs">
                            <Button className="">
                                <Eye />
                                View Jobs
                            </Button>
                        </Link>
                        {/* </Can> */}
                    </ToolbarActions>
                </Toolbar>
                <ListDrillBanner list="fabs" />
                <JobSalesTable
                    jobs={jobsData}
                    scrollRestoreKey={drill ? undefined : 'view-all-fabs'}
                    path='sales'
                    isLoading={isFetching && !currentData}
                    useBackendPagination={true}
                    totalRecords={data?.total || 0}
                    tableState={tableState}
                    statusFilter={statusFilter}
                    onStatusFilterChange={(value) => {
                        setStatusFilter(value);
                        tableState.setPagination((previous) => ({ ...previous, pageIndex: 0 }));
                    }}
                    showSalesPersonFilter={true}
                    showScheduleFilter={false}
                    salesPersons={salesPersons}
                    visibleColumns={FAB_LIST_TABLES.viewAllFabs.columns}
                    // 👇 Pass permission props
                    canAddNote={canAddNote}
                    canToggleOnHold={canToggleOnHold}
                    canExport={canExport}
                    canRemoveFab={canRemoveFab}
                    serverSortKeys={FAB_LIST_TABLES.viewAllFabs.sortKeys}
                    exportAll={exportAll}
                    savedView={drill ? undefined : savedView}
                />
            </Container>
        </div>
    );
}