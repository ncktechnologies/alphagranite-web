import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { stageTimerFields } from '@/pages/jobs/components/stageTimerStatus';
import { format } from 'date-fns';
import { useNavigate } from 'react-router';
import { JobTable } from '../../components/JobTable';
import { IJob } from '../../components/job';
import { Container } from '@/components/common/container';
import { fabWidgetRequestParams, useGetFabsQuery, Fab, useGetFabsCncQuery } from '@/store/api/job';
import { fabListSort } from '@/lib/fab-list-sort';
import { FAB_LIST_TABLES, fabListExport } from '@/lib/fab-list-tables';
import { useGetEmployeeSalesPersonsQuery, useGetSalesPersonsQuery } from '@/store/api/employee';
import { useTableState } from '@/hooks/use-table-state';
import { useDrafterFilter } from '@/hooks/use-drafter-filter';
import { useMemo, useState } from 'react';
import { AssignDrafterModal } from './components/AssignDrafterModal';
import { usePermission, useIsSuperAdmin } from '@/hooks/use-permission';

// Transform Fab data to match IJob interface
export const transformFabToJob = (fab: Fab): IJob => {
    return {
        id: fab.id,
        fab_type: fab.fab_type,
        fab_id: String(fab.id),
        job_name: `${fab.job_details?.name}`,
        job_no: String(fab.job_details?.job_number),
        date: fab.final_programming_completed_date || '',
        current_stage: fab.current_stage,
        sales_person_name: fab.sales_person_name || '',
        acct_name: fab.account_name || '',
        input_area: fab.input_area || '',
        no_of_pieces: fab.no_of_pieces ? `${fab.no_of_pieces}` : '-',
        total_sq_ft: String(fab.total_sqft || '-'),
        revenue: fab.revenue || '-',
        gp: fab.gp || '-',
        draft_completed: fab.drafting_session?.status || 'Not started',
        ...stageTimerFields(fab.cnc_session),
        cnc_operator: fab.cnc_data?.drafter_name || '-',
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
        cnc_ln_ft: fab.cnc_linft || '-',
    };
};

const CNCPage = () => {
    const navigate = useNavigate();
    const isSuperAdmin = useIsSuperAdmin();

    const permissions = usePermission('CNC Programming'); // Fetch permissions for CNC Programming

    const canAddNote = isSuperAdmin || permissions.can_create;          // Add Note menu item
    const canToggleOnHold = isSuperAdmin || permissions.can_create;     // On Hold toggle column
    const canAssignCNC = isSuperAdmin || permissions.can_create;        // Toolbar "Assign CNC" button
    const canReassignCNC = isSuperAdmin || permissions.can_create;      // Reassign button inside cnc_operator column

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
        tableId: 'cnc-table',
        defaultPagination: { pageIndex: 0, pageSize: 25 },
        defaultDateFilter: 'all',
        // Back and a refresh return to the same filters and page (this tab only).
        persistState: true,
        persistIn: 'session',
    });
    const { drafters, drafterFilter, setDrafterFilter, filterValue: drafterId } = useDrafterFilter(
        () => tableState.setPagination((prev) => ({ ...prev, pageIndex: 0 })),
        'cnc',
    );

    const skip = tableState.pagination.pageIndex * tableState.pagination.pageSize;

    // Build query params
    const queryParams = useMemo(() => {
        const params: any = {
            skip,
            limit: tableState.pagination.pageSize,
            current_stage: '',
            // A sorted column is ordered by the server over the whole list; otherwise the list's own order.
            ...fabListSort(tableState.sorting, FAB_LIST_TABLES.cnc.sortKeys),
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
                    params.shop_date_start = format(tableState.dateRange.from, 'yyyy-MM-dd');
                if (tableState.dateRange?.to)
                    params.shop_date_end = format(tableState.dateRange.to, 'yyyy-MM-dd');
            } else {
                params.date_filter = tableState.dateFilter;
            }
        }
        // Latest assignee for this stage; 0 = unassigned.
        if (drafterId !== undefined) params.cnc_operator_id = drafterId;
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
        tableState.sorting,
        salesPersons,
    ]);

    const { data, isFetching, currentData } = useGetFabsCncQuery(queryParams);
    // "Export CSV > All pages": the same search, filters and sort as the list on screen.
    const exportAll = useMemo(
        () => fabListExport(FAB_LIST_TABLES.cnc, fabWidgetRequestParams(queryParams)),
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

    const handleAssignCNCClick = () => {
        if (selectedRows.length > 0) {
            setReassignJob(null);
            setShowAssignModal(true);
        }
    };

    const handleReassignCNCClick = (job: IJob) => {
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
    };

    return (
        <Container>
            <Toolbar>
                <ToolbarHeading title="CNC Programming" description="View and manage CNC Programming tasks" />
            </Toolbar>
            <JobTable
                jobs={jobsData}
                path="cnc"
                isLoading={isFetching && !currentData}
                useBackendPagination
                totalRecords={data?.total || 0}
                tableState={tableState}
                showSalesPersonFilter
                showDrafterFilter
                drafters={drafters}
                drafterFilter={drafterFilter}
                setDrafterFilter={setDrafterFilter}
                salesPersons={salesPersons}
                enableMultiSelect
                selectedRows={selectedRows}
                setSelectedRows={setSelectedRows}
                showAssignCNCButton
                onAssignCNCClick={handleAssignCNCClick}
                onReassignCNCClick={handleReassignCNCClick}
                noteStage='cnc'
                visibleColumns={FAB_LIST_TABLES.cnc.columns}
                serverSortKeys={FAB_LIST_TABLES.cnc.sortKeys}
                exportAll={exportAll}
                timerStatusTitle="CNC Status"
                
                canAddNote={canAddNote}
                canToggleOnHold={canToggleOnHold}
                canAssignCNC={canAssignCNC}
                canReassignCNC={canReassignCNC}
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

export default CNCPage;