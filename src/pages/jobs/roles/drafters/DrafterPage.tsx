import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { format } from 'date-fns';
import { useNavigate } from 'react-router';
import { JobTable } from '../../components/JobTable';
import { IJob } from '../../components/job';
import { Container } from '@/components/common/container';
import { fabListRequestParams, useGetFabsQuery, Fab } from '@/store/api/job';
import { fabListSort } from '@/lib/fab-list-sort';
import { FAB_LIST_TABLES, fabListExport } from '@/lib/fab-list-tables';
import { useGetEmployeeSalesPersonsQuery, useGetSalesPersonsQuery } from '@/store/api/employee';
import { useDrafterFilter } from '@/hooks/use-drafter-filter';
import { useTableState } from '@/hooks/use-table-state';
import { useMemo, useState } from 'react';
import { AssignDrafterModal } from './components/AssignDrafterModal';
import { usePermission, useIsSuperAdmin } from '@/hooks/use-permission'; // 👈 import permission hooks

// Transform Fab data to match IJob interface
export const transformFabToJob = (fab: Fab): IJob => {
    return {
        id: fab.id,
        fab_type: fab.fab_type,
        fab_id: String(fab.id),
        job_name: `${fab.job_details?.name}`,
        job_no: String(fab.job_details?.job_number),
        date: fab.predraft_completed_date || '',
        current_stage: fab.current_stage,
        sales_person_name: fab.sales_person_name || '',
        acct_name: fab.account_name || '',
        input_area: fab.input_area || '',
        no_of_pieces: fab.no_of_pieces ? `${fab.no_of_pieces}` : '-',
        total_sq_ft: String(fab.total_sqft || '-'),
        revenue: fab.job_details?.project_value || '-',
        gp: '-',
        draft_completed: fab.drafting_session?.status || 'Not started',
        drafter: fab.draft_data?.drafter_name || '-',
        template_received: '',
        revised: '',
        sct_completed: '',
        stone_type_name: fab.stone_type_name || '',
        stone_color_name: fab.stone_color_name || '',
        stone_thickness_value: fab.stone_thickness_value || '',
        edge_name: fab.edge_name || '',
        fab_notes: fab.fab_notes || [],
        job_id: fab.job_id,
        on_hold: fab.on_hold,
        status_id: fab.status_id,
    };
};

const DrafterPage = () => {
    const navigate = useNavigate();
    const isSuperAdmin = useIsSuperAdmin();

    // 👇 Get permissions for the 'drafting' menu (or 'drafter' – adjust as needed)
    const permissions = usePermission('drafting');

    // Determine what actions the user is allowed to do
    const canAddNote = isSuperAdmin || permissions.can_create;       
    const canToggleOnHold = isSuperAdmin || permissions.can_create;   
    const canReassignDrafter = isSuperAdmin || permissions.can_create; 
    const canAssignDrafter = isSuperAdmin || permissions.can_create;   

    // Fetch sales persons
    const { data: salesPersonsData } = useGetEmployeeSalesPersonsQuery();
      const salesPersons = useMemo(() => {
         if (!salesPersonsData) return [];
         return Array.isArray(salesPersonsData)
           ? salesPersonsData.map((sp: any) => ({
             id: sp.id || sp.user_id,
             name: sp.name || `${sp.first_name} ${sp.last_name}`,
           }))
           : [];
       }, [salesPersonsData]);

    // Extract just names for display
    const salesPersonNames = useMemo(() => {
        return salesPersons.map((sp: any) => sp.name || String(sp));
    }, [salesPersons]);

    // Table state
    const tableState = useTableState({
        tableId: 'drafting-table',
        defaultPagination: { pageIndex: 0, pageSize: 25 },
        defaultDateFilter: 'all',
        // Back and a refresh return to the same filters and page (this tab only).
        persistState: true,
        persistIn: 'session',
    });

    const { drafters: drafterOptions, drafterFilter, setDrafterFilter, filterValue: drafterId } = useDrafterFilter(
        () => tableState.setPagination((prev) => ({ ...prev, pageIndex: 0 })),
        'drafting',
    );

    const skip = tableState.pagination.pageIndex * tableState.pagination.pageSize;

    // Build query params
    const queryParams = useMemo(() => {
        const params: any = {
            skip,
            limit: tableState.pagination.pageSize,
            current_stage: 'drafting',
            // A sorted column is ordered by the server over the whole list; otherwise the stage's own order.
            ...fabListSort(tableState.sorting, FAB_LIST_TABLES.drafting.sortKeys),
        };
        if (tableState.searchQuery) params.search = tableState.searchQuery;
        if (tableState.searchType) params.type = tableState.searchType;
        if (tableState.fabTypeFilter && tableState.fabTypeFilter !== 'all')
            params.fab_type = tableState.fabTypeFilter;
        if (tableState.salesPersonFilter && tableState.salesPersonFilter !== 'all') {
            if (tableState.salesPersonFilter === 'no_sales_person') params.sales_person_name = '';
            else {
                const selectedSalesPerson = salesPersons.find((sp: any) => sp.name === tableState.salesPersonFilter);
                if (selectedSalesPerson && selectedSalesPerson.id) params.sales_person_id = selectedSalesPerson.id;
            }
        }
        if (tableState.dateFilter && tableState.dateFilter !== 'all') {
            if (tableState.dateFilter === 'custom') {
                if (tableState.dateRange?.from)
                    params.predraft_completed_start = format(tableState.dateRange.from, 'yyyy-MM-dd');
                if (tableState.dateRange?.to)
                    params.predraft_completed_end = format(tableState.dateRange.to, 'yyyy-MM-dd');
            } else {
                params.date_filter = tableState.dateFilter;
            }
        }
        // 0 asks the API for FABs with no drafter assigned.
        if (drafterId !== undefined) params.drafter_id = drafterId;
        return params;
    }, [
        drafterId,
        skip,
        tableState.pagination.pageSize,
        tableState.searchQuery,
        tableState.searchType,
        tableState.fabTypeFilter,
        tableState.salesPersonFilter,
        tableState.dateFilter,
        tableState.dateRange,
        salesPersons, // added dependency
        tableState.sorting,
    ]);

    const { data, isFetching, currentData } = useGetFabsQuery(queryParams);
    // "Export CSV > All pages": the same search, filters and sort as the list on screen.
    const exportAll = useMemo(
        () => fabListExport(FAB_LIST_TABLES.drafting, fabListRequestParams(queryParams)),
        [queryParams],
    );

    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const [showAssignModal, setShowAssignModal] = useState(false);
    const [reassignJob, setReassignJob] = useState<any>(null);
    const [reassignFabId, setReassignFabId] = useState<string | null>(null);
    const jobsData: IJob[] = data?.data?.map(transformFabToJob) || [];

    // Mappings for bulk assign
    const sqftPerFab = useMemo(() => {
        const mapping: { [key: string]: string } = {};
        data?.data?.forEach((fab) => {
            mapping[String(fab.id)] = String(fab.total_sqft || '0');
        });
        return mapping;
    }, [data]);

    const datePerFab = useMemo(() => {
        const start: { [key: string]: string } = {};
        const end: { [key: string]: string } = {};
        data?.data?.forEach((fab) => {
            start[String(fab.id)] = fab.templating_schedule_start_date || fab.draft_data?.scheduled_start_date || '';
            end[String(fab.id)] = fab.templating_schedule_due_date || fab.draft_data?.scheduled_end_date || '';
        });
        return { startDateMapping: start, endDateMapping: end };
    }, [data]);

    const handleAssignDrafterClick = () => {
        if (selectedRows.length > 0) {
            setReassignJob(null);
            setShowAssignModal(true);
        }
    };

    const handleReassignDrafterClick = (job: IJob) => {
        setReassignFabId(job.fab_id);
        setSelectedRows([]);
        setShowAssignModal(true);
    };

    const handleCloseModal = () => {
        setShowAssignModal(false);
        setReassignFabId(null);
    };
    const handleAssignSuccess = () => {
        setSelectedRows([]);
        // Optionally refetch: tableState.refetch?.()
    };

    return (
        <Container>
            <Toolbar>
                <ToolbarHeading title="Drafting" description="View and manage drafting tasks" />
            </Toolbar>
            <JobTable
                jobs={jobsData}
                path="draft"
                isLoading={isFetching && !currentData}
                useBackendPagination
                totalRecords={data?.total || 0}
                tableState={tableState}
                showSalesPersonFilter
                salesPersons={salesPersons}
                showDrafterFilter
                drafters={drafterOptions}
                drafterFilter={drafterFilter}
                setDrafterFilter={setDrafterFilter}
                enableMultiSelect
                selectedRows={selectedRows}
                setSelectedRows={setSelectedRows}
                showAssignDrafterButton
                onAssignDrafterClick={handleAssignDrafterClick}
                onReassignDrafterClick={handleReassignDrafterClick}
                visibleColumns={FAB_LIST_TABLES.drafting.columns}
                serverSortKeys={FAB_LIST_TABLES.drafting.sortKeys}
                exportAll={exportAll}
                // 👇 Pass permission props
                canAddNote={canAddNote}
                canToggleOnHold={canToggleOnHold}
                canReassignDrafter={canReassignDrafter}
                canAssignDrafter={canAssignDrafter}
            />
            <AssignDrafterModal
                open={showAssignModal}
                onClose={handleCloseModal}
                selectedFabIds={reassignFabId ? [] : selectedRows}
                reassignFabId={reassignFabId}
                initialSqftValues={sqftPerFab}
                initialStartDates={datePerFab.startDateMapping}
                initialEndDates={datePerFab.endDateMapping}
                onAssignSuccess={handleAssignSuccess}
            />
        </Container>
    );
};

export default DrafterPage;