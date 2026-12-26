import { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { useSessionState } from '@/hooks/use-session-state';
import { useSavedPageSize } from '@/hooks/use-saved-page-size';
import { useSavedView } from '@/hooks/use-saved-view';
import { MANAGE_JOBS_VIEW_PREFERENCE } from '@/lib/preferences';
import { ListDrillBanner } from '@/components/reports/ListDrill';
import { useListDrill } from '@/hooks/use-list-drill';
import { useScrollRestoration } from '@/hooks/use-scroll-restoration';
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
import { Container } from '@/components/common/container';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardFooter,
  CardHeader,
  CardHeading,
  CardTable,
  CardToolbar,
} from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Search, X, Plus, Ellipsis } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { jobListRequestParams, useGetJobsQuery, useGetJobSalesPersonsQuery, useDeleteJobMutation, Job, useGetAccountsQuery, ToggleInvoiceRequest } from '@/store/api/job';
import { toast } from 'sonner';
import { Can } from '@/components/permission';
import JobFormSheet from './components/JobFormSheet';
import { JobStatusSelect } from './components/JobStatusSelect';
import { SavedViewControl } from './components/SavedViewControl';
import { JOB_SORT_KEYS, JOB_STATUS, JOB_STATUS_LABELS_PARAM, JOB_STATUS_OPTIONS, jobStatusLabel } from './components/jobStatus';
import { usePermission } from '@/hooks/use-permission';
import { Link } from 'react-router';
import { useToggleNeedToInvoiceMutation, useMarkJobInvoicedMutation, useAddJobNotesMutation } from '@/store/api/job';
import { DataGridExportMenu } from '@/components/ui/data-grid-export';
import { isServerSortable, serverSortParams } from '@/lib/table-export';
import { format } from 'date-fns';

// ─── Helper functions for formatting ──────────────────────────────────────
const formatDateForExport = (value: any): string => {
  if (!value) return '-';
  try {
    const date = new Date(value);
    if (!isNaN(date.getTime())) return format(date, 'MMM dd, yyyy');
  } catch { }
  return String(value);
};

const formatCurrency = (value: any): string => {
  if (value == null || value === 'N/A' || value === '') return 'N/A';
  const num = Number(value);
  if (isNaN(num)) return 'N/A';
  return `$${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatSqFt = (value: unknown): string => {
  if (value == null || value === 'N/A' || value === '') return 'N/A';
  const num = Number(value);
  if (isNaN(num)) return 'N/A';
  return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatBoolean = (value: any): string => {
  if (value === true || value === 'true' || value === 1) return 'Yes';
  return 'No';
};

interface ExtendedJob extends Omit<Job, 'project_value'> {
  sales_person_name?: string;
  status?: string;
  project_value?: string;
  sq_ft?: string;
  account_name?: string;
  account_id?: number;
  need_to_invoice?: boolean;
  invoiced_at?: string;
  notes?: string | Array<{ note: string }>;
  description?: string | null;
}

interface JobsSectionProps {
  canToggleInvoice?: boolean;
}

// AG's standard view: active jobs.
const STANDARD_VIEW = { status: String(JOB_STATUS.ACTIVE), sales_person: 'all' };
type JobsView = typeof STANDARD_VIEW;

type SearchType = 'job_name' | 'job_number' | 'account_name';

export const JobsSection = ({ canToggleInvoice = true }: JobsSectionProps) => {
  const drill = useListDrill(); // set when opened from a report figure
  // Same gate as Edit (create), plus update.
  const jobPermissions = usePermission('Manage Jobs');
  const canChangeStatus = jobPermissions.can_create || jobPermissions.can_update;
  // Kept per tab so Back from a job returns to the same search, filters and page.
  // Read before the pagination below is first written back to the tab's storage.
  const [paginationKeptForTab] = useState(() => {
    try {
      return sessionStorage.getItem('manage-jobs:pagination') !== null;
    } catch {
      return false;
    }
  });
  const [pagination, setPagination] = useSessionState<PaginationState>('manage-jobs:pagination', {
    pageIndex: 0,
    pageSize: 25,
  });
  // The page size the user picks is saved to their account, like the other tables.
  const changePagination = useSavedPageSize('manage-jobs', pagination, setPagination, paginationKeptForTab);
  const [sorting, setSorting] = useSessionState<SortingState>('manage-jobs:sorting', []);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [searchQuery, setSearchQuery] = useSessionState('manage-jobs:search', '');
  const [searchType, setSearchType] = useSessionState<SearchType>('manage-jobs:search-type', 'job_name');
  const [selectedStatus, setSelectedStatus] = useSessionState<string>('manage-jobs:status', drill ? 'all' : STANDARD_VIEW.status);
  const [selectedSalesPerson, setSelectedSalesPerson] = useSessionState<string>('manage-jobs:sales-person', STANDARD_VIEW.sales_person);
  // P2-07: people who are the sales person on at least one job.
  const { data: salesPersonsData, isLoading: isSalesPersonsLoading } = useGetJobSalesPersonsQuery();
  const salesPersons = useMemo(() => salesPersonsData ?? [], [salesPersonsData]);

  // The filters are in the address (Back, refresh, a shared link) and can be saved as the user's own default.
  const view = useMemo<JobsView>(
    () => ({ status: selectedStatus, sales_person: selectedSalesPerson }),
    [selectedStatus, selectedSalesPerson],
  );
  const applyView = useCallback((next: JobsView) => {
    setSelectedStatus(next.status);
    setSelectedSalesPerson(next.sales_person);
  }, [setSelectedStatus, setSelectedSalesPerson]);
  const resolveView = useCallback((next: JobsView): JobsView | null => {
    if (next.sales_person !== 'all' && isSalesPersonsLoading) return null;
    const statuses = ['all', ...JOB_STATUS_OPTIONS.map((option) => String(option.value))];
    return {
      status: statuses.includes(next.status) ? next.status : STANDARD_VIEW.status,
      // Someone who has left the list of sales people no longer filters it.
      sales_person: salesPersons.some((person) => String(person.id) === next.sales_person) ? next.sales_person : 'all',
    };
  }, [isSalesPersonsLoading, salesPersons]);
  const savedView = useSavedView({
    preferenceKey: MANAGE_JOBS_VIEW_PREFERENCE,
    pageName: 'Manage Jobs',
    standard: STANDARD_VIEW,
    standardLabel: 'active jobs',
    mainFilter: 'status',
    view,
    apply: applyView,
    resolve: resolveView,
    enabled: !drill,
  });

  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [sheetMode, setSheetMode] = useState<'create' | 'edit' | 'view'>('create');
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // Dialog states
  const [isNoteDialogOpen, setIsNoteDialogOpen] = useState(false);
  const [currentJobForNote, setCurrentJobForNote] = useState<ExtendedJob | null>(null);
  const [noteText, setNoteText] = useState('');
  const [markAsNeedInvoice, setMarkAsNeedInvoice] = useState(false);
  const [noteDialogMode, setNoteDialogMode] = useState<'invoice' | 'note'>('invoice');

  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'unmark' | 'invoice' | null>(null);
  const [jobForAction, setJobForAction] = useState<ExtendedJob | null>(null);

  // API hooks — build query params dynamically
  const queryParams = useMemo(() => {
    const params: any = {
      skip: pagination.pageIndex * pagination.pageSize,
      limit: pagination.pageSize,
      include_notes: true,
      // The server sorts every matching job by the chosen column; newest first otherwise.
      ...serverSortParams(sorting, JOB_SORT_KEYS),
    };

    if (drill) params.drill = drill.key;

    if (searchQuery) {
      if (searchType === 'account_name') {
        // Backend expects account_name directly
        params.account_name = searchQuery;
      } else if (searchType === 'job_name') {
        params.search = searchQuery;
        params.type = 'job_name';
      } else if (searchType === 'job_number') {
        params.search = searchQuery;
        params.type = 'job_number';
      }
    }

    if (selectedStatus !== 'all') {
      params.status_id = parseInt(selectedStatus);
    }

    if (selectedSalesPerson !== 'all') {
      params.sales_person_id = Number(selectedSalesPerson);
    }

    return params;
  }, [drill, searchQuery, searchType, selectedStatus, selectedSalesPerson, pagination.pageIndex, pagination.pageSize, sorting]);

  const { data: jobsData, isLoading, refetch } = useGetJobsQuery(queryParams, { skip: !savedView.isReady });
  // "Export CSV > All pages": the same search, filters and sort as the list on screen.
  const exportAll = useMemo(
    () => ({
      path: '/jobs',
      params: jobListRequestParams(queryParams),
      extra: { status_labels: JOB_STATUS_LABELS_PARAM },
    }),
    [queryParams],
  );
  // P1-09: total Project Value of every job matching the filters, across all pages.
  const projectValueTotal = (jobsData as unknown as { totals?: { project_value?: number } } | undefined)
    ?.totals?.project_value;
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  useScrollRestoration('manage-jobs', scrollAreaRef, !isLoading && !!jobsData);
  const { data: accountsData } = useGetAccountsQuery();

  const [deleteJob] = useDeleteJobMutation();
  const [toggleNeedToInvoice] = useToggleNeedToInvoiceMutation();
  const [markJobInvoiced] = useMarkJobInvoicedMutation();
  const [addJobNotes] = useAddJobNotesMutation();

  const accountNameMap = useMemo(() => {
    if (!accountsData) return new Map<number, string>();
    return new Map(accountsData.map(account => [account.id, account.name]));
  }, [accountsData]);

  const jobs = useMemo(() => {
    if (!jobsData) return [];
    return jobsData.data.map((job: any) => ({
      ...job,
      project_value: job.project_value ?? 'N/A',
      sq_ft: job.sq_ft || 'N/A',
      updated_at: job.updated_at || 'N/A',
      status: jobStatusLabel(job.status_id),
      need_to_invoice: job.need_to_invoice,
      invoiced_at: job.invoiced_at || '',
      account_name: job.account_id ? accountNameMap.get(job.account_id) || 'N/A' : 'N/A',
      notes: job.notes || [],
    } as ExtendedJob));
  }, [jobsData, accountNameMap]);

  const handleView = (job: ExtendedJob) => {
    setSelectedJob(job as Job);
    setSheetMode('view');
    setIsSheetOpen(true);
  };

  const handleEdit = (job: ExtendedJob) => {
    setSelectedJob(job as Job);
    setSheetMode('edit');
    setIsSheetOpen(true);
  };

  const handleCreateNew = () => {
    setSelectedJob(null);
    setSheetMode('create');
    setIsSheetOpen(true);
  };

  // --- Invoice action handlers ---
  const handleOpenNoteDialog = (job: ExtendedJob, mode: 'invoice' | 'note' = 'invoice') => {
    setCurrentJobForNote(job);
    setNoteText('');
    setMarkAsNeedInvoice(false);
    setNoteDialogMode(mode);
    setIsNoteDialogOpen(true);
  };

  const handleSaveNoteAndInvoiceFlag = async () => {
    if (!currentJobForNote) return;
    try {
      if (noteText.trim()) {
        await addJobNotes({ job_id: currentJobForNote.id, note: noteText.trim() }).unwrap();
      }
      if (markAsNeedInvoice) {
        await toggleNeedToInvoice({ job_id: currentJobForNote.id }).unwrap();
      }
      toast.success('Updated successfully');
      refetch();
      setIsNoteDialogOpen(false);
      setCurrentJobForNote(null);
      setNoteText('');
    } catch (error) {
      toast.error('Failed to update');
    }
  };

  const handleOpenConfirm = (job: ExtendedJob, action: 'unmark' | 'invoice') => {
    setJobForAction(job);
    setConfirmAction(action);
    setIsConfirmDialogOpen(true);
  };

  const handleConfirmAction = async () => {
    if (!jobForAction) return;
    try {
      if (confirmAction === 'unmark') {
        await toggleNeedToInvoice({ job_id: jobForAction.id }).unwrap();
        toast.success('Removed from Need to Invoice list');
      } else if (confirmAction === 'invoice') {
        await markJobInvoiced({ job_id: jobForAction.id }).unwrap();
        toast.success('Job marked as invoiced');
      }
      refetch();
      setIsConfirmDialogOpen(false);
      setJobForAction(null);
      setConfirmAction(null);
    } catch (error) {
      toast.error('Failed to perform action');
    }
  };

  // A new search or filter starts at page 1, but coming back (or refreshing) keeps the page.
  const filtersKey = JSON.stringify([searchQuery, searchType, selectedStatus, selectedSalesPerson]);
  const lastFiltersKey = useRef(filtersKey);
  useEffect(() => {
    if (lastFiltersKey.current === filtersKey) return;
    lastFiltersKey.current = filtersKey;
    setPagination(prev => ({ ...prev, pageIndex: 0 }));
  }, [filtersKey, setPagination]);

  // ─── Columns with meta.format ──────────────────────────────────────────────
  const columns = useMemo<ColumnDef<ExtendedJob>[]>(
    () => {
      const baseColumns: ColumnDef<ExtendedJob>[] = [
        {
          id: 'actions',
          header: '',
          cell: ({ row }) => {
            const job = row.original;
            return (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-8 w-8 p-0">
                    <span className="sr-only">Open menu</span>
                    <Ellipsis className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => handleView(job)}>View</DropdownMenuItem>
                  <Can on="Manage Jobs" action="create">
                    <DropdownMenuItem onClick={() => handleEdit(job)}>Edit</DropdownMenuItem>
                  </Can>

                  {canToggleInvoice && (
                    <>
                      <DropdownMenuSeparator />
                      {!job.need_to_invoice && !job.invoiced_at && (
                        <DropdownMenuItem onClick={() => handleOpenNoteDialog(job)}>
                          Mark as Need to Invoice
                        </DropdownMenuItem>
                      )}
                      {job.need_to_invoice && (
                        <DropdownMenuItem onClick={() => handleOpenConfirm(job, 'unmark')}>
                          Unmark Need to Invoice
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onClick={() => handleOpenNoteDialog(job, 'note')}>
                        Add Accounting Note
                      </DropdownMenuItem>
                    </>
                  )}

                  <DropdownMenuSeparator />
                </DropdownMenuContent>
              </DropdownMenu>
            );
          },
          enableSorting: false,
          size: 60,
          meta: { format: () => '' },
        },
        {
          id: 'account_name',
          accessorFn: (row) => row.account_name,
          header: ({ column }) => <DataGridColumnHeader title="ACCOUNT NAME" column={column} />,
          cell: ({ row }) => <span className="text-sm text-text">{row.original.account_name || 'N/A'}</span>,
          enableSorting: true,
          size: 150,
          meta: { format: (value: string) => value || 'N/A' },
        },
        {
          id: 'name',
          accessorFn: (row) => row.name,
          header: ({ column }) => <DataGridColumnHeader title="JOB NAME" column={column} />,
          cell: ({ row }) => <span className="text-sm text-text">{row.original.name}</span>,
          enableSorting: true,
          size: 200,
          meta: { format: (value: string) => value || '' },
        },
        {
          id: 'job_number',
          accessorFn: (row) => row.job_number,
          header: ({ column }) => <DataGridColumnHeader title="JOB NUMBER" column={column} />,
          cell: ({ row }) => (
            <Link
              to={`/job/details/${row.original.id}`}
              rel="noopener noreferrer"
              className="text-sm text-primary hover:underline"
            >
              {row.original.job_number}
            </Link>
          ),
          enableSorting: true,
          size: 150,
          meta: { format: (value: string) => value || '' },
        },
        {
          id: 'project_value',
          accessorFn: (row) => row.project_value,
          header: ({ column }) => <DataGridColumnHeader title="PROJECT VALUE" column={column} />,
          cell: ({ row }) => (
            <span className="text-sm text-text">
              {formatCurrency(row.original.project_value)}
            </span>
          ),
          enableSorting: true,
          size: 150,
          meta: { format: (value: any) => formatCurrency(value) },
        },
        {
          id: 'sq_ft',
          accessorFn: (row) => row.sq_ft,
          header: ({ column }) => <DataGridColumnHeader title="SQUARE FOOT" column={column} />,
          cell: ({ row }) => <span className="text-sm text-text">{formatSqFt(row.original.sq_ft)}</span>,
          enableSorting: true,
          size: 130,
          meta: { format: (value: any) => formatSqFt(value) },
        },
        {
          id: 'created_at',
          accessorFn: (row) => row.created_at,
          header: ({ column }) => <DataGridColumnHeader title="CREATED AT" column={column} />,
          cell: ({ row }) => (
            <span className="text-sm text-text">
              {new Date(row.original.created_at).toLocaleDateString()}
            </span>
          ),
          enableSorting: true,
          size: 150,
          meta: { format: (value: any) => formatDateForExport(value) },
        },
        {
          id: 'sales_person_name',
          accessorFn: (row) => row.sales_person_name,
          header: ({ column }) => <DataGridColumnHeader title="SALES PERSON" column={column} />,
          cell: ({ row }) => <span className="text-sm text-text">{row.original.sales_person_name || 'N/A'}</span>,
          enableSorting: true,
          size: 150,
          meta: { format: (value: string) => value || 'N/A' },
        },
        {
          id: 'status',
          accessorFn: (row) => row.status,
          header: ({ column }) => <DataGridColumnHeader title="STATUS" column={column} />,
          cell: ({ row }) => (
            <JobStatusSelect jobId={row.original.id} statusId={row.original.status_id} canChange={canChangeStatus} />
          ),
          enableSorting: true,
          size: 150,
          meta: { format: (value: string) => value || 'N/A' },
        },
        {
          id: 'need_to_invoice',
          accessorFn: (row) => row.need_to_invoice,
          header: ({ column }) => <DataGridColumnHeader title="NEED TO INVOICE" column={column} />,
          cell: ({ row }) =>
            row.original.need_to_invoice ? (
              <Badge variant="outline" className="bg-yellow-100 text-yellow-800">
                Yes
              </Badge>
            ) : (
              <span className="text-muted-foreground">No</span>
            ),
          size: 130,
          enableSorting: true,
          meta: { format: (value: any) => formatBoolean(value) },
        },
        {
          id: 'invoiced_at',
          accessorFn: (row) => row.invoiced_at,
          header: ({ column }) => <DataGridColumnHeader title="INVOICED" column={column} />,
          cell: ({ row }) =>
            row.original.invoiced_at ? (
              <Badge variant="outline" className="bg-green-100 text-green-800">
                Invoiced
              </Badge>
            ) : (
              <span className="text-muted-foreground">-</span>
            ),
          size: 130,
          enableSorting: true,
          meta: { format: (value: any) => (value ? 'Invoiced' : '-') },
        },
        {
          // business_jobs.description, labelled "Job Note" for the office
          id: 'description',
          accessorFn: (row) => row.description || '',
          header: ({ column }) => <DataGridColumnHeader title="JOB NOTE" column={column} />,
          cell: ({ row }) => (
            <span className="text-xs line-clamp-2" title={row.original.description || undefined}>
              {row.original.description || '-'}
            </span>
          ),
          enableSorting: true,
          size: 220,
          meta: { format: (value: string) => value || '' },
        },
        {
          id: 'notes',
          accessorKey: 'notes',
          accessorFn: (row) => {
            if (typeof row.notes === 'string') return row.notes;
            if (Array.isArray(row.notes) && row.notes.length > 0) {
              const firstNote = row.notes[0];
              return typeof firstNote === 'string' ? firstNote : firstNote?.note || '';
            }
            return '';
          },
          header: ({ column }) => <DataGridColumnHeader title="ACCOUNTING NOTE" column={column} />,
          cell: ({ row }) => {
            const notes = row.original.notes;
            if (typeof notes === 'string') return <span className="text-xs">{notes}</span>;
            if (Array.isArray(notes) && notes.length > 0) {
              const firstNote = notes[0];
              const noteText = typeof firstNote === 'string' ? firstNote : firstNote?.note;
              return <span className="text-xs">{noteText || '-'}</span>;
            }
            return <span className="text-xs">-</span>;
          },
          size: 150,
          enableSorting: true,
          meta: {
            format: (value: any) => {
              if (typeof value === 'string') return value;
              if (Array.isArray(value) && value.length > 0) {
                const first = value[0];
                return typeof first === 'string' ? first : first?.note || '';
              }
              return '-';
            },
          },
        },
      ];
      // Sorting covers every matching job (done by the server), so a column it cannot sort has no sort control.
      return baseColumns.map((column) =>
        column.enableSorting !== false && !isServerSortable(column.id, JOB_SORT_KEYS)
          ? { ...column, enableSorting: false }
          : column,
      );
    },
    [canToggleInvoice, canChangeStatus, handleView, handleEdit, handleOpenNoteDialog, handleOpenConfirm]
  );

  const table = useReactTable({
    columns,
    data: jobs,
    pageCount: jobsData ? Math.ceil(jobsData.total / pagination.pageSize) : -1,
    getRowId: (row: ExtendedJob) => String(row.id),
    state: { pagination, sorting, rowSelection },
    columnResizeMode: 'onChange',
    onPaginationChange: changePagination,
    onSortingChange: (updater) => {
      setSorting(updater);
      // A new order over the whole list starts again from its first page.
      setPagination((previous) => ({ ...previous, pageIndex: 0 }));
    },
    enableRowSelection: true,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    manualPagination: true,
    manualSorting: true,
  });

  return (
    <>
      <JobFormSheet
        trigger={<></>}
        job={selectedJob || undefined}
        mode={sheetMode}
        open={isSheetOpen}
        onOpenChange={setIsSheetOpen}
        onSubmitSuccess={refetch}
      />

      {/* Note Dialog */}
      <Dialog open={isNoteDialogOpen} onOpenChange={setIsNoteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{noteDialogMode === 'note' ? 'Add Accounting Note' : 'Mark as Need to Invoice'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="note">Accounting Note</Label>
              <Textarea
                id="note"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add any relevant accounting notes..."
                rows={3}
              />
            </div>
            {noteDialogMode === 'invoice' && (
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="mark-invoice"
                  checked={markAsNeedInvoice}
                  onCheckedChange={(checked) => setMarkAsNeedInvoice(!!checked)}
                />
                <Label htmlFor="mark-invoice">Mark this job as needing invoice</Label>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNoteDialogOpen(false)} >
              Cancel
            </Button>
            <Button
              onClick={handleSaveNoteAndInvoiceFlag}
              disabled={noteDialogMode === 'note' ? !noteText.trim() : !markAsNeedInvoice}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog */}
      <Dialog open={isConfirmDialogOpen} onOpenChange={setIsConfirmDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmAction === 'unmark' ? 'Remove from Need to Invoice' : 'Mark as Invoiced'}
            </DialogTitle>
          </DialogHeader>
          <p className="py-4">
            {confirmAction === 'unmark'
              ? 'Are you sure you want to remove this job from the "Need to Invoice" list?'
              : 'Are you sure you want to mark this job as invoiced? This action cannot be undone.'}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsConfirmDialogOpen(false)}>
              No
            </Button>
            <Button onClick={handleConfirmAction}>Yes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DataGrid
        table={table}
        recordCount={jobsData?.total || 0}
        isLoading={isLoading || !savedView.isReady}
        tableLayout={{
          columnsPinnable: true,
          columnsMovable: true,
          columnsVisibility: true,
          cellBorder: true,
          headerSticky: true,
        }}
      >
        <Container>
          <ListDrillBanner list="jobs" />
          <Card>
            <CardHeader className="py-3.5 border-b">
              <CardHeading>
                <div className="flex items-center gap-2.5">

                  {/* ── Search with type selector ──────────────────────── */}
                  <div className="relative flex items-center">
                    <Select
                      value={searchType}
                      onValueChange={(v) => setSearchType(v as SearchType)}
                    >
                      <SelectTrigger className="w-[150px] h-[34px] rounded-e-none border-r-0">
                        <SelectValue placeholder="Search by" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="job_name">Job Name</SelectItem>
                        <SelectItem value="job_number">Job Number</SelectItem>
                        <SelectItem value="account_name">Account Name</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="relative">
                      <Search className="size-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
                      <Input
                        placeholder={`Search by ${searchType.replace(/_/g, ' ')}...`}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="ps-9 w-[230px] h-[34px] rounded-s-none"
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
                  </div>

                  <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                    <SelectTrigger className="w-[120px] h-[34px]">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent className="w-32">
                      <SelectItem value="all">All Status</SelectItem>
                      {JOB_STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={String(option.value)}>{option.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={selectedSalesPerson} onValueChange={setSelectedSalesPerson}>
                    <SelectTrigger className="w-[170px] h-[34px]" aria-label="Filter by sales person">
                      <SelectValue placeholder="Sales Person" />
                    </SelectTrigger>
                    <SelectContent className="max-h-[300px] overflow-y-auto">
                      <SelectItem value="all">All Sales People</SelectItem>
                      {salesPersons.map((sp) => (
                        <SelectItem key={sp.id} value={String(sp.id)}>{sp.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {!drill && <SavedViewControl view={savedView} />}
                </div>
              </CardHeading>
              <CardToolbar>
                {projectValueTotal !== undefined && (
                  <div
                    className="flex items-baseline gap-2 me-2 text-sm"
                    title="Total Project Value of every job matching the current search and filters (all pages)"
                  >
                    <span className="text-muted-foreground">Total Project Value</span>
                    <span className="font-semibold text-foreground tabular-nums">{formatCurrency(projectValueTotal)}</span>
                  </div>
                )}
                <Can action="create" on="Manage Jobs">
                  <Button onClick={handleCreateNew}>
                    <Plus className="mr-2 h-4 w-4" />
                    New Job
                  </Button>
                </Can>
                <Can action="read" on="Manage Jobs">
                  <DataGridExportMenu
                    table={table}
                    filename="jobs"
                    allPages={exportAll}
                    totalRows={(jobsData as unknown as { total?: number } | undefined)?.total}
                  />
                </Can>
              </CardToolbar>
            </CardHeader>
            <CardTable>
              <ScrollArea ref={scrollAreaRef} className="[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-200px)] [&>[data-radix-scroll-area-viewport]]:pb-4">
                <DataGridTable />
                <ScrollBar orientation="horizontal" className="h-3 bg-scrollbar-track" />
              </ScrollArea>
            </CardTable>
            <CardFooter>
              <DataGridPagination />
            </CardFooter>
          </Card>
        </Container>
      </DataGrid>
    </>
  );
};