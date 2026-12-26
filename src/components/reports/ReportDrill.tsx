import { createContext, ReactNode, useContext, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsSuperAdmin, usePermission } from '@/hooks/use-permission';
import { barListHeight, DrillChartData, DrillFab, drillListUrl, drillNotes, FigureDrill, recordsText } from '@/lib/report-drill';
import { countLabel, joinParts, stageCodeLabel } from '@/lib/time-in-stage';
import { useGetReportDrillQuery } from '@/store/api/reportTimeline';
import { ReportChart, ReportChartProps } from './ReportChart';
import { ReportStatWidget, ReportStatWidgetProps } from './ReportStatWidget';

const ROWS_SHOWN = 100;

const OpenDrill = createContext<(drill: FigureDrill) => void>(() => {});

/**
 * Wrap a report page in this to let its figures open the FABs behind them. The open figure is
 * kept in the address, so Back closes it, and Back from a list returns to it.
 */
export function ReportDrillProvider({ children }: { children: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const key = searchParams.get('drill');
  const open = useMemo(
    () => (drill: FigureDrill) =>
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        next.set('drill', drill.filters.drill);
        return next;
      }, { preventScrollReset: true }),
    [setSearchParams],
  );
  const close = () =>
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('drill');
      return next;
    }, { replace: true, preventScrollReset: true });

  return (
    <OpenDrill.Provider value={open}>
      {children}
      <Sheet open={!!key} onOpenChange={(isOpen) => !isOpen && close()}>
        {key && <DrillSheetContent drillKey={key} />}
      </Sheet>
    </OpenDrill.Provider>
  );
}

/** A figure in a table that opens the records behind it; plain text when there are none. */
export function DrillValue({ drill, children }: { drill?: FigureDrill | null; children: ReactNode }) {
  const open = useContext(OpenDrill);
  if (!drill) return <>{children}</>;
  return (
    <button type="button" className="cursor-pointer font-medium tabular-nums text-primary hover:underline" onClick={() => open(drill)}>
      {children}
    </button>
  );
}

/** A summary figure that opens the records behind it. */
export function DrillStatWidget({ drill, ...props }: ReportStatWidgetProps & { drill?: FigureDrill | null }) {
  const open = useContext(OpenDrill);
  return <ReportStatWidget {...props} onClick={drill ? () => open(drill) : undefined} />;
}

/** A report chart whose bars open the records behind them. */
export function DrillChart({ data, height, ...props }: Omit<ReportChartProps, 'data' | 'onSelect'> & { data: DrillChartData }) {
  const open = useContext(OpenDrill);
  return (
    <ReportChart
      {...props}
      data={data}
      height={height ?? (props.horizontal ? barListHeight(data) : undefined)}
      onSelect={({ seriesIndex, categoryIndex }) => {
        const drill = data.drills[seriesIndex]?.[categoryIndex];
        if (drill) open(drill);
      }}
    />
  );
}

/** Buttons that open a figure's records as a full list, for the lists the user may see. */
export function OpenListButtons({ drill, jobCount, jobsFirst = false }: { drill?: FigureDrill | null; jobCount?: number; jobsFirst?: boolean }) {
  const isSuperAdmin = useIsSuperAdmin();
  const canSeeFabs = usePermission('View all FABS').can_read || isSuperAdmin;
  const canSeeJobs = usePermission('Manage Jobs').can_read || isSuperAdmin;
  if (!drill) return null;
  const key = drill.filters.drill;
  const fabs = canSeeFabs && drill.fab_count > 0 && (
    <Button key="fabs" asChild variant={jobsFirst ? 'outline' : 'primary'} size="sm">
      <Link to={drillListUrl('fabs', key, drill.count)}>Open in View All Fabs</Link>
    </Button>
  );
  const jobs = canSeeJobs && drill.fab_count > 0 && jobCount !== 0 && (
    <Button key="jobs" asChild variant={jobsFirst ? 'primary' : 'outline'} size="sm">
      <Link to={drillListUrl('jobs', key, drill.count)}>
        {jobCount === undefined ? 'Open in Manage Jobs' : `Open ${countLabel(jobCount, 'job')} in Manage Jobs`}
      </Link>
    </Button>
  );
  return <>{jobsFirst ? [jobs, fabs] : [fabs, jobs]}</>;
}

/** Above a report's table: opens the FABs (or jobs) the table covers as a full list. */
export function OpenListBar({ drill, text, search, jobsFirst }: { drill?: FigureDrill | null; text: string; search?: string; jobsFirst?: boolean }) {
  if (!drill) return null;
  return (
    <div className="report-print-hide mb-4 flex flex-wrap items-center gap-2 text-sm text-secondary-foreground">
      <span>
        {countLabel(drill.fab_count, 'FAB')} {text}
        {search?.trim() && <span className="text-muted-foreground"> (your search below doesn't narrow this)</span>}
      </span>
      <OpenListButtons drill={drill} jobsFirst={jobsFirst} />
    </div>
  );
}

function DrillSheetContent({ drillKey }: { drillKey: string }) {
  const { data: details, isFetching, isError } = useGetReportDrillQuery({ drill: drillKey, limit: ROWS_SHOWN });
  const notes = details ? drillNotes(details, 'fabs') : [];
  const countsRecords = !!details && details.count !== details.fab_count;

  return (
    <SheetContent className="w-full gap-3 sm:max-w-2xl" aria-busy={isFetching}>
      <SheetHeader>
        <SheetTitle>{details?.label ?? 'FABs behind this figure'}</SheetTitle>
        <SheetDescription>{details ? `${details.report} - ${details.period}` : 'Loading the list'}</SheetDescription>
      </SheetHeader>

      {isError && <p className="text-sm text-red-600 dark:text-red-400">This list could not be loaded. Close it and open the figure again.</p>}
      {isFetching && !details && <div className="h-40 animate-pulse rounded bg-muted" aria-label="Loading the list" />}

      {details && (
        <>
          <div className="space-y-1">
            <p className="text-lg font-semibold tabular-nums text-secondary-foreground" data-testid="drill-count">
              {recordsText(details, details.count)}
            </p>
            {notes.map((note) => <p key={note} className="text-xs text-muted-foreground">{note}</p>)}
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs font-semibold text-secondary-foreground">
                <tr>
                  <th className="px-3 py-2">FAB ID</th>
                  <th className="px-3 py-2">Job # &amp; FAB info</th>
                  <th className="px-3 py-2">Stage</th>
                  <th className="px-3 py-2 text-right">Sq ft</th>
                  {countsRecords && <th className="px-3 py-2 text-right first-letter:uppercase">{details.unit.many}</th>}
                </tr>
              </thead>
              <tbody>
                {details.rows.map((row) => <DrillFabRow key={row.fab_id} row={row} showRecords={countsRecords} />)}
                {!details.rows.length && (
                  <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">No FABs to show.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {details.fab_count > details.rows.length && (
            <p className="text-xs text-muted-foreground">
              Showing the newest {details.rows.length} of {details.fab_count} FABs. Open the full list to see the rest.
            </p>
          )}
          <SheetFooter className="gap-2 sm:justify-start sm:space-x-0">
            <OpenListButtons
              drill={{ list_key: 'fabs', filters: { drill: drillKey }, count: details.count, fab_count: details.fab_count }}
              jobCount={details.job_count}
            />
          </SheetFooter>
        </>
      )}
    </SheetContent>
  );
}

function DrillFabRow({ row, showRecords }: { row: DrillFab; showRecords: boolean }) {
  return (
    <tr className="border-t border-border align-top text-secondary-foreground">
      <td className="px-3 py-2">
        {row.removed ? (
          <>
            {row.fab_id}
            <span className="block text-xs text-muted-foreground">{stageCodeLabel(row.removed)}</span>
          </>
        ) : (
          <Link to={`/sales/${row.fab_id}`} className="text-primary hover:underline">{row.fab_id}</Link>
        )}
      </td>
      <td className="px-3 py-2 text-xs">
        <div className="font-medium">{joinParts(row.job_number, row.fab_type) || '-'}</div>
        <div>{joinParts(row.account_name, row.job_name, row.input_area)}</div>
      </td>
      <td className="px-3 py-2 text-xs">{stageCodeLabel(row.current_stage)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{row.total_sqft != null ? Number(row.total_sqft).toFixed(2) : '-'}</td>
      {showRecords && <td className="px-3 py-2 text-right tabular-nums">{row.records}</td>}
    </tr>
  );
}
