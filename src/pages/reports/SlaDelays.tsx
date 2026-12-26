import { useMemo, useState } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { format, subDays } from 'date-fns';
import { ChevronDown, ChevronRight, Printer } from 'lucide-react';
import { DateRange } from 'react-day-picker';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { BackButton } from '@/components/common/BackButton';
import { Container } from '@/components/common/container';
import { ReportChart } from '@/components/reports/ReportChart';
import { OpenListBar } from '@/components/reports/ReportDrill';
import { ReportStatWidget } from '@/components/reports/ReportStatWidget';
import { Button } from '@/components/ui/button';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Toolbar, ToolbarHeading } from '@/layouts/demo1/components/toolbar';
import { downloadReportCsv } from '@/lib/download-csv';
import {
  FabTimeFilterValues,
  SIDE_LABELS,
  SlaLevel,
  StageInfo,
  breachesByStageChart,
  cleanParams,
  countLabel,
  formatDays,
  joinParts,
  onTimeByWeekChart,
  slaDrillDown,
} from '@/lib/time-in-stage';
import { cn } from '@/lib/utils';
import { SLA_DELAYS_PATH, SlaDelayRow, SlaDelaysParams, useGetSlaDelaysReportQuery } from '@/store/api/reportTimeline';
import { FabStageTimeline } from './component/FabStageTimeline';
import { FabTimeFilters } from './component/FabTimeFilters';
import { ReportTableShell } from './component/ReportTableShell';

const LEVELS: { value: SlaLevel; label: string }[] = [
  { value: 'account', label: 'By account' },
  { value: 'job', label: 'By job' },
  { value: 'fab', label: 'By FAB' },
];

const day = (value: Date | undefined) => (value ? format(value, 'yyyy-MM-dd') : undefined);
const when = (value: string | null | undefined) => (value ? format(new Date(value), 'MM/dd/yyyy') : '-');
const positiveInt = (value: string | null) => (value && /^\d+$/.test(value) && Number(value) > 0 ? Number(value) : undefined);
const NO_STAGES: StageInfo[] = [];
const NO_ROWS: SlaDelayRow[] = [];

const count = (value: number | undefined) => <span className="tabular-nums">{value ?? '-'}</span>;
const countOf = (over: number | undefined, checked: number | undefined) => (
  <span className="tabular-nums">
    {over ?? '-'} <span className="text-muted-foreground">of {checked ?? '-'}</span>
  </span>
);
const worstStage = (row: SlaDelayRow) =>
  row.worst_stage_label ? (
    <span>
      {row.worst_stage_label}{' '}
      <span className="tabular-nums text-muted-foreground">+{formatDays(row.worst_stage_delay_days)}</span>
    </span>
  ) : (
    '-'
  );

export function SlaDelays() {
  // The level and the account / job / stage being looked at live in the URL,
  // so the browser's Back button steps back up: FAB -> Job -> Account.
  const [searchParams, setSearchParams] = useSearchParams();
  const level: SlaLevel = LEVELS.find((item) => item.value === searchParams.get('level'))?.value ?? 'account';
  const accountId = positiveInt(searchParams.get('account_id'));
  const jobId = positiveInt(searchParams.get('job_id'));
  const accountName = searchParams.get('account_name') || (accountId ? `Account ${accountId}` : '');
  const jobLabel = searchParams.get('job_label') || (jobId ? `Job ${jobId}` : '');
  const stageKey = searchParams.get('stage') || 'all';

  const go = (changes: Record<string, string | number | null | undefined>, replace = false) =>
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === undefined || value === '' || value === 'all') next.delete(key);
          else next.set(key, String(value));
        }
        return next;
      },
      { replace },
    );

  const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: subDays(new Date(), 90), to: new Date() });
  const [fabType, setFabType] = useState('all');
  const [side, setSide] = useState<FabTimeFilterValues['side']>('all');
  const [excludeHold, setExcludeHold] = useState(false);
  const [includeOnTime, setIncludeOnTime] = useState(false);
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);

  const params: SlaDelaysParams = {
    level,
    start_date: day(dateRange?.from),
    end_date: day(dateRange?.to ?? dateRange?.from),
    account_id: accountId,
    job_id: jobId,
    fab_type: fabType !== 'all' ? fabType : undefined,
    stage: stageKey !== 'all' ? stageKey : undefined,
    side: side !== 'all' ? side : undefined,
    exclude_hold_days: excludeHold || undefined,
    include_on_time: level !== 'fab' && includeOnTime ? true : undefined,
  };
  const { data: report, isLoading, isFetching, isError } = useGetSlaDelaysReportQuery(params);
  const stages = report?.stages ?? NO_STAGES;
  const rows = report?.rows ?? NO_ROWS;
  const summary = report?.summary;
  const loading = isLoading || (isFetching && !report);
  const breachesChart = useMemo(() => breachesByStageChart(report?.series.breaches_by_stage), [report]);
  const onTimeChart = useMemo(() => onTimeByWeekChart(report?.series.on_time_by_week), [report]);

  const filterValues: FabTimeFilterValues = {
    account: accountId ? String(accountId) : 'all',
    fabType,
    stage: stageKey,
    side,
  };
  const onFilters = (next: FabTimeFilterValues) => {
    setFabType(next.fabType);
    setSide(next.side);
    if (next.stage !== stageKey) go({ stage: next.stage }, true);
  };

  const openStage = (stage: string | null | undefined) => {
    if (stage) go({ level: 'fab', stage });
  };

  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadReportCsv(SLA_DELAYS_PATH, cleanParams({ ...params }), `sla-delays-by-${level}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The export failed');
    } finally {
      setExporting(false);
    }
  };

  const columns = useMemo<ColumnDef<SlaDelayRow>[]>(() => {
    const drill = (row: SlaDelayRow, label: string) => {
      const target = slaDrillDown(level, row);
      if (!target) return label || '-';
      return (
        <button
          type="button"
          className="text-left font-medium text-primary hover:underline"
          onClick={() =>
            setSearchParams((previous) => {
              const next = new URLSearchParams(previous);
              next.set('level', target.level);
              if (target.filter.account_id) {
                next.set('account_id', String(target.filter.account_id));
                next.set('account_name', row.account_name || '');
              }
              if (target.filter.job_id) {
                next.set('job_id', String(target.filter.job_id));
                next.set('job_label', row.job_number || row.job_name || '');
              }
              return next;
            })
          }
        >
          {label || '-'}
        </button>
      );
    };
    const figures: ColumnDef<SlaDelayRow>[] = [
      {
        id: 'fabs_breached',
        accessorKey: 'fabs_breached',
        header: ({ column }) => <DataGridColumnHeader title="FABS OVER SLA" column={column} />,
        cell: ({ row }) => countOf(row.original.fabs_breached, row.original.fabs_measured),
        size: 140,
      },
      {
        id: 'breached_stages',
        accessorKey: 'breached_stages',
        header: ({ column }) => <DataGridColumnHeader title="STAGES OVER SLA" column={column} />,
        cell: ({ row }) => countOf(row.original.breached_stages, row.original.stages_checked),
        size: 150,
      },
      {
        id: 'total_delay_days',
        accessorKey: 'total_delay_days',
        header: ({ column }) => <DataGridColumnHeader title="DAYS OVER TARGET" column={column} />,
        cell: ({ row }) => <span className="font-medium tabular-nums">{formatDays(row.original.total_delay_days)}</span>,
        size: 150,
      },
      {
        id: 'worst_stage_label',
        accessorKey: 'worst_stage_label',
        header: ({ column }) => <DataGridColumnHeader title="WORST STAGE" column={column} />,
        cell: ({ row }) => worstStage(row.original),
        size: 220,
      },
    ];

    if (level === 'account') {
      return [
        {
          id: 'account_name',
          accessorKey: 'account_name',
          header: ({ column }) => <DataGridColumnHeader title="ACCOUNT" column={column} />,
          cell: ({ row }) => drill(row.original, row.original.account_name || 'No account'),
          size: 280,
        },
        {
          id: 'jobs_breached',
          accessorKey: 'jobs_breached',
          header: ({ column }) => <DataGridColumnHeader title="JOBS OVER SLA" column={column} />,
          cell: ({ row }) => countOf(row.original.jobs_breached, row.original.jobs_measured),
          size: 140,
        },
        ...figures,
      ];
    }
    if (level === 'job') {
      return [
        {
          id: 'job_number',
          accessorFn: (row) => joinParts(row.job_number, row.job_name),
          header: ({ column }) => <DataGridColumnHeader title="JOB" column={column} />,
          cell: ({ row }) => (
            <div className="text-xs">
              <div>{drill(row.original, row.original.job_number || 'No job number')}</div>
              {row.original.job_name && <div className="text-secondary-foreground">{row.original.job_name}</div>}
            </div>
          ),
          size: 260,
        },
        {
          id: 'account_name',
          accessorKey: 'account_name',
          header: ({ column }) => <DataGridColumnHeader title="ACCOUNT" column={column} />,
          cell: ({ row }) => row.original.account_name || '-',
          size: 220,
        },
        ...figures,
      ];
    }
    return [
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
          expandedContent: (row: SlaDelayRow) =>
            row.fab_id ? <FabStageTimeline fabId={row.fab_id} stages={stages} /> : null,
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
        accessorFn: (row) => joinParts(row.job_number, row.account_name, row.job_name),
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
          </div>
        ),
        size: 260,
      },
      {
        id: 'stage_label',
        accessorKey: 'stage_label',
        header: ({ column }) => <DataGridColumnHeader title="STAGE" column={column} />,
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium">{row.original.stage_label}</div>
            <div className="text-muted-foreground">{row.original.side ? SIDE_LABELS[row.original.side] : ''}</div>
          </div>
        ),
        size: 170,
      },
      {
        id: 'target_days',
        accessorKey: 'target_days',
        header: ({ column }) => <DataGridColumnHeader title="TARGET" column={column} />,
        cell: ({ row }) => <span className="tabular-nums">{formatDays(row.original.target_days)}</span>,
        size: 100,
      },
      {
        id: 'actual_days',
        accessorKey: 'actual_days',
        header: ({ column }) => <DataGridColumnHeader title="ACTUAL" column={column} />,
        cell: ({ row }) => (
          <span className="tabular-nums">
            {formatDays(row.original.actual_days)}
            {row.original.is_open && <span className="text-muted-foreground"> so far</span>}
          </span>
        ),
        size: 120,
      },
      {
        id: 'delay_days',
        accessorKey: 'delay_days',
        header: ({ column }) => <DataGridColumnHeader title="DAYS OVER TARGET" column={column} />,
        cell: ({ row }) => (
          <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium tabular-nums text-red-800 dark:bg-red-950 dark:text-red-200">
            +{formatDays(row.original.delay_days)}
          </span>
        ),
        size: 150,
      },
      {
        id: 'on_hold_days',
        accessorKey: 'on_hold_days',
        header: ({ column }) => <DataGridColumnHeader title="ON HOLD" column={column} />,
        cell: ({ row }) => count(row.original.on_hold_days ? row.original.on_hold_days : undefined),
        size: 100,
      },
      {
        id: 'entered_at',
        accessorKey: 'entered_at',
        header: ({ column }) => <DataGridColumnHeader title="STARTED" column={column} />,
        cell: ({ row }) => when(row.original.entered_at),
        size: 110,
      },
      {
        id: 'exited_at',
        accessorKey: 'exited_at',
        header: ({ column }) => <DataGridColumnHeader title="FINISHED" column={column} />,
        cell: ({ row }) => (row.original.is_open ? 'In progress' : when(row.original.exited_at)),
        size: 110,
      },
    ];
  }, [level, stages, setSearchParams]);

  // Printed in place of the filter controls, so a printout says what it covers.
  const printedFilters = joinParts(
    LEVELS.find((item) => item.value === level)?.label,
    dateRange?.from ? `FABs created ${format(dateRange.from, 'MM/dd/yyyy')} to ${format(dateRange.to ?? dateRange.from, 'MM/dd/yyyy')}` : 'All dates',
    accountId ? accountName : null,
    jobId ? `Job ${jobLabel}` : null,
    fabType !== 'all' ? fabType : null,
    side !== 'all' ? SIDE_LABELS[side] : null,
    stageKey !== 'all' ? (stages.find((stage) => stage.key === stageKey)?.label ?? stageKey) : null,
    excludeHold ? 'Days on hold not counted' : null,
    search.trim() ? `Search: ${search.trim()}` : null,
  );

  const levelName = level === 'account' ? 'accounts' : level === 'job' ? 'jobs' : 'stages over SLA';

  return (
    <Container className="border-t report-print-area">
      <Toolbar>
        <ToolbarHeading title="SLA Delays" description="Where FABs went over their SLA targets, by account, job and FAB" />
        <span className="report-print-hide"><BackButton /></span>
      </Toolbar>

      <div className="mb-4 flex flex-col gap-1 text-xs text-muted-foreground">
        <p>Days are working days (Monday to Friday). Weekends aren't counted.</p>
        <p>
          A stage is over SLA when it took more working days than its target plus the at-risk allowance in SLA
          Settings. Days over target is the actual days minus the target. Account and job figures are the sum of their
          FABs.
        </p>
        {report && report.stages_without_target.length > 0 && (
          <p>
            Not checked, because no SLA target is set for them: {report.stages_without_target.join(', ')}. Add a
            target in SLA Settings to include a stage.
          </p>
        )}
        <p className="report-print-only">{printedFilters}</p>
      </div>

      {/* Where you are: All accounts > Account > Job */}
      <nav aria-label="Report level" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <div className="report-print-hide inline-flex overflow-hidden rounded-md border border-input">
          {LEVELS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={level === item.value}
              className={cn(
                'px-3 py-1.5 text-sm transition-colors',
                level === item.value ? 'bg-primary font-semibold text-primary-foreground' : 'bg-background text-secondary-foreground hover:bg-accent',
              )}
              onClick={() => go({ level: item.value })}
            >
              {item.label}
            </button>
          ))}
        </div>
        {(accountId || jobId || stageKey !== 'all') && (
          <div className="flex flex-wrap items-center gap-1.5 text-secondary-foreground">
            <span className="text-muted-foreground">Showing:</span>
            {accountId && (
              <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1">
                {accountName}
                <button type="button" aria-label="Show all accounts" className="text-muted-foreground hover:text-foreground"
                  onClick={() => go({ account_id: null, account_name: null })}>✕</button>
              </span>
            )}
            {jobId && (
              <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1">
                Job {jobLabel}
                <button type="button" aria-label="Show all jobs" className="text-muted-foreground hover:text-foreground"
                  onClick={() => go({ job_id: null, job_label: null })}>✕</button>
              </span>
            )}
            {stageKey !== 'all' && (
              <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1">
                {stages.find((stage) => stage.key === stageKey)?.label ?? stageKey}
                <button type="button" aria-label="Show all stages" className="text-muted-foreground hover:text-foreground"
                  onClick={() => go({ stage: null })}>✕</button>
              </span>
            )}
          </div>
        )}
      </nav>

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <ReportStatWidget
          label="FABs over SLA"
          value={summary?.fabs_breached ?? '-'}
          hint={summary ? `Of ${countLabel(summary.fabs_measured, 'FAB')} checked` : undefined}
          tone={summary?.fabs_breached ? 'danger' : 'default'}
          isLoading={loading}
        />
        <ReportStatWidget
          label="Stages over SLA"
          value={summary?.breached_stages ?? '-'}
          hint={summary ? `${formatDays(summary.total_delay_days)} over target in total · ${summary.at_risk_stages} more at risk. Click to list them.` : undefined}
          tone={summary?.breached_stages ? 'danger' : 'default'}
          onClick={() => go({ level: 'fab' })}
          isLoading={loading}
        />
        <ReportStatWidget
          label="FABs on time"
          value={summary?.on_time_percent != null ? `${summary.on_time_percent}%` : '-'}
          hint={summary ? `${summary.fabs_on_time} of ${countLabel(summary.fabs_measured, 'FAB')} had no stage over SLA` : undefined}
          isLoading={loading}
        />
        <ReportStatWidget
          label="Worst stage"
          value={summary?.worst_stage_label ?? '-'}
          hint={
            summary?.worst_stage_label
              ? `${summary.worst_stage_breaches} over SLA · ${formatDays(summary.worst_stage_delay_days)} over target. Click to list them.`
              : 'Nothing over SLA'
          }
          onClick={summary?.worst_stage ? () => openStage(summary.worst_stage) : undefined}
          isLoading={loading}
        />
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ReportChart
          title="Stages over SLA, by stage"
          description="How many times each stage went over its target. Click a bar to list them."
          type="bar"
          data={breachesChart}
          isLoading={loading}
          onSelect={({ categoryIndex }) => openStage(report?.series.breaches_by_stage[categoryIndex]?.stage)}
        />
        <ReportChart
          title="Stages on time, by week"
          description="Share of checked stages that stayed within target, by the week the stage finished."
          type="line"
          data={onTimeChart}
          valueSuffix="%"
          valueMax={100}
          isLoading={loading}
        />
      </div>

      <OpenListBar
        drill={level !== 'fab' && includeOnTime ? report?.summary_drills?.fabs_measured : report?.summary_drills?.fabs_breached}
        text={level !== 'fab' && includeOnTime ? 'checked' : 'over SLA'}
        search={search}
        jobsFirst={level === 'job'}
      />

      {report?.truncated && (
        <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Showing the first {rows.length} of {report.total} {levelName}. The figures above cover all of them. Narrow the
          dates to see the rest here, or use Export CSV to get every row.
        </p>
      )}

      <ReportTableShell<SlaDelayRow>
        key={level}
        title="SLA Delays"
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
        expandableRows={level === 'fab'}
        onExportCsv={exportCsv}
        toolbarActions={
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        }
        toolbarFilters={
          <>
            <FabTimeFilters value={filterValues} onChange={onFilters} stages={stages} hideAccount />
            <div className="flex items-center gap-2">
              <Switch id="sla-exclude-hold" size="sm" checked={excludeHold} onCheckedChange={setExcludeHold} />
              <Label htmlFor="sla-exclude-hold" className="text-sm font-normal">Don't count days on hold</Label>
            </div>
            {level !== 'fab' && (
              <div className="flex items-center gap-2">
                <Switch id="sla-include-on-time" size="sm" checked={includeOnTime} onCheckedChange={setIncludeOnTime} />
                <Label htmlFor="sla-include-on-time" className="text-sm font-normal">
                  Also list {level === 'account' ? 'accounts' : 'jobs'} with nothing over SLA
                </Label>
              </div>
            )}
          </>
        }
      />
    </Container>
  );
}
