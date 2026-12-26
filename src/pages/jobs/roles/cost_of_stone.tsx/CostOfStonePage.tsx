import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { format } from 'date-fns';
import { Container } from '@/components/common/container';
import { fabWidgetRequestParams, useGetFabsCostOfStoneQuery } from '@/store/api/job';
import { FAB_LIST_TABLES, fabListExport } from '@/lib/fab-list-tables';
import { serverSortParams } from '@/lib/table-export';
import { useGetSalesPersonsQuery } from '@/store/api/employee';
import { useTableState } from '@/hooks/use-table-state';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { JobTable } from '../../components/JobTable';
import { IJob } from '../../components/job';
import { EditStoneCostModal } from './EditCostOfStone';
import { usePermission, useIsSuperAdmin } from '@/hooks/use-permission';

// Transform the actual API response to match IJob
const transformToJob = (item: any): IJob => ({
    id: item.fab_id,
    fab_id: String(item.fab_id),
    job_no: item.job_number || '',
    job_name: item.job_name || '',
    date: item.sct_completed_date?.split('T')[0] || '',
    fab_type: item.fab_type || '',
    sales_person_name: '',
    total_sq_ft: String(item.total_sqft ?? '0'),
    revenue: String(item.revenue ?? '0'),
    stone_cost: item.cost_of_stone,
    acct_name: item.account_name || '',
    input_area: item.input_area || '',
    // Required fields with defaults
    no_of_pieces: '-',
    gp: '-',
    draft_completed: '',
    cnc_operator: '',
    template_received: '',
    revised: '',
    sct_completed: '',
    stone_type_name: item.stone_type_name || '',
    stone_color_name: item.stone_color_name || '',
    stone_thickness_value: item.stone_thickness_value || '',
    edge_name: item.edge_name || '',
    fab_notes: item.fab_notes || [],
    job_id: 0,
    on_hold: false,
    status_id: 1,
    // Extra field for editability from API
    is_cost_of_stone_editable: item.is_cost_of_stone_editable ?? true,
});

const CostOfStonePage = () => {
    const isSuperAdmin = useIsSuperAdmin();

    // 👇 Get permissions for the 'cost_of_stone' menu (adjust as needed)
    const permissions = usePermission('Cost Of Stone');

    // Determine what actions the user is allowed to do
    const canAddNote = isSuperAdmin || permissions.can_create;          // Add Note menu item
    const canToggleOnHold = isSuperAdmin || permissions.can_create;     // On Hold toggle column
    const canEditStoneCost = isSuperAdmin || permissions.can_create;    // Edit Cost button (custom action)

    const { data: salesPersonsData } = useGetSalesPersonsQuery();
    const salesPersons = useMemo(() => {
        if (!salesPersonsData) return [];
        let raw: any[] = [];
        if (Array.isArray(salesPersonsData)) raw = salesPersonsData;
        else if (typeof salesPersonsData === 'object' && 'data' in salesPersonsData)
            raw = (salesPersonsData as any).data || [];
        return raw;
    }, [salesPersonsData]);

    const tableState = useTableState({
        tableId: 'cost-of-stone-table',
        defaultPagination: { pageIndex: 0, pageSize: 25 },
        defaultDateFilter: 'all',
        // Back and a refresh return to the same filters and page (this tab only).
        persistState: true,
        persistIn: 'session',
    });

    const skip = tableState.pagination.pageIndex * tableState.pagination.pageSize;

    const queryParams = useMemo(() => {
        const params: any = {
            skip,
            limit: tableState.pagination.pageSize,
            // A sorted column is ordered by the server over the whole queue; otherwise oldest SCT completion first.
            ...serverSortParams(tableState.sorting, FAB_LIST_TABLES.costOfStone.sortKeys),
        };
        if (tableState.searchQuery) params.search = tableState.searchQuery;
        if (tableState.searchType) params.type = tableState.searchType;
        if (tableState.fabTypeFilter && tableState.fabTypeFilter !== 'all')
            params.fab_type = tableState.fabTypeFilter;
          if (tableState.dateFilter && tableState.dateFilter !== 'all') {
            if (tableState.dateFilter === 'custom') {
                if (tableState.dateRange?.from)
                    params.sct_completed_start = format(tableState.dateRange.from, 'yyyy-MM-dd');
                if (tableState.dateRange?.to)
                    params.sct_completed_end = format(tableState.dateRange.to, 'yyyy-MM-dd');
            } else {
                params.date_filter = tableState.dateFilter;
            }
        }
        return params;
    }, [
        skip,
        tableState.pagination.pageSize,
        tableState.searchQuery,
        tableState.searchType,
        tableState.fabTypeFilter,
        tableState.dateFilter,
        tableState.dateRange,
        tableState.sorting,
    ]);

    const { data, refetch, isFetching, currentData } = useGetFabsCostOfStoneQuery(queryParams);
    // "Export CSV > All pages": the same search, filters and sort as the queue on screen.
    const exportAll = useMemo(
        () => fabListExport(FAB_LIST_TABLES.costOfStone, fabWidgetRequestParams(queryParams)),
        [queryParams],
    );
    const rawData = data?.data || [];
    const totalRecords = data?.total || 0;

    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const [editingFab, setEditingFab] = useState<any>(null);

    const jobsData = useMemo(() => rawData.map(transformToJob), [rawData]);

    const totalStoneCost = jobsData.reduce((sum, job) => sum + (job.stone_cost || 0), 0);

    return (
        <Container>
            <Toolbar>
                <ToolbarHeading title="Cost of Stone" description="Enter cost of stone after SCT complete" />
                <div className="ml-auto flex items-center gap-4">
                    {/* optional totals could go here */}
                </div>
            </Toolbar>

            <JobTable
                jobs={jobsData as IJob[]}
                path="cost-of-stone"
                isLoading={isFetching && !currentData}
                useBackendPagination
                totalRecords={totalRecords}
                tableState={tableState}
                showSalesPersonFilter={false}
                visibleColumns={FAB_LIST_TABLES.costOfStone.columns}
                serverSortKeys={FAB_LIST_TABLES.costOfStone.sortKeys}
                exportAll={exportAll}
                // 👇 Pass permission props for Add Note and On Hold toggle
                canAddNote={canAddNote}
                // canToggleOnHold={canToggleOnHold}
                customActionsColumn={(job) => {
                    const isEditable = (job as any).is_cost_of_stone_editable;
                    // Show the edit button only if the user has permission AND the record is editable
                    const canEdit = canEditStoneCost && isEditable;
                    return (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setEditingFab(job)}
                            disabled={!canEdit}
                            title={!canEdit ? (isEditable ? "You don't have permission to edit stone cost" : "Stone cost cannot be edited for this FAB") : "Edit cost"}
                        >
                            Edit Cost
                        </Button>
                    );
                }}
            />

            <EditStoneCostModal
                open={!!editingFab}
                onClose={() => setEditingFab(null)}
                fab={editingFab}
                onSuccess={() => refetch()}
            />
        </Container>
    );
};

export default CostOfStonePage;