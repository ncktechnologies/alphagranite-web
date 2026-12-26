import { useMemo, useState } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { format, subDays } from 'date-fns';
import { ChevronDown, ChevronRight, Printer } from 'lucide-react';
import { DateRange } from 'react-day-picker';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { BackButton } from '@/components/common/BackButton';
import { Container } from '@/components/common/container';
import { ReportChart } from '@/components/reports/ReportChart';
import { OpenListBar } from '@/components/reports/ReportDrill';
import { ReportStatWidget } from '@/components/reports/ReportStatWidget';
import { Button } from '@/components/ui/button';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { downloadReportCsv } from '@/lib/download-csv';
import {
  FabTimeFilterValues,
  NO_FAB_TIME_FILTERS,
  SIDE_LABELS,
  StageInfo,
  TimeInStageRow,
  avgDaysByStageChart,
  cleanParams,
  countLabel,
  formatDays,
  formatMinutes,
  formatWeekdayDuration,
  joinParts,
  stageCodeLabel,
} from '@/lib/time-in-stage';
import { TIME_IN_STAGE_PATH, TimeInStageParams, useGetTimeInStageReportQuery } from '@/store/api/reportTimeline';
import { FabStageTimeline } from './component/FabStageTimeline';
import { FabTimeFilters } from './component/FabTimeFilters';
import { ReportTableShell } from './component/ReportTableShell';

type DateBasis = NonNullable<TimeInStageParams['date_basis']>;

const DATE_BASIS: { value: DateBasis; label: string }[] = [
  { value: 'created', label: 'FAB created in these dates' },
  { value: 'shop_completion', label: 'Shop completion in these dates' },
];

const day = (value: Date | undefined) => (value ? format(value, 'yyyy-MM-dd') : undefined);
const NO_STAGES: StageInfo[] = [];
const NO_ROWS: TimeInStageRow[] = [];

export function TimeInStage() {
  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: subDays(new Date(), 90), to: new Date() });
  const [dateBasis, setDateBasis] = useState<DateBasis>('created');
  const [filters, setFilters] = useState<FabTimeFilterValues>(NO_FAB_TIME_FILTERS);
  const [onlyOverTarget, setOnlyOverTarget] = useState(false);
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);

  const params: TimeInStageParams = {
    start_date: day(dateRange?.from),
    end_date: day(dateRange?.to ?? dateRange?.from),
    date_basis: dateBasis,
    account_id: filters.account !== 'all' ? Number(filters.account) : undefined,
    fab_type: filters.fabType !== 'all' ? filters.fabType : undefined,
    stage: filters.stage !== 'all' ? filters.stage : undefined,
    side: filters.side !== 'all' ? filters.side : undefined,
  };
  const { data: report, isLoading, isFetching, isError } = useGetTimeInStageReportQuery(params);
  const stages = report?.stages ?? NO_STAGES;
  const allRows = report?.rows ?? NO_ROWS;
  const rows = useMemo(
    () => (onlyOverTarget ? allRows.filter((row) => row.over_sla_stages > 0) : allRows),
    [allRows, onlyOverTarget],
  );
  const summary = report?.summary;
  const chart = useMemo(() => avgDaysByStageChart(report?.series.avg_days_by_stage), [report]);
  const loading = isLoading || (isFetching && !report);

  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadReportCsv(TIME_IN_STAGE_PATH, cleanParams({ ...params }), 'time-in-stage');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The export failed');
    } finally {
      setExporting(false);
    }
  };

  // Printed in place of the filter controls, so a printout says what it covers.
  const printedFilters = joinParts(
    dateRange?.from ? `${format(dateRange.from, 'MM/dd/yyyy')} to ${format(dateRange.to ?? dateRange.from, 'MM/dd/yyyy')}` : 'All dates',
    DATE_BASIS.find((basis) => basis.value === dateBasis)?.label,
    filters.account !== 'all' ? (allRows[0]?.account_name ?? 'One account') : null,
    filters.fabType !== 'all' ? filters.fabType : null,
    filters.side !== 'all' ? SIDE_LABELS[filters.side] : null,
    filters.stage !== 'all' ? `FABs with time in ${stages.find((stage) => stage.key === filters.stage)?.label ?? filters.stage}` : null,
    onlyOverTarget ? 'Only FABs over target' : null,
    search.trim() ? `Search: ${search.trim()}` : null,
  );

  const columns = useMemo<ColumnDef<TimeInStageRow>[]>(
    () => [
      {
        id: 'expand',
        header: () => <span className="sr-only">Stage breakdown</span>,
        cell: ({ row }) => (
          <Button
            mode="icon"
            variant="ghost"
            className="h-6 w-6 report-print-hide"
            aria-label={row.getIsExpanded() ? 'Hide the stage breakdown' : 'Show the stage breakdown'}
            aria-expanded={row.getIsExpanded()}
            onClick={() => row.toggleExpanded()}
          >
            {row.getIsExpanded() ? <ChevronDown /> : <ChevronRight />}
          </Button>
        ),
        meta: {
          expandedContent: (row: TimeInStageRow) => <FabStageTimeline fabId={row.fab_id} row={row} stages={stages} />,
        },
        enableSorting: false,
        enableHiding: false,
        size: 48,
      },
      {
        id: 'fab_id',
        accessorKey: 'fab_id',
        header: ({ column }) => <DataGridColumnHeader title="FAB ID" column={column} />,
        cell: ({ row }) => (
          <Link to={`/sales/${row.original.fab_id}`} className="text-primary hover:underline">
            {row.original.fab_id}
          </Link>
        ),
        size: 90,
      },
      {
        id: 'fab_type',
        accessorKey: 'fab_type',
        header: ({ column }) => <DataGridColumnHeader title="FAB TYPE" column={column} />,
        cell: ({ row }) => row.original.fab_type || '-',
        size: 110,
      },
      {
        id: 'job_info',
        accessorFn: (row) => joinParts(row.job_number, row.account_name, row.job_name, row.input_area),
        header: ({ column }) => <DataGridColumnHeader title="JOB # & FAB INFO" column={column} />,
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium">
              {row.original.job_id ? (
                <Link to={`/job/details/${row.original.job_id}`} className="text-primary hover:underline">
                  {row.original.job_number || '-'}
                </Link>
              ) : (
                row.original.job_number || '-'
              )}
            </div>
            <div className="text-secondary-foreground">{joinParts(row.original.account_name, row.original.job_name)}</div>
            {row.original.input_area && <div className="text-muted-foreground">{row.original.input_area}</div>}
          </div>
        ),
        size: 280,
      },
      {
        id: 'current_stage',
        accessorFn: (row) => row.open_stage_label || stageCodeLabel(row.current_stage),
        header: ({ column }) => <DataGridColumnHeader title="NOW IN" column={column} />,
        cell: ({ row }) => (
          <div className="flex flex-col items-start gap-1 text-xs">
            <span>{row.original.open_stage_label || stageCodeLabel(row.original.current_stage)}</span>
            {row.original.on_hold_now && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                On hold
              </span>
            )}
          </div>
        ),
        size: 150,
      },
      {
        id: 'job_days',
        accessorKey: 'job_days',
        header: ({ column }) => <DataGridColumnHeader title="JOB SIDE" column={column} />,
        cell: ({ row }) => <span className="tabular-nums">{formatDays(row.original.job_days)}</span>,
        size: 110,
      },
      {
        id: 'shop_days',
        accessorKey: 'shop_days',
        header: ({ column }) => <DataGridColumnHeader title="SHOP SIDE" column={column} />,
        cell: ({ row }) => <span className="tabular-nums">{formatDays(row.original.shop_days)}</span>,
        size: 110,
      },
      {
        id: 'total_days',
        accessorKey: 'total_days',
        header: ({ column }) => <DataGridColumnHeader title="TOTAL" column={column} />,
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">
            {formatDays(row.original.total_days)}
            {row.original.in_progress && row.original.total_days != null && (
              <span className="font-normal text-muted-foreground"> so far</span>
            )}
          </span>
        ),
        size: 130,
      },
      {
        id: 'on_hold_days',
        accessorKey: 'on_hold_days',
        header: ({ column }) => <DataGridColumnHeader title="ON HOLD" column={column} />,
        cell: ({ row }) => <span className="tabular-nums">{row.original.on_hold_days ? formatDays(row.original.on_hold_days) : '-'}</span>,
        size: 100,
      },
      {
        id: 'active_work_minutes',
        accessorKey: 'active_work_minutes',
        header: ({ column }) => <DataGridColumnHeader title="HANDS-ON TIME" column={column} />,
        cell: ({ row }) => <span className="tabular-nums">{row.original.active_work_minutes ? formatMinutes(row.original.active_work_minutes) : '-'}</span>,
        size: 130,
      },
      {
        id: 'waiting_minutes',
        accessorKey: 'waiting_minutes',
        header: ({ column }) => <DataGridColumnHeader title="WAITING" column={column} />,
        cell: ({ row }) => <span className="tabular-nums">{formatWeekdayDuration(row.original.waiting_minutes)}</span>,
        size: 100,
      },
      {
        id: 'top_stages',
        accessorFn: (row) => row.top_stages.map((top) => `${top.label} ${formatDays(top.days)}`).join(', '),
        header: ({ column }) => <DataGridColumnHeader title="LONGEST STAGES" column={column} />,
        cell: ({ row }) =>
          row.original.top_stages.length ? (
            <div className="text-xs">
              {row.original.top_stages.map((top) => (
                <div key={top.stage}>
                  {top.label} <span className="tabular-nums text-muted-foreground">{formatDays(top.days)}</span>
                </div>
              ))}
            </div>
          ) : (
            '-'
          ),
        enableSorting: false,
        size: 220,
      },
      {
        id: 'install_days',
        accessorKey: 'install_days',
        header: ({ column }) => <DataGridColumnHeader title="INSTALL" column={column} />,
        cell: ({ row }) => <span className="tabular-nums">{formatDays(row.original.install_days)}</span>,
        size: 100,
      },
      {
        id: 'over_sla_stages',
        accessorKey: 'over_sla_stages',
        header: ({ column }) => <DataGridColumnHeader title="STAGES OVER SLA" column={column} />,
        cell: ({ row }) =>
          row.original.over_sla_stages > 0 ? (
            <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium tabular-nums text-red-800 dark:bg-red-950 dark:text-red-200">
              {row.original.over_sla_stages} over
            </span>
          ) : (
            '-'
          ),
        size: 140,
      },
    ],
    [stages],
  );

  return (
    <Container className="border-t report-print-area">
      <Toolbar>
        <ToolbarHeading
          title="Time in Stage"
          description="How long each FAB spent on the Job side and on the Shop side"
        />
        <span className="report-print-hide"><BackButton /></span>
      </Toolbar>

      <div className="mb-4 flex flex-col gap-1 text-xs text-muted-foreground">
        <p>Days are working days (Monday to Friday). Weekends aren't counted.</p>
        <p>
          Job side is Templating through CNC Programming. Shop side is Cut and Fabrication. Total is Job side plus Shop
          side. SlabSmith and Revisions run at the same time as other stages, and Install comes after the shop, so they
          are shown in each FAB's breakdown but not added to the totals. A stage with no recorded date is left blank,
          never estimated.
        </p>
        <p className="report-print-only">{printedFilters}</p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <ReportStatWidget
          label="Average on the Job side"
          value={formatDays(summary?.avg_job_days)}
          hint={summary ? `Across ${countLabel(summary.fabs_with_job_days, 'FAB')}` : undefined}
          isLoading={loading}
        />
        <ReportStatWidget
          label="Average on the Shop side"
          value={formatDays(summary?.avg_shop_days)}
          hint={summary ? `Across ${countLabel(summary.fabs_with_shop_days, 'FAB')}` : undefined}
          isLoading={loading}
        />
        <ReportStatWidget
          label="FABs over target"
          value={summary?.fabs_over_target ?? '-'}
          hint={onlyOverTarget ? 'Showing only these FABs. Click to show all.' : 'At least one stage over its SLA target. Click to list them.'}
          tone={summary?.fabs_over_target ? 'danger' : 'default'}
          onClick={() => setOnlyOverTarget((value) => !value)}
          isLoading={loading}
        />
        <ReportStatWidget
          label="FABs in this report"
          value={summary?.fab_count ?? '-'}
          hint={summary ? `${summary.in_progress_count} still in progress · ${summary.on_hold_now_count} on hold now` : undefined}
          isLoading={loading}
        />
      </div>

      <div className="mb-4">
        <ReportChart
          title="Average working days by stage"
          description="Each bar adds up to that side's average. Click a stage to list the FABs with time in it."
          type="stacked-bar"
          horizontal
          height={170}
          data={chart}
          valueSuffix=" days"
          isLoading={loading}
          onSelect={({ seriesName }) => {
            const stage = stages.find((item) => item.label === seriesName);
            if (stage) setFilters((value) => ({ ...value, side: 'all', stage: stage.key }));
          }}
        />
      </div>

      <OpenListBar
        drill={onlyOverTarget ? report?.summary_drills?.fabs_over_target : report?.summary_drills?.fab_count}
        text={onlyOverTarget ? 'over target' : 'in this report'}
        search={search}
      />

      {report?.truncated && (
        <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Showing the first {allRows.length} of {report.total} FABs. The figures above cover all {report.total}. Narrow
          the dates to see the rest here, or use Export CSV to get every FAB.
        </p>
      )}

      <ReportTableShell<TimeInStageRow>
        title="Time in Stage"
        data={rows}
        columns={columns}
        isLoading={loading}
        isError={isError}
        isFetching={isFetching}
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        searchPlaceholder="Search FAB, job or account"
        searchValue={search}
        onSearchChange={setSearch}
        expandableRows
        onExportCsv={exportCsv}
        toolbarActions={
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        }
        toolbarFilters={
          <>
            <Select value={dateBasis} onValueChange={(value) => setDateBasis(value as DateBasis)}>
              <SelectTrigger className="w-[240px] h-[34px]" aria-label="Which date the range applies to">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATE_BASIS.map((basis) => (
                  <SelectItem key={basis.value} value={basis.value}>{basis.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FabTimeFilters value={filters} onChange={setFilters} stages={stages} sides={['job', 'shop', 'install']} />
            {onlyOverTarget && (
              <Button variant="outline" className="h-[34px]" onClick={() => setOnlyOverTarget(false)}>
                Only FABs over target ✕
              </Button>
            )}
          </>
        }
      />
    </Container>
  );
}
