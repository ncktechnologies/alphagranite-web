import { format } from 'date-fns';
import { useSeriesColors } from '@/components/reports/series-colors';
import {
  SIDE_LABELS,
  StageBarSegment,
  StageInfo,
  StageInterval,
  TimeInStageRow,
  formatDays,
  formatMinutes,
  formatWeekdayDuration,
  rowBarSegments,
  slaStatusClass,
  stageBarSegments,
  stageColorSlot,
} from '@/lib/time-in-stage';
import { cn } from '@/lib/utils';
import { useGetFabStageTimelineQuery } from '@/store/api/reportTimeline';

const when = (value: string | null) => (value ? format(new Date(value), 'MM/dd/yyyy h:mm a') : '-');

/** One horizontal bar: the stages counted in the totals, in order, sized by their working days. */
export function StageBar({ segments, stages }: { segments: StageBarSegment[]; stages: StageInfo[] }) {
  const { color } = useSeriesColors();
  if (!segments.length) {
    return <p className="text-sm text-muted-foreground">No stage days have been counted for this FAB yet.</p>;
  }
  const sideDays = (side: string) => segments.filter((s) => s.side === side).reduce((sum, s) => sum + s.days, 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-5 w-full gap-[2px]" role="img"
        aria-label={segments.map((s) => `${s.label} ${formatDays(s.days)}`).join(', ')}>
        {segments.map((segment) => (
          <div
            key={segment.stage}
            title={`${segment.label}: ${formatDays(segment.days)}${segment.isOpen ? ' so far' : ''}`}
            className="h-full min-w-[4px] first:rounded-l-[4px] last:rounded-r-[4px]"
            style={{ width: `${segment.percent}%`, backgroundColor: color(stageColorSlot(stages, segment.stage)) }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-secondary-foreground">
        {segments.map((segment) => (
          <li key={segment.stage} className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-[2px]" style={{ backgroundColor: color(stageColorSlot(stages, segment.stage)) }} />
            <span>{segment.label}</span>
            <span className="tabular-nums text-muted-foreground">
              {formatDays(segment.days)}{segment.isOpen ? ' so far' : ''}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Job side {formatDays(sideDays('job'))} · Shop side {formatDays(sideDays('shop'))}
      </p>
    </div>
  );
}

const KIND_NOTE: Record<StageInterval['kind'], string> = {
  stage: '',
  shop_activity: 'Shop activity',
  install: 'Separate',
};

/**
 * A FAB's stage breakdown: the bar straight away from the report row, then the
 * full timeline (dates, on hold, hands-on time, SLA) once it has loaded.
 */
export function FabStageTimeline({ fabId, row, stages }: { fabId: number; row?: TimeInStageRow; stages: StageInfo[] }) {
  const { data, isLoading, isError } = useGetFabStageTimelineQuery(fabId);
  const segments = data ? stageBarSegments(data.intervals) : row ? rowBarSegments(row, stages) : [];
  const notes = data?.notes ?? row?.notes ?? [];

  return (
    // The report table is wider than the screen; the panel stays in view while the table scrolls sideways.
    <div className="sticky left-0 flex w-[calc(100vw-23rem)] min-w-[320px] max-w-[1200px] flex-col gap-4 bg-muted/40 p-4 print:static print:w-auto print:max-w-none print:bg-transparent">
      <StageBar segments={segments} stages={stages} />

      {isLoading && <p className="text-sm text-muted-foreground">Loading the stage dates...</p>}
      {isError && <p className="text-sm text-red-600 dark:text-red-400">The stage dates could not be loaded.</p>}

      {data && (
        <div className="overflow-x-auto rounded-md border border-border bg-background">
          <table className="w-full min-w-[900px] border-collapse text-xs">
            <thead>
              <tr className="bg-muted text-left text-text-foreground">
                {['Stage', 'Side', 'Started', 'Finished', 'Working days', 'On hold', 'Hands-on time', 'Waiting', 'SLA'].map((heading) => (
                  <th key={heading} className="border-b border-border px-3 py-2 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.intervals.map((interval) => (
                <tr key={interval.stage} className={cn('border-b border-border last:border-b-0 align-top', !interval.in_total && 'text-muted-foreground')}>
                  <td className="px-3 py-2">
                    <div className="font-medium text-secondary-foreground">
                      {interval.label}
                      {!interval.in_total && (
                        <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
                          {KIND_NOTE[interval.kind] || 'Not added to totals'}
                        </span>
                      )}
                    </div>
                    <div className="text-muted-foreground">{interval.source}</div>
                    {interval.note && <div className="text-muted-foreground">{interval.note}</div>}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{SIDE_LABELS[interval.side]}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{when(interval.entered_at)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {interval.is_open ? <span className="font-medium text-secondary-foreground">In progress</span> : when(interval.exited_at)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDays(interval.working_days)}</td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{interval.on_hold_days ? formatDays(interval.on_hold_days) : '-'}</td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{interval.active_work_minutes ? formatMinutes(interval.active_work_minutes) : '-'}</td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatWeekdayDuration(interval.waiting_minutes)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {interval.sla ? (
                      <span className={cn('inline-block rounded px-1.5 py-0.5 font-medium', slaStatusClass(interval.sla.status))}>
                        {interval.sla.status_label}
                        {interval.sla.status !== 'on_track' ? ` (+${formatDays(interval.sla.delay_days)})` : ''}
                        <span className="font-normal"> · target {formatDays(interval.sla.target_days)}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">No target</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.hold_periods.length > 0 && (
        <p className="text-xs text-secondary-foreground">
          <span className="font-semibold">On hold: </span>
          {data.hold_periods.map((hold) => `${when(hold.started_at)} to ${hold.ended_at ? when(hold.ended_at) : 'now'}`).join('; ')}
        </p>
      )}
      {notes.length > 0 && <p className="text-xs text-muted-foreground">{notes.join(' ')}</p>}
    </div>
  );
}
