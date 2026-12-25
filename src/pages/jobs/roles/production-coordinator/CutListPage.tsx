import { useSessionState } from '@/hooks/use-session-state';
import React, { useEffect, useState, useMemo } from 'react';
import type { SortingState } from '@tanstack/react-table';
import { format } from 'date-fns';
import { Container } from '@/components/common/container';
import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { CutListTableWithCalculations } from './CutListTableWithCalculations';
import { fabListRequestParams, useGetFabsQuery, useGetFabTypesQuery, useCreateFabNoteMutation } from '@/store/api/job';
import { fabListSort } from '@/lib/fab-list-sort';
import { FAB_LIST_TABLES, fabListExport } from '@/lib/fab-list-tables';
import { useGetEmployeeSalesPersonsQuery, useGetSalesPersonsQuery } from '@/store/api/employee';
import { DateRange } from 'react-day-picker';
import { usePermission, useIsSuperAdmin } from '@/hooks/use-permission'; // 👈 import permission hooks

const CutListPage = () => {
    const isSuperAdmin = useIsSuperAdmin();

    const permissions = usePermission('Cut List');

    // Determine what actions the user is allowed to do
    const canAddNote = isSuperAdmin || permissions.can_create;      // Add Note menu item
    const canToggleOnHold = isSuperAdmin || permissions.can_create; // On Hold toggle column
    const canExport = isSuperAdmin || permissions.can_read;         // Export CSV button (optional)

    const [searchQuery, setSearchQuery] = useSessionState('search:cut-list', '');
    const [searchType, setSearchType] = useSessionState<'fab_id' | 'job_number' | 'job_name' | 'account_name'>('search-type:cut-list', 'fab_id');
    const [dateFilter, setDateFilter] = useState('all');
    const [fabTypeFilter, setFabTypeFilter] = useState('all');
    const [salesPersonFilter, setSalesPersonFilter] = useState('all');
    const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
    const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 25 });
    // The server sorts the whole Cut List by the column the user picks.
    const [sorting, setSorting] = useState<SortingState>([]);
    const [createFabNote] = useCreateFabNoteMutation();

    const { data: fabTypesData } = useGetFabTypesQuery();
    // const { data: salesPersonsData } = useGetSalesPersonsQuery();
    const { data: salesPersonsData } = useGetEmployeeSalesPersonsQuery();

    const fabTypes = useMemo(() => {
        if (!fabTypesData) return [];
        let rawData: any[] = Array.isArray(fabTypesData)
            ? fabTypesData
            : (fabTypesData as any).data || [];
        return rawData.map((item: any) =>
            typeof item === 'string' ? item : item.name || String(item)
        );
    }, [fabTypesData]);

    const salesPersonMap = useMemo(() => {
        if (!salesPersonsData) return new Map<string, number>();
        let rawData: any[] = Array.isArray(salesPersonsData)
            ? salesPersonsData
            : (salesPersonsData as any).data || [];
        const map = new Map<string, number>();
        rawData.forEach((item: any) => {
            if (item?.id && item?.name) map.set(item.name, item.id);
        });
        return map;
    }, [salesPersonsData]);

    const salesPersons = useMemo(() => {
        if (!salesPersonsData) return [];
        return Array.isArray(salesPersonsData)
            ? salesPersonsData.map((sp: any) => ({
                id: sp.id || sp.user_id,
                name: sp.name || `${sp.first_name} ${sp.last_name}`,
            }))
            : [];
    }, [salesPersonsData]);

    const buildQueryParams = useMemo(() => {
        const params: any = {
            current_stage: 'cut_list',
            // One page at a time: the list endpoint pages with skip/limit.
            skip: pagination.pageIndex * pagination.pageSize,
            limit: pagination.pageSize,
            // A sorted column is ordered by the server over the whole list; otherwise the stage's own order.
            ...fabListSort(sorting, FAB_LIST_TABLES.cutList.sortKeys),
        };
        if (searchQuery) {
            params.search = searchQuery;
            params.type = searchType;
        }
        if (fabTypeFilter !== 'all') params.fab_type = fabTypeFilter;
        if (salesPersonFilter && salesPersonFilter !== 'all') {
            if (salesPersonFilter === 'no_sales_person') params.sales_person_name = '';
            else {
                const selectedSalesPerson = salesPersons.find((sp: any) => sp.name === salesPersonFilter);
                if (selectedSalesPerson?.id) params.sales_person_id = selectedSalesPerson.id;
            }
        }
        if (dateFilter !== 'all') params.date_filter = dateFilter;
        if (dateFilter === 'custom' && dateRange?.from && dateRange?.to) {
            params.shop_date_start = format(dateRange.from, 'yyyy-MM-dd');
            params.shop_date_end = format(dateRange.to, 'yyyy-MM-dd');
        }
        return params;
    }, [searchQuery, searchType, dateFilter, fabTypeFilter, salesPersonFilter, salesPersons, dateRange, pagination, sorting]);

    // A new search, filter or sort starts again from the first page.
    useEffect(() => {
        setPagination((current) => (current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }));
    }, [searchQuery, searchType, dateFilter, fabTypeFilter, salesPersonFilter, dateRange, sorting]);

    // "Export CSV > All pages": the same search, filters and sort as the list on screen.
    const exportAll = useMemo(
        () => fabListExport(FAB_LIST_TABLES.cutList, fabListRequestParams(buildQueryParams)),
        [buildQueryParams],
    );

    const { data: fabsData, isLoading: isFabsLoading, refetch } = useGetFabsQuery(buildQueryParams);

    const { fabs, stageTotals, totalRevenue } = useMemo(() => {
        if (!fabsData) return { fabs: [], stageTotals: null, totalRevenue: 0 };
        let rawData: any[] = [];
        let stageTotals: any = null;
        if (Array.isArray(fabsData)) {
            rawData = fabsData;
        } else if (typeof fabsData === 'object' && 'data' in fabsData) {
            const responseData = (fabsData as any).data;
            if (Array.isArray(responseData)) {
                rawData = responseData;
            } else if (typeof responseData === 'object') {
                rawData = responseData.data || [];
                stageTotals = responseData.stage_totals || null;
            }
        }
        const revenueTotal = rawData.reduce((sum: number, fab: any) => sum + Number(fab.revenue || 0), 0);
        if (!stageTotals) {
            stageTotals = {
                total_sqft: rawData.reduce((sum: number, fab: any) => sum + (fab.total_sqft || 0), 0),
                wj_linft: rawData.reduce((sum: number, fab: any) => sum + (fab.wj_linft || 0), 0),
                edging_linft: rawData.reduce((sum: number, fab: any) => sum + (fab.edging_linft || 0), 0),
                cnc_linft: rawData.reduce((sum: number, fab: any) => sum + (fab.cnc_linft || 0), 0),
                miter_linft: rawData.reduce((sum: number, fab: any) => sum + (fab.miter_linft || 0), 0),
                no_of_pieces: rawData.reduce((sum: number, fab: any) => sum + (fab.no_of_pieces || 0), 0),
                gp: rawData.reduce((sum: number, fab: any) => sum + (fab.gp || 0), 0),
            };
        }
        return { fabs: rawData, stageTotals, totalRevenue: revenueTotal };
    }, [fabsData]);

    const handleNoteSubmit = async (fabId: number, note: string) => {
        try {
            await createFabNote({ fab_id: fabId, note, stage: 'cut_list' }).unwrap();
        } catch (error) {
            console.error('Error creating note:', error);
            throw error;
        }
    };

    return (
        <>
            <Container className="lg:mx-0">
                <Toolbar>
                    <ToolbarHeading title="Cut List" description="Jobs scheduled for shop cut date" />
                </Toolbar>
            </Container>

            {/* <div className="flex flex-wrap gap-x-3 items-center">
                <div className="pl-5 text-secondary-foreground text-[15px]">Total SQ. FT: {stageTotals?.total_sqft || 0}</div>
                <div className="pl-5 text-secondary-foreground text-[15px]">WJ: LIN FT: {stageTotals?.wj_linft || 0}</div>
                <div className="pl-5 text-secondary-foreground text-[15px]">Edging: LIN FT: {stageTotals?.edging_linft || 0}</div>
                <div className="pl-5 text-secondary-foreground text-[15px]">TCNC: LIN FT: {stageTotals?.cnc_linft || 0}</div>
                <div className="pl-5 text-secondary-foreground text-[15px]">Miter: LIN FT: {stageTotals?.miter_linft || 0}</div>
                <div className="pl-5 text-secondary-foreground text-[15px]">No. of Pieces: {stageTotals?.no_of_pieces || 0}</div>
                <div className="pl-5 text-secondary-foreground text-[15px]">GP: {stageTotals?.gp || 0}</div>
                <div className="pl-5 text-secondary-foreground text-[15px]">Revenue: ${totalRevenue.toLocaleString()}</div>
            </div> */}

            <Container className="mt-6">
                <CutListTableWithCalculations
                    fabs={fabs}
                    fabTypes={fabTypes}
                    salesPersons={salesPersons}
                    path="/job/cut-list"
                    isLoading={isFabsLoading}
                    pagination={pagination}
                    setPagination={setPagination}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    searchType={searchType}
                    setSearchType={setSearchType}
                    dateFilter={dateFilter}
                    setDateFilter={setDateFilter}
                    fabTypeFilter={fabTypeFilter}
                    setFabTypeFilter={setFabTypeFilter}
                    salesPersonFilter={salesPersonFilter}
                    setSalesPersonFilter={setSalesPersonFilter}
                    dateRange={dateRange}
                    setDateRange={setDateRange}
                    onAddNote={handleNoteSubmit}
                    onToggleSuccess={refetch}
                    totalCount={fabsData?.total}
                    canAddNote={canAddNote}
                    canToggleOnHold={canToggleOnHold}
                    canExport={canExport}
                    sorting={sorting}
                    onSortingChange={setSorting}
                    serverSortKeys={FAB_LIST_TABLES.cutList.sortKeys}
                    exportAll={exportAll}
                />
            </Container>
        </>
    );
};

export default CutListPage;