import { Container } from '@/components/common/container';
import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { JobTable } from '../../components/JobTable';
import { IJob } from '../../components/job';
import { fabListRequestParams, useGetFabsQuery, Fab } from '@/store/api/job';
import { fabListSort } from '@/lib/fab-list-sort';
import { FAB_LIST_TABLES, fabListExport } from '@/lib/fab-list-tables';
import { useGetEmployeeSalesPersonsQuery } from '@/store/api/employee';
import { hasStoredTableState, useTableState } from '@/hooks/use-table-state';
import { usePreference } from '@/hooks/use-preference';
import {
    parseSalesPersonPreference,
    salesPersonFilterForPreference,
    salesPersonPreferenceForFilter,
    SCT_SALES_PERSON_PREFERENCE,
} from '@/lib/preferences';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useNavigate } from 'react-router';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import { useIsSuperAdmin, usePermission } from '@/hooks/use-permission'; // 👈 import usePermission

const latestDate = (...dates: (string | null | undefined)[]) =>
    dates.filter((d): d is string => !!d).sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];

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
        job_name: `${fab.job_details?.name || ''}`,
        job_no: String(fab.job_details?.job_number || ''),
        // Back from a revision: show/group by when the revision was submitted, not the original draft.
        date: latestDate((fab as any).revision_submitted_date, fab.draft_completed_date) || '',
        current_stage: fab.current_stage,
        sales_person_name: fab.sales_person_name || '',
        // Optional fields with default values
        acct_name: fab.account_name || '',
        input_area: fab.input_area || '',
        no_of_pieces: fab.no_of_pieces ? `${fab.no_of_pieces}` : "-",
        total_sq_ft: String(fab.total_sqft || "-"),
        revenue: fab.revenue || "-",
        gp: "-",
        sct_completed: (fab as any).sales_ct_data?.is_completed ? 'Yes' : 'No',
        slabsmith_used: (fab as any).slab_smith_used ? 'Yes' : 'No',
        // Add slab smith status fields for the column
        slab_smith_ag_needed: fab.slab_smith_ag_needed,
        slab_smith_cust_needed: fab.slab_smith_cust_needed,
        slabsmith_completed_date: fab.slabsmith_completed_date,

        draft_revision_notes: '', // Will be populated from fab_notes
        template_received: '',
        revised: (fab as any).sales_ct_data?.is_revision_needed ? 'Yes' : 'No',
        // sct_completed: '',
        // template_schedule: fab.templating_schedule_start_date ? formatDate(fab.templating_schedule_start_date) : '-',
        // templater: fab.technician_name || '-',
        // Add material specification fields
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

export function AfterDraftSalesPage() {
    const navigate = useNavigate();
    const isSuperAdmin = useIsSuperAdmin();

    const permissions = usePermission('SCT');

    // Determine what actions the user is allowed to do
    const canAddNote = isSuperAdmin || permissions.can_create;      // Add Note menu item
    const canToggleOnHold = isSuperAdmin || permissions.can_create; // On Hold toggle column


    // Fetch sales persons data for filter dropdown
    const { data: salesPersonsData, isLoading: isSalesPersonsLoading } = useGetEmployeeSalesPersonsQuery();

    // Extract sales persons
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

    // Filters kept for this tab (Back / refresh) win over the saved default below, so
    // note whether there are any before the table state is first written.
    const [hadStoredState] = useState(() => hasStoredTableState('sct-table', 'session'));

    // Use independent table state for SCT table
    const tableState = useTableState({
        tableId: 'sct-table',
        defaultPagination: { pageIndex: 0, pageSize: 25 },
        defaultDateFilter: 'all',
        // Back and a refresh return to the same filters and page (this tab only).
        persistState: true,
        persistIn: 'session',
    });

    // "Set as my default": the salesperson this user wants SCT filtered to when they open it.
    const salesPersonPreference = usePreference<unknown>(SCT_SALES_PERSON_PREFERENCE, null);
    const savedSalesPersonFilter = salesPersonFilterForPreference(
        parseSalesPersonPreference(salesPersonPreference.value),
        salesPersons,
    );
    const { setSalesPersonFilter } = tableState;
    // On a fresh visit the first request waits until the saved default is known and applied,
    // so the list isn't loaded once for everyone and again for the default salesperson.
    const [defaultSettled, setDefaultSettled] = useState(hadStoredState);
    const defaultKnown =
        !salesPersonPreference.isLoading && !(salesPersonPreference.isSet && isSalesPersonsLoading);

    useEffect(() => {
        if (defaultSettled || !defaultKnown) return;
        if (savedSalesPersonFilter) setSalesPersonFilter(savedSalesPersonFilter);
        setDefaultSettled(true);
    }, [defaultSettled, defaultKnown, savedSalesPersonFilter, setSalesPersonFilter]);

    const saveSalesPersonDefault = (filter: string) => {
        const preference = salesPersonPreferenceForFilter(filter, salesPersons);
        if (!preference) return;
        const label = filter === 'no_sales_person' ? 'No Sales Person' : filter;
        salesPersonPreference
            .save(preference)
            .then(() => toast.success(`SCT will open showing ${label}.`))
            .catch(() => toast.error('Your default could not be saved. Please try again.'));
    };

    const clearSalesPersonDefault = () => {
        salesPersonPreference
            .clear()
            .then(() => toast.success('SCT will open showing all sales persons.'))
            .catch(() => toast.error('Your default could not be cleared. Please try again.'));
    };

    // Calculate skip value for pagination
    const skip = tableState.pagination.pageIndex * tableState.pagination.pageSize;

    // Build query params for backend
    const queryParams = useMemo(() => {
        const params: any = {
            skip,
            limit: tableState.pagination.pageSize,
            current_stage: 'sales_ct', // Changed to SCT stage
            // A sorted column is ordered by the server over the whole list; otherwise the stage's own order.
            ...fabListSort(tableState.sorting, FAB_LIST_TABLES.sct.sortKeys),
        };

        if (tableState.searchQuery) {
            params.search = tableState.searchQuery;
        }
        if (tableState.searchType) {
            params.type = tableState.searchType;
        }
        if (tableState.fabTypeFilter && tableState.fabTypeFilter !== 'all') {
            params.fab_type = tableState.fabTypeFilter;
        }

        // Add sales person filter using ID
        if (tableState.salesPersonFilter && tableState.salesPersonFilter !== 'all') {
            if (tableState.salesPersonFilter === 'no_sales_person') {
                // Filter for fabs without a sales person
                params.sales_person_name = '';
            } else {
                // Find the sales person object by name and get the ID
                const selectedSalesPerson = salesPersons.find((sp: any) => sp.name === tableState.salesPersonFilter);
                if (selectedSalesPerson && selectedSalesPerson.id) {
                    params.sales_person_id = selectedSalesPerson.id;
                }
            }
        }

        if (tableState.dateFilter && tableState.dateFilter !== 'all') {
            // For custom date range, use schedule_start_date and schedule_due_date
            if (tableState.dateFilter === 'custom') {
                if (tableState.dateRange?.from) {
                    // Use local date string (YYYY-MM-DD)
                    params.draft_completed_start = format(tableState.dateRange.from, 'yyyy-MM-dd');
                }
                if (tableState.dateRange?.to) {
                    params.draft_completed_end = format(tableState.dateRange.to, 'yyyy-MM-dd');
                }
                // Don't send date_filter when using custom range
            } else {
                // For other filters (today, this_week, etc.), use date_filter
                params.date_filter = tableState.dateFilter;
            }
        }

        return params;
    }, [
        skip,
        tableState.pagination.pageSize,
        tableState.searchQuery,
        tableState.fabTypeFilter,
        tableState.salesPersonFilter,
        tableState.dateFilter,
        tableState.dateRange,
        tableState.searchType,
        // The filter holds a name; the request needs that person's id from this list.
        salesPersons,
        tableState.sorting,
    ]);

    // Fetch data with backend pagination and filtering
    const { data, isLoading, isFetching, isError, error, currentData } = useGetFabsQuery(queryParams, {
        skip: !defaultSettled,
    });
    // "Export CSV > All pages": the same search, filters and sort as the list on screen.
    const exportAll = useMemo(
        () => fabListExport(FAB_LIST_TABLES.sct, fabListRequestParams(queryParams)),
        [queryParams],
    );

    const handleRowClick = (fabId: string) => {
        navigate(`/job/draft-review/${fabId}`);
    };

    // Transform Fab data to IJob format
    const jobsData: IJob[] = data?.data?.map(transformFabToJob) || [];

    if ((isLoading && !data) || !defaultSettled) {
        return (
            <div className="">
                <Container>
                    <Toolbar className=' '>
                        <ToolbarHeading title="SCT" description="View and manage SCT (Sales Check Template) tasks" />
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
                        <ToolbarHeading title="SCT" description="View and manage SCT (Sales Check Template) tasks" />
                    </Toolbar>
                    <Alert variant="destructive" className="mt-4">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Error</AlertTitle>
                        <AlertDescription>
                            {error ? `Failed to load FAB data` : "Failed to load FAB data"}
                        </AlertDescription>
                    </Alert>
                </Container>
            </div>
        );
    }


    return (
        <Container>
            <Toolbar>
                <ToolbarHeading
                    title="SCT"
                    description="View and manage SCT (Sales Check Template) tasks"
                />
            </Toolbar>
            <JobTable
                jobs={jobsData}
                path='draft-review'
                isLoading={isFetching && !currentData}
                // onRowClick={handleRowClick}
                useBackendPagination={true}
                totalRecords={data?.total || 0}
                tableState={tableState}
                showSalesPersonFilter={true}
                showScheduleFilter={false} // Remove separate schedule filter
                salesPersons={salesPersons}
                salesPersonDefault={{
                    saved: savedSalesPersonFilter,
                    onSave: saveSalesPersonDefault,
                    onClear: clearSalesPersonDefault,
                    isSaving: salesPersonPreference.isSaving,
                }}
                visibleColumns={FAB_LIST_TABLES.sct.columns}
                serverSortKeys={FAB_LIST_TABLES.sct.sortKeys}
                exportAll={exportAll}
                canAddNote={canAddNote}
                canToggleOnHold={canToggleOnHold}

            />
        </Container>
    );
}