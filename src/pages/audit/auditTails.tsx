import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { DateRange } from 'react-day-picker';
import { toast } from 'sonner';
import {
  ColumnDef,
  ExpandedState,
  getCoreRowModel,
  PaginationState,
  SortingState,
  useReactTable,
} from '@tanstack/react-table';
import { AlertCircle, CalendarDays, ChevronDown, ChevronRight, Download, Search, X } from 'lucide-react';
import { useSessionState } from '@/hooks/use-session-state';
import { AuditTrail, useGetAuditOptionsQuery, useGetAuditTrailsQuery } from '@/store/api/audit';
import { useGetEmployeesQuery } from '@/store/api/employee';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { Card, CardFooter, CardHeader, CardHeading, CardTable, CardToolbar } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BackButton } from '@/components/common/BackButton';
import { cn } from '@/lib/utils';
import { downloadFile } from '@/lib/download-file';
import {
  activeAuditFilterCount,
  auditContextRows,
  auditCsvUrl,
  auditDiffRows,
  AuditLogFilters,
  auditListParams,
  EMPTY_AUDIT_FILTERS,
  formatAuditTime,
  operationLabel,
  tableLabel,
} from '@/lib/audit-log';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const baseUrl = `${(import.meta as any).env?.VITE_ALPHA_GRANITE_BASE_URL || ''}`;

const DEFAULT_SORT: SortingState = [{ id: 'timestamp', desc: true }];

const userName = (record: AuditTrail) =>
  record.user_name || record.actor?.full_name || record.actor?.username || record.summary?.performed_by || 'System';

/** The before/after table and the other facts of one entry, shown when its row is opened. */
function AuditEntryDetails({ record }: { record: AuditTrail }) {
  const diffRows = auditDiffRows(record.changes, record.table || record.resource_type);
  const contextRows = auditContextRows(record.context, record.context_text);
  const isRequest = record.entry_type === 'request';
  const fabId = record.fab_id ?? record.linked_fab?.id;

  const facts: { label: string; value: React.ReactNode }[] = [];
  if (record.role) facts.push({ label: 'Role at the time', value: record.role });
  if (record.department) {
    facts.push({
      label: record.department_is_current ? 'Department (today)' : 'Department at the time',
      value: record.department,
    });
  }
  if (fabId) {
    facts.push({
      label: 'FAB',
      value: (
        <Link to={`/sales/${fabId}`} className="text-primary hover:underline" onClick={(e) => e.stopPropagation()}>
          FAB {fabId}
        </Link>
      ),
    });
  }
  if (record.linked_job) {
    facts.push({ label: 'Job', value: `${record.linked_job.job_number || ''} ${record.linked_job.name || ''}`.trim() });
  }
  contextRows.forEach((row) => facts.push(row));
  if (isRequest) {
    if (record.request?.path) facts.push({ label: 'Request', value: `${record.request.method ?? ''} ${record.request.path}` });
    if (record.request?.status_code) facts.push({ label: 'Result', value: String(record.request.status_code) });
    if (record.request?.ip_address) facts.push({ label: 'IP address', value: record.request.ip_address });
  }

  return (
    <div className="grid gap-4 bg-muted/40 px-4 py-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">What changed</div>
        {diffRows.length > 0 ? (
          <div className="overflow-x-auto rounded-md border border-border bg-background">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Field</th>
                  <th className="px-3 py-2 font-medium">Before</th>
                  <th className="px-3 py-2 font-medium">After</th>
                </tr>
              </thead>
              <tbody>
                {diffRows.map((row) => (
                  <tr key={row.field} className="border-b border-border last:border-b-0 align-top">
                    <td className="px-3 py-2 font-medium text-foreground">{row.label}</td>
                    <td className="px-3 py-2 text-muted-foreground break-words">{row.before}</td>
                    <td className="px-3 py-2 text-foreground break-words">{row.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {isRequest
              ? 'This is a line from the request log. It records who called what, without before and after values.'
              : 'No before and after values were recorded for this entry.'}
          </p>
        )}
      </div>

      <div className="min-w-0">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Details</div>
        <dl className="space-y-1.5 text-sm">
          <div className="flex gap-2">
            <dt className="w-36 shrink-0 text-muted-foreground">Summary</dt>
            <dd className="min-w-0 break-words text-foreground">{record.message || '—'}</dd>
          </div>
          {facts.map((fact) => (
            <div key={fact.label} className="flex gap-2">
              <dt className="w-36 shrink-0 text-muted-foreground">{fact.label}</dt>
              <dd className="min-w-0 break-words text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export function AuditTrails() {
  const [search, setSearch] = useSessionState('search:audit-trail', '');
  const [filters, setFilters] = useState<Omit<AuditLogFilters, 'search'>>(EMPTY_AUDIT_FILTERS);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 });
  const [sorting, setSorting] = useState<SortingState>(DEFAULT_SORT);
  const [expanded, setExpanded] = useState<ExpandedState>({});
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [draftRange, setDraftRange] = useState<DateRange | undefined>(undefined);
  const [isExporting, setIsExporting] = useState(false);

  // Typing in the search box should not fire a request per keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const allFilters: AuditLogFilters = useMemo(() => ({ ...filters, search: debouncedSearch }), [filters, debouncedSearch]);
  const sort = sorting[0] ?? null;

  const setFilter = <K extends keyof Omit<AuditLogFilters, 'search'>>(key: K, value: AuditLogFilters[K]) =>
    setFilters((current) => ({ ...current, [key]: value }));

  // Any change to what is listed starts again from the first page with rows closed.
  useEffect(() => {
    setPagination((current) => (current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }));
    setExpanded({});
  }, [allFilters, sort?.id, sort?.desc]);

  const queryParams = useMemo(
    () => auditListParams(allFilters, sort, pagination.pageIndex + 1, pagination.pageSize),
    [allFilters, sort, pagination],
  );
  const { data, isLoading, isFetching, error } = useGetAuditTrailsQuery(queryParams, {
    refetchOnMountOrArgChange: true,
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const errorStatus = (error as any)?.status as number | undefined;
  const noAccess = errorStatus === 403;

  const { data: options } = useGetAuditOptionsQuery(undefined, { skip: noAccess });
  const { data: employeesData } = useGetEmployeesQuery({ limit: 500, status_id: null }, { skip: noAccess });

  const employeeOptions = useMemo(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const employees: any[] = (employeesData as any)?.data ?? (Array.isArray(employeesData) ? employeesData : []);
    return employees
      .map((employee) => ({
        value: String(employee.id),
        label:
          employee.full_name ||
          `${employee.first_name || ''} ${employee.last_name || ''}`.trim() ||
          employee.name ||
          `Employee ${employee.id}`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [employeesData]);

  const operationOptions = useMemo(
    () =>
      (options?.operations ?? [])
        .map((value) => ({ value, label: operationLabel(value) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [options],
  );
  const tableOptions = useMemo(
    () =>
      (options?.tables ?? [])
        .map((value) => ({ value, label: tableLabel(value) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [options],
  );

  const records = data?.records ?? [];
  const total = data?.pagination?.total ?? 0;

  const columns = useMemo<ColumnDef<AuditTrail>[]>(
    () => [
      {
        id: 'expander',
        header: () => null,
        cell: ({ row }) =>
          row.getIsExpanded() ? (
            <ChevronDown className="size-4 text-muted-foreground" aria-label="Hide details" />
          ) : (
            <ChevronRight className="size-4 text-muted-foreground" aria-label="Show details" />
          ),
        size: 36,
        enableSorting: false,
        enableHiding: false,
        meta: { expandedContent: (record) => <AuditEntryDetails record={record} /> },
      },
      {
        id: 'timestamp',
        accessorKey: 'timestamp',
        header: ({ column }) => <DataGridColumnHeader title="Date and time" column={column} />,
        cell: ({ row }) => <span className="whitespace-nowrap">{formatAuditTime(row.original.timestamp)}</span>,
        size: 190,
      },
      {
        id: 'user',
        accessorFn: (record) => userName(record),
        header: ({ column }) => <DataGridColumnHeader title="User" column={column} />,
        cell: ({ row }) => userName(row.original),
        size: 160,
      },
      {
        id: 'department',
        accessorKey: 'department',
        header: ({ column }) => <DataGridColumnHeader title="Department" column={column} />,
        cell: ({ row }) =>
          row.original.department ? (
            <span title={row.original.department_is_current ? 'Where this person works today' : undefined}>
              {row.original.department}
              {row.original.department_is_current && <span className="text-muted-foreground"> *</span>}
            </span>
          ) : (
            '—'
          ),
        size: 140,
      },
      {
        id: 'operation',
        accessorKey: 'operation',
        header: ({ column }) => <DataGridColumnHeader title="Action" column={column} />,
        cell: ({ row }) => (
          <Badge
            variant={row.original.entry_type === 'request' ? 'secondary' : 'info'}
            appearance="light"
            className="whitespace-nowrap"
          >
            {operationLabel(row.original.operation, row.original.entry_type)}
          </Badge>
        ),
        size: 190,
      },
      {
        id: 'table',
        accessorKey: 'table',
        header: ({ column }) => <DataGridColumnHeader title="Area" column={column} />,
        cell: ({ row }) => tableLabel(row.original.table || row.original.resource_type),
        size: 140,
      },
      {
        id: 'record_id',
        accessorFn: (record) => record.record_id ?? record.manipulated_data?.record_id ?? null,
        header: ({ column }) => <DataGridColumnHeader title="Record" column={column} />,
        // A sign-in has no record: the id saved with it is 0.
        cell: ({ row }) => row.original.record_id || row.original.manipulated_data?.record_id || '—',
        size: 90,
      },
      {
        id: 'summary',
        accessorKey: 'message',
        header: ({ column }) => <DataGridColumnHeader title="Summary" column={column} />,
        cell: ({ row }) => (
          <span className="line-clamp-2 break-words" title={row.original.message ?? undefined}>
            {row.original.message || '—'}
          </span>
        ),
        size: 380,
      },
    ],
    [],
  );

  const table = useReactTable({
    columns,
    data: records,
    getRowId: (record) => String(record.audit_id),
    pageCount: Math.max(1, Math.ceil(total / pagination.pageSize)),
    state: { pagination, sorting, expanded },
    onPaginationChange: (updater) => {
      setExpanded({});
      setPagination(updater);
    },
    onSortingChange: setSorting,
    onExpandedChange: setExpanded,
    getRowCanExpand: () => true,
    manualPagination: true,
    manualSorting: true,
    enableSortingRemoval: false,
    getCoreRowModel: getCoreRowModel(),
  });

  const toggleRow = (record: AuditTrail) => {
    const id = String(record.audit_id);
    setExpanded((current) => {
      const open = current === true ? {} : { ...current };
      if (open[id]) delete open[id];
      else open[id] = true;
      return open;
    });
  };

  const filterCount = activeAuditFilterCount(allFilters);
  const clearFilters = () => {
    setSearch('');
    setFilters(EMPTY_AUDIT_FILTERS);
    setDraftRange(undefined);
  };

  const handleExport = async () => {
    setIsExporting(true);
    const toastId = toast.loading(`Preparing ${total.toLocaleString()} ${total === 1 ? 'entry' : 'entries'} for download…`);
    try {
      await downloadFile(auditCsvUrl(baseUrl, allFilters, sort), 'audit-log.csv', 'text/csv');
      toast.success('Audit log downloaded.', { id: toastId });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The download failed.', { id: toastId });
    } finally {
      setIsExporting(false);
    }
  };

  const dateLabel = filters.from
    ? filters.to && filters.to.getTime() !== filters.from.getTime()
      ? `${format(filters.from, 'd MMM yyyy')} – ${format(filters.to, 'd MMM yyyy')}`
      : format(filters.from, 'd MMM yyyy')
    : 'Any date';

  return (
    <div className="flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-secondary-foreground">Audit Log</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Who changed what, and when. Click a row to see the values before and after the change.
          </p>
        </div>
        <BackButton />
      </div>

      {noAccess ? (
        <Alert variant="warning" appearance="light">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>You don&apos;t have access to the Audit Log</AlertTitle>
          <AlertDescription>
            Ask an administrator to give your role Read access to Audit Log in Roles &amp; Permissions.
          </AlertDescription>
        </Alert>
      ) : (
        <DataGrid
          table={table}
          recordCount={total}
          isLoading={isLoading || isFetching}
          loadingMode="skeleton"
          onRowClick={toggleRow}
          emptyMessage={
            error
              ? 'The audit log could not be loaded. Please try again.'
              : filterCount > 0
                ? 'No entries match these filters.'
                : 'Nothing has been recorded yet.'
          }
          tableLayout={{ cellBorder: true, rowBorder: true, headerBackground: true, headerSticky: true }}
        >
          <Card>
            <CardHeader className="border-b py-3.5 h-auto flex-wrap gap-3">
              <CardHeading>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                    <Input
                      placeholder="Search the summary…"
                      aria-label="Search the summary"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="ps-9 w-[220px] h-[34px]"
                    />
                    {search && (
                      <Button
                        mode="icon"
                        variant="ghost"
                        aria-label="Clear search"
                        className="absolute end-1.5 top-1/2 -translate-y-1/2 h-6 w-6"
                        onClick={() => setSearch('')}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  <Select value={filters.userId} onValueChange={(value) => setFilter('userId', value)}>
                    <SelectTrigger className="w-[170px] h-[34px]" aria-label="User">
                      <SelectValue placeholder="User" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All users</SelectItem>
                      {employeeOptions.map((employee) => (
                        <SelectItem key={employee.value} value={employee.value}>
                          {employee.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={filters.department} onValueChange={(value) => setFilter('department', value)}>
                    <SelectTrigger className="w-[170px] h-[34px]" aria-label="Department">
                      <SelectValue placeholder="Department" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All departments</SelectItem>
                      {(options?.departments ?? []).map((department) => (
                        <SelectItem key={department} value={department}>
                          {department}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={filters.operation} onValueChange={(value) => setFilter('operation', value)}>
                    <SelectTrigger className="w-[190px] h-[34px]" aria-label="Action">
                      <SelectValue placeholder="Action" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All actions</SelectItem>
                      {operationOptions.map((operation) => (
                        <SelectItem key={operation.value} value={operation.value}>
                          {operation.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={filters.table} onValueChange={(value) => setFilter('table', value)}>
                    <SelectTrigger className="w-[160px] h-[34px]" aria-label="Area">
                      <SelectValue placeholder="Area" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All areas</SelectItem>
                      {tableOptions.map((area) => (
                        <SelectItem key={area.value} value={area.value}>
                          {area.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Input
                    placeholder="Record ID"
                    aria-label="Record ID"
                    inputMode="numeric"
                    value={filters.recordId}
                    onChange={(e) => setFilter('recordId', e.target.value)}
                    className="w-[110px] h-[34px]"
                  />
                  <Input
                    placeholder="FAB ID"
                    aria-label="FAB ID"
                    inputMode="numeric"
                    value={filters.fabId}
                    onChange={(e) => setFilter('fabId', e.target.value)}
                    className="w-[100px] h-[34px]"
                  />

                  <Popover
                    open={isDatePickerOpen}
                    onOpenChange={(open) => {
                      if (open) setDraftRange(filters.from ? { from: filters.from, to: filters.to } : undefined);
                      setIsDatePickerOpen(open);
                    }}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn('h-[34px] justify-start text-left', !filters.from && 'text-muted-foreground')}
                      >
                        <CalendarDays className="mr-2 h-4 w-4" />
                        {dateLabel}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar mode="range" selected={draftRange} onSelect={setDraftRange} numberOfMonths={2} />
                      <div className="flex justify-end gap-2 border-t p-3">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setDraftRange(undefined);
                            setFilters((current) => ({ ...current, from: undefined, to: undefined }));
                            setIsDatePickerOpen(false);
                          }}
                        >
                          Any date
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            setFilters((current) => ({
                              ...current,
                              from: draftRange?.from,
                              to: draftRange?.to ?? draftRange?.from,
                            }));
                            setIsDatePickerOpen(false);
                          }}
                        >
                          Apply
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>

                  <label className="flex h-[34px] cursor-pointer items-center gap-2 text-sm text-secondary-foreground">
                    <Checkbox
                      checked={filters.includeRequests}
                      onCheckedChange={(checked) => setFilter('includeRequests', checked === true)}
                    />
                    Include the request log
                  </label>

                  {filterCount > 0 && (
                    <Button variant="ghost" size="sm" onClick={clearFilters} className="h-[34px]">
                      <X className="h-4 w-4" />
                      Clear filters
                    </Button>
                  )}
                </div>
              </CardHeading>
              <CardToolbar>
                <span className="text-sm text-muted-foreground whitespace-nowrap">
                  {total.toLocaleString()} {total === 1 ? 'entry' : 'entries'}
                </span>
                <Button variant="outline" onClick={handleExport} disabled={isExporting || total === 0} className="h-[34px]">
                  <Download className="h-4 w-4" />
                  {isExporting ? 'Preparing…' : 'Export CSV'}
                </Button>
              </CardToolbar>
            </CardHeader>
            <CardTable>
              <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-290px)] [&>[data-radix-scroll-area-viewport]]:pb-4">
                <DataGridTable />
                <ScrollBar orientation="horizontal" className="h-3 bg-scrollbar-track" />
              </ScrollArea>
            </CardTable>
            <CardFooter>
              <DataGridPagination />
            </CardFooter>
          </Card>
          {records.some((record) => record.department_is_current) && (
            <p className="mt-2 text-xs text-muted-foreground">
              * No department was saved with this entry, so the department the person works in today is shown.
            </p>
          )}
        </DataGrid>
      )}
    </div>
  );
}
