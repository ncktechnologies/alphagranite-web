import { useSessionState } from '@/hooks/use-session-state';
import { useMemo, useState, useEffect } from 'react';
import {
    ColumnDef,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    PaginationState,
    RowSelectionState,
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
    CardTitle,
    CardToolbar,
} from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable, DataGridTableRowSelect, DataGridTableRowSelectAll } from '@/components/ui/data-grid-table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Search, X, Ellipsis } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataGridExportMenu } from '@/components/ui/data-grid-export';
import { employeeListSort } from '@/lib/employee-list';
import { Link } from 'react-router';
import { toAbsoluteUrl } from '@/lib/helpers';
import { employeeListRequestParams, useGetEmployeesQuery, Employee, useDeleteEmployeeMutation, type EmployeeListParams } from '@/store/api/employee';
import { useGetDepartmentsQuery } from '@/store/api/department';
import { useGetRolesQuery } from '@/store/api/role';
import EmployeeFormSheet from './employeeSheet';
import { toast } from 'sonner';
import { EmployeeActions } from './employee-actions';
import { usePermission } from '@/hooks/use-permission';
import { Can } from '@/components/permission';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const StatusBadge = ({ status }: { status: string }) => {
    const colors: Record<string, string> = {
        active: 'bg-green-100 text-green-700',
        inactive: 'bg-accent text-secondary-foreground',
        deleted: 'bg-red-100 text-red-600',
    };

    return (
        <span
            className={`px-2 py-0.5 text-xs font-medium rounded-full ${colors[status]}`}
        >
            {status}
        </span>
    );
};

const Employees = () => {
    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 25,
    });
    const [sorting, setSorting] = useState<SortingState>([]);
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
    const [searchQuery, setSearchQuery] = useSessionState('search:employees', '');
    const [selectedDepartment, setSelectedDepartment] = useState<string>('all');
    const [selectedStatus, setSelectedStatus] = useState<string>('all');
    const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
    const [employeeToDelete, setEmployeeToDelete] = useState<Employee | null>(null);
    const [isDeletingEmployee, setIsDeletingEmployee] = useState(false);
    const [sheetMode, setSheetMode] = useState<'create' | 'edit' | 'view'>('create');
    const [isSheetOpen, setIsSheetOpen] = useState(false);

    // Fetch employees from API with proper server-side pagination
    const listParams = useMemo<EmployeeListParams>(() => ({
        skip: pagination.pageIndex * pagination.pageSize,
        limit: pagination.pageSize,
        ...(searchQuery && { search: searchQuery }),
        ...(selectedDepartment !== 'all' && { department_id: parseInt(selectedDepartment) }),
        ...(selectedStatus === 'all' && { status_id: null }),
        ...(selectedStatus !== 'all' && { status_id: parseInt(selectedStatus) }),
        // A sorted column is ordered by the server over the whole list; otherwise first name A-Z.
        ...employeeListSort(sorting),
    }), [pagination.pageIndex, pagination.pageSize, searchQuery, selectedDepartment, selectedStatus, sorting]);
    const { data: employeesData, isLoading, refetch } = useGetEmployeesQuery(listParams);
    // "Export CSV > All pages": the same search, filters and sort as the list on screen.
    const exportAll = useMemo(
        () => ({ path: '/employees', params: employeeListRequestParams(listParams) }),
        [listParams],
    );

    // Fetch departments for filter
    const { data: departmentsData } = useGetDepartmentsQuery();

    const [deleteEmployee] = useDeleteEmployeeMutation();

    // Transform API data to match table structure
    const employees = useMemo(() => {
        if (!employeesData?.data) return [];
        return employeesData.data.map((emp: Employee) => ({
            ...emp,
            id: emp.id,
            name: `${emp.first_name} ${emp.last_name}`,
            email: emp.email,
            home_address: emp.home_address || '-',
            department_name: emp.department_name || '-',
            phone: emp.phone || '-',
            role_name: emp.role_name || '-',
            status_name: emp.status_name || '-',
        }));
    }, [employeesData]);

    // Reset to first page when filters change
    useEffect(() => {
        setPagination(prev => ({ ...prev, pageIndex: 0 }));
    }, [searchQuery, selectedDepartment, selectedStatus, sorting]);

    const handleView = (employee: Employee) => {
        setSelectedEmployee(employee);
        setSheetMode('view');
        setIsSheetOpen(true);
    };

    const handleEdit = (employee: Employee) => {
        setSelectedEmployee(employee);
        setSheetMode('edit');
        setIsSheetOpen(true);
    };

    const handleDelete = (employee: Employee) => {
        setEmployeeToDelete(employee);
    };

    const confirmDeleteEmployee = async () => {
        if (!employeeToDelete) return;

        setIsDeletingEmployee(true);
        try {
            await deleteEmployee(employeeToDelete.id).unwrap();
            toast.success('Employee deleted successfully');
            setEmployeeToDelete(null);
            refetch();
        } catch (error) {
            console.error('Failed to delete employee:', error);
            // toast.error('Failed to delete employee');
        } finally {
            setIsDeletingEmployee(false);
        }
    };

    const handleCreateNew = () => {
        setSelectedEmployee(null);
        setSheetMode('create');
        setIsSheetOpen(true);
    };

    const getEmployeeData = (id: number): Employee | undefined => {
        return employeesData?.data?.find((e: Employee) => e.id === id);
    };

    const filteredData = useMemo(() => {
        return employees;
    }, [employees]);

    const columns = useMemo<ColumnDef<Employee>[]>(
        () => [
            {
                id: 'hcp_employee_id',
                accessorFn: (row) => row.hcp_employee_id,
                header: ({ column }) => (
                    <DataGridColumnHeader title="HCP EMPLOYEE ID" column={column} />
                ),
                cell: ({ row }) => (
                    <span className="text-sm text-text truncate block max-w-[150px]">{row.original.hcp_employee_id || ''}</span>
                ),
                meta: { format: (value: string) => value || '' },
            },
            {
                id: 'name',
                accessorFn: (row) => row.name,
                header: ({ column }) => (
                    <DataGridColumnHeader title="EMPLOYEE NAME" column={column} />
                ),
                cell: ({ row }) => (
                    <div className="flex items-center truncate max-w-[200px]">
                        <Avatar className="w-8 h-8 mr-3">
                            <AvatarImage src={toAbsoluteUrl(row.original.profile_image_url || '')} alt="" >
                            </AvatarImage>
                            <AvatarFallback className="bg-border text-secondary-foreground">
                                {row.original.name && row.original.name.split(' ').map(n => n[0]).join('')}
                            </AvatarFallback>
                        </Avatar>
                        <span className="text-sm  text-text">{row.original.name}</span>
                    </div>
                ),
                enableSorting: true,
                size: 220,
                meta: {
                    skeleton: <Skeleton className="h-5 w-[160px]" />,
                    format: (_value: any, row: Employee) => row.name || '',
                },
            },
            {
                id: 'email',
                accessorFn: (row) => row.email,
                header: ({ column }) => (
                    <DataGridColumnHeader title="EMAIL" column={column} />
                ),
                cell: ({ row }) => (
                    <span className="text-sm text-text truncate block max-w-[200px]">
                        {row.original.email}
                    </span>
                ),
                enableSorting: true,
                size: 200,
                meta: { format: (value: string) => value || '' },
            },

            {
                id: 'department',
                accessorFn: (row) => row.department_name,
                header: ({ column }) => (
                    <DataGridColumnHeader title="DEPARTMENT" column={column} />
                ),
                cell: ({ row }) => (
                    <span className="text-sm text-text truncate block max-w-[140px]">{row.original.department_name}</span>
                ),
                enableSorting: true,
                size: 140,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: 'phone',
                accessorFn: (row) => row.phone,
                header: ({ column }) => (
                    <DataGridColumnHeader title="PHONE NO" column={column} />
                ),
                cell: ({ row }) => (
                    <span className="text-sm text-text truncate block max-w-[130px]">{row.original.phone}</span>
                ),
                enableSorting: false,
                size: 130,
                meta: { format: (value: string) => value || '-' },
            },
            {
                id: 'role',
                accessorFn: (row) => row.role_name,
                header: ({ column }) => (
                    <DataGridColumnHeader title="ROLE" column={column} />
                ),
                cell: ({ row }) => (
                    <span className="text-sm text-text truncate block max-w-[120px]">{row.original.role_name ?? 'N/A'}</span>
                ),
                // The list has no role name for the server to sort by.
                enableSorting: false,
                size: 120,
                meta: { format: (value: string) => value ?? 'N/A' },
            },
            {
                id: 'status',
                accessorFn: (row) => row.status_name,
                header: ({ column }) => (
                    <DataGridColumnHeader title="STATUS" column={column} />
                ),
                cell: ({ row }) => <StatusBadge status={row.original.status_name ?? 'N/A'} />,
                enableSorting: true,
                size: 110,
                meta: { format: (value: string) => value ?? 'N/A' },
            },
            {
                id: 'actions',
                header: '',
                cell: ({ row }) => {
                    return (
                        <EmployeeActions
                            employee={row.original}
                            onView={handleView}
                            onEdit={handleEdit}
                            onDelete={handleDelete}
                        />
                    );
                },
                enableSorting: false,
                size: 60,
                meta: { format: () => '' }, // no export
            },
        ],
        [],
    );

    const table = useReactTable({
        columns,
        data: filteredData,
        pageCount: employeesData?.total ? Math.ceil(employeesData.total / pagination.pageSize) : -1,
        getRowId: (row: Employee) => String(row.id),
        state: { pagination, sorting, rowSelection },
        columnResizeMode: 'onChange',
        onPaginationChange: setPagination,
        onSortingChange: setSorting,
        enableRowSelection: true,
        onRowSelectionChange: setRowSelection,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        manualPagination: true, // Enable server-side pagination
        manualSorting: true, // The server sorts the whole list, not just this page
    });

    return (
        <>
            <AlertDialog
                open={employeeToDelete !== null}
                onOpenChange={(open) => {
                    if (!open && !isDeletingEmployee) setEmployeeToDelete(null);
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete employee?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete{' '}
                            <span className="font-medium text-foreground">
                                {employeeToDelete?.first_name} {employeeToDelete?.last_name}
                            </span>
                            ? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeletingEmployee}>Cancel</AlertDialogCancel>
                        <Button
                            variant="destructive"
                            onClick={confirmDeleteEmployee}
                            disabled={isDeletingEmployee}
                        >
                            {isDeletingEmployee ? 'Deleting...' : 'Delete'}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <EmployeeFormSheet
                trigger={<></>}
                employee={selectedEmployee || undefined}
                mode={sheetMode}
                open={isSheetOpen}
                onOpenChange={setIsSheetOpen}
                onSubmitSuccess={refetch}
            />
            <DataGrid
                table={table}
                recordCount={employeesData?.total || 0}
                isLoading={isLoading}
                tableLayout={{
                    columnsPinnable: true,
                    columnsMovable: true,
                    columnsVisibility: true,
                    cellBorder: true,
                    headerSticky: true,

                }}
            >
                <Card>
                    <CardHeader className="py-3.5 border-b">
                        <CardHeading>
                            <div className="flex items-center gap-2.5">
                                <div className="relative">
                                    <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                                    <Input
                                        placeholder="Search Users..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="ps-9 w-[230px] h-[34px]"
                                    />
                                    {searchQuery.length > 0 && (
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
                                <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                                    <SelectTrigger className="w-[170px] h-[34px]">
                                        <SelectValue placeholder="Department" />
                                    </SelectTrigger>
                                    <SelectContent className="w-40 max-h-[200px]">
                                        <SelectItem value="all">All Departments</SelectItem>
                                        {departmentsData?.items?.map((dept: any) => (
                                            <SelectItem key={dept.id} value={String(dept.id)}>
                                                {dept.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                                    <SelectTrigger className="w-[120px] h-[34px]">
                                        <SelectValue placeholder="Status" />
                                    </SelectTrigger>
                                    <SelectContent className="w-32">
                                        <SelectItem value="all">All Status</SelectItem>
                                        <SelectItem value="1">Active</SelectItem>
                                        <SelectItem value="3">Deleted</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </CardHeading>
                        <CardToolbar>
                            <Can action="read" on="employees">
                                <DataGridExportMenu
                                    table={table}
                                    filename="employees"
                                    allPages={exportAll}
                                    totalRows={employeesData?.total}
                                />
                            </Can>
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
        </>
    );
};

export { Employees };