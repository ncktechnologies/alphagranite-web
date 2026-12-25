/**
 * Helpers for the Time in Stage and SLA Delays reports (M2 Reporting v2).
 *
 * The API (GET /api/v1/reports/time-in-stage and /sla-delays) does all the
 * counting, in working days (Monday to Friday). Nothing here re-counts days:
 * these helpers only shape and format what the API returned.
 */

export type StageSide = 'job' | 'shop' | 'install';

/** One stage as the API describes it (the `stages` list of both reports). */
export interface StageInfo {
  key: string;
  label: string;
  side: StageSide;
  side_label: string;
  /** False: shown, but not added to the Job-side / Shop-side totals. */
  in_total: boolean;
  source: string;
  note: string | null;
}

export interface TopStage {
  stage: string;
  label: string;
  side: StageSide;
  days: number;
}

export interface ReportDrill {
  list_key: string;
  filters: Record<string, string | number>;
}

export interface TimeInStageRow {
  fab_id: number;
  job_id: number | null;
  job_number: string | null;
  job_name: string | null;
  account_id: number | null;
  account_name: string | null;
  fab_type: string | null;
  input_area: string | null;
  current_stage: string | null;
  created_at: string | null;
  on_hold_now: boolean;
  in_progress: boolean;
  open_stage: string | null;
  open_stage_label: string | null;
  job_days: number | null;
  shop_days: number | null;
  total_days: number | null;
  install_days: number | null;
  on_hold_days: number;
  active_work_minutes: number;
  job_active_work_minutes: number;
  shop_active_work_minutes: number;
  waiting_minutes: number;
  top_stages: TopStage[];
  stage_days: Record<string, number | null>;
  over_sla_stages: number;
  notes: string[];
  drill?: ReportDrill;
}

export interface StageSla {
  target_days: number;
  at_risk_days: number;
  status: 'on_track' | 'at_risk' | 'over_sla';
  status_label: string;
  delay_days: number;
}

/** One stage interval of a FAB (GET /reports/time-in-stage/fabs/{id}). */
export interface StageInterval {
  stage: string;
  label: string;
  side: StageSide;
  kind: 'stage' | 'shop_activity' | 'install';
  in_total: boolean;
  entered_at: string | null;
  exited_at: string | null;
  expected_exit_at: string | null;
  is_open: boolean;
  working_days: number | null;
  on_hold_days: number;
  elapsed_minutes: number | null;
  active_work_minutes: number;
  on_hold_minutes: number;
  waiting_minutes: number | null;
  source: string;
  note: string | null;
  sla: StageSla | null;
}

export interface FabStageTimeline extends TimeInStageRow {
  day_rule: string;
  intervals: StageInterval[];
  hold_periods: { started_at: string; ended_at: string | null }[];
}

export interface AvgDaysByStagePoint {
  stage: string;
  label: string;
  side: StageSide;
  in_total: boolean;
  fab_count: number;
  total_days: number;
  avg_days: number | null;
}

export interface BreachesByStagePoint {
  stage: string;
  label: string;
  side: StageSide;
  stages_checked: number;
  breaches: number;
  total_delay_days: number;
}

export interface OnTimeByWeekPoint {
  week_start: string;
  stages_checked: number;
  stages_on_time: number;
  on_time_percent: number;
}

export type SlaLevel = 'account' | 'job' | 'fab';

export const SIDE_LABELS: Record<StageSide, string> = {
  job: 'Job side',
  shop: 'Shop side',
  install: 'Install',
};

/** The account, FAB type, stage and side filters the two reports share. */
export interface FabTimeFilterValues {
  /** Account id as text, or 'all'. */
  account: string;
  fabType: string;
  /** Stage key, or 'all'. */
  stage: string;
  side: 'all' | StageSide;
}

export const NO_FAB_TIME_FILTERS: FabTimeFilterValues = { account: 'all', fabType: 'all', stage: 'all', side: 'all' };

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** "1 day", "3 days", "2.5 days", or "-" when there is nothing to show. */
export function formatDays(value: number | null | undefined): string {
  if (!isNumber(value)) return '-';
  const text = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return `${text} ${value === 1 ? 'day' : 'days'}`;
}

/** Timer time: "45m", "2h", "2h 30m", "0m"; "-" when missing. */
export function formatMinutes(minutes: number | null | undefined): string {
  if (!isNumber(minutes)) return '-';
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/**
 * Weekday clock time as days and hours: "3d 4h", "5h", "0h". A day here is
 * 24 weekday hours, so it lines up with the working-day counts.
 */
export function formatWeekdayDuration(minutes: number | null | undefined): string {
  if (!isNumber(minutes)) return '-';
  const hours = Math.max(0, Math.round(minutes / 60));
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  if (days === 0) return `${rest}h`;
  return rest === 0 ? `${days}d` : `${days}d ${rest}h`;
}

/** "1 FAB", "6 FABs", "0 jobs": a count with the right singular or plural word. */
export const countLabel = (count: number | null | undefined, singular: string, plural = `${singular}s`): string =>
  `${count ?? 0} ${count === 1 ? singular : plural}`;

/** A stage code as people read it: "cut_list" -> "Cut list". Empty stays "-". */
export function stageCodeLabel(code: string | null | undefined): string {
  const words = (code ?? '').replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '-';
}

/** "21076 - Smith Homes - 12 Oak Lane" from whatever parts exist. */
export const joinParts = (...parts: (string | number | null | undefined)[]): string =>
  parts.filter((part) => part !== null && part !== undefined && String(part).trim() !== '').join(' - ');

/** Drops empty filter values so they aren't sent to the API. */
export function cleanParams<T extends Record<string, unknown>>(params: T): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === 'all') continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') out[key] = value;
  }
  return out;
}

export interface StageBarSegment {
  stage: string;
  label: string;
  side: StageSide;
  days: number;
  /** Share of the bar, 0-100. */
  percent: number;
  isOpen: boolean;
}

/**
 * The stages counted in the totals, as segments of one horizontal bar, in stage
 * order. Stages left out of the totals (SlabSmith, Revisions, shop activity,
 * Install) are not part of the bar, so the bar adds up to Job side + Shop side.
 */
export function stageBarSegments(intervals: Pick<StageInterval, 'stage' | 'label' | 'side' | 'in_total' | 'working_days' | 'is_open'>[]): StageBarSegment[] {
  const counted = intervals.filter((interval) => interval.in_total && isNumber(interval.working_days) && interval.working_days > 0);
  const total = counted.reduce((sum, interval) => sum + (interval.working_days as number), 0);
  if (total <= 0) return [];
  return counted.map((interval) => ({
    stage: interval.stage,
    label: interval.label,
    side: interval.side,
    days: interval.working_days as number,
    percent: ((interval.working_days as number) / total) * 100,
    isOpen: interval.is_open,
  }));
}

/** The same bar from a report row (stage days only), before the FAB's full timeline has loaded. */
export function rowBarSegments(row: Pick<TimeInStageRow, 'stage_days' | 'open_stage'>, stages: StageInfo[]): StageBarSegment[] {
  return stageBarSegments(
    stages.map((stage) => ({
      stage: stage.key,
      label: stage.label,
      side: stage.side,
      in_total: stage.in_total,
      working_days: row.stage_days?.[stage.key] ?? null,
      is_open: row.open_stage === stage.key,
    })),
  );
}

export interface ChartData {
  categories: string[];
  /** colorSlot fixes a series' color, so it doesn't change when other series drop out. */
  series: { name: string; data: number[]; colorSlot?: number }[];
}

/**
 * The color slot of a stage: its position among the stages counted in the totals.
 * It depends on the stage only, never on which stages happen to have data.
 */
export function stageColorSlot(stages: Pick<StageInfo, 'key' | 'in_total' | 'side'>[], stageKey: string): number {
  const counted = stages.filter((stage) => stage.in_total && stage.side !== 'install');
  const index = counted.findIndex((stage) => stage.key === stageKey);
  return index >= 0 ? index : counted.length;
}

const EMPTY_CHART: ChartData = { categories: [], series: [] };

/**
 * Stacked bar: one bar per side (Job side, Shop side), one layer per stage that
 * counts in the totals, so each bar's height is that side's average days.
 */
export function avgDaysByStageChart(points: AvgDaysByStagePoint[] | undefined | null): ChartData {
  const all = (points ?? []).map((point) => ({ key: point.stage, in_total: point.in_total, side: point.side }));
  const counted = (points ?? []).filter((point) => point.in_total && isNumber(point.avg_days) && point.side !== 'install');
  if (!counted.some((point) => (point.avg_days as number) > 0)) return EMPTY_CHART;
  const sides: StageSide[] = (['job', 'shop'] as StageSide[]).filter((side) => counted.some((point) => point.side === side));
  return {
    categories: sides.map((side) => SIDE_LABELS[side]),
    series: counted.map((point) => ({
      name: point.label,
      data: sides.map((side) => (point.side === side ? (point.avg_days as number) : 0)),
      colorSlot: stageColorSlot(all, point.stage),
    })),
  };
}

/** Bar: stages over SLA, per stage. Stages that were checked but never over SLA stay on the axis as 0. */
export function breachesByStageChart(points: BreachesByStagePoint[] | undefined | null): ChartData {
  const list = points ?? [];
  if (!list.length) return EMPTY_CHART;
  return {
    categories: list.map((point) => point.label),
    series: [{ name: 'Stages over SLA', data: list.map((point) => point.breaches) }],
  };
}

/** Line: % of checked stages on time, per week (week starting Monday, "Nov 9"). */
export function onTimeByWeekChart(points: OnTimeByWeekPoint[] | undefined | null): ChartData {
  const list = points ?? [];
  if (!list.length) return EMPTY_CHART;
  return {
    categories: list.map((point) => weekLabel(point.week_start)),
    series: [{ name: '% on time', data: list.map((point) => point.on_time_percent) }],
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-09" -> "Nov 9" (no Date parsing, so no timezone shift). */
export function weekLabel(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate ?? '');
  if (!match) return isoDate ?? '';
  return `${MONTHS[Number(match[2]) - 1] ?? match[2]} ${Number(match[3])}`;
}

/** The level a row drills into, and the filter that narrows it: Account -> Job -> FAB. */
export function slaDrillDown(
  level: SlaLevel,
  row: { account_id?: number | null; job_id?: number | null },
): { level: SlaLevel; filter: { account_id?: number; job_id?: number } } | null {
  if (level === 'account' && isNumber(row.account_id)) return { level: 'job', filter: { account_id: row.account_id } };
  if (level === 'job' && isNumber(row.job_id)) return { level: 'fab', filter: { job_id: row.job_id } };
  return null;
}

/** Tailwind classes for an SLA status badge (light and dark). */
export function slaStatusClass(status: StageSla['status'] | undefined | null): string {
  switch (status) {
    case 'over_sla':
      return 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200';
    case 'at_risk':
      return 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
    case 'on_track':
      return 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200';
    default:
      return 'bg-muted text-muted-foreground';
  }
}
