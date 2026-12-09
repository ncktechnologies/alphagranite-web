import { useSessionState } from '@/hooks/use-session-state';
import { useMemo, useState } from 'react';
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
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { exportTableToCSV } from '@/lib/exportToCsv';
import type { DepartmentUser } from '@/store/api/department';
import { Can } from '@/components/permission';





const StatusBadge = ({ status }: { status?: string | number }) => {
    const s = status === undefined || status === null ? undefined : String(status);
    if (!s) return <span className="text-xs text-muted-foreground">-</span>;

    const colors: Record<string, string> = {
        '1': 'bg-blue-100 text-blue-700',
        '0': 'bg-pink-100 text-pink-700',
    };

    const colorClass = colors[s] ?? 'bg-accent text-secondary-foreground';

    return (
        <span
            className={`px-2 py-0.5 text-xs font-medium rounded-full ${colorClass}`}
        >
            {s === '1' ? 'Active' : s === '0' ? 'Inactive' : s}
        </span>
    );
};

interface employeeProps {
    employees: DepartmentUser[];
}
const DepartmentTable = ({ employees }: employeeProps) => {
    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 5,
    });
    const [sorting, setSorting] = useState<SortingState>([]);
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
    const [searchQuery, setSearchQuery] = useSessionState('search:departments', '');

    const filteredData = useMemo(() => {
        if (!searchQuery) return employees;
        const query = searchQuery.toLowerCase();
        return employees.filter(
            (item) =>
                `${item.first_name} ${item.last_name}`.toLowerCase().includes(query) ||
                item.email.toLowerCase().includes(query) ||
                (item.phone && item.phone.toLowerCase().includes(query))
        );
    }, [searchQuery, employees]);

    const columns = useMemo<ColumnDef<DepartmentUser>[]>(
        () => [

            {
                id: 'name',
                accessorFn: (row) => `${row.first_name} ${row.last_name}`,
                header: ({ column }) => (
                    <DataGridColumnHeader title="EMPLOYEE NAME" column={column} />
                ),
                cell: ({ row }) => {
                    const fullName = `${row.original.first_name} ${row.original.last_name}`;
                    const initials = `${row.original.first_name[0]}${row.original.last_name[0]}`;

                    return (
                        <div className="flex items-center truncate max-w-[200px]">
                            <Avatar className="w-8 h-8 mr-3">
                                {row.original.profile_image_id && (
                                    <AvatarImage src={row.original.profile_image_id} alt={fullName} />
                                )}
                                <AvatarFallback className="bg-border text-secondary-foreground">
                                    {initials}
                                </AvatarFallback>
                            </Avatar>
                            <span className="text-sm text-text">{fullName}</span>
                        </div>
                    );
                },
                enableSorting: true,
                size: 200,
                meta: {
                    skeleton: <Skeleton className="h-5 w-[160px]" />,
                    format: (_value: any, row: DepartmentUser) => `${row.first_name} ${row.last_name}`,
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
                id: 'address',
                accessorFn: (row) => row.home_address,
                header: ({ column }) => (
                    <DataGridColumnHeader title="ADDRESS" column={column} />
                ),
                cell: ({ row }) => (
                    <span className="text-sm text-text truncate block max-w-[280px]">
                        {row.original.home_address}
                    </span>
                ),
                enableSorting: false,
                size: 280,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: 'phone',
                accessorFn: (row) => row.phone,
                header: ({ column }) => (
                    <DataGridColumnHeader title="PHONE NO" column={column} />
                ),
                cell: ({ row }) => (
                    <span className="text-sm text-text truncate block max-w-[130px]">
                        {row.original.phone || '-'}
                    </span>
                ),
                enableSorting: false,
                size: 130,
                meta: { format: (value: string) => value || '-' },
            },
            {
                id: 'role',
                accessorFn: (row) => row.role,
                header: ({ column }) => (
                    <DataGridColumnHeader title="ROLE" column={column} />
                ),
                cell: ({ row }) => (
                    <span className="text-sm text-text truncate block max-w-[120px]">{row.original.role}</span>
                ),
                enableSorting: true,
                size: 120,
                meta: { format: (value: string) => value || '' },
            },
            {
                id: 'status',
                accessorFn: (row) => row.status,
                header: ({ column }) => (
                    <DataGridColumnHeader title="STATUS" column={column} />
                ),
                cell: ({ row }) => <StatusBadge status={row.original.status} />,
                enableSorting: true,
                size: 110,
                meta: {
                    format: (value: string | number | undefined) => {
                        const s = value === undefined || value === null ? '' : String(value);
                        if (s === '1') return 'Active';
                        if (s === '0') return 'Inactive';
                        return s;
                    },
                },
            },
        ],
        [],
    );

    const table = useReactTable({
        columns,
        data: filteredData,
        pageCount: Math.ceil((filteredData?.length || 0) / pagination.pageSize),
        getRowId: (row: DepartmentUser) => String(row.id),
        state: { pagination, sorting, rowSelection },
        columnResizeMode: 'onChange',
        onPaginationChange: setPagination,
        onSortingChange: setSorting,
        enableRowSelection: false,
        onRowSelectionChange: setRowSelection,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
    });

    return (
        <DataGrid
            table={table}
            recordCount={filteredData?.length || 0}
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
                                {searchQuery?.length > 0 && (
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
                            <Select >
                                <SelectTrigger className="w-[170px] h-[34px]">
                                    <SelectValue placeholder="2 June - 9 June" />
                                </SelectTrigger>
                                <SelectContent className="w-32">
                                    <SelectItem value="active">Active</SelectItem>
                                    <SelectItem value="disabled">Disabled</SelectItem>
                                    <SelectItem value="pending">Pending</SelectItem>
                                </SelectContent>
                            </Select>
                            {/* <Select>
                                <SelectTrigger className="w-[100px] h-[34px]">
                                    <SelectValue placeholder="Gender" />
                                </SelectTrigger>
                                <SelectContent className="w-32">
                                    <SelectItem value="latest">Male</SelectItem>
                                    <SelectItem value="older">Female</SelectItem>
                                </SelectContent>
                            </Select> */}
                        </div>
                    </CardHeading>
                    <CardToolbar>
                        <Can action="read" on="department">
                            <Button variant="outline" onClick={() => exportTableToCSV(table, "department-employees")}>
                                Export CSV
                            </Button>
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
    );
};

export { DepartmentTable };
